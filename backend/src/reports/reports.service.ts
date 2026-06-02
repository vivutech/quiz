/**
 * Reports service — aggregate dữ liệu bảng điểm theo lớp, generate Excel/Word/PDF.
 *
 * Phase C của roadmap. 1 service shared, 3 endpoint (mỗi format 1).
 *
 * Data source:
 *   - ClassMember pivot → list học viên trong lớp
 *   - ExamAttempt với classIdAtAttempt snapshot → kết quả lượt thi
 *   - Aggregate per user: count attempts, avg score, best/worst, completion rate
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { ExamAttemptStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface ClassGradeRow {
  stt: number;
  userId: string;
  email: string;
  fullName: string;
  attemptCount: number;
  /** Số bài COMPLETED (đã có điểm) trên tổng tham gia. */
  completedCount: number;
  avgPercent: number | null;
  bestPercent: number | null;
  worstPercent: number | null;
  /** Tỷ lệ hoàn thành = completedCount / attemptCount × 100. */
  completionRate: number | null;
  lastAttemptAt: Date | null;
}

export interface ClassGradeReport {
  classId: string;
  className: string;
  courseName: string;
  examName: string | null;
  generatedAt: Date;
  filters: {
    examId: string | null;
    from: string | null;
    to: string | null;
  };
  rows: ClassGradeRow[];
  /** Aggregate cho cả lớp: avg, std-dev, min/max */
  summary: {
    studentCount: number;
    activeStudentCount: number;
    avgPercent: number | null;
    medianPercent: number | null;
    totalAttempts: number;
  };
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Aggregate bảng điểm lớp. Filter:
   *   - examId: chỉ lượt thi của đề này (else tất cả đề)
   *   - from/to ISO date: cửa sổ thời gian
   *
   * Trả về structured data — caller (controller) generate file format.
   */
  async getClassGrades(
    classId: string,
    opts: { examId?: string | null; from?: string | null; to?: string | null } = {},
  ): Promise<ClassGradeReport> {
    const cls = await this.prisma.class.findUnique({
      where: { id: classId },
      include: {
        course: { select: { name: true } },
        members: {
          include: {
            user: {
              select: { id: true, email: true, fullName: true, status: true },
            },
          },
        },
      },
    });
    if (!cls) throw new NotFoundException(`Không tìm thấy lớp ${classId}`);

    // Filter cho exam attempts query
    const attemptWhere: Prisma.ExamAttemptWhereInput = {
      classIdAtAttempt: classId,
      isPreview: false,
      // Loại EXPIRED / IN_PROGRESS chưa nộp khỏi báo cáo điểm.
      status: { in: [ExamAttemptStatus.COMPLETED, ExamAttemptStatus.PENDING_GRADING] },
    };
    if (opts.examId) attemptWhere.examId = opts.examId;
    if (opts.from || opts.to) {
      attemptWhere.startTime = {};
      if (opts.from) attemptWhere.startTime.gte = new Date(opts.from);
      if (opts.to) attemptWhere.startTime.lte = new Date(opts.to);
    }

    const attempts = await this.prisma.examAttempt.findMany({
      where: attemptWhere,
      select: {
        id: true,
        userId: true,
        examId: true,
        status: true,
        totalScore: true,
        startTime: true,
        endTime: true,
        exam: { select: { id: true, title: true } },
        examAttemptQuestions: {
          select: { points: true },
        },
      },
      orderBy: { startTime: 'desc' },
    });

    // examName: nếu filter 1 examId → lấy title; else null.
    let examName: string | null = null;
    if (opts.examId) {
      const e = attempts.find((a) => a.exam?.id === opts.examId);
      examName = e?.exam?.title ?? null;
      // Fallback query nếu filter có examId nhưng chưa có attempt nào
      if (!examName) {
        const exam = await this.prisma.exam.findUnique({
          where: { id: opts.examId },
          select: { title: true },
        });
        examName = exam?.title ?? null;
      }
    }

    // Aggregate per user
    interface UserAgg {
      attempts: number;
      completed: number;
      percents: number[];
      lastAttempt: Date | null;
    }
    const byUser = new Map<string, UserAgg>();
    for (const a of attempts) {
      const agg = byUser.get(a.userId) ?? {
        attempts: 0,
        completed: 0,
        percents: [],
        lastAttempt: null,
      };
      agg.attempts += 1;
      if (a.status === ExamAttemptStatus.COMPLETED && a.totalScore != null) {
        agg.completed += 1;
        // Tính percent — totalScore / max possible (sum points của examAttemptQuestions)
        const maxScore = a.examAttemptQuestions.reduce((s, q) => s + Number(q.points), 0);
        if (maxScore > 0) {
          const pct = Math.round((Number(a.totalScore) / maxScore) * 100);
          agg.percents.push(pct);
        }
      }
      if (!agg.lastAttempt || (a.startTime && a.startTime > agg.lastAttempt)) {
        agg.lastAttempt = a.startTime;
      }
      byUser.set(a.userId, agg);
    }

    // Build rows từ class members
    const rows: ClassGradeRow[] = cls.members.map((m, idx) => {
      const agg = byUser.get(m.userId);
      const percents = agg?.percents ?? [];
      const avg = percents.length > 0 ? Math.round(percents.reduce((s, p) => s + p, 0) / percents.length) : null;
      const best = percents.length > 0 ? Math.max(...percents) : null;
      const worst = percents.length > 0 ? Math.min(...percents) : null;
      const completion =
        agg && agg.attempts > 0 ? Math.round((agg.completed / agg.attempts) * 100) : null;
      return {
        stt: idx + 1,
        userId: m.user.id,
        email: m.user.email,
        fullName: m.user.fullName ?? '(không tên)',
        attemptCount: agg?.attempts ?? 0,
        completedCount: agg?.completed ?? 0,
        avgPercent: avg,
        bestPercent: best,
        worstPercent: worst,
        completionRate: completion,
        lastAttemptAt: agg?.lastAttempt ?? null,
      };
    });

    // Sort: theo điểm TB desc, rồi theo tên A-Z
    rows.sort((a, b) => {
      const aAvg = a.avgPercent ?? -1;
      const bAvg = b.avgPercent ?? -1;
      if (aAvg !== bAvg) return bAvg - aAvg;
      return a.fullName.localeCompare(b.fullName, 'vi');
    });
    // Reset STT sau sort
    rows.forEach((r, i) => {
      r.stt = i + 1;
    });

    // Summary toàn lớp
    const activeRows = rows.filter((r) => r.attemptCount > 0);
    const allPercents = rows
      .map((r) => r.avgPercent)
      .filter((p): p is number => p != null);
    const median = allPercents.length > 0 ? this.computeMedian(allPercents) : null;

    return {
      classId: cls.id,
      className: cls.name,
      courseName: cls.course.name,
      examName,
      generatedAt: new Date(),
      filters: {
        examId: opts.examId ?? null,
        from: opts.from ?? null,
        to: opts.to ?? null,
      },
      rows,
      summary: {
        studentCount: rows.length,
        activeStudentCount: activeRows.length,
        avgPercent:
          allPercents.length > 0
            ? Math.round(allPercents.reduce((s, p) => s + p, 0) / allPercents.length)
            : null,
        medianPercent: median,
        totalAttempts: rows.reduce((s, r) => s + r.attemptCount, 0),
      },
    };
  }

  private computeMedian(arr: number[]): number {
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 !== 0
      ? sorted[mid]
      : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
}
