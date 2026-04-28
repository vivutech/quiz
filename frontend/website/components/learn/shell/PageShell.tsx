/**
 * PageShell — single source of truth for page container.
 *
 * Replaces 8 different max-widths (720, 800, 860, 900, 1040, 1100, 1120, 1200)
 * scattered across 24 learn pages with 4 canonical widths.
 *
 * Usage:
 *   <PageShell>                          → default 1120px (most pages)
 *   <PageShell width="wide">             → 1280px (dashboard, data-dense)
 *   <PageShell width="narrow">           → 720px  (forms, results, detail)
 *   <PageShell width="full" padded={false}> → edge-to-edge (runners only)
 */

import type { CSSProperties, ReactNode } from 'react';

export type PageShellWidth = 'default' | 'wide' | 'narrow' | 'full';

const MAX_WIDTH_MAP: Record<Exclude<PageShellWidth, 'full'>, string> = {
  default: 'var(--shell-max-width)',
  wide: 'var(--shell-max-width-wide)',
  narrow: 'var(--shell-max-width-narrow)',
};

interface PageShellProps {
  width?: PageShellWidth;
  /** Disable horizontal/bottom padding — use only for full-bleed pages (runners). */
  padded?: boolean;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

export function PageShell({
  width = 'default',
  padded = true,
  className,
  style,
  children,
}: PageShellProps) {
  const maxWidth = width === 'full' ? '100%' : MAX_WIDTH_MAP[width];

  const baseStyle: CSSProperties = padded
    ? {
        width: '100%',
        maxWidth,
        margin: '0 auto',
        paddingLeft: 'var(--shell-padding-x)',
        paddingRight: 'var(--shell-padding-x)',
        paddingTop: 'var(--space-4)',
        paddingBottom: 'var(--shell-padding-bottom)',
      }
    : {
        width: '100%',
        maxWidth,
        margin: '0 auto',
      };

  return (
    <div className={className} style={{ ...baseStyle, ...style }}>
      {children}
    </div>
  );
}
