import { Injectable } from '@nestjs/common';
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
    const since14d = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);

    // CQ-3: SQL aggregation thay vì stream full attempt_details + practice_session_questions.
    // Trước: 2 deep fetch (potentially thousands of rows) + in-memory aggregation 4 chiều.
    // Sau: 4 query song song — agreggate ngay tại Postgres. Cardinality output nhỏ.
    //
    // Note: UNION ALL combine 2 nguồn (exam attempts + practice sessions) — cùng schema
    // (is_correct, difficulty, topic_id, date) — đảm bảo factor tính giống logic cũ.
    type TotalCountRow = { total_attempts: number };
    type GradedSummaryRow = {
      graded: number;
      correct: number;
      hard_graded: number;
      hard_correct: number;
    };
    type TopicAccuracyRow = {
      topic_id: string;
      total: number;
      correct: number;
    };
    type ActiveDayRow = { d: string };

    const [
      totalAttemptsRow,
      gradedSummaryRow,
      topicRows,
      activeDayRows,
      totalTopicsRow,
    ] = await Promise.all([
      this.prisma.$queryRaw<TotalCountRow[]>`
        select
          (select count(*)::int from exam_attempts
           where user_id = ${args.userId}::uuid
             and start_time >= ${since30d}
             and status in ('COMPLETED','PENDING_GRADING')
             and is_preview = false)
          +
          (select count(*)::int from practice_sessions
           where user_id = ${args.userId}::uuid
             and started_at >= ${since30d}
             and status = 'COMPLETED')
          as total_attempts
      `,
      this.prisma.$queryRaw<GradedSummaryRow[]>`
        with all_answers as (
          select ad.is_correct, q.difficulty
          from attempt_details ad
          join exam_attempts ea on ea.id = ad.attempt_id
          join questions q on q.id = ad.question_id
          where ea.user_id = ${args.userId}::uuid
            and ea.start_time >= ${since30d}
            and ea.status in ('COMPLETED','PENDING_GRADING')
            and ea.is_preview = false
            and ad.is_correct is not null
          union all
          select psq.is_correct, q.difficulty
          from practice_session_questions psq
          join practice_sessions ps on ps.id = psq.session_id
          join questions q on q.id = psq.question_id
          where ps.user_id = ${args.userId}::uuid
            and ps.started_at >= ${since30d}
            and ps.status = 'COMPLETED'
            and psq.is_correct is not null
        )
        select
          count(*)::int as graded,
          count(*) filter (where is_correct = true)::int as correct,
          count(*) filter (where difficulty = 'HARD')::int as hard_graded,
          count(*) filter (where difficulty = 'HARD' and is_correct = true)::int as hard_correct
        from all_answers
      `,
      this.prisma.$queryRaw<TopicAccuracyRow[]>`
        with all_answers as (
          select ad.is_correct, ch.subject_id as topic_id
          from attempt_details ad
          join exam_attempts ea on ea.id = ad.attempt_id
          join questions q on q.id = ad.question_id
          join chapters ch on ch.id = q.chapter_id
          where ea.user_id = ${args.userId}::uuid
            and ea.start_time >= ${since30d}
            and ea.status in ('COMPLETED','PENDING_GRADING')
            and ea.is_preview = false
            and ad.is_correct is not null
          union all
          select psq.is_correct, ch.subject_id as topic_id
          from practice_session_questions psq
          join practice_sessions ps on ps.id = psq.session_id
          join questions q on q.id = psq.question_id
          join chapters ch on ch.id = q.chapter_id
          where ps.user_id = ${args.userId}::uuid
            and ps.started_at >= ${since30d}
            and ps.status = 'COMPLETED'
            and psq.is_correct is not null
        )
        select
          topic_id,
          count(*)::int as total,
          count(*) filter (where is_correct = true)::int as correct
        from all_answers
        group by topic_id
      `,
      this.prisma.$queryRaw<ActiveDayRow[]>`
        select distinct d::date::text as d
        from (
          select ea.start_time as d
          from exam_attempts ea
          where ea.user_id = ${args.userId}::uuid
            and ea.start_time >= ${since14d}
            and ea.status in ('COMPLETED','PENDING_GRADING')
            and ea.is_preview = false
          union all
          select ps.started_at as d
          from practice_sessions ps
          where ps.user_id = ${args.userId}::uuid
            and ps.started_at >= ${since14d}
            and ps.status = 'COMPLETED'
        ) src
      `,
      // CQ-6: Denominator cho topic_coverage — chỉ đếm môn học (Subject) trong
      // các Category mà user đã chạm tới ít nhất 1 lần (qua exam attempt
      // hoặc practice session 30 ngày qua). Trước đây `subject.count()` đếm
      // toàn hệ thống → user học domain hẹp bị depress vĩnh viễn
      // (vd CNTT student chỉ 5/100 subject toàn site mặc dù đã cover gần hết
      // domain CNTT). Decision: "phủ trong phạm vi user thực sự đang học",
      // không phải "phủ toàn site".
      // Fallback: nếu user chưa làm gì 30 ngày → denominator = 0 → topicCoverage
      // = 0 (đúng — không có gì để phủ).
      this.prisma.$queryRaw<{ total: number }[]>`
        with touched_categories as (
          select distinct t.category_id
          from attempt_details ad
          join exam_attempts ea on ea.id = ad.attempt_id
          join questions q on q.id = ad.question_id
          join chapters ch on ch.id = q.chapter_id
          join topics t on t.id = ch.subject_id
          where ea.user_id = ${args.userId}::uuid
            and ea.start_time >= ${since30d}
          union
          select distinct t.category_id
          from practice_session_questions psq
          join practice_sessions ps on ps.id = psq.session_id
          join questions q on q.id = psq.question_id
          join chapters ch on ch.id = q.chapter_id
          join topics t on t.id = ch.subject_id
          where ps.user_id = ${args.userId}::uuid
            and ps.started_at >= ${since30d}
        )
        select count(*)::int as total
        from topics t
        where t.category_id in (select category_id from touched_categories)
          and t.status = 'ACTIVE'
      `,
    ]);

    const totalAttempts = Number(totalAttemptsRow[0]?.total_attempts ?? 0);
    const graded = Number(gradedSummaryRow[0]?.graded ?? 0);
    const correctCount = Number(gradedSummaryRow[0]?.correct ?? 0);
    const hardGradedLen = Number(gradedSummaryRow[0]?.hard_graded ?? 0);
    const hardCorrect = Number(gradedSummaryRow[0]?.hard_correct ?? 0);
    // CQ-6: totalTopics giờ là số subject trong các category user đang học,
    // không phải tổng toàn site → topic_coverage không bị inflate denominator.
    const totalTopics = Number((totalTopicsRow as { total: number }[])[0]?.total ?? 0);

    // Insufficient data → trả low confidence
    if (graded < 10) {
      return this.lowConfidence(totalAttempts);
    }

    // ── 2. Tính các factors ───────────────────────────────────────────────
    const accuracy30d = correctCount / graded;

    // Consistency: số ngày unique có hoạt động trong 14 ngày qua / 14
    const activeDays = new Set(activeDayRows.map((r) => r.d));
    const consistency = Math.min(1, activeDays.size / 14);

    // Topic coverage — count topic mà user đã chạm ≥ 5 câu (graded)
    const coveredTopics = topicRows.filter((r) => Number(r.total) >= 5).length;
    const topicCoverage = totalTopics > 0 ? Math.min(1, coveredTopics / totalTopics) : 0;

    // Hard accuracy
    const hardAccuracy = hardGradedLen > 0 ? hardCorrect / hardGradedLen : 0;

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
    // CQ-3: topicRows đã agreggate ở SQL — chỉ cần lookup tên subject.
    const topicIds = topicRows.map((r) => r.topic_id);
    const topics = topicIds.length
      ? await this.prisma.subject.findMany({
          where: { id: { in: topicIds } },
          select: { id: true, name: true },
        })
      : [];
    const topicMap = new Map(topics.map((t) => [t.id, t.name]));

    const ranked = topicRows
      .map((r) => ({
        topicId: r.topic_id,
        total: Number(r.total),
        correct: Number(r.correct),
      }))
      .filter((r) => r.total >= 3) // Cần ≥ 3 câu để có ý nghĩa
      .map((r) => ({
        topicId: r.topicId,
        topicName: topicMap.get(r.topicId) ?? 'Khác',
        accuracy: Math.round((r.correct / r.total) * 100),
        total: r.total,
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
          label: `Đúng câu khó (${hardCorrect}/${hardGradedLen})`,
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
