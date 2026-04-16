import { createHash } from 'crypto';

export function stripHtmlLite(s: string): string {
  return (s || '').replace(/<[^>]+>/g, ' ');
}

export function normalizeQuestionText(s: string): string {
  const raw = stripHtmlLite(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  // Giữ chữ/số cơ bản, quy về khoảng trắng.
  return raw
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeOptions(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((x) => (x == null ? '' : String(x)).trim())
    .filter((x) => x.length > 0);
}

export function normalizeCorrectAnswer(v: unknown): string {
  if (v == null) return '';
  // DB lưu Json: string ("B") hoặc array ["B","D"].
  if (Array.isArray(v)) {
    const arr = v
      .map((x) => (x == null ? '' : String(x)).trim().toUpperCase())
      .filter((x) => x.length > 0);
    const uniq = [...new Set(arr)].sort();
    return uniq.join(',');
  }
  return String(v).trim().toUpperCase();
}

export function fingerprintQuestion(content: string, options: unknown): string {
  const c = normalizeQuestionText(content);
  const o = normalizeOptions(options).map(normalizeQuestionText).join('||');
  const payload = `${c}||${o}`;
  return createHash('sha256').update(payload).digest('hex');
}

export function buildFuzzyText(content: string, options: unknown, correctAnswer: unknown): string {
  const c = normalizeQuestionText(content);
  const o = normalizeOptions(options).map(normalizeQuestionText).join('||');
  const a = normalizeCorrectAnswer(correctAnswer);
  return `q:${c}||o:${o}||a:${a}`;
}

export function trigrams(s: string): Set<string> {
  const t = normalizeQuestionText(s);
  const out = new Set<string>();
  if (!t) return out;
  const padded = `  ${t}  `;
  for (let i = 0; i < padded.length - 2; i++) {
    out.add(padded.slice(i, i + 3));
  }
  return out;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  // iterate smaller
  const [sm, lg] = a.size <= b.size ? [a, b] : [b, a];
  for (const x of sm) {
    if (lg.has(x)) inter += 1;
  }
  const union = a.size + b.size - inter;
  return union === 0 ? 0 : inter / union;
}

export function clamp01(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

