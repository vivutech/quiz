import { Injectable } from '@nestjs/common';
import { ExamAttemptStatus, QuestionDifficulty } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Rule-based pass prediction (v1).
 *
 * Score = 0.4 × accuracy_30d
 *       + 0.2 × consistency_30d (số ngày học liên tiếp / 14 ngày)
 *       + 0.2 × topic_coverage  (% chủ đề user đã chạm tới ≥ 5 câu trong 30 ngày)
 *       + 0.2 × hard_question_acc
 *
 * Mapping:
 *   ≥ 0.85 → 90% (rất khả quan)
 *   0.70..0.84 → 70%
 *   0.55..0.69 → 50%
 *   < 0.55 → 30%
 *
 * UI hiển thị kèm disclaimer: "Dự đoán tham khảo, kết quả thật phụ thuộc nhiều yếu tố."
 */

export type PredictionBreakdown = {
  /** % dự đoán đỗ (30/50/70/90) */
  passProbability: number;
  /** Nhãn cấp độ */
  level: 'low' | 'mid' | 'good' | 'excellent';
  /** Score thô [0..1] */
  scoreRaw: number;
  factors: {
    accuracy30d: { value: number; weight: number; contribution: number; label: string };
    consistency: { value: number; weight: number; contribution: number; label: string };
    topicCoverage: { value: number; weight: number; contribution: number; label: string };
    hardAccuracy: { value: number; weight: number; contribution: number; label: string };
  };
  /** Câu mạnh / yếu để FE hiển thị gợi ý */
  strengths: { topicId: string; topicName: string; accuracy: number }[];
  weaknesses: { topicId: string; topicName: string; accuracy: number; suggestion: string }[];
  /** Tổng số lượt đã làm (cho user thấy độ tin cậy) */
  totalAttempts: number;
  /** Khuyến nghị tổng thể */
  recommendation: string;
};

