export type FeedbackListRow = {
  id: string;
  content: string;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  user: { fullName: string; email: string };
};
