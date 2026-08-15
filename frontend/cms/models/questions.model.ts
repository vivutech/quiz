export type TopicOption = {
  id: string;
  name: string;
  code?: string | null;
  category?: { id: string; name: string };
};
export type TagRow = { id: string; name: string };

/** Phase 5 — Vòng đời câu hỏi (governance). */
export type QuestionLifecycleState = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'RETIRED';

/** Phase 1 (Level axis) — trục năng lực gắn trên câu hỏi, độc lập difficulty. */
export type LevelOption = { id: string; code: string; name: string; orderIndex: number };

export type QuestionRow = {
  id: string;
  topicId: string;
  chapterId?: string | null;
  type: string;
  content: string;
  difficulty: string;
  levelId?: string | null;
  level?: LevelOption | null;
  sourceQuestionId?: string | null;
  poolPath?: string | null;
  assignmentCount?: number;
  isAssignedInExam?: boolean;
  isLockedNow?: boolean;
  usageCount?: number;
  correctRate?: number | string | null;
  statsByExams?: { examId: string; examTitle: string; usageCount: number; correctRate: number | null }[];
  statsByStudents?: { userId: string; fullName: string; usageCount: number; correctRate: number | null }[];
  topic?: TopicOption;
  questionTags?: { tag: TagRow }[];
  /** Phase 5 — vòng đời. Existing questions backfilled APPROVED. */
  lifecycleState?: QuestionLifecycleState;
  reviewedAt?: string | null;
  reviewComment?: string | null;
};
