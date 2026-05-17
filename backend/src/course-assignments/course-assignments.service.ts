import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AssignmentScheduleMode,
  CourseAssignmentType,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAssignmentDto } from './dto/create-assignment.dto';
import { UpdateAssignmentDto } from './dto/update-assignment.dto';

/**
 * Quản lý gán đề (assignment) cho KHOÁ HỌC. Tất cả các lớp (cohort) trong
 * khoá đều inherit. Bao gồm 4 loại:
 * - ASSIGNMENT: bài giao có deadline.
 * - WEEKLY_PLAN: mục trong lộ trình tuần.
 * - PRACTICE_POOL: đề ôn tập tự chọn.
 * - MOCK_SET: bộ đề thi thử có lịch.
 *
 * Lịch trình: ABSOLUTE (cùng deadline mọi lớp) hoặc RELATIVE (offset từ
 * Class.startsAt — mỗi cohort có lịch riêng) hoặc NONE.
 */
@Injectable()
export class CourseAssignmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    courseId: string,
    opts: { type?: CourseAssignmentType; status?: 'upcoming' | 'past' | 'all' } = {},
  ) {
    await this.ensureCourseExists(courseId);
    const where: Prisma.ExamCourseAssignmentWhereInput = { courseId };
    if (opts.type) where.type = opts.type;
    if (opts.status === 'upcoming') {
      where.OR = [
        { scheduleMode: AssignmentScheduleMode.NONE },
        { scheduleMode: AssignmentScheduleMode.RELATIVE },
        {
          AND: [
            { scheduleMode: AssignmentScheduleMode.ABSOLUTE },
            { OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] },
          ],
        },
      ];
    } else if (opts.status === 'past') {
      where.scheduleMode = AssignmentScheduleMode.ABSOLUTE;
      where.endsAt = { lte: new Date() };
    }
    return this.prisma.examCourseAssignment.findMany({
      where,
      orderBy: [
        { weekNumber: 'asc' },
        { orderIndex: 'asc' },
        { endsAt: 'asc' },
        { assignedAt: 'desc' },
      ],
      include: {
        exam: {
          select: {
            id: true,
            title: true,
            type: true,
            timeLimitMins: true,
            status: true,
          },
        },
        assignedByUser: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async findOne(courseId: string, id: string) {
    const row = await this.prisma.examCourseAssignment.findUnique({
      where: { id },
      include: {
        exam: { select: { id: true, title: true, type: true, status: true } },
        assignedByUser: { select: { id: true, fullName: true } },
      },
    });
    if (!row || row.courseId !== courseId) throw new NotFoundException('Không tìm thấy assignment');
    return row;
  }

  async create(courseId: string, assignedBy: string, dto: CreateAssignmentDto) {
    await this.ensureCourseExists(courseId);
    await this.ensureExamPublishable(dto.examId);
    if (dto.type === CourseAssignmentType.WEEKLY_PLAN && !dto.weekNumber) {
      throw new BadRequestException('WEEKLY_PLAN yêu cầu weekNumber');
    }
    const scheduleMode = dto.scheduleMode ?? this.defaultScheduleMode(dto.type);
    this.validateScheduleFields(scheduleMode, dto);

    return this.prisma.examCourseAssignment.create({
      data: {
        courseId,
        examId: dto.examId,
        type: dto.type,
        title: dto.title ?? null,
        isRequired: dto.isRequired ?? false,
        scheduleMode,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        offsetStartDays: dto.offsetStartDays ?? null,
        offsetEndDays: dto.offsetEndDays ?? null,
        weekNumber: dto.weekNumber ?? null,
        orderIndex: dto.orderIndex ?? 0,
        note: dto.note ?? null,
        assignedBy,
      },
    });
  }

  async update(courseId: string, id: string, dto: UpdateAssignmentDto) {
    const existing = await this.findOne(courseId, id);
    const scheduleMode = dto.scheduleMode ?? existing.scheduleMode;
    this.validateScheduleFields(scheduleMode, {
      startsAt: dto.startsAt ?? existing.startsAt?.toISOString(),
      endsAt: dto.endsAt ?? existing.endsAt?.toISOString(),
      offsetStartDays: dto.offsetStartDays ?? existing.offsetStartDays ?? undefined,
      offsetEndDays: dto.offsetEndDays ?? existing.offsetEndDays ?? undefined,
    });
    return this.prisma.examCourseAssignment.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.isRequired !== undefined ? { isRequired: dto.isRequired } : {}),
        ...(dto.scheduleMode !== undefined ? { scheduleMode: dto.scheduleMode } : {}),
        ...(dto.startsAt !== undefined
          ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
          : {}),
        ...(dto.endsAt !== undefined
          ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null }
          : {}),
        ...(dto.offsetStartDays !== undefined ? { offsetStartDays: dto.offsetStartDays } : {}),
        ...(dto.offsetEndDays !== undefined ? { offsetEndDays: dto.offsetEndDays } : {}),
        ...(dto.weekNumber !== undefined ? { weekNumber: dto.weekNumber } : {}),
        ...(dto.orderIndex !== undefined ? { orderIndex: dto.orderIndex } : {}),
        ...(dto.note !== undefined ? { note: dto.note } : {}),
      },
    });
  }

  async remove(courseId: string, id: string) {
    await this.findOne(courseId, id);
    await this.prisma.examCourseAssignment.delete({ where: { id } });
    return { ok: true };
  }

  // ── helpers ──────────────────────────────────────────────────────────────

  private defaultScheduleMode(type: CourseAssignmentType): AssignmentScheduleMode {
    if (type === CourseAssignmentType.PRACTICE_POOL) return AssignmentScheduleMode.NONE;
    if (type === CourseAssignmentType.WEEKLY_PLAN) return AssignmentScheduleMode.RELATIVE;
    return AssignmentScheduleMode.ABSOLUTE;
  }

  private validateScheduleFields(
    mode: AssignmentScheduleMode,
    dto: {
      startsAt?: string | null;
      endsAt?: string | null;
      offsetStartDays?: number | null;
      offsetEndDays?: number | null;
    },
  ) {
    if (mode === AssignmentScheduleMode.ABSOLUTE) {
      if (
        dto.startsAt &&
        dto.endsAt &&
        new Date(dto.startsAt).getTime() >= new Date(dto.endsAt).getTime()
      ) {
        throw new BadRequestException('startsAt phải trước endsAt');
      }
    } else if (mode === AssignmentScheduleMode.RELATIVE) {
      if (
        dto.offsetStartDays != null &&
        dto.offsetEndDays != null &&
        dto.offsetStartDays >= dto.offsetEndDays
      ) {
        throw new BadRequestException('offsetStartDays phải nhỏ hơn offsetEndDays');
      }
    }
  }

  private async ensureCourseExists(courseId: string) {
    const exists = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Không tìm thấy khoá');
  }

  private async ensureExamPublishable(examId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      select: { id: true, status: true, reviewState: true },
    });
    if (!exam) throw new BadRequestException('Đề không tồn tại');
    if (exam.status === 'ARCHIVED') {
      throw new BadRequestException('Không gán đề ARCHIVED cho khoá');
    }
  }
}
