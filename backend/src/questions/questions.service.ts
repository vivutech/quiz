import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, Prisma, QuestionDifficulty } from '@prisma/client';
import { ExamTopicStatsService } from '../exams/exam-topic-stats.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateQuestionDto } from './dto/create-question.dto';
import { UpdateQuestionDto } from './dto/update-question.dto';
import { buildFuzzyText, clamp01, fingerprintQuestion, jaccard, normalizeQuestionText, trigrams } from './duplicates.util';
import {
  buildAutoSourceQuestionIdPrefix,
  nextAutoSourceQuestionIdFromExisting,
  normalizeTopicCodeForQuestionId,
} from './source-question-id.util';

const questionInclude = {
  topic: { include: { category: { select: { id: true, name: true } } } },
  questionTags: { include: { tag: true } },
  _count: {
    select: {
      examQuestions: true,
      examQuestionGroupMembers: true,
    },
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
    private readonly examTopicStats: ExamTopicStatsService,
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
    const directExamCount = Number(row?._count?.examQuestions || 0);
    const groupExamCount = Number(row?._count?.examQuestionGroupMembers || 0);
    const assignmentCount = directExamCount + groupExamCount;
    return {
      ...row,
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

    const direct = await this.prisma.examQuestion.findMany({
      where: {
        questionId: { in: questionIds },
        exam: windowWhere,
      },
      select: { questionId: true },
    });

    const group = await this.prisma.examQuestionGroupMember.findMany({
      where: {
        questionId: { in: questionIds },
        group: {
          section: {
            exam: windowWhere,
          },
        },
      },
      select: { questionId: true },
    });

    const set = new Set<string>();
    for (const r of direct) if (r.questionId) set.add(r.questionId);
    for (const r of group) if (r.questionId) set.add(r.questionId);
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
        _count: {
          select: {
            examQuestions: true,
            examQuestionGroupMembers: true,
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Không tìm thấy câu hỏi');
    const assignmentCount = Number(row._count.examQuestions || 0) + Number(row._count.examQuestionGroupMembers || 0);
    if (assignmentCount > 0) {
      const locked = await this.getLockedQuestionIds([id], new Date());
      if (locked.has(id)) {
        throw new BadRequestException('Câu hỏi đang được dùng trong đề và đề đang trong thời gian làm bài, không thể cập nhật hoặc xóa');
      }
    }
  }

  findAll(topicId?: string) {
    return this.prisma
      .question.findMany({
      where: topicId ? { topicId } : undefined,
      orderBy: { createdAt: 'desc' },
      include: questionInclude,
    })
      .then(async (rows) => {
        const ids = rows.map((r) => r.id);
        const lockedIds = await this.getLockedQuestionIds(ids, new Date());
        return rows.map((row) => this.presentQuestion(row, lockedIds.has(row.id)));
      });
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
    const topic = await this.prisma.topic.findFirst({
      where: { id: dto.topicId },
      select: { id: true, code: true },
    });
    if (!topic) throw new NotFoundException("Không tìm thấy chủ đề");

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
      topic: { connect: { id: dto.topicId } },
      type: dto.type,
      content: dto.content,
      sourceQuestionId: sid,
      poolPath: dto.poolPath?.trim() ? dto.poolPath.trim() : null,
      difficulty: dto.difficulty,
      options: options === undefined ? undefined : (options as Prisma.InputJsonValue),
      correctAnswer:
        correctAnswer === undefined ? undefined : (correctAnswer as Prisma.InputJsonValue),
      sampleAnswer: dto.sampleAnswer,
      explanation: dto.explanation,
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
    const { tagIds, options, correctAnswer, mediaUrls, topicId, type, content, difficulty, sampleAnswer, explanation } =
      dto;

    // Phase A — capture topicId TRƯỚC khi update để biết có đổi không
    const beforeTopic = await this.prisma.question.findUnique({
      where: { id },
      select: { topicId: true },
    });
    const willChangeTopic = topicId != null && beforeTopic?.topicId !== topicId;

    const data: Prisma.QuestionUpdateInput = {
      type,
      content,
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
      explanation,
      topic: topicId ? { connect: { id: topicId } } : undefined,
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
        void this.examTopicStats.recomputeForQuestion(id);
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
        void this.examTopicStats.recomputeForQuestion(id);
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

    const where: Prisma.QuestionWhereInput = params.topicId ? { topicId: params.topicId } : {};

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
            topicId: true,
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
      const addPair = (aId: string, bId: string, sim: number) => {
        const k = aId < bId ? `${aId}:${bId}` : `${bId}:${aId}`;
        if (seen.has(k)) return;
        seen.add(k);
        const aRow = norm.find((x) => x.id === aId)!;
        const bRow = norm.find((x) => x.id === bId)!;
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
