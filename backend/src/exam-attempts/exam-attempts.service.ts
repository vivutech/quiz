import { ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { availabilityErrorMessage, userCanAccessExamByDepartments } from '../common/utils/exam-access.util';
import {
  ExamAttemptStatus,
  ExamStatus,
  Prisma,
  Question,
  QuestionType,
  UserRole,
} from '@prisma/client';
import { parseMatrixRows } from '../common/utils/matrix-config.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { LearningProfileService } from '../learning-profile/learning-profile.service';
import type { GradeDetailItemDto } from './dto/grade-attempt.dto';

const AUTO_TYPES: QuestionType[] = [
  'SINGLE_CHOICE',
  'MULTI_CHOICE',
  'LISTENING_MC',
  'READING_MC',
  'ERROR_IDENTIFICATION',
  'OFFICE_TASK',
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickRandom<T>(arr: T[], n: number): T[] {
  if (n <= 0) return [];
  const s = shuffle(arr);
  return s.slice(0, Math.min(n, s.length));
}

function buildSnapshot(q: Question): Prisma.InputJsonValue {
  return {
    type: q.type,
    content: q.content,
    mediaUrls: q.mediaUrls,
    options: q.options,
    correctAnswer: q.correctAnswer,
  } as unknown as Prisma.InputJsonValue;
}

function stripSnapshotForStudent(snap: unknown): unknown {
  if (!snap || typeof snap !== 'object') return snap;
  const o = { ...(snap as Record<string, unknown>) };
  delete o.correctAnswer;
  return o;
}

function jsonEqual(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

function answerMatches(student: unknown, correct: unknown, qType?: QuestionType): boolean {
  if (qType === 'MULTI_CHOICE' && Array.isArray(correct)) {
    const s = Array.isArray(student) ? student : [];
    const a = [...s].map(String).sort();
    const b = [...correct].map(String).sort();
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return jsonEqual(student, correct);
}

@Injectable()
export class ExamAttemptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly learning: LearningProfileService,
    private readonly notifications: NotificationsService,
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
      include: {
        exam: { select: { id: true, title: true, status: true, timeLimitMins: true } },
        departmentAtAttempt: { select: { id: true, name: true } },
      },
    });
  }

  /** Giáo viên / admin: lượt thi theo đề */
  async listByExam(examId: string) {
    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId },
      orderBy: { startTime: 'desc' },
      include: {
        user: { select: { id: true, email: true, fullName: true, role: true } },
        departmentAtAttempt: { select: { id: true, name: true } },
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

  /** Lượt chờ chấm tay (tự luận / office task, …) */
  async listPendingGrading() {
    return this.prisma.examAttempt.findMany({
      where: { status: ExamAttemptStatus.PENDING_GRADING },
      orderBy: { endTime: 'desc' },
      include: {
        exam: { select: { id: true, title: true } },
        user: { select: { id: true, email: true, fullName: true } },
      },
    });
  }

  async gradeAttempt(attemptId: string, details: GradeDetailItemDto[], _graderId: string) {
    const att = await this.prisma.examAttempt.findUnique({
      where: { id: attemptId },
      include: { attemptDetails: true },
    });
    if (!att) throw new NotFoundException('Không tìm thấy lượt thi');
    if (att.status !== ExamAttemptStatus.PENDING_GRADING) {
      throw new BadRequestException('Chỉ chấm khi trạng thái PENDING_GRADING');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const d of details) {
        const row = att.attemptDetails.find((x) => x.id === d.id);
        if (!row) {
          throw new BadRequestException(`Chi tiết ${d.id} không thuộc lượt này`);
        }
        await tx.attemptDetail.update({
          where: { id: d.id },
          data: {
            scoreEarned: new Prisma.Decimal(d.scoreEarned),
            teacherComment: d.teacherComment ?? null,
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
        },
      });
    });

    // Thông báo cho học viên: bài đã được chấm xong.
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
    await this.recomputeTagMasteryForAttempt(attemptId);
    return this.findOne(attemptId, _graderId, 'TEACHER');
  }

  /** Hết giờ làm bài (theo time_limit_mins của đề) → EXPIRED */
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

        await tx.attemptDetail.create({
          data: {
            attemptId,
            questionId: eaq.questionId,
            examAttemptQuestionId: eaq.id,
            studentAnswer: studentAns === undefined ? Prisma.JsonNull : (studentAns as Prisma.InputJsonValue),
            isCorrect,
            scoreEarned,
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

    if (finalStatus === ExamAttemptStatus.COMPLETED) {
      await this.recomputeTagMasteryForAttempt(attemptId);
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
        exam: { select: { id: true, title: true, status: true, displayMode: true, timeLimitMins: true } },
        user: { select: { id: true, email: true, fullName: true, role: true } },
        examAttemptQuestions: {
          orderBy: { orderIndex: 'asc' },
          include: {
            question: { select: { id: true, type: true, topicId: true } },
            examQuestion: {
              select: {
                id: true,
                section: { select: { id: true, code: true, title: true, orderIndex: true } },
                group: { select: { id: true, code: true, pickCount: true } },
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
    // Chỉ ẩn đáp án đúng khi học viên đang làm bài (IN_PROGRESS).
    // Sau khi nộp/đã chấm, cho phép xem correctAnswer để đối chiếu.
    const stripCorrect = role === 'STUDENT' && att.status === ExamAttemptStatus.IN_PROGRESS;
    const presented = this.presentAttempt(att, stripCorrect);
    return {
      ...presented,
      startTime: att.startTime.toISOString(),
    };
  }

  async start(
    examId: string,
    user: AuthUser,
    opts: { fromContest?: boolean } = {},
  ) {
    const userId = user.id;
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        examDepartments: { select: { departmentId: true } },
        sections: { orderBy: { orderIndex: 'asc' } },
        examQuestions: {
          orderBy: [{ section: { orderIndex: 'asc' } }, { orderIndex: 'asc' }],
          include: {
            question: true,
            group: { include: { members: { include: { question: true } } } },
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
    if (!userCanAccessExamByDepartments(user.departmentId, exam.examDepartments)) {
      throw new ForbiddenException('Bạn không thuộc đơn vị được phép thi đề này');
    }
    const availErr = availabilityErrorMessage(exam);
    if (availErr) throw new BadRequestException(availErr);

    const existing = await this.prisma.examAttempt.findFirst({
      where: { userId, examId, status: ExamAttemptStatus.IN_PROGRESS },
    });
    if (existing) {
      return this.findOne(existing.id, userId, 'STUDENT');
    }

    // Chặn gian lận: không cho bắt đầu bài mới khi đang có bài khác IN_PROGRESS.
    const otherInProgress = await this.prisma.examAttempt.findFirst({
      where: { userId, status: ExamAttemptStatus.IN_PROGRESS, examId: { not: examId } },
      select: { id: true },
    });
    if (otherInProgress) {
      throw new HttpException(
        {
          statusCode: HttpStatus.CONFLICT,
          message: 'Bạn đang có 1 bài thi đang diễn ra. Vui lòng hoàn thành trước khi bắt đầu bài mới.',
          activeAttemptId: otherInProgress.id,
        },
        HttpStatus.CONFLICT,
      );
    }

    const attemptCount = await this.prisma.examAttempt.count({ where: { userId, examId } });
    if (exam.maxAttemptsPerUser != null && attemptCount >= exam.maxAttemptsPerUser) {
      throw new BadRequestException('Đã hết số lượt thi cho phép');
    }

    const useMatrix = exam.isDynamic && exam.examQuestions.length === 0;
    const matrixRows = parseMatrixRows(exam.matrixConfig);

    const attempt = await this.prisma.$transaction(async (tx) => {
      const a = await tx.examAttempt.create({
        data: {
          userId,
          examId,
          status: ExamAttemptStatus.IN_PROGRESS,
          departmentIdAtAttempt: user.departmentId,
        },
      });

      let orderIndex = 0;

      if (useMatrix) {
        if (!matrixRows.length) {
          throw new BadRequestException('Đề động cần matrix_config.rows (topicId, count, points)');
        }
        const section = exam.sections[0];
        if (!section) {
          throw new BadRequestException('Đề động cần ít nhất một phần thi (exam_sections)');
        }
        // Enforce: không trùng câu giữa các dòng (kể cả cùng topic xuất hiện nhiều lần).
        const usedQuestionIds = new Set<string>();
        for (const row of matrixRows) {
          const whereQ: Prisma.QuestionWhereInput = { topicId: row.topicId };
          if (row.difficulty) whereQ.difficulty = row.difficulty;
          const poolAll = await tx.question.findMany({ where: whereQ });
          const pool = poolAll.filter((q) => !usedQuestionIds.has(q.id));
          const picks = pickRandom(pool, row.count);
          if (picks.length < row.count) {
            const dim = row.difficulty ? ` + độ khó ${row.difficulty}` : '';
            throw new BadRequestException(
              `Không đủ câu trong topic ${row.topicId}${dim} (cần ${row.count}, còn ${picks.length})`,
            );
          }
          for (const q of picks) {
            usedQuestionIds.add(q.id);
            const snap = buildSnapshot(q);
            await tx.examAttemptQuestion.create({
              data: {
                attemptId: a.id,
                examQuestionId: null,
                questionId: q.id,
                orderIndex: orderIndex++,
                snapshot: snap,
                points: new Prisma.Decimal(row.points),
              },
            });
          }
        }
      } else {
        for (const slot of exam.examQuestions) {
          if (slot.questionId && slot.question) {
            const snap = buildSnapshot(slot.question);
            await tx.examAttemptQuestion.create({
              data: {
                attemptId: a.id,
                examQuestionId: slot.id,
                questionId: slot.questionId,
                orderIndex: orderIndex++,
                snapshot: snap,
                points: slot.points,
              },
            });
            continue;
          }
          if (slot.groupId && slot.group) {
            const members = slot.group.members.map((m) => m.question);
            const picks = pickRandom(members, slot.group.pickCount);
            if (picks.length < slot.group.pickCount) {
              throw new BadRequestException(
                `Pool ${slot.group.code}: không đủ câu trong ngân hàng (cần ${slot.group.pickCount})`,
              );
            }
            for (const q of picks) {
              const snap = buildSnapshot(q);
              await tx.examAttemptQuestion.create({
                data: {
                  attemptId: a.id,
                  examQuestionId: slot.id,
                  questionId: q.id,
                  orderIndex: orderIndex++,
                  snapshot: snap,
                  points: slot.points,
                },
              });
            }
          }
        }
      }

      if (orderIndex === 0) {
        throw new BadRequestException('Không tạo được câu nào — kiểm tra slot đề hoặc matrix_config');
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
    const merged = { ...prev, ...answersState };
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

    let finalStatus: ExamAttemptStatus | null = null;
    await this.prisma.$transaction(async (tx) => {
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

        await tx.attemptDetail.create({
          data: {
            attemptId,
            questionId: eaq.questionId,
            examAttemptQuestionId: eaq.id,
            studentAnswer: studentAns === undefined ? Prisma.JsonNull : (studentAns as Prisma.InputJsonValue),
            isCorrect,
            scoreEarned,
          },
        });
      }

      const end = new Date();
      /** Khớp docs: nộp bài gắn end_time; trạng thái cuối COMPLETED (chấm tự động) hoặc PENDING_GRADING. */
      const nextStatus = needsManual ? ExamAttemptStatus.PENDING_GRADING : ExamAttemptStatus.COMPLETED;
      finalStatus = nextStatus;

      await tx.examAttempt.update({
        where: { id: attemptId },
        data: {
          endTime: end,
          status: nextStatus,
          totalScore: needsManual ? null : total,
        },
      });
    });

    // Thông báo khi nộp bài: auto-graded → báo đã chấm; cần manual → báo đang chờ chấm.
    const examInfo = await this.prisma.exam.findUnique({
      where: { id: att.examId },
      select: { title: true },
    });
    if (needsManual) {
      await this.notifications.tryCreate({
        userId,
        type: 'ATTEMPT_SUBMITTED',
        title: 'Đã nộp bài, đang chờ chấm',
        body: examInfo?.title
          ? `"${examInfo.title}" đã được gửi và đang chờ giảng viên chấm phần tự luận.`
          : 'Bài của bạn đang chờ giảng viên chấm.',
        link: `/learn/history/${attemptId}`,
        data: { attemptId, examId: att.examId, status: 'PENDING_GRADING' },
      });
    } else {
      await this.notifications.tryCreate({
        userId,
        type: 'ATTEMPT_GRADED',
        title: 'Bài của bạn đã có kết quả',
        body: examInfo?.title
          ? `"${examInfo.title}" đã chấm tự động xong. Nhấn để xem chi tiết.`
          : 'Kết quả đã sẵn sàng.',
        link: `/learn/history/${attemptId}`,
        data: { attemptId, examId: att.examId, score: total.toString() },
      });
    }
    if (finalStatus === ExamAttemptStatus.COMPLETED) {
      await this.recomputeTagMasteryForAttempt(attemptId);
    }
    return this.findOne(attemptId, userId, 'STUDENT');
  }

  private presentAttempt(att: any, strip: boolean) {
    const eaq = (att.examAttemptQuestions || []).map((row: any) => ({
      ...row,
      snapshot: strip ? stripSnapshotForStudent(row.snapshot) : row.snapshot,
    }));
    const submissionFiles = (att.submissionFiles || []).map((f: any) => ({
      ...f,
      // Prisma BigInt không serialize được qua JSON → convert sang string.
      sizeBytes: typeof f.sizeBytes === 'bigint' ? f.sizeBytes.toString() : f.sizeBytes,
    }));
    return { ...att, examAttemptQuestions: eaq, submissionFiles };
  }
}
