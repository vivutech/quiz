import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCourseDto } from './dto/create-course.dto';
import { UpdateCourseDto } from './dto/update-course.dto';

/**
 * CoursesService — đổi tên từ DepartmentsService.
 *
 * Course là chương trình học, có thể chứa nhiều Class (cohort) chạy ở các
 * thời điểm khác nhau. User được gán trực tiếp vào Course (course_id) hoặc
 * vào Class cụ thể (class_id) — module ClassesService quản phần class.
 */
@Injectable()
export class CoursesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.course.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: { select: { users: true, classes: true } },
      },
    });
  }

  async findOne(id: string) {
    const c = await this.prisma.course.findUnique({
      where: { id },
      include: {
        _count: { select: { users: true, classes: true } },
        users: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
            status: true,
            createdAt: true,
            // Phase 2 (Level axis) — Level hiện tại của user TRONG course này.
            // Filter theo courseId + take 1 vì PK (userId, courseId) đảm bảo
            // tối đa 1 row khớp.
            courseLevels: {
              where: { courseId: id },
              take: 1,
              select: { level: { select: { id: true, code: true, name: true, orderIndex: true } } },
            },
          },
        },
        classes: {
          orderBy: { createdAt: 'desc' },
          include: { _count: { select: { members: true } } },
        },
      },
    });
    if (!c) throw new NotFoundException();
    return {
      ...c,
      users: c.users.map((u) => {
        const { courseLevels, ...rest } = u;
        return { ...rest, level: courseLevels[0]?.level ?? null };
      }),
    };
  }

  create(dto: CreateCourseDto) {
    return this.prisma.course.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
        ...(dto.progressionMode !== undefined ? { progressionMode: dto.progressionMode } : {}),
      },
    });
  }

  async update(id: string, dto: UpdateCourseDto) {
    await this.findOne(id);
    return this.prisma.course.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.progressionMode !== undefined ? { progressionMode: dto.progressionMode } : {}),
      },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.course.delete({ where: { id } });
    return { ok: true };
  }

  async addUsers(courseId: string, userIds: string[]) {
    await this.findOne(courseId);
    const uniq = Array.from(new Set((userIds || []).filter(Boolean)));
    if (!uniq.length) return { ok: true, updated: 0 };
    const res = await this.prisma.user.updateMany({
      where: { id: { in: uniq } },
      data: { courseId },
    });
    return { ok: true, updated: res.count };
  }

  /**
   * Gỡ user khỏi khoá → cascade:
   * - Nếu user.classId thuộc khoá này → clear classId.
   * - Xoá ClassMember pivot cho mọi class thuộc khoá.
   * - Clear User.courseId (set null).
   * Đảm bảo invariant: classId chỉ được set khi user đang trong course chứa class đó.
   */
  async removeUsers(courseId: string, userIds: string[]) {
    await this.findOne(courseId);
    const uniq = Array.from(new Set((userIds || []).filter(Boolean)));
    if (!uniq.length) return { ok: true, removed: 0 };
    const classIdsInCourse = (
      await this.prisma.class.findMany({ where: { courseId }, select: { id: true } })
    ).map((c) => c.id);
    await this.prisma.$transaction(async (tx) => {
      // 1) Xoá ClassMember pivot cho các class trong khoá này.
      if (classIdsInCourse.length) {
        await tx.classMember.deleteMany({
          where: { classId: { in: classIdsInCourse }, userId: { in: uniq } },
        });
      }
      // 2) Clear classId nếu đang trỏ vào class trong khoá này.
      await tx.user.updateMany({
        where: {
          id: { in: uniq },
          classId: classIdsInCourse.length ? { in: classIdsInCourse } : undefined,
        },
        data: { classId: null },
      });
      // 3) Clear courseId.
      await tx.user.updateMany({
        where: { id: { in: uniq }, courseId },
        data: { courseId: null },
      });
    });
    return { ok: true, removed: uniq.length };
  }
}
