import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { availabilityErrorMessage, userCanAccessExamByCourses, userCanAccessExamByLevels } from '../common/utils/exam-access.util';
import { answerMatches, localDayKey, shuffle } from '../common/utils/quiz-grading.util';
import { sanitizeAnswersState, sanitizeRichHtml, sanitizeStudentAnswer } from '../common/utils/sanitize-rich-html.util';
import {
  ExamAttemptStatus,
  ExamStatus,
  ExamType,
  Prisma,
  Question,
  QuestionType,
  UserRole,
} from '@prisma/client';
// Phase X — parseMatrixRows / matrix-config util retired with isDynamic.
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { LearningProfileService } from '../learning-profile/learning-profile.service';
import { ExamCompositionService } from '../exams/exam-composition.service';
import { AiGradingService } from '../ai-grading/ai-grading.service';
import { LevelsService } from '../levels/levels.service';
import { LevelAssessmentService } from '../level-assessment/level-assessment.service';
import type { GradeDetailItemDto } from './dto/grade-attempt.dto';

const AUTO_TYPES: QuestionType[] = [
  'SINGLE_CHOICE',
  'MULTI_CHOICE',
  'LISTENING_MC',
  'READING_MC',
  'ERROR_IDENTIFICATION',
  'OFFICE_TASK',
];

function buildSnapshot(q: Question): Prisma.InputJsonValue {
  return {
    type: q.type,
    content: q.content,
    mediaUrls: q.mediaUrls,
    options: q.options,
    correctAnswer: q.correctAnswer,
    // AI grading fields — snapshot so grading works even if question is later edited
    sampleAnswer: q.sampleAnswer ?? null,
    gradingRubric: (q as unknown as { gradingRubric?: unknown }).gradingRubric ?? null,
  } as unknown as Prisma.InputJsonValue;
}

/**
 * Phase 6 — Anti-cheat: option shuffle.
 *
 * Tạo permutation cho options A/B/C/D nếu câu hỏi có shuffleOptions=true
 * VÀ thuộc loại có options (SINGLE_CHOICE / MULTI_CHOICE / LISTENING_MC ...).
 *
 * Trả về:
 *   null    → không shuffle (bỏ qua, giữ thứ tự gốc)
 *   number[] → permutation; displayed[i] = original[order[i]]
 *
 * NOTE: Lưu trên `ExamAttemptQuestion.optionOrder`. FE đọc đó để render
 * options đã shuffle. Snapshot.options + correctAnswer KHÔNG đổi (giữ
 * nguyên thứ tự gốc) → grading vẫn hoạt động đúng vì FE map answer back
 * trước khi submit (hoặc backend map qua util).
 */
function buildOptionOrder(q: Question): number[] | null {
  if (!q.shuffleOptions) return null;
  const opts = q.options;
  if (!Array.isArray(opts) || opts.length < 2) return null;
  // Fisher-Yates trên indices [0..n-1]
  const n = opts.length;
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  // Identity check — nếu hoán vị ra trùng thứ tự gốc thì đảo 2 phần tử đầu
  // (tránh trường hợp shuffle "không shuffle gì" trên câu chỉ 2 option).
  const isIdentity = order.every((v, i) => v === i);
  if (isIdentity && n >= 2) {
    [order[0], order[1]] = [order[1], order[0]];
  }
  return order;
}

function stripSnapshotForStudent(snap: unknown): unknown {
  if (!snap || typeof snap !== 'object') return snap;
  const o = { ...(snap as Record<string, unknown>) };
  delete o.correctAnswer;
  // AI grading fields — NEVER expose to students; reveal would let them
  // see the expected answer / rubric and compromise grading integrity.
  delete o.sampleAnswer;
  delete o.gradingRubric;
  return o;
}

