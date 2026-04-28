/**
 * StatCard — unified KPI / metric card.
 *
 * Replaces 8+ KpiCard variants in practice/results/profile/dashboard pages.
 * Supports 5 tones, optional trend chip, and optional href to make the
 * whole card clickable.
 */

import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

export type StatTone = 'brand' | 'warm' | 'success' | 'neutral' | 'danger';

interface StatTrend {
  direction: 'up' | 'down' | 'flat';
  /** Display string e.g. "+12%" or "-2 ngày". */
  value: string;
  /** Whether 'up' should be considered good (green) or bad (red).
   *  Default true (more = better). */
  positive?: boolean;
}

interface StatCardProps {
  icon?: ReactNode;
  label: string;
  /** Main value — numbers, percentages, formatted strings. */
  value: ReactNode;
  /** Optional secondary line (e.g. "trung bình 78%"). */
  meta?: ReactNode;
  tone?: StatTone;
  trend?: StatTrend;
  /** When set, the entire card becomes a Next.js Link. */
  href?: string;
  className?: string;
  style?: CSSProperties;
}

const TONE_MAP: Record<
  StatTone,
  { iconBg: string; iconColor: string; accent: string }
> = {
  brand: {
    iconBg: 'rgba(29, 143, 207, 0.12)',
    iconColor: 'var(--brand-primary)',
    accent: 'var(--brand-primary)',
  },
  warm: {
    iconBg: 'rgba(245, 158, 11, 0.14)',
    iconColor: 'var(--accent-warm)',
    accent: 'var(--accent-warm)',
  },
  success: {
    iconBg: 'rgba(21, 128, 61, 0.12)',
    iconColor: 'var(--accent-success)',
    accent: 'var(--accent-success)',
  },
  neutral: {
    iconBg: 'rgba(15, 23, 42, 0.06)',
    iconColor: 'var(--ink-700)',
    accent: 'var(--ink-700)',
  },
  danger: {
    iconBg: 'rgba(220, 38, 38, 0.10)',
    iconColor: 'var(--accent-danger)',
    accent: 'var(--accent-danger)',
  },
};

export function StatCard({
  icon,
  label,
  value,
  meta,
  tone = 'brand',
  trend,
  href,
  className,
  style,
}: StatCardProps) {
  const t = TONE_MAP[tone];

  const cardStyle: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-3)',
    padding: 'var(--space-4)',
    borderRadius: 'var(--radius-lg)',
    background: 'var(--surface-base)',
    border: '1px solid var(--border-subtle)',
    boxShadow: 'var(--shadow-flat)',
    transition: `box-shadow var(--duration-base) var(--ease-out),
                 transform var(--duration-base) var(--ease-out)`,
    height: '100%',
    minHeight: 80,
    cursor: href ? 'pointer' : 'default',
    textDecoration: 'none',
    color: 'inherit',
    ...style,
  };

  const inner = (
    <>
      {icon && (
        <div
          aria-hidden
          style={{
            width: 44,
            height: 44,
            borderRadius: 'var(--radius-md)',
            background: t.iconBg,
            color: t.iconColor,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 20,
            flexShrink: 0,
          }}
        >
          {icon}
        </div>
      )}
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            fontSize: 'var(--text-caption)',
            lineHeight: 'var(--text-caption-lh)',
            color: 'var(--ink-500)',
            marginBottom: 2,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {label}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 'var(--space-2)',
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              fontSize: 'var(--text-h1)',
              lineHeight: '1.1',
              fontWeight: 700,
              color: 'var(--ink-900)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {value}
          </div>
          {trend && <TrendChip trend={trend} />}
        </div>
        {meta && (
          <div
            style={{
              fontSize: 'var(--text-caption)',
              lineHeight: 'var(--text-caption-lh)',
              color: 'var(--ink-500)',
              marginTop: 2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {meta}
          </div>
        )}
      </div>
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        className={className}
        style={cardStyle}
        onMouseEnter={(e) => {
          e.currentTarget.style.boxShadow = 'var(--shadow-raised)';
          e.currentTarget.style.transform = 'translateY(-1px)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.boxShadow = 'var(--shadow-flat)';
          e.currentTarget.style.transform = 'translateY(0)';
        }}
      >
        {inner}
      </Link>
    );
  }

  return (
    <div className={className} style={cardStyle}>
      {inner}
    </div>
  );
}

function TrendChip({ trend }: { trend: StatTrend }) {
  const positive = trend.positive ?? true;
  const isGood =
    trend.direction === 'flat'
      ? null
      : positive
      ? trend.direction === 'up'
      : trend.direction === 'down';

  const color =
    isGood === null
      ? 'var(--ink-500)'
      : isGood
      ? 'var(--accent-success)'
      : 'var(--accent-danger)';
  const bg =
    isGood === null
      ? 'rgba(15, 23, 42, 0.06)'
      : isGood
      ? 'var(--accent-success-soft)'
      : 'var(--accent-danger-soft)';

  const Icon =
    trend.direction === 'up'
      ? ArrowUpOutlined
      : trend.direction === 'down'
      ? ArrowDownOutlined
      : null;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 4,
        padding: '2px 8px',
        borderRadius: 'var(--radius-sm)',
        background: bg,
        color,
        fontSize: 'var(--text-caption)',
        lineHeight: 'var(--text-caption-lh)',
        fontWeight: 600,
      }}
    >
      {Icon && <Icon style={{ fontSize: 11 }} />}
      {trend.value}
    </span>
  );
}
