/**
 * ExamCourseAssignment + CourseWeeklyPlan + class progress — types FE.
 * Course-centric: nội dung gắn với KHOÁ, lớp inherit + offset theo Class.startsAt.
 */

export type CourseAssignmentType = 'ASSIGNMENT' | 'WEEKLY_PLAN' | 'PRACTICE_POOL' | 'MOCK_SET';

export type AssignmentScheduleMode = 'ABSOLUTE' | 'RELATIVE' | 'NONE';

export type AssignmentExamLite = {
  id: string;
  title: string;
  type: string;
  status?: string;
  timeLimitMins?: number | null;
};

export type ExamCourseAssignmentRow = {
  id: string;
  courseId: string;
  examId: string;
  type: CourseAssignmentType;
  title: string | null;
  isRequired: boolean;
  scheduleMode: AssignmentScheduleMode;
  startsAt: string | null;
  endsAt: string | null;
  offsetStartDays: number | null;
  offsetEndDays: number | null;
  weekNumber: number | null;
  orderIndex: number;
  note: string | null;
  assignedAt: string;
  assignedBy: string;
  exam: AssignmentExamLite;
  assignedByUser?: { id: string; fullName: string; email?: string };
};

export type CourseWeeklyPlanRow = {
  id: string;
  courseId: string;
  weekNumber: number;
  title: string;
  description: string | null;
  scheduleMode: AssignmentScheduleMode;
  startsAt: string | null;
  endsAt: string | null;
  offsetStartDays: number | null;
  offsetEndDays: number | null;
  createdAt: string;
  updatedAt: string;
  /** Lồng vào từ endpoint list (server populate). */
  assignments?: ExamCourseAssignmentRow[];
};

export type ClassProgressStudent = {
  userId: string;
  fullName: string;
  email: string;
  attemptsCount: number;
  avgScore: number | null;
  completedRequired: number;
  completionPct: number | null;
  lastActivity: string | null;
};

export type ClassProgressResponse = {
  classId: string;
  totalStudents: number;
  totalAttempts: number;
  avgScore: number | null;
  requiredAssignmentsCount: number;
  perStudent: ClassProgressStudent[];
};

export type ClassLeaderboardRow = ClassProgressStudent & { rank: number };
