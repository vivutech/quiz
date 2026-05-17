import { Injectable, NotFoundException } from '@nestjs/common';
import { DailyQuestStatus, DailyQuestType, PracticeMode, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GamificationService } from '../gamification/gamification.service';
import { todayDateOnly } from '../common/utils/quiz-grading.util';

/**
 * Cấu hình quest mặc định mỗi ngày — 4 quest 1 user.
 * Có thể chuyển sang AppSetting trong tương lai để admin tuỳ chỉnh.
 */
export const QUEST_CONFIG: Record<
  DailyQuestType,
  { target: number; reward: number; title: string; description: string }
> = {
  QUICK_TEST: {
    target: 1,
    reward: 50,
    title: 'Quick Test ⚡',
    description: 'Hoàn thành Quick Test hôm nay — 5 câu / 60 giây',
  },
  PRACTICE_N: {
    target: 10,
    reward: 30,
    title: 'Ôn 10 câu 📚',
    description: 'Trả lời ít nhất 10 câu trong các phiên ôn luyện hôm nay',
  },
  NEW_TOPIC: {
    target: 1,
    reward: 40,
    title: 'Khám phá chủ đề mới ⚡',
    description: 'Ôn 1 chủ đề bạn chưa từng làm trong 7 ngày qua',
  },
  STREAK_KEEP: {
    target: 1,
    reward: 20,
    title: 'Giữ streak 🔥',
    description: 'Hoàn thành ít nhất 1 phiên trong ngày để giữ chuỗi',
  },
};

const QUEST_ORDER: DailyQuestType[] = ['QUICK_TEST', 'PRACTICE_N', 'NEW_TOPIC', 'STREAK_KEEP'];

