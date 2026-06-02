/**
 * Sanitize HTML từ rich text editor (TipTap output) trước khi lưu DB.
 *
 * Allowlist:
 *   - Inline format: b, strong, i, em, u, s, sub, sup, mark
 *   - Block: p, div, br, ul, ol, li, blockquote, h1-h6, pre, code
 *   - Image: img (src http/https only, no data: hoặc javascript:)
 *   - Link: a (href http/https only)
 *   - Math: KaTeX output (span/div với class katex/katex-mathml/katex-html/mathnormal/...)
 *     + MathML inline (math, mrow, mi, mn, mo, mfrac, msup, msub, msqrt, semantics, annotation)
 *
 * KHÔNG cho phép: script, iframe, embed, object, style, on* event handlers,
 * data: URI, javascript: URI.
 *
 * Dùng trong:
 *   - exam-attempts.service: trước khi save studentAnswer (essay answer)
 *   - questions.service: trước khi save content/explanation (essay question)
 *   - exam-attempts.service: trước khi save teacherFeedback
 */

import sanitizeHtml from 'sanitize-html';

// KaTeX render output dùng nhiều class tên rất specific. Allowlist là practical
// nhất so với regex match — KaTeX docs công bố các class này stable.
const KATEX_CLASSES = [
  'katex',
  'katex-display',
  'katex-mathml',
  'katex-html',
  'base',
  'strut',
  'mathnormal',
  'mathbf',
  'mathit',
  'mathrm',
  'mathcal',
  'mathfrak',
  'mathbb',
  'mathscr',
  'mathsf',
  'mathtt',
  'mord',
  'mbin',
  'mrel',
  'mopen',
  'mclose',
  'mpunct',
  'minner',
  'mop',
  'mspace',
  'msupsub',
  'vlist',
  'vlist-r',
  'vlist-t',
  'vlist-t2',
  'pstrut',
  'frac-line',
  'sizing',
  'reset-size1',
  'reset-size2',
  'reset-size3',
  'reset-size4',
  'reset-size5',
  'reset-size6',
  'reset-size7',
  'reset-size8',
  'reset-size9',
  'reset-size10',
  'reset-size11',
  'size1',
  'size2',
  'size3',
  'size4',
  'size5',
  'size6',
  'size7',
  'size8',
  'size9',
  'size10',
  'size11',
  'sqrt',
  'sqrt-line',
  'overline',
  'underline',
  'accent',
  'accent-body',
  'op-symbol',
  'large-op',
  'small-op',
  'delim-size1',
  'delim-size2',
  'delim-size3',
  'delim-size4',
  'nulldelimiter',
  'col-align-c',
  'col-align-l',
  'col-align-r',
  'arraycolsep',
];

