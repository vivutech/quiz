import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, ExamType, Prisma } from '@prisma/client';
import type { AuthUser } from '../common/decorators/current-user.decorator';
import { userCanAccessExamByDepartments } from '../common/utils/exam-access.util';
import { parseMatrixRows } from '../common/utils/matrix-config.util';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AddExamQuestionDto } from './dto/add-exam-question.dto';
import { CreateExamDto } from './dto/create-exam.dto';
import { CreateExamSectionDto } from './dto/create-section.dto';
import { CreateQuestionGroupDto } from './dto/create-question-group.dto';
import { PatchQuestionGroupDto } from './dto/patch-question-group.dto';
import { UpdateExamDto } from './dto/update-exam.dto';
import { UpdateExamSectionDto } from './dto/update-section.dto';

@Injectable()
export class ExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async assertDepartmentIdsExist(ids: string[]) {
    if (!ids.length) return;
    const uniq = [...new Set(ids)];
    const n = await this.prisma.department.count({ where: { id: { in: uniq } } });
    if (n !== uniq.length) throw new BadRequestException('Một hoặc nhiều đơn vị không tồn tại');
  }

  async findAllForUser(
    user: AuthUser,
    status?: ExamStatus,
    type?: ExamType,
    opts?: { followedOnly?: boolean },
  ) {
    const where: Prisma.ExamWhereInput = {};
    // Exam nào sở hữu bởi Contest là *internal exam* — chỉ truy cập qua
    // module Cuộc thi, KHÔNG bao giờ xuất hiện ở danh sách "Đề thi".
    where.contestId = null;
    if (user.role === 'STUDENT') {
      where.status = ExamStatus.PUBLISHED;
      if (user.departmentId) {
        where.OR = [
          { examDepartments: { none: {} } },
          { examDepartments: { some: { departmentId: user.departmentId } } },
        ];
      } else {
        where.examDepartments = { none: {} };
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
      //   DEPARTMENT: chỉ user cùng dept
      //   PRIVATE: chỉ creator (nhưng học viên đã bị giới hạn ở danh sách này)
      where.visibility = { in: ['PUBLIC', 'DEPARTMENT'] as const };
    } else if (status) {
      where.status = status;
    }
    if (type) {
      where.type = type;
    }

    // Phase 4 — Topic Follow personalization. When `followedOnly=true`, keep
    // only exams where AT LEAST ONE direct ExamQuestion's question.topicId
    // belongs to a topic the user follows. Group-question subtree is a TODO
    // (rare in practice; group exams typically share topic with their parent
    // ExamQuestion). Falls back gracefully: if user follows 0 topics, return
    // empty rather than the full catalog — the FE toggles back to "Tất cả"
    // on its own when this returns 0 rows.
    if (opts?.followedOnly) {
      const followedTopicIds = await this.prisma.userTopicFollow.findMany({
        where: { userId: user.id },
        select: { topicId: true },
      });
      const ids = followedTopicIds.map((r) => r.topicId);
      if (ids.length === 0) {
        // No follows → return empty deterministically.
        return [];
      }
      where.examQuestions = {
        some: {
          OR: [
            { question: { topicId: { in: ids } } },
            {
              group: {
                members: {
                  some: { question: { topicId: { in: ids } } },
                },
              },
            },
          ],
        },
      };
    }

    const exams = await this.prisma.exam.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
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
        isDynamic: true,
        revealAnswersAfterSubmit: true,
        revealAnswersAt: true,
        createdAt: true,
        updatedAt: true,
        createdBy: { select: { id: true, fullName: true, email: true } },
        examDepartments: {
          select: { department: { select: { id: true, name: true } } },
        },
        _count: { select: { attempts: true } },
      },
    });

    // Gắn cờ `isBookmarked` cho user hiện tại (STUDENT thường dùng; ADMIN/TEACHER
    // cũng có thể ghim đề để xem lại — trả về nhất quán cho mọi role).
    if (!exams.length) return exams.map((e) => ({ ...e, isBookmarked: false }));
    const bookmarks = await this.prisma.examBookmark.findMany({
      where: { userId: user.id, examId: { in: exams.map((e) => e.id) } },
      select: { examId: true },
    });
    const bookmarkedSet = new Set(bookmarks.map((b) => b.examId));
    return exams.map((e) => ({ ...e, isBookmarked: bookmarkedSet.has(e.id) }));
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
    const deptFilter: Prisma.ExamWhereInput =
      user.role === 'STUDENT'
        ? user.departmentId
          ? {
              OR: [
                { examDepartments: { none: {} } },
                { examDepartments: { some: { departmentId: user.departmentId } } },
              ],
            }
          : { examDepartments: { none: {} } }
        : {};

    const rows = await this.prisma.examBookmark.findMany({
      where: {
        userId: user.id,
        exam: {
          contestId: null,
          ...(user.role === 'STUDENT' ? { status: ExamStatus.PUBLISHED } : {}),
          ...deptFilter,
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
            isDynamic: true,
            updatedAt: true,
            createdBy: { select: { id: true, fullName: true, email: true } },
            examDepartments: {
              select: { department: { select: { id: true, name: true } } },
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
        examDepartments: { include: { department: { select: { id: true, name: true } } } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            examQuestionGroups: {
              orderBy: { code: 'asc' },
              include: {
                members: {
                  include: {
                    question: { select: { id: true, content: true, type: true } },
                  },
                },
              },
            },
          },
        },
        examQuestions: {
          orderBy: [{ section: { orderIndex: 'asc' } }, { orderIndex: 'asc' }],
          include: {
            question: { select: { id: true, type: true, content: true, difficulty: true } },
            group: { select: { id: true, code: true, pickCount: true } },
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
      if (!userCanAccessExamByDepartments(user.departmentId, exam.examDepartments)) {
        throw new ForbiddenException('Bạn không thuộc đơn vị được phép thi đề này');
      }
    }
    return exam;
  }

  async create(dto: CreateExamDto, createdById: string) {
    const deptIds = [...new Set(dto.departmentIds ?? [])];
    await this.assertDepartmentIdsExist(deptIds);
    return this.prisma.exam.create({
      data: {
        title: dto.title,
        type: dto.type ?? ExamType.PRACTICE,
        instruction: dto.instruction,
        timeLimitMins: dto.timeLimitMins ?? null,
        maxAttemptsPerUser: dto.maxAttemptsPerUser ?? null,
        availableFrom: dto.availableFrom ? new Date(dto.availableFrom) : null,
        availableUntil: dto.availableUntil ? new Date(dto.availableUntil) : null,
        isDynamic: dto.isDynamic ?? false,
        matrixConfig: dto.matrixConfig as Prisma.InputJsonValue | undefined,
        displayMode: dto.displayMode ?? 'ONE_BY_ONE',
        revealAnswersAfterSubmit: dto.revealAnswersAfterSubmit ?? true,
        revealAnswersAt: dto.revealAnswersAt ? new Date(dto.revealAnswersAt) : null,
        createdById,
        examDepartments: deptIds.length
          ? { create: deptIds.map((departmentId) => ({ departmentId })) }
          : undefined,
      },
      include: {
        examDepartments: { include: { department: { select: { id: true, name: true } } } },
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
    visibility?: 'PRIVATE' | 'DEPARTMENT' | 'PUBLIC';
  }) {
    if (args.questionIds.length < 1) {
      throw new BadRequestException('Đề phải có ít nhất 1 câu.');
    }
    if (args.questionIds.length > 200) {
      throw new BadRequestException('Đề tối đa 200 câu.');
    }

    // Verify all questions exist
    const questions = await this.prisma.question.findMany({
      where: { id: { in: args.questionIds } },
      select: { id: true },
    });
    if (questions.length !== args.questionIds.length) {
      throw new BadRequestException('Một hoặc nhiều câu hỏi không tồn tại.');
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
   */
  async listMyCreatedExams(userId: string) {
    return this.prisma.exam.findMany({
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
        _count: { select: { examQuestions: true, attempts: true } },
      },
    });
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

    const turningOffDynamic = dto.isDynamic === false && before.isDynamic === true;

    // Tắt đề động: chỉ khi ma trận không còn dòng chủ đề; sau đó xóa phần AUTO do hệ thống tạo.
    if (turningOffDynamic) {
      const effectiveRows =
        dto.matrixConfig !== undefined
          ? parseMatrixRows(dto.matrixConfig)
          : parseMatrixRows(before.matrixConfig);
      if (effectiveRows.length > 0) {
        throw new BadRequestException('Xóa hết dòng ma trận (chủ đề) trước khi tắt đề động.');
      }
    }

    // Chỉ áp khi *bật* đề động lần đầu (false → true). Khi đã động + đã có section AUTO, vẫn cho PATCH ma trận.
    if (dto.isDynamic === true && before.isDynamic === false) {
      if (before._count.sections > 0) {
        throw new BadRequestException(
          'Đề đã có phần thi. Xóa hết phần thi (và pool/slot liên quan) trước khi bật đề động.',
        );
      }
      if (before._count.examQuestions > 0) {
        throw new BadRequestException('Đang có slot câu trong đề. Xóa hết slot trước khi bật đề động.');
      }
    }

    if (dto.departmentIds !== undefined) {
      const deptIds = [...new Set(dto.departmentIds)];
      await this.assertDepartmentIdsExist(deptIds);
    }

    const data: Prisma.ExamUpdateInput = {
      title: dto.title,
      type: dto.type,
      instruction: dto.instruction,
      timeLimitMins: dto.timeLimitMins,
      isDynamic: dto.isDynamic,
      matrixConfig: turningOffDynamic
        ? Prisma.JsonNull
        : (dto.matrixConfig as Prisma.InputJsonValue | undefined),
      displayMode: dto.displayMode,
      status: dto.status,
    };
    if (dto.maxAttemptsPerUser !== undefined) {
      data.maxAttemptsPerUser = dto.maxAttemptsPerUser;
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

    // Run exam update and department replacement atomically so a partial
    // failure (e.g. an invalid departmentId) never leaves the exam in an
    // inconsistent state.
    const { isDynamic: isDynamicAfter } = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.exam.update({ where: { id }, data });

      if (dto.departmentIds !== undefined) {
        const deptIds = [...new Set(dto.departmentIds)];
        await tx.examDepartment.deleteMany({ where: { examId: id } });
        if (deptIds.length) {
          await tx.examDepartment.createMany({
            data: deptIds.map((departmentId) => ({ examId: id, departmentId })),
          });
        }
      }

      return updated;
    });

    if (turningOffDynamic) {
      await this.deleteAutoDynamicSections(id);
    }

    if (isDynamicAfter) {
      const n = await this.prisma.examSection.count({ where: { examId: id } });
      if (n === 0) {
        await this.ensureDefaultDynamicSection(id);
      }
    }

    return this.prisma.exam.findUniqueOrThrow({
      where: { id },
      include: {
        examDepartments: { include: { department: { select: { id: true, name: true } } } },
        createdBy: { select: { id: true, fullName: true, email: true } },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            examQuestionGroups: {
              orderBy: { code: 'asc' },
              include: {
                members: {
                  include: {
                    question: { select: { id: true, content: true, type: true } },
                  },
                },
              },
            },
          },
        },
        examQuestions: {
          orderBy: [{ section: { orderIndex: 'asc' } }, { orderIndex: 'asc' }],
          include: {
            question: { select: { id: true, type: true, content: true, difficulty: true } },
            group: { select: { id: true, code: true, pickCount: true } },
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

  async publish(id: string) {
    let exam = await this.prisma.exam.findUnique({
      where: { id },
      include: { sections: { select: { id: true } } },
    });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    const count = await this.prisma.examQuestion.count({ where: { examId: id } });
    const matrixRows = parseMatrixRows(exam.matrixConfig);
    if (exam.isDynamic && matrixRows.length > 0 && exam.sections.length === 0) {
      await this.ensureDefaultDynamicSection(exam.id);
      exam = await this.prisma.exam.findUnique({
        where: { id },
        include: { sections: { select: { id: true } } },
      });
      if (!exam) throw new NotFoundException('Không tìm thấy đề');
    }
    const okDynamic = exam.isDynamic && matrixRows.length > 0 && exam.sections.length > 0;
    if (count === 0 && !okDynamic) {
      throw new BadRequestException(
        'Cần ít nhất một slot câu trong đề, hoặc đề động có matrix_config.rows và ít nhất một phần thi',
      );
    }
    const published = await this.prisma.exam.update({
      where: { id: exam.id },
      data: { status: ExamStatus.PUBLISHED },
      include: {
        examDepartments: { select: { departmentId: true } },
      },
    });

    // Fan-out thông báo tới học viên được quyền thấy đề này.
    // Nếu không gán đơn vị nào → mọi học viên; có gán → chỉ các đơn vị đó.
    const deptIds = published.examDepartments.map((x) => x.departmentId);
    const recipients = await this.prisma.user.findMany({
      where: {
        role: 'STUDENT',
        status: 'ACTIVE',
        ...(deptIds.length > 0 ? { departmentId: { in: deptIds } } : {}),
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

    return published;
  }

  async addSection(examId: string, dto: CreateExamSectionDto) {
    const ex = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { isDynamic: true },
    });
    if (!ex) throw new NotFoundException('Không tìm thấy đề');
    if (ex.isDynamic) {
      throw new BadRequestException(
        'Đề động chỉ dùng một phần thi do hệ thống tạo (AUTO). Không thêm phần thi thủ công.',
      );
    }
    return this.prisma.examSection.create({
      data: {
        examId,
        orderIndex: dto.orderIndex,
        code: dto.code,
        title: dto.title,
        instruction: dto.instruction,
        timeLimitMins: dto.timeLimitMins ?? null,
        maxScore: dto.maxScore != null ? new Prisma.Decimal(dto.maxScore) : null,
      },
    });
  }

  async updateSection(sectionId: string, dto: UpdateExamSectionDto) {
    const sec = await this.prisma.examSection.findUnique({ where: { id: sectionId } });
    if (!sec) throw new NotFoundException('Không tìm thấy phần thi');
    return this.prisma.examSection.update({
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
      include: {
        exam: { select: { isDynamic: true } },
        _count: { select: { examQuestionGroups: true, examQuestions: true } },
      },
    });
    if (!sec) throw new NotFoundException('Không tìm thấy phần thi');
    if (sec.exam.isDynamic) {
      throw new BadRequestException(
        'Đề động dùng phần thi do hệ thống tạo. Tắt đề động trước nếu cần xóa phần thi.',
      );
    }
    if (sec._count.examQuestionGroups > 0) {
      throw new BadRequestException('Hãy xóa hết pool trong phần thi trước.');
    }
    if (sec._count.examQuestions > 0) {
      throw new BadRequestException('Hãy xóa hết slot câu trong phần trước.');
    }
    await this.prisma.examSection.delete({ where: { id: sectionId } });
    return { ok: true };
  }

  /** Xóa pool: xóa slot trỏ tới pool trước, rồi xóa group. */
  async removeQuestionGroup(groupId: string) {
    const g = await this.prisma.examQuestionGroup.findUnique({
      where: { id: groupId },
    });
    if (!g) throw new NotFoundException('Không tìm thấy pool');
    await this.prisma.examQuestion.deleteMany({ where: { groupId } });
    await this.prisma.examQuestionGroupMember.deleteMany({ where: { groupId } });
    await this.prisma.examQuestionGroup.delete({ where: { id: groupId } });
    return { ok: true };
  }

  async addQuestionGroup(sectionId: string, dto: CreateQuestionGroupDto) {
    const sec = await this.prisma.examSection.findUnique({ where: { id: sectionId } });
    if (!sec) throw new NotFoundException('Không tìm thấy phần thi');
    return this.prisma.examQuestionGroup.create({
      data: {
        sectionId,
        code: dto.code,
        pickCount: dto.pickCount,
      },
    });
  }

  async addGroupMember(groupId: string, questionId: string) {
    await this.prisma.examQuestionGroup.findUniqueOrThrow({ where: { id: groupId } });
    return this.prisma.examQuestionGroupMember.create({
      data: { groupId, questionId },
    });
  }

  async removeGroupMember(groupId: string, questionId: string) {
    await this.prisma.examQuestionGroupMember.delete({
      where: { groupId_questionId: { groupId, questionId } },
    });
    return { ok: true };
  }

  async patchQuestionGroup(groupId: string, dto: PatchQuestionGroupDto) {
    const g = await this.prisma.examQuestionGroup.findUnique({ where: { id: groupId } });
    if (!g) throw new NotFoundException('Không tìm thấy pool');
    return this.prisma.examQuestionGroup.update({
      where: { id: groupId },
      data: {
        pickCount: dto.pickCount ?? undefined,
      },
      select: { id: true, code: true, pickCount: true },
    });
  }

  async addExamQuestion(examId: string, dto: AddExamQuestionDto) {
    const exam = await this.ensureExam(examId);
    const section = await this.prisma.examSection.findFirst({
      where: { id: dto.sectionId, examId: exam.id },
    });
    if (!section) throw new BadRequestException('section_id không thuộc đề này');

    if (dto.groupId && dto.questionId) {
      throw new BadRequestException('Chỉ đặt groupId hoặc questionId, không cả hai cho slot pool');
    }
    if (dto.groupId) {
      const g = await this.prisma.examQuestionGroup.findFirst({
        where: { id: dto.groupId, sectionId: section.id },
      });
      if (!g) throw new BadRequestException('group_id không thuộc phần này');
    }

    return this.prisma.examQuestion.create({
      data: {
        examId,
        sectionId: dto.sectionId,
        orderIndex: dto.orderIndex,
        points: new Prisma.Decimal(dto.points),
        questionId: dto.questionId ?? null,
        groupId: dto.groupId ?? null,
      },
      include: {
        question: { select: { id: true, type: true, content: true } },
        group: true,
      },
    });
  }

  async updateExamQuestionSlot(slotId: string, body: { orderIndex?: number; points?: number; snapshot?: unknown }) {
    await this.prisma.examQuestion.findUniqueOrThrow({ where: { id: slotId } });
    return this.prisma.examQuestion.update({
      where: { id: slotId },
      data: {
        orderIndex: body.orderIndex,
        points: body.points != null ? new Prisma.Decimal(body.points) : undefined,
        snapshot: body.snapshot as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async removeExamQuestionSlot(slotId: string) {
    await this.prisma.examQuestion.delete({ where: { id: slotId } });
    return { ok: true };
  }

  private async ensureExam(id: string) {
    const exam = await this.prisma.exam.findUnique({ where: { id } });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    return exam;
  }

  /** Một phần thi mặc định cho đề động (đủ điều kiện publish/start). */
  private async ensureDefaultDynamicSection(examId: string) {
    return this.prisma.examSection.create({
      data: {
        examId,
        orderIndex: 0,
        code: 'AUTO',
        title: 'Phần tự động',
        instruction: null,
      },
    });
  }

  /** Phần thi do hệ thống tạo khi bật đề động (mã cố định AUTO). */
  private async deleteAutoDynamicSections(examId: string) {
    await this.prisma.examSection.deleteMany({
      where: { examId, code: 'AUTO' },
    });
  }
}
