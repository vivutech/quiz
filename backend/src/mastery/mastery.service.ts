import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Spaced Repetition state cho user × question.
 * Áp dụng SM-2 simplified:
 *   - Đúng: ease += 0.1 (max 2.7), interval *= ease, masteryLevel tăng dần
 *   - Sai: ease -= 0.2 (min 1.3), interval = 1, consecutive = 0, masteryLevel giảm
 *   - Đúng 3 lần liên tiếp: masteryLevel = 3 → ngừng đưa vào wrong-review
 */
@Injectable()
export class MasteryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cập nhật mastery sau khi user trả lời 1 câu.
   * `isCorrect = null` (câu cần chấm tay) → không update.
   */
  async updateAfterAnswer(args: {
    userId: string;
    questionId: string;
    isCorrect: boolean | null;
  }): Promise<void> {
    if (args.isCorrect === null) return;

    const existing = await this.prisma.userQuestionMastery.findUnique({
      where: {
        userId_questionId: {
          userId: args.userId,
          questionId: args.questionId,
        },
      },
    });

    const now = new Date();
    const next = this.computeNext(
      {
        ease: existing ? Number(existing.ease) : 2.5,
        interval: existing?.interval ?? 1,
        reps: existing?.reps ?? 0,
        consecutiveCorrect: existing?.consecutiveCorrect ?? 0,
        masteryLevel: existing?.masteryLevel ?? 0,
      },
      args.isCorrect,
    );

    const totalAttempts = (existing?.totalAttempts ?? 0) + 1;
    const totalCorrect = (existing?.totalCorrect ?? 0) + (args.isCorrect ? 1 : 0);

    await this.prisma.userQuestionMastery.upsert({
      where: {
        userId_questionId: {
          userId: args.userId,
          questionId: args.questionId,
        },
      },
      create: {
        userId: args.userId,
        questionId: args.questionId,
        ease: new Prisma.Decimal(next.ease),
        interval: next.interval,
        reps: next.reps,
        consecutiveCorrect: next.consecutiveCorrect,
        totalAttempts,
        totalCorrect,
        masteryLevel: next.masteryLevel,
        lastReviewedAt: now,
        nextReviewAt: next.nextReviewAt,
      },
      update: {
        ease: new Prisma.Decimal(next.ease),
        interval: next.interval,
        reps: next.reps,
        consecutiveCorrect: next.consecutiveCorrect,
        totalAttempts,
        totalCorrect,
        masteryLevel: next.masteryLevel,
        lastReviewedAt: now,
        nextReviewAt: next.nextReviewAt,
      },
    });
  }

  /**
   * Đếm số câu sai cần ôn lại HÔM NAY.
   * Câu được tính nếu:
   *   - masteryLevel < 3 (chưa thuộc)
   *   - nextReviewAt <= now (đến hạn)
   */
  async countDueForReview(userId: string): Promise<number> {
    const now = new Date();
    return this.prisma.userQuestionMastery.count({
      where: {
        userId,
        masteryLevel: { lt: 3 },
        nextReviewAt: { lte: now },
      },
    });
  }

  /**
   * Lấy danh sách `limit` questionId cần ôn — ưu tiên masteryLevel thấp + nextReviewAt gần nhất.
   */
  async pickQuestionsForReview(userId: string, limit: number): Promise<string[]> {
    const now = new Date();
    const records = await this.prisma.userQuestionMastery.findMany({
      where: {
        userId,
        masteryLevel: { lt: 3 },
        // null nextReviewAt = câu mới làm sai lần đầu, vẫn cần ôn
        OR: [
          { nextReviewAt: { lte: now } },
          { nextReviewAt: null },
        ],
      },
      orderBy: [
        { masteryLevel: 'asc' },
        { nextReviewAt: 'asc' },
      ],
      take: limit,
      select: { questionId: true },
    });
    return records.map((r) => r.questionId);
  }

  // ── Algorithm core ────────────────────────────────────────────────────────

  private computeNext(
    prev: {
      ease: number;
      interval: number;
      reps: number;
      consecutiveCorrect: number;
      masteryLevel: number;
    },
    isCorrect: boolean,
  ): {
    ease: number;
    interval: number;
    reps: number;
    consecutiveCorrect: number;
    masteryLevel: number;
    nextReviewAt: Date | null;
  } {
    let { ease, interval, reps, consecutiveCorrect, masteryLevel } = prev;
    reps += 1;

    if (isCorrect) {
      consecutiveCorrect += 1;
      ease = Math.min(2.7, +(ease + 0.1).toFixed(2));
      interval = Math.max(1, Math.round(interval * ease));

      // masteryLevel tăng theo consecutiveCorrect: 1 → 1, 2 → 2, 3+ → 3
      if (consecutiveCorrect >= 3) masteryLevel = 3;
      else if (consecutiveCorrect === 2) masteryLevel = Math.max(masteryLevel, 2);
      else masteryLevel = Math.max(masteryLevel, 1);
    } else {
      consecutiveCorrect = 0;
      ease = Math.max(1.3, +(ease - 0.2).toFixed(2));
      interval = 1;
      masteryLevel = Math.max(0, masteryLevel - 1);
    }

    // Nếu đã thuộc (3) → không cần review nữa
    let nextReviewAt: Date | null = null;
    if (masteryLevel < 3) {
      const ms = interval * 24 * 60 * 60 * 1000;
      nextReviewAt = new Date(Date.now() + ms);
    }

    return { ease, interval, reps, consecutiveCorrect, masteryLevel, nextReviewAt };
  }
}
