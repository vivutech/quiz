import { Injectable, Logger } from '@nestjs/common';
import { ExamAttemptStatus, ExamType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * LevelAssessmentService — Phase 3 (Level axis).
 *
 * "Đề kiểm tra Level" dùng chung 1 engine cho 2 việc:
 *   - Placement Test  → học viên CHƯA có Level trong khoá → gán thẳng theo điểm.
 *   - Đánh giá định kỳ → học viên ĐÃ có Level → dịch ±1 bậc về phía kết quả mới
 *     (không nhảy thẳng — tránh sốc trải nghiệm nếu 1 bài tệ/ăn may).
 *
 * Không cần cron/lịch: HR tự soạn + publish đề LEVEL_ASSESSMENT khi nào thì
 * hệ thống xử lý khi đó, ngay khi attempt chuyển COMPLETED.
 *
 * @see docs/plan-nang-cap-level-placement-ai.md — Phase 3
 */
@Injectable()
export class LevelAssessmentService {
  private readonly logger = new Logger(LevelAssessmentService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Áp dụng kết quả 1 attempt LEVEL_ASSESSMENT đã COMPLETED. No-op (im lặng,
   * không throw) nếu: đề không phải LEVEL_ASSESSMENT, attempt chưa COMPLETED,
   * là preview, không xác định được course, khoá chưa cấu hình band, hoặc
   * ĐÃ áp dụng cho attempt này trước đó (idempotent — an toàn khi gọi lại
   * từ luồng regrade).
   *
   * Cố ý không throw lỗi nghiệp vụ ra ngoài — caller (exam-attempts.service)
   * gọi hàm này ở cuối luồng nộp/chấm bài, lỗi ở đây không được phép làm
   * hỏng luồng nộp bài của học viên.
   */
  async applyResult(attemptId: string): Promise<void> {
    try {
      await this.doApply(attemptId);
    } catch (e) {
      this.logger.error(
        `applyResult thất bại cho attempt ${attemptId}: ${e instanceof Error ? e.message : e}`,
      );
    }
  }

  private async doApply(attemptId: string): Promise<void> {
    const attempt = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      select: {
        id: true,
        userId: true,
        status: true,
        isPreview: true,
        totalScore: true,
        courseIdAtAttempt: true,
        exam: { select: { type: true } },
        examAttemptQuestions: { select: { points: true } },
      },
    });
    if (!attempt) return;
    if (attempt.exam.type !== ExamType.LEVEL_ASSESSMENT) return;
    if (attempt.status !== ExamAttemptStatus.COMPLETED) return;
    if (attempt.isPreview) return;
    if (!attempt.courseIdAtAttempt) return;

    // Idempotent guard — 1 attempt chỉ apply đúng 1 lần (kể cả khi giáo viên
    // regrade sau đó và gọi lại applyResult).
    const already = await this.prisma.userCourseLevelHistory.findFirst({
      where: { attemptId },
      select: { id: true },
    });
    if (already) return;

    const maxScore = attempt.examAttemptQuestions.reduce(
      (sum, q) => sum.add(q.points),
      new Prisma.Decimal(0),
    );
    if (maxScore.isZero()) return;

    const totalScore = attempt.totalScore ?? new Prisma.Decimal(0);
    const percent = totalScore.mul(100).div(maxScore);

    const bands = await this.prisma.courseLevelBand.findMany({
      where: { courseId: attempt.courseIdAtAttempt },
      include: { level: { select: { id: true, orderIndex: true } } },
      orderBy: { minPercent: 'desc' },
    });
    if (!bands.length) return;

    // Band cao nhất (minPercent lớn nhất) mà percent đạt được vẫn ≥ minPercent.
    const matched = bands.find((b) => b.minPercent.lte(percent));
    if (!matched) return;
    const resultLevelId = matched.levelId;
    const resultOrderIndex = matched.level.orderIndex;

    const current = await this.prisma.userCourseLevel.findUnique({
      where: {
        userId_courseId: { userId: attempt.userId, courseId: attempt.courseIdAtAttempt },
      },
      include: { level: { select: { id: true, orderIndex: true } } },
    });

    let toLevelId: string;
    let fromLevelId: string | null = null;
    let changeType: 'PLACEMENT' | 'PROMOTE' | 'DEMOTE' | 'KEEP';

    if (!current) {
      // Placement Test — chưa có Level trước đó → gán thẳng theo kết quả.
      toLevelId = resultLevelId;
      changeType = 'PLACEMENT';
    } else {
      fromLevelId = current.levelId;
      if (resultOrderIndex > current.level.orderIndex) {
        const next = await this.prisma.level.findFirst({
          where: { orderIndex: { gt: current.level.orderIndex } },
          orderBy: { orderIndex: 'asc' },
          select: { id: true },
        });
        toLevelId = next?.id ?? current.levelId;
        changeType = next ? 'PROMOTE' : 'KEEP';
      } else if (resultOrderIndex < current.level.orderIndex) {
        const prev = await this.prisma.level.findFirst({
          where: { orderIndex: { lt: current.level.orderIndex } },
          orderBy: { orderIndex: 'desc' },
          select: { id: true },
        });
        toLevelId = prev?.id ?? current.levelId;
        changeType = prev ? 'DEMOTE' : 'KEEP';
      } else {
        toLevelId = current.levelId;
        changeType = 'KEEP';
      }
    }

    await this.prisma.$transaction([
      this.prisma.userCourseLevel.upsert({
        where: {
          userId_courseId: { userId: attempt.userId, courseId: attempt.courseIdAtAttempt },
        },
        create: { userId: attempt.userId, courseId: attempt.courseIdAtAttempt, levelId: toLevelId },
        update: { levelId: toLevelId },
      }),
      this.prisma.userCourseLevelHistory.create({
        data: {
          userId: attempt.userId,
          courseId: attempt.courseIdAtAttempt,
          attemptId,
          fromLevelId,
          toLevelId,
          changeType,
        },
      }),
    ]);

    this.logger.log(
      `attempt=${attemptId} user=${attempt.userId} course=${attempt.courseIdAtAttempt} ` +
        `percent=${percent.toFixed(2)} ${changeType} ${fromLevelId ?? '∅'} → ${toLevelId}`,
    );
  }
}
