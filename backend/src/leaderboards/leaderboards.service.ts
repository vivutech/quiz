import { Injectable, NotFoundException } from '@nestjs/common';
import { ContestRankCriteria, ContestStatus, ExamAttemptStatus, ExamType, UserRole } from '@prisma/client';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';

// ── Types ────────────────────────────────────────────────────────────────────

export type Period = '7d' | '30d' | 'all';

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  fullName: string;
  departmentName: string | null;
  avatarUrl?: string | null;
  /** Tuỳ scope — điểm thi / điểm tổng / điểm cuộc thi */
  score: number;
  /** Số lượt thi hoàn thành (overall scope) */
  completedAttempts?: number;
  /** Tỉ lệ đúng 0-100 (overall + exam scope) */
  correctRate?: number;
  /** Thời gian làm bài (giây, exam scope) */
  durationSeconds?: number;
  isMe: boolean;
}

export interface LeaderboardResult {
  rows: LeaderboardEntry[];
  /** Bản ghi của người dùng hiện tại (nếu ngoài top-N) */
  me: LeaderboardEntry | null;
  total: number;
}

export interface AvailableExam {
  examId: string;
  title: string;
  type: ExamType;
}

export interface AvailableContest {
  contestId: string;
  title: string;
  status: ContestStatus;
  endAt: Date;
  leaderboardEnabled: boolean;
  announceAfterEnd: boolean;
  rankCriteria: ContestRankCriteria;
}

// ── Service ──────────────────────────────────────────────────────────────────

@Injectable()
export class LeaderboardsService {
  private static readonly DEFAULT_LIMIT = 50;

  constructor(private readonly prisma: PrismaService) {}

  // ─── Overall ─────────────────────────────────────────────────────────────

