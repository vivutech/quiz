import { apiFetch } from './api';

export type NotificationType =
  | 'EXAM_PUBLISHED'
  | 'ATTEMPT_GRADED'
  | 'ATTEMPT_SUBMITTED'
  | 'CONTEST_STARTING'
  | 'CONTEST_REMINDER'
  | 'ANNOUNCEMENT'
  | 'SYSTEM';

export type NotificationItem = {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  data: Record<string, unknown> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
};

export type NotificationListFilter = {
  type?: NotificationType;
  unreadOnly?: boolean;
  limit?: number;
};

export async function fetchUnreadCount(): Promise<number> {
  const res = await apiFetch<{ count: number }>('/notifications/me/unread-count');
  return typeof res?.count === 'number' ? res.count : 0;
}

export async function fetchNotifications(
  filter: NotificationListFilter = {},
): Promise<NotificationItem[]> {
  const qs = new URLSearchParams();
  if (filter.type) qs.set('type', filter.type);
  if (filter.unreadOnly) qs.set('unreadOnly', 'true');
  if (filter.limit) qs.set('limit', String(filter.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<NotificationItem[]>(`/notifications/me${suffix}`);
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiFetch<void>(`/notifications/${id}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch<void>('/notifications/me/read-all', { method: 'PATCH' });
}

/** Vietnamese label for a notification type — reused by the bell dropdown and list page. */
export function notificationTypeLabel(type: NotificationType): string {
  switch (type) {
    case 'EXAM_PUBLISHED':    return 'Đề mới';
    case 'ATTEMPT_GRADED':    return 'Có điểm';
    case 'ATTEMPT_SUBMITTED': return 'Đã nộp';
    case 'CONTEST_STARTING':  return 'Cuộc thi';
    case 'CONTEST_REMINDER':  return 'Nhắc lịch';
    case 'ANNOUNCEMENT':      return 'Thông báo';
    case 'SYSTEM':            return 'Hệ thống';
    default:                  return 'Thông báo';
  }
}

/** "2 phút trước", "3 giờ trước", "hôm qua", "dd/mm" — compact relative time for bell list. */
export function formatRelativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - then) / 1000));
  if (diffSec < 60) return 'vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} giờ trước`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'hôm qua';
  if (diffDay < 7) return `${diffDay} ngày trước`;
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = d.getFullYear();
  return `${dd}/${mm}/${yy}`;
}
