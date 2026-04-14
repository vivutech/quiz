export type UserRow = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  userRoles?: { role: { id: string; code: string; name: string } }[];
  status: string;
  departmentId: string | null;
  department: { id: string; name: string } | null;
  phone?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type UserDept = { id: string; name: string };
export type UserRoleRow = { id: string; code: string; name: string };
