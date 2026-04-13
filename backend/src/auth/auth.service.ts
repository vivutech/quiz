import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';

export type JwtPayload = { sub: string; email: string; role: string };

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto, req?: Request) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });
    if (!user) {
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`Đăng nhập: không có user "${email}" — kiểm tra DB đã seed chưa (npm run setup / prisma db seed).`);
      }
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Tài khoản đã bị vô hiệu hoá');
    }
    if (!user.passwordHash) {
      this.logger.error(`User ${email} thiếu password_hash trong DB`);
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) {
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`Đăng nhập: mật khẩu không khớp cho "${email}"`);
      }
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = await this.jwt.signAsync(payload);

    const endpoint = req ? `${req.method} ${req.path}`.slice(0, 500) : 'POST /api/auth/login';
    this.prisma.systemLog
      .create({
        data: {
          userId: user.id,
          action: 'LOGIN',
          endpoint,
        },
      })
      .catch((err) => this.logger.warn(`Không ghi system_logs: ${err}`));

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        roles: (user.userRoles || []).map((x) => x.role.code),
        permissions: Array.from(
          new Set(
            (user.userRoles || [])
              .flatMap((x) => x.role.rolePermissions || [])
              .map((rp) => rp.permission.key),
          ),
        ),
        departmentId: user.departmentId,
      },
    };
  }
}
