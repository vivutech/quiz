import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ContestStatus,
  ExamDisplayMode,
  ExamStatus,
  ExamType,
  Prisma,
  UserRole,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ExamAttemptsService } from '../exam-attempts/exam-attempts.service';
import { ExamCompositionService } from '../exams/exam-composition.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { CreateContestDto } from './dto/create-contest.dto';
import { UpdateContestDto } from './dto/update-contest.dto';

/**
 * Service quản lý Cuộc thi.
 *
 * Từ tháng 4/2026: Cuộc thi là module độc lập, có câu hỏi và tiêu chí riêng.
 * Triển khai nội bộ: mỗi Contest sở hữu một *internal Exam* (type=CONTEST,
 * contestId=this.id) chứa các slot câu hỏi. Internal exam bị ẩn khỏi UI Đề
 * thi và chỉ được thao tác qua endpoint /contests/:id/questions.
 *
 * Việc reuse Exam làm kho câu hỏi cho phép dùng chung toàn bộ attempt +
 * chấm điểm hiện có mà không duplicate logic.
 */
@Injectable()
export class ContestsService {
  /** Nhãn mặc định cho section duy nhất trong internal exam. */
  private static readonly DEFAULT_SECTION_CODE = 'Q';
  private static readonly DEFAULT_SECTION_TITLE = 'Câu hỏi cuộc thi';

  constructor(
    private readonly prisma: PrismaService,
    private readonly examAttempts: ExamAttemptsService,
    private readonly notifications: NotificationsService,
    private readonly examComposition: ExamCompositionService,
  ) {}

  // ─── Helpers ─────────────────────────────────────────

  private async assertCourseIdsExist(ids: string[]) {
    if (!ids.length) return;
    const uniq = [...new Set(ids)];
    const n = await this.prisma.course.count({ where: { id: { in: uniq } } });
    if (n !== uniq.length) {
      throw new BadRequestException('Một hoặc nhiều khoá học không tồn tại');
    }
  }

