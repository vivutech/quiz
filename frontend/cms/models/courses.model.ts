// Course/Class domain models — đổi tên từ departments.model.

export type CourseRow = {
  id: string;
  name: string;
  description?: string | null;
  createdAt?: string;
  updatedAt?: string;
  _count: { users: number; classes: number };
};

export type CourseUserOpt = {
  id: string;
  fullName: string;
  email: string;
  status: string;
  courseId: string | null;
};

export type ClassRow = {
  id: string;
  courseId: string;
  course?: { id: string; name: string };
  name: string;
  description?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  status: 'ACTIVE' | 'ARCHIVED' | string;
  createdAt: string;
  updatedAt: string;
  _count?: { members: number };
};

export type ClassDetail = ClassRow & {
  members: Array<{
    classId: string;
    userId: string;
    joinedAt: string;
    user: {
      id: string;
      email: string;
      fullName: string;
      role: string;
      status: string;
    };
  }>;
};

export type CourseDetail = CourseRow & {
  users: {
    id: string;
    fullName: string;
    email: string;
    role: string;
    status: string;
    createdAt: string;
    /** Phase 2 (Level axis) — Level hiện tại của user trong khoá này, null nếu chưa gán. */
    level: { id: string; code: string; name: string; orderIndex: number } | null;
  }[];
  classes: ClassRow[];
};
