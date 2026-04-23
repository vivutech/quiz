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
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ExamAttemptsService } from '../exam-attempts/exam-attempts.service';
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
  ) {}

  // ─── Helpers ─────────────────────────────────────────

  private async assertDepartmentIdsExist(ids: string[]) {
    if (!ids.length) return;
    const uniq = [...new Set(ids)];
    const n = await this.prisma.department.count({ where: { id: { in: uniq } } });
    if (n !== uniq.length) {
      throw new BadRequestException('Một hoặc nhiều đơn vị không tồn tại');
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
        internalExam: { select: { _count: { select: { examQuestions: true } } } },
      },
    });
    return rows.map((r) => ({
      ...r,
      questionCount: r.internalExam?._count.examQuestions ?? 0,
    }));
  }

  async findById(id: string) {
    const row = await this.prisma.contest.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, fullName: true, email: true } },
        internalExam: {
          select: {
            id: true,
            timeLimitMins: true,
            displayMode: true,
            _count: { select: { examQuestions: true } },
          },
        },
      },
    });
    if (!row) throw new NotFoundException('Không tìm thấy cuộc thi');
    return {
      ...row,
      questionCount: row.internalExam?._count.examQuestions ?? 0,
    };
  }

  async create(dto: CreateContestDto, createdById: string) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);
    this.assertTimeWindow(startAt, endAt);
    this.assertLevelRange(dto.minLevel, dto.maxLevel);

    const deptIds = [...new Set(dto.departmentIds ?? [])];
    await this.assertDepartmentIdsExist(deptIds);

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
          departmentIds: deptIds,
          maxAttemptsPerUser: dto.maxAttemptsPerUser ?? null,
          pickMode: dto.pickMode ?? 'FIXED',
          leaderboardEnabled: dto.leaderboardEnabled ?? true,
          rankCriteria: dto.rankCriteria ?? 'SCORE',
          topN: dto.topN ?? 10,
          announceAfterEnd: dto.announceAfterEnd ?? false,
          showOnHome: dto.showOnHome ?? true,
          showCountdown: dto.showCountdown ?? true,
          featured: dto.featured ?? false,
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
            select: {
              id: true,
              timeLimitMins: true,
              displayMode: true,
              _count: { select: { examQuestions: true } },
            },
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

    if (dto.departmentIds !== undefined) {
      await this.assertDepartmentIdsExist(dto.departmentIds);
    }

    return this.prisma.$transaction(async (tx) => {
      const data: Prisma.ContestUpdateInput = {
        title: dto.title,
        code: dto.code === undefined ? undefined : dto.code,
        shortDesc: dto.shortDesc === undefined ? undefined : dto.shortDesc,
        description: dto.description === undefined ? undefined : dto.description,
        bannerUrl: dto.bannerUrl === undefined ? undefined : dto.bannerUrl,
        startAt: dto.startAt ? new Date(dto.startAt) : undefined,
        endAt: dto.endAt ? new Date(dto.endAt) : undefined,
        minLevel: dto.minLevel === undefined ? undefined : dto.minLevel,
        maxLevel: dto.maxLevel === undefined ? undefined : dto.maxLevel,
        departmentIds: dto.departmentIds,
        maxAttemptsPerUser:
          dto.maxAttemptsPerUser === undefined ? undefined : dto.maxAttemptsPerUser,
        pickMode: dto.pickMode,
        leaderboardEnabled: dto.leaderboardEnabled,
        rankCriteria: dto.rankCriteria,
        topN: dto.topN,
        announceAfterEnd: dto.announceAfterEnd,
        showOnHome: dto.showOnHome,
        showCountdown: dto.showCountdown,
        featured: dto.featured,
        status: dto.status,
        timeLimitMins:
          dto.timeLimitMins === undefined ? undefined : dto.timeLimitMins,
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
            select: {
              id: true,
              timeLimitMins: true,
              displayMode: true,
              _count: { select: { examQuestions: true } },
            },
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
    return this.prisma.$transaction(async (tx) => {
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
      return this.findById(id);
    });
  }

  async archive(id: string) {
    const before = await this.findById(id);
    return this.prisma.$transaction(async (tx) => {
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
      return this.findById(id);
    });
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
            topic: { select: { id: true, name: true } },
          },
        },
      },
    });
    return slots.map((s) => ({
      id: s.id,
      orderIndex: s.orderIndex,
      points: s.points.toString(),
      question: s.question,
    }));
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
    // Sử dụng 2-phase update để né unique constraint (examId, orderIndex).
    // ExamQuestion không có unique trên (examId, orderIndex) nên có thể
    // update trực tiếp, nhưng giữ nhịp transaction cho an toàn.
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
        internalExam: {
          select: {
            id: true,
            timeLimitMins: true,
            _count: { select: { examQuestions: true } },
          },
        },
      },
    });

    const filtered = rows.filter((c) => {
      if (opts.level != null) {
        if (c.minLevel != null && opts.level < c.minLevel) return false;
        if (c.maxLevel != null && opts.level > c.maxLevel) return false;
      }
      if (c.departmentIds && c.departmentIds.length > 0) {
        if (!user.departmentId) return false;
        if (!c.departmentIds.includes(user.departmentId)) return false;
      }
      // Bỏ qua cuộc thi chưa có câu hỏi (dữ liệu hỏng / chưa sẵn sàng).
      if ((c.internalExam?._count.examQuestions ?? 0) === 0) return false;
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
      timeLimitMins: c.timeLimitMins ?? c.internalExam?.timeLimitMins ?? null,
      questionCount: c.internalExam?._count.examQuestions ?? 0,
    });

    const upcoming = filtered.filter((c) => c.startAt > now).map(mapShape);
    const ongoing = filtered
      .filter((c) => c.startAt <= now && c.endAt >= now)
      .map(mapShape);

    return { ongoing, upcoming };
  }

  async findByIdForLearner(id: string, user: AuthUser) {
    const contest = await this.findById(id);
    if (contest.status !== ContestStatus.PUBLISHED) {
      throw new ForbiddenException('Cuộc thi chưa được mở');
    }
    if (
      contest.departmentIds.length > 0 &&
      (!user.departmentId || !contest.departmentIds.includes(user.departmentId))
    ) {
      throw new ForbiddenException('Bạn không thuộc đơn vị được phép tham gia');
    }
    return contest;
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
    if (now < contest.startAt) {
      throw new BadRequestException('Cuộc thi chưa bắt đầu');
    }
    if (now > contest.endAt) {
      throw new BadRequestException('Cuộc thi đã kết thúc');
    }
    if (
      contest.departmentIds.length > 0 &&
      (!user.departmentId || !contest.departmentIds.includes(user.departmentId))
    ) {
      throw new ForbiddenException('Bạn không thuộc đơn vị được phép tham gia');
    }
    if (!contest.internalExam) {
      throw new NotFoundException('Cuộc thi chưa có kho câu hỏi');
    }
    return this.examAttempts.start(contest.internalExam.id, user);
  }
}
