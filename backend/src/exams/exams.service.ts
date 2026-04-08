import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ExamStatus, Prisma } from '@prisma/client';
import { parseMatrixRows } from '../common/utils/matrix-config.util';
import { PrismaService } from '../prisma/prisma.service';
import { AddExamQuestionDto } from './dto/add-exam-question.dto';
import { CreateExamDto } from './dto/create-exam.dto';
import { CreateExamSectionDto } from './dto/create-section.dto';
import { CreateQuestionGroupDto } from './dto/create-question-group.dto';
import { UpdateExamDto } from './dto/update-exam.dto';
import { UpdateExamSectionDto } from './dto/update-section.dto';

@Injectable()
export class ExamsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllForRole(role: string, status?: ExamStatus) {
    const where: Prisma.ExamWhereInput = {};
    if (role === 'STUDENT') {
      where.status = ExamStatus.PUBLISHED;
    } else if (status) {
      where.status = status;
    }
    return this.prisma.exam.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        status: true,
        timeLimitMins: true,
        displayMode: true,
        isDynamic: true,
        createdAt: true,
        updatedAt: true,
        createdBy: { select: { id: true, fullName: true, email: true } },
        _count: { select: { attempts: true } },
      },
    });
  }

  async findOne(id: string, role: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      include: {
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
    if (role === 'STUDENT' && exam.status !== ExamStatus.PUBLISHED) {
      throw new ForbiddenException('Đề chưa được xuất bản');
    }
    return exam;
  }

  async create(dto: CreateExamDto, createdById: string) {
    return this.prisma.exam.create({
      data: {
        title: dto.title,
        instruction: dto.instruction,
        timeLimitMins: dto.timeLimitMins ?? null,
        isDynamic: dto.isDynamic ?? false,
        matrixConfig: dto.matrixConfig as Prisma.InputJsonValue | undefined,
        displayMode: dto.displayMode ?? 'ONE_BY_ONE',
        createdById,
      },
    });
  }

  async update(id: string, dto: UpdateExamDto) {
    await this.ensureExam(id);
    return this.prisma.exam.update({
      where: { id },
      data: {
        title: dto.title,
        instruction: dto.instruction,
        timeLimitMins: dto.timeLimitMins,
        isDynamic: dto.isDynamic,
        matrixConfig: dto.matrixConfig as Prisma.InputJsonValue | undefined,
        displayMode: dto.displayMode,
        status: dto.status,
      },
    });
  }

  async remove(id: string) {
    await this.ensureExam(id);
    await this.prisma.exam.delete({ where: { id } });
    return { ok: true };
  }

  async publish(id: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id },
      include: { sections: { select: { id: true } } },
    });
    if (!exam) throw new NotFoundException('Không tìm thấy đề');
    const count = await this.prisma.examQuestion.count({ where: { examId: id } });
    const matrixRows = parseMatrixRows(exam.matrixConfig);
    const okDynamic = exam.isDynamic && matrixRows.length > 0 && exam.sections.length > 0;
    if (count === 0 && !okDynamic) {
      throw new BadRequestException(
        'Cần ít nhất một slot câu trong đề, hoặc đề động có matrix_config.rows và ít nhất một phần thi',
      );
    }
    return this.prisma.exam.update({
      where: { id: exam.id },
      data: { status: ExamStatus.PUBLISHED },
    });
  }

  async addSection(examId: string, dto: CreateExamSectionDto) {
    await this.ensureExam(examId);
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

  async removeSection(sectionId: string) {
    await this.prisma.examSection.findUniqueOrThrow({ where: { id: sectionId } });
    await this.prisma.examSection.delete({ where: { id: sectionId } });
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
}
