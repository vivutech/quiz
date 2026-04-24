export type ContestStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type ContestPickMode = 'FIXED' | 'RANDOM';
export type ContestRankCriteria = 'SCORE' | 'TIME' | 'EARLIEST';
export type ContestDisplayMode = 'ONE_BY_ONE' | 'ALL_IN_ONE';

export type ContestRow = {
  id: string;
  code: string | null;
  title: string;
  shortDesc: string | null;
  bannerUrl: string | null;
  startAt: string;
  endAt: string;
  minLevel: number | null;
  maxLevel: number | null;
  departmentIds: string[];
  maxAttemptsPerUser: number | null;
  pickMode: ContestPickMode;
  leaderboardEnabled: boolean;
  rankCriteria: ContestRankCriteria;
  topN: number;
  announceAfterEnd: boolean;
  showOnHome: boolean;
  showCountdown: boolean;
  featured: boolean;
  allowPreRegister: boolean;
  showRegistrants: boolean;
  registerDeadline: string | null;
  /** Đồng bộ xuống internal exam. */
  timeLimitMins: number | null;
  displayMode: ContestDisplayMode;
  status: ContestStatus;
  createdAt: string;
  updatedAt: string;
  createdBy?: { id: string; fullName: string; email?: string };
  /** Số câu hỏi đã gắn trong cuộc thi. */
  questionCount?: number;
};

export type ContestDetail = ContestRow & {
  description?: string | null;
};

export type ContestQuestionSlot = {
  id: string;
  orderIndex: number;
  /** Prisma Decimal sang API dưới dạng string. */
  points: string;
  question: {
    id: string;
    content: string;
    type: string;
    difficulty: string | null;
    topic: { id: string; name: string } | null;
  };
};