@Injectable()
export class ExamAttemptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly learning: LearningProfileService,
    private readonly notifications: NotificationsService,
    /**
     * Exam Composition Redesign — sample câu hỏi cho section mode
     * RANDOM_SUBJECT / RANDOM_CURATED khi học viên start attempt.
     * STATIC sections vẫn dùng slot-walk cũ (backward compatible).
     */
    private readonly examComposition: ExamCompositionService,
    /**
     * AI auto-grading — gọi sau khi nộp bài nếu Exam.aiAutoGradeEssay = true.
     * Service tự đọc cấu hình từ AppSetting (provider mặc định + API key)
     * và chấm các câu ESSAY dựa trên sampleAnswer + gradingRubric.
     */
    private readonly aiGrading: AiGradingService,
    /** Phase 2 (Level axis) — resolve Level hiện tại của user trong course để gate ExamLevelScope. */
    private readonly levels: LevelsService,
    /** Phase 3 (Level axis) — áp dụng kết quả đề LEVEL_ASSESSMENT khi attempt COMPLETED. */
    private readonly levelAssessment: LevelAssessmentService,
  ) {}

  private async recomputeTagMasteryForAttempt(attemptId: string) {
    const rows = await this.prisma.questionTag.findMany({
      where: { question: { attemptDetails: { some: { attemptId } } } },
      select: { tagId: true },
    });
    const tagIds = [...new Set(rows.map((r) => r.tagId))];
    if (!tagIds.length) return;
    const att = await this.prisma.examAttempt.findUnique({ where: { id: attemptId }, select: { userId: true } });
    if (!att) return;
    await this.learning.recomputeUserTagMastery(att.userId, tagIds);
  }

  /** Thống kê tỉ lệ học sinh đã tham gia ít nhất 1 lượt thi. */
  async statsParticipation() {
    const [studentsTotal, attemptsTotal, attemptedUsers] = await Promise.all([
      this.prisma.user.count({ where: { role: UserRole.STUDENT } }),
      this.prisma.examAttempt.count(),
      this.prisma.examAttempt.groupBy({ by: ['userId'], _count: { _all: true } }),
    ]);
    const studentsAttempted = attemptedUsers.length;
    return {
      studentsTotal,
      studentsAttempted,
      studentsNotAttempted: Math.max(0, studentsTotal - studentsAttempted),
      attemptsTotal,
    };
  }

  async listMine(userId: string) {
    return this.prisma.examAttempt.findMany({
      where: { userId },
      orderBy: { startTime: 'desc' },
      // include isPreview so the UI can render a "Preview" badge.
      // Prisma includes the field by default since it's a scalar on the model.
      include: {
        exam: { select: { id: true, title: true, status: true, timeLimitMins: true } },
        courseAtAttempt: { select: { id: true, name: true } },
      },
    });
  }

  /**
   * Phân tích "Kết quả học tập" — tổng hợp theo user cho trang /learn/results.
   * Một endpoint duy nhất trả về toàn bộ dữ liệu cần cho dashboard phân tích.
   *
   * Trả về:
   *  - overview: tổng lượt, điểm TB, thời gian học, streak
   *  - trend: 30 ngày gần nhất (attempts/day + avg score)
   *  - byCategory / byTopic / byDifficulty: aggregation độ chính xác
   *  - recentExams: 5 lượt COMPLETED gần nhất (điểm + maxScore)
   */
  async getResultsSummary(userId: string) {
    // 1. Lấy tất cả lượt của user (không quá nhiều vì mỗi user chỉ có vài chục lượt)
    //    Loại lượt PREVIEW của giáo viên — không tính vào thống kê.
    const attempts = await this.prisma.examAttempt.findMany({
      where: { userId, isPreview: false },
      orderBy: { startTime: 'desc' },
      select: {
        id: true,
        examId: true,
        status: true,
        totalScore: true,
        startTime: true,
        endTime: true,
      },
    });

    const completed = attempts.filter((a) => a.status === ExamAttemptStatus.COMPLETED);
    const pendingGrading = attempts.filter((a) => a.status === ExamAttemptStatus.PENDING_GRADING);
    const inProgress = attempts.filter((a) => a.status === ExamAttemptStatus.IN_PROGRESS);

    // ── Overview ─────────────────────────────────────────────
    const totalScoreSum = completed.reduce(
      (s, a) => s + (a.totalScore ? Number(a.totalScore) : 0),
      0,
    );
    const avgScore = completed.length > 0 ? totalScoreSum / completed.length : 0;
    const highestScore = completed.reduce(
      (m, a) => Math.max(m, a.totalScore ? Number(a.totalScore) : 0),
      0,
    );
    const totalTimeSpentMins = attempts.reduce((s, a) => {
      if (!a.startTime || !a.endTime) return s;
      return s + Math.max(0, (a.endTime.getTime() - a.startTime.getTime()) / 60000);
    }, 0);

    // Streak: số ngày liên tiếp có ít nhất 1 attempt (tính đến hôm nay).
    // Use LOCAL timezone (Asia/Ho_Chi_Minh on this server) so the day
    // boundary matches todayDateOnly() in daily-quests/quick-test. Mixing
    // UTC keys here with local keys elsewhere caused the streak count to
    // disagree with /daily-quest near midnight (UTC+7 offset).
    const dayKeys = new Set(
      attempts
        .filter((a) => a.startTime)
        .map((a) => localDayKey(a.startTime!)),
    );
    let streak = 0;
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    // Nếu hôm nay không có → kiểm tra hôm qua. Không có ngày nào → streak 0.
    // Chấp nhận đếm từ hôm nay hoặc hôm qua trở về.
    if (!dayKeys.has(localDayKey(cursor))) {
      cursor.setDate(cursor.getDate() - 1);
    }
    while (dayKeys.has(localDayKey(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    }

    // ── Trend 30 ngày ───────────────────────────────────────
    const trendStart = new Date();
    trendStart.setHours(0, 0, 0, 0);
    trendStart.setDate(trendStart.getDate() - 29);

    const dailyMap = new Map<string, { attempts: number; scoreSum: number; scored: number }>();
    for (let i = 0; i < 30; i++) {
      const d = new Date(trendStart);
      d.setDate(d.getDate() + i);
      dailyMap.set(localDayKey(d), { attempts: 0, scoreSum: 0, scored: 0 });
    }
    for (const a of attempts) {
      if (!a.startTime) continue;
      const key = localDayKey(a.startTime);
      const bucket = dailyMap.get(key);
      if (!bucket) continue; // ngoài 30 ngày
      bucket.attempts++;
      if (a.status === ExamAttemptStatus.COMPLETED && a.totalScore) {
        bucket.scoreSum += Number(a.totalScore);
        bucket.scored++;
      }
    }
    const trendDaily = Array.from(dailyMap.entries()).map(([date, v]) => ({
      date,
      attempts: v.attempts,
      avgScore: v.scored > 0 ? Number((v.scoreSum / v.scored).toFixed(2)) : null,
    }));

    // ── By Topic / Category / Difficulty ───────────────────
    // CQ-2: SQL GROUP BY thay vì load full attemptDetails với deep nested join.
    // Trước: 1 row/attempt_detail (MB payload với active user) → bucket in-memory.
    // Sau: 2 query aggregate (1 by subject+category, 1 by difficulty) — Postgres làm.
    const completedIds = completed.map((a) => a.id);

    type SubjectAggRow = {
      subject_id: string;
      subject_name: string;
      category_id: string | null;
      category_name: string | null;
      total: number;
      correct: number;
    };
    type DiffAggRow = {
      difficulty: 'EASY' | 'MEDIUM' | 'HARD';
      total: number;
      correct: number;
    };
    const [subjectAgg, diffAgg] = completedIds.length
      ? await Promise.all([
          this.prisma.$queryRaw<SubjectAggRow[]>`
            select
              t.id as subject_id,
              t.name as subject_name,
              c.id as category_id,
              c.name as category_name,
              count(*)::int as total,
              count(*) filter (where ad.is_correct = true)::int as correct
            from attempt_details ad
            join questions q on q.id = ad.question_id
            -- derive subject via chapter chain
            join chapters ch on ch.id = q.chapter_id
            join topics t on t.id = ch.subject_id
            left join categories c on c.id = t.category_id
            where ad.attempt_id = ANY(${completedIds}::uuid[])
              and ad.is_correct is not null
            group by t.id, t.name, c.id, c.name
          `,
          this.prisma.$queryRaw<DiffAggRow[]>`
            select
              q.difficulty::text as difficulty,
              count(*)::int as total,
              count(*) filter (where ad.is_correct = true)::int as correct
            from attempt_details ad
            join questions q on q.id = ad.question_id
            where ad.attempt_id = ANY(${completedIds}::uuid[])
              and ad.is_correct is not null
            group by q.difficulty
          `,
        ])
      : [[] as SubjectAggRow[], [] as DiffAggRow[]];

    // Build topicBucket + categoryBucket. Category aggregation gộp các subject
    // cùng category_id; `_uncategorized` collect subjects với category null.
    type Bucket = { total: number; correct: number };
    const topicBucket = new Map<string, Bucket & { name: string; categoryName: string }>();
    const categoryBucket = new Map<string, Bucket & { name: string }>();

    for (const row of subjectAgg) {
      const total = Number(row.total);
      const correct = Number(row.correct);
      topicBucket.set(row.subject_id, {
        total,
        correct,
        name: row.subject_name,
        categoryName: row.category_name ?? '—',
      });
      const cKey = row.category_id ?? '_uncategorized';
      const cName = row.category_name ?? 'Chưa phân loại';
      const cExisting = categoryBucket.get(cKey);
      if (cExisting) {
        cExisting.total += total;
        cExisting.correct += correct;
      } else {
        categoryBucket.set(cKey, { total, correct, name: cName });
      }
    }

    const diffBucket: Record<'EASY' | 'MEDIUM' | 'HARD', Bucket> = {
      EASY: { total: 0, correct: 0 },
      MEDIUM: { total: 0, correct: 0 },
      HARD: { total: 0, correct: 0 },
    };
    for (const row of diffAgg) {
      if (row.difficulty in diffBucket) {
        diffBucket[row.difficulty].total = Number(row.total);
        diffBucket[row.difficulty].correct = Number(row.correct);
      }
    }

    const byTopic = Array.from(topicBucket.entries())
      .map(([topicId, v]) => ({
        topicId,
        topicName: v.name,
        categoryName: v.categoryName,
        totalQuestions: v.total,
        correctCount: v.correct,
        accuracy: v.total > 0 ? Number(((v.correct / v.total) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => a.accuracy - b.accuracy); // yếu nhất lên đầu

    const byCategory = Array.from(categoryBucket.entries()).map(([categoryId, v]) => ({
      categoryId,
      categoryName: v.name,
      totalQuestions: v.total,
      correctCount: v.correct,
      accuracy: v.total > 0 ? Number(((v.correct / v.total) * 100).toFixed(1)) : 0,
    }));

    const byDifficulty = {
      EASY: {
        total: diffBucket.EASY.total,
        correct: diffBucket.EASY.correct,
        accuracy:
          diffBucket.EASY.total > 0
            ? Number(((diffBucket.EASY.correct / diffBucket.EASY.total) * 100).toFixed(1))
            : 0,
      },
      MEDIUM: {
        total: diffBucket.MEDIUM.total,
        correct: diffBucket.MEDIUM.correct,
        accuracy:
          diffBucket.MEDIUM.total > 0
            ? Number(((diffBucket.MEDIUM.correct / diffBucket.MEDIUM.total) * 100).toFixed(1))
            : 0,
      },
      HARD: {
        total: diffBucket.HARD.total,
        correct: diffBucket.HARD.correct,
        accuracy:
          diffBucket.HARD.total > 0
            ? Number(((diffBucket.HARD.correct / diffBucket.HARD.total) * 100).toFixed(1))
            : 0,
      },
    };

    // ── Recent completed exams (5 lượt) ────────────────────
    const recentCompleted = completed.slice(0, 5);
    const recentExamIds = recentCompleted.map((a) => a.examId);
    // maxScore = sum(points) của examQuestions
    const examsWithMax = recentExamIds.length
      ? await this.prisma.exam.findMany({
          where: { id: { in: recentExamIds } },
          select: {
            id: true,
            title: true,
            examQuestions: { select: { points: true } },
          },
        })
      : [];
    const examMaxMap = new Map<string, { title: string; maxScore: number }>();
    for (const e of examsWithMax) {
      const ms = e.examQuestions.reduce((s, q) => s + (q.points ? Number(q.points) : 0), 0);
      examMaxMap.set(e.id, { title: e.title, maxScore: ms });
    }
    const recentExams = recentCompleted.map((a) => {
      const meta = examMaxMap.get(a.examId);
      return {
        attemptId: a.id,
        examId: a.examId,
        examTitle: meta?.title ?? '—',
        totalScore: a.totalScore ? Number(a.totalScore) : 0,
        maxScore: meta?.maxScore ?? 0,
        status: a.status,
        completedAt: a.endTime?.toISOString() ?? null,
      };
    });

    return {
      overview: {
        totalAttempts: attempts.length,
        completedAttempts: completed.length,
        pendingGradingAttempts: pendingGrading.length,
        inProgressAttempts: inProgress.length,
        avgScore: Number(avgScore.toFixed(2)),
        highestScore: Number(highestScore.toFixed(2)),
        totalTimeSpentMins: Math.round(totalTimeSpentMins),
        currentStreakDays: streak,
      },
      trend: { daily: trendDaily },
      byCategory,
      byTopic,
      byDifficulty,
      recentExams,
    };
  }

  /** Giáo viên / admin: lượt thi theo đề */
  async listByExam(examId: string) {
    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId },
      orderBy: { startTime: 'desc' },
      include: {
        user: { select: { id: true, email: true, fullName: true, role: true } },
        courseAtAttempt: { select: { id: true, name: true } },
      },
    });

    const attemptIds = attempts.map((a) => a.id);
    if (!attemptIds.length) return attempts;

    const grouped = await this.prisma.attemptDetail.groupBy({
      by: ['attemptId', 'isCorrect'],
      where: { attemptId: { in: attemptIds } },
      _count: { _all: true },
    });

    const byAttempt = new Map<
      string,
      { totalCount: number; gradedCount: number; correctCount: number; correctRate: number | null }
    >();

    for (const g of grouped) {
      const key = g.attemptId;
      const cur =
        byAttempt.get(key) ??
        ({
          totalCount: 0,
          gradedCount: 0,
          correctCount: 0,
          correctRate: null,
        } as {
          totalCount: number;
          gradedCount: number;
          correctCount: number;
          correctRate: number | null;
        });

      const count = Number(g._count?._all ?? 0);
      cur.totalCount += count;

      if (g.isCorrect !== null && g.isCorrect !== undefined) {
        cur.gradedCount += count;
        if (g.isCorrect === true) cur.correctCount += count;
      }

      cur.correctRate = cur.gradedCount > 0 ? cur.correctCount / cur.gradedCount : null;
      byAttempt.set(key, cur);
    }

    return attempts.map((a) => {
      const s = byAttempt.get(a.id);
      return {
        ...a,
        usageCount: s?.totalCount ?? 0,
        gradedCount: s?.gradedCount ?? 0,
        correctCount: s?.correctCount ?? 0,
        correctRate: s?.correctRate ?? null,
      };
    });
  }

  /**
   * Lượt chờ chấm tay (tự luận / office task, …).
   *
   * CHỈ trả về bài THI THẬT (MOCK / CONTEST). Bài ÔN LUYỆN (PRACTICE /
   * USER_CUSTOM) do AI tự chấm theo rubric — KHÔNG cần giáo viên duyệt, nên
   * không xuất hiện trong hàng chờ chấm dù vì lý do nào đó còn ở PENDING_GRADING
   * (vd AI thiếu rubric, provider lỗi, hoặc đề ôn luyện không bật auto-grade).
   * Theo dõi bài ôn luyện ở trang /dashboard/practice-reviews.
   */
  async listPendingGrading() {
    return this.prisma.examAttempt.findMany({
      where: {
        status: ExamAttemptStatus.PENDING_GRADING,
        isPreview: false,
        exam: { type: { in: [ExamType.MOCK, ExamType.CONTEST] } },
      },
      orderBy: { endTime: 'desc' },
      include: {
        exam: { select: { id: true, title: true } },
        user: { select: { id: true, email: true, fullName: true } },
      },
    });
  }

  /**
   * Save teacher's overall feedback without finalizing grading.
   * Allowed in any state — teacher can leave feedback even if attempt is still
   * PENDING_GRADING (e.g., partial grading session) or already COMPLETED.
   */
  async saveTeacherFeedback(attemptId: string, feedback: string) {
    // PA-1: feedback có thể chứa HTML từ rich editor (giáo viên gõ công thức,
    // bold/italic). Sanitize trước khi save để không lưu script.
    const sanitized = sanitizeRichHtml(feedback);
    await this.prisma.examAttempt.update({
      where: { id: attemptId },
      data: { teacherFeedback: sanitized },
    });
    return { ok: true };
  }

  async gradeAttempt(
    attemptId: string,
    details: GradeDetailItemDto[],
    graderId: string,
    teacherFeedback?: string,
  ) {
    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: { attemptDetails: true },
    });
    if (!att) throw new NotFoundException('Không tìm thấy lượt thi');
    // Cho phép chấm cả PENDING_GRADING (lần đầu) lẫn COMPLETED (regrade —
    // chỉ giáo viên/admin sử dụng). Các trạng thái khác từ chối.
    const isFirstGrade = att.status === ExamAttemptStatus.PENDING_GRADING;
    const isRegrade = att.status === ExamAttemptStatus.COMPLETED;
    if (!isFirstGrade && !isRegrade) {
      throw new BadRequestException(
        'Chỉ chấm khi trạng thái PENDING_GRADING hoặc đã COMPLETED (chấm lại).',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      for (const d of details) {
        const row = att.attemptDetails.find((x) => x.id === d.id);
        if (!row) {
          throw new BadRequestException(`Chi tiết ${d.id} không thuộc lượt này`);
        }
        // PA-1: teacherComment có thể chứa rich HTML (gv gõ math, format).
        // Sanitize trước save. null hoặc undefined → giữ null.
        const safeComment =
          d.teacherComment !== undefined && d.teacherComment !== null
            ? sanitizeRichHtml(d.teacherComment)
            : null;
        await tx.attemptDetail.update({
          where: { id: d.id },
          data: {
            scoreEarned: new Prisma.Decimal(d.scoreEarned),
            teacherComment: safeComment,
          },
        });
      }
      const all = await tx.attemptDetail.findMany({ where: { attemptId } });
      let total = new Prisma.Decimal(0);
      for (const row of all) {
        if (row.scoreEarned != null) {
          total = total.add(row.scoreEarned);
        }
      }
      await tx.examAttempt.update({
        where: { id: attemptId },
        data: {
          status: ExamAttemptStatus.COMPLETED,
          totalScore: total,
          gradedById: graderId,
          gradedAt: new Date(),
          // Persist overall feedback ONLY if explicitly provided by the caller.
          // `undefined` skips the field entirely (Prisma quirk); empty string
          // is a valid value meaning "clear the feedback".
          ...(teacherFeedback !== undefined
            ? { teacherFeedback: sanitizeRichHtml(teacherFeedback) }
            : {}),
        },
      });
    });

    // Thông báo cho học viên: bài đã được chấm xong (chỉ khi lần đầu — tránh
    // spam khi giáo viên sửa điểm nhiều lần).
    if (isFirstGrade) {
      const examInfo = await this.prisma.exam.findUnique({
        where: { id: att.examId },
        select: { title: true },
      });
      await this.notifications.tryCreate({
        userId: att.userId,
        type: 'ATTEMPT_GRADED',
        title: 'Bài của bạn đã được chấm',
        body: examInfo?.title
          ? `"${examInfo.title}" đã có kết quả. Nhấn để xem chi tiết.`
          : 'Kết quả bài thi đã sẵn sàng.',
        link: `/learn/history/${attemptId}`,
        data: { attemptId, examId: att.examId },
      });
    }
    await this.recomputeTagMasteryForAttempt(attemptId);
    // Phase 3 (Level axis) — no-op nếu đề không phải LEVEL_ASSESSMENT hoặc
    // đã áp dụng cho attempt này rồi (idempotent — an toàn khi giáo viên
    // regrade nhiều lần).
    await this.levelAssessment.applyResult(attemptId);
    return this.findOne(attemptId, graderId, 'TEACHER');
  }

  /**
   * Danh sách bài đã chấm tay (status COMPLETED + có gradedAt). Dành cho
   * tab "Đã chấm" trong CMS để giáo viên xem lại / sửa điểm.
   *
   * @param graderId  Lọc theo người chấm (optional). Hiện FE truyền 'me'
   *                  → controller resolve thành userId trước khi gọi.
   * @param page,limit Phân trang.
   */
  async listGraded(opts: {
    graderId?: string;
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
    const where: Prisma.ExamAttemptWhereInput = {
      status: ExamAttemptStatus.COMPLETED,
      gradedAt: { not: null },
      ...(opts.graderId ? { gradedById: opts.graderId } : {}),
      ...(opts.search
        ? {
            OR: [
              { user: { fullName: { contains: opts.search, mode: 'insensitive' } } },
              { user: { email: { contains: opts.search, mode: 'insensitive' } } },
              { exam: { title: { contains: opts.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.examAttempt.count({ where }),
      this.prisma.examAttempt.findMany({
        where,
        orderBy: { gradedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          examId: true,
          userId: true,
          totalScore: true,
          gradedAt: true,
          gradedById: true,
          teacherFeedback: true,
          startTime: true,
          endTime: true,
          user: { select: { id: true, fullName: true, email: true } },
          exam: { select: { id: true, title: true, type: true } },
          gradedBy: { select: { id: true, fullName: true } },
        },
      }),
    ]);
    return {
      total,
      page,
      limit,
      rows: rows.map((r) => ({
        ...r,
        hasFeedback: !!(r.teacherFeedback && r.teacherFeedback.trim()),
      })),
    };
  }

  // ── Quản lý lượt thi tổng (admin) ────────────────────────────────────────

  /**
   * Danh sách MỌI lượt thi cho trang quản lý tổng (/dashboard/attempts).
   *
   * Đây là "lưới an toàn" — phủ mọi tổ hợp (exam.type × status) để không lượt
   * nào bị mồ côi khỏi CMS. Các view chuyên biệt (chờ chấm, bài ôn luyện AI)
   * vẫn giữ nguyên; trang này bao phủ phía dưới.
   *
   * Lọc đa chiều, phân trang. Mặc định ẩn preview (isPreview=null → ẩn);
   * truyền isPreview=true để xem riêng preview, hoặc 'all' (undefined ở đây
   * nghĩa là ẩn — controller map 'all' thành bỏ filter bằng cách set allPreview).
   */
  async listAttempts(opts: {
    status?: ExamAttemptStatus[];
    type?: ExamType[];
    examId?: string;
    userId?: string;
    classId?: string;
    from?: string | null;
    to?: string | null;
    /** true = chỉ preview; false = ẩn preview (mặc định); null = tất cả. */
    preview?: boolean | null;
    search?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, opts.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 20));

    const where: Prisma.ExamAttemptWhereInput = {};
    if (opts.preview === true) where.isPreview = true;
    else if (opts.preview === null) {
      /* tất cả — không filter isPreview */
    } else where.isPreview = false; // mặc định ẩn preview

    if (opts.status?.length) where.status = { in: opts.status };
    if (opts.examId) where.examId = opts.examId;
    if (opts.userId) where.userId = opts.userId;
    if (opts.classId) where.classIdAtAttempt = opts.classId;
    if (opts.type?.length) where.exam = { type: { in: opts.type } };
    if (opts.from || opts.to) {
      where.endTime = {};
      if (opts.from) where.endTime.gte = new Date(opts.from);
      if (opts.to) where.endTime.lte = new Date(opts.to);
    }
    if (opts.search) {
      where.OR = [
        { user: { fullName: { contains: opts.search, mode: 'insensitive' } } },
        { user: { email: { contains: opts.search, mode: 'insensitive' } } },
        { exam: { title: { contains: opts.search, mode: 'insensitive' } } },
      ];
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.examAttempt.count({ where }),
      this.prisma.examAttempt.findMany({
        where,
        orderBy: { startTime: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          examId: true,
          userId: true,
          status: true,
          totalScore: true,
          isPreview: true,
          startTime: true,
          endTime: true,
          gradedAt: true,
          gradedById: true,
          user: { select: { id: true, fullName: true, email: true } },
          exam: { select: { id: true, title: true, type: true } },
          gradedBy: { select: { id: true, fullName: true } },
          // Đủ để tính tiến độ chấm + cờ AI, KHÔNG load snapshot (nặng).
          attemptDetails: {
            select: { isCorrect: true, scoreEarned: true, teacherComment: true },
          },
        },
      }),
    ]);

    const items = rows.map((r) => {
      const details = r.attemptDetails;
      const detailCount = details.length;
      const ungraded = details.filter(
        (d) => d.isCorrect == null && d.scoreEarned == null,
      ).length;
      const aiGraded = details.filter((d) =>
        d.teacherComment?.startsWith('[AI'),
      ).length;
      return {
        attemptId: r.id,
        studentId: r.userId,
        studentName: r.user.fullName ?? '(không tên)',
        studentEmail: r.user.email,
        examId: r.exam.id,
        examTitle: r.exam.title,
        examType: r.exam.type,
        status: r.status,
        totalScore: r.totalScore != null ? Number(r.totalScore) : null,
        isPreview: r.isPreview,
        startTime: r.startTime,
        endTime: r.endTime,
        gradedAt: r.gradedAt,
        gradedByName: r.gradedBy?.fullName ?? null,
        hasTeacherGrade: r.gradedById != null,
        totalDetails: detailCount,
        gradedDetails: detailCount - ungraded,
        ungradedDetails: ungraded,
        aiGradedCount: aiGraded,
        // Có thể "Hoàn tất" tự động: đang chờ/đã nộp + mọi câu đã có điểm.
        canFinalize:
          (r.status === ExamAttemptStatus.PENDING_GRADING ||
            r.status === ExamAttemptStatus.SUBMITTED) &&
          ungraded === 0 &&
          detailCount > 0,
      };
    });

    return { items, total, page, pageSize };
  }

  /**
   * Hoàn tất một lượt đang kẹt (PENDING_GRADING / SUBMITTED) mà MỌI câu đã có
   * điểm — cộng dồn scoreEarned → totalScore, chuyển COMPLETED. Idempotent.
   * KHÔNG set gradedById (không phải chấm tay) — giống auto-finalize.
   */
  async finalizeAttempt(attemptId: string) {
    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      select: {
        status: true,
        attemptDetails: { select: { isCorrect: true, scoreEarned: true } },
      },
    });
    if (!att) throw new NotFoundException('Không tìm thấy lượt thi');
    if (att.status === ExamAttemptStatus.COMPLETED) {
      return { ok: true, alreadyCompleted: true };
    }
    if (
      att.status !== ExamAttemptStatus.PENDING_GRADING &&
      att.status !== ExamAttemptStatus.SUBMITTED
    ) {
      throw new BadRequestException(
        'Chỉ hoàn tất lượt đang chờ chấm hoặc đã nộp.',
      );
    }
    const stillPending = att.attemptDetails.some(
      (d) => d.isCorrect == null && d.scoreEarned == null,
    );
    if (stillPending) {
      throw new BadRequestException(
        'Còn câu chưa chấm — không thể hoàn tất tự động. Hãy chấm tay trước.',
      );
    }
    const total = att.attemptDetails.reduce(
      (acc, d) => acc.add(d.scoreEarned ?? new Prisma.Decimal(0)),
      new Prisma.Decimal(0),
    );
    await this.prisma.examAttempt.update({
      where: { id: attemptId },
      data: { status: ExamAttemptStatus.COMPLETED, totalScore: total },
    });
    await this.recomputeTagMasteryForAttempt(attemptId);
    await this.levelAssessment.applyResult(attemptId);
    return { ok: true, totalScore: total.toString() };
  }

  /**
   * Xóa lượt PREVIEW (giáo viên thử đề). CHỈ xóa được khi isPreview=true —
   * chặn xóa nhầm bài thật của học viên. Cascade xóa details/questions/events.
   */
  async deletePreviewAttempt(attemptId: string) {
    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      select: { isPreview: true },
    });
    if (!att) throw new NotFoundException('Không tìm thấy lượt thi');
    if (!att.isPreview) {
      throw new BadRequestException(
        'Chỉ xóa được lượt PREVIEW (bài thử của giáo viên), không xóa bài thật của học viên.',
      );
    }
    await this.prisma.examAttempt.delete({ where: { id: attemptId } });
    return { ok: true };
  }

  /**
   * Phase 3 (taxonomy refactor) — batch fetch chapter/subject snapshot info
   * cho danh sách questionIds. Dùng để snapshot vào AttemptDetail tại thời
   * điểm nộp bài (DEC-9).
   */
  private async getQuestionTaxonomySnapshots(questionIds: string[]) {
    if (!questionIds.length) return new Map<string, {
      chapterId: string | null;
      chapterName: string | null;
      subjectId: string | null;
      subjectName: string | null;
    }>();

    const rows = await this.prisma.question.findMany({
      where: { id: { in: questionIds } },
      select: {
        id: true,
        chapter: {
          select: {
            id: true,
            name: true,
            subject: { select: { id: true, name: true } },
          },
        },
      },
    });
    return new Map(rows.map((r) => [r.id, {
      chapterId: r.chapter?.id ?? null,
      chapterName: r.chapter?.name ?? null,
      subjectId: r.chapter?.subject?.id ?? null,
      subjectName: r.chapter?.subject?.name ?? null,
    }]));
  }

  /**
   * Hết giờ làm bài (theo time_limit_mins của đề). Auto-submit (chấm trắc
   * nghiệm + chuyển sang COMPLETED hoặc PENDING_GRADING nếu có ESSAY).
   * Không ghi EXPIRED status mới — branch ở saveAnswers/submit dưới giữ lại
   * cho legacy data (từ trước thay đổi behaviour).
   */
  private async applyAttemptExpiryIfOverdue(attemptId: string): Promise<void> {
    const row = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      select: { id: true, status: true, startTime: true, examId: true },
    });
    if (!row || row.status !== ExamAttemptStatus.IN_PROGRESS) return;
    const exam = await this.prisma.exam.findUnique({
      where: { id: row.examId },
      select: { timeLimitMins: true },
    });
    const limit = exam?.timeLimitMins;
    if (limit == null || limit <= 0) return;
    const deadline = new Date(row.startTime.getTime() + limit * 60_000);
    if (new Date() <= deadline) return;
    // Hết giờ = tự nộp bài tại thời điểm deadline, chấm tự động phần trắc nghiệm ngay.
    // Không để trạng thái EXPIRED vì nghiệp vụ mong muốn là "đã nộp / hoàn thành".
    await this.autoSubmitDueToExpiry(attemptId, deadline);
  }

  private async autoSubmitDueToExpiry(attemptId: string, endTime: Date) {
    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        examAttemptQuestions: { orderBy: { orderIndex: 'asc' } },
      },
    });
    if (!att) throw new NotFoundException();
    if (att.status !== ExamAttemptStatus.IN_PROGRESS) return { ok: true };

    const state = (att.answersState as Record<string, unknown>) || {};
    let needsManual = false;
    let total = new Prisma.Decimal(0);

    // Phase 3 — fetch taxonomy snapshots cho tất cả questions trong attempt (1 query)
    const taxonomySnaps = await this.getQuestionTaxonomySnapshots(
      att.examAttemptQuestions.map((eaq) => eaq.questionId),
    );

    let finalStatus: ExamAttemptStatus | null = null;
    await this.prisma.$transaction(async (tx) => {
      // Nếu đã có process khác submit trước đó thì thôi (idempotent)
      const fresh = await tx.examAttempt.findUnique({ where: { id: attemptId }, select: { status: true } });
      if (!fresh || fresh.status !== ExamAttemptStatus.IN_PROGRESS) return;

      await tx.attemptDetail.deleteMany({ where: { attemptId } });

      for (const eaq of att.examAttemptQuestions) {
        const snap = eaq.snapshot as { type?: QuestionType; correctAnswer?: unknown } | null;
        const qType = snap?.type;
        const studentAns = state[eaq.id];
        let isCorrect: boolean | null = null;
        let scoreEarned = new Prisma.Decimal(0);

        if (qType && AUTO_TYPES.includes(qType)) {
          const ok = answerMatches(studentAns, snap?.correctAnswer, qType);
          isCorrect = ok;
          scoreEarned = ok ? eaq.points : new Prisma.Decimal(0);
          total = total.add(scoreEarned);
        } else {
          needsManual = true;
          isCorrect = null;
          scoreEarned = new Prisma.Decimal(0);
        }

        const taxonomy = taxonomySnaps.get(eaq.questionId) ?? {
          chapterId: null, chapterName: null, subjectId: null, subjectName: null,
        };
        await tx.attemptDetail.create({
          data: {
            attemptId,
            questionId: eaq.questionId,
            examAttemptQuestionId: eaq.id,
            // PA-1: defense-in-depth — sanitize lần nữa khi materialize vào
            // attempt_details, dù saveAnswers đã sanitize. Đảm bảo dữ liệu cũ
            // (trước migration) chạy qua cùng filter.
            studentAnswer:
              studentAns === undefined
                ? Prisma.JsonNull
                : (sanitizeStudentAnswer(studentAns) as Prisma.InputJsonValue),
            isCorrect,
            scoreEarned,
            chapterIdAtAttempt: taxonomy.chapterId,
            chapterNameSnapshot: taxonomy.chapterName,
            subjectIdAtAttempt: taxonomy.subjectId,
            subjectNameSnapshot: taxonomy.subjectName,
          },
        });
      }

      const nextStatus = needsManual ? ExamAttemptStatus.PENDING_GRADING : ExamAttemptStatus.COMPLETED;
      finalStatus = nextStatus;
      await tx.examAttempt.update({
        where: { id: attemptId },
        data: {
          endTime,
          status: nextStatus,
          totalScore: needsManual ? null : total,
        },
      });
    });

    // AI auto-grade essay on auto-submit (timeout) too
    if (finalStatus === ExamAttemptStatus.PENDING_GRADING) {
      finalStatus = await this.tryAiAutoGrade(attemptId, att.examId);
    }

    if (finalStatus === ExamAttemptStatus.COMPLETED) {
      await this.recomputeTagMasteryForAttempt(attemptId);
      await this.levelAssessment.applyResult(attemptId);
    }

    return { ok: true };
  }

  async registerSubmissionFile(
    attemptId: string,
    userId: string,
    dto: {
      questionId: string;
      storageUrl: string;
      fileName: string;
      mimeType?: string;
      sizeBytes?: string;
    },
  ) {
    await this.applyAttemptExpiryIfOverdue(attemptId);
    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        examAttemptQuestions: { select: { questionId: true } },
      },
    });
    if (!att) throw new NotFoundException('Không tìm thấy lượt thi');
    if (att.userId !== userId) throw new ForbiddenException();
    if (att.status !== ExamAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Chỉ đính kèm file khi lượt thi đang mở (IN_PROGRESS)');
    }
    const ok = att.examAttemptQuestions.some((q) => q.questionId === dto.questionId);
    if (!ok) throw new BadRequestException('Câu hỏi không thuộc lượt thi này');
    let sizeBig: bigint | null = null;
    if (dto.sizeBytes != null && dto.sizeBytes.trim() !== '') {
      try {
        sizeBig = BigInt(dto.sizeBytes.trim());
      } catch {
        throw new BadRequestException('sizeBytes không hợp lệ');
      }
    }
    return this.prisma.submissionFile.create({
      data: {
        attemptId,
        questionId: dto.questionId,
        storageUrl: dto.storageUrl,
        fileName: dto.fileName,
        mimeType: dto.mimeType ?? null,
        sizeBytes: sizeBig,
        uploadedById: userId,
      },
    });
  }

  async findOne(attemptId: string, userId: string, role: string) {
    await this.applyAttemptExpiryIfOverdue(attemptId);
    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        exam: {
          select: {
            id: true,
            title: true,
            type: true,
            status: true,
            displayMode: true,
            timeLimitMins: true,
            revealAnswersAfterSubmit: true,
            revealAnswersAt: true,
            themePreset: true,
          },
        },
        user: { select: { id: true, email: true, fullName: true, role: true } },
        examAttemptQuestions: {
          orderBy: { orderIndex: 'asc' },
          include: {
            question: { select: { id: true, type: true, chapter: { select: { subjectId: true } } } },
            // Section: prefer direct relation (set by start() for ALL modes —
            // STATIC, RANDOM_CURATED, RANDOM_SUBJECT). Falls back to
            // examQuestion.section for legacy data created before sectionId
            // column existed.
            section: { select: { id: true, code: true, title: true, orderIndex: true } },
            examQuestion: {
              select: {
                id: true,
                section: { select: { id: true, code: true, title: true, orderIndex: true } },
              },
            },
          },
        },
        attemptDetails: true,
        submissionFiles: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!att) throw new NotFoundException('Không tìm thấy lượt thi');
    if (role === 'STUDENT' && att.userId !== userId) {
      throw new ForbiddenException();
    }
    // Logic ẩn đáp án — 3 lý do strip cho học viên:
    //   1. Đang làm bài (IN_PROGRESS) → luôn ẩn để tránh peek
    //   2. Đề có revealAnswersAfterSubmit=false → ẩn vĩnh viễn (chống share đáp án)
    //   3. Đề có revealAnswersAt set + chưa tới giờ → ẩn cho đến thời điểm đó
    // TEACHER/ADMIN luôn thấy đáp án (để đối chiếu khi học viên báo lỗi).
    const now = new Date();
    const exam = att.exam;
    const revealGateClosed =
      exam &&
      !exam.revealAnswersAfterSubmit &&
      (!exam.revealAnswersAt || exam.revealAnswersAt > now);
    const stripCorrect =
      role === 'STUDENT' &&
      (att.status === ExamAttemptStatus.IN_PROGRESS || revealGateClosed === true);
    const presented = this.presentAttempt(att, stripCorrect);

    // Phase 4 (Placement Test UX) — đề LEVEL_ASSESSMENT đã COMPLETED thì đính
    // kèm kết quả lên/xuống Level (nếu có) để màn kết quả hiển thị "Level đạt
    // được" mà không cần FE gọi thêm request riêng.
    let levelResult: {
      changeType: string;
      fromLevel: { id: string; code: string; name: string } | null;
      toLevel: { id: string; code: string; name: string };
    } | null = null;
    if (exam?.type === 'LEVEL_ASSESSMENT' && att.status === ExamAttemptStatus.COMPLETED) {
      const history = await this.prisma.userCourseLevelHistory.findFirst({
        where: { attemptId },
        include: {
          fromLevel: { select: { id: true, code: true, name: true } },
          toLevel: { select: { id: true, code: true, name: true } },
        },
      });
      if (history) {
        levelResult = {
          changeType: history.changeType,
          fromLevel: history.fromLevel,
          toLevel: history.toLevel,
        };
      }
    }

    return {
      ...presented,
      // Expose flag cho FE biết hiển thị banner "Đáp án sẽ công bố sau" khi gate closed
      answersHidden: stripCorrect && att.status !== ExamAttemptStatus.IN_PROGRESS,
      startTime: att.startTime.toISOString(),
      levelResult,
    };
  }

  async start(
    examId: string,
    user: AuthUser,
    opts: { fromContest?: boolean } = {},
  ) {
    const userId = user.id;
    // TEACHER/ADMIN khi gọi endpoint này luôn được hiểu là "thi thử preview"
    // — họ chỉ cần xem đề chạy đúng. Lượt này có cờ isPreview=true và sẽ bị
    // loại khỏi BXH / thống kê.
    const isPreview = user.role !== 'STUDENT';
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        examCourses: { select: { courseId: true } },
        examLevels: { select: { levelId: true } },
        sections: { orderBy: { orderIndex: 'asc' } },
        examQuestions: {
          orderBy: [{ section: { orderIndex: 'asc' } }, { orderIndex: 'asc' }],
          // Phase X — bỏ `group` include (legacy pool model retired).
          include: {
            question: true,
            section: true,
          },
        },
      },
    });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    if (exam.status !== ExamStatus.PUBLISHED) {
      throw new BadRequestException('Đề chưa được xuất bản');
    }
    // Không cho bypass cuộc thi: phải gọi qua POST /contests/:id/attempts/start
    // để áp cả rule contest (time window, eligibility). Khi ContestsService
    // gọi lại method này, nó truyền opts.fromContest=true để vượt qua guard.
    if (exam.contestId && user.role === 'STUDENT' && !opts.fromContest) {
      throw new ForbiddenException({
        message: 'Đề này thuộc một cuộc thi. Hãy vào trang Cuộc thi để tham gia.',
        code: 'EXAM_BELONGS_TO_CONTEST',
        contestId: exam.contestId,
      });
    }
    // Preview attempts (giáo viên/admin) bỏ qua các rule:
    //   - giới hạn theo phòng ban (cần test xuyên đơn vị)
    //   - cửa sổ availability (cần test trước/sau khi mở)
    //   - giới hạn maxAttemptsPerUser (cần thử nhiều lần khi sửa đề)
    //   - không kẹt vì attempt đang IN_PROGRESS của bài khác
    // Phase 2 (Level axis) — resolve Level hiện tại của user trong course
    // TRƯỚC khi check quyền + để snapshot vào attempt (cả preview lẫn thật,
    // giống pattern courseIdAtAttempt — audit trail đầy đủ dù không enforce).
    const userLevelId = user.courseId
      ? await this.levels.getUserCourseLevel(userId, user.courseId)
      : null;

    if (!isPreview) {
      if (!userCanAccessExamByCourses(user.courseId, exam.examCourses)) {
        throw new ForbiddenException('Bạn không thuộc khoá học được phép thi đề này');
      }
      if (!userCanAccessExamByLevels(userLevelId, exam.examLevels)) {
        throw new ForbiddenException('Bạn không ở đúng Level được phép thi đề này');
      }
      const availErr = availabilityErrorMessage(exam);
      if (availErr) throw new BadRequestException(availErr);
    }

    const existing = await this.prisma.examAttempt.findFirst({
      where: {
        userId, examId,
        status: ExamAttemptStatus.IN_PROGRESS,
        // Cho phép chạy đồng thời 1 lượt PREVIEW và 1 lượt thật, nhưng cùng
        // loại thì tiếp tục bài cũ.
        isPreview,
      },
    });
    if (existing) {
      return this.findOne(existing.id, userId, 'STUDENT');
    }

    if (!isPreview) {
      // Chặn gian lận: không cho bắt đầu bài mới khi đang có bài khác IN_PROGRESS.
      // NHƯNG: nếu bài cũ đã quá time-limit thì auto-submit nó (giống cron expiry)
      // để user không bị kẹt mãi vì 1 lượt bỏ ngỏ.
      //
      // SCOPE: chỉ chặn TRONG CÙNG ExamType. PRACTICE chặn PRACTICE, MOCK chặn
      // MOCK, CONTEST chặn CONTEST. Lý do: Cuộc thi (CONTEST) tổ chức độc lập
      // với Thi thử / Ôn luyện — học viên đang làm thi thử dở dang không nên
      // bị chặn khi tham gia một cuộc thi đang diễn ra (và ngược lại). Anti-
      // cheat trong cùng phân loại vẫn được giữ nguyên.
      const others = await this.prisma.examAttempt.findMany({
        where: {
          userId,
          status: ExamAttemptStatus.IN_PROGRESS,
          examId: { not: examId },
          isPreview: false,
          exam: { type: exam.type },
        },
        select: { id: true },
      });

      // Best-effort auto-expire — applyAttemptExpiryIfOverdue là idempotent
      // và chỉ chuyển trạng thái nếu thực sự quá deadline. Run in parallel:
      // distinct attempt IDs so no contention; cuts 5+ stale attempts from
      // ~1.5s sequential to ~300ms.
      await Promise.all(others.map((o) => this.applyAttemptExpiryIfOverdue(o.id)));

      // Sau khi auto-expire, kiểm tra lại — nếu vẫn còn IN_PROGRESS = bài cũ
      // còn thời gian, vẫn block (cùng scope ExamType).
      const stillActive = await this.prisma.examAttempt.findFirst({
        where: {
          userId,
          status: ExamAttemptStatus.IN_PROGRESS,
          examId: { not: examId },
          isPreview: false,
          exam: { type: exam.type },
        },
        select: { id: true },
      });
      if (stillActive) {
        throw new HttpException(
          {
            statusCode: HttpStatus.CONFLICT,
            message: 'Bạn đang có 1 bài thi đang diễn ra. Vui lòng hoàn thành trước khi bắt đầu bài mới.',
            activeAttemptId: stillActive.id,
          },
          HttpStatus.CONFLICT,
        );
      }

      const attemptCount = await this.prisma.examAttempt.count({
        where: { userId, examId, isPreview: false },
      });
      if (exam.maxAttemptsPerUser != null && attemptCount >= exam.maxAttemptsPerUser) {
        throw new BadRequestException('Đã hết số lượt thi cho phép');
      }
    }

    const attempt = await this.prisma.$transaction(async (tx) => {
      const a = await tx.examAttempt.create({
        data: {
          userId,
          examId,
          status: ExamAttemptStatus.IN_PROGRESS,
          courseIdAtAttempt: user.courseId,
          levelIdAtAttempt: userLevelId,
          isPreview,
        },
      });

      let orderIndex = 0;

      // ── Per-section dispatch (Exam Composition Redesign) ─────────────
      // Phase X — useMatrix path đã xoá (đề động deprecated).
      // Sections mới có `mode` quyết định câu đến từ đâu:
      //   STATIC          → walk slots (questionId)
      //   RANDOM_SUBJECT    → sample từ Question table (no slots tồn tại)
      //   RANDOM_CURATED  → sample từ ExamQuestion candidates trong section
      {
        const sectionById = new Map(exam.sections.map((s) => [s.id, s]));

        // Pass 1: Non-STATIC sections — sample qua ExamCompositionService
        for (const section of exam.sections) {
          if (section.mode === 'STATIC') continue;

          // Default points: section.maxScore / count nếu set, else 1.0
          const defaultPoints =
            section.maxScore && (section.randomCount ?? section.pickCount)
              ? new Prisma.Decimal(
                  Number(section.maxScore) /
                    (section.randomCount ?? section.pickCount ?? 1),
                )
              : new Prisma.Decimal(1);

          const sampledIds = await this.examComposition.sampleQuestionsForAttempt(
            section.id,
          );
          if (sampledIds.length === 0) {
            throw new BadRequestException(
              `Phần "${section.title}" không sample được câu nào — kiểm tra cấu hình + pool ngân hàng.`,
            );
          }

          // Fetch questions để build snapshot. RANDOM_CURATED có slot points,
          // nên match lại slot với question nếu cần. Đơn giản hoá: fetch + fallback default.
          const questions = await tx.question.findMany({
            where: { id: { in: sampledIds } },
          });
          const qById = new Map(questions.map((q) => [q.id, q]));

          // RANDOM_CURATED: lookup slot points theo questionId
          const slotPointsByQid =
            section.mode === 'RANDOM_CURATED'
              ? new Map(
                  exam.examQuestions
                    .filter((s) => s.sectionId === section.id && s.questionId)
                    .map((s) => [s.questionId as string, s.points]),
                )
              : null;

          for (const qid of sampledIds) {
            const q = qById.get(qid);
            if (!q) continue;
            const snap = buildSnapshot(q);
            const optionOrder = buildOptionOrder(q);
            const points = slotPointsByQid?.get(qid) ?? defaultPoints;
            const examQuestionId =
              section.mode === 'RANDOM_CURATED'
                ? exam.examQuestions.find(
                    (s) => s.sectionId === section.id && s.questionId === qid,
                  )?.id ?? null
                : null;
            await tx.examAttemptQuestion.create({
              data: {
                attemptId: a.id,
                examQuestionId,
                // Persist section directly — RANDOM_SUBJECT has no examQuestion,
                // RANDOM_CURATED has examQuestion but using sectionId here keeps
                // the path uniform across all modes.
                sectionId: section.id,
                questionId: qid,
                orderIndex: orderIndex++,
                snapshot: snap,
                points,
                optionOrder: optionOrder
                  ? (optionOrder as Prisma.InputJsonValue)
                  : Prisma.JsonNull,
              },
            });
          }
        }

        // Pass 2: STATIC sections — walk slots theo orderIndex.
        // Skip slots thuộc non-STATIC section (đã handle ở Pass 1).
        // Phase X — legacy pool group path đã xoá; sau migration, mọi slot
        // hợp lệ đều có questionId. Slot không có questionId là rác (đã được
        // cleanup script wipe) → bỏ qua an toàn.
        for (const slot of exam.examQuestions) {
          const section = sectionById.get(slot.sectionId);
          if (section && section.mode !== 'STATIC') continue;
          if (!slot.questionId || !slot.question) continue;

          const snap = buildSnapshot(slot.question);
          const optionOrder = buildOptionOrder(slot.question);
          await tx.examAttemptQuestion.create({
            data: {
              attemptId: a.id,
              examQuestionId: slot.id,
              sectionId: slot.sectionId,
              questionId: slot.questionId,
              orderIndex: orderIndex++,
              snapshot: snap,
              points: slot.points,
              optionOrder: optionOrder
                ? (optionOrder as Prisma.InputJsonValue)
                : Prisma.JsonNull,
            },
          });
        }
      }

      if (orderIndex === 0) {
        throw new BadRequestException(
          'Đề không có câu nào hợp lệ. Kiểm tra cấu hình các phần thi (mỗi phần phải có ít nhất 1 câu hợp lệ).',
        );
      }

      return a;
    });

    return this.findOne(attempt.id, userId, 'STUDENT');
  }

  async saveAnswers(attemptId: string, userId: string, answersState: Record<string, unknown>) {
    await this.applyAttemptExpiryIfOverdue(attemptId);
    const att = await this.prisma.examAttempt.findUnique({ where: { id: attemptId } });
    if (!att) throw new NotFoundException();
    if (att.userId !== userId) throw new ForbiddenException();
    if (att.status === ExamAttemptStatus.EXPIRED) {
      throw new BadRequestException('Lượt thi đã hết giờ');
    }
    if (att.status !== ExamAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Lượt thi không còn mở để lưu');
    }
    const prev = (att.answersState as Record<string, unknown>) || {};
    // PA-1: Sanitize HTML từ rich text editor (essay). Apply per-answer trước
    // khi merge — tránh attacker inject `<script>` qua answersState payload.
    // MCQ/single-choice không có field `richHtml` → pass-through không đổi.
    const sanitized = sanitizeAnswersState(answersState);
    const merged = { ...prev, ...sanitized };
    return this.prisma.examAttempt.update({
      where: { id: attemptId },
      data: { answersState: merged as Prisma.InputJsonValue },
    });
  }

  async submit(attemptId: string, userId: string) {
    // Apply expiry first (same as saveAnswers) so a student can't nộp bài
    // after the time limit by calling this endpoint directly.
    await this.applyAttemptExpiryIfOverdue(attemptId);

    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: {
        examAttemptQuestions: { orderBy: { orderIndex: 'asc' } },
      },
    });
    if (!att) throw new NotFoundException();
    if (att.userId !== userId) throw new ForbiddenException();
    if (att.status === ExamAttemptStatus.EXPIRED) {
      throw new BadRequestException('Lượt thi đã hết giờ, không thể nộp bài');
    }
    if (att.status !== ExamAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException('Đã nộp bài hoặc đã kết thúc');
    }

    const state = (att.answersState as Record<string, unknown>) || {};
    let needsManual = false;
    let total = new Prisma.Decimal(0);

    // Phase 3 — snapshot taxonomy info trước transaction
    const taxonomySnaps = await this.getQuestionTaxonomySnapshots(
      att.examAttemptQuestions.map((eaq) => eaq.questionId),
    );

    let finalStatus: ExamAttemptStatus | null = null;
    await this.prisma.$transaction(async (tx) => {
      // vbsec L3: re-check status TRONG transaction để chặn 2 submit đồng thời
      // cùng chấm + gửi thông báo + gọi AI 2 lần. Lần submit thứ 2 sẽ thấy status
      // đã đổi → throw, rollback, không đi tiếp tới AI grading.
      const fresh = await tx.examAttempt.findUnique({
        where: { id: attemptId },
        select: { status: true },
      });
      if (fresh?.status !== ExamAttemptStatus.IN_PROGRESS) {
        throw new BadRequestException('Đã nộp bài hoặc đã kết thúc');
      }
      await tx.attemptDetail.deleteMany({ where: { attemptId } });

      for (const eaq of att.examAttemptQuestions) {
        const snap = eaq.snapshot as { type?: QuestionType; correctAnswer?: unknown } | null;
        const qType = snap?.type;
        const studentAns = state[eaq.id];
        let isCorrect: boolean | null = null;
        let scoreEarned = new Prisma.Decimal(0);

        if (qType && AUTO_TYPES.includes(qType)) {
          const ok = answerMatches(studentAns, snap?.correctAnswer, qType);
          isCorrect = ok;
          scoreEarned = ok ? eaq.points : new Prisma.Decimal(0);
          total = total.add(scoreEarned);
        } else {
          needsManual = true;
          isCorrect = null;
          scoreEarned = new Prisma.Decimal(0);
        }

        const taxonomy = taxonomySnaps.get(eaq.questionId) ?? {
          chapterId: null, chapterName: null, subjectId: null, subjectName: null,
        };
        await tx.attemptDetail.create({
          data: {
            attemptId,
            questionId: eaq.questionId,
            examAttemptQuestionId: eaq.id,
            // PA-1: defense-in-depth — sanitize lần nữa khi materialize vào
            // attempt_details, dù saveAnswers đã sanitize. Đảm bảo dữ liệu cũ
            // (trước migration) chạy qua cùng filter.
            studentAnswer:
              studentAns === undefined
                ? Prisma.JsonNull
                : (sanitizeStudentAnswer(studentAns) as Prisma.InputJsonValue),
            isCorrect,
            scoreEarned,
            chapterIdAtAttempt: taxonomy.chapterId,
            chapterNameSnapshot: taxonomy.chapterName,
            subjectIdAtAttempt: taxonomy.subjectId,
            subjectNameSnapshot: taxonomy.subjectName,
          },
        });
      }

      const end = new Date();
      /** Khớp docs: nộp bài gắn end_time; trạng thái cuối COMPLETED (chấm tự động) hoặc PENDING_GRADING. */
      const nextStatus = needsManual ? ExamAttemptStatus.PENDING_GRADING : ExamAttemptStatus.COMPLETED;
      finalStatus = nextStatus;

      // vbsec L3: update có điều kiện status=IN_PROGRESS (guard race ở mức DB).
      // Nếu count=0 → lượt khác đã nộp trước → throw, rollback.
      const updated = await tx.examAttempt.updateMany({
        where: { id: attemptId, status: ExamAttemptStatus.IN_PROGRESS },
        data: {
          endTime: end,
          status: nextStatus,
          totalScore: needsManual ? null : total,
        },
      });
      if (updated.count === 0) {
        throw new BadRequestException('Đã nộp bài hoặc đã kết thúc');
      }
    });

    // ── AI auto-grade essay (if enabled on exam) ─────────────────────────
    // Chạy TRƯỚC khi gửi notification để thông báo phản ánh đúng trạng thái cuối.
    // Trả về `aiOutcome` để có thông điệp chi tiết (success / partial / skipped).
    let aiOutcome: { graded: number; skipped: number; total: number } | null = null;
    if (finalStatus === ExamAttemptStatus.PENDING_GRADING) {
      const result = await this.tryAiAutoGradeWithStats(attemptId, att.examId);
      finalStatus = result.finalStatus;
      aiOutcome = result.stats;
    }

    // Thông báo khi nộp bài — phản ánh status cuối + outcome AI grading.
    const examInfo = await this.prisma.exam.findUnique({
      where: { id: att.examId },
      select: { title: true },
    });
    const examTitle = examInfo?.title ?? 'Bài thi';

    if (finalStatus === ExamAttemptStatus.PENDING_GRADING) {
      // Compose body with AI outcome details if applicable
      let body = `"${examTitle}" đã được gửi và đang chờ giảng viên chấm phần tự luận.`;
      if (aiOutcome && aiOutcome.skipped > 0 && aiOutcome.graded > 0) {
        body = `"${examTitle}" — AI đã chấm ${aiOutcome.graded}/${aiOutcome.total} câu. ${aiOutcome.skipped} câu thiếu rubric đầy đủ, đang chờ giảng viên chấm tay.`;
      } else if (aiOutcome && aiOutcome.skipped > 0 && aiOutcome.graded === 0) {
        body = `"${examTitle}" — Câu tự luận thiếu rubric chấm AI, đang chờ giảng viên chấm tay.`;
      }
      await this.notifications.tryCreate({
        userId,
        type: 'ATTEMPT_SUBMITTED',
        title: 'Đã nộp bài, đang chờ chấm',
        body,
        link: `/learn/history/${attemptId}`,
        data: { attemptId, examId: att.examId, status: 'PENDING_GRADING', aiOutcome },
      });
    } else {
      // Status COMPLETED — re-fetch totalScore because AI grading may have
      // updated essay scoreEarned values AFTER the initial transaction set total.
      // The local `total` variable only reflects auto-graded MC questions.
      const finalAttempt = await this.prisma.examAttempt.findUnique({
        where: { id: attemptId },
        select: { totalScore: true },
      });
      const finalScore = finalAttempt?.totalScore?.toString() ?? total.toString();
      const aiNote = aiOutcome && aiOutcome.graded > 0 ? ` (AI đã chấm ${aiOutcome.graded} câu tự luận)` : '';
      await this.notifications.tryCreate({
        userId,
        type: 'ATTEMPT_GRADED',
        title: 'Bài của bạn đã có kết quả',
        body: `"${examTitle}" đã chấm tự động xong${aiNote}. Nhấn để xem chi tiết.`,
        link: `/learn/history/${attemptId}`,
        data: { attemptId, examId: att.examId, score: finalScore, aiOutcome },
      });
    }

    if (finalStatus === ExamAttemptStatus.COMPLETED) {
      await this.recomputeTagMasteryForAttempt(attemptId);
      await this.levelAssessment.applyResult(attemptId);
    }
    return this.findOne(attemptId, userId, 'STUDENT');
  }

  /**
   * Thử chấm tự động câu tự luận bằng AI nếu đề có bật `aiAutoGradeEssay`.
   *
   * Bước:
   * 1. Đọc Exam.aiAutoGradeEssay — nếu false, return ngay status cũ.
   * 2. Gọi AiGradingService.gradeAttemptEssays() — chấm song song mọi ESSAY chưa có điểm.
   * 3. Nếu TẤT CẢ câu được chấm thành công → cộng dồn điểm + chuyển status COMPLETED.
   * 4. Nếu có lỗi (provider unavailable, parse fail) → giữ PENDING_GRADING cho giáo viên chấm tay.
   *
   * Toàn bộ logic được wrap trong try/catch — lỗi AI KHÔNG ảnh hưởng việc nộp bài.
   *
   * @returns Status cuối (COMPLETED nếu AI chấm xong tất cả, PENDING_GRADING ngược lại)
   */
  private async tryAiAutoGrade(
    attemptId: string,
    examId: string,
  ): Promise<ExamAttemptStatus> {
    return (await this.tryAiAutoGradeWithStats(attemptId, examId)).finalStatus;
  }

  /**
   * Same as tryAiAutoGrade but also returns per-attempt stats (graded vs skipped)
   * so the caller can compose richer notifications:
   * - graded: số câu AI chấm thành công (cộng vào điểm)
   * - skipped: số câu bị skip vì thiếu rubric / AI fail (chuyển chấm tay)
   * - total: tổng câu ESSAY đã xét
   */
  private async tryAiAutoGradeWithStats(
    attemptId: string,
    examId: string,
  ): Promise<{
    finalStatus: ExamAttemptStatus;
    stats: { graded: number; skipped: number; total: number } | null;
  }> {
    try {
      const exam = await this.prisma.exam.findUnique({
        where: { id: examId },
        select: { aiAutoGradeEssay: true, type: true },
      });
      if (!exam?.aiAutoGradeEssay) {
        return { finalStatus: ExamAttemptStatus.PENDING_GRADING, stats: null };
      }

      // Nghiệp vụ (chốt với user): AI auto-finalize CHỈ cho đề ôn luyện
      // (PRACTICE / USER_CUSTOM) — không cần giáo viên duyệt. Với thi thật
      // (MOCK / CONTEST), AI vẫn chấm ĐIỀN ĐIỂM GỢI Ý nhưng GIỮ PENDING_GRADING
      // để giáo viên vào "Chờ chấm" xem gợi ý → xác nhận/sửa rồi mới finalize.
      const autoFinalize =
        exam.type === ExamType.PRACTICE || exam.type === ExamType.USER_CUSTOM;

      // vbsec H1: cap chi phí AI theo user/ngày. Nếu user đã được AI chấm quá
      // nhiều câu hôm nay → BỎ QUA AI (giữ PENDING để chấm tay), tránh đốt quota
      // qua loop start→submit. Cap chỉnh qua env AI_GRADE_DAILY_CAP (mặc định 300).
      const dailyCap = Number(process.env.AI_GRADE_DAILY_CAP) || 300;
      const owner = await this.prisma.examAttempt.findUnique({
        where: { id: attemptId },
        select: { userId: true },
      });
      if (owner) {
        const startOfDay = new Date();
        startOfDay.setHours(0, 0, 0, 0);
        const usedToday = await this.prisma.attemptDetail.count({
          where: {
            teacherComment: { startsWith: '[AI' },
            attempt: { userId: owner.userId, endTime: { gte: startOfDay } },
          },
        });
        if (usedToday >= dailyCap) {
          console.warn(
            `[AI auto-grade] user=${owner.userId} đạt cap ${dailyCap} câu/ngày — bỏ qua AI, chuyển chấm tay.`,
          );
          return { finalStatus: ExamAttemptStatus.PENDING_GRADING, stats: null };
        }
      }

      const results = await this.aiGrading.gradeAttemptEssays(attemptId);
      if (results.length === 0) {
        return { finalStatus: ExamAttemptStatus.PENDING_GRADING, stats: null };
      }

      // Persist successful grades. Nhãn comment phân biệt:
      //   - Ôn luyện (autoFinalize): "[AI ...]" — điểm chính thức.
      //   - Thi thật: "[AI gợi ý ...]" — giáo viên thấy để duyệt, chưa chính thức.
      let graded = 0;
      let skipped = 0;
      for (const r of results) {
        if (r.result) {
          const label = autoFinalize
            ? `[AI ${r.result.provider}/${r.result.model}]`
            : `[AI gợi ý ${r.result.provider}/${r.result.model}]`;
          await this.prisma.attemptDetail.update({
            where: { id: r.detailId },
            data: {
              scoreEarned: r.result.score,
              isCorrect: null,
              teacherComment: `${label} ${r.result.comment}`,
            },
          });
          graded += 1;
        } else {
          skipped += 1;
        }
      }

      const stats = { graded, skipped, total: results.length };

      // Thi thật (MOCK/CONTEST) → KHÔNG finalize dù AI chấm hết. Bài giữ
      // PENDING_GRADING để vào danh sách chờ chấm tay. Giáo viên xem điểm AI
      // gợi ý + xác nhận qua gradeAttempt (set status COMPLETED khi đó).
      if (!autoFinalize) {
        return { finalStatus: ExamAttemptStatus.PENDING_GRADING, stats };
      }

      // Ôn luyện: nếu mọi essay đã chấm xong (no skip) → finalize COMPLETED.
      if (skipped === 0) {
        const details = await this.prisma.attemptDetail.findMany({
          where: { attemptId },
          select: { scoreEarned: true, isCorrect: true },
        });
        const stillPending = details.some(
          (d) => d.isCorrect == null && d.scoreEarned == null,
        );
        if (!stillPending) {
          const total = details.reduce(
            (acc, d) => acc.add(d.scoreEarned ?? new Prisma.Decimal(0)),
            new Prisma.Decimal(0),
          );
          await this.prisma.examAttempt.update({
            where: { id: attemptId },
            data: { status: ExamAttemptStatus.COMPLETED, totalScore: total },
          });
          return { finalStatus: ExamAttemptStatus.COMPLETED, stats };
        }
      }

      return { finalStatus: ExamAttemptStatus.PENDING_GRADING, stats };
    } catch (err) {
      // AI grading is best-effort — never block submission.
      // eslint-disable-next-line no-console
      console.warn(`[AI auto-grade] attempt=${attemptId} error:`, err);
      return { finalStatus: ExamAttemptStatus.PENDING_GRADING, stats: null };
    }
  }

  // ── Phase B — Anti-cheat events ──────────────────────────────────────────

  /**
   * Ghi nhận batch events từ FE trong khi attempt đang IN_PROGRESS.
   *
   * Idempotent: dùng `attemptId + clientEventId` unique constraint — beacon
   * retry cùng UUID sẽ no-op (skipDuplicates).
   *
   * Reject nếu:
   *   - Attempt không thuộc user (ngăn injection event vào lượt của bạn cùng lớp)
   *   - Attempt đã ngoài IN_PROGRESS (kết thúc rồi — không cần track nữa)
   *
   * Trả về { accepted: N } để FE biết bao nhiêu event ghi nhận sau dedupe.
   */
  async recordEvents(
    attemptId: string,
    userId: string,
    events: Array<{
      clientEventId: string;
      type: import('@prisma/client').ExamAttemptEventType;
      occurredAt: string;
      durationMs?: number;
      metadata?: Record<string, unknown>;
    }>,
  ) {
    if (!Array.isArray(events) || events.length === 0) return { accepted: 0 };
    // Cap 50 events per batch — DTO đã validate nhưng defense in depth.
    const safeEvents = events.slice(0, 50);

    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      select: { id: true, userId: true, status: true },
    });
    if (!att) throw new NotFoundException('Không tìm thấy lượt thi');
    if (att.userId !== userId) throw new ForbiddenException();
    // Cho phép ghi event sau khi auto-submit nếu type = AUTO_SUBMITTED (FE
    // beacon sau khi trigger submit). Các status khác = bài đã đóng từ lâu, reject.
    const isInProgress = att.status === 'IN_PROGRESS';
    const acceptAutoSubmit =
      safeEvents.every((e) => e.type === 'AUTO_SUBMITTED') &&
      (att.status === 'PENDING_GRADING' || att.status === 'COMPLETED');
    if (!isInProgress && !acceptAutoSubmit) {
      throw new BadRequestException('Lượt thi không còn mở để ghi event');
    }

    const result = await this.prisma.examAttemptEvent.createMany({
      data: safeEvents.map((e) => ({
        attemptId,
        clientEventId: e.clientEventId,
        type: e.type,
        occurredAt: new Date(e.occurredAt),
        durationMs: e.durationMs ?? null,
        metadata: (e.metadata as Prisma.InputJsonValue | undefined) ?? Prisma.JsonNull,
      })),
      skipDuplicates: true,
    });

    return { accepted: result.count };
  }

  /**
   * List events theo attemptId — dùng cho teacher view trong grading screen.
   *
   * Sort: occurredAt ASC để dễ đọc timeline. Limit 500 events default (nếu
   * attempt có > 500 thì user spam — vẫn cap để response nhẹ).
   */
  async listEvents(attemptId: string, requestor: AuthUser) {
    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      select: { id: true, userId: true },
    });
    if (!att) throw new NotFoundException('Không tìm thấy lượt thi');
    // STUDENT chỉ xem được event của lượt mình. Teacher/admin xem tất cả.
    if (requestor.role === 'STUDENT' && att.userId !== requestor.id) {
      throw new ForbiddenException();
    }
    return this.prisma.examAttemptEvent.findMany({
      where: { attemptId },
      orderBy: { occurredAt: 'asc' },
      take: 500,
      select: {
        id: true,
        type: true,
        occurredAt: true,
        durationMs: true,
        metadata: true,
      },
    });
  }

  private presentAttempt(att: any, strip: boolean) {
    const eaq = (att.examAttemptQuestions || []).map((row: any) => ({
      ...row,
      snapshot: strip ? stripSnapshotForStudent(row.snapshot) : row.snapshot,
    }));
    // Khi `strip=true` cho lượt đã nộp (revealGateClosed) → ẩn cả isCorrect/teacherComment
    // để học viên không suy ra đáp án qua kết quả từng câu.
    const attemptDetails = (att.attemptDetails || []).map((d: any) =>
      strip
        ? { ...d, isCorrect: null, teacherComment: null }
        : d,
    );
    const submissionFiles = (att.submissionFiles || []).map((f: any) => ({
      ...f,
      // Prisma BigInt không serialize được qua JSON → convert sang string.
      sizeBytes: typeof f.sizeBytes === 'bigint' ? f.sizeBytes.toString() : f.sizeBytes,
    }));
    return { ...att, examAttemptQuestions: eaq, attemptDetails, submissionFiles };
  }
}
