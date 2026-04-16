import * as XLSX from 'xlsx';

/** Khớp `QuestionDifficulty` / `QuestionType` trên API. */
type QuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD';

/** Định dạng file mẫu: `Cau hoi trac nghiem tskt_1.xlsx` (sheet `PAR`, 100+ dòng). */
export const TSKT_EXCEL_COLUMN_MAP: {
  excelColumn: string;
  apiField: string;
  storedAs: string;
}[] = [
  {
    excelColumn: 'Question',
    apiField: 'content',
    storedAs: 'Nội dung câu (text/HTML nhẹ), cột bắt buộc.',
  },
  {
    excelColumn: 'Choice1 … Choice20',
    apiField: 'options',
    storedAs: 'Mảng chuỗi theo thứ tự; chỉ lấy ô có nội dung (trim), tối thiểu 2 phương án.',
  },
  {
    excelColumn: 'Correct Answer',
    apiField: 'correctAnswer',
    storedAs:
      'SC: số 1…N (1 = phương án đầu tiên) → chữ cái A, B, C…; MC: danh sách số, ví dụ "2,4" → ["B","D"].',
  },
  {
    excelColumn: 'Level of difficult',
    apiField: 'difficulty',
    storedAs: 'Ánh xạ: TB / trung bình → MEDIUM; D / dễ / DE → EASY; K / khó → HARD; để trống → MEDIUM.',
  },
  {
    excelColumn: 'Question type',
    apiField: 'type',
    storedAs: 'SC hoặc để trống → SINGLE_CHOICE; MC → MULTI_CHOICE (nhiều đáp án).',
  },
  {
    excelColumn: 'Question Pool Level 1–5',
    apiField: 'poolPath',
    storedAs: 'Gộp các cấp không rỗng thành một chuỗi phân cấp lưu riêng (không nhét vào explanation).',
  },
  {
    excelColumn: 'Question ID',
    apiField: 'sourceQuestionId',
    storedAs: 'Lưu riêng vào cột `questions.source_question_id` (bắt buộc nhập khi import; có thể trùng).',
  },
  {
    excelColumn: 'STT',
    apiField: '—',
    storedAs: 'Không gửi API (chỉ hiển thị số dòng khi báo lỗi).',
  },
  {
    excelColumn: 'Action',
    apiField: '—',
    storedAs: 'Tùy chọn: chỉ import dòng Action = A (mặc định bật).',
  },
];

export type ParsedTsktRow = {
  sheetRow: number;
  sourceQuestionId: string;
  poolPath: string;
  content: string;
  options: string[];
  correctAnswer: string | string[];
  difficulty: QuestionDifficulty;
  type: 'SINGLE_CHOICE' | 'MULTI_CHOICE';
};

export type TsktParseError = { sheetRow: number; message: string };

export type TsktParseResult = {
  ok: ParsedTsktRow[];
  errors: TsktParseError[];
  skipped: number;
  duplicateSourceIds: { id: string; count: number }[];
  sheetName: string;
};

function normCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return String(v).trim();
}

