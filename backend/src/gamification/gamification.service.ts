import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * XP curve — số XP cần để lên level kế tiếp.
 * Level 1 → 2: 100 XP
 * Level n → n+1: 100 + (n-1) * 50 (tăng tuyến tính)
 *
 * Cumulative để đạt level N: sum_{i=1..N-1} (100 + (i-1)*50)
 */
export function levelFromXp(totalXp: number): number {
  let xpNeeded = 0;
  let level = 1;
  while (level < 100) {
    const toNext = 100 + (level - 1) * 50;
    if (totalXp < xpNeeded + toNext) break;
    xpNeeded += toNext;
    level += 1;
  }
  return level;
}

export function xpForNextLevel(currentLevel: number): number {
  return 100 + (currentLevel - 1) * 50;
}

export function xpProgressInLevel(totalXp: number): {
  level: number;
  xpInLevel: number;
  xpToNext: number;
  percent: number;
} {
  const level = levelFromXp(totalXp);
  let xpUpToLevel = 0;
  for (let l = 1; l < level; l++) xpUpToLevel += 100 + (l - 1) * 50;
  const xpInLevel = totalXp - xpUpToLevel;
  const xpToNext = xpForNextLevel(level);
  return {
    level,
    xpInLevel,
    xpToNext,
    percent: Math.round((xpInLevel / xpToNext) * 100),
  };
}

@Injectable()
export class GamificationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Cộng XP cho user, tự động cập nhật level + streak nếu cần.
   * Trả về { totalXp, newLevel, leveledUp }.
   */
  async awardXp(
    userId: string,
    amount: number,
    reason?: string,
  ): Promise<{ totalXp: number; newLevel: number; leveledUp: boolean }> {
    if (amount <= 0) {
      const u = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { totalXp: true, currentLevel: true },
      });
      return { totalXp: u.totalXp, newLevel: u.currentLevel, leveledUp: false };
    }

    // Atomic SQL-level increment to avoid lost updates under concurrency
    // (e.g. Quick Test bonus + practice answer firing within the same ms).
    // The level recompute is a follow-up best-effort update; if two requests
    // race on the level write, the loser's value is identical anyway since
    // levelFromXp is a pure function of totalXp.
    const oldLevel = (
      await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { currentLevel: true },
      })
    ).currentLevel;

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { totalXp: { increment: amount } },
      select: { totalXp: true, currentLevel: true },
    });

    const newLevel = levelFromXp(updated.totalXp);
    const leveledUp = newLevel > oldLevel;

    if (newLevel !== updated.currentLevel) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { currentLevel: newLevel },
      });
    }

    return { totalXp: updated.totalXp, newLevel, leveledUp };
  }

  /**
   * Cập nhật streak khi user có hoạt động trong ngày.
   * Logic:
   *  - Nếu lastActiveDate = hôm nay → không thay đổi
   *  - Nếu lastActiveDate = hôm qua → streakDays += 1
   *  - Khác (lâu rồi không hoạt động) → streakDays = 1 (reset)
   */
  async tickStreak(userId: string): Promise<{ streakDays: number; isNewDay: boolean }> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    // Compare-and-swap to prevent double-increment under concurrent quest
    // completions firing within the same ms. Each branch uses updateMany
    // with a status guard; if affectedRows=0 the CAS lost — fall through
    // to the next branch or return the canonical value.

    // Branch 1: already ticked today → no-op
    const sameDay = await this.prisma.user.updateMany({
      where: { id: userId, lastActiveDate: today },
      data: {},
    });
    if (sameDay.count > 0) {
      const u = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { streakDays: true },
      });
      return { streakDays: u.streakDays, isNewDay: false };
    }

    // Branch 2: last active was yesterday → atomic increment
    const continuing = await this.prisma.user.updateMany({
      where: { id: userId, lastActiveDate: yesterday },
      data: { streakDays: { increment: 1 }, lastActiveDate: today },
    });
    if (continuing.count > 0) {
      const u = await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { streakDays: true },
      });
      return { streakDays: u.streakDays, isNewDay: true };
    }

    // Branch 3: gap (or first time) → reset to 1
    await this.prisma.user.update({
      where: { id: userId },
      data: { streakDays: 1, lastActiveDate: today },
    });
    return { streakDays: 1, isNewDay: true };
  }

  /** Snapshot tổng quan gamification của user (cho widget) */
  async getStats(userId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        totalXp: true,
        currentLevel: true,
        streakDays: true,
        lastActiveDate: true,
      },
    });
    const progress = xpProgressInLevel(u.totalXp);
    return {
      totalXp: u.totalXp,
      level: progress.level,
      xpInLevel: progress.xpInLevel,
      xpToNext: progress.xpToNext,
      percentToNext: progress.percent,
      streakDays: u.streakDays,
      lastActiveDate: u.lastActiveDate,
    };
  }
}
