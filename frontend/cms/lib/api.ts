function apiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin.replace(/\/+$/, '')}/api`;
  }
  const base =
    process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
    `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '3000'}`;
  return `${base}/api`.replace(/\/+$/, '');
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
    // Backend trả về JSON { message: string | string[] } — trích xuất trước khi ném lỗi.
    let errMsg = text || res.statusText;
    try {
      const json = JSON.parse(text);
      if (typeof json?.message === 'string') errMsg = json.message;
      else if (Array.isArray(json?.message) && json.message.length) errMsg = json.message.join('; ');
    } catch { /* not JSON — dùng raw text */ }
    throw new Error(errMsg);
  }
  if (!text) return {} as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

export type LoginRes = {
  accessToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: string;
    departmentId: string | null;
    roles?: string[];
    permissions?: string[];
  };
};

export async function login(email: string, password: string) {
  return apiFetch<LoginRes>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
  });
}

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