@Injectable()
export class PredictionsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Tính dự đoán đỗ tổng quát cho user dựa trên 30 ngày gần nhất.
   *
   * Note: target-exam-specific prediction (filter theo 1 đề cụ thể) đã được
   * đề xuất trong Phase 3 nhưng chưa wire — bỏ khỏi public API để tránh
   * tham số silently-ignored. Nếu cần phục hồi, thêm lại args.targetExamId
   * + filter `examAttempt.where.examId` + invalidate cache.
   */
  async computePassProbability(args: {
    userId: string;
  }): Promise<PredictionBreakdown> {
    const since30d = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // ── 1. Fetch attempts trong 30 ngày qua ───────────────────────────────
    const attempts = await this.prisma.examAttempt.findMany({
      where: {
        userId: args.userId,
        startTime: { gte: since30d },
        status: { in: [ExamAttemptStatus.COMPLETED, ExamAttemptStatus.PENDING_GRADING] },
        isPreview: false,
      },
      select: {
        id: true,
        examId: true,
        startTime: true,
        attemptDetails: {
          select: {
            isCorrect: true,
            question: { select: { difficulty: true, topicId: true } },
          },
        },
      },
    });

    // Practice sessions cũng tính
    const practiceSessions = await this.prisma.practiceSession.findMany({
      where: {
        userId: args.userId,
        startedAt: { gte: since30d },
        status: 'COMPLETED',
      },
      select: {
        id: true,
        startedAt: true,
        questions: {
          select: {
            isCorrect: true,
            question: { select: { difficulty: true, topicId: true } },
          },
        },
      },
    });

    // Combine into uniform list of "graded answers"
    type Ans = { isCorrect: boolean | null; difficulty: QuestionDifficulty; topicId: string; date: Date };
    const allAnswers: Ans[] = [];
    for (const a of attempts) {
      for (const d of a.attemptDetails) {
        if (d.question) {
          allAnswers.push({
            isCorrect: d.isCorrect,
            difficulty: d.question.difficulty,
            topicId: d.question.topicId,
            date: a.startTime,
          });
        }
      }
    }
    for (const s of practiceSessions) {
      for (const q of s.questions) {
        if (q.question) {
          allAnswers.push({
            isCorrect: q.isCorrect,
            difficulty: q.question.difficulty,
            topicId: q.question.topicId,
            date: s.startedAt,
          });
        }
      }
    }

    const totalAttempts = attempts.length + practiceSessions.length;
    const gradedAnswers = allAnswers.filter((a) => a.isCorrect !== null);

    // Insufficient data → trả low confidence
    if (gradedAnswers.length < 10) {
      return this.lowConfidence(totalAttempts);
    }

    // ── 2. Tính các factors ───────────────────────────────────────────────
    const correctCount = gradedAnswers.filter((a) => a.isCorrect === true).length;
    const accuracy30d = correctCount / gradedAnswers.length;

    // Consistency: số ngày unique có hoạt động trong 14 ngày qua / 14
    const since14d = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const activeDays = new Set(
      allAnswers
        .filter((a) => a.date >= since14d)
        .map((a) => a.date.toISOString().slice(0, 10)),
    );
    const consistency = Math.min(1, activeDays.size / 14);

    // Topic coverage
    const topicAttemptCount = new Map<string, number>();
    for (const a of allAnswers) {
      topicAttemptCount.set(a.topicId, (topicAttemptCount.get(a.topicId) ?? 0) + 1);
    }
    const totalTopics = await this.prisma.topic.count();
    const coveredTopics = Array.from(topicAttemptCount.values()).filter((c) => c >= 5).length;
    const topicCoverage = totalTopics > 0 ? Math.min(1, coveredTopics / totalTopics) : 0;

    // Hard accuracy
    const hardGraded = gradedAnswers.filter((a) => a.difficulty === 'HARD');
    const hardCorrect = hardGraded.filter((a) => a.isCorrect === true).length;
    const hardAccuracy = hardGraded.length > 0 ? hardCorrect / hardGraded.length : 0;

    // ── 3. Tính score tổng + map → probability ──────────────────────────
    const score =
      0.4 * accuracy30d +
      0.2 * consistency +
      0.2 * topicCoverage +
      0.2 * hardAccuracy;

    let passProbability: number;
    let level: 'low' | 'mid' | 'good' | 'excellent';
    let recommendation: string;
    if (score >= 0.85) {
      passProbability = 90;
      level = 'excellent';
      recommendation = 'Bạn đang ở vị trí rất tốt — duy trì luyện tập và tự tin bước vào kỳ thi.';
    } else if (score >= 0.7) {
      passProbability = 70;
      level = 'good';
      recommendation = 'Khả năng đỗ khá cao. Hãy củng cố các chủ đề còn yếu và làm thêm câu khó.';
    } else if (score >= 0.55) {
      passProbability = 50;
      level = 'mid';
      recommendation = 'Cần ôn thêm. Tập trung vào chủ đề điểm thấp và duy trì thói quen học hằng ngày.';
    } else {
      passProbability = 30;
      level = 'low';
      recommendation = 'Còn xa mục tiêu. Hãy ôn từ cơ bản, mỗi ngày 30 phút trong 2 tuần tới.';
    }

    // ── 4. Top topic strengths / weaknesses ─────────────────────────────
    const topicAccuracy = new Map<string, { total: number; correct: number }>();
    for (const a of gradedAnswers) {
      const e = topicAccuracy.get(a.topicId) ?? { total: 0, correct: 0 };
      e.total += 1;
      if (a.isCorrect === true) e.correct += 1;
      topicAccuracy.set(a.topicId, e);
    }
    const topicIds = Array.from(topicAccuracy.keys());
    const topics = topicIds.length
      ? await this.prisma.topic.findMany({
          where: { id: { in: topicIds } },
          select: { id: true, name: true },
        })
      : [];
    const topicMap = new Map(topics.map((t) => [t.id, t.name]));

    const ranked = Array.from(topicAccuracy.entries())
      .filter(([, v]) => v.total >= 3) // Cần ≥ 3 câu để có ý nghĩa
      .map(([topicId, v]) => ({
        topicId,
        topicName: topicMap.get(topicId) ?? 'Khác',
        accuracy: Math.round((v.correct / v.total) * 100),
        total: v.total,
      }))
      .sort((a, b) => b.accuracy - a.accuracy);

    const strengths = ranked.slice(0, 3).filter((r) => r.accuracy >= 75);
    const weaknesses = ranked
      .slice(-3)
      .filter((r) => r.accuracy < 60)
      .reverse()
      .map((r) => ({
        ...r,
        suggestion: `Luyện thêm ${Math.max(15, 30 - r.total)} câu`,
      }));

    return {
      passProbability,
      level,
      scoreRaw: +score.toFixed(3),
      factors: {
        accuracy30d: {
          value: +accuracy30d.toFixed(3),
          weight: 0.4,
          contribution: +(0.4 * accuracy30d).toFixed(3),
          label: 'Độ chính xác 30 ngày',
        },
        consistency: {
          value: +consistency.toFixed(3),
          weight: 0.2,
          contribution: +(0.2 * consistency).toFixed(3),
          label: `Học đều đặn (${activeDays.size}/14 ngày)`,
        },
        topicCoverage: {
          value: +topicCoverage.toFixed(3),
          weight: 0.2,
          contribution: +(0.2 * topicCoverage).toFixed(3),
          label: `Phủ chủ đề (${coveredTopics}/${totalTopics})`,
        },
        hardAccuracy: {
          value: +hardAccuracy.toFixed(3),
          weight: 0.2,
          contribution: +(0.2 * hardAccuracy).toFixed(3),
          label: `Đúng câu khó (${hardCorrect}/${hardGraded.length})`,
        },
      },
      strengths,
      weaknesses,
      totalAttempts,
      recommendation,
    };
  }

  private lowConfidence(totalAttempts: number): PredictionBreakdown {
    return {
      passProbability: 0,
      level: 'low',
      scoreRaw: 0,
      factors: {
        accuracy30d: { value: 0, weight: 0.4, contribution: 0, label: 'Độ chính xác 30 ngày' },
        consistency: { value: 0, weight: 0.2, contribution: 0, label: 'Học đều đặn' },
        topicCoverage: { value: 0, weight: 0.2, contribution: 0, label: 'Phủ chủ đề' },
        hardAccuracy: { value: 0, weight: 0.2, contribution: 0, label: 'Đúng câu khó' },
      },
      strengths: [],
      weaknesses: [],
      totalAttempts,
      recommendation:
        'Chưa đủ dữ liệu — hãy hoàn thành ít nhất 10 câu (qua thi thử / ôn luyện) để hệ thống có thể dự đoán.',
    };
  }
}