  private assertTimeWindow(startAt: Date, endAt: Date) {
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new BadRequestException('Thời gian diễn ra không hợp lệ');
    }
    if (endAt.getTime() <= startAt.getTime()) {
      throw new BadRequestException('Thời gian kết thúc phải sau thời gian bắt đầu');
    }
  }

  private assertLevelRange(min?: number | null, max?: number | null) {
    if (min != null && max != null && min > max) {
      throw new BadRequestException('minLevel không được lớn hơn maxLevel');
    }
  }

  /** Lấy internal exam + section mặc định. Throw nếu thiếu (dữ liệu hỏng). */
  private async getInternalExamOrThrow(contestId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { contestId },
      include: { sections: { orderBy: { orderIndex: 'asc' }, take: 1 } },
    });
    if (!exam) {
      throw new NotFoundException(
        'Cuộc thi chưa có kho câu hỏi (internal exam thiếu)',
      );
    }
    const section = exam.sections[0];
    if (!section) {
      throw new NotFoundException(
        'Cuộc thi thiếu phần câu hỏi mặc định',
      );
    }
    return { exam, section };
  }

  /**
   * Trạng thái Contest nào ứng với trạng thái Exam nào. Cho phép bắt đầu
   * lượt thi chỉ khi PUBLISHED.
   */
  private examStatusFor(contestStatus: ContestStatus): ExamStatus {
    switch (contestStatus) {
      case ContestStatus.PUBLISHED:
        return ExamStatus.PUBLISHED;
      case ContestStatus.ARCHIVED:
        return ExamStatus.ARCHIVED;
      case ContestStatus.DRAFT:
      default:
        return ExamStatus.DRAFT;
    }
  }

  // ─── Admin: CRUD ─────────────────────────────────────

  async listForAdmin(params: { status?: ContestStatus; q?: string }) {
    const where: Prisma.ContestWhereInput = {};
    if (params.status) where.status = params.status;
    if (params.q && params.q.trim()) {
      const q = params.q.trim();
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { code: { contains: q, mode: 'insensitive' } },
        { shortDesc: { contains: q, mode: 'insensitive' } },
      ];
    }
    const rows = await this.prisma.contest.findMany({
      where,
      orderBy: [{ startAt: 'desc' }, { updatedAt: 'desc' }],
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        internalExam: { select: { id: true } },
      },
    });
    // Phase X — questionCount = expectedQuestionCount (count theo mode mỗi
    // section, không phải _count.examQuestions). Bulk fetch để tránh N+1.
    const examIds = rows.map((r) => r.internalExam?.id).filter(Boolean) as string[];
    const counts = await this.examComposition.expectedQuestionCountBulk(examIds);
    return rows.map((r) => ({
      ...r,
      questionCount: r.internalExam ? counts.get(r.internalExam.id) ?? 0 : 0,
    }));
  }

  async findById(id: string) {
    const row = await this.prisma.contest.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        internalExam: {
          select: { id: true, timeLimitMins: true, displayMode: true },
        },
      },
    });
    if (!row) throw new NotFoundException('Không tìm thấy cuộc thi');
    const questionCount = row.internalExam
      ? await this.examComposition.expectedQuestionCount(row.internalExam.id)
      : 0;
    return { ...row, questionCount };
  }

  async create(dto: CreateContestDto, createdById: string) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    this.assertTimeWindow(startAt, endAt);
    this.assertLevelRange(dto.minLevel, dto.maxLevel);

    const courseIds = [...new Set(dto.courseIds ?? [])];
    await this.assertCourseIdsExist(courseIds);

    const timeLimitMins = dto.timeLimitMins ?? null;
    const displayMode = dto.displayMode ?? ExamDisplayMode.ONE_BY_ONE;

    return this.prisma.$transaction(async (tx) => {
      const contest = await tx.contest.create({
        data: {
          title: dto.title,
          code: dto.code ?? null,
          shortDesc: dto.shortDesc ?? null,
          description: dto.description ?? null,
          bannerUrl: dto.bannerUrl ?? null,
          startAt,
          endAt,
          minLevel: dto.minLevel ?? null,
          maxLevel: dto.maxLevel ?? null,
          courseIds: courseIds,
          maxAttemptsPerUser: dto.maxAttemptsPerUser ?? null,
          pickMode: dto.pickMode ?? 'FIXED',
          leaderboardEnabled: dto.leaderboardEnabled ?? true,
          rankCriteria: dto.rankCriteria ?? 'SCORE',
          topN: dto.topN ?? 10,
          announceAfterEnd: dto.announceAfterEnd ?? false,
          showOnHome: dto.showOnHome ?? true,
          showCountdown: dto.showCountdown ?? true,
          featured: dto.featured ?? false,
          allowPreRegister: dto.allowPreRegister ?? false,
          showRegistrants: dto.showRegistrants ?? false,
          registerDeadline: dto.registerDeadline
            ? new Date(dto.registerDeadline)
            : null,
          timeLimitMins,
          displayMode,
          createdById,
        },
      });

      // Tạo internal exam + 1 section mặc định.
      const exam = await tx.exam.create({
        data: {
          title: `[CONTEST] ${contest.title}`,
          type: ExamType.CONTEST,
          status: ExamStatus.DRAFT,
          timeLimitMins,
          displayMode,
          maxAttemptsPerUser: contest.maxAttemptsPerUser,
          contestId: contest.id,
          createdById,
        },
      });
      await tx.examSection.create({
        data: {
          examId: exam.id,
          orderIndex: 0,
          code: ContestsService.DEFAULT_SECTION_CODE,
          title: ContestsService.DEFAULT_SECTION_TITLE,
        },
      });

      return tx.contest.findUnique({
        where: { id: contest.id },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          internalExam: {
            select: { id: true, timeLimitMins: true, displayMode: true },
          },
        },
      });
    });
  }

  async update(id: string, dto: UpdateContestDto) {
    const before = await this.prisma.contest.findUnique({
      where: { id },
      include: { internalExam: { select: { id: true } } },
    });
    if (!before) throw new NotFoundException('Không tìm thấy cuộc thi');

    const startAt = dto.startAt ? new Date(dto.startAt) : before.startAt;
    const endAt = dto.endAt ? new Date(dto.endAt) : before.endAt;
    this.assertTimeWindow(startAt, endAt);

    const minLevel = dto.minLevel === undefined ? before.minLevel : dto.minLevel;
    const maxLevel = dto.maxLevel === undefined ? before.maxLevel : dto.maxLevel;
    this.assertLevelRange(minLevel, maxLevel);

    if (dto.courseIds !== undefined) {
      await this.assertCourseIdsExist(dto.courseIds);
    }

    return this.prisma.$transaction(async (tx) => {
      // Prisma coi `undefined` = "không đổi", `null` = "set null", nên có thể
      // forward thẳng optional fields mà không cần ternary.
      const data: Prisma.ContestUpdateInput = {
        title: dto.title,
        code: dto.code,
        shortDesc: dto.shortDesc,
        description: dto.description,
        bannerUrl: dto.bannerUrl,
        startAt: dto.startAt ? new Date(dto.startAt) : undefined,
        endAt: dto.endAt ? new Date(dto.endAt) : undefined,
        minLevel: dto.minLevel,
        maxLevel: dto.maxLevel,
        courseIds: dto.courseIds,
        maxAttemptsPerUser: dto.maxAttemptsPerUser,
        pickMode: dto.pickMode,
        leaderboardEnabled: dto.leaderboardEnabled,
        rankCriteria: dto.rankCriteria,
        topN: dto.topN,
        announceAfterEnd: dto.announceAfterEnd,
        showOnHome: dto.showOnHome,
        showCountdown: dto.showCountdown,
        featured: dto.featured,
        status: dto.status,
        allowPreRegister: dto.allowPreRegister,
        showRegistrants: dto.showRegistrants,
        registerDeadline: dto.registerDeadline
          ? new Date(dto.registerDeadline)
          : dto.registerDeadline, // giữ nguyên null / undefined
        timeLimitMins: dto.timeLimitMins,
        displayMode: dto.displayMode,
      };

      await tx.contest.update({ where: { id }, data });

      // Sync xuống internal exam các field có ảnh hưởng đến lượt thi.
      if (before.internalExam) {
        const examPatch: Prisma.ExamUpdateInput = {};
        if (dto.title !== undefined) examPatch.title = `[CONTEST] ${dto.title}`;
        if (dto.timeLimitMins !== undefined)
          examPatch.timeLimitMins = dto.timeLimitMins;
        if (dto.displayMode !== undefined) examPatch.displayMode = dto.displayMode;
        if (dto.maxAttemptsPerUser !== undefined)
          examPatch.maxAttemptsPerUser = dto.maxAttemptsPerUser;
        if (dto.status !== undefined)
          examPatch.status = this.examStatusFor(dto.status);
        if (Object.keys(examPatch).length > 0) {
          await tx.exam.update({
            where: { id: before.internalExam.id },
            data: examPatch,
          });
        }
      }

      return tx.contest.findUnique({
        where: { id },
        include: {
          createdBy: { select: { id: true, fullName: true, email: true } },
          internalExam: {
            select: { id: true, timeLimitMins: true, displayMode: true },
          },
        },
      });
    });
  }

  async remove(id: string) {
    await this.findById(id);
    // Internal exam tự cascade nhờ Exam.contestId ON DELETE CASCADE trên FK
    // (xem schema.prisma). Contest.remove sẽ kéo theo xoá exam + sections +
    // examQuestions, nhưng Attempt thì sẽ chặn do Exam.attempts → Restrict.
    // Nếu cần force xoá kể cả đã có lượt thi, phải cascade thủ công.
    await this.prisma.contest.delete({ where: { id } });
    return { ok: true };
  }

  async publish(id: string) {
    const before = await this.findById(id);
    if (before.status === ContestStatus.PUBLISHED) return before;
    const questionCount = before.questionCount;
    if (questionCount === 0) {
      throw new BadRequestException(
        'Cuộc thi phải có ít nhất 1 câu hỏi trước khi publish.',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.contest.update({
        where: { id },
        data: { status: ContestStatus.PUBLISHED },
      });
      if (before.internalExam) {
        await tx.exam.update({
          where: { id: before.internalExam.id },
          data: { status: ExamStatus.PUBLISHED },
        });
      }
    });
    return this.findById(id);
  }

  async archive(id: string) {
    const before = await this.findById(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.contest.update({
        where: { id },
        data: { status: ContestStatus.ARCHIVED },
      });
      if (before.internalExam) {
        await tx.exam.update({
          where: { id: before.internalExam.id },
          data: { status: ExamStatus.ARCHIVED },
        });
      }
    });
    return this.findById(id);
  }

  // ─── Admin: quản lý câu hỏi trong cuộc thi ───────────

  async listQuestions(contestId: string) {
    const { exam } = await this.getInternalExamOrThrow(contestId);
    const slots = await this.prisma.examQuestion.findMany({
      where: { examId: exam.id },
      orderBy: { orderIndex: 'asc' },
      include: {
        question: {
          select: {
            id: true,
            content: true,
            type: true,
            difficulty: true,
            // subject derive qua chapter chain
            chapter: { select: { subject: { select: { id: true, name: true } } } },
          },
        },
      },
    });
    return slots.map((s) => {
      const q = s.question as any;
      const subject = q?.chapter?.subject ?? null;
      const flatQuestion = q ? { ...q, subject, chapter: undefined } : null;
      return {
        id: s.id,
        orderIndex: s.orderIndex,
        points: s.points.toString(),
        question: flatQuestion,
      };
    });
  }

  async addQuestions(
    contestId: string,
    questionIds: string[],
    defaultPoints?: number,
  ) {
    if (!questionIds.length) return { added: 0 };
    const { exam, section } = await this.getInternalExamOrThrow(contestId);

    // Không cho thêm câu đã có.
    const existing = await this.prisma.examQuestion.findMany({
      where: { examId: exam.id, questionId: { in: questionIds } },
      select: { questionId: true },
    });
    const existingIds = new Set(existing.map((e) => e.questionId));
    const fresh = questionIds.filter((q) => !existingIds.has(q));
    if (!fresh.length) return { added: 0 };

    // Validate tồn tại trong Question.
    const found = await this.prisma.question.count({
      where: { id: { in: fresh } },
    });
    if (found !== fresh.length) {
      throw new BadRequestException('Một hoặc nhiều câu hỏi không tồn tại');
    }

    const last = await this.prisma.examQuestion.findFirst({
      where: { examId: exam.id },
      orderBy: { orderIndex: 'desc' },
      select: { orderIndex: true },
    });
    let next = (last?.orderIndex ?? -1) + 1;
    const points = new Prisma.Decimal(defaultPoints ?? 1);

    await this.prisma.examQuestion.createMany({
      data: fresh.map((qid) => ({
        examId: exam.id,
        sectionId: section.id,
        questionId: qid,
        orderIndex: next++,
        points,
      })),
    });
    return { added: fresh.length };
  }

  async removeQuestion(contestId: string, slotId: string) {
    const { exam } = await this.getInternalExamOrThrow(contestId);
    const slot = await this.prisma.examQuestion.findUnique({
      where: { id: slotId },
      select: { examId: true },
    });
    if (!slot || slot.examId !== exam.id) {
      throw new NotFoundException('Không tìm thấy câu hỏi trong cuộc thi');
    }
    await this.prisma.examQuestion.delete({ where: { id: slotId } });
    return { ok: true };
  }

  async updateQuestion(
    contestId: string,
    slotId: string,
    patch: { points?: number },
  ) {
    const { exam } = await this.getInternalExamOrThrow(contestId);
    const slot = await this.prisma.examQuestion.findUnique({
      where: { id: slotId },
      select: { examId: true },
    });
    if (!slot || slot.examId !== exam.id) {
      throw new NotFoundException('Không tìm thấy câu hỏi trong cuộc thi');
    }
    const data: Prisma.ExamQuestionUpdateInput = {};
    if (patch.points !== undefined) {
      data.points = new Prisma.Decimal(patch.points);
    }
    if (Object.keys(data).length === 0) return { ok: true };
    await this.prisma.examQuestion.update({ where: { id: slotId }, data });
    return { ok: true };
  }

  async reorderQuestions(contestId: string, slotIds: string[]) {
    const { exam } = await this.getInternalExamOrThrow(contestId);
    // Validate tất cả slotIds thuộc internal exam.
    const found = await this.prisma.examQuestion.findMany({
      where: { id: { in: slotIds }, examId: exam.id },
      select: { id: true },
    });
    if (found.length !== slotIds.length) {
      throw new BadRequestException(
        'Một hoặc nhiều câu hỏi không thuộc cuộc thi này',
      );
    }
    // Gói trong 1 transaction để reorder atomic.
    await this.prisma.$transaction(
      slotIds.map((slotId, i) =>
        this.prisma.examQuestion.update({
          where: { id: slotId },
          data: { orderIndex: i },
        }),
      ),
    );
    return { ok: true };
  }

  // ─── Learner: danh sách + start attempt ──────────────

  async listForLearner(user: AuthUser, opts: { level?: number } = {}) {
    const now = new Date();
    const rows = await this.prisma.contest.findMany({
      where: {
        status: ContestStatus.PUBLISHED,
        endAt: { gte: now },
      },
      orderBy: { startAt: 'asc' },
      include: {
        internalExam: { select: { id: true, timeLimitMins: true } },
        _count: { select: { registrations: { where: { cancelledAt: null } } } },
        registrations: {
          where: { userId: user.id, cancelledAt: null },
          select: { id: true },
          take: 1,
        },
      },
    });

    // Phase X — bulk count theo mode, sau đó filter "có ≥1 câu" + map shape.
    const examIds = rows.map((c) => c.internalExam?.id).filter(Boolean) as string[];
    const counts = await this.examComposition.expectedQuestionCountBulk(examIds);
    const getCount = (c: (typeof rows)[number]) =>
      c.internalExam ? counts.get(c.internalExam.id) ?? 0 : 0;

    const filtered = rows.filter((c) => {
      if (opts.level != null) {
        if (c.minLevel != null && opts.level < c.minLevel) return false;
        if (c.maxLevel != null && opts.level > c.maxLevel) return false;
      }
      if (c.courseIds && c.courseIds.length > 0) {
        if (!user.courseId) return false;
        if (!c.courseIds.includes(user.courseId)) return false;
      }
      // Bỏ qua cuộc thi chưa có câu hỏi (dữ liệu hỏng / chưa sẵn sàng).
      if (getCount(c) === 0) return false;
      return true;
    });

    const mapShape = (c: (typeof filtered)[number]) => ({
      id: c.id,
      code: c.code,
      title: c.title,
      shortDesc: c.shortDesc,
      bannerUrl: c.bannerUrl,
      startAt: c.startAt,
      endAt: c.endAt,
      maxAttemptsPerUser: c.maxAttemptsPerUser,
      pickMode: c.pickMode,
      featured: c.featured,
      showCountdown: c.showCountdown,
      allowPreRegister: c.allowPreRegister,
      showRegistrants: c.showRegistrants,
      registerDeadline: c.registerDeadline,
      timeLimitMins: c.timeLimitMins ?? c.internalExam?.timeLimitMins ?? null,
      questionCount: getCount(c),
      registrantCount: c._count.registrations,
      isRegistered: (c.registrations?.length ?? 0) > 0,
    });

    const upcoming = filtered.filter((c) => c.startAt > now).map(mapShape);
    const ongoing = filtered
      .filter((c) => c.startAt <= now && c.endAt >= now)
      .map(mapShape);

    return { ongoing, upcoming };
  }

  /**
   * Bắt đầu / tiếp tục lượt thi trong cuộc thi. Kiểm tra rule Contest, rồi
   * delegate xuống ExamAttemptsService.start() với internal exam id.
   */
  async startAttempt(id: string, user: AuthUser) {
    const now = new Date();
    const contest = await this.prisma.contest.findUnique({
      where: { id },
      include: { internalExam: { select: { id: true, status: true } } },
    });
    if (!contest) throw new NotFoundException('Không tìm thấy cuộc thi');
    if (contest.status !== ContestStatus.PUBLISHED) {
      throw new ForbiddenException('Cuộc thi chưa được mở');
    }
    // TEACHER/ADMIN preview: bỏ qua mọi kiểm tra time-window/department —
    // họ chỉ cần test đề chạy đúng. ExamAttemptsService.start() sẽ tự đánh
    // dấu lượt là isPreview=true vì user.role !== 'STUDENT'.
    const isPreview = user.role !== 'STUDENT';
    if (!isPreview) {
      if (now < contest.startAt) {
        throw new BadRequestException('Cuộc thi chưa bắt đầu');
      }
      if (now > contest.endAt) {
        throw new BadRequestException('Cuộc thi đã kết thúc');
      }
      if (
        contest.courseIds.length > 0 &&
        (!user.courseId || !contest.courseIds.includes(user.courseId))
      ) {
        throw new ForbiddenException('Bạn không thuộc khoá học được phép tham gia');
      }
    }
    if (!contest.internalExam) {
      throw new NotFoundException('Cuộc thi chưa có kho câu hỏi');
    }
    return this.examAttempts.start(contest.internalExam.id, user, {
      fromContest: true,
    });
  }

  // ─── Learner: ghi danh trước (pre-registration) ──────

  /**
   * Validate cuộc thi có cho phép ghi danh trước không tại thời điểm `now`.
   * Trả về contest nếu OK, throw nếu không đủ điều kiện.
   */
  private async assertContestOpenForRegistration(
    contestId: string,
    user: AuthUser,
    now: Date,
  ) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
    });
    if (!contest) throw new NotFoundException('Không tìm thấy cuộc thi');
    if (contest.status !== ContestStatus.PUBLISHED) {
      throw new ForbiddenException('Cuộc thi chưa được mở');
    }
    if (!contest.allowPreRegister) {
      throw new BadRequestException('Cuộc thi này không mở ghi danh trước');
    }
    if (now >= contest.startAt) {
      throw new BadRequestException(
        'Cuộc thi đã bắt đầu — không còn nhận ghi danh.',
      );
    }
    const deadline = contest.registerDeadline ?? contest.startAt;
    if (now > deadline) {
      throw new BadRequestException('Đã quá hạn ghi danh');
    }
    if (
      contest.courseIds.length > 0 &&
      (!user.courseId || !contest.courseIds.includes(user.courseId))
    ) {
      throw new ForbiddenException('Bạn không thuộc khoá học được phép tham gia');
    }
    return contest;
  }

  async register(contestId: string, user: AuthUser) {
    const now = new Date();
    const contest = await this.assertContestOpenForRegistration(
      contestId,
      user,
      now,
    );

    // Upsert — nếu trước đó đã ghi danh rồi bị cancel, khôi phục lại.
    const existing = await this.prisma.contestRegistration.findUnique({
      where: { contestId_userId: { contestId, userId: user.id } },
    });

    if (existing && !existing.cancelledAt) {
      return { ok: true, alreadyRegistered: true, registrationId: existing.id };
    }

    const row = existing
      ? await this.prisma.contestRegistration.update({
          where: { id: existing.id },
          data: {
            cancelledAt: null,
            registeredAt: now,
            notifiedStartAt: null,
          },
        })
      : await this.prisma.contestRegistration.create({
          data: { contestId, userId: user.id, registeredAt: now },
        });

    await this.notifications.tryCreate({
      userId: user.id,
      type: 'CONTEST_REMINDER',
      title: `Ghi danh thành công: ${contest.title}`,
      body: `Bạn sẽ được nhắc trước khi cuộc thi bắt đầu lúc ${contest.startAt.toLocaleString('vi-VN')}.`,
      link: '/learn/contest',
      data: { contestId: contest.id, kind: 'REGISTERED' },
    });

    return { ok: true, registrationId: row.id };
  }

  async unregister(contestId: string, user: AuthUser) {
    const existing = await this.prisma.contestRegistration.findUnique({
      where: { contestId_userId: { contestId, userId: user.id } },
    });
    if (!existing || existing.cancelledAt) {
      return { ok: true, cancelled: false };
    }
    const now = new Date();
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      select: { startAt: true },
    });
    if (contest && now >= contest.startAt) {
      throw new BadRequestException(
        'Cuộc thi đã bắt đầu — không thể huỷ ghi danh.',
      );
    }
    await this.prisma.contestRegistration.update({
      where: { id: existing.id },
      data: { cancelledAt: now },
    });
    return { ok: true, cancelled: true };
  }

  /**
   * Danh sách cuộc thi mà chính người dùng đã ghi danh (active, không bao gồm
   * những cuộc thi bị huỷ ghi danh). Trả về cùng shape với listForLearner
   * để dễ render. Bao gồm cả cuộc thi đã kết thúc để học viên xem lịch sử.
   */
  async listMyRegistered(user: AuthUser) {
    const now = new Date();
    const rows = await this.prisma.contest.findMany({
      where: {
        registrations: {
          some: { userId: user.id, cancelledAt: null },
        },
      },
      orderBy: { startAt: 'desc' },
      include: {
        internalExam: { select: { id: true, timeLimitMins: true } },
        _count: { select: { registrations: { where: { cancelledAt: null } } } },
      },
    });

    const examIds = rows.map((c) => c.internalExam?.id).filter(Boolean) as string[];
    const counts = await this.examComposition.expectedQuestionCountBulk(examIds);

    return rows.map((c) => {
      const isOngoing = c.startAt <= now && c.endAt >= now;
      const isUpcoming = c.startAt > now;
      const isEnded = c.endAt < now;
      return {
        id: c.id,
        code: c.code,
        title: c.title,
        shortDesc: c.shortDesc,
        bannerUrl: c.bannerUrl,
        startAt: c.startAt,
        endAt: c.endAt,
        maxAttemptsPerUser: c.maxAttemptsPerUser,
        pickMode: c.pickMode,
        featured: c.featured,
        showCountdown: c.showCountdown,
        allowPreRegister: c.allowPreRegister,
        showRegistrants: c.showRegistrants,
        registerDeadline: c.registerDeadline,
        timeLimitMins: c.timeLimitMins ?? c.internalExam?.timeLimitMins ?? null,
        questionCount: c.internalExam ? counts.get(c.internalExam.id) ?? 0 : 0,
        registrantCount: c._count.registrations,
        isRegistered: true,
        status: isOngoing ? 'ONGOING' : isUpcoming ? 'UPCOMING' : isEnded ? 'ENDED' : 'OTHER',
      };
    });
  }

  /**
   * Chi tiết cuộc thi cho học viên (không cần permission contests:view).
   * Lọc bớt các trường nội bộ và check rằng cuộc thi đang PUBLISHED.
   */
  async findByIdForLearner(id: string, user: AuthUser) {
    const c = await this.prisma.contest.findUnique({
      where: { id },
      include: {
        internalExam: { select: { id: true, timeLimitMins: true, displayMode: true } },
        _count: { select: { registrations: { where: { cancelledAt: null } } } },
        registrations: {
          where: { userId: user.id, cancelledAt: null },
          select: { id: true, registeredAt: true },
          take: 1,
        },
      },
    });
    if (!c) throw new NotFoundException('Không tìm thấy cuộc thi');
    const questionCount = c.internalExam
      ? await this.examComposition.expectedQuestionCount(c.internalExam.id)
      : 0;
    if (c.status !== ContestStatus.PUBLISHED) {
      throw new ForbiddenException('Cuộc thi chưa được mở');
    }
    if (c.courseIds && c.courseIds.length > 0) {
      if (!user.courseId || !c.courseIds.includes(user.courseId)) {
        throw new ForbiddenException('Cuộc thi không dành cho khoá học của bạn');
      }
    }
    const now = new Date();
    const isOngoing = c.startAt <= now && c.endAt >= now;
    const isUpcoming = c.startAt > now;
    const isEnded = c.endAt < now;
    return {
      id: c.id,
      code: c.code,
      title: c.title,
      description: c.description,
      shortDesc: c.shortDesc,
      bannerUrl: c.bannerUrl,
      startAt: c.startAt,
      endAt: c.endAt,
      registerDeadline: c.registerDeadline,
      maxAttemptsPerUser: c.maxAttemptsPerUser,
      pickMode: c.pickMode,
      featured: c.featured,
      showCountdown: c.showCountdown,
      allowPreRegister: c.allowPreRegister,
      showRegistrants: c.showRegistrants,
      announceAfterEnd: c.announceAfterEnd,
      rankCriteria: c.rankCriteria,
      timeLimitMins: c.timeLimitMins ?? c.internalExam?.timeLimitMins ?? null,
      questionCount,
      registrantCount: c._count.registrations,
      isRegistered: (c.registrations?.length ?? 0) > 0,
      registeredAt: c.registrations?.[0]?.registeredAt ?? null,
      status: isOngoing ? 'ONGOING' : isUpcoming ? 'UPCOMING' : isEnded ? 'ENDED' : 'OTHER',
    };
  }

  /**
   * Trạng thái ghi danh + tổng số người đã ghi danh của một cuộc thi.
   * Dùng cho trang chi tiết ở website để render CTA phù hợp.
   */
  async getMyRegistrationStatus(contestId: string, user: AuthUser) {
    const [contest, reg, count] = await Promise.all([
      this.prisma.contest.findUnique({
        where: { id: contestId },
        select: {
          id: true,
          allowPreRegister: true,
          showRegistrants: true,
          registerDeadline: true,
          startAt: true,
          endAt: true,
          status: true,
        },
      }),
      this.prisma.contestRegistration.findUnique({
        where: { contestId_userId: { contestId, userId: user.id } },
        select: { id: true, registeredAt: true, cancelledAt: true },
      }),
      this.prisma.contestRegistration.count({
        where: { contestId, cancelledAt: null },
      }),
    ]);

    if (!contest) throw new NotFoundException('Không tìm thấy cuộc thi');

    return {
      contestId,
      allowPreRegister: contest.allowPreRegister,
      showRegistrants: contest.showRegistrants,
      registerDeadline: contest.registerDeadline,
      registrantCount: count,
      isRegistered: !!reg && !reg.cancelledAt,
      registeredAt: reg && !reg.cancelledAt ? reg.registeredAt : null,
    };
  }

  /**
   * Danh sách người đã ghi danh. Học viên chỉ gọi được khi
   * contest.showRegistrants=true; admin luôn gọi được.
   */
  async listRegistrations(
    contestId: string,
    user: AuthUser,
    opts: { activeOnly?: boolean } = {},
  ) {
    const contest = await this.prisma.contest.findUnique({
      where: { id: contestId },
      select: { id: true, showRegistrants: true, status: true },
    });
    if (!contest) throw new NotFoundException('Không tìm thấy cuộc thi');

    if (user.role === 'STUDENT' && !contest.showRegistrants) {
      throw new ForbiddenException('Cuộc thi này không công khai danh sách ghi danh');
    }

    const where: Prisma.ContestRegistrationWhereInput = { contestId };
    if (opts.activeOnly !== false) where.cancelledAt = null;

    const isAdmin = user.role !== UserRole.STUDENT;
    const rows = await this.prisma.contestRegistration.findMany({
      where,
      orderBy: { registeredAt: 'asc' },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            ...(isAdmin ? { email: true } : {}),
            course: { select: { id: true, name: true } },
          },
        },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      registeredAt: r.registeredAt,
      cancelledAt: r.cancelledAt,
      user: r.user,
    }));
  }
}
