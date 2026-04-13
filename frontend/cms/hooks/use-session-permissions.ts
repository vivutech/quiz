'use client';

import { getSessionUser } from '@/lib/api';
import { hasPerms as hasPermsCheck, type CmsPermission } from '@/lib/permissions';

/**
 * Đọc `permissions` từ session (localStorage sau login) mỗi lần render.
 * Dùng chung thay cho lặp `getSessionUser()?.permissions` + `hasPerms`.
 */
export function useSessionPermissions() {
  const permissions = getSessionUser()?.permissions ?? [];
  return {
    permissions,
    hasPerms: (required: CmsPermission[]) => hasPermsCheck(permissions, required),
  };
}
