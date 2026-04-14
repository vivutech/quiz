/** Trình duyệt: luôn gọi /api cùng origin (Next rewrite → Nest). Tránh NEXT_PUBLIC trỏ nhầm cổng. */
function apiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin.replace(/\/+$/, '')}/api`;
  }
  const base =
    process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
    `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '3000'}`;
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

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

export function setToken(token: string) {
  localStorage.setItem('accessToken', token);
}

export function clearToken() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('user');
}

export type LoginRes = {
  accessToken: string;
  user: { id: string; email: string; fullName: string; role: string; departmentId: string | null };
};

export type SessionUser = LoginRes['user'];

export function setSessionUser(user: SessionUser) {
  if (typeof window === 'undefined') return;
  localStorage.setItem('user', JSON.stringify(user));
}

export function getSessionUser(): SessionUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem('user');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

export async function apiFetch<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const url = `${apiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    if (path !== '/auth/login') {
      clearToken();
      if (typeof window !== 'undefined') window.location.href = '/login';
    }
    const errText = await res.text();
    throw new Error(errText || 'Unauthorized');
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

export async function login(email: string, password: string) {
  return apiFetch<LoginRes>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
}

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
