import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AssignmentScheduleMode, CourseAssignmentType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWeeklyPlanDto } from './dto/create-weekly-plan.dto';
import { UpdateWeeklyPlanDto } from './dto/update-weekly-plan.dto';

/**
 * Lộ trình tuần của KHOÁ. Mỗi tuần có thể chứa nhiều assignment
 * (ExamCourseAssignment với type=WEEKLY_PLAN, weekNumber=tuần đó).
 *
 * Lịch trình mặc định = RELATIVE (mỗi cohort tự đếm từ Class.startsAt).
 */
@Injectable()
export class CourseWeeklyPlansService {
  constructor(private readonly prisma: PrismaService) {}

  async list(courseId: string) {
    await this.ensureCourseExists(courseId);
    const weeks = await this.prisma.courseWeeklyPlan.findMany({
      where: { courseId },
      orderBy: { weekNumber: 'asc' },
    });
    if (weeks.length === 0) return [];
    const numbers = weeks.map((w) => w.weekNumber);
    const assignments = await this.prisma.examCourseAssignment.findMany({
      where: {
        courseId,
        type: CourseAssignmentType.WEEKLY_PLAN,
        weekNumber: { in: numbers },
      },
      orderBy: [{ weekNumber: 'asc' }, { orderIndex: 'asc' }],
      include: {
        exam: { select: { id: true, title: true, type: true, timeLimitMins: true } },
      },
    });
    const grouped = new Map<number, typeof assignments>();
    for (const a of assignments) {
      if (a.weekNumber == null) continue;
      const arr = grouped.get(a.weekNumber) ?? [];
      arr.push(a);
      grouped.set(a.weekNumber, arr);
    }
    return weeks.map((w) => ({ ...w, assignments: grouped.get(w.weekNumber) ?? [] }));
  }

  async create(courseId: string, dto: CreateWeeklyPlanDto) {
    await this.ensureCourseExists(courseId);
    const scheduleMode = dto.scheduleMode ?? AssignmentScheduleMode.RELATIVE;
    this.validateSchedule(scheduleMode, dto);
    const dup = await this.prisma.courseWeeklyPlan.findUnique({
      where: { courseId_weekNumber: { courseId, weekNumber: dto.weekNumber } },
    });
    if (dup) throw new BadRequestException(`Tuần ${dto.weekNumber} đã tồn tại`);
    return this.prisma.courseWeeklyPlan.create({
      data: {
        courseId,
        weekNumber: dto.weekNumber,
        title: dto.title,
        description: dto.description ?? null,
        scheduleMode,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        offsetStartDays: dto.offsetStartDays ?? this.defaultRelativeStart(dto.weekNumber),
        offsetEndDays: dto.offsetEndDays ?? this.defaultRelativeEnd(dto.weekNumber),
      },
    });
  }

  async update(courseId: string, id: string, dto: UpdateWeeklyPlanDto) {
    const row = await this.prisma.courseWeeklyPlan.findUnique({ where: { id } });
    if (!row || row.courseId !== courseId) throw new NotFoundException('Không tìm thấy tuần');
    const scheduleMode = dto.scheduleMode ?? row.scheduleMode;
    this.validateSchedule(scheduleMode, {
      startsAt: dto.startsAt ?? row.startsAt?.toISOString(),
      endsAt: dto.endsAt ?? row.endsAt?.toISOString(),
      offsetStartDays: dto.offsetStartDays ?? row.offsetStartDays ?? undefined,
      offsetEndDays: dto.offsetEndDays ?? row.offsetEndDays ?? undefined,
    });
    return this.prisma.courseWeeklyPlan.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.scheduleMode !== undefined ? { scheduleMode: dto.scheduleMode } : {}),
        ...(dto.startsAt !== undefined
          ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
          : {}),
        ...(dto.endsAt !== undefined
          ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null }
          : {}),
        ...(dto.offsetStartDays !== undefined ? { offsetStartDays: dto.offsetStartDays } : {}),
        ...(dto.offsetEndDays !== undefined ? { offsetEndDays: dto.offsetEndDays } : {}),
      },
    });
  }

  async remove(courseId: string, id: string) {
    const row = await this.prisma.courseWeeklyPlan.findUnique({ where: { id } });
    if (!row || row.courseId !== courseId) throw new NotFoundException('Không tìm thấy tuần');
    await this.prisma.courseWeeklyPlan.delete({ where: { id } });
    return { ok: true };
  }

  private validateSchedule(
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

  private defaultRelativeStart(weekNumber: number): number {
    return (weekNumber - 1) * 7;
  }

  private defaultRelativeEnd(weekNumber: number): number {
    return weekNumber * 7;
  }

  private async ensureCourseExists(courseId: string) {
    const exists = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('Không tìm thấy khoá');
  }
}
