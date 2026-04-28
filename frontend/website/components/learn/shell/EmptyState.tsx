/**
 * EmptyState — unified empty state UI.
 *
 * Replaces inconsistent Antd Empty + custom .bentoEmptyInline divs across
 * 8+ pages. Provides icon, title, description, and an optional CTA.
 */

import { InboxOutlined } from '@ant-design/icons';
import type { CSSProperties, ReactNode } from 'react';

interface EmptyStateProps {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Optional CTA — usually a primary Button or Link. */
  action?: ReactNode;
  /** Reduce padding for inline/in-card usage. */
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  compact = false,
  className,
}: EmptyStateProps) {
  const padY = compact ? 'var(--space-6)' : 'var(--space-12)';

  const wrap: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    gap: 'var(--space-3)',
    padding: `${padY} var(--space-4)`,
  };

  return (
    <div className={className} style={wrap} role="status">
      <div
        aria-hidden
        style={{
          width: compact ? 48 : 64,
          height: compact ? 48 : 64,
          borderRadius: 'var(--radius-pill)',
          background: 'var(--surface-tinted)',
          color: 'var(--ink-400)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: compact ? 22 : 28,
          marginBottom: 'var(--space-1)',
        }}
      >
        {icon ?? <InboxOutlined />}
      </div>
      <div
        style={{
          fontSize: compact ? 'var(--text-body-lg)' : 'var(--text-h2)',
          lineHeight: compact ? '24px' : 'var(--text-h2-lh)',
          fontWeight: 600,
          color: 'var(--ink-800)',
        }}
      >
        {title}
      </div>
      {description && (
        <div
          style={{
            fontSize: 'var(--text-body)',
            lineHeight: '22px',
            color: 'var(--ink-500)',
            maxWidth: 420,
          }}
        >
          {description}
        </div>
      )}
      {action && <div style={{ marginTop: 'var(--space-2)' }}>{action}</div>}
    </div>
  );
}
