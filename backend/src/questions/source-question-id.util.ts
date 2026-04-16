import { QuestionType } from '@prisma/client';

const TYPE_CODE: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'SC',
  MULTI_CHOICE: 'MC',
  ESSAY: 'ES',
  LISTENING_MC: 'LM',
  READING_MC: 'RM',
  ERROR_IDENTIFICATION: 'EI',
  OFFICE_TASK: 'OT',
};

export function questionTypeCode(type: QuestionType): string {
  return TYPE_CODE[type];
}

/** Normalize topic code for Question ID: uppercase, strip spaces. */
export function normalizeTopicCodeForQuestionId(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function buildAutoSourceQuestionIdPrefix(topicCode: string, type: QuestionType): string {
  const tc = normalizeTopicCodeForQuestionId(topicCode);
  return `${tc}-${questionTypeCode(type)}-`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Next id = PREFIX + 5 digits; only counts rows matching PREFIX + exactly 5 digits. */
export function nextAutoSourceQuestionIdFromExisting(prefix: string, existingIds: (string | null)[]): string {
  const re = new RegExp(`^${escapeRegExp(prefix)}\\d{5}$`);
  let max = 0;
  for (const id of existingIds) {
    if (!id || !re.test(id)) continue;
    const n = Number(id.slice(prefix.length));
    if (Number.isInteger(n) && n > max) max = n;
  }
  const next = max + 1;
  if (next > 99999) {
    throw new Error(
      '\u0110\u00e3 v\u01b0\u1ee3t gi\u1edbi h\u1ea1n 99999 m\u00e3 t\u1ef1 \u0111\u1ed9ng cho ti\u1ec1n t\u1ed1 n\u00e0y',
    );
  }
  return `${prefix}${String(next).padStart(5, '0')}`;
}
