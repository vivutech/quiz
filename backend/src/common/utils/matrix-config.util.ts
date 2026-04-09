import type { QuestionDifficulty } from '@prisma/client';

/** matrix_config trên exams — đề động khi Start */
export type MatrixRow = {
  topicId: string;
  count: number;
  points: number;
  /** Nếu có: chỉ random câu thuộc topic + độ khó này. Nếu không: mọi độ khó trong topic. */
  difficulty?: QuestionDifficulty;
};

const VALID_DIFFICULTY = new Set<string>(['EASY', 'MEDIUM', 'HARD']);

export function parseMatrixRows(raw: unknown): MatrixRow[] {
  if (!raw || typeof raw !== 'object') return [];
  const obj = raw as Record<string, unknown>;
  const rows = obj.rows;
  if (!Array.isArray(rows)) return [];
  const out: MatrixRow[] = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const row = r as Record<string, unknown>;
    const topicId = row.topicId;
    if (typeof topicId !== 'string' || topicId.length < 10) continue;
    const count = Math.max(0, Math.floor(Number(row.count) || 0));
    const pointsRaw = row.points != null ? Number(row.points) : 1;
    const points = Number.isFinite(pointsRaw) && pointsRaw >= 0 ? pointsRaw : 1;
    if (count === 0) continue;
    let difficulty: QuestionDifficulty | undefined;
    if (row.difficulty != null && typeof row.difficulty === 'string' && VALID_DIFFICULTY.has(row.difficulty)) {
      difficulty = row.difficulty as QuestionDifficulty;
    }
    const item: MatrixRow = { topicId, count, points };
    if (difficulty) item.difficulty = difficulty;
    out.push(item);
  }
  return out;
}
