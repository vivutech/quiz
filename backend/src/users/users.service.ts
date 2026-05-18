import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const publicSelect = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  status: true,
  courseId: true,
  // Profile extended
  avatarUrl: true,
  coverUrl: true,
  bio: true,
  location: true,
  dateOfBirth: true,
  gender: true,
  website: true,
  socialLinks: true,
  createdAt: true,
  updatedAt: true,
  course: { select: { id: true, name: true } },
  userRoles: { select: { role: { select: { id: true, code: true, name: true } } } },
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findMe(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: publicSelect,
    });
  }

  /** Self-service: update own profile (fullName / email / phone only). */
  async updateMe(userId: string, dto: UpdateMeDto) {
    const u = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (dto.email && dto.email.trim().toLowerCase() !== u.email) {
      const clash = await this.prisma.user.findUnique({ where: { email: dto.email.trim().toLowerCase() } });
      if (clash) throw new ConflictException('Email đã tồn tại');
    }
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        fullName: dto.fullName,
        email: dto.email?.trim().toLowerCase(),
        phone: dto.phone,
        avatarUrl: dto.avatarUrl,
        coverUrl: dto.coverUrl,
        bio: dto.bio,
        location: dto.location,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        gender: dto.gender,
        website: dto.website,
        socialLinks: dto.socialLinks ?? undefined,
      },
      select: publicSelect,
    });
  }

  /** Self-service: change own password (requires current password). */
  async changePassword(userId: string, dto: ChangePasswordDto) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });
    const valid = await bcrypt.compare(dto.currentPassword, u.passwordHash ?? '');
    if (!valid) throw new BadRequestException('Mật khẩu hiện tại không đúng');
    const passwordHash = await bcrypt.hash(dto.newPassword, 10);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    return { ok: true };
  }

  findAll(opts: { search?: string; role?: string; courseId?: string; limit?: number } = {}) {
    const where: Prisma.UserWhereInput = {};
    if (opts.role) where.role = opts.role as Prisma.UserWhereInput['role'];
    if (opts.courseId) where.courseId = opts.courseId;
    if (opts.search) {
      const q = opts.search.trim();
      if (q) {
        where.OR = [
          { fullName: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
        ];
      }
    }
    return this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: opts.limit && opts.limit > 0 ? Math.min(200, opts.limit) : undefined,
      select: publicSelect,
    });
  }

  async findOne(id: string) {
    const row = await this.prisma.user.findUnique({
      where: { id },
      select: publicSelect,
    });
    if (!row) throw new NotFoundException();
    return row;
  }

  async create(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const clash = await this.prisma.user.findUnique({ where: { email } });
    if (clash) throw new ConflictException('Email đã tồn tại');
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const roleIds = dto.roleIds ?? [];
    if (roleIds.length) {
      const roles = await this.prisma.role.findMany({ where: { id: { in: roleIds } }, select: { id: true } });
      const ok = new Set(roles.map((r) => r.id));
      const missing = roleIds.filter((id) => !ok.has(id));
      if (missing.length) throw new ConflictException('Có role không tồn tại');
    }
    return this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName,
        passwordHash,
        role: dto.role,
        status: dto.status ?? 'ACTIVE',
        courseId: dto.courseId === undefined ? undefined : dto.courseId,
        userRoles: roleIds.length
          ? { create: roleIds.map((roleId) => ({ role: { connect: { id: roleId } } })) }
          : undefined,
      },
      select: publicSelect,
    });
  }

  async update(id: string, dto: UpdateUserDto) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) throw new NotFoundException();
    // Normalise email before comparing so "Foo@Bar.COM" isn't treated as different from "foo@bar.com"
    if (dto.email && dto.email.trim().toLowerCase() !== u.email) {
      const clash = await this.prisma.user.findUnique({ where: { email: dto.email.trim().toLowerCase() } });
      if (clash) throw new ConflictException('Email đã tồn tại');
    }
    if (dto.roleIds) {
      const roleIds = dto.roleIds ?? [];
      const roles = await this.prisma.role.findMany({ where: { id: { in: roleIds } }, select: { id: true } });
      const ok = new Set(roles.map((r) => r.id));
      const missing = roleIds.filter((rid) => !ok.has(rid));
      if (missing.length) throw new ConflictException('Có role không tồn tại');
      await this.prisma.userRoleLink.deleteMany({ where: { userId: id } });
      await this.prisma.user.update({
        where: { id },
        data: {
          fullName: dto.fullName,
          email: dto.email?.trim().toLowerCase(),
          role: dto.role,
          status: dto.status,
          courseId: dto.courseId === undefined ? undefined : dto.courseId,
          userRoles: roleIds.length
            ? { create: roleIds.map((roleId) => ({ role: { connect: { id: roleId } } })) }
            : undefined,
        },
      });
      return this.findOne(id);
    }
    return this.prisma.user.update({
      where: { id },
      data: {
        fullName: dto.fullName,
        email: dto.email?.trim().toLowerCase(),
        role: dto.role,
        status: dto.status,
        courseId: dto.courseId === undefined ? undefined : dto.courseId,
      },
      select: publicSelect,
    });
  }

  async remove(id: string) {
    await this.prisma.user.findUniqueOrThrow({ where: { id } });
    await this.prisma.user.delete({ where: { id } });
    return { ok: true };
  }

  /** Đặt mật khẩu mới (admin reset) — optional */
  async setPassword(id: string, plain: string) {
    await this.prisma.user.findUniqueOrThrow({ where: { id } });
    const passwordHash = await bcrypt.hash(plain, 10);
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
    return { ok: true };
  }

  // ──────────────────────────────────────────────────────────────────────
  // M2-5: Student-facing aggregation endpoints (course/class/feed/assignments)
  // ──────────────────────────────────────────────────────────────────────

  /** Khoá học HV đang theo. Single membership qua User.courseId. */
  async listMyCourses(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        courseId: true,
        course: {
          select: {
            id: true,
            name: true,
            description: true,
            _count: { select: { classes: true, assignments: true } },
          },
        },
      },
    });
    return u?.course ? [u.course] : [];
  }

  /** Lớp của HV. Trả array để mở rộng tương lai (multi-class). */
  async listMyClasses(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        primaryClass: {
          select: {
            id: true,
            name: true,
            courseId: true,
            startsAt: true,
            course: { select: { id: true, name: true } },
            _count: { select: { members: true } },
          },
        },
      },
    });
    return u?.primaryClass ? [u.primaryClass] : [];
  }

  /**
   * Hero data cho `/learn/classes/[id]`: tuần hiện tại + 3 assignments
   * sắp đến hạn + 1 mock set sắp diễn ra (nếu có).
   */
  async getMyClassFeed(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { courseId: true, primaryClass: { select: { id: true, startsAt: true } } },
    });
    if (!u?.courseId) return { currentWeek: null, upcoming: [], mockUpcoming: null };

    const now = new Date();
    const classStart = u.primaryClass?.startsAt;

    // Current week derive từ class.startsAt nếu RELATIVE; fallback: tuần 1.
    let currentWeek: { weekNumber: number; title: string } | null = null;
    if (classStart) {
      const daysSince = Math.floor((now.getTime() - classStart.getTime()) / 86400000);
      const weekNum = Math.max(1, Math.floor(daysSince / 7) + 1);
      const plan = await this.prisma.courseWeeklyPlan.findFirst({
        where: { courseId: u.courseId, weekNumber: weekNum },
        select: { weekNumber: true, title: true },
      });
      currentWeek = plan ?? { weekNumber: weekNum, title: `Tuần ${weekNum}` };
    }

    // 3 assignments sắp đến hạn (ABSOLUTE endsAt > now, sort asc)
    const upcoming = await this.prisma.examCourseAssignment.findMany({
      where: {
        courseId: u.courseId,
        type: { in: ['ASSIGNMENT', 'WEEKLY_PLAN'] },
        scheduleMode: 'ABSOLUTE',
        endsAt: { gt: now },
      },
      orderBy: { endsAt: 'asc' },
      take: 3,
      select: {
        id: true,
        title: true,
        type: true,
        endsAt: true,
        isRequired: true,
        exam: { select: { id: true, title: true, timeLimitMins: true } },
      },
    });

    // 1 mock set sắp diễn ra
    const mockUpcoming = await this.prisma.examCourseAssignment.findFirst({
      where: {
        courseId: u.courseId,
        type: 'MOCK_SET',
        scheduleMode: 'ABSOLUTE',
        startsAt: { gt: now },
      },
      orderBy: { startsAt: 'asc' },
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        exam: { select: { id: true, title: true, timeLimitMins: true } },
      },
    });

    return { currentWeek, upcoming, mockUpcoming };
  }

  /**
   * List assignments của HV với computed status:
   * - upcoming: now < endsAt, chưa làm xong
   * - overdue: endsAt < now, chưa làm xong
   * - done: đã có ExamAttempt status COMPLETED
   */
  async listMyAssignments(userId: string, status?: 'upcoming' | 'overdue' | 'done') {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { courseId: true },
    });
    if (!u?.courseId) return [];

    const now = new Date();
    const assignments = await this.prisma.examCourseAssignment.findMany({
      where: {
        courseId: u.courseId,
        type: { in: ['ASSIGNMENT', 'WEEKLY_PLAN', 'MOCK_SET'] },
      },
      orderBy: [{ endsAt: 'asc' }, { startsAt: 'asc' }],
      select: {
        id: true,
        title: true,
        type: true,
        isRequired: true,
        startsAt: true,
        endsAt: true,
        weekNumber: true,
        exam: { select: { id: true, title: true, timeLimitMins: true, type: true } },
      },
    });

    if (!assignments.length) return [];

    // Bulk fetch COMPLETED attempts của user cho các examIds liên quan
    const examIds = assignments.map((a) => a.exam?.id).filter((x): x is string => !!x);
    const completedAttempts = await this.prisma.examAttempt.findMany({
      where: {
        userId,
        examId: { in: examIds },
        status: 'COMPLETED',
      },
      select: { examId: true, totalScore: true, endTime: true },
      orderBy: { endTime: 'desc' },
    });
    const doneByExam = new Map<string, { totalScore: unknown; endTime: Date | null }>();
    for (const a of completedAttempts) {
      if (!doneByExam.has(a.examId)) {
        doneByExam.set(a.examId, { totalScore: a.totalScore, endTime: a.endTime });
      }
    }

    const items = assignments.map((a) => {
      const examId = a.exam?.id;
      const done = examId ? doneByExam.get(examId) : null;
      let computedStatus: 'upcoming' | 'overdue' | 'done';
      if (done) {
        computedStatus = 'done';
      } else if (a.endsAt && a.endsAt < now) {
        computedStatus = 'overdue';
      } else {
        computedStatus = 'upcoming';
      }
      return {
        ...a,
        status: computedStatus,
        completedScore: done?.totalScore ?? null,
        completedAt: done?.endTime ?? null,
      };
    });

    if (status) {
      return items.filter((it) => it.status === status);
    }
    return items;
  }
}
