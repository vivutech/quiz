/**
 * Quiz UI helpers — shared giữa các trang practice/quick-test/contest.
 *
 * Trước đây các hàm này được duplicate trong 6 page file. Gom về đây để 1 chỗ
 * duy nhất quản lý format đáp án + zero-pad cho countdown.
 */

/** Question option dạng chuẩn FE: `{ key: 'A', label: 'Nội dung' }`. */
export type QuizOption = { key: string; label: string };

/**
 * Backend lưu options theo 3 format khác nhau:
 *  - Legacy:  `string[]`        — chỉ có nội dung, key = letter A/B/C/D theo index
 *  - Newer:   `{ key, label }[]` — format chuẩn FE
 *  - Seeded:  `{ id, text }[]`   — format từ seed script (id="A", text="...")
 *
 * normalizeOptions chuẩn hoá về dạng `{ key, label }[]` để UI render đồng nhất.
 */
export function normalizeOptions(
  opts: string[] | QuizOption[] | { id: string; text: string }[] | null | undefined,
): QuizOption[] {
  if (!Array.isArray(opts) || opts.length === 0) return [];
  const first = opts[0];
  if (typeof first !== 'object' || first === null) {
    // Array of strings → use letters as keys
    return (opts as string[]).map((label, i) => ({
      key: String.fromCharCode(65 + i),
      label,
    }));
  }
  // { key, label } format
  if ('key' in first) {
    return opts as QuizOption[];
  }
  // { id, text } format (seed script)
  if ('id' in first && 'text' in first) {
    return (opts as { id: string; text: string }[]).map((o) => ({
      key: o.id,
      label: o.text,
    }));
  }
  return [];
}

/** Zero-pad a number to 2 chars. Dùng cho countdown HH:MM:SS. */
export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}
