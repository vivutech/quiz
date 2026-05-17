import { SetMetadata, applyDecorators, UseGuards } from '@nestjs/common';
import { SubjectScopeGuard } from '../guards/subject-scope.guard';

/**
 * Key metadata để `SubjectScopeGuard` đọc cấu hình.
 */
export const SUBJECT_PERM_KEY = 'subjectPermission';

export type SubjectPermissionAction = 'read' | 'write' | 'delete';

export type SubjectPermissionResolver = 'chapter' | 'question';

export interface SubjectPermissionConfig {
  /** Action mapping vào permission key `subjects:<action>` */
  action: SubjectPermissionAction;
  /**
   * Đường dẫn dot-notation tới topicId trong request.
   * Ví dụ:
   *   - `body.topicId`     → req.body.topicId
   *   - `params.id`          → req.params.id (cần resolver)
   *   - `query.topicId`    → req.query.topicId
   */
  source: string;
  /**
   * Nếu source không trực tiếp là topicId mà là id của resource khác (chapter, question),
   * resolver sẽ JOIN qua FK để lấy topicId.
   */
  resolver?: SubjectPermissionResolver;
}

/**
 * Bắt buộc user có permission `subjects:<action>` VÀ thuộc scope của subject cụ thể.
 *
 * Phase hiện tại: chỉ verify global permission. Scope check (teacher chỉ được CRUD
 * subject họ phụ trách) defer cho sprint sau — chờ bảng TeacherSubject mapping.
 *
 * @example POST /chapters — body có topicId
 * @SubjectPermission('write', 'body.topicId')
 *
 * @example PATCH /chapters/:id — resolve topicId qua chapter FK
 * @SubjectPermission('write', 'params.id', 'chapter')
 *
 * @example DELETE /questions/:id/move-chapter — resolve qua question FK
 * @SubjectPermission('write', 'params.id', 'question')
 */
export function SubjectPermission(
  action: SubjectPermissionAction,
  source: string,
  resolver?: SubjectPermissionResolver,
) {
  const config: SubjectPermissionConfig = { action, source, resolver };
  return applyDecorators(
    SetMetadata(SUBJECT_PERM_KEY, config),
    UseGuards(SubjectScopeGuard),
  );
}
