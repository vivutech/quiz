/**
 * Practice Browse Service — endpoints duyệt theo Danh mục / Môn cho trang
 * `/learn/practice/c/[slug]` và `/learn/practice/s/[slug]`.
 *
 * Tách riêng khỏi PracticeSessionsService (chỉ lo session CRUD) để service này
 * thuần đọc/aggregate, không có side-effect (không tạo session, không update
 * mastery). Dùng cho HUB redesign Phase 1 + Subject detail Phase 2.
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, ExamType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { LevelsService } from '../levels/levels.service';

export interface CategoryListItem {
  id: string;
  name: string;
  slug: string;
  subjectCount: number;
  examCount: number;
  followedSubjectCount: number;
}

/**
 * Compact select cho recommendation card — vừa đủ FE render ExamCard.
 * Tránh trả full Exam (description text dài, JSON metadata).
 */
const EXAM_RECOMMEND_SELECT = {
  id: true,
  title: true,
  type: true,
  status: true,
  visibility: true,
  timeLimitMins: true,
  primarySubjectId: true,
  primarySubject: {
    select: {
      id: true,
      name: true,
      slug: true,
      iconCode: true,
      category: { select: { id: true, name: true, slug: true } },
    },
  },
  _count: { select: { examQuestions: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ExamSelect;

@Injectable()
export class PracticeBrowseService {
  constructor(
    private readonly prisma: PrismaService,
    /** Phase 2 (Level axis) — resolve Level hiện tại của user để thu hẹp danh sách đề. */
    private readonly levels: LevelsService,
  ) {}

  /**
   * GET /practice/categories — list danh mục cho sidebar + hub zone 3.
   * Cho mọi role; STUDENT thấy examCount đã được scope theo course (giống
   * findAllForUser ở exams.service) để con số khớp với thực tế thấy được.
   */
  async listCategories(user: AuthUser): Promise<CategoryListItem[]> {
    // 1. Lấy category + count subject ACTIVE.
    const cats = await this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        _count: {
          select: {
            subjects: { where: { status: 'ACTIVE' } },
          },
        },
      },
    });

    // 2. Đếm PRACTICE exam theo primarySubjectId (group by). Where clause
    //    PHẢI khớp findAllForUser để con số UI hiện = số đề thực tế click vào.
    const examWhere = await this.buildVisibleExamWhere(user);
    const examGroups = await this.prisma.exam.groupBy({
      by: ['primarySubjectId'],
      where: {
        ...examWhere,
        primarySubjectId: { not: null },
      },
      _count: { _all: true },
    });
    const visibleSubjectIds = examGroups
      .map((g) => g.primarySubjectId)
      .filter((id): id is string => id !== null);

    // 3. Map primarySubjectId → categoryId để cộng dồn examCount theo category.
    const subjectCategoryMap =
      visibleSubjectIds.length === 0
        ? new Map<string, string>()
        : new Map(
            (
              await this.prisma.subject.findMany({
                where: { id: { in: visibleSubjectIds } },
                select: { id: true, categoryId: true },
              })
            ).map((s) => [s.id, s.categoryId]),
          );

    const examCountByCategory = new Map<string, number>();
    for (const g of examGroups) {
      if (!g.primarySubjectId) continue;
      const catId = subjectCategoryMap.get(g.primarySubjectId);
      if (!catId) continue;
      examCountByCategory.set(
        catId,
        (examCountByCategory.get(catId) ?? 0) + g._count._all,
      );
    }

    // 4. followedSubjectCount theo category (UserSubjectFollow join subject).
    const follows = await this.prisma.userSubjectFollow.findMany({
      where: { userId: user.id },
      select: { subject: { select: { categoryId: true } } },
    });
    const followCountByCategory = new Map<string, number>();
    for (const f of follows) {
      const catId = f.subject.categoryId;
      followCountByCategory.set(catId, (followCountByCategory.get(catId) ?? 0) + 1);
    }

    return cats.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      subjectCount: c._count.subjects,
      examCount: examCountByCategory.get(c.id) ?? 0,
      followedSubjectCount: followCountByCategory.get(c.id) ?? 0,
    }));
  }

  /**
   * GET /practice/categories/:slug — detail category với subject list.
   * Cho mỗi subject: progress (mastery%), weak chapter, follow status, exam count.
   * PC-4 implementation đầy đủ.
   */
  async getCategoryBySlug(user: AuthUser, slug: string) {
    const category = await this.prisma.category.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true },
    });
    if (!category) {
      throw new NotFoundException(`Không tìm thấy danh mục "${slug}"`);
    }

    // List subjects ACTIVE của category.
    const subjects = await this.prisma.subject.findMany({
      where: { categoryId: category.id, status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        slug: true,
        code: true,
        description: true,
        iconCode: true,
        imageUrl: true,
        followerCount: true,
        _count: { select: { chapters: true } },
      },
    });
    const subjectIds = subjects.map((s) => s.id);

    // Exam count per subject (PRACTICE only, scoped to user visibility).
    const examWhere = await this.buildVisibleExamWhere(user);
    const examGroups =
      subjectIds.length === 0
        ? []
        : await this.prisma.exam.groupBy({
            by: ['primarySubjectId'],
            where: {
              ...examWhere,
              primarySubjectId: { in: subjectIds },
            },
            _count: { _all: true },
          });
    const examCountBySubject = new Map<string, number>();
    for (const g of examGroups) {
      if (g.primarySubjectId) examCountBySubject.set(g.primarySubjectId, g._count._all);
    }

    // Followed status — UserSubjectFollow rows của user trong subject này.
    const myFollows =
      subjectIds.length === 0
        ? []
        : await this.prisma.userSubjectFollow.findMany({
            where: { userId: user.id, subjectId: { in: subjectIds } },
            select: { subjectId: true },
          });
    const followedSet = new Set(myFollows.map((f) => f.subjectId));

    // Mastery + weak chapter — aggregate từ `attempt_details` snapshot (subject_id_at_attempt
    // + chapter_id_at_attempt + is_correct). Snapshot có sẵn từ Phase 2.5 backfill,
    // tránh phải JOIN qua questions → chapters → subjects (chậm hơn). Chỉ tính câu
    // is_correct IS NOT NULL (đã chấm tự động).
    //
    // mastery = correctRate × 100 (0..100). MIN_SAMPLE = 3 — dưới ngưỡng coi như chưa có data.
    // weakChapterCode = chapter có correctRate thấp nhất trong subject (cũng ≥ MIN_SAMPLE).
    const masteryByIdx =
      subjectIds.length === 0
        ? new Map<string, { mastery: number; weakChapterCode: string | null }>()
        : await this.computeMastery(user.id, subjectIds);

    const subjectItems = subjects.map((s) => {
      const m = masteryByIdx.get(s.id);
      const mastery = m?.mastery ?? 0;
      const weakChapterCode = m?.weakChapterCode ?? null;
      return {
        id: s.id,
        name: s.name,
        slug: s.slug,
        code: s.code,
        description: s.description,
        iconCode: s.iconCode,
        imageUrl: s.imageUrl,
        chapterCount: s._count.chapters,
        examCount: examCountBySubject.get(s.id) ?? 0,
        followerCount: s.followerCount,
        isFollowed: followedSet.has(s.id),
        mastery,
        weakChapterCode,
      };
    });

    return {
      ...category,
      subjects: subjectItems,
    };
  }

  /**
   * Compute mastery + weak chapter cho danh sách subject. Một call duy nhất
   * gồm 2 raw query:
   *   1. Aggregate auto-graded attempts per subject → autoCorrectRate
   *   2. Aggregate auto-graded attempts per chapter trong các subject này → tìm
   *      chapter có rate thấp nhất (≥ MIN_SAMPLE) làm weakChapterCode.
   *
   * Dùng snapshot columns (subject_id_at_attempt, chapter_id_at_attempt) nên
   * KHÔNG phải JOIN qua questions. Nhanh cả với user có 1000+ attempts.
   */
  private async computeMastery(
    userId: string,
    subjectIds: string[],
  ): Promise<Map<string, { mastery: number; weakChapterCode: string | null }>> {
    const MIN_SAMPLE = 3;

    type SubjectRow = {
      subject_id: string;
      total: bigint;
      correct: bigint;
    };
    const subjectStats = await this.prisma.$queryRaw<SubjectRow[]>`
      SELECT
        ad.subject_id_at_attempt AS subject_id,
        COUNT(*)::bigint AS total,
        COUNT(*) FILTER (WHERE ad.is_correct = true)::bigint AS correct
      FROM attempt_details ad
      JOIN exam_attempts ea ON ea.id = ad.attempt_id
      WHERE ea.user_id = ${userId}::uuid
        AND ea.status = 'COMPLETED'
        AND ad.is_correct IS NOT NULL
        AND ad.subject_id_at_attempt = ANY(${subjectIds}::uuid[])
      GROUP BY ad.subject_id_at_attempt
    `;

    type ChapterRow = {
      subject_id: string;
      chapter_id: string;
      chapter_name: string | null;
      total: bigint;
      correct: bigint;
    };
    // Pick weakest chapter per subject — chỉ trả chapter có ≥ MIN_SAMPLE để
    // tránh "1 câu sai" thành weak. Lấy name snapshot để khỏi join.
    const chapterStats = await this.prisma.$queryRaw<ChapterRow[]>`
      SELECT
        ad.subject_id_at_attempt AS subject_id,
        ad.chapter_id_at_attempt AS chapter_id,
        ad.chapter_name_snapshot AS chapter_name,
        COUNT(*)::bigint AS total,
        COUNT(*) FILTER (WHERE ad.is_correct = true)::bigint AS correct
      FROM attempt_details ad
      JOIN exam_attempts ea ON ea.id = ad.attempt_id
      WHERE ea.user_id = ${userId}::uuid
        AND ea.status = 'COMPLETED'
        AND ad.is_correct IS NOT NULL
        AND ad.chapter_id_at_attempt IS NOT NULL
        AND ad.subject_id_at_attempt = ANY(${subjectIds}::uuid[])
      GROUP BY ad.subject_id_at_attempt, ad.chapter_id_at_attempt, ad.chapter_name_snapshot
      HAVING COUNT(*) >= ${MIN_SAMPLE}
    `;

    // Compute weakChapter per subject = min(correct/total) trong chapterStats
    const weakBySubject = new Map<string, { rate: number; name: string | null }>();
    for (const c of chapterStats) {
      const total = Number(c.total);
      const correct = Number(c.correct);
      if (total <= 0) continue;
      const rate = correct / total;
      const current = weakBySubject.get(c.subject_id);
      if (!current || rate < current.rate) {
        weakBySubject.set(c.subject_id, { rate, name: c.chapter_name });
      }
    }

    const result = new Map<string, { mastery: number; weakChapterCode: string | null }>();
    for (const s of subjectStats) {
      const total = Number(s.total);
      const correct = Number(s.correct);
      const mastery =
        total >= MIN_SAMPLE && total > 0 ? Math.round((correct / total) * 100) : 0;
      const weak = weakBySubject.get(s.subject_id);
      result.set(s.subject_id, {
        mastery,
        weakChapterCode: weak?.name ?? null,
      });
    }
    return result;
  }

  /**
   * GET /practice/subjects/:slug — Phase 2 subject detail.
   *
   * Trả về: subject meta + chapter list (kèm mastery per chapter) + exam list
   * (PRACTICE primary subject = this, đã scope visibility) + total attempts +
   * weak chapter code + mastery tổng.
   *
   * Layout này phục vụ trang `/learn/practice/s/[slug]` với 4 tab:
   *   - Đề có sẵn  → trả exams trong response
   *   - Tạo phiên  → FE deep-link sang /setup?topicId=<id>
   *   - Câu sai môn này → FE gọi /practice/subjects/:slug/wrong-count
   *   - Tiến độ   → FE render từ mastery + chapter breakdown
   */
  async getSubjectBySlug(user: AuthUser, slug: string) {
    const subject = await this.prisma.subject.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        code: true,
        description: true,
        iconCode: true,
        imageUrl: true,
        followerCount: true,
        status: true,
        category: { select: { id: true, name: true, slug: true } },
      },
    });
    if (!subject || subject.status !== 'ACTIVE') {
      throw new NotFoundException(`Không tìm thấy môn học "${slug}"`);
    }

    // Chapters + mastery per chapter (raw SQL aggregate attempt_details snapshot).
    // `_count` của chapter.questions với filter `lifecycleState` không inline
    // được trong select khi field là enum — tách thành raw groupBy riêng.
    const [chapters, chapterQuestionCounts, chapterStats, exams, follow] =
      await Promise.all([
        this.prisma.chapter.findMany({
          where: { subjectId: subject.id, status: 'ACTIVE' },
          orderBy: { orderIndex: 'asc' },
          select: {
            id: true,
            code: true,
            name: true,
            description: true,
            orderIndex: true,
            isDefault: true,
          },
        }),
        this.prisma.question.groupBy({
          by: ['chapterId'],
          where: {
            chapter: { subjectId: subject.id, status: 'ACTIVE' },
            lifecycleState: 'APPROVED',
          },
          _count: { _all: true },
        }),
        this.computeChapterMastery(user.id, subject.id),
        this.prisma.exam.findMany({
          where: { ...(await this.buildVisibleExamWhere(user)), primarySubjectId: subject.id },
          orderBy: { updatedAt: 'desc' },
          select: EXAM_RECOMMEND_SELECT,
        }),
        // UserSubjectFollow PK = (userId, subjectId) — no `id` field. Dùng
        // composite key qua findUnique để check tồn tại.
        this.prisma.userSubjectFollow.findUnique({
          where: { userId_subjectId: { userId: user.id, subjectId: subject.id } },
          select: { userId: true },
        }),
      ]);

    const questionCountByChapter = new Map(
      chapterQuestionCounts.map((q) => [q.chapterId, q._count._all]),
    );

    // Subject-level mastery = trung bình correctRate qua tất cả attempt_details
    // của môn (snapshot). Reuse computeMastery cho 1 subject để khỏi lặp code.
    const subjectMastery = (await this.computeMastery(user.id, [subject.id])).get(subject.id) ?? {
      mastery: 0,
      weakChapterCode: null,
    };

    return {
      ...subject,
      isFollowed: !!follow,
      mastery: subjectMastery.mastery,
      weakChapterCode: subjectMastery.weakChapterCode,
      chapters: chapters.map((c) => {
        const m = chapterStats.get(c.id);
        return {
          id: c.id,
          code: c.code,
          name: c.name,
          description: c.description,
          orderIndex: c.orderIndex,
          isDefault: c.isDefault,
          questionCount: questionCountByChapter.get(c.id) ?? 0,
          mastery: m?.mastery ?? 0,
          attemptedCount: m?.total ?? 0,
        };
      }),
      exams,
    };
  }

  /**
   * GET /practice/subjects/:slug/wrong-count — PC-P2-2.
   *
   * Đếm câu sai user cần ôn lại CỦA subject này. Dùng cho tab "Câu sai môn này"
   * trên trang subject detail. Match logic với MasteryService.countDueForReview
   * (masteryLevel < 3, dueAt ≤ now), nhưng filter thêm subject.
   */
  async getSubjectWrongCount(user: AuthUser, slug: string) {
    const subject = await this.prisma.subject.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!subject) throw new NotFoundException(`Không tìm thấy môn "${slug}"`);

    type Row = { count: bigint };
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT COUNT(*)::bigint AS count
      FROM user_question_mastery uqm
      JOIN questions q ON q.id = uqm.question_id
      JOIN chapters c ON c.id = q.chapter_id
      WHERE uqm.user_id = ${user.id}::uuid
        AND uqm.mastery_level < 3
        AND (uqm.next_review_at IS NULL OR uqm.next_review_at <= NOW())
        AND c.subject_id = ${subject.id}::uuid
    `;
    return { count: Number(rows[0]?.count ?? 0) };
  }

  /**
   * Breakdown câu sai theo môn — dùng cho trang `/learn/practice/wrong-review`
   * (PC-P2-4). Trả về total + per-subject count cho mọi subject user CÓ câu
   * sai pending.
   *
   * Output thứ tự descending theo count để FE list môn nặng nhất trước.
   */
  async getWrongReviewBreakdown(user: AuthUser) {
    type Row = {
      subject_id: string;
      subject_name: string;
      subject_slug: string | null;
      count: bigint;
    };
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT
        s.id AS subject_id,
        s.name AS subject_name,
        s.slug AS subject_slug,
        COUNT(*)::bigint AS count
      FROM user_question_mastery uqm
      JOIN questions q ON q.id = uqm.question_id
      JOIN chapters c ON c.id = q.chapter_id
      JOIN topics s ON s.id = c.subject_id
      WHERE uqm.user_id = ${user.id}::uuid
        AND uqm.mastery_level < 3
        AND (uqm.next_review_at IS NULL OR uqm.next_review_at <= NOW())
        AND s.status = 'ACTIVE'
      GROUP BY s.id, s.name, s.slug
      ORDER BY count DESC, s.name ASC
    `;
    const bySubject = rows.map((r) => ({
      subjectId: r.subject_id,
      subjectName: r.subject_name,
      subjectSlug: r.subject_slug,
      count: Number(r.count),
    }));
    const total = bySubject.reduce((acc, r) => acc + r.count, 0);
    return { total, bySubject };
  }

  /**
   * Mastery per chapter trong 1 subject. Tách khỏi `computeMastery` (which is
   * across-subject aggregate cho category page) để query gọn — chỉ 1 SQL pass.
   *
   * Khác với computeMastery: không cần ngưỡng MIN_SAMPLE vì user vào trang
   * subject detail muốn thấy MỌI chapter có attempt (kể cả 1 câu). Chapter chưa
   * có attempt → mastery 0, attemptedCount 0.
   */
  private async computeChapterMastery(userId: string, subjectId: string) {
    type Row = {
      chapter_id: string;
      total: bigint;
      correct: bigint;
    };
    const rows = await this.prisma.$queryRaw<Row[]>`
      SELECT
        ad.chapter_id_at_attempt AS chapter_id,
        COUNT(*)::bigint AS total,
        COUNT(*) FILTER (WHERE ad.is_correct = true)::bigint AS correct
      FROM attempt_details ad
      JOIN exam_attempts ea ON ea.id = ad.attempt_id
      WHERE ea.user_id = ${userId}::uuid
        AND ea.status = 'COMPLETED'
        AND ad.is_correct IS NOT NULL
        AND ad.chapter_id_at_attempt IS NOT NULL
        AND ad.subject_id_at_attempt = ${subjectId}::uuid
      GROUP BY ad.chapter_id_at_attempt
    `;
    const result = new Map<string, { mastery: number; total: number }>();
    for (const r of rows) {
      const total = Number(r.total);
      const correct = Number(r.correct);
      result.set(r.chapter_id, {
        mastery: total > 0 ? Math.round((correct / total) * 100) : 0,
        total,
      });
    }
    return result;
  }

  /**
   * GET /practice/recommendations — gợi ý đề có "lý do" cho hub Zone 2.
   *
   * Strategy mix 3 nhóm (tổng tối đa `limit`, deduplicate):
   *   1. WEAK_CHAPTER (ưu tiên 1): đề có primarySubject mà user có chương yếu
   *      (rate < 70%, sample ≥ MIN_SAMPLE) — đeo theo weakChapterCode.
   *   2. UNTRIED      (ưu tiên 2): đề PRACTICE user chưa từng attempt.
   *   3. NEW          (ưu tiên 3): đề PRACTICE updatedAt mới nhất — fallback khi
   *      WEAK + UNTRIED không đủ.
   *
   * Tối ưu: gom các query thành Promise.all để giảm round-trip. Không tính
   * "POPULAR" trong MVP vì cần aggregate attempts (đắt cho dev DB nhỏ và chưa
   * có cache). Bổ sung sau ở Phase 2 nếu cần.
   */
  async getRecommendations(user: AuthUser, limit = 6) {
    const safeLimit = Math.max(1, Math.min(12, Math.floor(limit)));
    const examWhere = await this.buildVisibleExamWhere(user);

    // Run 3 strategies in parallel.
    const [weakItems, untriedItems, newItems] = await Promise.all([
      this.recommendByWeakChapter(user, examWhere, safeLimit),
      this.recommendUntried(user, examWhere, safeLimit),
      this.recommendNewest(examWhere, safeLimit),
    ]);

    // Merge by examId; priority: WEAK_CHAPTER > UNTRIED > NEW.
    type Item = {
      exam: unknown;
      reason: 'WEAK_CHAPTER' | 'UNTRIED' | 'NEW';
      reasonText: string;
      weakChapterCode?: string | null;
    };
    const seen = new Set<string>();
    const result: Item[] = [];

    const pickFrom = (
      items: Array<{
        exam: { id: string } & Record<string, unknown>;
        weakChapterCode?: string | null;
      }>,
      reason: Item['reason'],
      reasonText: (it: (typeof items)[number]) => string,
      maxFromSource: number,
    ) => {
      let added = 0;
      for (const it of items) {
        if (result.length >= safeLimit) break;
        if (added >= maxFromSource) break;
        if (seen.has(it.exam.id)) continue;
        seen.add(it.exam.id);
        result.push({
          exam: it.exam,
          reason,
          reasonText: reasonText(it),
          weakChapterCode: reason === 'WEAK_CHAPTER' ? it.weakChapterCode ?? null : undefined,
        });
        added += 1;
      }
    };

    // Cap 2 mỗi category để mix đa dạng — không spam toàn weak nếu user yếu nhiều môn.
    pickFrom(
      weakItems,
      'WEAK_CHAPTER',
      (it) =>
        it.weakChapterCode
          ? `Sửa điểm yếu: ${it.weakChapterCode}`
          : 'Cải thiện môn bạn còn yếu',
      2,
    );
    pickFrom(untriedItems, 'UNTRIED', () => 'Bạn chưa thử đề này', 2);
    pickFrom(newItems, 'NEW', () => 'Đề mới', safeLimit);

    return result;
  }

  /**
   * Pick đề có primarySubject trùng với subject user có chương yếu. Top 6
   * weak chapter (across all subjects of user); với mỗi weak, lấy 1 đề
   * PRACTICE primary đó (ưu tiên đề mới hơn).
   */
  private async recommendByWeakChapter(
    user: AuthUser,
    examWhere: Prisma.ExamWhereInput,
    cap: number,
  ) {
    const MIN_SAMPLE = 5;
    const WEAK_THRESHOLD = 0.7;

    type Row = {
      subject_id: string;
      chapter_id: string;
      chapter_name: string | null;
      total: bigint;
      correct: bigint;
    };
    const weaks = await this.prisma.$queryRaw<Row[]>`
      SELECT
        ad.subject_id_at_attempt AS subject_id,
        ad.chapter_id_at_attempt AS chapter_id,
        ad.chapter_name_snapshot AS chapter_name,
        COUNT(*)::bigint AS total,
        COUNT(*) FILTER (WHERE ad.is_correct = true)::bigint AS correct
      FROM attempt_details ad
      JOIN exam_attempts ea ON ea.id = ad.attempt_id
      WHERE ea.user_id = ${user.id}::uuid
        AND ea.status = 'COMPLETED'
        AND ad.is_correct IS NOT NULL
        AND ad.subject_id_at_attempt IS NOT NULL
        AND ad.chapter_id_at_attempt IS NOT NULL
      GROUP BY ad.subject_id_at_attempt, ad.chapter_id_at_attempt, ad.chapter_name_snapshot
      HAVING COUNT(*) >= ${MIN_SAMPLE}
      ORDER BY (COUNT(*) FILTER (WHERE ad.is_correct = true)::float / COUNT(*)::float) ASC
      LIMIT 12
    `;

    // Filter < threshold, dedupe by subject (chỉ lấy chapter yếu nhất mỗi subject).
    const seenSubject = new Set<string>();
    const candidates: Array<{ subjectId: string; chapterName: string | null }> = [];
    for (const w of weaks) {
      const total = Number(w.total);
      const correct = Number(w.correct);
      if (total === 0) continue;
      if (correct / total >= WEAK_THRESHOLD) continue;
      if (seenSubject.has(w.subject_id)) continue;
      seenSubject.add(w.subject_id);
      candidates.push({ subjectId: w.subject_id, chapterName: w.chapter_name });
      if (candidates.length >= cap) break;
    }
    if (candidates.length === 0) return [];

    // Pick 1 đề mới nhất per subject.
    const exams = await this.prisma.exam.findMany({
      where: { ...examWhere, primarySubjectId: { in: candidates.map((c) => c.subjectId) } },
      orderBy: { updatedAt: 'desc' },
      select: EXAM_RECOMMEND_SELECT,
    });
    // Group by primarySubjectId — keep newest.
    const byPrimary = new Map<string, (typeof exams)[number]>();
    for (const e of exams) {
      if (e.primarySubjectId && !byPrimary.has(e.primarySubjectId)) {
        byPrimary.set(e.primarySubjectId, e);
      }
    }
    return candidates
      .map((c) => {
        const exam = byPrimary.get(c.subjectId);
        if (!exam) return null;
        return { exam, weakChapterCode: c.chapterName };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  /** Đề PRACTICE user chưa từng có ExamAttempt. */
  private async recommendUntried(
    user: AuthUser,
    examWhere: Prisma.ExamWhereInput,
    cap: number,
  ) {
    const attemptedExamIds = (
      await this.prisma.examAttempt.findMany({
        where: { userId: user.id },
        select: { examId: true },
        distinct: ['examId'],
      })
    ).map((a) => a.examId);

    const exams = await this.prisma.exam.findMany({
      where: {
        ...examWhere,
        id: attemptedExamIds.length > 0 ? { notIn: attemptedExamIds } : undefined,
      },
      orderBy: { updatedAt: 'desc' },
      take: cap,
      select: EXAM_RECOMMEND_SELECT,
    });
    return exams.map((exam) => ({ exam }));
  }

  /** Đề PRACTICE mới nhất — fallback khi WEAK + UNTRIED chưa đủ. */
  private async recommendNewest(examWhere: Prisma.ExamWhereInput, cap: number) {
    const exams = await this.prisma.exam.findMany({
      where: examWhere,
      orderBy: { updatedAt: 'desc' },
      take: cap,
      select: EXAM_RECOMMEND_SELECT,
    });
    return exams.map((exam) => ({ exam }));
  }

  /**
   * Where clause khớp findAllForUser cho STUDENT — đảm bảo examCount UI hiển thị
   * = số đề thực tế thấy được khi click vào filter. KHÔNG dùng `findAllForUser`
   * trực tiếp vì nó returns array (lãng phí), ta chỉ cần predicate.
   */
  private async buildVisibleExamWhere(user: AuthUser): Promise<Prisma.ExamWhereInput> {
    const where: Prisma.ExamWhereInput = {
      contestId: null,
      type: ExamType.PRACTICE,
    };
    if (user.role === 'STUDENT') {
      where.status = ExamStatus.PUBLISHED;
      where.visibility = { in: ['PUBLIC', 'COURSE'] as const };
      if (user.courseId) {
        where.OR = [
          { examCourses: { none: {} } },
          { examCourses: { some: { courseId: user.courseId } } },
        ];
      } else {
        where.examCourses = { none: {} };
      }
      // Phase 2 (Level axis) — cùng logic thu hẹp theo Level như exams.service.
      const userLevelId = user.courseId
        ? await this.levels.getUserCourseLevel(user.id, user.courseId)
        : null;
      if (userLevelId) {
        where.AND = [
          {
            OR: [
              { examLevels: { none: {} } },
              { examLevels: { some: { levelId: userLevelId } } },
            ],
          },
        ];
      } else {
        where.examLevels = { none: {} };
      }
    }
    return where;
  }
}
