import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtPayload } from '../auth.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    const secret = config.get<string>('JWT_SECRET');
    if (!secret) throw new Error('JWT_SECRET env var is required');
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
    });
  }

  async validate(payload: JwtPayload) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        role: true,
        fullName: true,
        status: true,
        departmentId: true,
        userRoles: {
          select: {
            role: {
              select: {
                code: true,
                name: true,
                rolePermissions: { select: { permission: { select: { key: true } } } },
              },
            },
          },
        },
      },
    });
    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException();
    }
    // When a user has no UserRoleLink records yet (e.g. created before RBAC migration,
    // or imported without explicit role assignment), fall back to the legacy User.role
    // enum by looking up the matching Role record so we can still load permissions.
    let effectiveRoles = user.userRoles ?? [];
    if (effectiveRoles.length === 0 && user.role) {
      const legacyRole = await this.prisma.role.findFirst({
        where: { code: user.role },
        select: {
          code: true,
          name: true,
          rolePermissions: { select: { permission: { select: { key: true } } } },
        },
      });
      if (legacyRole) {
        effectiveRoles = [{ role: legacyRole }];
      }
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
      role: user.role,
      fullName: user.fullName,
      status: user.status,
      departmentId: user.departmentId,
      roles,
      permissions,
    };
  }
}
