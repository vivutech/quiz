/** Permission key trong RBAC (lưu ở DB). */
export type CmsPermission = string;

/** Route → permission tối thiểu để vào trang. */
export const ROUTE_PERMISSIONS: Record<string, CmsPermission[]> = {
  '/dashboard': [],

  // Self-service: accessible by any authenticated CMS user (no special permission needed)
  '/dashboard/profile': [],
  '/dashboard/change-password': [],

  '/dashboard/categories': ['categories:read'],
  // /dashboard/topics is renamed UX-wise to "Môn học" (Subject) — backend permission key keeps `topics:read` for backward compat.
  '/dashboard/topics': ['topics:read'],
  '/dashboard/subjects': ['topics:read'], // alias route (future-friendly URL)
  // Chapter CRUD gộp dưới subjects:write per DEC-10.
  '/dashboard/chapters': ['topics:read'],
  // P-B: trang chi tiết môn (subject detail) — kế thừa quyền của /dashboard/topics
  // (kiểm tra theo prefix nên không cần liệt kê riêng [id])
  '/dashboard/tags': ['tags:read'],
  '/dashboard/questions': ['questions:read'],
  '/dashboard/import': ['questions:write'],

  '/dashboard/exams': ['exams:write'],
  '/dashboard/contests': ['contests:view'],
  '/dashboard/grading': ['grading:read'],

  '/dashboard/courses': ['departments:read'],
  '/dashboard/media': ['media:read'],
  '/dashboard/feedbacks': ['feedbacks:read'],

  '/dashboard/users': ['users:read'],
  '/dashboard/system-logs': ['systemLogs:read'],
  '/dashboard/roles': ['rbac:read'],

  // AI grading is admin-only feature: gated by rbac:read (same as roles page,
  // since AI keys are sensitive system-level config).
  '/dashboard/settings/ai-grading': ['rbac:read'],

  // System configuration pages — gated by settings:read for view, settings:write
  // for save, settings:delete for theme deletion (handled inside the pages).
  '/dashboard/settings/general': ['settings:read'],
  '/dashboard/settings/branding': ['settings:read'],
  '/dashboard/settings/seo': ['settings:read'],
  '/dashboard/settings/maintenance': ['settings:read'],
  '/dashboard/settings/exam-themes': ['settings:read'],
};

export function hasPerms(perms: string[] | undefined, required: CmsPermission[]): boolean {
  if (!required.length) return true;
  const set = new Set((perms ?? []).map(String));
  return required.every((p) => set.has(p));
}

export function canAccessPath(perms: string[] | undefined, pathname: string): boolean {
  // Public routes (e.g. /login) bypass the permission check.
  if (!pathname.startsWith('/dashboard')) return true;

  const hit = Object.entries(ROUTE_PERMISSIONS)
    .filter(([base]) => pathname === base || pathname.startsWith(base + '/'))
    .sort((a, b) => b[0].length - a[0].length)[0];

  // Unknown `/dashboard/*` routes are denied by default. This prevents a new
  // page from inheriting the permissive `/dashboard: []` rule until it is
  // explicitly listed above with the correct permission(s).
  if (!hit) return false;
  return hasPerms(perms, hit[1]);
}

