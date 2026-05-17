import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateClassDto } from './dto/create-class.dto';
import { UpdateClassDto } from './dto/update-class.dto';

/**
 * ClassesService — quản lớp/khoá học (cohort) thuộc một Course.
 *
 * Một Course có thể chạy nhiều Class khác nhau (cùng curriculum, khác thời
 * điểm, khác nhóm học viên). User được gán vào Class qua bảng pivot
 * `class_members` (cho phép user thuộc nhiều Class) hoặc qua `users.class_id`
 * (Class "chính" hiện tại — coarser, optional).
 */
@Injectable()
export class ClassesService {
  constructor(private readonly prisma: PrismaService) {}

  /** List tất cả class. Optional filter theo course. */
  findAll(courseId?: string) {
    return this.prisma.class.findMany({
      where: courseId ? { courseId } : undefined,
      orderBy: [{ courseId: 'asc' }, { createdAt: 'desc' }],
      include: {
        course: { select: { id: true, name: true } },
        _count: { select: { members: true } },
      },
    });
  }

  async findOne(id: string) {
    const c = await this.prisma.class.findUnique({
      where: { id },
      include: {
        course: { select: { id: true, name: true } },
        _count: { select: { members: true } },
        members: {
          orderBy: { joinedAt: 'desc' },
          include: {
            user: {
              select: { id: true, email: true, fullName: true, role: true, status: true },
            },
          },
        },
      },
    });
    if (!c) throw new NotFoundException();
    return c;
  }

  async create(dto: CreateClassDto) {
    const course = await this.prisma.course.findUnique({ where: { id: dto.courseId } });
    if (!course) throw new BadRequestException('Khoá học không tồn tại');
    return this.prisma.class.create({
      data: {
        courseId: dto.courseId,
        name: dto.name,
        description: dto.description ?? null,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        status: dto.status ?? 'ACTIVE',
      },
    });
  }

