import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';

export type JwtPayload = {
  sub: string;
  email: string;
  /** Legacy role enum — giữ để tương thích với code cũ */
  role: string;
  /** RBAC role codes */
  roles: string[];
  /** Permission keys — đủ để frontend phân quyền UI mà không cần gọi thêm API */
  permissions: string[];
  fullName: string;
  courseId: string | null;
  classId: string | null;
};

/** Thời gian sống mặc định (ms) của refresh token: 30 ngày */
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  // ────────────────────────── helpers ──────────────────────────────────────

  private async buildUserPayload(userId: string): Promise<Omit<JwtPayload, 'sub'> & { id: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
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

    if (!user) throw new UnauthorizedException();

    let effectiveRoles = user.userRoles ?? [];
    if (effectiveRoles.length === 0 && user.role) {
      const legacyRole = await this.prisma.role.findFirst({
        where: { code: user.role },
        include: { rolePermissions: { include: { permission: true } } },
      });
      if (legacyRole) effectiveRoles = [{ role: legacyRole } as typeof effectiveRoles[0]];
    }

    const roles = effectiveRoles.map((x) => x.role.code);
    const permissions = Array.from(
      new Set(
        effectiveRoles
          .flatMap((x) => x.role.rolePermissions ?? [])
          .map((rp) => rp.permission.key),
      ),
    );

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      roles,
      permissions,
      courseId: user.courseId,
      classId: user.classId ?? null,
    };
  }

  private async signAccessToken(payload: JwtPayload): Promise<string> {
    const expiresIn = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
    return this.jwt.signAsync(payload, { expiresIn });
  }

  private async createRefreshToken(userId: string): Promise<string> {
    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    // Xoá các refresh token cũ đã hết hạn của user (dọn dẹp định kỳ)
    await this.prisma.refreshToken
      .deleteMany({ where: { userId, expiresAt: { lt: new Date() } } })
      .catch(() => {/* không critical */});

    await this.prisma.refreshToken.create({ data: { token, userId, expiresAt } });
    return token;
  }

  // ────────────────────────── public methods ────────────────────────────────

  async login(dto: LoginDto, req?: Request) {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`Đăng nhập: không có user "${email}"`);
      }
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Tài khoản đã bị vô hiệu hoá');
    }
    if (!user.passwordHash) {
      this.logger.error(`User ${email} thiếu password_hash`);
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    const ok = await bcrypt.compare(dto.password, user.passwordHash);
    if (!ok) {
      if (process.env.NODE_ENV !== 'production') {
        this.logger.warn(`Đăng nhập: mật khẩu không khớp cho "${email}"`);
      }
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }

    const userData = await this.buildUserPayload(user.id);

    const jwtPayload: JwtPayload = {
      sub: user.id,
      email: userData.email,
      role: userData.role,
      roles: userData.roles,
      permissions: userData.permissions,
      fullName: userData.fullName,
      courseId: userData.courseId,
      classId: userData.classId,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.signAccessToken(jwtPayload),
      this.createRefreshToken(user.id),
    ]);

    const endpoint = req ? `${req.method} ${req.path}`.slice(0, 500) : 'POST /api/auth/login';
    this.prisma.systemLog
      .create({ data: { userId: user.id, action: 'LOGIN', endpoint } })
      .catch((err) => this.logger.warn(`Không ghi system_logs: ${err}`));

    return {
      accessToken,
      refreshToken,
      user: {
        id: userData.id,
        email: userData.email,
        fullName: userData.fullName,
        role: userData.role,
        roles: userData.roles,
        permissions: userData.permissions,
        courseId: userData.courseId,
        classId: userData.classId,
      },
    };
  }

  async refresh(token: string) {
    const record = await this.prisma.refreshToken.findUnique({ where: { token } });
    if (!record || record.revokedAt || record.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token không hợp lệ hoặc đã hết hạn');
    }

    // Kiểm tra user còn active không
    const user = await this.prisma.user.findUnique({
      where: { id: record.userId },
      select: { status: true },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Tài khoản không hợp lệ');
    }

    // Rotate: thu hồi token cũ, cấp token mới
    const [userData, newRefreshToken] = await Promise.all([
      this.buildUserPayload(record.userId),
      this.createRefreshToken(record.userId),
    ]);

    await this.prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });

    const jwtPayload: JwtPayload = {
      sub: userData.id,
      email: userData.email,
      role: userData.role,
      roles: userData.roles,
      permissions: userData.permissions,
      fullName: userData.fullName,
      courseId: userData.courseId,
      classId: userData.classId,
    };

    const accessToken = await this.signAccessToken(jwtPayload);

    return { accessToken, refreshToken: newRefreshToken };
  }

  async logout(token: string) {
    if (!token) return;
    await this.prisma.refreshToken
      .updateMany({ where: { token, revokedAt: null }, data: { revokedAt: new Date() } })
      .catch(() => {/* không critical */});
  }
}