  /**
   * Bảng xếp hạng toàn hệ thống.
   * Công thức: completedAttempts * 10 + avgScore * 20 + correctRate * 100
   *
   * @param period  '7d' | '30d' | 'all'
   * @param departmentId  lọc theo đơn vị (null = tất cả)
   * @param limit   top-N
   * @param userId  id người dùng hiện tại (để tính isMe & me entry)
   */
  async getOverall(
    userId: string,
    period: Period,
    departmentId: string | null,
    limit: number,
  ): Promise<LeaderboardResult> {
    const since = this.periodToDate(period);

    // Lấy tất cả COMPLETED attempts theo filter
    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        status: ExamAttemptStatus.COMPLETED,
        isPreview: false, // exclude teacher preview attempts
        ...(since ? { endTime: { gte: since } } : {}),
        ...(departmentId ? { departmentIdAtAttempt: departmentId } : {}),
        // Chỉ đề ngoài cuộc thi (contestId = null)
        exam: { contestId: null },
      },
      select: {
        userId: true,
        totalScore: true,
        endTime: true,
        departmentIdAtAttempt: true,
        user: { select: { fullName: true, department: { select: { name: true } } } },
        attemptDetails: { select: { isCorrect: true } },
        examAttemptQuestions: { select: { points: true } },
      },
    });

    // Gom nhóm theo userId
    const map = new Map<string, {
      fullName: string;
      departmentName: string | null;
      totalScore: number;
      completedAttempts: number;
      totalCorrect: number;
      totalQuestions: number;
    }>();

    for (const a of attempts) {
      const existing = map.get(a.userId);
      const correct = a.attemptDetails.filter((d) => d.isCorrect === true).length;
      const total = a.attemptDetails.length;
      const score = Number(a.totalScore ?? 0);

      if (!existing) {
        map.set(a.userId, {
          fullName: a.user.fullName,
          departmentName: a.user.department?.name ?? null,
          totalScore: score,
          completedAttempts: 1,
          totalCorrect: correct,
          totalQuestions: total,
        });
      } else {
        existing.totalScore += score;
        existing.completedAttempts += 1;
        existing.totalCorrect += correct;
        existing.totalQuestions += total;
      }
    }

    // Tính điểm tổng hợp
    const scored = Array.from(map.entries()).map(([uid, v]) => {
      const avgScore = v.completedAttempts > 0 ? v.totalScore / v.completedAttempts : 0;
      const correctRate = v.totalQuestions > 0 ? (v.totalCorrect / v.totalQuestions) * 100 : 0;
      const composite = v.completedAttempts * 10 + avgScore * 20 + correctRate * 100;
      return {
        userId: uid,
        fullName: v.fullName,
        departmentName: v.departmentName,
        score: Math.round(composite * 100) / 100,
        completedAttempts: v.completedAttempts,
        correctRate: Math.round(correctRate * 10) / 10,
        composite,
      };
    });

    // Sắp xếp: composite DESC
    scored.sort((a, b) => b.composite - a.composite);

    return this.buildResult(scored, userId, limit, (entry, rank) => ({
      rank,
      userId: entry.userId,
      fullName: entry.fullName,
      departmentName: entry.departmentName,
      score: entry.score,
      completedAttempts: entry.completedAttempts,
      correctRate: entry.correctRate,
      isMe: entry.userId === userId,
    }));
  }

  // ─── Exam scope ───────────────────────────────────────────────────────────

  /**
   * Bảng xếp hạng theo đề thi.
   * Lấy lượt tốt nhất (điểm cao nhất; nếu bằng → thời gian ngắn nhất).
   */
  async getByExam(
    userId: string,
    examId: string,
    departmentId: string | null,
    limit: number,
  ): Promise<LeaderboardResult> {
    // Kiểm tra exam tồn tại và là public (contestId = null)
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, contestId: null },
    });
    if (!exam) throw new NotFoundException('Đề thi không tồn tại');

    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        examId,
        status: ExamAttemptStatus.COMPLETED,
        isPreview: false,
        ...(departmentId ? { departmentIdAtAttempt: departmentId } : {}),
      },
      select: {
        userId: true,
        totalScore: true,
        startTime: true,
        endTime: true,
        departmentIdAtAttempt: true,
        user: { select: { fullName: true, department: { select: { name: true } } } },
        attemptDetails: { select: { isCorrect: true } },
      },
      orderBy: [{ totalScore: 'desc' }, { endTime: 'asc' }],
    });

    // Best attempt per user
    const bestMap = new Map<string, typeof attempts[0]>();
    for (const a of attempts) {
      if (!bestMap.has(a.userId)) {
        bestMap.set(a.userId, a); // đã sort nên phần tử đầu là tốt nhất
      }
    }

    const scored = Array.from(bestMap.values()).map((a) => {
      const correct = a.attemptDetails.filter((d) => d.isCorrect === true).length;
      const total = a.attemptDetails.length;
      const correctRate = total > 0 ? (correct / total) * 100 : 0;
      const durationSeconds = a.endTime
        ? Math.max(0, Math.floor((a.endTime.getTime() - a.startTime.getTime()) / 1000))
        : 99999;
      return {
        userId: a.userId,
        fullName: a.user.fullName,
        departmentName: a.user.department?.name ?? null,
        score: Number(a.totalScore ?? 0),
        correctRate: Math.round(correctRate * 10) / 10,
        durationSeconds,
        // Tie-break key: score DESC, duration ASC
        sortKey1: -Number(a.totalScore ?? 0),
        sortKey2: durationSeconds,
      };
    });

    scored.sort((a, b) => a.sortKey1 - b.sortKey1 || a.sortKey2 - b.sortKey2);

    return this.buildResult(scored, userId, limit, (entry, rank) => ({
      rank,
      userId: entry.userId,
      fullName: entry.fullName,
      departmentName: entry.departmentName,
      score: entry.score,
      correctRate: entry.correctRate,
      durationSeconds: entry.durationSeconds,
      isMe: entry.userId === userId,
    }));
  }

  // ─── Contest scope ────────────────────────────────────────────────────────

  /**
   * Bảng xếp hạng cuộc thi.
   * Gate: nếu announceAfterEnd = true và cuộc thi chưa kết thúc → null (gated)
   */
  async getByContest(
    userId: string,
    contestId: string,
    limit: number,
  ): Promise<LeaderboardResult & { gated: boolean; contest: AvailableContest }> {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      include: { internalExam: true },
    });
    if (!contest) throw new NotFoundException('Cuộc thi không tồn tại');

    const now = new Date();
    const ended = contest.endAt <= now;
    const gated = contest.announceAfterEnd && !ended;

    const meta: AvailableContest = {
      contestId: contest.id,
      title: contest.title.replace(/^SEED:\s*/i, ''),
      status: contest.status,
      endAt: contest.endAt,
      leaderboardEnabled: contest.leaderboardEnabled,
      announceAfterEnd: contest.announceAfterEnd,
      rankCriteria: contest.rankCriteria,
    };

    if (!contest.leaderboardEnabled) {
      return { rows: [], me: null, total: 0, gated: false, contest: meta };
    }

    if (gated) {
      return { rows: [], me: null, total: 0, gated: true, contest: meta };
    }

    // Lấy internal exam
    if (!contest.internalExam) {
      return { rows: [], me: null, total: 0, gated: false, contest: meta };
    }

    const examId = contest.internalExam.id;

    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId, status: ExamAttemptStatus.COMPLETED, isPreview: false },
      select: {
        userId: true,
        totalScore: true,
        startTime: true,
        endTime: true,
        user: { select: { fullName: true, department: { select: { name: true } } } },
      },
      orderBy: [{ totalScore: 'desc' }, { endTime: 'asc' }],
    });

    // Best attempt per user
    const bestMap = new Map<string, typeof attempts[0]>();
    for (const a of attempts) {
      if (!bestMap.has(a.userId)) {
        bestMap.set(a.userId, a);
      }
    }

    let scored = Array.from(bestMap.values()).map((a) => ({
      userId: a.userId,
      fullName: a.user.fullName,
      departmentName: a.user.department?.name ?? null,
      score: Number(a.totalScore ?? 0),
      durationSeconds: a.endTime
        ? Math.floor((a.endTime.getTime() - a.startTime.getTime()) / 1000)
        : 99999,
      submittedAt: a.endTime ?? new Date(0),
    }));

    // Sort theo rankCriteria
    switch (contest.rankCriteria) {
      case ContestRankCriteria.TIME:
        scored.sort((a, b) => a.durationSeconds - b.durationSeconds || b.score - a.score);
        break;
      case ContestRankCriteria.EARLIEST:
        scored.sort(
          (a, b) => a.submittedAt.getTime() - b.submittedAt.getTime() || b.score - a.score,
        );
        break;
      case ContestRankCriteria.SCORE:
      default:
        scored.sort((a, b) => b.score - a.score || a.durationSeconds - b.durationSeconds);
        break;
    }

    return {
      ...this.buildResult(scored, userId, limit, (entry, rank) => ({
        rank,
        userId: entry.userId,
        fullName: entry.fullName,
        departmentName: entry.departmentName,
        score: entry.score,
        durationSeconds: entry.durationSeconds,
        isMe: entry.userId === userId,
      })),
      gated: false,
      contest: meta,
    };
  }

  // ─── Available selectors ─────────────────────────────────────────────────

  async getAvailableExams(user: AuthUser): Promise<AvailableExam[]> {
    // Chỉ PRACTICE + MOCK (có ít nhất 1 COMPLETED attempt)
    const exams = await this.prisma.exam.findMany({
      where: {
        contestId: null,
        status: 'PUBLISHED',
        type: { in: ['PRACTICE', 'MOCK'] },
        attempts: { some: { status: ExamAttemptStatus.COMPLETED } },
      },
      select: { id: true, title: true, type: true },
      orderBy: { title: 'asc' },
    });
    return exams.map((e) => ({ examId: e.id, title: e.title.replace(/^SEED:\s*/i, ''), type: e.type }));
  }

  async getAvailableContests(): Promise<AvailableContest[]> {
    const contests = await this.prisma.contest.findMany({
      where: {
        status: { in: [ContestStatus.PUBLISHED, ContestStatus.ARCHIVED] },
        leaderboardEnabled: true,
      },
      select: {
        id: true,
        title: true,
        status: true,
        endAt: true,
        leaderboardEnabled: true,
        announceAfterEnd: true,
        rankCriteria: true,
      },
      orderBy: { endAt: 'desc' },
    });
    return contests.map((c) => ({
      contestId: c.id,
      title: c.title.replace(/^SEED:\s*/i, ''),
      status: c.status,
      endAt: c.endAt,
      leaderboardEnabled: c.leaderboardEnabled,
      announceAfterEnd: c.announceAfterEnd,
      rankCriteria: c.rankCriteria,
    }));
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private periodToDate(period: Period): Date | null {
    if (period === 'all') return null;
    const d = new Date();
    if (period === '7d') d.setDate(d.getDate() - 7);
    else if (period === '30d') d.setDate(d.getDate() - 30);
    return d;
  }

  private buildResult<T extends { userId: string }>(
    sorted: T[],
    currentUserId: string,
    limit: number,
    toEntry: (item: T, rank: number) => LeaderboardEntry,
  ): LeaderboardResult {
    const top = sorted.slice(0, limit);
    const rows = top.map((item, idx) => toEntry(item, idx + 1));

    // Tìm "me" nếu nằm ngoài top-N
    const meIdx = sorted.findIndex((s) => s.userId === currentUserId);
    let me: LeaderboardEntry | null = null;
    if (meIdx >= limit && meIdx !== -1) {
      me = toEntry(sorted[meIdx], meIdx + 1);
    }

    return { rows, me, total: sorted.length };
  }
}
