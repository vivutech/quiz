import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, Prisma, QuestionDifficulty, QuestionOrigin, QuestionType } from '@prisma/client';
import { ExamSubjectStatsService } from '../exams/exam-topic-stats.service';
import { sanitizeRichHtml } from '../common/utils/sanitize-rich-html.util';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { buildFuzzyText, clamp01, fingerprintQuestion, jaccard, normalizeQuestionText, trigrams } from './duplicates.util';
import {
  buildAutoSourceQuestionIdPrefix,
  nextAutoSourceQuestionIdFromExisting,
  normalizeTopicCodeForQuestionId,
} from './source-question-id.util';

// �� Subject lookup qua chapter chain (chapter.subject) thay vì
// Question.subject relation. Output map về `subject` field cho FE backward-compat.
const questionInclude = {
  chapter: {
    select: {
      id: true,
      code: true,
      name: true,
      isDefault: true,
      subject: { include: { category: { select: { id: true, name: true } } } },
    },
  },
  level: { select: { id: true, code: true, name: true, orderIndex: true } },
  questionTags: { include: { tag: true } },
  _count: {
    select: { examQuestions: true },
  },
} as const;

@Injectable()
export class QuestionsService {
  constructor(
    private readonly prisma: PrismaService,
    /**
     * Phase A — Đề thi ↔ Chủ đề. Khi câu hỏi đổi `topicId`, mọi đề thi chứa
     * câu này (trực tiếp hoặc trong group) cần recompute phân bổ topic.
     * Inject từ ExamsModule (đã được import ở QuestionsModule).
     */
    private readonly examSubjectStats: ExamSubjectStatsService,
  ) {}

  async statsSummary() {
    const totalQuestions = await this.prisma.question.count();

    const overallGrouped = await this.prisma.attemptDetail.groupBy({
      by: ['isCorrect'],
      _count: { _all: true },
    });
    const overallTotal = overallGrouped.reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
    const overallGraded = overallGrouped
      .filter((g) => g.isCorrect !== null && g.isCorrect !== undefined)
      .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
    const overallCorrect = overallGrouped
      .filter((g) => g.isCorrect === true)
      .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
    const overallWrong = overallGrouped
      .filter((g) => g.isCorrect === false)
      .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);

    const buildForDifficulty = async (difficulty: QuestionDifficulty) => {
      const grouped = await this.prisma.attemptDetail.groupBy({
        by: ['isCorrect'],
        where: { question: { difficulty } },
        _count: { _all: true },
      });
      const total = grouped.reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
      const graded = grouped
        .filter((g) => g.isCorrect !== null && g.isCorrect !== undefined)
        .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
      const correct = grouped
        .filter((g) => g.isCorrect === true)
        .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
      const wrong = grouped
        .filter((g) => g.isCorrect === false)
        .reduce((s, g) => s + Number(g._count?._all ?? 0), 0);
      return {
        total,
        graded,
        correct,
        wrong,
        correctRate: graded > 0 ? correct / graded : null,
      };
    };

    const [easy, medium, hard] = await Promise.all([
      buildForDifficulty(QuestionDifficulty.EASY),
      buildForDifficulty(QuestionDifficulty.MEDIUM),
      buildForDifficulty(QuestionDifficulty.HARD),
    ]);

