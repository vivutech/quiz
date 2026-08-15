export type Course = { id: string; name: string };
/** @deprecated Use `Course` */
export type Dept = Course;

/** Phân loại đề thi theo mục đích sử dụng (khớp enum backend). */
export type ExamType = 'PRACTICE' | 'MOCK' | 'CONTEST' | 'LEVEL_ASSESSMENT';

export type ExamRow = {
  id: string;
  title: string;
  type: ExamType;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  createdAt: string;
  createdBy: { fullName: string };
  _count: { attempts: number };
  examCourses?: { course: Course }[];
  maxAttemptsPerUser: number | null;
  availableFrom: string | null;
  availableUntil: string | null;
};

export type ExamDetail = ExamRow & {
  instruction?: string | null;
  _count?: { attempts: number; sections?: number; examQuestions?: number };
  createdBy?: { fullName: string; email?: string };
};
