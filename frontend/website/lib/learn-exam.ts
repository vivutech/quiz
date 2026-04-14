/** Hiển thị & kiểm tra cửa sời thời gian đề (đồng bộ với backend `availabilityErrorMessage`). */
export function formatExamAvailability(
  availableFrom: string | null | undefined,
  availableUntil: string | null | undefined,
  now: Date = new Date(),
): { canStart: boolean; shortLabel: string; detail: string } {
  const from = availableFrom ? new Date(availableFrom) : null;
  const until = availableUntil ? new Date(availableUntil) : null;
  const t = from && !Number.isNaN(from.getTime()) ? from : null;
  const u = until && !Number.isNaN(until.getTime()) ? until : null;

  if (t && now < t) {
    return {
      canStart: false,
      shortLabel: 'Chưa mở',
      detail: `Mở từ ${t.toLocaleString('vi-VN')}`,
    };
  }
  if (u && now > u) {
    return {
      canStart: false,
      shortLabel: 'Đã đóng',
      detail: `Đã kết thúc lúc ${u.toLocaleString('vi-VN')}`,
    };
  }
  const parts: string[] = [];
  if (t) parts.push(`Từ ${t.toLocaleString('vi-VN')}`);
  if (u) parts.push(`Đến ${u.toLocaleString('vi-VN')}`);
  const detail = parts.join(' · ');
  return { canStart: true, shortLabel: detail ? 'Trong thời gian mở' : '', detail };
}

export function formatExamDepartments(
  examDepartments: { department: { id: string; name: string } }[] | undefined | null,
): string {
  const list = examDepartments ?? [];
  if (!list.length) return 'Mọi đơn vị';
  return list.map((x) => x.department.name).join(', ');
}

export const ATTEMPT_STATUS_VI: Record<string, string> = {
  IN_PROGRESS: 'Đang làm',
  SUBMITTED: 'Đã nộp',
  PENDING_GRADING: 'Chờ chấm',
  COMPLETED: 'Hoàn thành',
  EXPIRED: 'Hết giờ',
};

export function attemptStatusLabel(s: string): string {
  return ATTEMPT_STATUS_VI[s] ?? s;
}
