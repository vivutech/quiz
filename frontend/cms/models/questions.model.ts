export type TopicOption = {
  id: string;
  name: string;
  code?: string | null;
  category?: { id: string; name: string };
};
export type TagRow = { id: string; name: string };

export type QuestionRow = {
  id: string;
  topicId: string;
  type: string;
  content: string;
  difficulty: string;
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
};
