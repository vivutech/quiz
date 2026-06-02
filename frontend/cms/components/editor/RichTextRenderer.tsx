'use client';

/**
 * RichTextRenderer — render lại HTML đã save trong DB (student answer,
 * teacher feedback, question content...).
 *
 * Vì HTML đã được sanitize ở backend (sanitize-rich-html.util.ts),
 * dangerouslySetInnerHTML ở đây an toàn — không cần re-sanitize FE.
 *
 * KaTeX CSS được import qua math-utils (side-effect import). Render
 * mathlive output không cần JS, chỉ cần CSS để style các span class.
 */

import { useEffect, useRef } from 'react';

interface Props {
  html: string;
  className?: string;
}

export default function RichTextRenderer({ html, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // Side-effect import của KaTeX CSS — chỉ trigger khi component mount.
  // Tránh load CSS toàn cục unnecessary cho pages không render math.
  useEffect(() => {
    import('./math-utils').catch(() => {
      // CSS đã import qua side-effect bên trong math-utils.ts
    });
  }, []);

  return (
    <div
      ref={ref}
      className={className ?? 'sq-rich-content'}
      dangerouslySetInnerHTML={{ __html: html || '' }}
    />
  );
}
