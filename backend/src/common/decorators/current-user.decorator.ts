import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export type AuthUser = {
  id: string;
  email: string;
  role: string;
  roles?: string[];
  permissions?: string[];
  fullName: string;
  status: string;
  departmentId: string | null;
};

export const CurrentUser = createParamDecorator((data: keyof AuthUser | undefined, ctx: ExecutionContext) => {
  const req = ctx.switchToHttp().getRequest();
  const user = req.user as AuthUser | undefined;
  if (!user) return undefined;
  return data ? user[data] : user;
});
