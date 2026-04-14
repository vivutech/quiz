export type DepartmentRow = { id: string; name: string; _count: { users: number } };

export type DepartmentUserOpt = { id: string; fullName: string; email: string; status: string; departmentId: string | null };

export type DepartmentDetail = DepartmentRow & {
  users: { id: string; fullName: string; email: string; role: string; status: string; createdAt: string }[];
};