function headerKey(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/** Map tiêu đề cột linh hoạt (không phân biệt hoa thường, bỏ dấu). */
function buildHeaderIndex(headerRow: unknown[]): Map<string, number> {
  const m = new Map<string, number>();
  headerRow.forEach((cell, i) => {
    const k = headerKey(normCell(cell));
    if (k) m.set(k, i);
  });
  return m;
}

function colIdx(headers: Map<string, number>, ...aliases: string[]): number | undefined {
  for (const a of aliases) {
    const k = headerKey(a);
    if (headers.has(k)) return headers.get(k);
  }
  return undefined;
}

function parseDifficulty(raw: string): QuestionDifficulty {
  const s = raw.trim().toUpperCase();
  if (!s) return 'MEDIUM';
  if (s === 'TB' || s.includes('TRUNG')) return 'MEDIUM';
  if (s === 'D' || s === 'DE' || s.includes('DE ') || s === 'EASY') return 'EASY';
  if (s === 'K' || s === 'HARD' || s.includes('KHO')) return 'HARD';
  return 'MEDIUM';
}

function optionLetter(i: number): string {
  return String.fromCharCode(65 + i);
}

function collectChoices(row: unknown[], headers: Map<string, number>): string[] {
  const out: string[] = [];
  for (let n = 1; n <= 30; n++) {
    const keys = [`choice${n}`, `choice ${n}`, `lua chon ${n}`, `lựa chọn ${n}`];
    let idx: number | undefined;
    for (const k of keys) {
      idx = headers.get(k);
      if (idx !== undefined) break;
    }
    if (idx === undefined) continue;
    const t = normCell(row[idx]);
    if (t) out.push(t);
  }
  return out;
}

function poolText(row: unknown[], headers: Map<string, number>): string {
  const parts: string[] = [];
  for (let level = 1; level <= 8; level++) {
    const keys = [
      `question pool level ${level}`,
      `pool level ${level}`,
      `cap ${level}`,
    ];
    let idx: number | undefined;
    for (const k of keys) {
      idx = colIdx(headers, k);
      if (idx !== undefined) break;
    }
    if (idx === undefined) {
      const nk = headerKey(`question pool level ${level}`);
      idx = headers.get(nk);
    }
    if (idx === undefined) continue;
    const t = normCell(row[idx]);
    if (t) parts.push(t);
  }
  return parts.join(' / ');
}

function parseCorrectIndex(raw: unknown, numChoices: number): { index0: number } | { error: string } {
  let n: number;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    n = Math.round(raw);
  } else {
    const s = normCell(raw).replace(',', '.');
    if (!s) return { error: 'Correct Answer trống' };
    const f = parseFloat(s);
    if (!Number.isFinite(f)) return { error: `Correct Answer không hợp lệ: "${s}"` };
    n = Math.round(f);
  }
  if (n < 1 || n > numChoices) {
    return { error: `Correct Answer = ${n} nhưng chỉ có ${numChoices} phương án` };
  }
  return { index0: n - 1 };
}

function parseCorrectIndices(raw: unknown, numChoices: number): { indices0: number[] } | { error: string } {
  const s = normCell(raw);
  if (!s) return { error: 'Correct Answer trống' };
  const parts = s
    .split(/[;,]/g)
    .map((x) => x.trim())
    .filter(Boolean);
  if (!parts.length) return { error: 'Correct Answer trống' };
  const indices: number[] = [];
  for (const p of parts) {
    const f = parseFloat(p.replace(',', '.'));
    if (!Number.isFinite(f)) return { error: `Correct Answer không hợp lệ: "${s}"` };
    const n = Math.round(f);
    if (n < 1 || n > numChoices) {
      return { error: `Correct Answer = ${n} nhưng chỉ có ${numChoices} phương án` };
    }
    indices.push(n - 1);
  }
  const uniq = [...new Set(indices)].sort((a, b) => a - b);
  if (!uniq.length) return { error: 'Correct Answer trống' };
  return { indices0: uniq };
}

/**
 * Đọc file .xlsx định dạng TSKT (sheet đầu tiên hoặc sheet tên PAR).
 * @param options.onlyActionA - mặc định true: bỏ qua dòng có Action khác A (nếu có cột Action).
 */
