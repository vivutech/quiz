/**
 * Quiz grading helpers — shared giữa exam-attempts, practice-sessions, quick-test.
 *
 * Trước đây các hàm này được duplicate trong 3 service file. Gom về đây để
 * 1 chỗ duy nhất quản lý logic chấm điểm + utility.
 */

import { QuestionType } from '@prisma/client';

/**
 * Fisher-Yates shuffle, không mutate input.
 * Dùng cho random pick câu hỏi khi tạo phiên/đề.
 */
export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Pick `n` phần tử ngẫu nhiên từ mảng. Trả mảng rỗng nếu n <= 0.
 */
export function pickRandom<T>(arr: T[], n: number): T[] {
  if (n <= 0) return [];
  const s = shuffle(arr);
  return s.slice(0, Math.min(n, s.length));
}

/**
 * So sánh 2 giá trị JSON-serializable bằng cách stringify + so sánh.
 * Trả `false` nếu stringify throw (vd circular reference).
 */
export function jsonEqual(a: unknown, b: unknown): boolean {
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * So sánh đáp án học viên với đáp án đúng.
 *
 * - MULTI_CHOICE: sort + so sánh array (thứ tự không quan trọng)
 * - Còn lại: so sánh JSON nguyên si
 */
export function answerMatches(
  student: unknown,
  correct: unknown,
  qType?: QuestionType,
): boolean {
  if (qType === 'MULTI_CHOICE' && Array.isArray(correct)) {
    const s = Array.isArray(student) ? student : [];
    const a = [...s].map(String).sort();
    const b = [...correct].map(String).sort();
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return jsonEqual(student, correct);
}

/**
 * Date object đại diện cho 0h hôm nay (theo timezone server).
 * Dùng cho daily quest, quick-test once-per-day query, etc.
 */
export function todayDateOnly(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Stable yyyy-mm-dd key in the SERVER local timezone (Asia/Ho_Chi_Minh
 * for this deployment). Use for streak / trend bucketing so the day
 * boundary matches todayDateOnly() and the daily-quest/quick-test
 * unique index. Do NOT use `Date.toISOString()` — it always returns
 * UTC, which is 7 hours off and causes streak mismatch near midnight.
 */
export function localDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}
