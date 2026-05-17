/** Đề không gắn khoá học nào = mở cho mọi khoá. Có gắn = chỉ user thuộc một trong các khoá đó. */
export function userCanAccessExamByCourses(
  userCourseId: string | null,
  examCourses: { courseId: string }[],
): boolean {
  if (examCourses.length === 0) return true;
  if (!userCourseId) return false;
  return examCourses.some((x) => x.courseId === userCourseId);
}

export function availabilityErrorMessage(
  exam: { availableFrom: Date | null; availableUntil: Date | null },
  now: Date = new Date(),
): string | null {
  if (exam.availableFrom && now < exam.availableFrom) return 'Đề chưa mở';
  if (exam.availableUntil && now > exam.availableUntil) return 'Đề đã đóng';
  return null;
}
