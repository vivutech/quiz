/** Lượt thi chờ chấm (danh sách grading) */

export type PendingGradingListRow = {
  id: string;
  status: string;
  endTime: string | null;
  exam: { id: string; title: string };
  user: { fullName: string; email: string };
};
