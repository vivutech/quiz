export type SystemLogRow = {
  id: string;
  action: string;
  endpoint: string;
  createdAt: string;
  user: { email: string; fullName: string; role: string };
};
