/**
 * Nhãn tiếng Việt cho enum hiển thị trong CMS (tập trung để dễ bảo trì).
 */

export const USER_STATUS_VI: Record<string, string> = {
  ACTIVE: 'Hoạt động',
  INACTIVE: 'Ngưng hoạt động',
};

export function userStatusLabel(status: string): string {
  return USER_STATUS_VI[status] ?? status;
}

export function userStatusSelectOptions(): { value: string; label: string }[] {
  return Object.entries(USER_STATUS_VI).map(([value, label]) => ({ value, label }));
}

export const FEEDBACK_STATUS_VI: Record<string, string> = {
  PENDING: 'Chờ xử lý',
  RESOLVED: 'Đã xử lý',
};

export function feedbackStatusLabel(status: string): string {
  return FEEDBACK_STATUS_VI[status] ?? status;
}

/** Trạng thái lượt thi (attempt) */
export const ATTEMPT_STATUS_VI: Record<string, string> = {
  IN_PROGRESS: 'Đang làm',
  SUBMITTED: 'Đã nộp',
  PENDING_GRADING: 'Chờ chấm',
  COMPLETED: 'Hoàn thành',
  EXPIRED: 'Hết giờ',
};

export function attemptStatusLabel(status: string): string {
  return ATTEMPT_STATUS_VI[status] ?? status;
}

export const EXAM_STATUS_VI: Record<string, string> = {
  DRAFT: 'Nháp',
  PUBLISHED: 'Đã xuất bản',
  ARCHIVED: 'Lưu trữ',
};

export function examStatusLabel(status: string): string {
  return EXAM_STATUS_VI[status] ?? status;
}

export function examStatusSelectOptions(): { value: string; label: string }[] {
  return Object.entries(EXAM_STATUS_VI).map(([value, label]) => ({ value, label }));
}

/** Chỉ hiển thị tên role (không kèm code/key). */
export function roleLabel(role: { name: string; code?: string }): string {
  const n = role.name?.trim();
  if (n) return n;
  return role.code?.trim() || '—';
}
