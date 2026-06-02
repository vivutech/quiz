import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  PracticeMode,
  PracticeSessionStatus,
  Question,
  QuestionDifficulty,
  QuestionType,
} from '@prisma/client';
import { DailyQuestsService } from '../daily-quests/daily-quests.service';
import { GamificationService } from '../gamification/gamification.service';
import { MasteryService } from '../mastery/mastery.service';
import { PrismaService } from '../prisma/prisma.service';
import { answerMatches, shuffle } from '../common/utils/quiz-grading.util';
import {
  CreateTopicSessionDto,
  DifficultyMixDto,
} from './dto/create-topic-session.dto';
import { SubmitAnswerDto } from './dto/submit-answer.dto';

/** XP awarded per correct answer in practice. */
const XP_PER_CORRECT = 5;
/** XP awarded for participating (any answer, even wrong). */
const XP_PER_ANSWER = 1;

const DEFAULT_DIFFICULTY_MIX: DifficultyMixDto = { EASY: 30, MEDIUM: 50, HARD: 20 };

// ── Helpers ─────────────────────────────────────────────────────────────────
// shuffle, jsonEqual, answerMatches: shared trong common/utils/quiz-grading.util.

/** Snapshot câu hỏi để lưu kèm phiên (giữ nguyên dù câu gốc bị sửa sau này).
 * subjectId derive từ chapter chain — caller phải include chapter trong query.
 */
type QuestionWithChapter = Question & { chapter?: { subjectId: string } | null };
function buildSnapshot(q: QuestionWithChapter): Prisma.InputJsonValue {
  return {
    id: q.id,
    type: q.type,
    topicId: q.chapter?.subjectId ?? null,
    difficulty: q.difficulty,
    content: q.content,
    mediaUrls: q.mediaUrls,
    options: q.options,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation ?? null,
  } as unknown as Prisma.InputJsonValue;
}

/** Loại bỏ correctAnswer + explanation khi học viên CHƯA trả lời câu này (tránh peek). */
function maskAnswerInSnapshot(snap: unknown): unknown {
  if (!snap || typeof snap !== 'object') return snap;
  const o = { ...(snap as Record<string, unknown>) };
  delete o.correctAnswer;
  delete o.explanation;
  return o;
}

