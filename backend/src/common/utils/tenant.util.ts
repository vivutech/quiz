/** Hiện hệ thống single-tenant. Trả về default tenant ID. Sau này
 *  upgrade multi-tenant: đọc từ JWT/header. */
export const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

export function getCurrentTenantId(_req?: unknown): string {
  return DEFAULT_TENANT_ID;
}