  async update(id: string, dto: UpdateClassDto) {
    await this.findOne(id);
    return this.prisma.class.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.startsAt !== undefined
          ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
          : {}),
        ...(dto.endsAt !== undefined
          ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.class.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * Thêm danh sách user làm thành viên của class (idempotent).
   *
   * Invariant: user.courseId PHẢI khớp class.courseId. Nếu user chưa có
   * courseId (chưa thuộc khoá nào) → từ chối; admin phải dùng
   * POST /courses/:id/users trước. Tránh việc auto-set courseId khiến
   * user "nhảy" từ khoá khác sang nhầm lẫn.
   *
   * Side-effect: nếu user.classId hiện đang null → set thành classId
   * này (làm "lớp chính"). Nếu đã có classId khác → giữ nguyên primary,
   * chỉ thêm vào pivot ClassMember (cho phép mở rộng multi-class tương lai).
   */
  async addMembers(classId: string, userIds: string[]) {
    const cls = await this.prisma.class.findUnique({
      where: { id: classId },
      select: { id: true, courseId: true },
    });
    if (!cls) throw new NotFoundException();

    const uniq = Array.from(new Set((userIds || []).filter(Boolean)));
    if (!uniq.length) return { ok: true, added: 0 };

    const users = await this.prisma.user.findMany({
      where: { id: { in: uniq } },
      select: { id: true, courseId: true, classId: true, fullName: true },
    });
    const found = new Map(users.map((u) => [u.id, u]));
    const missing = uniq.filter((id) => !found.has(id));
    if (missing.length) {
      throw new BadRequestException(`Không tìm thấy user: ${missing.join(', ')}`);
    }
    const wrongCourse = users.filter((u) => u.courseId !== cls.courseId);
    if (wrongCourse.length) {
      throw new BadRequestException(
        `Học viên chưa thuộc khoá của lớp này (cần thêm vào khoá trước): ${wrongCourse
          .map((u) => u.fullName)
          .join(', ')}`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.classMember.createMany({
        data: uniq.map((userId) => ({ classId, userId })),
        skipDuplicates: true,
      });
      // Auto set classId nếu user chưa có lớp chính.
      const noPrimary = users.filter((u) => !u.classId).map((u) => u.id);
      if (noPrimary.length) {
        await tx.user.updateMany({
          where: { id: { in: noPrimary } },
          data: { classId },
        });
      }
    });
    return { ok: true, added: uniq.length };
  }

  /** Xoá user khỏi class. */
  async removeMembers(classId: string, userIds: string[]) {
    await this.findOne(classId);
    const uniq = Array.from(new Set((userIds || []).filter(Boolean)));
    if (!uniq.length) return { ok: true, removed: 0 };
    const res = await this.prisma.classMember.deleteMany({
      where: { classId, userId: { in: uniq } },
    });
    // Nếu user có classId chính trỏ về class này thì clear
    await this.prisma.user.updateMany({
      where: { classId, id: { in: uniq } },
      data: { classId: null },
    });
    return { ok: true, removed: res.count };
  }

  /**
   * Tổng quan tiến độ lớp:
   * - aggregate: số học viên, tổng attempt, điểm TB, % hoàn thành assignment
   * - perStudent: list từng học viên (số attempt, completionPct, avgScore, lastActivity)
   *
   * "completionPct" = số assignment type=ASSIGNMENT đã làm xong / tổng số.
   * Assignments resolve qua KHOÁ (class.courseId), không qua lớp.
   * Lượt thi tính từ ExamAttempt với classIdAtAttempt = classId (snapshot).
   */
  async getProgress(classId: string) {
    const cls = await this.findOne(classId);
    const memberIds = cls.members.map((m) => m.userId);

    // Tất cả assignment có deadline (type=ASSIGNMENT) — quy định "phải làm".
    // Lấy theo COURSE của lớp (course-centric content model).
    const requiredAssignments = await this.prisma.examCourseAssignment.findMany({
      where: { courseId: cls.courseId, type: 'ASSIGNMENT' },
      select: { id: true, examId: true, isRequired: true },
    });
    const requiredExamIds = requiredAssignments.map((a) => a.examId);

    // Lượt thi của các member theo class snapshot.
    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        classIdAtAttempt: classId,
        userId: { in: memberIds.length ? memberIds : ['__none__'] },
        isPreview: false,
        status: { in: ['COMPLETED', 'PENDING_GRADING'] },
      },
      select: {
        id: true,
        userId: true,
        examId: true,
        totalScore: true,
        endTime: true,
        status: true,
      },
    });

    // Tính tổng cho aggregate.
    let totalScoreSum = 0;
    let scoredAttempts = 0;
    const perUser = new Map<
      string,
      { attempts: number; scoreSum: number; scored: number; doneExams: Set<string>; lastAt?: Date }
    >();
    for (const a of attempts) {
      const slot = perUser.get(a.userId) ?? {
        attempts: 0,
        scoreSum: 0,
        scored: 0,
        doneExams: new Set<string>(),
      };
      slot.attempts++;
      slot.doneExams.add(a.examId);
      if (a.endTime && (!slot.lastAt || a.endTime > slot.lastAt)) slot.lastAt = a.endTime;
      if (a.totalScore != null) {
        const score = Number(a.totalScore);
        slot.scoreSum += score;
        slot.scored++;
        totalScoreSum += score;
        scoredAttempts++;
      }
      perUser.set(a.userId, slot);
    }

    const userMap = new Map(cls.members.map((m) => [m.userId, m.user]));
    const perStudent = memberIds.map((uid) => {
      const slot = perUser.get(uid);
      const user = userMap.get(uid)!;
      const attemptsCount = slot?.attempts ?? 0;
      const avgScore = slot && slot.scored > 0 ? slot.scoreSum / slot.scored : null;
      const completedRequired = requiredExamIds.filter((eid) => slot?.doneExams.has(eid)).length;
      const completionPct =
        requiredExamIds.length > 0
          ? Math.round((completedRequired / requiredExamIds.length) * 100)
          : null;
      return {
        userId: uid,
        fullName: user.fullName,
        email: user.email,
        attemptsCount,
        avgScore: avgScore != null ? Number(avgScore.toFixed(2)) : null,
        completedRequired,
        completionPct,
        lastActivity: slot?.lastAt ?? null,
      };
    });

    return {
      classId,
      totalStudents: memberIds.length,
      totalAttempts: attempts.length,
      avgScore:
        scoredAttempts > 0 ? Number((totalScoreSum / scoredAttempts).toFixed(2)) : null,
      requiredAssignmentsCount: requiredExamIds.length,
      perStudent,
    };
  }

  /**
   * BXH lớp theo điểm TB (tie-breaker: số attempt nhiều hơn xếp trên).
   */
  async getLeaderboard(classId: string, limit = 50) {
    const data = await this.getProgress(classId);
    return data.perStudent
      .filter((s) => s.attemptsCount > 0)
      .sort((a, b) => {
        const av = a.avgScore ?? -1;
        const bv = b.avgScore ?? -1;
        if (bv !== av) return bv - av;
        return b.attemptsCount - a.attemptsCount;
      })
      .slice(0, limit)
      .map((s, i) => ({ rank: i + 1, ...s }));
  }
}
