export type ImportJobRow = {
  id: string;
  status: string;
  sourceFileUrl: string;
  createdAt: string;
  createdBy: { fullName: string };
  resultSummary?: unknown;
};
