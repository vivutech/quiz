import { NextRequest, NextResponse } from 'next/server';

/**
 * Maintenance mode middleware.
 *
 * - Khi `system_settings.maintenance.enabled = true` → redirect mọi user
 *   sang `/maintenance` (trừ admin nếu `allowAdmin = true`).
 * - Hiện tại middleware đọc cấu hình mỗi request — production nên cache
 *   qua edge cache để không hit backend mỗi request. Cho dev / scale nhỏ
 *   thì OK; có Redis cache 60s ở backend nên cost ổn.
 *
 * Tránh redirect loop: skip cho `/maintenance`, `/login`, static, api,
 * và các route bắt đầu bằng `_next`.
 */
const SKIP_PREFIXES = [
  '/maintenance',
  '/login',
  '/onboarding',
  '/api',
  '/_next',
  '/favicon',
  '/robots.txt',
  '/sitemap.xml',
];

function apiBase(): string {
  const base =
    process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
    `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '3000'}`;
  return `${base}/api`.replace(/\/+$/, '');
}

type PublicConfig = {
  maintenance: { enabled: boolean; message: string; allowAdmin: boolean };
};

async function fetchMaintenance(): Promise<{ enabled: boolean; allowAdmin: boolean }> {
  try {
    const res = await fetch(`${apiBase()}/public/config`, {
      next: { revalidate: 30, tags: ['public-config'] },
    });
    if (!res.ok) return { enabled: false, allowAdmin: true };
    const data = (await res.json()) as PublicConfig;
    return { enabled: !!data.maintenance.enabled, allowAdmin: !!data.maintenance.allowAdmin };
  } catch {
    return { enabled: false, allowAdmin: true };
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Skip technical routes
  if (SKIP_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + '/'))) {
    return NextResponse.next();
  }

  const { enabled, allowAdmin } = await fetchMaintenance();
  if (!enabled) return NextResponse.next();

  // Bypass admin nếu config cho phép — đọc cookie `cms_role` (set tại login).
  // Cookie chỉ chứa string role (ADMIN/TEACHER/STUDENT), không phải JWT, nên
  // không thể giả mạo token. Chỉ điều khiển có vào được trang khi maintenance
  // hay không. Mọi API call vẫn check JWT thật ở backend → không có lỗ hổng.
  if (allowAdmin) {
    const role = req.cookies.get('cms_role')?.value;
    if (role === 'ADMIN') return NextResponse.next();
  }

  return NextResponse.redirect(new URL('/maintenance', req.url));
}

// Áp dụng cho mọi route trừ static / api / next-internal
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)'],
};
