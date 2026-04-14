import { DIFFICULTIES, QUESTION_TYPES } from '@/lib/constants';

export const QUESTION_TYPE_LABELS: Record<(typeof QUESTION_TYPES)[number], string> = {
  SINGLE_CHOICE: 'Trắc nghiệm 1 đáp án',
  MULTI_CHOICE: 'Trắc nghiệm nhiều đáp án',
  ESSAY: 'Tự luận',
  LISTENING_MC: 'Nghe - trắc nghiệm',
  READING_MC: 'Đọc - trắc nghiệm',
  ERROR_IDENTIFICATION: 'Tìm lỗi',
  OFFICE_TASK: 'Bài tập Office',
};

export const DIFFICULTY_LABELS: Record<(typeof DIFFICULTIES)[number], string> = {
  EASY: 'Dễ',
  MEDIUM: 'Trung bình',
  HARD: 'Khó',
};

export const TYPE_TAG_COLOR: Record<string, string> = {
  SINGLE_CHOICE: 'blue',
  MULTI_CHOICE: 'cyan',
  ESSAY: 'purple',
  LISTENING_MC: 'geekblue',
  READING_MC: 'processing',
  ERROR_IDENTIFICATION: 'magenta',
  OFFICE_TASK: 'gold',
};

export const DIFFICULTY_TAG_COLOR: Record<string, string> = {
  EASY: 'success',
  MEDIUM: 'warning',
  HARD: 'error',
};
