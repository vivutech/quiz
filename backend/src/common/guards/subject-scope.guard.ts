import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import {
  SUBJECT_PERM_KEY,
  SubjectPermissionConfig,
} from '../decorators/subject-permission.decorator';

/**
 * Guard xử lý `@SubjectPermission()` decorator.
 *
 * Logic:
 *  1. Đọc config từ metadata.
 *  2. Verify global permission `subjects:<action>` trong user.permissions.
 *  3. Resolve topicId từ request (qua resolver nếu cần).
 *  4. ADMIN bypass scope check (global access).
 *  5. (Future) Check user thuộc scope của subject — hiện chưa enforce, chờ TeacherSubject mapping.
 *
 * Yêu cầu: chạy SAU JwtAuthGuard (để có req.user).
 */
@Injectable()
export class SubjectScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.getAllAndOverride<SubjectPermissionConfig>(
      SUBJECT_PERM_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!config) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user as { id: string; roles?: string[]; permissions?: string[] } | undefined;
    if (!user) throw new UnauthorizedException();

    // ADMIN bypass
    if (user.roles?.includes('ADMIN')) return true;

    // 1. Verify global permission
    // Accept cả 2 namespaces: `subjects:*` (mới, DEC-10) và `topics:*` (legacy).
    // RBAC migration sang `subjects:*` xảy ra ở phase RBAC catalog update — chấp nhận
    // cả 2 trong deprecation window để không phá role hiện có.
    const newKey = `subjects:${config.action}`;
    const legacyKey = `topics:${config.action}`;
    const hasPermission =
      user.permissions?.includes(newKey) || user.permissions?.includes(legacyKey);
    if (!hasPermission) {
      throw new ForbiddenException(`Thiếu quyền ${newKey} (hoặc ${legacyKey})`);
    }

    // 2. Resolve topicId từ request
    const topicId = await this.resolveSubjectId(req, config);
    if (!topicId) {
      throw new BadRequestException('Không xác định được phạm vi môn học (subject) cho thao tác này');
    }

    // 3. (Future) Scope check — teacher chỉ được CRUD subject mình phụ trách.
    //    Hiện tại pattern admin-global: ai có permission đều OK.
    //    Khi triển khai TeacherSubject mapping, thêm logic ở đây:
    //
    //    const link = await this.prisma.teacherSubject.findUnique({
    //      where: { teacherId_topicId: { teacherId: user.id, topicId } }
    //    });
    //    if (!link) throw new ForbiddenException('Bạn không phụ trách môn học này');

    // Lưu topicId vào request để controller dùng được nếu cần
    req.resolvedSubjectId = topicId;
    return true;
  }

  private async resolveSubjectId(
    req: { body?: any; params?: any; query?: any },
    config: SubjectPermissionConfig,
  ): Promise<string | undefined> {
    const raw = this.extract(req, config.source);
    if (!raw) return undefined;

    // Không cần resolver — source đã là topicId
    if (!config.resolver) return String(raw);

    // Resolver: lookup subjectId qua FK
    if (config.resolver === 'chapter') {
      const chapter = await this.prisma.chapter.findUnique({
        where: { id: String(raw) },
        select: { subjectId: true },
      });
      return chapter?.subjectId;
    }

    if (config.resolver === 'question') {
      const question = await this.prisma.question.findUnique({
        where: { id: String(raw) },
        select: { chapter: { select: { subjectId: true } } },
      });
      return question?.chapter?.subjectId;
    }

    return undefined;
  }

  private extract(req: { body?: any; params?: any; query?: any }, source: string): unknown {
    const parts = source.split('.');
    let cursor: any = req;
    for (const p of parts) {
      if (cursor == null) return undefined;
      cursor = cursor[p];
    }
    return cursor;
  }
}
