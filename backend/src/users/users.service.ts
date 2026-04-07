import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';

const publicSelect = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  status: true,
  departmentId: true,
  createdAt: true,
  updatedAt: true,
  department: { select: { id: true, name: true } },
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

  findAll() {
    return this.prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: publicSelect,
    });
  }

  async update(id: string, dto: UpdateUserDto) {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) throw new NotFoundException();
    if (dto.email && dto.email !== u.email) {
      const clash = await this.prisma.user.findUnique({ where: { email: dto.email.trim().toLowerCase() } });
      if (clash) throw new ConflictException('Email đã tồn tại');
    }
    return this.prisma.user.update({
      where: { id },
      data: {
        fullName: dto.fullName,
        email: dto.email?.trim().toLowerCase(),
        role: dto.role,
        status: dto.status,
        departmentId: dto.departmentId === undefined ? undefined : dto.departmentId,
      },
      select: publicSelect,
    });
  }

  /** Đặt mật khẩu mới (admin reset) — optional */
  async setPassword(id: string, plain: string) {
    await this.prisma.user.findUniqueOrThrow({ where: { id } });
    const passwordHash = await bcrypt.hash(plain, 10);
    await this.prisma.user.update({ where: { id }, data: { passwordHash } });
    return { ok: true };
  }
}
