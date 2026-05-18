/**
 * Typed client cho endpoints `/api/practice/*` (PC-3..PC-5).
 *
 * Mirror response shape của PracticeBrowseService backend. Khi backend đổi shape
 * → update cả 2 cùng commit. KHÔNG inline `apiFetch<any>` ở component để giữ
 * type-safety + 1 chỗ sửa duy nhất.
 */

import { apiFetch } from './api';

// ── Categories list (PC-3) ────────────────────────────────────────────────

export interface PracticeCategoryListItem {
  id: string;
  name: string;
  slug: string;
  subjectCount: number;
  examCount: number;
  followedSubjectCount: number;
}

export function fetchPracticeCategories(): Promise<PracticeCategoryListItem[]> {
  return apiFetch<PracticeCategoryListItem[]>('/practice/categories');
}

// ── Category detail (PC-4) ────────────────────────────────────────────────

export interface PracticeCategorySubjectItem {
  id: string;
  name: string;
  slug: string | null;
  code: string | null;
  description: string | null;
  iconCode: string | null;
  imageUrl: string | null;
  chapterCount: number;
  examCount: number;
  followerCount: number;
  isFollowed: boolean;
  /** 0..100. 0 = chưa có data đủ để tính (sample < 3). */
  mastery: number;
  /** Tên chương yếu nhất (snapshot từ attempt). Null nếu chưa có data. */
  weakChapterCode: string | null;
}

export interface PracticeCategoryDetail {
  id: string;
  name: string;
  slug: string;
  subjects: PracticeCategorySubjectItem[];
}

export function fetchPracticeCategoryDetail(slug: string): Promise<PracticeCategoryDetail> {
  return apiFetch<PracticeCategoryDetail>(`/practice/categories/${encodeURIComponent(slug)}`);
}

// ── Recommendations (PC-5) ────────────────────────────────────────────────

export type RecommendationReason = 'WEAK_CHAPTER' | 'UNTRIED' | 'NEW';

export interface RecommendedExam {
  id: string;
  title: string;
  type: string;
  status: string;
  visibility: string;
  timeLimitMins: number | null;
  primarySubjectId: string | null;
  primarySubject: {
    id: string;
    name: string;
    slug: string | null;
    iconCode: string | null;
    category: { id: string; name: string; slug: string };
  } | null;
  _count: { examQuestions: number };
  createdAt: string;
  updatedAt: string;
}

export interface RecommendationItem {
  exam: RecommendedExam;
  reason: RecommendationReason;
  reasonText: string;
  weakChapterCode?: string | null;
}

export function fetchPracticeRecommendations(limit = 6): Promise<RecommendationItem[]> {
  return apiFetch<RecommendationItem[]>(`/practice/recommendations?limit=${limit}`);
}

// ── Phase 2: Subject detail (PC-P2-1) ────────────────────────────────────

export interface PracticeChapterItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
  orderIndex: number;
  isDefault: boolean;
  /** Số câu hỏi APPROVED của chapter (visible cho student). */
  questionCount: number;
  /** Mastery user trong chapter này (0..100). 0 = chưa làm câu nào. */
  mastery: number;
  /** Số câu đã làm (auto-graded only) trong chapter. */
  attemptedCount: number;
}

export interface PracticeSubjectDetail {
  id: string;
  name: string;
  slug: string | null;
  code: string | null;
  description: string | null;
  iconCode: string | null;
  imageUrl: string | null;
  followerCount: number;
  status: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
  category: { id: string; name: string; slug: string };
  isFollowed: boolean;
  /** Mastery toàn môn (0..100). */
  mastery: number;
  /** Tên chapter có mastery thấp nhất (≥ MIN_SAMPLE). */
  weakChapterCode: string | null;
  chapters: PracticeChapterItem[];
  exams: RecommendedExam[];
}

export function fetchPracticeSubjectDetail(slug: string): Promise<PracticeSubjectDetail> {
  return apiFetch<PracticeSubjectDetail>(`/practice/subjects/${encodeURIComponent(slug)}`);
}

// ── Phase 2: Wrong-count (PC-P2-2 + PC-P2-4) ────────────────────────────

export interface WrongReviewSubjectCount {
  subjectId: string;
  subjectName: string;
  subjectSlug: string | null;
  count: number;
}

export interface WrongReviewBreakdown {
  total: number;
  bySubject: WrongReviewSubjectCount[];
}

export function fetchSubjectWrongCount(slug: string): Promise<{ count: number }> {
  return apiFetch<{ count: number }>(`/practice/subjects/${encodeURIComponent(slug)}/wrong-count`);
}

export function fetchWrongReviewBreakdown(): Promise<WrongReviewBreakdown> {
  return apiFetch<WrongReviewBreakdown>('/practice/me/wrong-review/breakdown');
}
