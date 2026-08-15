/** Đề không gắn khoá học nào = mở cho mọi khoá. Có gắn = chỉ user thuộc một trong các khoá đó. */
export function userCanAccessExamByCourses(
  userCourseId: string | null,
  examCourses: { courseId: string }[],
): boolean {
  if (examCourses.length === 0) return true;
  if (!userCourseId) return false;
  return examCourses.some((x) => x.courseId === userCourseId);
}

/**
 * Phase 2 (Level axis) — Đề không gắn Level nào = mở cho mọi Level trong
 * khoá (giữ nguyên hành vi cũ làm mặc định). Có gắn = chỉ user đang ở đúng
 * 1 trong các Level đó (theo `UserCourseLevel` của khoá hiện tại — resolve
 * TRƯỚC khi gọi hàm này, không nhúng vào JWT vì Level có thể đổi giữa
 * phiên đăng nhập qua Phase 3 promote/demote).
 */
export function userCanAccessExamByLevels(
  userLevelId: string | null,
  examLevels: { levelId: string }[],
): boolean {
  if (examLevels.length === 0) return true;
  if (!userLevelId) return false;
  return examLevels.some((x) => x.levelId === userLevelId);
}

export function availabilityErrorMessage(
  exam: { availableFrom: Date | null; availableUntil: Date | null },
  now: Date = new Date(),
): string | null {
  if (exam.availableFrom && now < exam.availableFrom) return 'Đề chưa mở';
  if (exam.availableUntil && now > exam.availableUntil) return 'Đề đã đóng';
  return null;
}