@Injectable()
export class PracticeSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mastery: MasteryService,
    private readonly dailyQuests: DailyQuestsService,
    private readonly gamification: GamificationService,
  ) {}

  // ── Z. Hỗ trợ trang setup ────────────────────────────────────────────────

  /**
   * Browse câu hỏi từ ngân hàng cho học viên (Phase 3 — pick câu để tạo đề tự custom).
   * Filter: topic, difficulty, search keyword. Pagination.
   * Strip `correctAnswer` để học viên không thấy đáp án khi browse.
   */
  async browseQuestions(args: {
    subjectIds?: string[];
    difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, args.page ?? 1);
    const limit = Math.min(100, Math.max(1, args.limit ?? 20));

    // �� filter qua chapter.subjectId thay vì denormalized topicId
    const where: Prisma.QuestionWhereInput = {};
    if (args.subjectIds?.length) where.chapter = { subjectId: { in: args.subjectIds } };
    if (args.difficulty) where.difficulty = args.difficulty;
    if (args.search?.trim()) {
      where.content = { contains: args.search.trim(), mode: 'insensitive' };
    }

    const [total, items] = await Promise.all([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          type: true,
          difficulty: true,
          content: true,
          options: true,  // OK to show, just not correctAnswer
          // �� subject qua chapter chain
          chapter: {
            select: {
              subject: { select: { id: true, name: true, category: { select: { id: true, name: true } } } },
            },
          },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      hasMore: page * limit < total,
      // �� flatten chapter.subject → top-level `subject` cho FE
      items: items.map((q: any) => ({
        ...q,
        subject: q.chapter?.subject ?? null,
        chapter: undefined,
      })),
    };
  }

  /** Số câu cần ôn lại HÔM NAY (cho widget trên trang chủ) */
  async wrongReviewCount(userId: string) {
    const count = await this.mastery.countDueForReview(userId);
    return { count };
  }

  /**
   * Topic được đề xuất ôn tiếp — dựa trên lịch sử 30 ngày.
   *
   * Trả về top N topic user đã ôn nhiều nhất, kèm accuracy + số câu đã làm.
   * Được dùng cho tile "Chủ đề bạn nên ôn tiếp" trên home dashboard.
   *
   * Sort: ưu tiên topic có nhiều câu sai (accuracy thấp) + đã làm ≥ 5 câu;
   * fallback sang topic làm nhiều nhất nếu user chưa có data đủ chín.
   */
  /**
   * Recommended topics for the home widget — 2-stage candidate selection
   * with a follow-aware tie-break (per Q6 in
   * tasks/2026-04-29-topic-follow-system/plan-review-and-decisions.md).
   *
   * Stage 1 — candidate set:
   *   - Aggregate practiceSessionQuestion 30d → per-topic {total, correct}.
   *   - IF user follows ≥1 topic:
   *       candidates = topicsDoneIn30d ∩ topicsFollowed
   *       IF |candidates| < limit/2:
   *         candidates ∪= followed-but-not-done (encourage exploration)
   *   - ELSE backward-compat: candidates = topicsDoneIn30d
   *
   * Stage 2 — rank within candidates:
   *   weak (accuracy<70% && total≥5) first, then total desc.
   *
   * Tie-break: topic followed > not followed.
   *
   * Returned shape extends the previous response with `isFollowedByMe` so
   * the FE can render a "Đang theo dõi" badge on each card.
   */
  async listRecommendedTopics(userId: string, limit = 4) {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    // ── Load followed topic IDs in parallel with the 30d activity scan ─
    const [psqs, followedRows] = await Promise.all([
      this.prisma.practiceSessionQuestion.findMany({
        where: {
          session: { userId, startedAt: { gte: since } },
          answeredAt: { not: null },
        },
        select: { questionSnapshot: true, isCorrect: true },
      }),
      this.prisma.userSubjectFollow.findMany({
        where: { userId },
        select: { subjectId: true },
      }),
    ]);

    const followedSet = new Set(followedRows.map((r) => r.subjectId));

    // Aggregate by topicId
    type Stat = { total: number; correct: number };
    const stats = new Map<string, Stat>();
    for (const psq of psqs) {
      const snap = psq.questionSnapshot as Record<string, unknown> | null;
      const tid = snap?.topicId as string | undefined;
      if (!tid) continue;
      const e = stats.get(tid) ?? { total: 0, correct: 0 };
      e.total += 1;
      if (psq.isCorrect === true) e.correct += 1;
      stats.set(tid, e);
    }

    // ── Stage 1: candidate set ──────────────────────────────────────────
    type Candidate = {
      topicId: string;
      total: number;
      correct: number;
      accuracy: number;
      weak: boolean;
      isFollowedByMe: boolean;
      hasActivity: boolean; // true if user has answered ≥1 in 30d
    };

    let candidates: Candidate[] = [];

    if (followedSet.size > 0) {
      // candidates = done ∩ followed
      for (const [tid, s] of stats) {
        if (!followedSet.has(tid)) continue;
        candidates.push({
          topicId: tid,
          total: s.total,
          correct: s.correct,
          accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
          weak: s.total >= 5 && s.correct / s.total < 0.7,
          isFollowedByMe: true,
          hasActivity: true,
        });
      }
      // Top up with followed-not-done if too sparse
      if (candidates.length < Math.ceil(limit / 2)) {
        const have = new Set(candidates.map((c) => c.topicId));
        for (const tid of followedSet) {
          if (have.has(tid)) continue;
          candidates.push({
            topicId: tid,
            total: 0,
            correct: 0,
            accuracy: 0,
            weak: false,
            isFollowedByMe: true,
            hasActivity: false,
          });
        }
      }
    } else {
      // No follows — backward-compat: rank purely by activity
      for (const [tid, s] of stats) {
        candidates.push({
          topicId: tid,
          total: s.total,
          correct: s.correct,
          accuracy: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
          weak: s.total >= 5 && s.correct / s.total < 0.7,
          isFollowedByMe: false,
          hasActivity: true,
        });
      }
    }

    if (candidates.length === 0) return [];

    // ── Stage 2: rank ───────────────────────────────────────────────────
    candidates.sort((a, b) => {
      // weak first
      if (a.weak !== b.weak) return a.weak ? -1 : 1;
      // tie-break: followed first (only meaningful in mixed candidate sets,
      // but kept as a safety since the topup step already filtered down to
      // followed-only when followedSet > 0).
      if (a.isFollowedByMe !== b.isFollowedByMe) return a.isFollowedByMe ? -1 : 1;
      // followed-not-yet-done sinks below followed-done so users see
      // "ôn lại" topics first, then "explore" suggestions.
      if (a.hasActivity !== b.hasActivity) return a.hasActivity ? -1 : 1;
      return b.total - a.total;
    });

    // ── Resolve display fields BEFORE slicing — if we sliced first then
    // dropped any ARCHIVED rows, the response would be shorter than
    // `limit`. Resolve the full ranked set, drop archived, THEN take limit.
    const allIds = candidates.map((r) => r.topicId);
    const topics = await this.prisma.subject.findMany({
      where: { id: { in: allIds }, status: { not: 'ARCHIVED' } },
      select: {
        id: true,
        slug: true,
        name: true,
        imageUrl: true,
        category: { select: { id: true, name: true } },
      },
    });
    const tmap = new Map(topics.map((t) => [t.id, t]));

    const resolved = candidates
      .map((r) => {
        const t = tmap.get(r.topicId);
        if (!t) return null;
        return {
          topicId: r.topicId,
          topicSlug: t.slug,
          topicName: t.name,
          imageUrl: t.imageUrl,
          categoryId: t.category.id,
          categoryName: t.category.name,
          accuracy: r.accuracy,
          doneCount: r.total,
          weak: r.weak,
          isFollowedByMe: r.isFollowedByMe,
          hasActivity: r.hasActivity,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return resolved.slice(0, limit);
  }

  /**
   * Lấy danh sách category + topic + số câu hỏi mỗi topic (theo dept của user nếu cần).
   * Endpoint công khai cho học viên (không cần permission categories:read).
   * Chỉ trả các topic có ít nhất 1 câu hỏi.
   */
  async listTopicsForLearner() {
    // �� count questions qua chapter chain. Aggregate trong app layer
    // vì Prisma `_count: { questions }` không còn (relation đã xoá khi drop topicId).
    const cats = await this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: {
        subjects: {
          orderBy: { name: 'asc' },
          include: {
            chapters: {
              select: { _count: { select: { questions: true } } },
            },
          },
        },
      },
    });

    return cats
      .map((c) => ({
        id: c.id,
        name: c.name,
        topics: c.subjects
          .map((t) => {
            const questionCount = t.chapters.reduce(
              (sum, ch) => sum + (ch._count?.questions ?? 0),
              0,
            );
            return { id: t.id, name: t.name, questionCount };
          })
          .filter((t) => t.questionCount > 0),
      }))
      .filter((c) => c.topics.length > 0);
  }

  // ── A. Tạo phiên ──────────────────────────────────────────────────────────

  /**
   * Tạo phiên ôn luyện theo chủ đề (mode=TOPIC).
   *
   * P-A: support 2 shapes input —
   *   1. `subjectAllocations` (mới, FE 2026+): per-subject percentage, mỗi bucket
   *      pick độc lập theo % × total. Cho phép user chia 60% Toán + 40% Lý chẳng hạn.
   *   2. `subjectIds` + `chapterIds` (legacy): 1 bucket duy nhất, 100% tổng câu.
   *      Wrap thành 1 allocation với percentage=100 để dùng chung code path.
   */
  async createTopicSession(userId: string, dto: CreateTopicSessionDto) {
    const mix = dto.difficultyMix ?? DEFAULT_DIFFICULTY_MIX;
    const sumPct = mix.EASY + mix.MEDIUM + mix.HARD;
    if (sumPct !== 100) {
      throw new BadRequestException(
        `Phân bổ độ khó phải tổng = 100% (hiện: ${sumPct}%)`,
      );
    }

    // Normalize input → array of allocations (mỗi cái có subjectId, chapterIds?, percentage).
    type Allocation = { subjectId: string; chapterIds: string[]; percentage: number };
    let allocations: Allocation[];
    if (dto.subjectAllocations && dto.subjectAllocations.length > 0) {
      const allocSum = dto.subjectAllocations.reduce((s, a) => s + a.percentage, 0);
      if (allocSum !== 100) {
        throw new BadRequestException(
          `Tổng % phân bổ theo môn phải = 100% (hiện: ${allocSum}%)`,
        );
      }
      allocations = dto.subjectAllocations.map((a) => ({
        subjectId: a.subjectId,
        chapterIds: a.chapterIds ?? [],
        percentage: a.percentage,
      }));
    } else if (dto.subjectIds && dto.subjectIds.length > 0) {
      // Legacy fallback — 1 bucket 100%. chapterIds là flat list áp cho cả bucket.
      allocations = [
        {
          subjectId: '__legacy_multi__', // placeholder, không dùng để filter
          chapterIds: dto.chapterIds ?? [],
          percentage: 100,
        },
      ];
    } else {
      throw new BadRequestException(
        'Phải có subjectAllocations (mới) hoặc subjectIds (legacy).',
      );
    }

    // Verify subjects exist
    const allSubjectIds =
      dto.subjectAllocations && dto.subjectAllocations.length > 0
        ? dto.subjectAllocations.map((a) => a.subjectId)
        : (dto.subjectIds ?? []);
    const subjectCount = await this.prisma.subject.count({
      where: { id: { in: allSubjectIds } },
    });
    if (subjectCount !== allSubjectIds.length) {
      throw new BadRequestException('Một hoặc nhiều môn học không tồn tại.');
    }

    // Pick questions cho từng allocation, dồn lại.
    // Mỗi allocation đảm bảo ít nhất 1 câu (nếu percentage > 0).
    // Rounding: ceil cho allocation đầu, floor cho phần còn lại; patch sum cuối.
    const total = dto.totalQuestions;
    const allocCounts: number[] = allocations.map((a) =>
      Math.max(1, Math.round((a.percentage / 100) * total)),
    );
    // Patch rounding: nếu tổng vượt total → trim từ allocation cuối; thiếu → bù allocation đầu.
    let sumAlloc = allocCounts.reduce((s, n) => s + n, 0);
    while (sumAlloc > total) {
      for (let i = allocCounts.length - 1; i >= 0 && sumAlloc > total; i--) {
        if (allocCounts[i] > 1) {
          allocCounts[i]--;
          sumAlloc--;
        }
      }
      // Failsafe — nếu mỗi alloc đã 1, vẫn vượt total (vd 10 môn, total 5)
      if (allocCounts.every((c) => c <= 1)) break;
    }
    while (sumAlloc < total) {
      allocCounts[0]++;
      sumAlloc++;
    }

    const allQuestions: QuestionWithChapter[] = [];
    const usedIds = new Set<string>();
    for (let i = 0; i < allocations.length; i++) {
      const a = allocations[i];
      const need = allocCounts[i];
      if (need <= 0) continue;
      // pickQuestions accept legacy shape (subjectIds[] | chapterIds[]). Convert.
      const isLegacy = a.subjectId === '__legacy_multi__';
      const args = isLegacy
        ? {
            subjectIds: dto.subjectIds ?? [],
            chapterIds: a.chapterIds.length > 0 ? a.chapterIds : undefined,
            mix,
            total: need,
          }
        : {
            subjectIds: [a.subjectId],
            chapterIds: a.chapterIds.length > 0 ? a.chapterIds : undefined,
            mix,
            total: need,
          };
      const picked = await this.pickQuestions(args);
      for (const q of picked) {
        if (!usedIds.has(q.id)) {
          allQuestions.push(q);
          usedIds.add(q.id);
        }
      }
    }

    if (allQuestions.length === 0) {
      throw new BadRequestException(
        'Không có câu hỏi phù hợp với cấu hình. Hãy chọn môn/chương khác hoặc giảm số câu.',
      );
    }

    // Snapshot subject list + chapter list để lưu metadata phiên.
    const finalSubjectIds = Array.from(new Set(allSubjectIds));
    const finalChapterIds = Array.from(
      new Set(allocations.flatMap((a) => a.chapterIds)),
    );

    const session = await this.prisma.practiceSession.create({
      data: {
        userId,
        mode: PracticeMode.TOPIC,
        subjectIds: finalSubjectIds,
        chapterIds: finalChapterIds,
        difficultyMix: mix as unknown as Prisma.InputJsonValue,
        timeLimitMins: dto.timeLimitMins ?? null,
        revealAnswers: dto.revealAnswers ?? true,
        totalQuestions: allQuestions.length,
        questions: {
          create: allQuestions.map((q, idx) => ({
            questionId: q.id,
            position: idx,
            questionSnapshot: buildSnapshot(q),
          })),
        },
      },
      include: {
        questions: { orderBy: { position: 'asc' } },
      },
    });

    return this.toClientShape(session);
  }

  /**
   * Tạo phiên ÔN CÂU SAI (mode=WRONG_REVIEW) — dùng SM-2 mastery để pick câu.
   * Không cần chọn chủ đề — hệ thống tự lấy câu masteryLevel < 3 + đến hạn ôn.
   */
  async createWrongReviewSession(
    userId: string,
    args: { totalQuestions?: number; revealAnswers?: boolean } = {},
  ) {
    const total = Math.min(50, Math.max(5, args.totalQuestions ?? 10));

    // Pick questionIds từ MasteryService
    const questionIds = await this.mastery.pickQuestionsForReview(userId, total);
    if (questionIds.length === 0) {
      throw new BadRequestException(
        'Bạn chưa có câu nào cần ôn lại — hãy ôn luyện thêm để hệ thống biết câu nào bạn còn yếu!',
      );
    }

    const questions = await this.prisma.question.findMany({
      where: { id: { in: questionIds } },
      include: { chapter: { select: { subjectId: true } } },
    });
    // Re-order theo thứ tự pick (priority cao trước)
    const map = new Map(questions.map((q) => [q.id, q]));
    const ordered = questionIds.map((id) => map.get(id)).filter((q): q is typeof questions[0] => !!q);

    // Lấy union các topic của câu để lưu vào session — Phase 5b: subjectId qua chapter
    const topicIdSet = new Set(
      ordered
        .map((q) => q.chapter?.subjectId)
        .filter((x): x is string => !!x),
    );

    const session = await this.prisma.practiceSession.create({
      data: {
        userId,
        mode: PracticeMode.WRONG_REVIEW,
        subjectIds: Array.from(topicIdSet),
        difficultyMix: { EASY: 0, MEDIUM: 0, HARD: 0 } as unknown as Prisma.InputJsonValue,
        timeLimitMins: null,
        revealAnswers: args.revealAnswers ?? true,
        totalQuestions: ordered.length,
        questions: {
          create: ordered.map((q, idx) => ({
            questionId: q.id,
            position: idx,
            questionSnapshot: buildSnapshot(q),
          })),
        },
      },
      include: {
        questions: { orderBy: { position: 'asc' } },
      },
    });

    return this.toClientShape(session);
  }

  /**
   * Tạo phiên DAILY_QUEST (Quick Test) từ danh sách câu hỏi đã được pick sẵn.
   * QuickTestService gọi method này sau khi chạy thuật toán chọn câu (top + weak + fresh).
   *
   * Đặc điểm:
   *  - mode = DAILY_QUEST (phân biệt với TOPIC/CUSTOM/WRONG_REVIEW)
   *  - revealAnswers = false (chỉ thấy đáp án sau khi nộp toàn bộ — feel snap-quiz)
   *  - timeLimitMins = 1 (60s tổng phiên, FE enforce countdown)
   *  - totalQuestions = questions.length (thường 5)
   */
  async createDailyQuestSession(
    userId: string,
    questions: QuestionWithChapter[],
  ) {
    if (questions.length === 0) {
      throw new BadRequestException('Không tìm được câu hỏi phù hợp cho Quick Test.');
    }

    // subjectId derive qua chapter — caller (QuickTestService) phải include chapter
    const subjectIds = Array.from(
      new Set(
        questions
          .map((q) => (q as QuestionWithChapter).chapter?.subjectId)
          .filter((x): x is string => !!x),
      ),
    );

    const session = await this.prisma.practiceSession.create({
      data: {
        userId,
        mode: PracticeMode.DAILY_QUEST,
        subjectIds,
        difficultyMix: { EASY: 0, MEDIUM: 0, HARD: 0 } as unknown as Prisma.InputJsonValue,
        timeLimitMins: 1, // 60s tổng phiên — FE quản lý countdown
        revealAnswers: false, // không hiện ngay từng câu — review sau khi finish
        totalQuestions: questions.length,
        questions: {
          create: questions.map((q, idx) => ({
            questionId: q.id,
            position: idx,
            questionSnapshot: buildSnapshot(q),
          })),
        },
      },
      include: {
        questions: { orderBy: { position: 'asc' } },
      },
    });

    return this.toClientShape(session);
  }

  // ── B. Lấy / list phiên ──────────────────────────────────────────────────

  async getSession(userId: string, sessionId: string) {
    const session = await this.prisma.practiceSession.findUnique({
      where: { id: sessionId },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
    if (!session) throw new NotFoundException('Phiên không tồn tại.');
    if (session.userId !== userId) {
      throw new ForbiddenException('Bạn không có quyền truy cập phiên này.');
    }
    return this.toClientShape(session);
  }

  async listMine(userId: string, limit = 20) {
    const sessions = await this.prisma.practiceSession.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        mode: true,
        subjectIds: true,
        totalQuestions: true,
        answeredCount: true,
        correctCount: true,
        status: true,
        scorePercent: true,
        startedAt: true,
        finishedAt: true,
        timeLimitMins: true,
      },
    });

    // Enrich with topic names (1 query)
    const allTopicIds = Array.from(new Set(sessions.flatMap((s) => s.subjectIds)));
    const topics = allTopicIds.length
      ? await this.prisma.subject.findMany({
          where: { id: { in: allTopicIds } },
          select: { id: true, name: true },
        })
      : [];
    const topicMap = new Map(topics.map((t) => [t.id, t.name]));

    return sessions.map((s) => ({
      ...s,
      topicNames: s.subjectIds.map((id) => topicMap.get(id)).filter(Boolean) as string[],
    }));
  }

  // ── C. Trả lời từng câu ──────────────────────────────────────────────────

  /**
   * Học viên trả lời 1 câu. Hệ thống:
   *  - Chấm tự động (so với correctAnswer trong snapshot)
   *  - Cập nhật answered_count / correct_count
   *  - Trả về: { isCorrect, correctAnswer, explanation } nếu revealAnswers=true
   */
  async submitAnswer(userId: string, sessionId: string, dto: SubmitAnswerDto) {
    const session = await this.prisma.practiceSession.findUnique({
      where: { id: sessionId },
      include: {
        questions: { where: { position: dto.position } },
      },
    });
    if (!session) throw new NotFoundException('Phiên không tồn tại.');
    if (session.userId !== userId) throw new ForbiddenException();
    if (session.status !== PracticeSessionStatus.IN_PROGRESS) {
      throw new BadRequestException('Phiên đã kết thúc — không thể trả lời thêm.');
    }

    const psq = session.questions[0];
    if (!psq) {
      throw new BadRequestException(`Vị trí câu ${dto.position} không tồn tại.`);
    }
    if (psq.answeredAt) {
      throw new BadRequestException('Câu này đã được trả lời rồi.');
    }

    const snap = psq.questionSnapshot as Record<string, unknown>;
    const qType = snap?.type as QuestionType | undefined;
    const correctAnswer = snap?.correctAnswer;

    // Chấm tự động — chỉ áp dụng cho các loại có correctAnswer (trắc nghiệm).
    // ESSAY và OFFICE_TASK không tự chấm được — bỏ qua.
    let isCorrect: boolean | null = null;
    const manualGradedTypes: QuestionType[] = [
      QuestionType.ESSAY,
      QuestionType.OFFICE_TASK,
    ];
    if (qType && !manualGradedTypes.includes(qType) && correctAnswer !== undefined && correctAnswer !== null) {
      isCorrect = answerMatches(dto.userAnswer, correctAnswer, qType);
    }

    // Update PSQ + counters
    await this.prisma.$transaction(async (tx) => {
      // vbsec L4: update có điều kiện answeredAt=null (guard race ở mức DB) →
      // 2 request đồng thời cho cùng câu chỉ 1 cái thắng, tránh cộng XP/counter 2 lần.
      const answered = await tx.practiceSessionQuestion.updateMany({
        where: { id: psq.id, answeredAt: null },
        data: {
          userAnswer: dto.userAnswer as Prisma.InputJsonValue,
          isCorrect,
          answeredAt: new Date(),
          timeSpentSec: dto.timeSpentSec ?? null,
        },
      });
      if (answered.count === 0) {
        throw new BadRequestException('Câu này đã được trả lời rồi.');
      }
      await tx.practiceSession.update({
        where: { id: sessionId },
        data: {
          answeredCount: { increment: 1 },
          correctCount: isCorrect === true ? { increment: 1 } : undefined,
        },
      });
    });

    // Phase 2 — Side effects: mastery, daily quest, XP
    // Outside transaction để không ảnh hưởng response time của user.
    await this.mastery.updateAfterAnswer({
      userId,
      questionId: psq.questionId,
      isCorrect,
    });
    const completedQuests = await this.dailyQuests.onAnswerSubmitted({
      userId,
      sessionId,
      isCorrect,
    });
    // XP cộng dồn: 1 XP/answer + 4 thêm nếu đúng.
    // Quick Test (mode=DAILY_QUEST): KHÔNG cộng XP per-answer ở đây — bonus XP
    // duy nhất sẽ được award trong QuickTestService.finish (= correctCount * 10).
    if (isCorrect !== null && session.mode !== PracticeMode.DAILY_QUEST) {
      const xp = isCorrect ? XP_PER_CORRECT : XP_PER_ANSWER;
      await this.gamification.awardXp(userId, xp, `practice_answer:${isCorrect ? 'correct' : 'wrong'}`);
    }

    // Build response
    const reveal = session.revealAnswers === true;
    return {
      position: dto.position,
      isCorrect,
      // Nếu reveal=true → trả correctAnswer + explanation cho UI hiển thị ngay
      correctAnswer: reveal ? correctAnswer ?? null : null,
      explanation: reveal ? snap?.explanation ?? null : null,
      // Phase 2 — quest hoàn thành ngay sau câu này (FE hiện toast)
      questsCompleted: completedQuests,
    };
  }

  // ── D. Kết thúc phiên ────────────────────────────────────────────────────

  async finishSession(userId: string, sessionId: string) {
    const session = await this.prisma.practiceSession.findUnique({
      where: { id: sessionId },
      include: {
        questions: {
          select: { isCorrect: true, questionSnapshot: true },
        },
      },
    });
    if (!session) throw new NotFoundException();
    if (session.userId !== userId) throw new ForbiddenException();

    if (session.status !== PracticeSessionStatus.IN_PROGRESS) {
      // Idempotent: trả về trạng thái hiện tại
      return this.getSession(userId, sessionId);
    }

    const correctCount = session.questions.filter((q) => q.isCorrect === true).length;
    const totalGraded = session.questions.filter((q) => q.isCorrect !== null).length;
    const scorePercent =
      totalGraded > 0 ? new Prisma.Decimal((correctCount / totalGraded) * 100).toFixed(2) : null;

    // Topic-level breakdown for summary
    const byTopic = new Map<string, { total: number; correct: number }>();
    for (const q of session.questions) {
      const snap = q.questionSnapshot as Record<string, unknown>;
      const tid = (snap?.topicId as string) || 'unknown';
      if (!byTopic.has(tid)) byTopic.set(tid, { total: 0, correct: 0 });
      const e = byTopic.get(tid)!;
      e.total += 1;
      if (q.isCorrect === true) e.correct += 1;
    }

    await this.prisma.practiceSession.update({
      where: { id: sessionId },
      data: {
        status: PracticeSessionStatus.COMPLETED,
        finishedAt: new Date(),
        scorePercent: scorePercent !== null ? new Prisma.Decimal(scorePercent) : null,
        correctCount,
      },
    });

    // Phase 2 — fire session-level quest hooks (QUICK_TEST, NEW_TOPIC)
    const completedQuests = await this.dailyQuests.onSessionFinished({
      userId,
      sessionId,
      mode: session.mode,
      totalQuestions: session.totalQuestions,
      timeLimitMins: session.timeLimitMins,
      subjectIds: session.subjectIds,
    });

    // Resolve topic names for summary
    const topicIds = Array.from(byTopic.keys()).filter((t) => t !== 'unknown');
    const topics = topicIds.length
      ? await this.prisma.subject.findMany({
          where: { id: { in: topicIds } },
          select: { id: true, name: true },
        })
      : [];
    const topicMap = new Map(topics.map((t) => [t.id, t.name]));

    return {
      sessionId,
      totalQuestions: session.totalQuestions,
      answeredCount: totalGraded,
      correctCount,
      scorePercent,
      durationMins: session.startedAt
        ? Math.round((Date.now() - session.startedAt.getTime()) / 60000)
        : null,
      byTopic: Array.from(byTopic.entries()).map(([id, v]) => ({
        topicId: id,
        topicName: topicMap.get(id) ?? 'Khác',
        total: v.total,
        correct: v.correct,
        accuracy: v.total > 0 ? Math.round((v.correct / v.total) * 100) : 0,
      })),
      // Phase 2 — quest hoàn thành (QUICK_TEST, NEW_TOPIC) khi finish
      questsCompleted: completedQuests,
    };
  }

  // ── E. Helpers nội bộ ────────────────────────────────────────────────────

  /**
   * Pick `total` questions from `topicIds`, distribute by difficulty mix.
   * Strategy:
   *  - Compute target counts per difficulty (round, then patch up rounding errors).
   *  - For each difficulty, fetch random N from pool.
   *  - If pool insufficient, fall back to other difficulties.
   *  - Order: EASY → MEDIUM → HARD (lộ trình dễ → khó), shuffle within each tier.
   */
  private async pickQuestions(args: {
    subjectIds: string[];
    /**
     * Optional chapter override. Nếu length > 0, pool sẽ chỉ lấy từ các chapter này
     * (DEC-13 hierarchical rule). Nếu rỗng, fall back về subjectIds.
     */
    chapterIds?: string[];
    mix: DifficultyMixDto;
    total: number;
  }): Promise<QuestionWithChapter[]> {
    const { subjectIds: topicIds, chapterIds, mix, total } = args;
    const useChapter = chapterIds && chapterIds.length > 0;

    // Target count per difficulty (rounded)
    const targets: Record<QuestionDifficulty, number> = {
      EASY: Math.round((mix.EASY / 100) * total),
      MEDIUM: Math.round((mix.MEDIUM / 100) * total),
      HARD: Math.round((mix.HARD / 100) * total),
    };
    // Patch rounding to ensure sum = total
    const sum = targets.EASY + targets.MEDIUM + targets.HARD;
    if (sum < total) targets.MEDIUM += total - sum; // bias to MEDIUM
    if (sum > total) {
      // Reduce from largest
      const order: QuestionDifficulty[] = ['MEDIUM', 'EASY', 'HARD'];
      let over = sum - total;
      for (const d of order) {
        if (over <= 0) break;
        const reduce = Math.min(targets[d], over);
        targets[d] -= reduce;
        over -= reduce;
      }
    }

    // Fetch by tier
    const fetched: QuestionWithChapter[] = [];
    const usedIds = new Set<string>();
    const tiers: QuestionDifficulty[] = ['EASY', 'MEDIUM', 'HARD'];

    // topicId column dropped — filter qua chapter.subjectId chain
    const scopeFilter: Prisma.QuestionWhereInput = useChapter
      ? { chapterId: { in: chapterIds! } }
      : { chapter: { subjectId: { in: topicIds } } };

    for (const tier of tiers) {
      const need = targets[tier];
      if (need <= 0) continue;
      const pool = await this.prisma.question.findMany({
        where: {
          ...scopeFilter,
          difficulty: tier,
          // Prefer questions có correctAnswer (auto-gradable)
          correctAnswer: { not: Prisma.JsonNull },
          NOT: { id: { in: Array.from(usedIds) } },
        },
        include: { chapter: { select: { subjectId: true } } },
        take: 200,
      });
      const picked = shuffle(pool).slice(0, need);
      picked.forEach((q) => usedIds.add(q.id));
      fetched.push(...picked);
    }

    // If still short — fill from any remaining topic/chapter
    if (fetched.length < total) {
      const more = await this.prisma.question.findMany({
        where: {
          ...scopeFilter,
          NOT: { id: { in: Array.from(usedIds) } },
        },
        include: { chapter: { select: { subjectId: true } } },
        take: total - fetched.length + 20,
      });
      const filler = shuffle(more).slice(0, total - fetched.length);
      fetched.push(...filler);
    }

    // Order tier by tier (easy → medium → hard) + shuffle within
    const ordered: QuestionWithChapter[] = [];
    for (const tier of tiers) {
      const inTier = fetched.filter((q) => q.difficulty === tier);
      ordered.push(...shuffle(inTier));
    }
    return ordered;
  }

  /**
   * Convert Prisma session → client shape.
   * Hides correctAnswer + explanation in unanswered question snapshots.
   */
  private toClientShape(session: {
    id: string;
    userId: string;
    mode: PracticeMode;
    subjectIds: string[];
    difficultyMix: Prisma.JsonValue;
    timeLimitMins: number | null;
    revealAnswers: boolean;
    totalQuestions: number;
    status: PracticeSessionStatus;
    correctCount: number;
    answeredCount: number;
    scorePercent: Prisma.Decimal | null;
    startedAt: Date;
    finishedAt: Date | null;
    questions: Array<{
      id: string;
      position: number;
      questionId: string;
      questionSnapshot: Prisma.JsonValue;
      userAnswer: Prisma.JsonValue;
      isCorrect: boolean | null;
      answeredAt: Date | null;
      timeSpentSec: number | null;
    }>;
  }) {
    return {
      id: session.id,
      mode: session.mode,
      subjectIds: session.subjectIds,
      difficultyMix: session.difficultyMix,
      timeLimitMins: session.timeLimitMins,
      revealAnswers: session.revealAnswers,
      totalQuestions: session.totalQuestions,
      status: session.status,
      correctCount: session.correctCount,
      answeredCount: session.answeredCount,
      scorePercent: session.scorePercent,
      startedAt: session.startedAt,
      finishedAt: session.finishedAt,
      questions: session.questions.map((q) => ({
        id: q.id,
        position: q.position,
        questionId: q.questionId,
        // Hide answer + explanation if user hasn't answered yet (avoid peeking via DevTools)
        snapshot: q.answeredAt
          ? q.questionSnapshot
          : maskAnswerInSnapshot(q.questionSnapshot),
        userAnswer: q.userAnswer,
        isCorrect: q.isCorrect,
        answeredAt: q.answeredAt,
        timeSpentSec: q.timeSpentSec,
      })),
    };
  }
}
