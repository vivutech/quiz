'use client';

import { getSessionUser } from '@/lib/api';
import { hasPerms as hasPermsCheck, type CmsPermission } from '@/lib/permissions';

/**
 * Đọc `permissions` trực tiếp từ JWT payload (không qua localStorage 'user').
 * Tự động cập nhật khi token được refresh (getSessionUser decode JWT mới nhất).
 */
export function useSessionPermissions() {
  const user = getSessionUser();
  const permissions = user?.permissions ?? [];
  const roles = user?.roles ?? [];
  const role = user?.role ?? '';

  return {
    permissions,
    roles,
    role,
    /** Kiểm tra user có đủ TẤT CẢ permissions trong danh sách */
    hasPerms: (required: CmsPermission[]) => hasPermsCheck(permissions, required),
    /** Kiểm tra user có ít nhất MỘT role trong danh sách */
    hasRole: (...required: string[]) => required.some((r) => roles.includes(r) || role === r),
    /** Admin shortcut */
    isAdmin: roles.includes('ADMIN') || role === 'ADMIN',
  };
}
