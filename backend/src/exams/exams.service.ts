import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, ExamType, Prisma, QuestionLifecycleState } from '@prisma/client';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { userCanAccessExamByCourses, userCanAccessExamByLevels } from '../common/utils/exam-access.util';
// Phase X — parseMatrixRows removed; matrix-config legacy gone.
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AddExamQuestionDto } from './dto/add-exam-question.dto';
import { CreateExamDto } from './dto/create-exam.dto';
import { CreateExamSectionDto } from './dto/create-section.dto';
// Phase X — CreateQuestionGroupDto / PatchQuestionGroupDto retired with pool model.
import { UpdateExamDto } from './dto/update-exam.dto';
import { UpdateExamSectionDto } from './dto/update-section.dto';
import { ExamSubjectStatsService } from './exam-topic-stats.service';
import { ExamCompositionService } from './exam-composition.service';
import { LevelsService } from '../levels/levels.service';

/**
 * Phase C — Ngưỡng share% để xếp 1 đề vào "đề liên quan" của topic.
 * Giữ đồng bộ với docs/exam-topic-architecture.md §G (decision #1).
 * Đặt ở mức 25 — chấp nhận đề có ≥ 1/4 nội dung của topic; đủ thấp để
 * đề mix vào được, đủ cao để loại đề chỉ có 1–2 câu lẻ.
 *
 * NOTE: FE copy ở `app/learn/topics/[slug]/page.tsx` cũng nói "≥ 25%".
 * Khi tinh chỉnh giá trị này, sửa cả 2 nơi.
 */
const RELATED_THRESHOLD_PCT = 25;

/**
 * Phase E — Ngưỡng để 1 topic xuất hiện trong `subjectStats` eager-load của
 * exam list. Bỏ qua topic "bụi" (vd 1 câu trong đề 50 câu) để chip phân bổ
 * không bị nhiễu. FE `ExamCard.tsx` cũng filter lại với cùng ngưỡng để
 * an toàn (server source-of-truth, FE chỉ phòng hờ).
 */
const DUST_TOPIC_THRESHOLD_PCT = 5;

/** Số chip phân bổ topic tối đa hiển thị trên ExamCard. */
const TOP_TOPIC_CHIPS = 3;

/** Pagination defaults — match arch doc §C. */
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;

/**
 * Shape chuẩn cho mọi danh sách "exam card" — ExamCard frontend reuse được
 * giữa /exams (Thi thử / Ôn luyện) và /topics/feed/by-slug/.../exams (topic
 * detail Phase C). Giữ ở 1 chỗ để các endpoint không trả schema lệch nhau.
 */
const EXAM_CARD_SELECT = {
  id: true,
  title: true,
  type: true,
  status: true,
  timeLimitMins: true,
  maxAttemptsPerUser: true,
  availableFrom: true,
  availableUntil: true,
  displayMode: true,
  revealAnswersAfterSubmit: true,
  revealAnswersAt: true,
  primarySubjectId: true,
  createdAt: true,
  updatedAt: true,
  createdBy: { select: { id: true, fullName: true, email: true } },
  examCourses: {
    select: { course: { select: { id: true, name: true } } },
  },
  _count: { select: { attempts: true } },
  // Phase E — top topic theo share%, dùng để hiển thị chip phân bổ
  // ("Tiếng Anh 60% · CNTT 30% · BH 10%") trên ExamCard cho đề tổng hợp.
  // Bỏ dust topics qua DUST_TOPIC_THRESHOLD_PCT.
  subjectStats: {
    where: { sharePct: { gte: DUST_TOPIC_THRESHOLD_PCT } },
    orderBy: { sharePct: 'desc' as const },
    take: TOP_TOPIC_CHIPS,
    select: {
      sharePct: true,
      questionCount: true,
      subject: { select: { id: true, name: true, slug: true } },
    },
  },
} as const satisfies Prisma.ExamSelect;

/** Item trong /listForTopic — base shape + optional topicShare cho "as=related". */
type EnrichedExam = Prisma.ExamGetPayload<{ select: typeof EXAM_CARD_SELECT }> & {
  topicShare?: { questionCount: number; sharePct: number } | null;
};