@Injectable()
export class DailyQuestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gamification: GamificationService,
  ) {}

  /**
   * Lấy quest hôm nay — auto generate 4 quest nếu chưa có.
   */
  async getTodayQuests(userId: string) {
    const today = todayDateOnly();
    const existing = await this.prisma.dailyQuest.findMany({
      where: { userId, questDate: today },
      orderBy: { createdAt: 'asc' },
    });

    if (existing.length === 0) {
      // Generate
      await this.prisma.dailyQuest.createMany({
        data: QUEST_ORDER.map((type) => ({
          userId,
          questDate: today,
          questType: type,
          targetValue: QUEST_CONFIG[type].target,
          rewardXp: QUEST_CONFIG[type].reward,
        })),
        skipDuplicates: true,
      });
    }

    const quests = await this.prisma.dailyQuest.findMany({
      where: { userId, questDate: today },
      orderBy: { createdAt: 'asc' },
    });

    return quests.map((q) => ({
      ...q,
      title: QUEST_CONFIG[q.questType].title,
      description: QUEST_CONFIG[q.questType].description,
      progress: q.targetValue > 0 ? Math.min(100, Math.round((q.currentValue / q.targetValue) * 100)) : 0,
    }));
  }

  /**
   * Hook gọi sau khi user trả lời 1 câu trong PracticeSession.
   * Cập nhật progress của các quest liên quan + thưởng XP nếu hoàn thành.
   *
   * Trả về danh sách quest VỪA HOÀN THÀNH trong lần gọi này (để FE hiện toast).
   */
  async onAnswerSubmitted(args: {
    userId: string;
    sessionId: string;
    isCorrect: boolean | null;
  }): Promise<Array<{ type: DailyQuestType; rewardXp: number; title: string }>> {
    const today = todayDateOnly();

    // Đảm bảo quest hôm nay tồn tại (lazy-generate)
    await this.getTodayQuests(args.userId);

    const completed: Array<{ type: DailyQuestType; rewardXp: number; title: string }> = [];

    // Quest PRACTICE_N: tăng currentValue mỗi lần trả lời (kể cả sai)
    const practice = await this.tryIncrement(args.userId, today, 'PRACTICE_N', 1);
    if (practice.justCompleted) {
      completed.push({ type: 'PRACTICE_N', rewardXp: practice.rewardXp, title: QUEST_CONFIG.PRACTICE_N.title });
    }

    // Quest STREAK_KEEP: chỉ cần 1 lần là hoàn thành
    const streak = await this.tryIncrement(args.userId, today, 'STREAK_KEEP', 1);
    if (streak.justCompleted) {
      completed.push({ type: 'STREAK_KEEP', rewardXp: streak.rewardXp, title: QUEST_CONFIG.STREAK_KEEP.title });
    }

    return completed;
  }

  /**
   * Hook gọi khi user kết thúc PracticeSession.
   * Quest QUICK_TEST: hoàn thành khi phiên có mode=DAILY_QUEST (chỉ có Quick Test mới
   *                   tạo session với mode này — phiên ôn luyện 5 câu thường KHÔNG kích hoạt).
   * Quest NEW_TOPIC: hoàn thành nếu phiên có topic chưa làm trong 7 ngày qua.
   */
  async onSessionFinished(args: {
    userId: string;
    sessionId: string;
    mode: PracticeMode;
    totalQuestions: number;
    timeLimitMins: number | null;
    subjectIds: string[];
  }): Promise<Array<{ type: DailyQuestType; rewardXp: number; title: string }>> {
    const today = todayDateOnly();
    await this.getTodayQuests(args.userId);
    const completed: Array<{ type: DailyQuestType; rewardXp: number; title: string }> = [];

    // QUICK_TEST: chỉ tick khi đúng phiên Quick Test (mode=DAILY_QUEST)
    if (args.mode === PracticeMode.DAILY_QUEST) {
      const r = await this.tryIncrement(args.userId, today, 'QUICK_TEST', 1);
      if (r.justCompleted) {
        completed.push({ type: 'QUICK_TEST', rewardXp: r.rewardXp, title: QUEST_CONFIG.QUICK_TEST.title });
      }
    }

    // NEW_TOPIC: kiểm tra trong 7 ngày qua user đã ôn topic này chưa
    if (args.subjectIds.length > 0) {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const prior = await this.prisma.practiceSession.findFirst({
        where: {
          userId: args.userId,
          startedAt: { gte: sevenDaysAgo, lt: today },
          subjectIds: { hasSome: args.subjectIds },
        },
        select: { id: true },
      });
      if (!prior) {
        const r = await this.tryIncrement(args.userId, today, 'NEW_TOPIC', 1);
        if (r.justCompleted) {
          completed.push({ type: 'NEW_TOPIC', rewardXp: r.rewardXp, title: QUEST_CONFIG.NEW_TOPIC.title });
        }
      }
    }

    return completed;
  }

  /**
   * Tăng currentValue của 1 quest, đánh dấu COMPLETED + thưởng XP nếu chạm target.
   * Idempotent: nếu đã COMPLETED → không làm gì.
   */
  private async tryIncrement(
    userId: string,
    questDate: Date,
    type: DailyQuestType,
    amount: number,
  ): Promise<{ justCompleted: boolean; rewardXp: number }> {
    // Read once for early-exit + reward amount; the actual mutation uses
    // updateMany with a status guard (CAS) to prevent double-increment under
    // concurrent answers within the same ms.
    const quest = await this.prisma.dailyQuest.findUnique({
      where: {
        userId_questDate_questType: { userId, questDate, questType: type },
      },
      select: {
        id: true,
        status: true,
        currentValue: true,
        targetValue: true,
        rewardXp: true,
      },
    });
    if (!quest || quest.status !== DailyQuestStatus.ACTIVE) {
      return { justCompleted: false, rewardXp: 0 };
    }

    // Atomic increment, capped at target. We compute the increment delta
    // (amount may overshoot the target) and apply it only if status is still
    // ACTIVE — which means no other concurrent call has marked it COMPLETED.
    const remaining = quest.targetValue - quest.currentValue;
    const delta = Math.min(amount, remaining);
    if (delta <= 0) {
      return { justCompleted: false, rewardXp: 0 };
    }
    const willComplete = quest.currentValue + delta >= quest.targetValue;

    const updated = await this.prisma.dailyQuest.updateMany({
      where: { id: quest.id, status: DailyQuestStatus.ACTIVE },
      data: {
        currentValue: { increment: delta },
        // Only the call that pushes the counter ≥ target gets credit for
        // completing. updateMany with status=ACTIVE guard ensures only one
        // concurrent caller transitions the quest to COMPLETED.
        ...(willComplete
          ? {
              status: DailyQuestStatus.COMPLETED,
              completedAt: new Date(),
            }
          : {}),
      },
    });

    // CAS lost → another concurrent call already completed this quest.
    if (updated.count === 0) {
      return { justCompleted: false, rewardXp: 0 };
    }

    if (willComplete) {
      await this.gamification.awardXp(userId, quest.rewardXp, `daily_quest:${type}`);
      // tickStreak tự xử lý logic ngày — STREAK_KEEP completed = ngày hoạt động
      await this.gamification.tickStreak(userId);
      return { justCompleted: true, rewardXp: quest.rewardXp };
    }

    return { justCompleted: false, rewardXp: quest.rewardXp };
  }
}
