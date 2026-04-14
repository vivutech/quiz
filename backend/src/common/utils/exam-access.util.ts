/** Đề không gắn đơn vị nào = mở cho mọi đơn vị. Có gắn = chỉ user thuộc một trong các đơn vị đó. */
export function userCanAccessExamByDepartments(
  userDepartmentId: string | null,
  examDepartments: { departmentId: string }[],
): boolean {
  if (examDepartments.length === 0) return true;
  if (!userDepartmentId) return false;
  return examDepartments.some((x) => x.departmentId === userDepartmentId);
}

export function availabilityErrorMessage(
  exam: { availableFrom: Date | null; availableUntil: Date | null },
  now: Date = new Date(),
): string | null {
  if (exam.availableFrom && now < exam.availableFrom) return 'Đề chưa mở';
  if (exam.availableUntil && now > exam.availableUntil) return 'Đề đã đóng';
  return null;
}