export async function parseTsktExcel(
  file: File,
  options?: { onlyActionA?: boolean },
): Promise<TsktParseResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames.includes('PAR') ? 'PAR' : wb.SheetNames[0];
  if (!sheetName) {
    return {
      ok: [],
      errors: [{ sheetRow: 0, message: 'File không có sheet.' }],
      skipped: 0,
      duplicateSourceIds: [],
      sheetName: '',
    };
  }
  const sheet = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  }) as unknown[][];

  if (!matrix.length) {
    return {
      ok: [],
      errors: [{ sheetRow: 0, message: 'Sheet trống.' }],
      skipped: 0,
      duplicateSourceIds: [],
      sheetName,
    };
  }

  const headerRow = matrix[0] || [];
  const headers = buildHeaderIndex(headerRow);

  const qCol = colIdx(headers, 'question', 'cau hoi', 'câu hỏi', 'noi dung cau hoi');
  const caCol = colIdx(headers, 'correct answer', 'dap an dung', 'đáp án đúng', 'correctanswer');
  const idCol = colIdx(headers, 'question id', 'ma cau', 'mã câu');
  const diffCol = colIdx(headers, 'level of difficult', 'do kho', 'độ khó', 'muc do kho', 'mức độ khó');
  const typeCol = colIdx(headers, 'question type', 'loai cau', 'loại câu');
  const actionCol = colIdx(headers, 'action');

  if (qCol === undefined || caCol === undefined) {
    return {
      ok: [],
      errors: [
        {
          sheetRow: 1,
          message:
            'Thiếu cột bắt buộc: cần có “Question” và “Correct Answer” (hoặc tên tương đương).',
        },
      ],
      skipped: 0,
      duplicateSourceIds: [],
      sheetName,
    };
  }

  const ok: ParsedTsktRow[] = [];
  const errors: TsktParseError[] = [];
  let skipped = 0;
  const idCounts = new Map<string, number>();
  const onlyActionA = options?.onlyActionA !== false;

  for (let r = 1; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const sheetRow = r + 1;
    if (onlyActionA && actionCol !== undefined) {
      const act = normCell(row[actionCol]).toUpperCase();
      if (act && act !== 'A') {
        skipped += 1;
        continue;
      }
    }
    const question = normCell(row[qCol]);
    if (!question) {
      skipped += 1;
      continue;
    }

    const choices = collectChoices(row, headers);
    if (choices.length < 2) {
      errors.push({ sheetRow, message: 'Cần ít nhất 2 phương án (Choice1, Choice2, …) có nội dung.' });
      continue;
    }

    const rawAns = row[caCol!];
    const diffRaw = diffCol !== undefined ? normCell(row[diffCol]) : '';
    const difficulty = parseDifficulty(diffRaw);
    const typeRaw = typeCol !== undefined ? normCell(row[typeCol]).toUpperCase() : '';
    const isMulti = typeRaw === 'MC' || typeRaw.includes('MULTI');
    const isSingle = !typeRaw || typeRaw === 'SC' || typeRaw.startsWith('S');

    if (!isMulti && !isSingle) {
      errors.push({ sheetRow, message: `Question type không hỗ trợ: "${typeRaw}"` });
      continue;
    }

    let correctAnswer: string | string[];
    let type: 'SINGLE_CHOICE' | 'MULTI_CHOICE' = 'SINGLE_CHOICE';
    if (isMulti) {
      const parsed = parseCorrectIndices(rawAns, choices.length);
      if ('error' in parsed) {
        errors.push({ sheetRow, message: parsed.error });
        continue;
      }
      correctAnswer = parsed.indices0.map((i) => optionLetter(i));
      type = 'MULTI_CHOICE';
    } else {
      const parsed = parseCorrectIndex(rawAns, choices.length);
      if ('error' in parsed) {
        errors.push({ sheetRow, message: parsed.error });
        continue;
      }
      correctAnswer = optionLetter(parsed.index0);
      type = 'SINGLE_CHOICE';
    }

    const qid = idCol !== undefined ? normCell(row[idCol]) : '';
    if (qid) idCounts.set(qid, (idCounts.get(qid) || 0) + 1);

    const pool = poolText(row, headers);

    ok.push({
      sheetRow,
      sourceQuestionId: qid,
      poolPath: pool,
      content: question,
      options: choices,
      correctAnswer,
      difficulty,
      type,
    });
  }

  const duplicateSourceIds = [...idCounts.entries()]
    .filter(([, c]) => c > 1)
    .map(([id, count]) => ({ id, count }));

  return {
    ok,
    errors,
    skipped,
    duplicateSourceIds,
    sheetName,
  };
}
