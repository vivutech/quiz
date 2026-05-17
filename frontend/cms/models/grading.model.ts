/** Lượt thi chờ chấm (danh sách grading) */

export type PendingGradingListRow = {
  id: string;
  status: string;
  endTime: string | null;
  exam: { id: string; title: string };
  user: { fullName: string; email: string };
};

/** Lượt thi đã chấm — tab "Đã chấm" trong CMS. */
export type GradedAttemptRow = {
  id: string;
  examId: string;
  userId: string;
  totalScore: number | string | null;
  gradedAt: string | null;
  gradedById: string | null;
  hasFeedback: boolean;
  startTime: string | null;
  endTime: string | null;
  user: { id: string; fullName: string; email: string };
  exam: { id: string; title: string; type?: string };
  gradedBy: { id: string; fullName: string } | null;
};

export type GradedAttemptsResponse = {
  total: number;
  page: number;
  limit: number;
  rows: GradedAttemptRow[];
};
