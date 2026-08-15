// Course/Class domain models — đổi tên từ departments.model.

/** Phase 1 (Level axis, D6) — CLASS (mặc định, khối ngoại ngữ) | LEVEL (khối dùng trục Level). */
export type CourseProgressionMode = 'CLASS' | 'LEVEL';

export type CourseRow = {
  id: string;
  name: string;
  description?: string | null;
  progressionMode?: CourseProgressionMode;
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

/** Phase 3 (Level axis) — thang điểm→Level của 1 khoá (dùng cho đề Kiểm tra Level). */
export type CourseLevelBand = {
  id: string;
  courseId: string;
  levelId: string;
  /** Prisma Decimal sang API dưới dạng string. */
  minPercent: number | string;
  level: { id: string; code: string; name: string; orderIndex: number };
};

/** Phase 3 (Level axis) — 1 dòng lịch sử lên/xuống/gán Level của học viên. */
export type CourseLevelHistoryEntry = {
  id: string;
  userId: string;
  courseId: string;
  attemptId: string | null;
  fromLevelId: string | null;
  toLevelId: string;
  changeType: 'PLACEMENT' | 'PROMOTE' | 'DEMOTE' | 'KEEP' | 'MANUAL' | string;
  createdAt: string;
  user: { id: string; fullName: string; email: string };
  fromLevel: { id: string; code: string; name: string } | null;
  toLevel: { id: string; code: string; name: string };
};
