import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AssignmentScheduleMode,
  CourseAssignmentType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Aggregations cho học viên (current user). Gộp các API "/me/*".
 *
 * Course-centric model: Class là cohort thuần. Nội dung (assignments,
 * weekly plans) gắn với KHOÁ. Khi học viên thuộc 1 lớp:
 *   - Lấy course từ class.courseId
 *   - Lấy ExamCourseAssignment + CourseWeeklyPlan của course
 *   - Resolve deadline:
 *     * ABSOLUTE → dùng startsAt/endsAt nguyên bản
 *     * RELATIVE → class.startsAt + offsetStartDays/offsetEndDays
 *     * NONE     → không có schedule
 */
@Injectable()
export class MeService {
  constructor(private readonly prisma: PrismaService) {}

  /** Khoá học của tôi (course ID đang gắn trực tiếp với user). */
  async listCourses(userId: string) {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, courseId: true },
    });
    if (!me) throw new NotFoundException();
    if (!me.courseId) return [];
    const course = await this.prisma.course.findUnique({
      where: { id: me.courseId },
      include: {
        _count: { select: { classes: true, examCourses: true, assignments: true } },
        classes: {
          where: { status: 'ACTIVE' },
          select: { id: true, name: true, startsAt: true, endsAt: true },
        },
      },
    });
    return course ? [course] : [];
  }

  /** Lớp học của tôi: union (User.classId) ∪ (ClassMember). */
  async listClasses(userId: string) {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, classId: true },
    });
    if (!me) throw new NotFoundException();
    const memberRows = await this.prisma.classMember.findMany({
      where: { userId },
      select: { classId: true },
    });
    const ids = new Set<string>([
      ...(me.classId ? [me.classId] : []),
      ...memberRows.map((m) => m.classId),
    ]);
    if (ids.size === 0) return [];
    return this.prisma.class.findMany({
      where: { id: { in: Array.from(ids) }, status: 'ACTIVE' },
      include: {
        course: { select: { id: true, name: true } },
        _count: { select: { members: true } },
      },
      orderBy: { startsAt: 'desc' },
    });
  }

  /**
   * Feed cho 1 lớp cụ thể (user phải là member của lớp).
   * - Resolve assignments / weekly plan của KHOÁ (class.courseId).
   * - Apply class.startsAt offset cho RELATIVE entries.
   * - Trả về các trường "resolved" (resolvedStartsAt/resolvedEndsAt) đã tính sẵn.
   */
  async getClassFeed(userId: string, classId: string) {
    await this.ensureClassMember(userId, classId);
    const cls = await this.prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, name: true, courseId: true, startsAt: true },
    });
    if (!cls) throw new NotFoundException('Lớp không tồn tại');
    const courseId = cls.courseId;
    const classStartsAt = cls.startsAt;
    const now = new Date();

    const [allWeeks, allAssignments] = await Promise.all([
      this.prisma.courseWeeklyPlan.findMany({
        where: { courseId },
        orderBy: { weekNumber: 'asc' },
      }),
      this.prisma.examCourseAssignment.findMany({
        where: { courseId },
        orderBy: [
          { weekNumber: 'asc' },
          { orderIndex: 'asc' },
          { endsAt: 'asc' },
        ],
        include: {
          exam: { select: { id: true, title: true, type: true, timeLimitMins: true } },
        },
      }),
    ]);

    // Resolve schedule for each entity using class.startsAt as anchor.
    const resolvedWeeks = allWeeks.map((w) => ({
      ...w,
      resolvedStartsAt: this.resolveStartsAt(w, classStartsAt),
      resolvedEndsAt: this.resolveEndsAt(w, classStartsAt),
    }));
    const resolvedAssignments = allAssignments.map((a) => ({
      ...a,
      resolvedStartsAt: this.resolveStartsAt(a, classStartsAt),
      resolvedEndsAt: this.resolveEndsAt(a, classStartsAt),
    }));

    // Group by category.
    const upcomingAssignments = resolvedAssignments
      .filter((a) => a.type === CourseAssignmentType.ASSIGNMENT)
      .filter((a) => !a.resolvedEndsAt || a.resolvedEndsAt > now)
      .slice(0, 5);
    const upcomingMocks = resolvedAssignments
      .filter((a) => a.type === CourseAssignmentType.MOCK_SET)
      .filter((a) => !a.resolvedEndsAt || a.resolvedEndsAt > now)
      .slice(0, 3);
    const poolItems = resolvedAssignments
      .filter((a) => a.type === CourseAssignmentType.PRACTICE_POOL)
      .slice(0, 24);

    // Current week: tuần có resolvedStartsAt <= now <= resolvedEndsAt.
    const currentWeek =
      resolvedWeeks.find((w) => {
        if (!w.resolvedStartsAt || !w.resolvedEndsAt) return false;
        return w.resolvedStartsAt <= now && w.resolvedEndsAt >= now;
      }) ?? null;

    // Lồng weekly assignments vào tuần.
    const weekAssignments = resolvedAssignments.filter(
      (a) => a.type === CourseAssignmentType.WEEKLY_PLAN,
    );
    const grouped = new Map<number, typeof weekAssignments>();
    for (const a of weekAssignments) {
      if (a.weekNumber == null) continue;
      const arr = grouped.get(a.weekNumber) ?? [];
      arr.push(a);
      grouped.set(a.weekNumber, arr);
    }
    const weeksWithItems = resolvedWeeks.map((w) => ({
      ...w,
      assignments: grouped.get(w.weekNumber) ?? [],
    }));

    return {
      classInfo: cls,
      currentWeek,
      upcomingAssignments,
      upcomingMocks,
      poolItems,
      weeks: weeksWithItems,
    };
  }

  /**
   * Cross-class: tất cả assignment của tôi với trạng thái done/upcoming/overdue.
   * Lookup tất cả lớp của user → courses → assignments có deadline (ASSIGNMENT, MOCK_SET).
   */
  async listAssignments(
    userId: string,
    status: 'upcoming' | 'overdue' | 'done' | 'all' = 'all',
  ) {
    const myClasses = await this.listClasses(userId);
    if (myClasses.length === 0) return [];
    const classByCourse = new Map<string, (typeof myClasses)[number]>();
    for (const c of myClasses) {
      // Một user có thể ở nhiều class trong cùng course (rare). Pick class
      // có startsAt mới nhất làm anchor (deterministic).
      const existing = classByCourse.get(c.courseId);
      if (
        !existing ||
        (c.startsAt && existing.startsAt && c.startsAt > existing.startsAt)
      ) {
        classByCourse.set(c.courseId, c);
      }
    }

    const courseIds = Array.from(classByCourse.keys());
    const assignments = await this.prisma.examCourseAssignment.findMany({
      where: {
        courseId: { in: courseIds },
        type: { in: [CourseAssignmentType.ASSIGNMENT, CourseAssignmentType.MOCK_SET] },
      },
      orderBy: { endsAt: 'asc' },
      include: {
        exam: { select: { id: true, title: true, type: true, timeLimitMins: true } },
        course: { select: { id: true, name: true } },
      },
    });

    // Lookup lượt thi đã làm cho các examId này.
    // Fix R3: examIds rỗng → query với `in: []` thay vì `['__none__']` (fail UUID cast).
    // Hoặc skip query luôn để tiết kiệm 1 round-trip.
    const examIds = assignments.map((a) => a.examId);
    const attempts = examIds.length
      ? await this.prisma.examAttempt.findMany({
          where: {
            userId,
            examId: { in: examIds },
            status: { in: ['COMPLETED', 'PENDING_GRADING'] },
            isPreview: false,
          },
          select: {
            id: true,
            examId: true,
            endTime: true,
            totalScore: true,
            status: true,
          },
          orderBy: { endTime: 'desc' },
        })
      : [];
    const lastByExam = new Map<string, (typeof attempts)[number]>();
    for (const a of attempts) {
      if (!lastByExam.has(a.examId)) lastByExam.set(a.examId, a);
    }

    const now = new Date();
    const enriched = assignments.map((a) => {
      const cls = classByCourse.get(a.courseId)!;
      const resolvedStartsAt = this.resolveStartsAt(a, cls.startsAt);
      const resolvedEndsAt = this.resolveEndsAt(a, cls.startsAt);
      const last = lastByExam.get(a.examId) ?? null;
      const done = !!last;
      const overdue = !done && !!resolvedEndsAt && resolvedEndsAt < now;
      const isUpcoming = !done && !overdue;
      return {
        ...a,
        resolvedStartsAt,
        resolvedEndsAt,
        class: { id: cls.id, name: cls.name, courseId: cls.courseId },
        myAttempt: last,
        statusForMe: done ? 'done' : overdue ? 'overdue' : 'upcoming',
        isOverdue: overdue,
        isDone: done,
        isUpcoming,
      };
    });

    if (status === 'all') return enriched;
    return enriched.filter((a) => a.statusForMe === status);
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  /**
   * Resolve thời điểm "mở" dựa vào schedule mode + class.startsAt.
   * Trả về Date hoặc null (không có lịch).
   */
  private resolveStartsAt(
    entity: {
      scheduleMode: AssignmentScheduleMode;
      startsAt: Date | null;
      offsetStartDays: number | null;
    },
    classStartsAt: Date | null,
  ): Date | null {
    if (entity.scheduleMode === AssignmentScheduleMode.ABSOLUTE) {
      return entity.startsAt;
    }
    if (entity.scheduleMode === AssignmentScheduleMode.RELATIVE) {
      if (entity.offsetStartDays == null || !classStartsAt) return null;
      return new Date(classStartsAt.getTime() + entity.offsetStartDays * 86400000);
    }
    return null;
  }

  private resolveEndsAt(
    entity: {
      scheduleMode: AssignmentScheduleMode;
      endsAt: Date | null;
      offsetEndDays: number | null;
    },
    classStartsAt: Date | null,
  ): Date | null {
    if (entity.scheduleMode === AssignmentScheduleMode.ABSOLUTE) {
      return entity.endsAt;
    }
    if (entity.scheduleMode === AssignmentScheduleMode.RELATIVE) {
      if (entity.offsetEndDays == null || !classStartsAt) return null;
      return new Date(classStartsAt.getTime() + entity.offsetEndDays * 86400000);
    }
    return null;
  }

  private async ensureClassMember(userId: string, classId: string) {
    const where: Prisma.UserWhereInput = {
      id: userId,
      OR: [{ classId }, { classMemberships: { some: { classId } } }],
    };
    const exists = await this.prisma.user.findFirst({
      where,
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Bạn không thuộc lớp này');
  }
}
