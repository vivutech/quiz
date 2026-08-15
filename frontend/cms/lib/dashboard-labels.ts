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
  REPLIED: 'Đã trả lời',
  RESOLVED: 'Đã xử lý',
};

export function feedbackStatusLabel(status: string): string {
  return FEEDBACK_STATUS_VI[status] ?? status;
}

export const FEEDBACK_TYPE_VI: Record<string, string> = {
  general: 'Chung',
  bug: 'Báo lỗi',
  feature: 'Đề xuất',
  content: 'Nội dung đề',
  other: 'Khác',
};

export function feedbackTypeLabel(type: string): string {
  return FEEDBACK_TYPE_VI[type] ?? type;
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

/** Phân loại đề thi theo mục đích sử dụng. */
export const EXAM_TYPE_VI: Record<string, string> = {
  PRACTICE: 'Ôn luyện',
  MOCK: 'Thi thử',
  CONTEST: 'Cuộc thi',
  LEVEL_ASSESSMENT: 'Kiểm tra Level',
};

/** Mô tả ngắn cho từng loại (hiển thị ở segmented/radio helper text). */
export const EXAM_TYPE_DESC_VI: Record<string, string> = {
  PRACTICE: 'Học tập tự do, có thể làm lại nhiều lần',
  MOCK: 'Mô phỏng kỳ thi thật, thời gian nghiêm túc hơn',
  CONTEST: 'Tham gia theo đợt, có điều kiện và thời gian tổ chức riêng',
  LEVEL_ASSESSMENT:
    'Xếp/lên/xuống Level học viên theo khoá dựa trên kết quả bài làm (thang điểm→Level cấu hình ở khoá)',
};

/** Màu tag cho từng loại. Dùng Ant Design color tokens. */
export const EXAM_TYPE_COLOR: Record<string, string> = {
  PRACTICE: 'blue',
  MOCK: 'orange',
  CONTEST: 'purple',
  LEVEL_ASSESSMENT: 'gold',
};

export function examTypeLabel(type: string): string {
  return EXAM_TYPE_VI[type] ?? type;
}

export function examTypeSelectOptions(): { value: string; label: string }[] {
  return Object.entries(EXAM_TYPE_VI).map(([value, label]) => ({ value, label }));
}

/**
 * Tuỳ chọn loại đề dùng cho form tạo/sửa đề và bộ lọc. Loại CONTEST bị bỏ
 * vì Cuộc thi là module riêng (có câu hỏi + tiêu chí riêng), không phải
 * một "loại đề" mà học viên/biên tập viên chọn khi soạn đề.
 */
export function examTypeSelectableOptions(): { value: string; label: string }[] {
  return Object.entries(EXAM_TYPE_VI)
    .filter(([value]) => value !== 'CONTEST')
    .map(([value, label]) => ({ value, label }));
}

/** Trạng thái cuộc thi. */
export const CONTEST_STATUS_VI: Record<string, string> = {
  DRAFT: 'Nháp',
  PUBLISHED: 'Đang mở',
  ARCHIVED: 'Đã lưu trữ',
};

export function contestStatusLabel(s: string): string {
  return CONTEST_STATUS_VI[s] ?? s;
}

export const CONTEST_PICK_MODE_VI: Record<string, string> = {
  FIXED: '1 đề cố định',
  RANDOM: 'Random từ danh sách',
};

export const CONTEST_RANK_CRITERIA_VI: Record<string, string> = {
  SCORE: 'Điểm cao nhất',
  TIME: 'Thời gian nhanh nhất',
  EARLIEST: 'Hoàn thành sớm nhất',
};

/** Chỉ hiển thị tên role (không kèm code/key). */
export function roleLabel(role: { name: string; code?: string }): string {
  const n = role.name?.trim();
  if (n) return n;
  return role.code?.trim() || '—';
}
