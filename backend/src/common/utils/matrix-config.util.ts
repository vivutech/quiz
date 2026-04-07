/** matrix_config trên exams — đề động khi Start */
export type MatrixRow = { topicId: string; count: number; points: number };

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
    out.push({ topicId, count, points });
  }
  return out;
}
