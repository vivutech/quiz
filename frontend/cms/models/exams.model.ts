export type Dept = { id: string; name: string };

export type ExamRow = {
  id: string;
  title: string;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  createdAt: string;
  createdBy: { fullName: string };
  _count: { attempts: number };
  examDepartments?: { department: Dept }[];
  maxAttemptsPerUser: number | null;
  availableFrom: string | null;
  availableUntil: string | null;
};

export type ExamDetail = ExamRow & {
  instruction?: string | null;
  _count?: { attempts: number; sections?: number; examQuestions?: number; examQuestionGroups?: number };
  createdBy?: { fullName: string; email?: string };
};
