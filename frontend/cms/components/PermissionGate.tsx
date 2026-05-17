'use client';

import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { CmsPermission } from '@/lib/permissions';
import type { ReactNode } from 'react';

interface PermissionGateProps {
  /** Danh sách permissions cần có (tất cả) */
  perms: CmsPermission[];
  /** Nội dung hiển thị nếu có quyền */
  children: ReactNode;
  /** Fallback khi không có quyền (mặc định: không hiển thị gì) */
  fallback?: ReactNode;
}

/**
 * Bao bọc nút/section — chỉ render khi user có đủ permissions.
 *
 * @example
 * <PermissionGate perms={['questions:write']}>
 *   <Button onClick={handleCreate}>Thêm câu hỏi</Button>
 * </PermissionGate>
 *
 * @example với fallback (tooltip, disabled button...)
 * <PermissionGate perms={['users:delete']} fallback={<Button disabled>Xoá</Button>}>
 *   <Button danger onClick={handleDelete}>Xoá</Button>
 * </PermissionGate>
 */
export function PermissionGate({ perms, children, fallback = null }: PermissionGateProps) {
  const { hasPerms } = useSessionPermissions();
  if (!hasPerms(perms)) return <>{fallback}</>;
  return <>{children}</>;
}
