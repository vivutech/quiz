// Shared types for leaderboard components — matches backend LeaderboardEntry

export type LeaderboardEntry = {
  rank: number;
  userId: string;
  fullName: string;
  departmentName: string | null;
  score: number;
  completedAttempts?: number;
  correctRate?: number;
  durationSeconds?: number;
  isMe: boolean;
};

export type LeaderboardResult = {
  rows: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  total: number;
};

export type Period = '7d' | '30d' | 'all';

export type AvailableExam = {
  examId: string;
  title: string;
  type: 'PRACTICE' | 'MOCK';
};

export type AvailableContest = {
  contestId: string;
  title: string;
  status: string;
  endAt: string;
  leaderboardEnabled: boolean;
  announceAfterEnd: boolean;
  rankCriteria: 'SCORE' | 'TIME' | 'EARLIEST';
};

export type ContestLeaderboardResult = LeaderboardResult & {
  gated: boolean;
  contest: AvailableContest;
};
