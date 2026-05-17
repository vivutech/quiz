import { Injectable, NotFoundException } from '@nestjs/common';
import { ExamDisplayMode, ExamStatus, ExamAttemptStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const MIN_TOPIC_N = 3;

function rateOrNull(correct: number, total: number): number | null {
  if (total <= 0) return null;
  return correct / total;
}

export type LearningProfileResponse = {
  userId: string;
  summary: {
    completedAttempts: number;
    totalDetails: number;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
    /** Câu có điểm + max điểm (thường tự luận / chấm tay) */
    scoredWithMax: number;
    /** Tổng score / tổng max (0–1) khi có đủ dữ liệu */
    scoreVsMaxRate: number | null;
  };
  byTopic: Array<{
    topicId: string;
    topicName: string;
    categoryName: string;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
    scoredWithMax: number;
    scoreVsMaxRate: number | null;
  }>;
  /** Theo Tag (cache + time-decay). Nếu câu hỏi chưa gắn tag thì sẽ không xuất hiện. */
  byTag: Array<{
    tagId: string;
    tagName: string;
    /** 0..100 */
    masteryScore: number;
    sampleSize: number;
    lastUpdated: string;
  }>;
  byType: Array<{
    type: string;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
  }>;
  byDifficulty: Array<{
    difficulty: string;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
  }>;
  highlights: {
    /** Chủ đề có tỉ lệ trắc nghiệm/ tự chấm cao, đủ mẫu */
    strengthTopics: Array<{ topicId: string; label: string; autoCorrectRate: number; n: number }>;
    /** Chủ đề tỉ lệ thấp, đủ mẫu */
    weakTopics: Array<{ topicId: string; label: string; autoCorrectRate: number; n: number }>;
    /** Tag mastery cao nhất */
    strengthTags: Array<{ tagId: string; label: string; masteryScore: number; n: number }>;
    /** Tag mastery thấp nhất */
    weakTags: Array<{ tagId: string; label: string; masteryScore: number; n: number }>;
  };
  notes: string[];
};

function truncatePlain(text: string, max = 160): string {
  const t = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

export type LearningRecommendationsResponse = {
  userId: string;
  /** 1–2 câu tóm tắt (rule-based) */
  summaryLine: string;
  /** Chủ đề cần ưu tiên luyện (lấy từ phân tích) */
  practiceTopicIds: string[];
  /** Tag cần ưu tiên luyện (ưu tiên từ mastery time-decay). */
  practiceTagIds?: string[];
  basedOn: 'weak_topics' | 'lowest_rate_topics' | 'none';
  questionsByTopic: Array<{
    topicId: string;
    label: string;
    /** Độ khó gợi ý (theo năng lực ở topic này, rule-based) */
    recommendedDifficulty: string | null;
    /** Ghi chú ngắn vì sao chọn độ khó này */
    recommendedDifficultyReason: string | null;
    items: Array<{
      id: string;
      contentPreview: string;
      type: string;
      difficulty: string;
    }>;
  }>;
  questionsByTag?: Array<{
    tagId: string;
    label: string;
    /** Độ khó gợi ý (theo mastery) */
    recommendedDifficulty: string | null;
    recommendedDifficultyReason: string | null;
    items: Array<{
      id: string;
      contentPreview: string;
      type: string;
      difficulty: string;
    }>;
  }>;
  /** Đề PUBLISHED có câu thuộc các chủ đề ưu tiên */
  suggestedExams: Array<{
    id: string;
    title: string;
    timeLimitMins: number | null;
  }>;
  suggestedExamsByTag?: Array<{
    id: string;
    title: string;
    timeLimitMins: number | null;
  }>;
  note: string | null;
};

export type CourseLearningOverviewResponse = {
  courseId: string;
  courseName: string;
  windowDays: number;
  summary: {
    completedAttempts: number;
    distinctStudents: number;
    totalDetails: number;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
    scoredWithMax: number;
    scoreVsMaxRate: number | null;
  };
  byTopic: Array<{
    topicId: string;
    topicName: string;
    categoryName: string;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
    scoredWithMax: number;
    scoreVsMaxRate: number | null;
  }>;
  highlights: {
    strengthTopics: Array<{ topicId: string; label: string; autoCorrectRate: number; n: number }>;
    weakTopics: Array<{ topicId: string; label: string; autoCorrectRate: number; n: number }>;
  };
  notes: string[];
};

@Injectable()
export class LearningProfileService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly PRACTICE_TEMPLATE_TITLE = 'SEED: Luyện tập cá nhân hoá (Template)';
  private readonly MASTERY_HALF_LIFE_DAYS = 30;

  /**
   * Tính mastery theo Tag (time-decay) và cache vào user_tag_mastery.
   * - Chỉ tính trên AttemptDetail có isCorrect != null (auto-graded)
   * - Weight theo end_time của attempt (bài mới nặng hơn)
   */
  async recomputeUserTagMastery(userId: string, tagIds?: string[]) {
    const halfLife = Math.max(1, Number(this.MASTERY_HALF_LIFE_DAYS));
    const lambda = Math.log(2) / halfLife; // half-life decay

    const tagWhere =
      tagIds && tagIds.length
        ? Prisma.sql`and qt.tag_id in (${Prisma.join(tagIds.map((t) => Prisma.sql`${t}::uuid`))})`
        : Prisma.empty;

    const rows = await this.prisma.$queryRaw<
      { tag_id: string; tag_name: string; mastery_score: Prisma.Decimal; sample_size: number }[]
    >(Prisma.sql`
      select
        qt.tag_id as tag_id,
        tg.name as tag_name,
        (
          (sum((case when ad.is_correct = true then 1 else 0 end)::double precision * exp(-${lambda} * (extract(epoch from (now() - ea.end_time)) / 86400.0))))
          /
          nullif(sum(exp(-${lambda} * (extract(epoch from (now() - ea.end_time)) / 86400.0))), 0)
        ) * 100.0 as mastery_score,
        count(*)::int as sample_size
      from attempt_details ad
      join exam_attempts ea on ea.id = ad.attempt_id
      join question_tags qt on qt.question_id = ad.question_id
      join tags tg on tg.id = qt.tag_id
      where ea.user_id = ${userId}::uuid
        and ea.status = 'COMPLETED'
        and ea.end_time is not null
        and ad.is_correct is not null
        ${tagWhere}
      group by qt.tag_id, tg.name
      order by tg.name asc
    `);

    const now = new Date();
    const ids = rows.map((r) => r.tag_id);

    await this.prisma.$transaction(async (tx) => {
      if (tagIds && tagIds.length) {
        await tx.userTagMastery.deleteMany({ where: { userId, tagId: { in: tagIds } } });
      } else {
        // Recompute full set: clear then insert.
        await tx.userTagMastery.deleteMany({ where: { userId } });
      }
      if (rows.length) {
        await tx.userTagMastery.createMany({
          data: rows.map((r) => ({
            userId,
            tagId: r.tag_id,
            masteryScore: new Prisma.Decimal(r.mastery_score ?? 0),
            sampleSize: Number(r.sample_size ?? 0),
            lastUpdated: now,
          })),
          skipDuplicates: true,
        });
      }
    });

    return { userId, tagIds: ids, count: rows.length };
  }

  private async ensureTagMastery(userId: string) {
    const any = await this.prisma.userTagMastery.findFirst({ where: { userId }, select: { tagId: true } });
    if (!any) {
      await this.recomputeUserTagMastery(userId);
    }
  }

  private pickRandom<T>(arr: T[], n: number): T[] {
    if (n <= 0) return [];
    if (arr.length <= n) return [...arr];
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a.slice(0, n);
  }

  private pickRecommendedDifficultyForTopic(autoCorrectRate: number | null | undefined): {
    difficulty: 'EASY' | 'MEDIUM' | 'HARD';
    reason: string;
  } {
    const r = autoCorrectRate ?? null;
    if (r == null) {
      // Không có dữ liệu tự chấm đủ tin cậy → chọn mức dễ để “warm up”
      return { difficulty: 'EASY', reason: 'Chưa đủ dữ liệu trắc nghiệm tự chấm theo chủ đề → ưu tiên câu dễ để luyện nền.' };
    }
    // Ngưỡng đơn giản (có thể tinh chỉnh sau)
    if (r < 0.5) return { difficulty: 'EASY', reason: 'Tỷ lệ đúng thấp → ưu tiên câu dễ để củng cố nền tảng.' };
    if (r < 0.75) return { difficulty: 'MEDIUM', reason: 'Tỷ lệ đúng trung bình → luyện câu trung bình để nâng dần độ khó.' };
    return { difficulty: 'HARD', reason: 'Tỷ lệ đúng cao → thử thách với câu khó để bứt phá.' };
  }

  private difficultyFallbackOrder(d: 'EASY' | 'MEDIUM' | 'HARD'): Array<'EASY' | 'MEDIUM' | 'HARD'> {
    // Fallback gần nhất theo “bậc” để không trả về rỗng khi ngân hàng thiếu câu
    if (d === 'EASY') return ['EASY', 'MEDIUM', 'HARD'];
    if (d === 'MEDIUM') return ['MEDIUM', 'EASY', 'HARD'];
    return ['HARD', 'MEDIUM', 'EASY'];
  }

  async getProfile(userId: string): Promise<LearningProfileResponse> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!u) throw new NotFoundException('Không tìm thấy người dùng');

    await this.ensureTagMastery(userId);

    const [summaryRow] = await this.prisma.$queryRaw<
      {
        completed_attempts: number;
        total_details: number;
        auto_graded: number;
        auto_correct: number;
        scored_with_max: bigint | number | null;
        score_sum: Prisma.Decimal | null;
        max_sum: Prisma.Decimal | null;
      }[]
    >(Prisma.sql`
      select
        (select count(*)::int from exam_attempts ea where ea.user_id = ${userId}::uuid and ea.status = 'COMPLETED') as completed_attempts,
        (select count(*)::int
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
          where ea.user_id = ${userId}::uuid and ea.status = 'COMPLETED') as total_details,
        (select count(*)::int
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
          where ea.user_id = ${userId}::uuid and ea.status = 'COMPLETED' and ad.is_correct is not null) as auto_graded,
        (select count(*)::int
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
          where ea.user_id = ${userId}::uuid and ea.status = 'COMPLETED' and ad.is_correct = true) as auto_correct,
        (select count(*)::int
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
           left join exam_attempt_questions eaq on eaq.id = ad.exam_attempt_question_id
          where ea.user_id = ${userId}::uuid
            and ea.status = 'COMPLETED'
            and ad.score_earned is not null
            and eaq.points is not null) as scored_with_max,
        (select coalesce(sum(ad.score_earned), 0)
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
           left join exam_attempt_questions eaq on eaq.id = ad.exam_attempt_question_id
          where ea.user_id = ${userId}::uuid
            and ea.status = 'COMPLETED'
            and ad.score_earned is not null
            and eaq.points is not null) as score_sum,
        (select coalesce(sum(eaq.points), 0)
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
           left join exam_attempt_questions eaq on eaq.id = ad.exam_attempt_question_id
          where ea.user_id = ${userId}::uuid
            and ea.status = 'COMPLETED'
            and ad.score_earned is not null
            and eaq.points is not null) as max_sum
    `);

    const ca = Number(summaryRow?.auto_correct ?? 0);
    const ag = Number(summaryRow?.auto_graded ?? 0);
    const swm = Number(summaryRow?.scored_with_max ?? 0);
    const maxSum = summaryRow?.max_sum != null ? Number(summaryRow.max_sum) : 0;
    const scoreSum = summaryRow?.score_sum != null ? Number(summaryRow.score_sum) : 0;
    const scoreVsMaxRate = maxSum > 0 ? scoreSum / maxSum : null;

    const byTopicRaw = await this.prisma.$queryRaw<
      {
        topic_id: string;
        topic_name: string;
        category_name: string;
        auto_graded: number;
        auto_correct: number;
        scored_with_max: number;
        score_sum: Prisma.Decimal | null;
        max_sum: Prisma.Decimal | null;
      }[]
    >(Prisma.sql`
      select
        t.id as topic_id,
        t.name as topic_name,
        c.name as category_name,
        count(*) filter (where ad.is_correct is not null)::int as auto_graded,
        count(*) filter (where ad.is_correct = true)::int as auto_correct,
        count(*) filter (where ad.score_earned is not null and eaq.points is not null)::int as scored_with_max,
        coalesce(sum(case when ad.score_earned is not null and eaq.points is not null then ad.score_earned else 0 end), 0) as score_sum,
        coalesce(sum(case when ad.score_earned is not null and eaq.points is not null then eaq.points else 0 end), 0) as max_sum
      from attempt_details ad
      join exam_attempts ea on ea.id = ad.attempt_id
      join questions q on q.id = ad.question_id
      -- q.topic_id dropped — derive subject via chapters.subject_id
      join chapters ch on ch.id = q.chapter_id
      join topics t on t.id = ch.subject_id
      join categories c on c.id = t.category_id
      left join exam_attempt_questions eaq on eaq.id = ad.exam_attempt_question_id
      where ea.user_id = ${userId}::uuid
        and ea.status = 'COMPLETED'
      group by t.id, t.name, c.name
      order by t.name asc
    `);

    const byTypeRaw = await this.prisma.$queryRaw<
      { q_type: string; auto_graded: number; auto_correct: number }[]
    >(Prisma.sql`
      select
        q.type::text as q_type,
        count(*) filter (where ad.is_correct is not null)::int as auto_graded,
        count(*) filter (where ad.is_correct = true)::int as auto_correct
      from attempt_details ad
      join exam_attempts ea on ea.id = ad.attempt_id
      join questions q on q.id = ad.question_id
      where ea.user_id = ${userId}::uuid
        and ea.status = 'COMPLETED'
      group by q.type
      order by q.type::text asc
    `);

    const byDiffRaw = await this.prisma.$queryRaw<
      { q_difficulty: string; auto_graded: number; auto_correct: number }[]
    >(Prisma.sql`
      select
        q.difficulty::text as q_difficulty,
        count(*) filter (where ad.is_correct is not null)::int as auto_graded,
        count(*) filter (where ad.is_correct = true)::int as auto_correct
      from attempt_details ad
      join exam_attempts ea on ea.id = ad.attempt_id
      join questions q on q.id = ad.question_id
      where ea.user_id = ${userId}::uuid
        and ea.status = 'COMPLETED'
      group by q.difficulty
      order by q.difficulty::text asc
    `);

    const byTopic = byTopicRaw.map((r) => {
      const autoG = Number(r.auto_graded);
      const autoC = Number(r.auto_correct);
      const m = Number(r.max_sum ?? 0);
      const s = Number(r.score_sum ?? 0);
      return {
        topicId: r.topic_id,
        topicName: r.topic_name,
        categoryName: r.category_name,
        autoGraded: autoG,
        autoCorrect: autoC,
        autoCorrectRate: rateOrNull(autoC, autoG),
        scoredWithMax: Number(r.scored_with_max),
        scoreVsMaxRate: m > 0 ? s / m : null,
      };
    });

    const topicRowsForHighlights = byTopic
      .filter((t) => t.autoGraded >= MIN_TOPIC_N)
      .map((t) => ({
        topicId: t.topicId,
        label: `${t.topicName} (${t.categoryName})`,
        autoCorrectRate: t.autoCorrectRate ?? 0,
        n: t.autoGraded,
      }));

    const sorted = [...topicRowsForHighlights].sort((a, b) => b.autoCorrectRate - a.autoCorrectRate);
    const strengthTopics = sorted.slice(0, Math.min(3, sorted.length));
    const sId = new Set(strengthTopics.map((x) => x.topicId));
    const weakTopics: typeof strengthTopics = [];
    for (let i = sorted.length - 1; i >= 0 && weakTopics.length < 3; i--) {
      if (!sId.has(sorted[i].topicId)) weakTopics.push(sorted[i]);
    }
    weakTopics.reverse();

    const notes: string[] = [];
    if (ag === 0 && swm > 0) {
      notes.push('Phần lớn câu hỏi là tự luận/chấm tay; ưu tiên so sánh theo điểm theo từng câu (tỷ lệ max điểm) thay vì đúng/sai.');
    }
    if (ag > 0 && byTopicRaw.some((t) => Number(t.auto_graded) > 0 && Number(t.auto_graded) < MIN_TOPIC_N)) {
      notes.push(
        `Một số chủ đề có quá ít câu trắc nghiệm tự chấm (< ${MIN_TOPIC_N}) nên chưa đưa vào “điểm mạnh/yếu”.`,
      );
    }

    const byTagRows = await this.prisma.userTagMastery.findMany({
      where: { userId },
      orderBy: [{ masteryScore: 'desc' }, { tag: { name: 'asc' } }],
      select: {
        tagId: true,
        masteryScore: true,
        sampleSize: true,
        lastUpdated: true,
        tag: { select: { name: true } },
      },
    });
    const byTag = byTagRows.map((r) => ({
      tagId: r.tagId,
      tagName: r.tag.name,
      masteryScore: Number(r.masteryScore ?? 0),
      sampleSize: Number(r.sampleSize ?? 0),
      lastUpdated: r.lastUpdated.toISOString(),
    }));

    const tagsForHighlights = byTag
      .filter((t) => t.sampleSize >= MIN_TOPIC_N)
      .map((t) => ({ tagId: t.tagId, label: t.tagName, masteryScore: t.masteryScore, n: t.sampleSize }));
    const tagsSorted = [...tagsForHighlights].sort((a, b) => b.masteryScore - a.masteryScore);
    const strengthTags = tagsSorted.slice(0, Math.min(3, tagsSorted.length));
    const sTag = new Set(strengthTags.map((x) => x.tagId));
    const weakTags: typeof strengthTags = [];
    for (let i = tagsSorted.length - 1; i >= 0 && weakTags.length < 3; i--) {
      if (!sTag.has(tagsSorted[i].tagId)) weakTags.push(tagsSorted[i]);
    }
    weakTags.reverse();

    return {
      userId,
      summary: {
        completedAttempts: Number(summaryRow?.completed_attempts ?? 0),
        totalDetails: Number(summaryRow?.total_details ?? 0),
        autoGraded: ag,
        autoCorrect: ca,
        autoCorrectRate: rateOrNull(ca, ag),
        scoredWithMax: swm,
        scoreVsMaxRate,
      },
      byTopic,
      byTag,
      byType: byTypeRaw.map((r) => {
        const g = Number(r.auto_graded);
        const c = Number(r.auto_correct);
        return {
          type: r.q_type,
          autoGraded: g,
          autoCorrect: c,
          autoCorrectRate: rateOrNull(c, g),
        };
      }),
      byDifficulty: byDiffRaw.map((r) => {
        const g = Number(r.auto_graded);
        const c = Number(r.auto_correct);
        return {
          difficulty: r.q_difficulty,
          autoGraded: g,
          autoCorrect: c,
          autoCorrectRate: rateOrNull(c, g),
        };
      }),
      highlights: { strengthTopics, weakTopics, strengthTags, weakTags },
      notes,
    };
  }

  /**
   * Gợi ý câu trong ngân hàng theo chủ đề cần cải thiện + đề thi PUBLISHED có liên quan.
   */
  async getRecommendations(userId: string): Promise<LearningRecommendationsResponse> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!u) throw new NotFoundException('Không tìm thấy người dùng');

    const profile = await this.getProfile(userId);
    const hasTagMastery = (profile.byTag ?? []).length > 0;
    const practiceTagIds =
      hasTagMastery && (profile.highlights.weakTags ?? []).length
        ? (profile.highlights.weakTags ?? []).map((t) => t.tagId)
        : [];

    let practiceTopicIds: string[] = [];
    let basedOn: LearningRecommendationsResponse['basedOn'] = 'none';

    if (profile.highlights.weakTopics.length) {
      practiceTopicIds = profile.highlights.weakTopics.map((w) => w.topicId);
      basedOn = 'weak_topics';
    } else {
      const fallback = profile.byTopic
        .filter((t) => t.autoGraded >= MIN_TOPIC_N)
        .map((t) => ({ ...t, rate: t.autoCorrectRate ?? 0 }))
        .sort((a, b) => a.rate - b.rate)
        .slice(0, 2);
      practiceTopicIds = fallback.map((t) => t.topicId);
      if (practiceTopicIds.length) basedOn = 'lowest_rate_topics';
    }

    // ---------------------------
    // Tag-based recommendations (ưu tiên hiển thị nếu có mastery)
    // ---------------------------
    const questionsByTag: NonNullable<LearningRecommendationsResponse['questionsByTag']> = [];
    if (practiceTagIds.length) {
      // Exclusion: không gợi ý câu đã làm, trừ khi đã làm sai và cách đây > 7 ngày.
      const retryCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const [doneDetails, wrongOldDetails] = await Promise.all([
        this.prisma.attemptDetail.findMany({
          where: { attempt: { userId, status: ExamAttemptStatus.COMPLETED }, isCorrect: { not: null } },
          select: { questionId: true },
        }),
        this.prisma.attemptDetail.findMany({
          where: {
            attempt: { userId, status: ExamAttemptStatus.COMPLETED, endTime: { lte: retryCutoff } },
            isCorrect: false,
          },
          select: { questionId: true },
        }),
      ]);
      const doneSet = new Set(doneDetails.map((r) => r.questionId));
      const wrongOldSet = new Set(wrongOldDetails.map((r) => r.questionId));
      const doneIds = [...doneSet];
      const wrongOldIds = [...wrongOldSet];

      const masteryByTagId = new Map((profile.byTag ?? []).map((t) => [t.tagId, t]));
      // Batch lookup tag names cho các tag không có sẵn trong mastery cache —
      // tránh N+1 (1 query/tag) trong loop dưới.
      const missingTagIds = practiceTagIds.filter((id) => !masteryByTagId.get(id)?.tagName);
      const fallbackTagNames = missingTagIds.length
        ? new Map(
            (
              await this.prisma.tag.findMany({
                where: { id: { in: missingTagIds } },
                select: { id: true, name: true },
              })
            ).map((t) => [t.id, t.name]),
          )
        : new Map<string, string>();
      // CQ-1: chạy parallel cho mọi tag — trước đó sequential O(tags × 6 queries).
      // Mỗi tag vẫn cần fallback theo difficulty order (rec → other) nên giữ inner
      // sequential bên trong builder; chỉ parallel ở chiều outer.
      const buildForTag = async (tagId: string) => {
        const meta = masteryByTagId.get(tagId) ?? null;
        const r01 = meta ? Math.max(0, Math.min(1, (meta.masteryScore ?? 0) / 100)) : null;
        const recDiff = this.pickRecommendedDifficultyForTopic(r01).difficulty;
        const recReason = this.pickRecommendedDifficultyForTopic(r01).reason;
        const fallbacks = this.difficultyFallbackOrder(recDiff);

        let rows: Array<{ id: string; content: string; type: string; difficulty: string }> = [];
        for (const d of fallbacks) {
          if (rows.length >= 6) break;
          const need = 6 - rows.length;
          // Trong cùng 1 difficulty tier: fetch unseen + (potential) retry song song.
          // Nếu unseen đã đủ 6 thì retry rows bị bỏ; vẫn tiết kiệm vs sequential vì
          // round-trip cost dominates.
          const [unseen, retry] = await Promise.all([
            this.prisma.question.findMany({
              where: {
                difficulty: d,
                questionTags: { some: { tagId } },
                ...(doneIds.length ? { id: { notIn: doneIds } } : {}),
              },
              orderBy: { createdAt: 'desc' },
              take: need,
              select: { id: true, content: true, type: true, difficulty: true },
            }),
            wrongOldIds.length
              ? this.prisma.question.findMany({
                  where: {
                    difficulty: d,
                    questionTags: { some: { tagId } },
                    id: { in: wrongOldIds },
                  },
                  orderBy: { createdAt: 'desc' },
                  take: need,
                  select: { id: true, content: true, type: true, difficulty: true },
                })
              : Promise.resolve([]),
          ]);
          rows = rows.concat(unseen.map((g) => ({ ...g, type: String(g.type), difficulty: String(g.difficulty) })));
          if (rows.length < 6 && retry.length) {
            const slice = retry.slice(0, 6 - rows.length);
            rows = rows.concat(slice.map((g) => ({ ...g, type: String(g.type), difficulty: String(g.difficulty) })));
          }
        }

        const tagName = meta?.tagName ?? fallbackTagNames.get(tagId) ?? tagId;
        return {
          tagId,
          label: tagName,
          recommendedDifficulty: recDiff,
          recommendedDifficultyReason: recReason,
          items: rows.map((r) => ({
            id: r.id,
            contentPreview: truncatePlain(r.content, 200),
            type: r.type,
            difficulty: r.difficulty,
          })),
        };
      };

      const tagResults = await Promise.all(practiceTagIds.map(buildForTag));
      questionsByTag.push(...tagResults);
    }

    const labelById = new Map(
      profile.byTopic.map((t) => [t.topicId, `${t.topicName} (${t.categoryName})`]),
    );
    for (const w of profile.highlights.weakTopics) {
      if (!labelById.has(w.topicId)) labelById.set(w.topicId, w.label);
    }
    for (const s of profile.highlights.strengthTopics) {
      if (!labelById.has(s.topicId)) labelById.set(s.topicId, s.label);
    }

    const questionsByTopic: LearningRecommendationsResponse['questionsByTopic'] = [];
    for (const topicId of practiceTopicIds) {
      const topicPerf = profile.byTopic.find((t) => t.topicId === topicId) ?? null;
      const rec = this.pickRecommendedDifficultyForTopic(topicPerf?.autoCorrectRate);
      const fallbacks = this.difficultyFallbackOrder(rec.difficulty);

      let rows: Array<{ id: string; content: string; type: string; difficulty: string }> = [];
      // Try each difficulty bucket until we have enough questions.
      for (const d of fallbacks) {
        if (rows.length >= 6) break;
        // �� filter qua chapter.subjectId thay vì denormalized topicId
        const got = await this.prisma.question.findMany({
          where: { chapter: { subjectId: topicId }, difficulty: d },
          orderBy: { createdAt: 'desc' },
          take: 6 - rows.length,
          select: {
            id: true,
            content: true,
            type: true,
            difficulty: true,
          },
        });
        rows = rows.concat(got.map((g) => ({ ...g, type: String(g.type), difficulty: String(g.difficulty) })));
      }
      questionsByTopic.push({
        topicId,
        label: labelById.get(topicId) ?? topicId,
        recommendedDifficulty: rec.difficulty,
        recommendedDifficultyReason: rec.reason,
        items: rows.map((r) => ({
          id: r.id,
          contentPreview: truncatePlain(r.content, 200),
          type: r.type,
          difficulty: r.difficulty,
        })),
      });
    }

    const suggestedExams =
      practiceTopicIds.length > 0
        ? await this.prisma.exam.findMany({
            where: {
              status: ExamStatus.PUBLISHED,
              OR: [
                // Phase X — pool group join retired; chỉ filter qua direct examQuestions.
                { examQuestions: { some: { question: { chapter: { subjectId: { in: practiceTopicIds } } } } } },
              ],
            },
            select: { id: true, title: true, timeLimitMins: true },
            take: 10,
            orderBy: { updatedAt: 'desc' },
          })
        : await this.prisma.exam.findMany({
            where: { status: ExamStatus.PUBLISHED },
            select: { id: true, title: true, timeLimitMins: true },
            take: 6,
            orderBy: { updatedAt: 'desc' },
          });

    const suggestedExamsByTag =
      practiceTagIds.length > 0
        ? await this.prisma.exam.findMany({
            where: {
              status: ExamStatus.PUBLISHED,
              examQuestions: {
                some: {
                  question: { questionTags: { some: { tagId: { in: practiceTagIds } } } },
                },
              },
            },
            select: { id: true, title: true, timeLimitMins: true },
            take: 10,
            orderBy: { updatedAt: 'desc' },
          })
        : [];

    const strengthPart =
      profile.highlights.strengthTopics.length > 0
        ? `Điểm mạnh (MC theo chủ đề, đủ mẫu): ${profile.highlights.strengthTopics
            .map((s) => s.label.split(' (')[0])
            .join(', ')}.`
        : 'Chưa xác định rõ “điểm mạnh” theo chủ đề (thiếu mẫu câu tự chấm).';
    const weakPart =
      practiceTopicIds.length > 0
        ? `Nên luyện thêm: ${practiceTopicIds
            .map((id) => labelById.get(id) ?? id)
            .join('; ')}.`
        : 'Chưa đủ dữ liệu phân tích theo chủ đề; gợi ý dưới đây là đề công khai gần nhất.';

    const summaryLine = `${strengthPart} ${weakPart}`;

    const note =
      basedOn === 'lowest_rate_topics' && practiceTopicIds.length
        ? 'Chưa có “chủ đề yếu” theo ngưỡng tối thiểu; dùng 1–2 chủ đề có tỷ lệ đúng thấp nhất trong số đủ mẫu.'
        : !practiceTopicIds.length
          ? 'Học viên cần hoàn tất thêm bài thi để hệ thống phân tích ổn định hơn.'
          : null;

    return {
      userId,
      summaryLine,
      practiceTopicIds,
      practiceTagIds: practiceTagIds.length ? practiceTagIds : undefined,
      basedOn,
      questionsByTopic,
      questionsByTag: questionsByTag.length ? questionsByTag : undefined,
      suggestedExams,
      suggestedExamsByTag: suggestedExamsByTag.length ? suggestedExamsByTag : undefined,
      note,
    };
  }

  /**
   * Tạo lượt luyện tập cá nhân hoá (không tạo exam mới).
   * - Dùng 1 exam template PUBLISHED để attempt luôn truy cập được theo luồng hiện tại.
   * - Materialize câu theo topic ưu tiên + độ khó khuyến nghị (có fallback).
   */
  async startPersonalizedPracticeAttempt(userId: string, countPerTopic?: number) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, courseId: true },
    });
    if (!u) throw new NotFoundException('Không tìm thấy người dùng');

    let exam = await this.prisma.exam.findFirst({
      where: { title: this.PRACTICE_TEMPLATE_TITLE },
      select: { id: true, title: true, status: true, displayMode: true, timeLimitMins: true },
    });
    if (!exam) {
      // Tự seed đề template lần đầu để endpoint không lỗi cho user mới setup.
      // Idempotent: kiểm tra theo title (unique trong thực tế vì SEED prefix).
      // Cần createdById = một admin/teacher hợp lệ — pick admin đầu tiên.
      const seeder = await this.prisma.user.findFirst({
        where: { role: { in: ['ADMIN', 'TEACHER'] } },
        select: { id: true },
        orderBy: { createdAt: 'asc' },
      });
      if (!seeder) {
        throw new NotFoundException(
          `Chưa có đề template "${this.PRACTICE_TEMPLATE_TITLE}" và không có admin/teacher để khởi tạo.`,
        );
      }
      exam = await this.prisma.exam.create({
        data: {
          title: this.PRACTICE_TEMPLATE_TITLE,
          instruction:
            'Đề khung dùng cho luyện tập cá nhân hoá. Hệ thống tự sinh câu hỏi theo profile học viên.',
          type: 'PRACTICE',
          status: 'PUBLISHED',
          reviewState: 'APPROVED',
          displayMode: 'ONE_BY_ONE',
          timeLimitMins: null,
          createdById: seeder.id,
        },
        select: { id: true, title: true, status: true, displayMode: true, timeLimitMins: true },
      });
    }

    const profile = await this.getProfile(userId);
    const rec = await this.getRecommendations(userId);

    const perTopic = Math.max(3, Math.min(10, Number(countPerTopic ?? 5)));
    const used = new Set<string>();

    const picks: Array<{ qid: string; snap: Prisma.InputJsonValue }> = [];
    // Ưu tiên tạo theo Tag (mastery time-decay) nếu có; fallback theo Topic như cũ.
    const tagBlocks = rec.questionsByTag ?? [];
    if (tagBlocks.length) {
      const retryCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const [doneDetails, wrongOldDetails] = await Promise.all([
        this.prisma.attemptDetail.findMany({
          where: { attempt: { userId, status: ExamAttemptStatus.COMPLETED }, isCorrect: { not: null } },
          select: { questionId: true },
        }),
        this.prisma.attemptDetail.findMany({
          where: {
            attempt: { userId, status: ExamAttemptStatus.COMPLETED, endTime: { lte: retryCutoff } },
            isCorrect: false,
          },
          select: { questionId: true },
        }),
      ]);
      const doneIds = [...new Set(doneDetails.map((r) => r.questionId))];
      const wrongOldIds = [...new Set(wrongOldDetails.map((r) => r.questionId))];

      const masteryByTagId = new Map((profile.byTag ?? []).map((t) => [t.tagId, t]));
      // 70/30 mix: 70% câu từ Tag yếu, 30% câu từ Tag mạnh (spaced repetition).
      // Tổng số câu mục tiêu = perTopic * số tag yếu.
      const weakTagBlocks = tagBlocks;
      const totalTarget = Math.max(3, weakTagBlocks.length * perTopic);
      const weakTotal = Math.max(1, Math.floor(totalTarget * 0.7));
      const strongTotal = Math.max(0, totalTarget - weakTotal);

      const strongTagIds = (profile.highlights.strengthTags ?? []).map((t) => t.tagId);
      const strongTagsToUse = strongTagIds.slice(0, 2);

      // Phân bổ số câu weak theo từng tag yếu (ít nhất 1/tag nếu có thể)
      const weakPerTagBase = Math.max(1, Math.floor(weakTotal / weakTagBlocks.length));
      let weakRemainder = weakTotal - weakPerTagBase * weakTagBlocks.length;

      for (const block of weakTagBlocks) {
        const meta = masteryByTagId.get(block.tagId) ?? null;
        const r01 = meta ? Math.max(0, Math.min(1, (meta.masteryScore ?? 0) / 100)) : null;
        const recDiff = this.pickRecommendedDifficultyForTopic(r01).difficulty;
        const fallbacks = this.difficultyFallbackOrder(recDiff);

        const takeN = weakPerTagBase + (weakRemainder > 0 ? 1 : 0);
        if (weakRemainder > 0) weakRemainder--;

        const pool: Array<{ id: string; content: string; type: any; options: any; correctAnswer: any; mediaUrls: any }> =
          [];
        for (const d of fallbacks) {
          // Ưu tiên unseen
          const unseen = await this.prisma.question.findMany({
            where: {
              difficulty: d,
              id: { notIn: [...used, ...(doneIds.length ? doneIds : [])] },
              questionTags: { some: { tagId: block.tagId } },
            },
            select: { id: true, content: true, type: true, options: true, correctAnswer: true, mediaUrls: true },
            take: 50,
          });
          pool.push(...unseen);
          if (pool.length >= takeN) break;

          // thiếu thì mới retry wrong-old
          if (wrongOldIds.length) {
            const retry = await this.prisma.question.findMany({
              where: {
                difficulty: d,
                id: { notIn: [...used], in: wrongOldIds },
                questionTags: { some: { tagId: block.tagId } },
              },
              select: { id: true, content: true, type: true, options: true, correctAnswer: true, mediaUrls: true },
              take: 50,
            });
            pool.push(...retry);
            if (pool.length >= takeN) break;
          }
        }

        const chosen = this.pickRandom(pool, takeN);
        for (const q of chosen) {
          used.add(q.id);
          picks.push({
            qid: q.id,
            snap: {
              type: q.type,
              content: q.content,
              options: q.options,
              correctAnswer: q.correctAnswer,
              mediaUrls: q.mediaUrls,
            } as Prisma.InputJsonValue,
          });
        }
      }

      if (strongTagsToUse.length && strongTotal > 0) {
        const perStrongBase = Math.max(1, Math.floor(strongTotal / strongTagsToUse.length));
        let strongRemainder = strongTotal - perStrongBase * strongTagsToUse.length;
        for (const tagId of strongTagsToUse) {
          const meta = masteryByTagId.get(tagId) ?? null;
          const r01 = meta ? Math.max(0, Math.min(1, (meta.masteryScore ?? 0) / 100)) : null;
          const recDiff = this.pickRecommendedDifficultyForTopic(r01).difficulty;
          const fallbacks = this.difficultyFallbackOrder(recDiff);
          const takeN = perStrongBase + (strongRemainder > 0 ? 1 : 0);
          if (strongRemainder > 0) strongRemainder--;
          const pool: Array<{ id: string; content: string; type: any; options: any; correctAnswer: any; mediaUrls: any }> =
            [];
          for (const d of fallbacks) {
            const unseen = await this.prisma.question.findMany({
              where: {
                difficulty: d,
                id: { notIn: [...used, ...(doneIds.length ? doneIds : [])] },
                questionTags: { some: { tagId } },
              },
              select: { id: true, content: true, type: true, options: true, correctAnswer: true, mediaUrls: true },
              take: 50,
            });
            pool.push(...unseen);
            if (pool.length >= takeN) break;

            if (wrongOldIds.length) {
              const retry = await this.prisma.question.findMany({
                where: {
                  difficulty: d,
                  id: { notIn: [...used], in: wrongOldIds },
                  questionTags: { some: { tagId } },
                },
                select: { id: true, content: true, type: true, options: true, correctAnswer: true, mediaUrls: true },
                take: 50,
              });
              pool.push(...retry);
              if (pool.length >= takeN) break;
            }
          }
          const chosen = this.pickRandom(pool, takeN);
          for (const q of chosen) {
            used.add(q.id);
            picks.push({
              qid: q.id,
              snap: {
                type: q.type,
                content: q.content,
                options: q.options,
                correctAnswer: q.correctAnswer,
                mediaUrls: q.mediaUrls,
              } as Prisma.InputJsonValue,
            });
          }
        }
      }
    } else {
      for (const block of rec.questionsByTopic) {
        // Lấy theo bucket độ khó khuyến nghị (backend rec đã fallback để có items),
        // nhưng attempt nên random từ pool để luyện "đa dạng" hơn.
        const perf = profile.byTopic.find((t) => t.topicId === block.topicId) ?? null;
        const recDiff = this.pickRecommendedDifficultyForTopic(perf?.autoCorrectRate).difficulty;
        const fallbacks = this.difficultyFallbackOrder(recDiff);

        const pool: Array<{ id: string; content: string; type: any; options: any; correctAnswer: any; mediaUrls: any }> =
          [];
        for (const d of fallbacks) {
          const rows = await this.prisma.question.findMany({
            where: { chapter: { subjectId: block.topicId }, difficulty: d, id: { notIn: [...used] } },
            select: { id: true, content: true, type: true, options: true, correctAnswer: true, mediaUrls: true },
            take: 50,
          });
          pool.push(...rows);
          if (pool.length >= perTopic) break;
        }

        const chosen = this.pickRandom(pool, perTopic);
        for (const q of chosen) {
          used.add(q.id);
          picks.push({
            qid: q.id,
            snap: {
              type: q.type,
              content: q.content,
              options: q.options,
              correctAnswer: q.correctAnswer,
              mediaUrls: q.mediaUrls,
            } as Prisma.InputJsonValue,
          });
        }
      }
    }

    // B5 fix: cold-start fallback — user mới chưa có attempt nào → rec empty →
    // picks empty → trước đây throw 404. Thay vì block, random pick từ
    // ngân hàng câu hỏi APPROVED (auto-gradable) để user vẫn vào được flow.
    if (!picks.length) {
      const fallbackCount = Math.max(3, Math.min(20, perTopic * 3));
      const fallbackPool = await this.prisma.question.findMany({
        where: {
          lifecycleState: 'APPROVED',
          correctAnswer: { not: Prisma.JsonNull },
        },
        select: { id: true, content: true, type: true, options: true, correctAnswer: true, mediaUrls: true },
        orderBy: { createdAt: 'desc' },
        take: fallbackCount * 5, // over-fetch để pickRandom có spread
      });
      const chosen = this.pickRandom(fallbackPool, fallbackCount);
      for (const q of chosen) {
        used.add(q.id);
        picks.push({
          qid: q.id,
          snap: {
            type: q.type,
            content: q.content,
            options: q.options,
            correctAnswer: q.correctAnswer,
            mediaUrls: q.mediaUrls,
          } as Prisma.InputJsonValue,
        });
      }
    }

    if (!picks.length) {
      // Vẫn 0 → ngân hàng câu hỏi thực sự rỗng (chưa seed). Lúc này throw đúng.
      throw new NotFoundException(
        'Ngân hàng câu hỏi rỗng — chưa có câu nào APPROVED để luyện. Liên hệ admin để seed dữ liệu.',
      );
    }

    const attempt = await this.prisma.$transaction(async (tx) => {
      const a = await tx.examAttempt.create({
        data: {
          userId,
          examId: exam.id,
          status: ExamAttemptStatus.IN_PROGRESS,
          courseIdAtAttempt: u.courseId,
          answersState: {
            note: 'practice-personalized',
            displayModeHint: ExamDisplayMode.ONE_BY_ONE,
          } as Prisma.InputJsonValue,
        },
        select: { id: true },
      });

      let oi = 0;
      for (const p of picks) {
        await tx.examAttemptQuestion.create({
          data: {
            attemptId: a.id,
            examQuestionId: null,
            questionId: p.qid,
            orderIndex: oi++,
            points: new Prisma.Decimal(1),
            snapshot: p.snap,
          },
        });
      }
      return a;
    });

    return {
      attemptId: attempt.id,
      exam: { id: exam.id, title: exam.title },
      topics: rec.practiceTopicIds,
      tags: rec.practiceTagIds ?? [],
      countPerTopic: perTopic,
    };
  }

  async getCourseOverview(
    courseId: string,
    windowDays = 30,
    examId?: string,
  ): Promise<CourseLearningOverviewResponse> {
    const course = await this.prisma.course.findUnique({ where: { id: courseId }, select: { id: true, name: true } });
    if (!course) throw new NotFoundException('Không tìm thấy khoá học');

    const days = Math.max(7, Math.min(365, Number(windowDays || 30)));
    const from = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const examWhere = examId ? Prisma.sql`and ea.exam_id = ${examId}::uuid` : Prisma.empty;

    const [summaryRow] = await this.prisma.$queryRaw<
      {
        completed_attempts: number;
        distinct_students: number;
        total_details: number;
        auto_graded: number;
        auto_correct: number;
        scored_with_max: number;
        score_sum: Prisma.Decimal | null;
        max_sum: Prisma.Decimal | null;
      }[]
    >(Prisma.sql`
      select
        (select count(*)::int
           from exam_attempts ea
          where ea.course_id_at_attempt = ${courseId}::uuid
            and ea.status = 'COMPLETED'
            and ea.end_time is not null
            and ea.end_time >= ${from}
            ${examWhere}) as completed_attempts,
        (select count(distinct ea.user_id)::int
           from exam_attempts ea
          where ea.course_id_at_attempt = ${courseId}::uuid
            and ea.status = 'COMPLETED'
            and ea.end_time is not null
            and ea.end_time >= ${from}
            ${examWhere}) as distinct_students,
        (select count(*)::int
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
          where ea.course_id_at_attempt = ${courseId}::uuid
            and ea.status = 'COMPLETED'
            and ea.end_time is not null
            and ea.end_time >= ${from}
            ${examWhere}) as total_details,
        (select count(*)::int
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
          where ea.course_id_at_attempt = ${courseId}::uuid
            and ea.status = 'COMPLETED'
            and ea.end_time is not null
            and ea.end_time >= ${from}
            ${examWhere}
            and ad.is_correct is not null) as auto_graded,
        (select count(*)::int
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
          where ea.course_id_at_attempt = ${courseId}::uuid
            and ea.status = 'COMPLETED'
            and ea.end_time is not null
            and ea.end_time >= ${from}
            ${examWhere}
            and ad.is_correct = true) as auto_correct,
        (select count(*)::int
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
           left join exam_attempt_questions eaq on eaq.id = ad.exam_attempt_question_id
          where ea.course_id_at_attempt = ${courseId}::uuid
            and ea.status = 'COMPLETED'
            and ea.end_time is not null
            and ea.end_time >= ${from}
            ${examWhere}
            and ad.score_earned is not null
            and eaq.points is not null) as scored_with_max,
        (select coalesce(sum(ad.score_earned), 0)
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
           left join exam_attempt_questions eaq on eaq.id = ad.exam_attempt_question_id
          where ea.course_id_at_attempt = ${courseId}::uuid
            and ea.status = 'COMPLETED'
            and ea.end_time is not null
            and ea.end_time >= ${from}
            ${examWhere}
            and ad.score_earned is not null
            and eaq.points is not null) as score_sum,
        (select coalesce(sum(eaq.points), 0)
           from attempt_details ad
           join exam_attempts ea on ea.id = ad.attempt_id
           left join exam_attempt_questions eaq on eaq.id = ad.exam_attempt_question_id
          where ea.course_id_at_attempt = ${courseId}::uuid
            and ea.status = 'COMPLETED'
            and ea.end_time is not null
            and ea.end_time >= ${from}
            ${examWhere}
            and ad.score_earned is not null
            and eaq.points is not null) as max_sum
    `);

    const autoCorrect = Number(summaryRow?.auto_correct ?? 0);
    const autoGraded = Number(summaryRow?.auto_graded ?? 0);
    const maxSum = summaryRow?.max_sum != null ? Number(summaryRow.max_sum) : 0;
    const scoreSum = summaryRow?.score_sum != null ? Number(summaryRow.score_sum) : 0;
    const scoreVsMaxRate = maxSum > 0 ? scoreSum / maxSum : null;

    const byTopicRaw = await this.prisma.$queryRaw<
      {
        topic_id: string;
        topic_name: string;
        category_name: string;
        auto_graded: number;
        auto_correct: number;
        scored_with_max: number;
        score_sum: Prisma.Decimal | null;
        max_sum: Prisma.Decimal | null;
      }[]
    >(Prisma.sql`
      select
        t.id as topic_id,
        t.name as topic_name,
        c.name as category_name,
        count(*) filter (where ad.is_correct is not null)::int as auto_graded,
        count(*) filter (where ad.is_correct = true)::int as auto_correct,
        count(*) filter (where ad.score_earned is not null and eaq.points is not null)::int as scored_with_max,
        coalesce(sum(case when ad.score_earned is not null and eaq.points is not null then ad.score_earned else 0 end), 0) as score_sum,
        coalesce(sum(case when ad.score_earned is not null and eaq.points is not null then eaq.points else 0 end), 0) as max_sum
      from attempt_details ad
      join exam_attempts ea on ea.id = ad.attempt_id
      join questions q on q.id = ad.question_id
      -- q.topic_id dropped — derive subject via chapters.subject_id
      join chapters ch on ch.id = q.chapter_id
      join topics t on t.id = ch.subject_id
      join categories c on c.id = t.category_id
      left join exam_attempt_questions eaq on eaq.id = ad.exam_attempt_question_id
      where ea.course_id_at_attempt = ${courseId}::uuid
        and ea.status = 'COMPLETED'
        and ea.end_time is not null
        and ea.end_time >= ${from}
        ${examWhere}
      group by t.id, t.name, c.name
      order by t.name asc
    `);

    const byTopic = byTopicRaw.map((r) => {
      const g = Number(r.auto_graded);
      const c = Number(r.auto_correct);
      const m = Number(r.max_sum ?? 0);
      const s = Number(r.score_sum ?? 0);
      return {
        topicId: r.topic_id,
        topicName: r.topic_name,
        categoryName: r.category_name,
        autoGraded: g,
        autoCorrect: c,
        autoCorrectRate: rateOrNull(c, g),
        scoredWithMax: Number(r.scored_with_max),
        scoreVsMaxRate: m > 0 ? s / m : null,
      };
    });

    const topicRowsForHighlights = byTopic
      .filter((t) => t.autoGraded >= MIN_TOPIC_N)
      .map((t) => ({
        topicId: t.topicId,
        label: `${t.topicName} (${t.categoryName})`,
        autoCorrectRate: t.autoCorrectRate ?? 0,
        n: t.autoGraded,
      }));
    const sorted = [...topicRowsForHighlights].sort((a, b) => b.autoCorrectRate - a.autoCorrectRate);
    const strengthTopics = sorted.slice(0, Math.min(3, sorted.length));
    const sId = new Set(strengthTopics.map((x) => x.topicId));
    const weakTopics: typeof strengthTopics = [];
    for (let i = sorted.length - 1; i >= 0 && weakTopics.length < 3; i--) {
      if (!sId.has(sorted[i].topicId)) weakTopics.push(sorted[i]);
    }
    weakTopics.reverse();

    const notes: string[] = [];
    if (autoGraded === 0 && Number(summaryRow?.scored_with_max ?? 0) > 0) {
      notes.push('Phần lớn dữ liệu là chấm tay; ưu tiên xem “Điểm/max” theo chủ đề.');
    }
    if (autoGraded > 0 && byTopic.some((t) => t.autoGraded > 0 && t.autoGraded < MIN_TOPIC_N)) {
      notes.push(`Một số chủ đề có quá ít câu tự chấm (< ${MIN_TOPIC_N}) nên không đưa vào “mạnh/yếu”.`);
    }

    return {
      courseId: course.id,
      courseName: course.name,
      windowDays: days,
      summary: {
        completedAttempts: Number(summaryRow?.completed_attempts ?? 0),
        distinctStudents: Number(summaryRow?.distinct_students ?? 0),
        totalDetails: Number(summaryRow?.total_details ?? 0),
        autoGraded,
        autoCorrect,
        autoCorrectRate: rateOrNull(autoCorrect, autoGraded),
        scoredWithMax: Number(summaryRow?.scored_with_max ?? 0),
        scoreVsMaxRate,
      },
      byTopic,
      highlights: { strengthTopics, weakTopics },
      notes,
    };
  }
}
