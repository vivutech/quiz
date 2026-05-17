import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PracticeMode,
  PracticeSessionStatus,
  Prisma,
  type Question,
  QuestionDifficulty,
} from '@prisma/client';
import { GamificationService } from '../gamification/gamification.service';
import { PrismaService } from '../prisma/prisma.service';
import { PracticeSessionsService } from '../practice-sessions/practice-sessions.service';
import { shuffle, todayDateOnly } from '../common/utils/quiz-grading.util';

const QUICK_TEST_QUESTION_COUNT = 5;
const QUICK_TEST_BONUS_XP_PER_CORRECT = 10;
const HISTORY_WINDOW_DAYS = 30;

/**
 * Quick Test — phiên 5 câu / 60 giây hằng ngày.
 *
 * Triết lý:
 *  - 1 lần/ngày — service enforce qua check session DAILY_QUEST trong ngày
 *  - Câu hỏi tự động chọn theo lịch sử (top + weak + fresh) — KHÔNG có setup
 *  - Bonus XP: +10/câu đúng (sai = 0, không trừ) — award duy nhất khi finish
 *  - Reuse PracticeSession (mode=DAILY_QUEST) → thành tích tính chung với ôn luyện
 */
@Injectable()
export class QuickTestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly practice: PracticeSessionsService,
    private readonly gamification: GamificationService,
  ) {}

  /**
   * Trạng thái Quick Test hôm nay của user:
   *  - notStarted: chưa làm hôm nay → có thể start
   *  - inProgress: đang làm dở (kèm sessionId để FE redirect tiếp)
   *  - completed:  đã xong (kèm sessionId + bonusXp đã nhận)
   */
  async getTodayStatus(userId: string) {
    const today = todayDateOnly();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const session = await this.prisma.practiceSession.findFirst({
      where: {
        userId,
        mode: PracticeMode.DAILY_QUEST,
        startedAt: { gte: today, lt: tomorrow },
      },
      orderBy: { startedAt: 'desc' },
      select: {
        id: true,
        status: true,
        correctCount: true,
        totalQuestions: true,
        scorePercent: true,
        startedAt: true,
        finishedAt: true,
      },
    });

    if (!session) {
      return { state: 'notStarted' as const };
    }

    if (session.status === PracticeSessionStatus.IN_PROGRESS) {
      return {
        state: 'inProgress' as const,
        sessionId: session.id,
        startedAt: session.startedAt,
      };
    }

    // COMPLETED hoặc ABANDONED → coi như đã sử dụng quota hôm nay
    return {
      state: 'completed' as const,
      sessionId: session.id,
      correctCount: session.correctCount,
      totalQuestions: session.totalQuestions,
      scorePercent: session.scorePercent,
      bonusXp: session.correctCount * QUICK_TEST_BONUS_XP_PER_CORRECT,
      finishedAt: session.finishedAt,
    };
  }

  /**
   * Khởi tạo Quick Test mới cho hôm nay.
   * Conflict 409 nếu user đã làm hôm nay (1 lần/ngày).
   */
  async start(userId: string) {
    const today = todayDateOnly();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Idempotency: nếu đã có session DAILY_QUEST hôm nay
    const existing = await this.prisma.practiceSession.findFirst({
      where: {
        userId,
        mode: PracticeMode.DAILY_QUEST,
        startedAt: { gte: today, lt: tomorrow },
      },
      orderBy: { startedAt: 'desc' },
      select: { id: true, status: true },
    });

    if (existing) {
      if (existing.status === PracticeSessionStatus.IN_PROGRESS) {
        // Cho user resume — trả về session đang làm dở
        return this.practice.getSession(userId, existing.id);
      }
      throw new ConflictException(
        'Bạn đã hoàn thành Quick Test hôm nay. Hẹn gặp lại 0h ngày mai!',
      );
    }

    const questions = await this.pickQuickTestQuestions(userId);
    try {
      return await this.practice.createDailyQuestSession(userId, questions);
    } catch (e) {
      // Race-loser branch: a concurrent /quick-test/start beat us to the
      // DB-level unique index (practice_sessions_user_daily_quest_unique).
      // P2002 = Prisma unique-constraint violation. Re-query and behave like
      // we did at the top of this method.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const winner = await this.prisma.practiceSession.findFirst({
          where: {
            userId,
            mode: PracticeMode.DAILY_QUEST,
            startedAt: { gte: today, lt: tomorrow },
          },
          orderBy: { startedAt: 'desc' },
          select: { id: true, status: true },
        });
        if (winner?.status === PracticeSessionStatus.IN_PROGRESS) {
          return this.practice.getSession(userId, winner.id);
        }
        throw new ConflictException(
          'Bạn đã hoàn thành Quick Test hôm nay. Hẹn gặp lại 0h ngày mai!',
        );
      }
      throw e;
    }
  }

  /**
   * Kết thúc Quick Test:
   *  - Delegate tới PracticeSessionsService.finishSession (auto-grade + quest hooks)
   *  - Award bonus XP (+10 × correctCount) sau khi finish
   *  - Trả về summary với bonus XP
   */
  async finish(userId: string, sessionId: string) {
    const session = await this.prisma.practiceSession.findUnique({
      where: { id: sessionId },
      select: { userId: true, mode: true, status: true },
    });
    if (!session) throw new NotFoundException('Phiên không tồn tại.');
    if (session.userId !== userId) throw new ForbiddenException();
    if (session.mode !== PracticeMode.DAILY_QUEST) {
      throw new BadRequestException('Phiên này không phải Quick Test.');
    }

    const wasCompleted = session.status === PracticeSessionStatus.COMPLETED;
    const summary = await this.practice.finishSession(userId, sessionId);

    // Chỉ award bonus XP nếu đây là LẦN ĐẦU finish (idempotent)
    let bonusXp = 0;
    if (!wasCompleted) {
      bonusXp = summary.correctCount * QUICK_TEST_BONUS_XP_PER_CORRECT;
      if (bonusXp > 0) {
        await this.gamification.awardXp(
          userId,
          bonusXp,
          `quick_test_bonus:${summary.correctCount}/${summary.totalQuestions}`,
        );
      }
    }

    return {
      ...summary,
      bonusXp,
      bonusPerCorrect: QUICK_TEST_BONUS_XP_PER_CORRECT,
    };
  }

  // ── Algorithm: pick 5 questions ──────────────────────────────────────────

  /**
   * Thuật toán chọn 5 câu cho Quick Test:
   *  - 2 câu từ TOP topic (topic user làm nhiều nhất 30d)
   *  - 2 câu từ WEAK topic (accuracy thấp nhất, ≥5 lần làm trong 30d)
   *  - 1 câu từ FRESH topic (cùng Category với TOP, chưa làm trong 30d)
   *
   * Fallback nếu user chưa có lịch sử:
   *  - Random 5 câu EASY/MEDIUM từ ngân hàng câu hỏi
   */
  private async pickQuickTestQuestions(userId: string): Promise<Array<Question & { chapter: { subjectId: string } | null }>> {
    const since = new Date(Date.now() - HISTORY_WINDOW_DAYS * 24 * 60 * 60 * 1000);

    // 1. Aggregate stats per topic từ practice session questions trong 30d
    const psqStats = await this.prisma.practiceSessionQuestion.findMany({
      where: {
        session: { userId, startedAt: { gte: since } },
        answeredAt: { not: null },
      },
      select: {
        questionSnapshot: true,
        isCorrect: true,
      },
    });

    const subjectStats = new Map<string, { total: number; correct: number }>();
    for (const psq of psqStats) {
      const snap = psq.questionSnapshot as Record<string, unknown> | null;
      const tid = snap?.topicId as string | undefined;
      if (!tid) continue;
      const entry = subjectStats.get(tid) ?? { total: 0, correct: 0 };
      entry.total += 1;
      if (psq.isCorrect === true) entry.correct += 1;
      subjectStats.set(tid, entry);
    }

    // 2. Fallback nếu chưa có lịch sử
    if (subjectStats.size === 0) {
      return this.fallbackPickQuestions();
    }

    // 3. TOP topics: sort by total desc → top 1
    const sortedByActivity = Array.from(subjectStats.entries()).sort(
      (a, b) => b[1].total - a[1].total,
    );
    const topTopicId = sortedByActivity[0]?.[0];

    // 4. WEAK topic: lowest accuracy với total >= 5, khác topTopic
    const weakCandidates = Array.from(subjectStats.entries())
      .filter(([id, s]) => s.total >= 5 && id !== topTopicId)
      .sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total);
    const weakTopicId = weakCandidates[0]?.[0];

    // 5. FRESH topic: cùng Category với TOP, chưa làm trong 30d, có ≥1 câu hỏi
    let freshTopicId: string | undefined;
    if (topTopicId) {
      const topTopic = await this.prisma.subject.findUnique({
        where: { id: topTopicId },
        select: { categoryId: true },
      });
      if (topTopic) {
        const freshCandidates = await this.prisma.subject.findMany({
          where: {
            categoryId: topTopic.categoryId,
            id: { notIn: Array.from(subjectStats.keys()) },
            // subject.questions back-relation removed; filter qua chapters chain
            chapters: {
              some: {
                questions: { some: { correctAnswer: { not: Prisma.JsonNull } } },
              },
            },
          },
          select: { id: true },
          take: 10,
        });
        if (freshCandidates.length > 0) {
          const pickIdx = Math.floor(Math.random() * freshCandidates.length);
          freshTopicId = freshCandidates[pickIdx].id;
        }
      }
    }

    // 6. Allocate 5 câu theo plan: 2 top + 2 weak + 1 fresh
    //    Nếu thiếu topic nào (vd user chưa đủ data) → redistribute sang topic còn lại
    const plan: Array<{ topicId: string; count: number; label: 'TOP' | 'WEAK' | 'FRESH' }> = [];
    let remaining = QUICK_TEST_QUESTION_COUNT;

    if (topTopicId) {
      plan.push({ topicId: topTopicId, count: 2, label: 'TOP' });
      remaining -= 2;
    }
    if (weakTopicId && remaining > 0) {
      const c = Math.min(2, remaining);
      plan.push({ topicId: weakTopicId, count: c, label: 'WEAK' });
      remaining -= c;
    }
    if (freshTopicId && remaining > 0) {
      plan.push({ topicId: freshTopicId, count: 1, label: 'FRESH' });
      remaining -= 1;
    }
    // Nếu vẫn còn thiếu → bù vào TOP topic (hoặc bất kỳ topic đầu tiên trong plan)
    if (remaining > 0 && plan.length > 0) {
      plan[0].count += remaining;
      remaining = 0;
    }

    // 7. Fetch questions cho từng entry trong plan
    const result: Array<Question & { chapter: { subjectId: string } | null }> = [];
    const usedIds = new Set<string>();
    for (const entry of plan) {
      const pool = await this.prisma.question.findMany({
        where: {
          chapter: { subjectId: entry.topicId },
          correctAnswer: { not: Prisma.JsonNull },
          NOT: { id: { in: Array.from(usedIds) } },
        },
        include: { chapter: { select: { subjectId: true } } },
        // Ưu tiên EASY/MEDIUM cho TOP/FRESH, MEDIUM/HARD cho WEAK (rèn lại điểm yếu)
        ...(entry.label === 'WEAK'
          ? { orderBy: { difficulty: 'desc' as const } }
          : {}),
        take: 30,
      });
      const picked = shuffle(pool).slice(0, entry.count);
      picked.forEach((q) => usedIds.add(q.id));
      result.push(...picked);
    }

    // 8. Nếu vẫn chưa đủ 5 câu (vd topic ít câu hỏi) → bù từ topics nào có hàng
    if (result.length < QUICK_TEST_QUESTION_COUNT) {
      const more = await this.prisma.question.findMany({
        where: {
          chapter: { subjectId: { in: Array.from(subjectStats.keys()) } },
          correctAnswer: { not: Prisma.JsonNull },
          NOT: { id: { in: Array.from(usedIds) } },
        },
        include: { chapter: { select: { subjectId: true } } },
        take: 30,
      });
      const filler = shuffle(more).slice(0, QUICK_TEST_QUESTION_COUNT - result.length);
      result.push(...filler);
    }

    // 9. Last resort: bất kỳ câu nào trong ngân hàng
    if (result.length < QUICK_TEST_QUESTION_COUNT) {
      const last = await this.prisma.question.findMany({
        where: {
          correctAnswer: { not: Prisma.JsonNull },
          NOT: { id: { in: Array.from(usedIds) } },
        },
        include: { chapter: { select: { subjectId: true } } },
        take: 30,
      });
      const filler = shuffle(last).slice(0, QUICK_TEST_QUESTION_COUNT - result.length);
      result.push(...filler);
    }

    // Shuffle final để user không đoán được pattern (top → weak → fresh)
    return shuffle(result.slice(0, QUICK_TEST_QUESTION_COUNT));
  }

  /** Khi user chưa có lịch sử ôn luyện — random 5 câu EASY/MEDIUM. */
  private async fallbackPickQuestions(): Promise<Array<Question & { chapter: { subjectId: string } | null }>> {
    const pool = await this.prisma.question.findMany({
      where: {
        difficulty: { in: [QuestionDifficulty.EASY, QuestionDifficulty.MEDIUM] },
        correctAnswer: { not: Prisma.JsonNull },
      },
      include: { chapter: { select: { subjectId: true } } },
      take: 100,
    });
    if (pool.length < QUICK_TEST_QUESTION_COUNT) {
      // Cần fallback xa hơn — bỏ filter difficulty
      const wider = await this.prisma.question.findMany({
        where: { correctAnswer: { not: Prisma.JsonNull } },
        include: { chapter: { select: { subjectId: true } } },
        take: 100,
      });
      return shuffle(wider).slice(0, QUICK_TEST_QUESTION_COUNT);
    }
    return shuffle(pool).slice(0, QUICK_TEST_QUESTION_COUNT);
  }
}
