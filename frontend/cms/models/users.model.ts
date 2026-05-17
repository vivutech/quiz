export type UserRow = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  userRoles?: { role: { id: string; code: string; name: string } }[];
  status: string;
  courseId: string | null;
  course: { id: string; name: string } | null;
  phone?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type UserCourse = { id: string; name: string };
/** @deprecated Use `UserCourse` */
export type UserDept = UserCourse;
export type UserRoleRow = { id: string; code: string; name: string };
