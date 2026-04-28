/**
 * ErrorState — unified error state UI.
 *
 * Use when API calls fail. Provides clear error message + retry action,
 * complies with WCAG: error indicated by icon + text (not color alone).
 */

import { ReloadOutlined, WarningOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import type { CSSProperties, ReactNode } from 'react';

interface ErrorStateProps {
  title?: ReactNode;
  description?: ReactNode;
  /** Callback for the primary "Thử lại" button. */
  onRetry?: () => void;
  /** Custom action node — overrides the default retry button. */
  action?: ReactNode;
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  title = 'Không tải được dữ liệu',
  description = 'Đã có lỗi xảy ra. Vui lòng thử lại trong giây lát.',
  onRetry,
  action,
  compact = false,
  className,
}: ErrorStateProps) {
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
    <div className={className} style={wrap} role="alert" aria-live="assertive">
      <div
        aria-hidden
        style={{
          width: compact ? 48 : 64,
          height: compact ? 48 : 64,
          borderRadius: 'var(--radius-pill)',
          background: 'var(--accent-danger-soft)',
          color: 'var(--accent-danger)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: compact ? 22 : 28,
        }}
      >
        <WarningOutlined />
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
      {action ?? (
        onRetry && (
          <Button
            type="primary"
            icon={<ReloadOutlined />}
            onClick={onRetry}
            style={{ marginTop: 'var(--space-2)', borderRadius: 'var(--radius-md)' }}
          >
            Thử lại
          </Button>
        )
      )}
    </div>
  );
}
