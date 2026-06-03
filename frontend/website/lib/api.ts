/** Trình duyệt: luôn gọi /api cùng origin (Next rewrite → Nest). Tránh NEXT_PUBLIC trỏ nhầm cổng. */
function apiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin.replace(/\/+$/, '')}/api`;
  }
  const base =
    process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
    `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '4000'}`;
  return `${base}/api`.replace(/\/+$/, '');
}

function parseApiErrorMessage(raw: string): string {
  try {
    const j = JSON.parse(raw) as { message?: string | string[] };
    if (Array.isArray(j.message)) return j.message.join(', ');
    if (typeof j.message === 'string') return j.message;
  } catch {
    /* ignore */
  }
  return raw || 'Lỗi không xác định';
}

// ──────────────────────────────────────────────────────────────────────────────
// JWT decode (không cần thư viện bên ngoài)
// ──────────────────────────────────────────────────────────────────────────────

function decodeJwt<T>(token: string): T | null {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    // atob() trả binary string (mỗi char = 1 byte). JSON.parse mặc định
    // đọc các byte này như Latin-1 → Vietnamese "Học" UTF-8 (E1 BB 8D)
    // hiện ra mojibake "Há»". Fix: decode UTF-8 đúng cách qua TextDecoder.
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder('utf-8').decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Token storage
// ──────────────────────────────────────────────────────────────────────────────

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

export function setToken(token: string) {
  localStorage.setItem('accessToken', token);
  // Cập nhật cookie cms_role từ JWT (Edge middleware đọc để bypass maintenance)
  const payload = decodeJwt<{ role?: string }>(token);
  if (payload?.role && typeof document !== 'undefined') {
    const maxAge = 60 * 60 * 24 * 30;
    document.cookie = `cms_role=${encodeURIComponent(payload.role)}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
  }
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('refreshToken');
}

export function setRefreshToken(token: string) {
  localStorage.setItem('refreshToken', token);
}

export function clearToken() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  if (typeof document !== 'undefined') {
    document.cookie = 'cms_role=; Path=/; Max-Age=0; SameSite=Lax';
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Session user — decode từ JWT thay vì localStorage 'user'
// ──────────────────────────────────────────────────────────────────────────────

export type SessionUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  roles: string[];
  permissions: string[];
  courseId: string | null;
  classId: string | null;
  exp: number;
};

type RawJwtPayload = {
  sub: string;
  email: string;
  role: string;
  roles?: string[];
  permissions?: string[];
  fullName: string;
  courseId?: string | null;
  classId?: string | null;
  exp: number;
};

export function getSessionUser(): SessionUser | null {
  const token = getToken();
  if (!token) return null;
  const p = decodeJwt<RawJwtPayload>(token);
  if (!p?.sub) return null;
  return {
    id: p.sub,
    email: p.email,
    fullName: p.fullName,
    role: p.role,
    roles: p.roles ?? [],
    permissions: p.permissions ?? [],
    courseId: p.courseId ?? null,
    classId: p.classId ?? null,
    exp: p.exp,
  };
}

/** Backward-compat — không còn cần lưu user riêng, setToken đã decode từ JWT */
export function setSessionUser(_user: unknown) {
  // no-op
}

// ──────────────────────────────────────────────────────────────────────────────
// Refresh token flow
// ──────────────────────────────────────────────────────────────────────────────

let _refreshing: Promise<boolean> | null = null;

async function tryRefreshToken(): Promise<boolean> {
  if (_refreshing) return _refreshing;

  _refreshing = (async () => {
    const rt = getRefreshToken();
    if (!rt) return false;
    try {
      const res = await fetch(`${apiBaseUrl()}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: rt }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { accessToken: string; refreshToken: string };
      setToken(data.accessToken);
      if (data.refreshToken) setRefreshToken(data.refreshToken);
      return true;
    } catch {
      return false;
    } finally {
      _refreshing = null;
    }
  })();

  return _refreshing;
}

// ──────────────────────────────────────────────────────────────────────────────
// API fetch với auto-refresh
// ──────────────────────────────────────────────────────────────────────────────

async function doFetch<T>(url: string, init: RequestInit, token: string | null): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(url, { ...init, headers });

  if (res.status === 401) {
    const errText = await res.text();
    // Parse message từ body JSON (vd {"message":"..."}), không ném JSON thô.
    const err = new Error(parseApiErrorMessage(errText) || 'Unauthorized') as Error & { status: number };
    err.status = 401;
    throw err;
  }

  const text = await res.text();
  if (!res.ok) {
    throw new Error(parseApiErrorMessage(text) || res.statusText);
  }
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const url = `${apiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const token = getToken();

  try {
    return await doFetch<T>(url, init, token);
  } catch (err) {
    const e = err as Error & { status?: number };

    if (e.status === 401 && path !== '/auth/login' && path !== '/auth/refresh') {
      const refreshed = await tryRefreshToken();
      if (refreshed) {
        return await doFetch<T>(url, init, getToken());
      }
      clearToken();
      if (typeof window !== 'undefined') window.location.href = '/login';
    }

    throw err;
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// Auth helpers
// ──────────────────────────────────────────────────────────────────────────────

export type LoginRes = {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: string;
    courseId: string | null;
    classId: string | null;
    roles: string[];
    permissions: string[];
  };
};

export async function login(email: string, password: string) {
  const res = await apiFetch<LoginRes>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
  setToken(res.accessToken);
  setRefreshToken(res.refreshToken);
  return res;
}

export async function logout() {
  const rt = getRefreshToken();
  if (rt) {
    await apiFetch('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: rt }),
    }).catch(() => {});
  }
  clearToken();
}

// ──────────────────────────────────────────────────────────────────────────────
// Storage helpers
// ──────────────────────────────────────────────────────────────────────────────

export type PresignRes = {
  uploadUrl: string;
  publicUrl?: string;
  key: string;
  bucket: string;
  expiresIn: number;
};

export async function presignUpload(key: string, contentType: string) {
  const qs = new URLSearchParams();
  qs.set('key', key);
  qs.set('contentType', contentType || 'application/octet-stream');
  return apiFetch<PresignRes>(`/storage/presign?${qs.toString()}`);
}

export async function registerSubmission(
  attemptId: string,
  body: {
    questionId: string;
    storageUrl: string;
    fileName: string;
    mimeType?: string;
    sizeBytes?: string;
  },
) {
  return apiFetch<{ id: string }>(`/attempts/${attemptId}/submissions`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
