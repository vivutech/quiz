'use client';

import React, { useMemo } from 'react';

/**
 * Render giải thích câu hỏi với highlight tự động cho:
 * - Điều/Khoản/Điểm pháp luật (vd: "Điều 5", "Khoản 2", "Điểm a")
 * - Tên bộ luật viết tắt (BLDS, BLHS, LDS, LHS)
 * - Năm Luật (vd: "BLDS 2015", "Luật BHXH 2014")
 * - Số văn bản (vd: "NĐ 73/2016", "TT 50/2017")
 *
 * Khi giáo viên đánh dấu manual bằng `<mark>` hoặc `**term**` trong nguồn,
 * markup đó được giữ nguyên (priority cao hơn auto-highlight).
 */

// ── Patterns ────────────────────────────────────────────────────────────────
// Order matters: longer/specific patterns first to avoid partial matches.
const LEGAL_PATTERNS: { regex: RegExp; className: string; tooltip?: string }[] = [
  // "Nghị định 73/2016/NĐ-CP", "NĐ 73/2016"
  {
    regex: /\b(?:Nghị\s+định|NĐ)\s+\d+\/\d{4}(?:\/[A-ZĐ-]+)?/gi,
    className: 'lt-decree',
    tooltip: 'Nghị định',
  },
  // "Thông tư 50/2017/TT-BTC", "TT 50/2017"
  {
    regex: /\b(?:Thông\s+tư|TT)\s+\d+\/\d{4}(?:\/[A-ZĐ-]+)?/gi,
    className: 'lt-circular',
    tooltip: 'Thông tư',
  },
  // "Luật BHXH 2014", "Luật Bảo hiểm 2018"
  {
    regex: /\bLuật\s+[A-Za-zÀ-ỹ\s]{2,40}\s+\d{4}\b/g,
    className: 'lt-law',
    tooltip: 'Luật',
  },
  // "BLDS 2015", "BLHS 2015"
  {
    regex: /\b(?:BLDS|BLHS|LDS|LHS|BLLĐ|BLLD)(?:\s+\d{4})?\b/g,
    className: 'lt-code',
    tooltip: 'Bộ luật',
  },
  // "Điều 5", "Điều 23 BLDS"
  {
    regex: /\bĐiều\s+\d+(?:[a-z])?\b/g,
    className: 'lt-article',
    tooltip: 'Điều luật',
  },
  // "Khoản 2", "Khoản 1a"
  {
    regex: /\bKhoản\s+\d+[a-z]?\b/g,
    className: 'lt-clause',
    tooltip: 'Khoản',
  },
  // "Điểm a", "Điểm b"
  {
    regex: /\bĐiểm\s+[a-zđ]\b/g,
    className: 'lt-point',
    tooltip: 'Điểm',
  },
];

interface MatchSpan {
  start: number;
  end: number;
  className: string;
  tooltip?: string;
}

function findMatches(text: string): MatchSpan[] {
  const matches: MatchSpan[] = [];
  for (const { regex, className, tooltip } of LEGAL_PATTERNS) {
    let m;
    const r = new RegExp(regex.source, regex.flags);
    while ((m = r.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      // Skip overlapping with already-found matches (first match wins)
      const overlaps = matches.some((x) => !(end <= x.start || start >= x.end));
      if (!overlaps) {
        matches.push({ start, end, className, tooltip });
      }
    }
  }
  return matches.sort((a, b) => a.start - b.start);
}

function renderText(text: string): React.ReactNode {
  const matches = findMatches(text);
  if (matches.length === 0) return text;

  const parts: React.ReactNode[] = [];
  let cursor = 0;
  matches.forEach((m, i) => {
    if (m.start > cursor) {
      parts.push(text.slice(cursor, m.start));
    }
    parts.push(
      <mark
        key={`m-${i}-${m.start}`}
        className={`legal-term ${m.className}`}
        title={m.tooltip}
      >
        {text.slice(m.start, m.end)}
      </mark>,
    );
    cursor = m.end;
  });
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts;
}

interface Props {
  /** Nội dung giải thích — text thuần hoặc markdown đơn giản (**bold**). */
  text: string | null | undefined;
  /** Có highlight tự động pháp lý không (mặc định: true). */
  autoHighlight?: boolean;
}

/**
 * Component render giải thích — split paragraphs, preserve line breaks.
 *
 * Rule:
 *  - Mỗi dòng là 1 đoạn <p>.
 *  - **bold** được render thành <strong>.
 *  - Auto-highlight legal terms nếu `autoHighlight !== false`.
 */
export function ExplanationRenderer({ text, autoHighlight = true }: Props) {
  const paragraphs = useMemo(() => {
    if (!text) return [];
    return text.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  }, [text]);

  if (!text || paragraphs.length === 0) {
    return (
      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>
        Câu này chưa có giải thích.
      </span>
    );
  }

  return (
    <div className="explanation-renderer">
      {paragraphs.map((p, i) => (
        <p key={i} style={{ margin: i === 0 ? '0 0 8px' : '8px 0' }}>
          {renderInline(p, autoHighlight)}
        </p>
      ))}
      <style jsx>{`
        .explanation-renderer :global(.legal-term) {
          padding: 1px 5px;
          border-radius: 4px;
          font-weight: 500;
          font-size: 0.95em;
          line-height: 1.4;
          white-space: nowrap;
        }
        .explanation-renderer :global(.lt-article) {
          background: #fef3c7;
          color: #92400e;
        }
        .explanation-renderer :global(.lt-clause) {
          background: #fde68a;
          color: #78350f;
        }
        .explanation-renderer :global(.lt-point) {
          background: #fef9c3;
          color: #713f12;
        }
        .explanation-renderer :global(.lt-code) {
          background: #dbeafe;
          color: #1e3a8a;
          font-weight: 600;
        }
        .explanation-renderer :global(.lt-law) {
          background: #e0e7ff;
          color: #312e81;
          font-weight: 500;
        }
        .explanation-renderer :global(.lt-decree) {
          background: #d1fae5;
          color: #065f46;
        }
        .explanation-renderer :global(.lt-circular) {
          background: #ccfbf1;
          color: #115e59;
        }
      `}</style>
    </div>
  );
}

/** Parse simple **bold** markdown + run legal highlighting on text segments. */
function renderInline(line: string, autoHighlight: boolean): React.ReactNode {
  // Split by **...** boundaries
  const segs = line.split(/(\*\*[^*]+\*\*)/g);
  return segs.map((seg, i) => {
    if (/^\*\*.+\*\*$/.test(seg)) {
      const inner = seg.slice(2, -2);
      return <strong key={i}>{autoHighlight ? renderText(inner) : inner}</strong>;
    }
    return (
      <React.Fragment key={i}>
        {autoHighlight ? renderText(seg) : seg}
      </React.Fragment>
    );
  });
}