const RICH_HTML_OPTS: sanitizeHtml.IOptions = {
  allowedTags: [
    // Inline
    'b', 'strong', 'i', 'em', 'u', 's', 'sub', 'sup', 'mark', 'small', 'span',
    // Block
    'p', 'div', 'br', 'ul', 'ol', 'li', 'blockquote', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'pre', 'code', 'hr',
    // Table (cho rich content)
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
    // Link + image (constrained)
    'a', 'img',
    // KaTeX MathML structural tags
    'math', 'mrow', 'mi', 'mn', 'mo', 'mfrac', 'msup', 'msub', 'msubsup', 'msqrt', 'mroot',
    'munder', 'mover', 'munderover', 'mspace', 'mtext', 'mstyle', 'mpadded',
    'semantics', 'annotation', 'mtable', 'mtr', 'mtd',
  ],
  allowedAttributes: {
    '*': ['class', 'style'],
    a: ['href', 'name', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    // KaTeX MathML attributes
    math: ['xmlns', 'display'],
    mfrac: ['linethickness'],
    mo: ['fence', 'separator', 'stretchy', 'symmetric', 'maxsize', 'minsize'],
    mspace: ['width'],
    annotation: ['encoding'],
  },
  // Chỉ allow http/https URL — chống `javascript:`, `data:` XSS.
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    img: ['http', 'https'],
    a: ['http', 'https', 'mailto'],
  },
  // Filter class theo allowlist — chỉ giữ KaTeX classes + 1 vài util basic.
  allowedClasses: {
    span: KATEX_CLASSES,
    div: KATEX_CLASSES,
    // Inline format hay dùng các class style chung — keep empty array means no class allowed.
  },
  // Filter style: chỉ allow font-size, color, text-align, font-weight (common).
  // Style position:fixed / top:0 có thể bị abuse → block.
  allowedStyles: {
    '*': {
      color: [/^#(0x)?[0-9a-f]+$/i, /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/],
      'background-color': [/^#(0x)?[0-9a-f]+$/i, /^rgb\(/],
      'text-align': [/^left$/, /^right$/, /^center$/, /^justify$/],
      'font-size': [/^\d+(\.\d+)?(px|em|rem|%)$/],
      'font-weight': [/^(normal|bold|\d{3})$/],
      'font-style': [/^(normal|italic)$/],
      'text-decoration': [/^(none|underline|line-through)$/],
    },
  },
  // Strip on* attributes (event handlers) — không có cách bypass vì
  // `allowedAttributes['*']` đã limit chỉ `class`+`style`.
  disallowedTagsMode: 'discard',
};

/**
 * Sanitize HTML cho student answer / teacher feedback / question content.
 * Trả về empty string nếu input không phải string hoặc rỗng sau strip.
 */
export function sanitizeRichHtml(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  return sanitizeHtml(trimmed, RICH_HTML_OPTS);
}

/**
 * Sanitize `customHead` (SEO override) — HTML chèn vào <head> cho mọi khách qua
 * endpoint public /api/public/seo. CHỈ cho phép thẻ metadata an toàn; loại bỏ
 * <script>, on*, javascript:/data: → chống stored XSS toàn site (vbsec M4).
 *
 * Allowlist: meta, link, title (kèm các thuộc tính chuẩn của chúng). Mọi thẻ
 * khác (script, style, iframe, base…) bị discard hoàn toàn.
 */
const HEAD_HTML_OPTS: sanitizeHtml.IOptions = {
  allowedTags: ['meta', 'link', 'title'],
  allowedAttributes: {
    meta: ['name', 'property', 'content', 'charset', 'http-equiv', 'itemprop'],
    link: ['rel', 'href', 'sizes', 'type', 'media', 'as', 'crossorigin', 'hreflang'],
    title: [],
  },
  // href/content chỉ cho http/https/mailto — chặn javascript:/data:
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
};

export function sanitizeHeadHtml(input: unknown): string {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';
  return sanitizeHtml(trimmed, HEAD_HTML_OPTS);
}

/**
 * Process studentAnswer JSON từ ExamAttempt submit/save.
 *
 * Shape variants:
 *   - MCQ:        { selected: 'A' } hoặc { selected: ['A','C'] } hoặc string 'A'
 *   - ESSAY (cũ): { text: 'plain text' }
 *   - ESSAY (mới): { richHtml: '<p>...</p>', latex?: 'x^2 + y' }
 *
 * Chỉ sanitize field `richHtml` (HTML). `latex` để raw (sẽ chỉ render qua
 * KaTeX phía client, không inject vào DOM trực tiếp).
 */
export function sanitizeStudentAnswer(input: unknown): unknown {
  if (input === null || input === undefined) return input;
  if (typeof input !== 'object') return input; // string/number/etc — pass through
  const obj = input as Record<string, unknown>;
  // Chỉ chạm field richHtml, mọi field khác giữ nguyên.
  if (typeof obj.richHtml === 'string') {
    return { ...obj, richHtml: sanitizeRichHtml(obj.richHtml) };
  }
  return obj;
}

/**
 * Bulk sanitize cho `answersState` (map từ saveAnswers endpoint).
 *
 * Input: { [examAttemptQuestionId]: studentAnswer }
 * Output: same shape với richHtml sanitized.
 */
export function sanitizeAnswersState(
  state: Record<string, unknown> | undefined | null,
): Record<string, unknown> {
  if (!state || typeof state !== 'object') return {};
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(state)) {
    out[k] = sanitizeStudentAnswer(v);
  }
  return out;
}