@Injectable()
export class ExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    /**
     * Phase A — Đề thi ↔ Chủ đề. Mỗi mutation thay đổi cấu trúc câu hỏi
     * của một đề (add/remove slot, đổi pool member, đổi pickCount, publish)
     * sẽ trigger `recomputeSafely(examId)` để cache `exam_topic_stats`
     * và auto-pick `primary_topic_id` luôn đồng bộ với thực tế.
     */
    private readonly examSubjectStats: ExamSubjectStatsService,
    /**
     * Exam Composition Redesign — validate section config + sample logic.
     * Inject để addSection/updateSection check mode + per-mode config,
     * và để publish validate toàn bộ section (đủ pool, đủ mix).
     */
    private readonly examComposition: ExamCompositionService,
    /** Phase 2 (Level axis) — resolve Level hiện tại của user + validate levelIds khi gán scope. */
    private readonly levels: LevelsService,
  ) {}

  private async assertCourseIdsExist(ids: string[]) {
    if (!ids.length) return;
    const uniq = [...new Set(ids)];
    const n = await this.prisma.course.count({ where: { id: { in: uniq } } });
    if (n !== uniq.length) throw new BadRequestException('Một hoặc nhiều khoá học không tồn tại');
  }

  private async assertLevelIdsExist(ids: string[]) {
    if (!ids.length) return;
    const uniq = [...new Set(ids)];
    const n = await this.prisma.level.count({ where: { id: { in: uniq } } });
    if (n !== uniq.length) throw new BadRequestException('Một hoặc nhiều Level không tồn tại');
  }

  async findAllForUser(
    user: AuthUser,
    status?: ExamStatus,
    type?: ExamType,
    opts?: {
      followedOnly?: boolean;
      mixedOnly?: boolean;
      /**
       * PC-2 — lọc theo subject của đề (Exam.primarySubjectId). Dùng khi
       * học viên duyệt đề trong /learn/practice/s/[slug]. Null subjectId hoặc
       * subjectId không hợp lệ đã được normalize ở controller layer.
       */
      subjectId?: string;
      /**
       * PC-2 — lọc theo category. Trace qua primarySubject.categoryId. Đề
       * tổng hợp (primarySubjectId NULL) sẽ KHÔNG xuất hiện trong category page
       * — đó là chủ đích vì tổng hợp không thuộc category đơn lẻ nào.
       */
      categoryId?: string;
    },
  ) {
    const where: Prisma.ExamWhereInput = {};
    // Exam nào sở hữu bởi Contest là *internal exam* — chỉ truy cập qua
    // module Cuộc thi, KHÔNG bao giờ xuất hiện ở danh sách "Đề thi".
    where.contestId = null;
    if (user.role === 'STUDENT') {
      where.status = ExamStatus.PUBLISHED;
      if (user.courseId) {
        where.OR = [
          { examCourses: { none: {} } },
          { examCourses: { some: { courseId: user.courseId } } },
        ];
      } else {
        where.examCourses = { none: {} };
      }
      // Phase 2 (Level axis) — thu hẹp thêm theo Level trong khoá. Đề không
      // gắn Level nào vẫn thấy được (giữ hành vi cũ làm mặc định).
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
      // Học viên chỉ xem được PRACTICE + MOCK. CONTEST-type exams giờ là
      // internal (đã bị filter ở contestId=null phía trên), nên nhánh này
      // chỉ còn là lớp bảo vệ thừa.
      // USER_CUSTOM (Phase 3): chỉ thấy ở `/learn/my-exams` qua endpoint riêng,
      // không xuất hiện ở danh sách public.
      if (!type) {
        where.type = { in: [ExamType.PRACTICE, ExamType.MOCK] };
      }
      // Phase 3 — visibility filter:
      //   PUBLIC: ai cũng thấy (default cho đề legacy)
      //   COURSE: chỉ user cùng khoá học
      //   PRIVATE: chỉ creator (nhưng học viên đã bị giới hạn ở danh sách này)
      where.visibility = { in: ['PUBLIC', 'COURSE'] as const };
    } else if (status) {
      where.status = status;
    }
    if (type) {
      where.type = type;
    }

    // Topic Follow personalization. When `followedOnly=true`, keep
    // only exams where AT LEAST ONE direct ExamQuestion's question subject
    // belongs to a topic the user follows. Group-question subtree skipped
    // (rare in practice; group exams typically share topic với parent
    // ExamQuestion). Falls back gracefully: if user follows 0 topics, return
    // empty rather than the full catalog — the FE toggles back to "Tất cả"
    // on its own when this returns 0 rows.
    if (opts?.followedOnly) {
      const followedTopicIds = await this.prisma.userSubjectFollow.findMany({
        where: { userId: user.id },
        select: { subjectId: true },
      });
      const ids = followedTopicIds.map((r) => r.subjectId);
      if (ids.length === 0) {
        // No follows → return empty deterministically.
        return [];
      }
      // Phase X — pool group join retired; chỉ filter qua questionId.
      // subject derive qua chapter chain
      where.examQuestions = {
        some: { question: { chapter: { subjectId: { in: ids } } } },
      };
    }

    // Phase E — "Đề tổng hợp" filter. Một đề được coi là đề tổng hợp khi:
    //   1. Có ít nhất 1 câu hỏi (loại bỏ đề rỗng — đề rỗng cũng có
    //      primarySubjectId NULL vì recompute không có gì để pick)
    //   2. primarySubjectId NULL — không topic nào đạt ngưỡng 40% HOẶC
    //      admin chủ động không set primary
    if (opts?.mixedOnly) {
      where.primarySubjectId = null;
      where.examQuestions = where.examQuestions ?? { some: {} };
    }

    // PC-2 — subject / category filter cho trang category & subject của
    // Trung tâm Ôn luyện. Hai filter NÀY chỉ ăn primary subject (Exam.primarySubjectId),
    // không xét examSubjectStats vì multi-subject coverage được expose qua endpoint
    // riêng (subject detail page Phase 2 sẽ dùng examSubjectStats để show "Đề liên quan").
    //
    // Tổ hợp: subjectId + mixedOnly hợp lệ về cú pháp nhưng luôn trả [] (vì
    // mixedOnly đặt primarySubjectId=null đã ghi đè). Không raise lỗi — để FE
    // tự bảo vệ; backend giữ behaviour deterministic.
    if (opts?.subjectId) {
      where.primarySubjectId = opts.subjectId;
    }
    if (opts?.categoryId) {
      // Trace primary subject → category. Đề có primarySubjectId NULL
      // tự loại vì NULL primary không match relation filter.
      where.primarySubject = {
        is: { categoryId: opts.categoryId },
      };
    }

    const exams = await this.prisma.exam.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      select: EXAM_CARD_SELECT,
    });

    return this.attachBookmarks(user.id, exams);
  }

  /**
   * Phase C — Trả danh sách đề cho trang topic detail. Logic cốt lõi:
   *   - `as=primary`  → đề có primarySubjectId = topic này (canonical home).
   *   - `as=related`  → đề CHƯA chọn topic này làm primary nhưng vẫn có
   *                     ≥ `RELATED_THRESHOLD_PCT`% câu thuộc topic này
   *                     (nguồn từ exam_topic_stats cache).
   *   - `as=all`      → primary trước, related sau, sort trong từng nhóm
   *                     theo updatedAt desc.
   *
   * Visibility: dùng cùng quy tắc với findAllForUser (dept scope, PUBLISHED-only
   * cho STUDENT, loại trừ contestId, v.v.) để topic page và Thi thử page nhất quán.
   *
   * Có pagination — topic phổ biến có thể có 50+ đề liên quan.
   */
  async listForTopic(args: {
    user: AuthUser;
    topicId: string;
    as: 'primary' | 'related' | 'all';
    page?: number;
    pageSize?: number;
  }) {
    const { user, topicId, as } = args;
    const page = Math.max(1, args.page ?? 1);
    const pageSize = Math.min(
      MAX_PAGE_SIZE,
      Math.max(1, args.pageSize ?? DEFAULT_PAGE_SIZE),
    );
    const skip = (page - 1) * pageSize;

    const baseWhere = await this.buildVisibilityWhere(user);

    if (as === 'primary') {
      const where: Prisma.ExamWhereInput = {
        ...baseWhere,
        primarySubjectId: topicId,
      };
      const [items, total] = await Promise.all([
        this.prisma.exam.findMany({
          where,
          orderBy: { updatedAt: 'desc' },
          skip,
          take: pageSize,
          select: EXAM_CARD_SELECT,
        }),
        this.prisma.exam.count({ where }),
      ]);
      const enriched = await this.attachBookmarks(user.id, items);
      return this.paginate(enriched, page, pageSize, total);
    }

    if (as === 'related') {
      // 1. Lấy ID đề "liên quan" qua bảng cache.
      // 2. Lọc lại theo visibility + loại bỏ đề đã primary của topic này.
      // 3. Trả thêm `topicShare` để FE hiển thị chip phân bổ.
      const stats = await this.prisma.examSubjectStat.findMany({
        where: {
          subjectId: topicId,
          sharePct: { gte: RELATED_THRESHOLD_PCT },
          exam: {
            ...baseWhere,
            primarySubjectId: { not: topicId },
          },
        },
        orderBy: { sharePct: 'desc' },
        select: {
          examId: true,
          questionCount: true,
          sharePct: true,
        },
      });

      const orderedIds = stats.map((s) => s.examId);
      const total = orderedIds.length;
      const pageIds = orderedIds.slice(skip, skip + pageSize);

      if (pageIds.length === 0) {
        return this.paginate<EnrichedExam>([], page, pageSize, total);
      }

      const exams = await this.prisma.exam.findMany({
        where: { id: { in: pageIds } },
        select: EXAM_CARD_SELECT,
      });

      // Sort theo thứ tự stats (sharePct desc) thay vì updatedAt
      const examById = new Map(exams.map((e) => [e.id, e]));
      const ordered = pageIds
        .map((id) => examById.get(id))
        .filter((e): e is NonNullable<typeof e> => Boolean(e));

      const withBookmarks = await this.attachBookmarks(user.id, ordered);
      const shareById = new Map(
        stats.map((s) => [
          s.examId,
          { questionCount: s.questionCount, sharePct: Number(s.sharePct) },
        ]),
      );
      const enriched = withBookmarks.map((e) => ({
        ...e,
        topicShare: shareById.get(e.id) ?? null,
      }));

      return this.paginate(enriched, page, pageSize, total);
    }

    // as === 'all': union, primary trước. Vì 2 set không bao giờ overlap
    // (primarySubjectId != topicId trong related set), nên không cần dedupe.
    // Đơn giản: gọi 2 lần và ghép, áp pagination tổng.
    const primaryWhere: Prisma.ExamWhereInput = {
      ...baseWhere,
      primarySubjectId: topicId,
    };
    const primaryTotal = await this.prisma.exam.count({ where: primaryWhere });
    const relatedStats = await this.prisma.examSubjectStat.findMany({
      where: {
        subjectId: topicId,
        sharePct: { gte: RELATED_THRESHOLD_PCT },
        exam: { ...baseWhere, primarySubjectId: { not: topicId } },
      },
      orderBy: { sharePct: 'desc' },
      select: {
        examId: true,
        questionCount: true,
        sharePct: true,
      },
    });
    const relatedTotal = relatedStats.length;
    const total = primaryTotal + relatedTotal;

    // Lấy slice tương ứng từng nhóm dựa vào skip/pageSize.
    const items: EnrichedExam[] = [];
    let needed = pageSize;
    let consumed = skip;

    if (consumed < primaryTotal && needed > 0) {
      const take = Math.min(needed, primaryTotal - consumed);
      const primaryItems = await this.prisma.exam.findMany({
        where: primaryWhere,
        orderBy: { updatedAt: 'desc' },
        skip: consumed,
        take,
        select: EXAM_CARD_SELECT,
      });
      items.push(...primaryItems);
      needed -= primaryItems.length;
      consumed = 0;
    } else {
      consumed -= primaryTotal;
    }

    if (needed > 0 && consumed < relatedTotal) {
      const relatedSlice = relatedStats.slice(consumed, consumed + needed);
      if (relatedSlice.length > 0) {
        const ids = relatedSlice.map((s) => s.examId);
        const exams = await this.prisma.exam.findMany({
          where: { id: { in: ids } },
          select: EXAM_CARD_SELECT,
        });
        const byId = new Map(exams.map((e) => [e.id, e]));
        const shareById = new Map(
          relatedStats.map((s) => [
            s.examId,
            { questionCount: s.questionCount, sharePct: Number(s.sharePct) },
          ]),
        );
        for (const s of relatedSlice) {
          const e = byId.get(s.examId);
          if (!e) continue;
          items.push({ ...e, topicShare: shareById.get(s.examId) ?? null });
        }
      }
    }

    const enriched = await this.attachBookmarks(user.id, items);
    return this.paginate(enriched, page, pageSize, total);
  }

  /**
   * Phase C — Thống kê nhanh cho header trang topic detail:
   * "X đề chính · Y đề liên quan · Z câu hỏi (cộng dồn)".
   * Áp dụng cùng visibility filter để counter khớp với danh sách hiển thị.
   */
  async statsForTopic(args: { user: AuthUser; topicId: string }) {
    const { user, topicId } = args;
    const baseWhere = await this.buildVisibilityWhere(user);

    const [primaryCount, relatedCount, questionAgg, bankCount] = await Promise.all([
      this.prisma.exam.count({
        where: { ...baseWhere, primarySubjectId: topicId },
      }),
      this.prisma.examSubjectStat.count({
        where: {
          subjectId: topicId,
          sharePct: { gte: RELATED_THRESHOLD_PCT },
          exam: { ...baseWhere, primarySubjectId: { not: topicId } },
        },
      }),
      this.prisma.examSubjectStat.aggregate({
        where: { subjectId: topicId, exam: baseWhere },
        _sum: { questionCount: true },
      }),
      // Đếm trực tiếp từ ngân hàng câu hỏi — bao gồm câu hỏi chưa gắn đề.
      // pickQuestions() cũng dùng trực tiếp bảng Question nên con số này
      // phản ánh đúng số câu thực tế có thể luyện tập.
      this.prisma.question.count({
        where: {
          chapter: { subjectId: topicId },
          lifecycleState: { in: ['APPROVED', 'IN_REVIEW'] },
        },
      }),
    ]);

    // Ưu tiên con số lớn hơn: exam-derived (cho biết coverage trong đề)
    // vs bank-direct (cho biết câu nào thực sự có thể luyện).
    const examDerivedCount = questionAgg._sum.questionCount ?? 0;
    const totalQuestions = Math.max(examDerivedCount, bankCount);

    return {
      primaryCount,
      relatedCount,
      totalQuestions,
    };
  }

  /**
   * Helper dùng chung: where clause cho visibility (department scope, PUBLISHED-
   * only cho STUDENT, loại đề internal contest, USER_CUSTOM private, v.v.).
   * KHÔNG áp dụng `followedOnly` ở đây — caller tự xử lý nếu cần.
   */
  private async buildVisibilityWhere(user: AuthUser): Promise<Prisma.ExamWhereInput> {
    const where: Prisma.ExamWhereInput = { contestId: null };
    if (user.role === 'STUDENT') {
      where.status = ExamStatus.PUBLISHED;
      if (user.courseId) {
        where.OR = [
          { examCourses: { none: {} } },
          { examCourses: { some: { courseId: user.courseId } } },
        ];
      } else {
        where.examCourses = { none: {} };
      }
      // Phase 2 (Level axis) — cùng logic thu hẹp theo Level như findAllForUser.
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
      where.type = { in: [ExamType.PRACTICE, ExamType.MOCK] };
      where.visibility = { in: ['PUBLIC', 'COURSE'] as const };
    }
    return where;
  }

  /** Helper: gắn cờ `isBookmarked` cho danh sách đề. */
  /**
   * Phase X — Bulk-attach `isBookmarked` + `questionCount` cho list exams.
   * `questionCount` là expected count theo mode mỗi section (xem
   * ExamCompositionService.expectedQuestionCountBulk). Tránh N+1.
   */
  private async attachBookmarks<T extends { id: string }>(
    userId: string,
    exams: T[],
  ): Promise<(T & { isBookmarked: boolean; questionCount: number })[]> {
    if (!exams.length) {
      return exams.map((e) => ({ ...e, isBookmarked: false, questionCount: 0 }));
    }
    const ids = exams.map((e) => e.id);
    const [bookmarks, counts] = await Promise.all([
      this.prisma.examBookmark.findMany({
        where: { userId, examId: { in: ids } },
        select: { examId: true },
      }),
      this.examComposition.expectedQuestionCountBulk(ids),
    ]);
    const bookmarkSet = new Set(bookmarks.map((b) => b.examId));
    return exams.map((e) => ({
      ...e,
      isBookmarked: bookmarkSet.has(e.id),
      questionCount: counts.get(e.id) ?? 0,
    }));
  }

  /** Wrap thành response paginated chuẩn. */
  private paginate<T>(items: T[], page: number, pageSize: number, total: number) {
    return {
      items,
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  /**
   * Lưu/ghim đề cho học viên — idempotent.
   * Trả về record bookmark (hoặc existing nếu đã lưu trước đó).
   */
  async bookmarkExam(userId: string, examId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, status: true, contestId: true },
    });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    // Không cho ghim đề internal của Contest (chỉ truy cập qua module Cuộc thi).
    if (exam.contestId) throw new BadRequestException('Không thể ghim đề nội bộ của cuộc thi');

    return this.prisma.examBookmark.upsert({
      where: { userId_examId: { userId, examId } },
      update: {},
      create: { userId, examId },
      select: { id: true, examId: true, createdAt: true },
    });
  }

  /** Bỏ ghim đề — idempotent (không lỗi nếu chưa ghim). */
  async unbookmarkExam(userId: string, examId: string) {
    await this.prisma.examBookmark
      .delete({ where: { userId_examId: { userId, examId } } })
      .catch(() => null);
    return { ok: true };
  }

  /**
   * Danh sách đề đã lưu của user — chỉ trả đề PUBLISHED & trong department scope
   * (tương tự findAllForUser). Đề đã ARCHIVED/DRAFT hay ngoài department sẽ ẩn.
   */
  async listBookmarks(user: AuthUser) {
    const courseFilter: Prisma.ExamWhereInput =
      user.role === 'STUDENT'
        ? user.courseId
          ? {
              OR: [
                { examCourses: { none: {} } },
                { examCourses: { some: { courseId: user.courseId } } },
              ],
            }
          : { examCourses: { none: {} } }
        : {};

    // Phase 2 (Level axis) — cùng logic thu hẹp theo Level. Key khác với
    // `courseFilter` (AND/examLevels vs OR/examCourses) nên spread chung
    // vào 1 where object không đụng nhau.
    const userLevelId =
      user.role === 'STUDENT' && user.courseId
        ? await this.levels.getUserCourseLevel(user.id, user.courseId)
        : null;
    const levelFilter: Prisma.ExamWhereInput =
      user.role === 'STUDENT'
        ? userLevelId
          ? {
              AND: [
                {
                  OR: [
                    { examLevels: { none: {} } },
                    { examLevels: { some: { levelId: userLevelId } } },
                  ],
                },
              ],
            }
          : { examLevels: { none: {} } }
        : {};

    const rows = await this.prisma.examBookmark.findMany({
      where: {
        userId: user.id,
        exam: {
          contestId: null,
          ...(user.role === 'STUDENT' ? { status: ExamStatus.PUBLISHED } : {}),
          ...courseFilter,
          ...levelFilter,
        },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        createdAt: true,
        exam: {
          select: {
            id: true,
            title: true,
            type: true,
            status: true,
            timeLimitMins: true,
            maxAttemptsPerUser: true,
            availableFrom: true,
            availableUntil: true,
            displayMode: true,
            updatedAt: true,
            createdBy: { select: { id: true, fullName: true, email: true } },
            examCourses: {
              select: { course: { select: { id: true, name: true } } },
            },
            _count: { select: { attempts: true } },
          },
        },
      },
    });

    // Flatten: trả về array đề với cờ isBookmarked + bookmarkedAt
    return rows.map((r) => ({
      ...r.exam,
      isBookmarked: true,
      bookmarkedAt: r.createdAt,
    }));
  }

  async findOne(id: string, user: AuthUser) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      include: {
        examCourses: { include: { course: { select: { id: true, name: true } } } },
        examLevels: { include: { level: { select: { id: true, code: true, name: true, orderIndex: true } } } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            // Phase 3 — eager load random refs để FE hiển thị name (không chỉ id).
            randomSubject: { select: { id: true, name: true } },
            randomChapter: { select: { id: true, name: true, code: true, subjectId: true } },
            // Phase 1 (Level axis) — eager load để FE hiển thị tên Level (không chỉ id).
            randomLevel: { select: { id: true, code: true, name: true, orderIndex: true } },
          },
        },
        examQuestions: {
          orderBy: [{ section: { orderIndex: 'asc' } }, { orderIndex: 'asc' }],
          include: {
            question: { select: { id: true, type: true, content: true, difficulty: true } },
            section: { select: { id: true, code: true, title: true, orderIndex: true } },
          },
        },
      },
    });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    if (user.role === 'STUDENT') {
      if (exam.status !== ExamStatus.PUBLISHED) {
        throw new ForbiddenException('Đề chưa được xuất bản');
      }
      if (!userCanAccessExamByCourses(user.courseId, exam.examCourses)) {
        throw new ForbiddenException('Bạn không thuộc khoá học được phép thi đề này');
      }
      const userLevelId = user.courseId
        ? await this.levels.getUserCourseLevel(user.id, user.courseId)
        : null;
      if (!userCanAccessExamByLevels(userLevelId, exam.examLevels)) {
        throw new ForbiddenException('Bạn không ở đúng Level được phép thi đề này');
      }
    }
    // Phase X — questionCount là expected count theo mode (single source of
    // truth cho UI). examQuestions.length sai cho RANDOM_SUBJECT sections.
    const questionCount = await this.examComposition.expectedQuestionCount(id);
    return { ...exam, questionCount };
  }

  async create(dto: CreateExamDto, createdById: string) {
    const courseIds = [...new Set(dto.courseIds ?? [])];
    const levelIds = [...new Set(dto.levelIds ?? [])];
    await this.assertCourseIdsExist(courseIds);
    await this.assertLevelIdsExist(levelIds);
    return this.prisma.exam.create({
      data: {
        title: dto.title,
        type: dto.type ?? ExamType.PRACTICE,
        instruction: dto.instruction,
        timeLimitMins: dto.timeLimitMins ?? null,
        maxAttemptsPerUser: dto.maxAttemptsPerUser ?? null,
        availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : null,
        availableUntil: dto.availableUntil ? new Date(dto.availableUntil) : null,
        // Phase X cleanup — Section + Mode replaces isDynamic/matrixConfig.
        // Default false/null; schema giữ field cho legacy data đến khi drop.
        displayMode: dto.displayMode ?? 'ONE_BY_ONE',
        revealAnswersAfterSubmit: dto.revealAnswersAfterSubmit ?? true,
        revealAnswersAt: dto.revealAnswersAt ? new Date(dto.revealAnswersAt) : null,
        aiAutoGradeEssay: dto.aiAutoGradeEssay ?? false,
        themePreset: dto.themePreset ?? null,
        createdById,
        examCourses: courseIds.length
          ? { create: courseIds.map((courseId) => ({ courseId })) }
          : undefined,
        examLevels: levelIds.length
          ? { create: levelIds.map((levelId) => ({ levelId })) }
          : undefined,
      },
      include: {
        examCourses: { include: { course: { select: { id: true, name: true } } } },
        examLevels: { include: { level: { select: { id: true, code: true, name: true, orderIndex: true } } } },
      },
    });
  }

  // ── Phase 3: User-created exams ───────────────────────────────────────────

  /**
   * Tạo đề thi tự custom cho học viên.
   * - type = USER_CUSTOM, status = PUBLISHED (auto), visibility = PRIVATE
   * - Không cần workflow publish
   * - Không lên BXH chính (filter trong leaderboards service đã bỏ USER_CUSTOM)
   * - Lưu vĩnh viễn — user có thể làm đi làm lại
   *
   * Tự build sections + examQuestions từ danh sách questionIds user pick.
   */
  async createUserCustomExam(args: {
    userId: string;
    title: string;
    description?: string;
    questionIds: string[];
    timeLimitMins?: number | null;
    revealAnswersAfterSubmit?: boolean;
    visibility?: 'PRIVATE' | 'COURSE' | 'PUBLIC';
  }) {
    if (args.questionIds.length < 1) {
      throw new BadRequestException('Đề phải có ít nhất 1 câu.');
    }
    if (args.questionIds.length > 200) {
      throw new BadRequestException('Đề tối đa 200 câu.');
    }

    // Verify all questions exist VÀ đã APPROVED (vbsec L5) — chặn học viên
    // nhúng UUID câu DRAFT/IN_REVIEW/RETIRED để đọc nội dung chưa công bố.
    const questions = await this.prisma.question.findMany({
      where: {
        id: { in: args.questionIds },
        lifecycleState: QuestionLifecycleState.APPROVED,
      },
      select: { id: true },
    });
    if (questions.length !== args.questionIds.length) {
      throw new BadRequestException(
        'Một hoặc nhiều câu hỏi không tồn tại hoặc chưa được duyệt.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      // Tạo đề
      const exam = await tx.exam.create({
        data: {
          title: args.title.trim(),
          instruction: args.description?.trim() ?? null,
          type: ExamType.USER_CUSTOM,
          status: ExamStatus.PUBLISHED,  // auto-publish — user dùng ngay
          displayMode: 'ONE_BY_ONE',
          timeLimitMins: args.timeLimitMins ?? null,
          maxAttemptsPerUser: null,  // không giới hạn lượt cho đề tự tạo
          revealAnswersAfterSubmit: args.revealAnswersAfterSubmit ?? true,
          visibility: args.visibility ?? 'PRIVATE',
          createdById: args.userId,
        },
      });

      // Tạo 1 section default
      const section = await tx.examSection.create({
        data: {
          examId: exam.id,
          orderIndex: 0,
          code: 'P1',
          title: 'Phần 1',
        },
      });

      // Tạo examQuestions theo thứ tự user gửi
      await tx.examQuestion.createMany({
        data: args.questionIds.map((questionId, idx) => ({
          examId: exam.id,
          sectionId: section.id,
          questionId,
          orderIndex: idx,
          points: new Prisma.Decimal(1),
        })),
      });

      return exam;
    });
  }

  /**
   * Liệt kê đề user đã tự tạo (USER_CUSTOM + creator = userId).
   * Phase X — `questionCount` là expected count theo mode (STATIC slots +
   * RANDOM_SUBJECT randomCount + RANDOM_CURATED pickCount), không phải
   * `_count.examQuestions` trần (sai cho RANDOM_SUBJECT).
   */
  async listMyCreatedExams(userId: string) {
    const rows = await this.prisma.exam.findMany({
      where: {
        createdById: userId,
        type: ExamType.USER_CUSTOM,
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        instruction: true,
        timeLimitMins: true,
        visibility: true,
        revealAnswersAfterSubmit: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { attempts: true } },
      },
    });
    const counts = await this.examComposition.expectedQuestionCountBulk(
      rows.map((r) => r.id),
    );
    return rows.map((r) => ({
      ...r,
      questionCount: counts.get(r.id) ?? 0,
    }));
  }

  /** Xoá đề user tự tạo (chỉ creator được xoá). */
  async deleteMyCustomExam(examId: string, userId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, createdById: true, type: true },
    });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    if (exam.type !== ExamType.USER_CUSTOM) {
      throw new ForbiddenException('Chỉ được xoá đề tự tạo (USER_CUSTOM).');
    }
    if (exam.createdById !== userId) {
      throw new ForbiddenException('Bạn không phải người tạo đề này.');
    }
    return this.prisma.exam.delete({ where: { id: examId } });
  }

  async update(id: string, dto: UpdateExamDto) {
    const before = await this.prisma.exam.findUnique({
      where: { id },
      include: {
        _count: { select: { sections: true, examQuestions: true } },
      },
    });
    if (!before) throw new NotFoundException('Không tìm thấy đề');

    // Phase X cleanup — isDynamic/matrixConfig toggle gone (DTO no longer
    // accepts those fields). Section + Mode is the sole composition system.

    if (dto.courseIds !== undefined) {
      const courseIds = [...new Set(dto.courseIds)];
      await this.assertCourseIdsExist(courseIds);
    }
    if (dto.levelIds !== undefined) {
      const levelIds = [...new Set(dto.levelIds)];
      await this.assertLevelIdsExist(levelIds);
    }

    // Phase B — primarySubjectId:
    //   - null  → admin chọn "Hệ thống tự chọn"; recompute sẽ auto-pick.
    //   - UUID  → admin override; phải là topic tồn tại + ACTIVE.
    //
    // Không yêu cầu topic phải XUẤT HIỆN trong đề — admin có thể set primary
    // sang một topic chưa có câu nào (UI cảnh báo nhưng không block) để
    // chuẩn bị trước khi thêm câu hỏi.
    if (dto.primarySubjectId !== undefined && dto.primarySubjectId !== null) {
      const topic = await this.prisma.subject.findUnique({
        where: { id: dto.primarySubjectId },
        select: { id: true, status: true },
      });
      if (!topic) {
        throw new BadRequestException('primarySubjectId không tồn tại');
      }
      if (topic.status !== 'ACTIVE') {
        throw new BadRequestException(
          'Không thể chọn topic đã ẩn hoặc đã lưu trữ làm primary',
        );
      }
    }

    const data: Prisma.ExamUpdateInput = {
      title: dto.title,
      type: dto.type,
      instruction: dto.instruction,
      timeLimitMins: dto.timeLimitMins,
      // Phase X — isDynamic/matrixConfig không còn updatable qua API.
      displayMode: dto.displayMode,
      status: dto.status,
    };
    if (dto.maxAttemptsPerUser !== undefined) {
      data.maxAttemptsPerUser = dto.maxAttemptsPerUser;
    }
    if (dto.primarySubjectId !== undefined) {
      // Khác undefined → admin chủ động set/clear; truyền xuống Prisma rõ ràng.
      data.primarySubject = dto.primarySubjectId
        ? { connect: { id: dto.primarySubjectId } }
        : { disconnect: true };
    }
    if (dto.availableFrom !== undefined) {
      data.availableFrom = dto.availableFrom ? new Date(dto.availableFrom) : null;
    }
    if (dto.availableUntil !== undefined) {
      data.availableUntil = dto.availableUntil ? new Date(dto.availableUntil) : null;
    }
    if (dto.revealAnswersAfterSubmit !== undefined) {
      data.revealAnswersAfterSubmit = dto.revealAnswersAfterSubmit;
    }
    if (dto.revealAnswersAt !== undefined) {
      data.revealAnswersAt = dto.revealAnswersAt ? new Date(dto.revealAnswersAt) : null;
    }
    if (dto.aiAutoGradeEssay !== undefined) {
      data.aiAutoGradeEssay = dto.aiAutoGradeEssay;
    }
    if (dto.themePreset !== undefined) {
      data.themePreset = dto.themePreset || null;
    }

    // Run exam update and course replacement atomically so a partial
    // failure (e.g. an invalid courseId) never leaves the exam in an
    // inconsistent state.
    await this.prisma.$transaction(async (tx) => {
      await tx.exam.update({ where: { id }, data });

      if (dto.courseIds !== undefined) {
        const courseIds = [...new Set(dto.courseIds)];
        await tx.examCourse.deleteMany({ where: { examId: id } });
        if (courseIds.length) {
          await tx.examCourse.createMany({
            data: courseIds.map((courseId) => ({ examId: id, courseId })),
          });
        }
      }

      if (dto.levelIds !== undefined) {
        const levelIds = [...new Set(dto.levelIds)];
        await tx.examLevelScope.deleteMany({ where: { examId: id } });
        if (levelIds.length) {
          await tx.examLevelScope.createMany({
            data: levelIds.map((levelId) => ({ examId: id, levelId })),
          });
        }
      }
    });
    // Phase X — turningOffDynamic / ensureDefaultDynamicSection paths đã xoá.
    // Section + Mode là composition system duy nhất; không có "AUTO section".

    // Phase B — khi admin đổi `primarySubjectId` (đặc biệt set về null = "auto"),
    // chạy recompute để hệ thống tự pick topic mới ngay, thay vì chờ tới
    // mutation tiếp theo. Recompute respect primary admin đã set không null.
    if (dto.primarySubjectId !== undefined) {
      this.examSubjectStats.recomputeSafely(id);
    }

    return this.prisma.exam.findUniqueOrThrow({
      where: { id },
      include: {
        examCourses: { include: { course: { select: { id: true, name: true } } } },
        examLevels: { include: { level: { select: { id: true, code: true, name: true, orderIndex: true } } } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            // Phase 3 — eager load random refs để FE hiển thị name (không chỉ id).
            randomSubject: { select: { id: true, name: true } },
            randomChapter: { select: { id: true, name: true, code: true, subjectId: true } },
            // Phase 1 (Level axis) — eager load để FE hiển thị tên Level (không chỉ id).
            randomLevel: { select: { id: true, code: true, name: true, orderIndex: true } },
          },
        },
        examQuestions: {
          orderBy: [{ section: { orderIndex: 'asc' } }, { orderIndex: 'asc' }],
          include: {
            question: { select: { id: true, type: true, content: true, difficulty: true } },
            section: { select: { id: true, code: true, title: true, orderIndex: true } },
          },
        },
      },
    });
  }

  async remove(id: string) {
    await this.ensureExam(id);
    await this.prisma.exam.delete({ where: { id } });
    return { ok: true };
  }

  /**
   * Phase 6 — Kiểm tra đề có publish được không + warnings.
   * Endpoint /exams/:id/validate-publish gọi method này trước khi gọi publish
   * → admin xem được pool depth warnings + lỗi cần fix.
   */
  async validateForPublish(id: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      select: { id: true, status: true, reviewState: true },
    });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');

    const errors: string[] = [];
    const warnings: string[] = [];

    if (exam.status === 'PUBLISHED') {
      errors.push('Đề đã PUBLISHED — không cần kiểm tra lại.');
    }
    if (exam.reviewState !== 'APPROVED') {
      errors.push(
        `Đề chưa được duyệt (reviewState = ${exam.reviewState}). Hãy submit + duyệt trước.`,
      );
    }
    const result = await this.examComposition.validateExamForPublish(id);
    if (!result.ok) errors.push(...result.errors);
    if (result.warnings) warnings.push(...result.warnings);

    return {
      ok: errors.length === 0,
      errors,
      warnings,
    };
  }

  async publish(id: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    // Phase X — Single composition validator. Mỗi section phải hợp lệ theo
    // mode (STATIC ≥1 câu / RANDOM_SUBJECT có topic+count+pool / RANDOM_CURATED
    // có pickCount+pool). Errors block; warnings (pool depth) là soft signal.
    const result = await this.examComposition.validateExamForPublish(exam.id);
    if (!result.ok) {
      throw new BadRequestException(
        `Không thể xuất bản đề:\n  • ${result.errors.join('\n  • ')}`,
      );
    }

    // Phase 5 — governance gate: đề chỉ publish được sau khi qua review.
    // Lấy lại exam (đã có đủ field reviewState) — `exam` lúc trên chỉ select
    // sections; cần read full để check reviewState.
    const reviewCheck = await this.prisma.exam.findUnique({
      where: { id },
      select: { reviewState: true },
    });
    if (reviewCheck?.reviewState !== 'APPROVED') {
      throw new BadRequestException(
        `Đề chưa được duyệt (reviewState = ${reviewCheck?.reviewState}). ` +
          `Hãy submit đề để duyệt trước khi xuất bản.`,
      );
    }

    const published = await this.prisma.exam.update({
      where: { id: exam.id },
      data: { status: ExamStatus.PUBLISHED },
      include: {
        examCourses: { select: { courseId: true } },
      },
    });

    // Fan-out thông báo tới học viên được quyền thấy đề này.
    // Nếu không gán khoá học nào → mọi học viên; có gán → chỉ các khoá đó.
    const courseIds = published.examCourses.map((x) => x.courseId);
    const recipients = await this.prisma.user.findMany({
      where: {
        role: 'STUDENT',
        status: 'ACTIVE',
        ...(courseIds.length > 0 ? { courseId: { in: courseIds } } : {}),
      },
      select: { id: true },
    });
    const link = published.type === 'MOCK' ? '/learn/exams' : '/learn/practice';
    const typeLabel = published.type === 'MOCK' ? 'Thi thử' : 'Đề luyện tập';
    await this.notifications.tryCreateMany(
      recipients.map((r) => r.id),
      {
        type: 'EXAM_PUBLISHED',
        title: `${typeLabel} mới: ${published.title}`,
        body: 'Đề vừa được xuất bản. Nhấn để bắt đầu làm bài.',
        link,
        data: { examId: published.id, examType: published.type },
      },
    );

    // Phase A — recompute topic distribution & auto-pick primary topic.
    // Fire-and-forget: lỗi recompute không được phép rollback publish.
    this.examSubjectStats.recomputeSafely(published.id);

    return published;
  }

  async addSection(examId: string, dto: CreateExamSectionDto) {
    const ex = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true },
    });
    if (!ex) throw new NotFoundException('Không tìm thấy đề');
    // Phase X — `isDynamic` deprecated. addSection works for all exams.

    // Mode mặc định STATIC. Nếu admin gửi mode, validate config khớp.
    const mode = dto.mode ?? 'STATIC';
    if (dto.mode) {
      this.examComposition.validateSectionConfig({
        mode,
        shuffleOrder: dto.shuffleOrder,
        pickCount: dto.pickCount,
        randomSubjectId: dto.randomSubjectId,
        randomChapterId: dto.randomChapterId,
        randomType: dto.randomType,
        randomCount: dto.randomCount,
        randomLevelId: dto.randomLevelId,
        difficultyMix: dto.difficultyMix,
      });
    }

    // Phase X — Auto-gen `code` nếu admin không nhập. Quy tắc: 2 chữ cái đầu
    // ASCII (uppercase) của title; nếu trùng thì append 00..99. Tách thành
    // helper để dùng được ở update sau này nếu cần.
    const code = (dto.code ?? '').trim() || (await this.generateSectionCode(examId, dto.title));

    // Phase X — Inline question picker: validate trước khi mở transaction.
    // RANDOM_SUBJECT sample tại runtime → không nhận questionIds.
    const wantsQuestions = (dto.questionIds?.length ?? 0) > 0;
    if (wantsQuestions && mode === 'RANDOM_SUBJECT') {
      throw new BadRequestException(
        'Mode RANDOM_SUBJECT không nhận questionIds — câu được random tại runtime.',
      );
    }
    if (wantsQuestions) {
      await this.assertQuestionsApproved(dto.questionIds!);
    }
    const points = new Prisma.Decimal(dto.pointsPerQuestion ?? 1);

    const section = await this.prisma.$transaction(async (tx) => {
      const created = await tx.examSection.create({
        data: {
          examId,
          orderIndex: dto.orderIndex,
          code,
          title: dto.title,
          instruction: dto.instruction,
          timeLimitMins: dto.timeLimitMins ?? null,
          maxScore: dto.maxScore != null ? new Prisma.Decimal(dto.maxScore) : null,
          mode,
          shuffleOrder: dto.shuffleOrder ?? false,
          pickCount: mode === 'RANDOM_CURATED' ? dto.pickCount ?? null : null,
          randomSubjectId: mode === 'RANDOM_SUBJECT' ? dto.randomSubjectId ?? null : null,
          randomChapterId: mode === 'RANDOM_CHAPTER' ? dto.randomChapterId ?? null : null,
          randomType:
            mode === 'RANDOM_SUBJECT' || mode === 'RANDOM_CHAPTER' ? dto.randomType ?? null : null,
          randomCount:
            mode === 'RANDOM_SUBJECT' || mode === 'RANDOM_CHAPTER' ? dto.randomCount ?? null : null,
          randomLevelId:
            mode === 'RANDOM_SUBJECT' || mode === 'RANDOM_CHAPTER' ? dto.randomLevelId ?? null : null,
          difficultyMix:
            (mode === 'RANDOM_SUBJECT' || mode === 'RANDOM_CHAPTER' || mode === 'RANDOM_CURATED') &&
            dto.difficultyMix
              ? (dto.difficultyMix as Prisma.InputJsonValue)
              : Prisma.JsonNull,
        },
      });

      if (wantsQuestions) {
        await tx.examQuestion.createMany({
          data: dto.questionIds!.map((qid, idx) => ({
            examId,
            sectionId: created.id,
            orderIndex: idx,
            points,
            questionId: qid,
          })),
        });
      }
      return created;
    });

    // Phase X — Mọi addSection ảnh hưởng phân bổ topic (kể cả RANDOM_SUBJECT
    // không có questionIds, nó vẫn đóng góp `randomCount` câu vào topic đó).
    this.examSubjectStats.recomputeSafely(examId);
    return section;
  }

  /**
   * Phase X — Auto-gen `code` cho section khi admin để trống.
   *
   * Quy tắc:
   *   1. Strip dấu tiếng Việt → ASCII (vd "Đọc hiểu" → "Doc hieu").
   *   2. Lấy 2 chữ cái A-Z đầu tiên (uppercase). Nếu < 2 ký tự, fallback "PN".
   *   3. Nếu prefix chưa bị dùng trong đề → trả prefix.
   *   4. Nếu trùng → thử prefix + "00".."99" cho tới khi tìm được code free.
   *   5. Nếu vẫn trùng (có 100 section trùng prefix — rất hiếm) → throw để
   *      admin tự nhập tay.
   */
  private async generateSectionCode(examId: string, title: string): Promise<string> {
    // Bước 1: Strip dấu. NFD + chặn combining marks U+0300–U+036F + đ/Đ.
    const ascii = title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D');

    // Bước 2: Lấy 2 chữ cái A-Z đầu tiên.
    const letters = (ascii.match(/[A-Za-z]/g) ?? [])
      .slice(0, 2)
      .join('')
      .toUpperCase();
    const prefix = letters.length >= 2 ? letters : 'PN'; // PN = "Phần"

    // Bước 3-4: Tìm code free trong đề.
    const existing = await this.prisma.examSection.findMany({
      where: { examId },
      select: { code: true },
    });
    const used = new Set(existing.map((s) => s.code));
    if (!used.has(prefix)) return prefix;
    for (let i = 0; i < 100; i++) {
      const candidate = `${prefix}${String(i).padStart(2, '0')}`;
      if (!used.has(candidate)) return candidate;
    }
    throw new BadRequestException(
      `Không sinh được mã phần tự động (${prefix}/${prefix}00–99 đều đã dùng). Hãy nhập "Mã phần" thủ công.`,
    );
  }

  /**
   * Phase X — Helper: chặn câu chưa APPROVED (governance gate, áp dụng mọi
   * inline picker — addSection / updateSection / addExamQuestion).
   */
  private async assertQuestionsApproved(questionIds: string[]) {
    if (!questionIds.length) return;
    const found = await this.prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: { id: true, lifecycleState: true, content: true },
    });
    if (found.length !== questionIds.length) {
      throw new BadRequestException('Có câu hỏi không tồn tại trong ngân hàng');
    }
    const notApproved = found.filter((q) => q.lifecycleState !== 'APPROVED');
    if (notApproved.length) {
      throw new BadRequestException(
        `Chỉ thêm được câu APPROVED. ${notApproved.length} câu đang ở state khác (${notApproved
          .slice(0, 3)
          .map((q) => q.lifecycleState)
          .join(', ')}${notApproved.length > 3 ? '…' : ''}).`,
      );
    }
  }

  async updateSection(sectionId: string, dto: UpdateExamSectionDto) {
    const sec = await this.prisma.examSection.findUnique({ where: { id: sectionId } });
    if (!sec) throw new NotFoundException('Không tìm thấy phần thi');

    // Composition redesign: nếu admin gửi mode khác mode hiện tại, delegate
    // sang ExamCompositionService.updateSectionMode (xử lý wipe + validate
    // trong transaction). Nếu chỉ đổi metadata (title, time...), update trực tiếp.
    const isModeChange = dto.mode != null && dto.mode !== sec.mode;
    const hasModeConfig =
      dto.shuffleOrder !== undefined ||
      dto.pickCount !== undefined ||
      dto.randomSubjectId !== undefined ||
      dto.randomChapterId !== undefined ||
      dto.randomType !== undefined ||
      dto.randomCount !== undefined ||
      dto.randomLevelId !== undefined ||
      dto.difficultyMix !== undefined;

    if (isModeChange || (dto.mode != null && hasModeConfig)) {
      // Đổi mode hoặc cập nhật mode config trên cùng mode → delegate
      await this.examComposition.updateSectionMode(sectionId, {
        mode: dto.mode ?? sec.mode,
        shuffleOrder: dto.shuffleOrder,
        pickCount: dto.pickCount,
        randomSubjectId: dto.randomSubjectId,
        randomChapterId: dto.randomChapterId,
        randomType: dto.randomType,
        randomCount: dto.randomCount,
        randomLevelId: dto.randomLevelId,
        difficultyMix: dto.difficultyMix,
      });
    }

    // Phase X — diff questionIds nếu admin gửi (inline picker).
    // Mode hiện tại sau khi update (có thể đã đổi qua updateSectionMode).
    if (dto.questionIds !== undefined) {
      const finalMode = dto.mode ?? sec.mode;
      if (finalMode === 'RANDOM_SUBJECT') {
        throw new BadRequestException(
          'Mode RANDOM_SUBJECT không nhận questionIds — câu được random tại runtime.',
        );
      }
      await this.syncSectionQuestions(sectionId, sec.examId, dto.questionIds, dto.pointsPerQuestion ?? 1);
    }

    // Update các field metadata không liên quan mode
    const updated = await this.prisma.examSection.update({
      where: { id: sectionId },
      data: {
        orderIndex: dto.orderIndex,
        code: dto.code,
        title: dto.title,
        instruction: dto.instruction,
        timeLimitMins: dto.timeLimitMins,
        maxScore: dto.maxScore != null ? new Prisma.Decimal(dto.maxScore) : undefined,
      },
    });
    // Phase X — Mode/topic/count change ảnh hưởng phân bổ topic của đề.
    // Trigger recompute (best-effort, async).
    this.examSubjectStats.recomputeSafely(sec.examId);
    return updated;
  }

  /**
   * Phase X — Diff danh sách câu của 1 section vs danh sách mới:
   *   - Câu mới (chưa có) → tạo ExamQuestion với points = pointsPerQuestion
   *   - Câu cũ không còn trong list → xoá ExamQuestion
   *   - Câu cũ vẫn còn → giữ nguyên (không reset orderIndex/points để tránh
   *     mất state nếu admin đã sắp thứ tự / chỉnh điểm riêng)
   *   - Slot legacy chỉ có groupId (pool model cũ) → wipe luôn cùng group:
   *     model pool đã được thay bằng RANDOM_CURATED mode, slot groupId-only
   *     là rác cũ, không được tính bởi pre-publish validator → gây bug
   *     "Phần X chưa có câu hỏi nào" dù section trông có data.
   * Validate questionIds đã APPROVED trước khi diff.
   */
  private async syncSectionQuestions(
    sectionId: string,
    examId: string,
    desired: string[],
    pointsPerQuestion: number,
  ) {
    // Phase X — Sau khi schema dropped groupId + ExamQuestionGroup, mọi
    // ExamQuestion đều phải có questionId. Diff trở nên đơn giản hơn:
    if (desired.length) {
      await this.assertQuestionsApproved(desired);
    }
    const existing = await this.prisma.examQuestion.findMany({
      where: { sectionId },
      select: { id: true, questionId: true },
    });
    const existingWithQ = existing.filter((e) => e.questionId);
    const existingIds = new Set(existingWithQ.map((e) => e.questionId!) as string[]);
    const desiredSet = new Set(desired);
    const toAdd = desired.filter((qid) => !existingIds.has(qid));
    const toRemoveSlots = existingWithQ.filter((e) => !desiredSet.has(e.questionId!));

    if (!toAdd.length && !toRemoveSlots.length) return;

    const points = new Prisma.Decimal(pointsPerQuestion);
    await this.prisma.$transaction(async (tx) => {
      if (toRemoveSlots.length) {
        await tx.examQuestion.deleteMany({
          where: { id: { in: toRemoveSlots.map((s) => s.id) } },
        });
      }
      if (toAdd.length) {
        // Append vào cuối — preserve order user gửi.
        const baseOrder = existingWithQ.length - toRemoveSlots.length;
        await tx.examQuestion.createMany({
          data: toAdd.map((qid, idx) => ({
            examId,
            sectionId,
            orderIndex: baseOrder + idx,
            points,
            questionId: qid,
          })),
        });
      }
    });
    this.examSubjectStats.recomputeSafely(examId);
  }

  async reorderSections(examId: string, sectionIds: string[]) {
    const sections = await this.prisma.examSection.findMany({
      where: { examId },
      select: { id: true },
    });
    if (!sections.length) throw new NotFoundException('Không tìm thấy phần thi');

    const allowed = new Set(sections.map((s) => s.id));
    for (const id of sectionIds) {
      if (!allowed.has(id)) throw new BadRequestException('Có phần thi không thuộc đề này');
    }
    // Nếu client gửi thiếu/ thừa → reject (tránh mất thứ tự).
    if (sectionIds.length !== sections.length) {
      throw new BadRequestException('Danh sách phần thi không đầy đủ');
    }

    // Tránh unique constraint (exam_id, order_index) bằng cách set tạm sang range khác rồi set lại.
    await this.prisma.$transaction(async (tx) => {
      for (let i = 0; i < sectionIds.length; i++) {
        await tx.examSection.update({ where: { id: sectionIds[i] }, data: { orderIndex: i + 1000 } });
      }
      for (let i = 0; i < sectionIds.length; i++) {
        await tx.examSection.update({ where: { id: sectionIds[i] }, data: { orderIndex: i } });
      }
    });

    return { ok: true };
  }

  async removeSection(sectionId: string) {
    const sec = await this.prisma.examSection.findUnique({
      where: { id: sectionId },
    });
    if (!sec) throw new NotFoundException('Không tìm thấy phần thi');
    // Phase X — Section editor là single source-of-truth: user không có cách
    // xoá pool/slot riêng lẻ qua UI nữa, nên removeSection phải xoá luôn data
    // bên trong. Schema đã có onDelete: Cascade cho ExamSection→ExamQuestion +
    // ExamQuestion​Group, nên prisma.delete() đủ — Postgres tự cascade. Lịch
    // sử attempt giữ nguyên (ExamAttemptQuestion.examQuestionId → SetNull).
    const examId = sec.examId;
    await this.prisma.examSection.delete({ where: { id: sectionId } });
    this.examSubjectStats.recomputeSafely(examId);
    return { ok: true };
  }

  // Phase X — Pool group CRUD (addQuestionGroup / addGroupMember /
  // removeGroupMember / removeQuestionGroup / patchQuestionGroup) đã xoá.
  // Mode RANDOM_CURATED + section editor mới thay thế: section.questionIds[]
  // là pool candidates, section.pickCount là số câu lấy mỗi lượt thi.

  /**
   * Phase X — Backward-compat endpoint: cho phép thêm 1 ExamQuestion với
   * questionId vào section (STATIC hoặc RANDOM_CURATED). UI mới không gọi
   * (section editor đã handle qua questionIds[]). Pool slot legacy (groupId)
   * không còn được nhận — DTO sẽ throw nếu gửi.
   */
  async addExamQuestion(examId: string, dto: AddExamQuestionDto) {
    const exam = await this.ensureExam(examId);
    const section = await this.prisma.examSection.findFirst({
      where: { id: dto.sectionId, examId: exam.id },
    });
    if (!section) throw new BadRequestException('section_id không thuộc đề này');
    if (!dto.questionId) {
      throw new BadRequestException('questionId là bắt buộc — pool slot legacy đã retired.');
    }
    await this.assertQuestionsApproved([dto.questionId]);

    const created = await this.prisma.examQuestion.create({
      data: {
        examId,
        sectionId: dto.sectionId,
        orderIndex: dto.orderIndex,
        points: new Prisma.Decimal(dto.points),
        questionId: dto.questionId,
      },
      include: { question: { select: { id: true, type: true, content: true } } },
    });
    this.examSubjectStats.recomputeSafely(examId);
    return created;
  }

  async updateExamQuestionSlot(slotId: string, body: { orderIndex?: number; points?: number }) {
    await this.prisma.examQuestion.findUniqueOrThrow({ where: { id: slotId } });
    // orderIndex/points không ảnh hưởng phân bổ topic → KHÔNG recompute.
    return this.prisma.examQuestion.update({
      where: { id: slotId },
      data: {
        orderIndex: body.orderIndex,
        points: body.points != null ? new Prisma.Decimal(body.points) : undefined,
      },
    });
  }

  async removeExamQuestionSlot(slotId: string) {
    // Cần examId TRƯỚC delete để recompute đúng đề bị ảnh hưởng.
    const slot = await this.prisma.examQuestion.findUnique({
      where: { id: slotId },
      select: { examId: true },
    });
    await this.prisma.examQuestion.delete({ where: { id: slotId } });
    if (slot) this.examSubjectStats.recomputeSafely(slot.examId);
    return { ok: true };
  }

  // Phase X — recomputeForGroup helper removed (no pool group CRUD anymore).

  private async ensureExam(id: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id } });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    return exam;
  }

  // Phase X — ensureDefaultDynamicSection / deleteAutoDynamicSections removed
  // (đề động + section AUTO retired). Section + Mode handles all composition.
}
