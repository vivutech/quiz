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
    const passwordHash = await bcrypt.hash(dto.newPassword, 12); // vbsec L6: cost 12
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
    const passwordHash = await bcrypt.hash(dto.password, 12); // vbsec L6: cost 12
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
    const passwordHash = await bcrypt.hash(plain, 12); // vbsec L6: cost 12
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
    return { ok: true };
  }
}
