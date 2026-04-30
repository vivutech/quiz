/**
 * Exam category palette — keyword-based detection from exam title.
 *
 * Tại sao keyword-based: dataset hiện tại không có cột `category` chính thức
 * trên Exam. Sau Phase A có `primaryTopicId` và sharePct nhưng category top-level
 * vẫn cần inferred từ title cho UI palette (chip màu phía trước Topic).
 * Khi dataset đủ lớn, có thể thay bằng `exam.primaryTopic.category.name`
 * mapped sang palette — interface giữ nguyên.
 *
 * Shared bởi:
 *   - `/learn/exams` (Thi Thử) — filter theo category + chip card
 *   - `/learn/topics/[slug]` (Topic detail) — chỉ chip card (Phase C)
 */

export type ExamCategory = {
  key: string;
  label: string;
  color: string;
  bg: string;
  border: string;
  /** Chuỗi keyword (lowercase) — title chứa bất kỳ keyword nào → match category này. */
  keywords: string[];
};

export const EXAM_CATEGORIES: ExamCategory[] = [
  {
    key: 'all',
    label: 'Tất cả',
    color: '#334155',
    bg: '#f1f5f9',
    border: '#cbd5e1',
    keywords: [],
  },
  {
    key: 'en',
    label: 'Tiếng Anh',
    color: '#059669',
    bg: '#ecfdf5',
    border: '#6ee7b7',
    keywords: ['tiếng anh', 'english', ' en —', 'anh —'],
  },
  {
    key: 'cntt',
    label: 'CNTT',
    color: '#2563eb',
    bg: '#eff6ff',
    border: '#93c5fd',
    keywords: [
      'cntt',
      'tin học',
      'công nghệ',
      'it —',
      'mạng',
      'cơ sở dữ liệu',
      'an toàn thông tin',
    ],
  },
  {
    key: 'bh',
    label: 'Bảo hiểm',
    color: '#d97706',
    bg: '#fffbeb',
    border: '#fcd34d',
    keywords: [' bh —', 'bảo hiểm'],
  },
  {
    key: 'other',
    label: 'Khác',
    color: '#7c3aed',
    bg: '#f5f3ff',
    border: '#c4b5fd',
    keywords: [],
  },
];

/** Slice các keyword-cats — bỏ "all" (không có keyword) và "other" (catch-all). */
const KEYWORD_CATS = EXAM_CATEGORIES.slice(1, -1);

/** Detect category key từ title. Fallback `other` nếu không match keyword nào. */
export function detectExamCategoryKey(title: string): string {
  const t = title.toLowerCase();
  for (const c of KEYWORD_CATS) {
    if (c.keywords.some((k) => t.includes(k))) return c.key;
  }
  return 'other';
}

/** Lookup category bằng key. Fallback về "Khác" nếu key lạ — never returns undefined. */
export function getExamCategory(key: string): ExamCategory {
  return (
    EXAM_CATEGORIES.find((c) => c.key === key) ??
    EXAM_CATEGORIES[EXAM_CATEGORIES.length - 1]
  );
}