    return {
      totalQuestions,
      usageCount: overallTotal,
      gradedCount: overallGraded,
      correctCount: overallCorrect,
      wrongCount: overallWrong,
      correctRate: overallGraded > 0 ? overallCorrect / overallGraded : null,
      byDifficulty: {
        EASY: easy,
        MEDIUM: medium,
        HARD: hard,
      },
    };
  }

  private presentQuestion(row: any, isLockedNow: boolean) {
    // Phase X — pool group model retired; chỉ còn direct ExamQuestion.questionId.
    const assignmentCount = Number(row?._count?.examQuestions || 0);
    // �� Flatten chapter.subject lên top-level `subject` để FE không phải đổi.
    // Cũng expose `topic` alias (CMS code legacy đọc q.topic.*).
    const subject = row?.chapter?.subject ?? null;
    return {
      ...row,
      subject,
      topic: subject, // FE alias (CMS dùng cả 2 tên)
      assignmentCount,
      isAssignedInExam: assignmentCount > 0,
      isLockedNow,
    };
  }

  private activeExamWhere(now: Date) {
    // Lock chỉ khi đề đang trong "cửa sổ làm bài": availableFrom <= now <= availableUntil
    // Nếu 1 trong 2 cột null => coi như không giới hạn phía đó.
    return {
      status: ExamStatus.PUBLISHED,
      AND: [
        {
          OR: [{ availableFrom: null }, { availableFrom: { lte: now } }],
        },
        {
          OR: [{ availableUntil: null }, { availableUntil: { gte: now } }],
        },
      ],
    };
  }

  private async getLockedQuestionIds(questionIds: string[], now: Date) {
    if (!questionIds.length) return new Set<string>();

    const windowWhere = this.activeExamWhere(now);

    // Phase X — pool group member lookup retired.
    const direct = await this.prisma.examQuestion.findMany({
      where: {
        questionId: { in: questionIds },
        exam: windowWhere,
      },
      select: { questionId: true },
    });

    const set = new Set<string>();
    for (const r of direct) if (r.questionId) set.add(r.questionId);
    return set;
  }

  private async computeQuestionStats(questionId: string) {
    const grouped = await this.prisma.attemptDetail.groupBy({
      by: ['attemptId', 'isCorrect'],
      where: { questionId },
      _count: { _all: true },
    });

    const attemptIds = [...new Set(grouped.map((g) => g.attemptId))];

    const attempts = await this.prisma.examAttempt.findMany({
      where: { id: { in: attemptIds } },
      select: {
        id: true,
        startTime: true,
        exam: { select: { id: true, title: true, status: true } },
        user: { select: { id: true, fullName: true } },
      },
    });

    const attemptById = new Map(attempts.map((a) => [a.id, a] as const));

    const examAgg = new Map<
      string,
      { examId: string; examTitle: string; usageCount: number; gradedCount: number; correctCount: number }
    >();
    const studentAgg = new Map<
      string,
      { userId: string; fullName: string; usageCount: number; gradedCount: number; correctCount: number }
    >();

    for (const g of grouped) {
      const meta = attemptById.get(g.attemptId);
      if (!meta) continue;

      const examId = meta.exam.id;
      const userId = meta.user.id;
      const count = Number(g._count?._all ?? 0);
      if (count <= 0) continue;

      const exam =
        examAgg.get(examId) ??
        ({ examId, examTitle: meta.exam.title, usageCount: 0, gradedCount: 0, correctCount: 0 } as {
          examId: string;
          examTitle: string;
          usageCount: number;
          gradedCount: number;
          correctCount: number;
        });
      exam.usageCount += count;
      if (g.isCorrect !== null && g.isCorrect !== undefined) {
        exam.gradedCount += count;
        if (g.isCorrect === true) exam.correctCount += count;
      }
      examAgg.set(examId, exam);

      const student =
        studentAgg.get(userId) ??
        ({
          userId,
          fullName: meta.user.fullName,
          usageCount: 0,
          gradedCount: 0,
          correctCount: 0,
        } as {
          userId: string;
          fullName: string;
          usageCount: number;
          gradedCount: number;
          correctCount: number;
        });
      student.usageCount += count;
      if (g.isCorrect !== null && g.isCorrect !== undefined) {
        student.gradedCount += count;
        if (g.isCorrect === true) student.correctCount += count;
      }
      studentAgg.set(userId, student);
    }

    const totalUsageCount = [...examAgg.values()].reduce((sum, x) => sum + x.usageCount, 0);
    const totalGradedCount = [...examAgg.values()].reduce((sum, x) => sum + x.gradedCount, 0);
    const totalCorrectCount = [...examAgg.values()].reduce((sum, x) => sum + x.correctCount, 0);

    const correctRate = totalGradedCount > 0 ? totalCorrectCount / totalGradedCount : null;

    const statsByExams = [...examAgg.values()]
      .map((x) => ({
        examId: x.examId,
        examTitle: x.examTitle,
        usageCount: x.usageCount,
        correctRate: x.gradedCount > 0 ? x.correctCount / x.gradedCount : null,
      }))
      .sort((a, b) => b.usageCount - a.usageCount || a.examTitle.localeCompare(b.examTitle))
      .slice(0, 20);

    const statsByStudents = [...studentAgg.values()]
      .map((x) => ({
        userId: x.userId,
        fullName: x.fullName,
        usageCount: x.usageCount,
        correctRate: x.gradedCount > 0 ? x.correctCount / x.gradedCount : null,
      }))
      .sort((a, b) => b.usageCount - a.usageCount || a.fullName.localeCompare(b.fullName))
      .slice(0, 20);

    // totalUsageCount/ correctRate đang cộng theo examAgg/studentAgg => nếu bạn cần "count theo attemptDetail"
    // tuyệt đối, chúng ta có thể thay bằng một query count trực tiếp. Ở đây mục tiêu là tổng quan nhất.
    return {
      usageCount: totalUsageCount,
      correctRate,
      statsByExams,
      statsByStudents,
    };
  }

  private async assertQuestionMutable(id: string) {
    const row = await this.prisma.question.findUnique({
      where: { id },
      select: {
        id: true,
        _count: { select: { examQuestions: true } },
      },
    });
    if (!row) throw new NotFoundException('Không tìm thấy câu hỏi');
    const assignmentCount = Number(row._count.examQuestions || 0);
    if (assignmentCount > 0) {
      const locked = await this.getLockedQuestionIds([id], new Date());
      if (locked.has(id)) {
        throw new BadRequestException('Câu hỏi đang được dùng trong đề và đề đang trong thời gian làm bài, không thể cập nhật hoặc xóa');
      }
    }
  }

  findAll(subjectFilter?: string, origin?: QuestionOrigin) {
    // �� Param đặt tên theo nghĩa thật: filter Question theo subject (môn học)
    // qua chain chapter.subjectId. Controller accept cả `?subjectId=` lẫn legacy
    // `?topicId=` để FE không vỡ.
    // Phase 5 (AI authoring) — `origin` lọc HUMAN/AI_GENERATED cho tab "AI chờ duyệt".
    const where: Prisma.QuestionWhereInput = {};
    if (subjectFilter) where.chapter = { subjectId: subjectFilter };
    if (origin) where.origin = origin;
    return this.prisma
      .question.findMany({
      where: Object.keys(where).length ? where : undefined,
      orderBy: { createdAt: 'desc' },
      include: questionInclude,
    })
      .then(async (rows) => {
        const ids = rows.map((r) => r.id);
        const lockedIds = await this.getLockedQuestionIds(ids, new Date());
        return rows.map((row) => this.presentQuestion(row, lockedIds.has(row.id)));
      });
  }

  /**
   * Paginated picker for the exam-section question selector.
   *
   * Why a separate endpoint:
   * - `findAll()` returns FULL detail (tags, locks, exam usage counts) for all rows.
   *   At 1M questions that response is megabytes and freezes the picker dropdown.
   * - This endpoint streams only the lightweight fields the picker needs
   *   ({id, content, type, topicId, difficulty}) and supports cursor-based pagination
   *   so the client can lazy-load as the user scrolls or types in the search box.
   *
   * Filters: server-side equivalents of the picker filters
   * (categoryId, topicId, type, difficulty=NONE means "no difficulty assigned",
   * search matches `content` ILIKE).
   *
   * `excludeIds` lets the caller hide questions already used elsewhere in the exam
   * (so the user doesn't see them in the dropdown).
   *
   * `selectedIds` is a server-side resolution helper: callers pass the list of
   * currently-selected UUIDs and we return their full info even if they don't
   * match the current filters — solves the "Select shows raw UUID" bug
   * deterministically without holding all questions in client memory.
   */
  async pickerSearch(params: {
    cursor?: string | null;
    limit?: number;
    search?: string;
    categoryId?: string;
    topicId?: string;
    type?: string;
    /** 'EASY' | 'MEDIUM' | 'HARD' | '__NONE__' for unassigned */
    difficulty?: string;
    /** Level UUID, hoặc '__NONE__' cho câu chưa gán Level */
    levelId?: string;
    excludeIds?: string[];
    /** Resolve current selections — returned in `selected` outside pagination. */
    selectedIds?: string[];
  }) {
    const limit = Math.max(1, Math.min(100, params.limit ?? 30));

    // Build WHERE
    const where: Prisma.QuestionWhereInput = {};

    if (params.topicId) {
      where.chapter = { subjectId: params.topicId };
    } else if (params.categoryId) {
      where.chapter = { subject: { categoryId: params.categoryId } };
    }

    if (params.type) {
      where.type = params.type as QuestionType;
    }

    if (params.difficulty) {
      if (params.difficulty === '__NONE__') {
        // "Chưa gán độ khó" — cast to allow `null` filter on nullable enum column.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (where as any).difficulty = null;
      } else if (['EASY', 'MEDIUM', 'HARD'].includes(params.difficulty)) {
        where.difficulty = params.difficulty as QuestionDifficulty;
      }
    }

    if (params.levelId) {
      where.levelId = params.levelId === '__NONE__' ? null : params.levelId;
    }

    const trimmedSearch = params.search?.trim();
    if (trimmedSearch) {
      where.content = { contains: trimmedSearch, mode: 'insensitive' };
    }

    if (params.excludeIds?.length) {
      where.id = { notIn: params.excludeIds };
    }

    // Cursor pagination: fetch limit+1 to know if there's a next page
    const rows = await this.prisma.question.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(params.cursor
        ? { cursor: { id: params.cursor }, skip: 1 }
        : {}),
      select: {
        id: true,
        content: true,
        type: true,
        chapter: { select: { subjectId: true } },
        difficulty: true,
        levelId: true,
      },
    });

    const hasMore = rows.length > limit;
    const items = (hasMore ? rows.slice(0, limit) : rows).map((r) => ({
      id: r.id,
      // Truncate content here — picker only needs preview, not full body.
      content: r.content.length > 240 ? r.content.slice(0, 240) + '…' : r.content,
      type: r.type,
      topicId: r.chapter?.subjectId ?? null,
      difficulty: r.difficulty,
      levelId: r.levelId,
    }));
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

    // Resolve currently-selected questions outside the paginated window.
    // Limit to a reasonable cap to prevent abuse.
    let selected: typeof items = [];
    if (params.selectedIds?.length) {
      const cappedIds = params.selectedIds.slice(0, 500);
      const selectedRows = await this.prisma.question.findMany({
        where: { id: { in: cappedIds } },
        select: {
          id: true,
          content: true,
          type: true,
          chapter: { select: { subjectId: true } },
          difficulty: true,
          levelId: true,
        },
      });
      const byId = new Map(selectedRows.map((r) => [r.id, r]));
      // Preserve caller's order for stable list rendering
      selected = cappedIds
        .map((id) => byId.get(id))
        .filter((r): r is NonNullable<typeof r> => r != null)
        .map((r) => ({
          id: r.id,
          content: r.content.length > 240 ? r.content.slice(0, 240) + '…' : r.content,
          type: r.type,
          topicId: r.chapter?.subjectId ?? null,
          difficulty: r.difficulty,
          levelId: r.levelId,
        }));
    }

    // Total count for the current filter — useful to show "356 câu phù hợp bộ lọc"
    // Only counted when there's no search (otherwise can be expensive on large tables;
    // search box already implies user is narrowing down).
    const total = trimmedSearch
      ? null
      : await this.prisma.question.count({ where });

    return { items, nextCursor, hasMore, total, selected };
  }

  async findOne(id: string) {
    const row = await this.prisma.question.findUnique({
      where: { id },
      include: questionInclude,
    });
    if (!row) throw new NotFoundException('Không tìm thấy câu hỏi');
    const lockedIds = await this.getLockedQuestionIds([id], new Date());
    const base = this.presentQuestion(row, lockedIds.has(id));
    const stats = await this.computeQuestionStats(id);
    return { ...base, ...stats };
  }

  async create(dto: CreateQuestionDto) {
    // �� Chapter là nguồn chân lý. topicId trở thành derived field.
    // Resolution priority:
    //   1. Có chapterId → derive subjectId từ chapter.subjectId (verify khớp topicId nếu cả 2)
    //   2. Chỉ có topicId → auto-assign vào default chapter của subject
    //   3. Không có gì → 400
    if (!dto.chapterId && !dto.topicId) {
      throw new BadRequestException('Phải có chapterId hoặc topicId');
    }

    let resolvedChapterId: string;
    let resolvedTopicId: string;

    if (dto.chapterId) {
      const chapter = await this.prisma.chapter.findUnique({
        where: { id: dto.chapterId },
        select: { id: true, subjectId: true },
      });
      if (!chapter) throw new BadRequestException('Chương không tồn tại');
      if (dto.topicId && chapter.subjectId !== dto.topicId) {
        throw new BadRequestException('Chương không thuộc môn học đã chọn (chapter.subjectId mismatch topicId)');
      }
      resolvedChapterId = chapter.id;
      resolvedTopicId = chapter.subjectId; // derive — single source of truth
    } else {
      // Chỉ có topicId — auto-fill default chapter
      const defaultChapter = await this.prisma.chapter.findFirst({
        where: { subjectId: dto.topicId!, isDefault: true },
        select: { id: true, subjectId: true },
      });
      if (!defaultChapter) {
        throw new BadRequestException(
          'Môn học chưa có chương mặc định. Liên hệ admin để chạy backfill.',
        );
      }
      resolvedChapterId = defaultChapter.id;
      resolvedTopicId = defaultChapter.subjectId;
    }

    // Verify subject tồn tại + lấy code để auto-gen sourceQuestionId
    const topic = await this.prisma.subject.findUnique({
      where: { id: resolvedTopicId },
      select: { id: true, code: true },
    });
    if (!topic) throw new NotFoundException('Không tìm thấy môn học');

    const trimmedSource = dto.sourceQuestionId?.trim() ? dto.sourceQuestionId.trim() : null;
    let autoPrefix: string | null = null;
    let sourceQuestionId: string | null = trimmedSource;

    if (!sourceQuestionId) {
      const tc = topic.code?.trim() ? normalizeTopicCodeForQuestionId(topic.code) : '';
      if (!tc) {
        throw new BadRequestException("Chủ đề chưa có mã (code). Gán mã chủ đề trước khi tạo câu hỏi để hệ thống tự sinh Question ID.");
      }
      autoPrefix = buildAutoSourceQuestionIdPrefix(tc, dto.type);
      const existing = await this.prisma.question.findMany({
        where: { sourceQuestionId: { startsWith: autoPrefix } },
        select: { sourceQuestionId: true },
      });
      try {
        sourceQuestionId = nextAutoSourceQuestionIdFromExisting(
          autoPrefix,
          existing.map((r) => r.sourceQuestionId),
        );
      } catch (err) {
        throw new BadRequestException(err instanceof Error ? err.message : "Không thể sinh Question ID");
      }
    }

    const { tagIds, options, correctAnswer, mediaUrls } = dto;
    const buildData = (sid: string | null): Prisma.QuestionCreateInput => ({
      // chapter là single source of truth; subject derive qua chapter.subject
      chapter: { connect: { id: resolvedChapterId } },
      type: dto.type,
      // PA-4: content có thể chứa rich HTML từ TipTap editor (math KaTeX,
      // bold/italic, list). Sanitize allowlist trước save.
      content: sanitizeRichHtml(dto.content),
      sourceQuestionId: sid,
      poolPath: dto.poolPath?.trim() ? dto.poolPath.trim() : null,
      difficulty: dto.difficulty,
      level: dto.levelId ? { connect: { id: dto.levelId } } : undefined,
      options: options === undefined ? undefined : (options as Prisma.InputJsonValue),
      correctAnswer:
        correctAnswer === undefined ? undefined : (correctAnswer as Prisma.InputJsonValue),
      sampleAnswer: dto.sampleAnswer,
      gradingRubric: (dto as unknown as Record<string, unknown>).gradingRubric
        ? ((dto as unknown as Record<string, unknown>).gradingRubric as Prisma.InputJsonValue)
        : undefined,
      // PA-4: explanation cũng rich text (gv viết lời giải có math).
      explanation: dto.explanation ? sanitizeRichHtml(dto.explanation) : dto.explanation,
      mediaUrls:
        mediaUrls !== undefined
          ? (mediaUrls as Prisma.InputJsonValue)
          : ([] as unknown as Prisma.InputJsonValue),
    });

    const maxAttempts = trimmedSource ? 1 : 24;
    let attempt = 0;
    let currentSid = sourceQuestionId;

    while (attempt < maxAttempts) {
      attempt += 1;
      try {
        const created = await this.prisma.question.create({
          data: {
            ...buildData(currentSid),
            questionTags: tagIds?.length
              ? {
                  create: tagIds.map((tagId) => ({
                    tag: { connect: { id: tagId } },
                  })),
                }
              : undefined,
          },
          include: questionInclude,
        });
        return this.presentQuestion(created, false);
      } catch (e) {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002' &&
          Array.isArray((e.meta as any)?.target) &&
          ((e.meta as any).target as string[]).includes('source_question_id')
        ) {
          if (trimmedSource) {
            throw new BadRequestException("Question ID (sourceQuestionId) đã tồn tại trong hệ thống — không được trùng");
          }
          if (!autoPrefix) throw e;
          const existing = await this.prisma.question.findMany({
            where: { sourceQuestionId: { startsWith: autoPrefix } },
            select: { sourceQuestionId: true },
          });
          try {
            currentSid = nextAutoSourceQuestionIdFromExisting(
              autoPrefix,
              existing.map((r) => r.sourceQuestionId),
            );
          } catch (err) {
            throw new BadRequestException(err instanceof Error ? err.message : "Không thể sinh Question ID");
          }
          continue;
        }
        throw e;
      }
    }

    throw new BadRequestException("Không thể cấp Question ID tự động sau nhiều lần thử. Vui lòng thử lại hoặc gửi sourceQuestionId thủ công.");
  }

  async update(id: string, dto: UpdateQuestionDto) {
    await this.findOne(id);
    await this.assertQuestionMutable(id);
    const { tagIds, options, correctAnswer, mediaUrls, topicId, chapterId, type, content, difficulty, sampleAnswer, explanation, levelId } =
      dto;
    const gradingRubric = (dto as unknown as Record<string, unknown>).gradingRubric;

    // Phase A — capture subjectId TRƯỚC khi update để biết có đổi không (qua chapter chain)
    const beforeRow = await this.prisma.question.findUnique({
      where: { id },
      select: { chapterId: true, chapter: { select: { subjectId: true } } },
    });
    const beforeSubjectId = beforeRow?.chapter?.subjectId ?? null;

    // �� Resolve topicId + chapterId. Chapter là nguồn chân lý.
    //   - Có chapterId → derive subjectId từ chapter
    //   - Chỉ có topicId (đổi subject) → switch sang default chapter của subject mới
    //   - Không có gì → giữ nguyên
    let resolvedChapterId: string | undefined;
    let resolvedTopicId: string | undefined;
    if (chapterId !== undefined) {
      const chapter = await this.prisma.chapter.findUnique({
        where: { id: chapterId },
        select: { id: true, subjectId: true },
      });
      if (!chapter) throw new BadRequestException('Chương không tồn tại');
      if (topicId && chapter.subjectId !== topicId) {
        throw new BadRequestException('Chương không thuộc môn học đã chọn (mismatch)');
      }
      resolvedChapterId = chapter.id;
      resolvedTopicId = chapter.subjectId;
    } else if (topicId !== undefined && topicId !== beforeSubjectId) {
      // Đổi subject → switch sang default chapter của subject mới
      const defaultChapter = await this.prisma.chapter.findFirst({
        where: { subjectId: topicId, isDefault: true },
        select: { id: true, subjectId: true },
      });
      if (!defaultChapter) {
        throw new BadRequestException('Môn học mới chưa có chương mặc định');
      }
      resolvedChapterId = defaultChapter.id;
      resolvedTopicId = defaultChapter.subjectId;
    }
    const willChangeTopic = resolvedTopicId != null && beforeSubjectId !== resolvedTopicId;

    const data: Prisma.QuestionUpdateInput = {
      type,
      // PA-4: sanitize rich HTML content khi admin update
      content: content === undefined ? undefined : sanitizeRichHtml(content),
      sourceQuestionId:
        dto.sourceQuestionId === undefined
          ? undefined
          : dto.sourceQuestionId?.trim()
            ? dto.sourceQuestionId.trim()
            : null,
      poolPath:
        dto.poolPath === undefined ? undefined : dto.poolPath?.trim() ? dto.poolPath.trim() : null,
      difficulty,
      sampleAnswer,
      // Phase 1 (Level axis): undefined = không đổi; null = bỏ gán Level; string = gán Level.
      level:
        levelId === undefined
          ? undefined
          : levelId === null
            ? { disconnect: true }
            : { connect: { id: levelId } },
      // PA-4: explanation cũng rich text. undefined = không đổi, string = sanitize.
      explanation: explanation === undefined ? undefined : sanitizeRichHtml(explanation),
      gradingRubric: gradingRubric === undefined ? undefined : (gradingRubric as Prisma.InputJsonValue),
      chapter: resolvedChapterId ? { connect: { id: resolvedChapterId } } : undefined,
      options: options === undefined ? undefined : (options as Prisma.InputJsonValue),
      correctAnswer:
        correctAnswer === undefined ? undefined : (correctAnswer as Prisma.InputJsonValue),
      mediaUrls:
        mediaUrls === undefined ? undefined : (mediaUrls as Prisma.InputJsonValue),
    };
    if (tagIds) {
      await this.prisma.questionTag.deleteMany({ where: { questionId: id } });
      await this.prisma.question.update({
        where: { id },
        data: {
          ...data,
          questionTags: {
            create: tagIds.map((tid) => ({ tag: { connect: { id: tid } } })),
          },
        },
      });
      if (willChangeTopic) {
        // Fire-and-forget — recompute mọi đề chứa câu này (direct + group)
        void this.examSubjectStats.recomputeForQuestion(id);
      }
      return this.findOne(id);
    }
    try {
      const updated = await this.prisma.question.update({
        where: { id },
        data,
        include: questionInclude,
      });
      if (willChangeTopic) {
        void this.examSubjectStats.recomputeForQuestion(id);
      }
      const locked = await this.getLockedQuestionIds([id], new Date());
      return this.presentQuestion(updated, locked.has(id));
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002' &&
        Array.isArray((e.meta as any)?.target) &&
        ((e.meta as any).target as string[]).includes('source_question_id')
      ) {
        throw new BadRequestException('Question ID (sourceQuestionId) đã tồn tại trong hệ thống — không được trùng');
      }
      throw e;
    }
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.assertQuestionMutable(id);
    return this.prisma.question.delete({ where: { id } });
  }

  /**
   * Phase 3 — Di chuyển câu hỏi sang Chapter khác.
   *
   * Side effects (atomic):
   *  1. Update question.chapterId = newChapterId
   *  2. Insert SystemLog row với action=QUESTION_MOVED + oldChapterId/newChapterId
   *
   * question.topic_id column đã DROP — subject derive qua chapter
   * chain. Khi chuyển sang chapter thuộc subject khác, subject auto-derive
   * theo chapter mới (không cần ghi sync nữa).
   */
  async moveChapter(questionId: string, newChapterId: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const question = await tx.question.findUnique({
        where: { id: questionId },
        select: { id: true, chapterId: true },
      });
      if (!question) throw new NotFoundException('Câu hỏi không tồn tại');

      const newChapter = await tx.chapter.findUnique({
        where: { id: newChapterId },
        select: { id: true, subjectId: true, status: true },
      });
      if (!newChapter) throw new NotFoundException('Chương đích không tồn tại');
      if (newChapter.status === 'ARCHIVED') {
        throw new BadRequestException('Không thể chuyển vào chương đã lưu trữ');
      }

      if (question.chapterId === newChapterId) {
        return { ok: true, unchanged: true };
      }

      const oldChapterId = question.chapterId;

      await tx.question.update({
        where: { id: questionId },
        data: {
          chapterId: newChapterId,
          // topicId column dropped — subject derive qua chapter.subject
        },
      });

      await tx.systemLog.create({
        data: {
          userId,
          action: 'QUESTION_MOVED',
          endpoint: `PATCH /api/questions/${questionId}/move-chapter`,
          payload: { questionId, oldChapterId, newChapterId } as Prisma.InputJsonValue,
        },
      });

      return { ok: true, oldChapterId, newChapterId };
    });
  }

  /**
   * Phase 3 — Bulk move nhiều câu hỏi sang cùng 1 chapter — atomic.
   * Audit log 1 row per question (để truy vết).
   */
  async bulkMoveChapter(questionIds: string[], targetChapterId: string, userId: string) {
    if (!questionIds?.length) {
      throw new BadRequestException('Danh sách câu hỏi rỗng');
    }
    if (questionIds.length > 500) {
      throw new BadRequestException('Tối đa 500 câu hỏi mỗi lần bulk move');
    }

    return this.prisma.$transaction(async (tx) => {
      const targetChapter = await tx.chapter.findUnique({
        where: { id: targetChapterId },
        select: { id: true, subjectId: true, status: true },
      });
      if (!targetChapter) throw new NotFoundException('Chương đích không tồn tại');
      if (targetChapter.status === 'ARCHIVED') {
        throw new BadRequestException('Không thể chuyển vào chương đã lưu trữ');
      }

      const existing = await tx.question.findMany({
        where: { id: { in: questionIds } },
        select: { id: true, chapterId: true },
      });
      const existingMap = new Map(existing.map((q) => [q.id, q.chapterId]));
      const missingIds = questionIds.filter((id) => !existingMap.has(id));
      if (missingIds.length) {
        throw new NotFoundException(`Không tìm thấy ${missingIds.length} câu hỏi`);
      }

      // Chỉ update những câu chưa nằm ở chapter đích (idempotent)
      const toUpdate = existing.filter((q) => q.chapterId !== targetChapterId);

      if (toUpdate.length === 0) {
        return { ok: true, moved: 0, total: questionIds.length };
      }

      await tx.question.updateMany({
        where: { id: { in: toUpdate.map((q) => q.id) } },
        data: {
          chapterId: targetChapterId,
          // topicId column dropped — subject derive qua chapter.subject
        },
      });

      await tx.systemLog.createMany({
        data: toUpdate.map((q) => ({
          userId,
          action: 'QUESTION_MOVED',
          endpoint: `POST /api/questions/bulk-move (${q.id})`,
        })),
      });

      return { ok: true, moved: toUpdate.length, total: questionIds.length };
    });
  }

  /**
   * Gán Level hàng loạt cho nhiều câu hỏi — cùng pattern atomic + audit log
   * với `bulkMoveChapter`.
   *
   * Vì sao cần: khách yêu cầu mỗi câu phân loại theo Nghiệp vụ + Loại hình +
   * Level. Kho hiện có hàng trăm câu chưa gán Level; sửa tay từng câu qua form
   * là không khả thi. `levelId = null` để GỠ Level (cho phép sửa sai).
   */
  async bulkAssignLevel(questionIds: string[], levelId: string | null, userId: string) {
    if (!questionIds?.length) {
      throw new BadRequestException('Danh sách câu hỏi rỗng');
    }
    if (questionIds.length > 500) {
      throw new BadRequestException('Tối đa 500 câu hỏi mỗi lần gán Level');
    }

    return this.prisma.$transaction(async (tx) => {
      if (levelId) {
        const level = await tx.level.findUnique({
          where: { id: levelId },
          select: { id: true, isActive: true },
        });
        if (!level) throw new NotFoundException('Level không tồn tại');
        if (!level.isActive) {
          throw new BadRequestException('Không thể gán Level đang tắt');
        }
      }

      const existing = await tx.question.findMany({
        where: { id: { in: questionIds } },
        select: { id: true, levelId: true },
      });
      const missing = questionIds.length - existing.length;
      if (missing > 0) {
        throw new NotFoundException(`Không tìm thấy ${missing} câu hỏi`);
      }

      // Idempotent — bỏ qua câu đã đúng Level đích.
      const toUpdate = existing.filter((q) => q.levelId !== levelId);
      if (toUpdate.length === 0) {
        return { ok: true, updated: 0, total: questionIds.length };
      }

      await tx.question.updateMany({
        where: { id: { in: toUpdate.map((q) => q.id) } },
        data: { levelId },
      });

      await tx.systemLog.createMany({
        data: toUpdate.map((q) => ({
          userId,
          action: 'QUESTION_LEVEL_ASSIGNED',
          endpoint: `POST /api/questions/bulk-level (${q.id} → ${levelId ?? 'null'})`,
        })),
      });

      return { ok: true, updated: toUpdate.length, total: questionIds.length };
    });
  }

  /**
   * Liệt kê đề đang dùng câu hỏi này:
   *   - STATIC sections: ExamQuestion(questionId)
   *   - RANDOM_CURATED candidates: cùng table — ExamQuestion(questionId)
   *   - RANDOM_SUBJECT: không cố định trước, không count tại đây
   *
   * Phase X — pool group member path retired (legacy_pool 'via' tag dropped).
   *
   * Trả về list đề có ID + title + status + section info — admin xem để
   * đánh giá rủi ro tái sử dụng (chống lộ đề).
   */
  async findUsages(questionId: string) {
    await this.findOne(questionId);

    const directSlots = await this.prisma.examQuestion.findMany({
      where: { questionId },
      select: {
        examId: true,
        exam: { select: { id: true, title: true, status: true, type: true } },
        section: { select: { id: true, title: true, mode: true } },
      },
    });

    type Usage = {
      examId: string;
      examTitle: string;
      examStatus: string;
      examType: string;
      sectionId: string;
      sectionTitle: string;
      sectionMode: string;
    };
    const usagesMap = new Map<string, Usage>();
    for (const s of directSlots) {
      const key = `${s.examId}:${s.section.id}`;
      if (!usagesMap.has(key)) {
        usagesMap.set(key, {
          examId: s.exam.id,
          examTitle: s.exam.title,
          examStatus: s.exam.status,
          examType: s.exam.type,
          sectionId: s.section.id,
          sectionTitle: s.section.title,
          sectionMode: s.section.mode,
        });
      }
    }

    const usages = Array.from(usagesMap.values());
    // Categorize by status để admin nhanh chóng filter
    const stats = {
      total: usages.length,
      published: usages.filter((u) => u.examStatus === 'PUBLISHED').length,
      draft: usages.filter((u) => u.examStatus === 'DRAFT').length,
      archived: usages.filter((u) => u.examStatus === 'ARCHIVED').length,
    };
    return { stats, usages };
  }

  async findDuplicates(params: {
    topicId?: string;
    mode?: 'id' | 'fingerprint' | 'fuzzy' | 'all';
    threshold?: number;
    maxN?: number;
    maxPairs?: number;
  }) {
    const mode = params.mode ?? 'all';
    const threshold = clamp01(params.threshold ?? 0.85);
    const maxN = Math.max(50, Math.min(params.maxN ?? 500, 3000));
    const maxPairs = Math.max(50, Math.min(params.maxPairs ?? 250, 2000));

    const where: Prisma.QuestionWhereInput = params.topicId
      ? { chapter: { subjectId: params.topicId } }
      : {};

    const byId =
      mode === 'id' || mode === 'all'
        ? await this.prisma.question.groupBy({
            by: ['sourceQuestionId'],
            where: { ...where, sourceQuestionId: { not: null } },
            _count: { _all: true },
            having: { sourceQuestionId: { _count: { gt: 1 } } },
          })
        : [];

    const duplicateById =
      mode === 'id' || mode === 'all'
        ? await (async () => {
            const ids = byId.map((x) => x.sourceQuestionId).filter((x): x is string => !!x);
            if (!ids.length) return [];
            const items = await this.prisma.question.findMany({
              where: { ...where, sourceQuestionId: { in: ids } },
              select: { id: true, sourceQuestionId: true, content: true, createdAt: true },
              orderBy: [{ sourceQuestionId: 'asc' }, { createdAt: 'asc' }],
            });
            const map: Record<string, { id: string; preview: string; createdAt: string }[]> = {};
            for (const it of items) {
              const sid = it.sourceQuestionId || '';
              if (!sid) continue;
              (map[sid] ||= []).push({
                id: it.id,
                preview: normalizeQuestionText(it.content).slice(0, 160),
                createdAt: it.createdAt.toISOString(),
              });
            }
            return byId
              .map((g) => ({
                sourceQuestionId: g.sourceQuestionId,
                count: g._count._all,
                items: g.sourceQuestionId ? map[g.sourceQuestionId] || [] : [],
              }))
              .sort((a, b) => (b.count || 0) - (a.count || 0));
          })()
        : [];

    // Lấy dataset để fingerprint/fuzzy.
    const needContent = mode === 'fingerprint' || mode === 'fuzzy' || mode === 'all';
    const rows = needContent
      ? await this.prisma.question.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: maxN + 1,
          select: {
            id: true,
            chapter: { select: { subjectId: true } },
            sourceQuestionId: true,
            content: true,
            options: true,
            correctAnswer: true,
            createdAt: true,
          },
        })
      : [];

    const truncated = needContent ? rows.length > maxN : false;
    const data = needContent ? rows.slice(0, maxN) : [];

    const fingerprints: Record<string, string> = {};
    const byFp: Record<
      string,
      { id: string; sourceQuestionId: string | null; preview: string; createdAt: string }[]
    > = {};

    if (mode === 'fingerprint' || mode === 'all') {
      for (const r of data) {
        const fp = fingerprintQuestion(r.content, r.options);
        fingerprints[r.id] = fp;
        const preview = normalizeQuestionText(r.content).slice(0, 160);
        (byFp[fp] ||= []).push({
          id: r.id,
          sourceQuestionId: r.sourceQuestionId ?? null,
          preview,
          createdAt: r.createdAt.toISOString(),
        });
      }
    }

    const duplicateByFingerprint =
      mode === 'fingerprint' || mode === 'all'
        ? Object.entries(byFp)
            .filter(([, items]) => items.length > 1)
            .map(([fingerprint, items]) => ({ fingerprint, count: items.length, items }))
        : [];

    const fuzzyPairs: {
      a: { id: string; sourceQuestionId: string | null; preview: string };
      b: { id: string; sourceQuestionId: string | null; preview: string };
      similarity: number;
    }[] = [];

    if (mode === 'fuzzy' || mode === 'all') {
      // Candidate generation: bucket theo prefix 2 ký tự + length band.
      const norm = data.map((r) => ({
        id: r.id,
        sourceQuestionId: r.sourceQuestionId ?? null,
        text: buildFuzzyText(r.content, r.options, r.correctAnswer),
        preview: normalizeQuestionText(r.content),
      }));
      const grams = new Map<string, Set<string>>();
      const buckets = new Map<string, string[]>();

      for (const r of norm) {
        // Bucket theo prefix nội dung để giảm số cặp; dùng preview (content-only) cho ổn định.
        const key = (r.preview.slice(0, 2) || '__') + `:${Math.floor(r.preview.length / 40)}`;
        (buckets.get(key) || buckets.set(key, []).get(key)!).push(r.id);
        grams.set(r.id, trigrams(r.text));
      }

      const seen = new Set<string>();
      // CQ-5: pre-index norm theo id để addPair lookup O(1) thay vì O(N).
      // Nested bucket loop có thể gọi addPair tới maxPairs lần → O(N) find()
      // nhân trong loop tạo O(N²) overhead trên admin tool.
      const normById = new Map(norm.map((r) => [r.id, r]));
      const addPair = (aId: string, bId: string, sim: number) => {
        const k = aId < bId ? `${aId}:${bId}` : `${bId}:${aId}`;
        if (seen.has(k)) return;
        seen.add(k);
        const aRow = normById.get(aId)!;
        const bRow = normById.get(bId)!;
        fuzzyPairs.push({
          a: { id: aId, sourceQuestionId: aRow.sourceQuestionId, preview: aRow.preview.slice(0, 160) },
          b: { id: bId, sourceQuestionId: bRow.sourceQuestionId, preview: bRow.preview.slice(0, 160) },
          similarity: sim,
        });
      };

      for (const ids of buckets.values()) {
        for (let i = 0; i < ids.length; i++) {
          for (let j = i + 1; j < ids.length; j++) {
            if (fuzzyPairs.length >= maxPairs) break;
            const a = ids[i];
            const b = ids[j];
            const s = jaccard(grams.get(a)!, grams.get(b)!);
            if (s >= threshold) addPair(a, b, s);
          }
          if (fuzzyPairs.length >= maxPairs) break;
        }
        if (fuzzyPairs.length >= maxPairs) break;
      }

      fuzzyPairs.sort((x, y) => y.similarity - x.similarity);
    }

    return {
      meta: {
        mode,
        topicId: params.topicId ?? null,
        threshold,
        scanned: data.length,
        truncated,
        maxN,
        maxPairs,
      },
      duplicateById,
      duplicateByFingerprint,
      fuzzyPairs,
    };
  }
}
