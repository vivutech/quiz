/**
 * Resolve cấu hình CORS `origin` từ env `CORS_ORIGIN` (danh sách phân tách dấu phẩy).
 *
 * Bảo mật (vbsec M1/M2): KHÔNG fallback `origin: true` ở production.
 *  - Có CORS_ORIGIN  → chỉ allow đúng các origin trong allowlist.
 *  - Thiếu CORS_ORIGIN:
 *      • production      → `false` (từ chối cross-origin — fail-closed).
 *      • non-production  → `true`  (tiện cho dev local).
 *
 * Tránh combo `origin: true` + `credentials: true` ở prod khi quên set env.
 */
export function resolveCorsOrigin(): string[] | boolean {
  const raw = process.env.CORS_ORIGIN;
  if (raw && raw.trim().length > 0) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return process.env.NODE_ENV !== 'production';
}
