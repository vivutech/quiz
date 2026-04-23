export type FeedbackUserRef = {
  id?: string;
  fullName: string;
  email: string;
};

export type FeedbackListRow = {
  id: string;
  type: string;
  subject: string | null;
  content: string;
  status: 'PENDING' | 'REPLIED' | 'RESOLVED';
  reply: string | null;
  repliedAt: string | null;
  createdAt: string;
  resolvedAt: string | null;
  user: FeedbackUserRef | null;
  repliedBy: FeedbackUserRef | null;
};
