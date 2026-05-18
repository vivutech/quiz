function apiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin.replace(/\/+$/, '')}/api`;
  }
  const base =
    process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
    `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '4000'}`;
  return `${base}/api`.replace(/\/+$/, '');
}

// ──────────────────────────────────────────────────────────────────────────────
// JWT decode (không cần thư viện bên ngoài)
// ──────────────────────────────────────────────────────────────────────────────

function decodeJwt<T>(token: string): T | null {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    // atob() trả binary string (mỗi char = 1 byte). JSON.parse mặc định
    // đọc các byte này như Latin-1 → Vietnamese "Học" UTF-8 (E1 BB 8D)
    // hiện ra mojibake "Há»". Fix: decode UTF-8 đúng cách qua TextDecoder.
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
  // Legacy key — xoá để tương thích
  localStorage.removeItem('user');
}

// ──────────────────────────────────────────────────────────────────────────────
// Session user — decode từ JWT thay vì localStorage 'user'
// ──────────────────────────────────────────────────────────────────────────────

export type SessionUser = {
  /** JWT subject = user id */
  id: string;
  email: string;
  fullName: string;
  /** Legacy role enum */
  role: string;
  /** RBAC role codes */
  roles: string[];
  /** Permission keys — dùng cho phân quyền UI */
  permissions: string[];
  courseId: string | null;
  classId: string | null;
  /** JWT expiry (unix timestamp) */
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

/** Backward-compat: không còn cần lưu user vào localStorage nữa. */
export function setSessionUser(_user: unknown) {
  // no-op — user info được decode trực tiếp từ JWT
}

// ──────────────────────────────────────────────────────────────────────────────
// Refresh token flow
// ──────────────────────────────────────────────────────────────────────────────

let _refreshing: Promise<boolean> | null = null;

async function tryRefreshToken(): Promise<boolean> {
  // Ngăn nhiều request đồng thời cùng refresh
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

  if (!res.ok) {
    const text = await res.text();
    let errMsg = text || res.statusText;
    try {
      const json = JSON.parse(text);
      if (typeof json?.message === 'string') errMsg = json.message;
      else if (Array.isArray(json?.message) && json.message.length) errMsg = json.message.join('; ');
    } catch { /* not JSON */ }
    const err = new Error(errMsg) as Error & { status: number };
    err.status = res.status;
    throw err;
  }

  const text = await res.text();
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

    // Nếu 401 và không phải trang login/refresh → thử refresh token
    if (e.status === 401 && path !== '/auth/login' && path !== '/auth/refresh') {
      const refreshed = await tryRefreshToken();
      if (refreshed) {
        // Retry với access token mới
        return await doFetch<T>(url, init, getToken());
      }
      // Refresh thất bại → đăng xuất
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
    }).catch(() => {/* không critical */});
  }
  clearToken();
}

// ──────────────────────────────────────────────────────────────────────────────
// Storage / media helpers
// ──────────────────────────────────────────────────────────────────────────────

export type PresignRes = {
  uploadUrl: string;
  key: string;
  bucket: string;
  publicUrl?: string;
  downloadUrl?: string;
  expiresIn: number;
};

export async function presignUpload(key: string, contentType: string) {
  const path = `/storage/presign?key=${encodeURIComponent(key)}&contentType=${encodeURIComponent(contentType)}`;
  return apiFetch<PresignRes>(path);
}

export type MediaItem = {
  id: string;
  storageKey: string;
  url: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  folderId?: string | null;
  createdAt: string;
};

export async function listMedia(params: { folderId?: string; q?: string; page?: number; size?: number; sort?: 'newest' | 'oldest' } = {}) {
  const qs = new URLSearchParams();
  if (params.folderId) qs.set('folderId', params.folderId);
  if (params.q) qs.set('q', params.q);
  if (params.page) qs.set('page', String(params.page));
  if (params.size) qs.set('size', String(params.size));
  if (params.sort) qs.set('sort', params.sort);
  return apiFetch<{ items: MediaItem[]; total: number; page: number; size: number }>(`/media?${qs.toString()}`);
}

export async function createMedia(dto: { storageKey: string; url: string; fileName: string; mimeType?: string; sizeBytes?: number; folderId?: string }) {
  return apiFetch('/media', { method: 'POST', body: JSON.stringify(dto) });
}

export async function deleteMedia(id: string) {
  return apiFetch(`/media/${id}`, { method: 'DELETE' });
}

export type MediaFolder = { id: string; name: string; parentId?: string | null; createdById?: string; createdAt?: string; count?: number; path?: string };
export async function listFolders(parentId?: string | null, q?: string) {
  const qs = new URLSearchParams();
  if (typeof parentId !== 'undefined' && parentId !== null) qs.set('parentId', parentId);
  if (q) qs.set('q', q);
  const qsStr = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<{ rootCount: number; folders: MediaFolder[] }>(`/media/folders${qsStr}`);
}
export async function createFolder(dto: { name: string; parentId?: string }) {
  return apiFetch('/media/folders', { method: 'POST', body: JSON.stringify(dto) });
}
export async function deleteFolder(id: string) {
  return apiFetch(`/media/folders/${id}`, { method: 'DELETE' });
}
export async function renameFolder(id: string, name: string) {
  return apiFetch(`/media/folders/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) });
}
