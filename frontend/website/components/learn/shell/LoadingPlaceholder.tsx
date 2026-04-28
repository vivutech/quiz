/**
 * LoadingPlaceholder — unified loading state.
 *
 * Replaces 5 different inline `<div style={{ textAlign: 'center', padding: 80 }}>
 *   <Spin size="large" /></div>` patterns scattered across pages.
 */

import { Spin } from 'antd';
import type { CSSProperties } from 'react';

interface LoadingPlaceholderProps {
  size?: 'sm' | 'md' | 'lg';
  /** Optional helper text shown below the spinner. */
  message?: string;
  /** Override min-height for full-page loading vs in-card loading. */
  minHeight?: number | string;
  className?: string;
}

const SIZE_MAP = {
  sm: { spin: 'small' as const, min: 120 },
  md: { spin: 'default' as const, min: 240 },
  lg: { spin: 'large' as const, min: 380 },
};

export function LoadingPlaceholder({
  size = 'md',
  message,
  minHeight,
  className,
}: LoadingPlaceholderProps) {
  const cfg = SIZE_MAP[size];
  const style: CSSProperties = {
    minHeight: minHeight ?? cfg.min,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 'var(--space-3)',
    padding: 'var(--space-8) var(--space-4)',
  };

  return (
    <div className={className} style={style} role="status" aria-live="polite">
      <Spin size={cfg.spin} />
      {message && (
        <span
          style={{
            color: 'var(--ink-500)',
            fontSize: 'var(--text-body)',
            lineHeight: '22px',
          }}
        >
          {message}
        </span>
      )}
    </div>
  );
}
