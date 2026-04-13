import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { PERMS_KEY } from '../decorators/permissions.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPerms = this.reflector.getAllAndOverride<string[]>(PERMS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredPerms?.length) {
      const { user } = context.switchToHttp().getRequest();
      const perms = new Set<string>((user?.permissions ?? []).map(String));
      return requiredPerms.every((p) => perms.has(p));
    }

    const required = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const { user } = context.switchToHttp().getRequest();
    const roleNames: string[] = Array.isArray(user?.roles) ? user.roles.map(String) : [];
    // fallback legacy enum field
    const legacy = user?.role ? [String(user.role)] : [];
    const have = new Set<string>([...roleNames, ...legacy]);
    return required.some((r) => have.has(String(r)));
  }
}
