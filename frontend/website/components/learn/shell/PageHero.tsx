/**
 * PageHero — single source of truth for page header.
 *
 * Replaces 6 different patterns (lpHeader, mxHero, examWelcomeHeader,
 * Antd PageHeader, inline gradient cards, no-header) with 1 component
 * that supports 3 visual variants.
 *
 * Variants:
 *   - default: white surface, brand-tinted icon — most pages (hub/list/detail)
 *   - accent:  brand-primary tinted background — important hubs
 *   - warm:    amber gradient — Quick Test, daily challenges
 *
 * Usage:
 *   <PageHero
 *     back={{ href: '/learn', label: 'Trang chủ' }}
 *     icon={<AimOutlined />}
 *     eyebrow="ÔN LUYỆN"
 *     title="Trung tâm Ôn luyện"
 *     subtitle="Theo dõi tiến độ, tiếp tục bài đang làm..."
 *     actions={<Button type="primary">Tạo phiên</Button>}
 *   />
 */

import { ArrowLeftOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

export type PageHeroVariant = 'default' | 'accent' | 'warm';

interface PageHeroProps {
  /** Back link. `href` must be an internal route starting with `/` —
   *  external URLs and pseudo-protocols (javascript:, data:) are rejected
   *  to prevent caller bugs from creating unexpected navigation. */
  back?: { href: string; label?: string };
  icon?: ReactNode;
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Right-aligned actions on desktop, stacked below on mobile. */
  actions?: ReactNode;
  variant?: PageHeroVariant;
  className?: string;
  style?: CSSProperties;
}

/** Only allow internal routes for the back button. Returns null for any
 *  href that's empty, external (http://...), or a pseudo-protocol. */
function safeBackHref(href: string | undefined): string | null {
  if (!href || typeof href !== 'string') return null;
  if (!href.startsWith('/') || href.startsWith('//')) return null;
  return href;
}

export function PageHero({
  back,
  icon,
  eyebrow,
  title,
  subtitle,
  actions,
  variant = 'default',
  className,
  style,
}: PageHeroProps) {
  const variantStyles = getVariantStyles(variant);
  const backHref = back ? safeBackHref(back.href) : null;

  return (
    <header className={className} style={{ marginBottom: 'var(--space-6)', ...style }}>
      {back && backHref && (
        <div style={{ marginBottom: 'var(--space-3)' }}>
          <Link href={backHref} style={{ textDecoration: 'none' }}>
            <Button type="text" icon={<ArrowLeftOutlined />} size="small">
              {back.label ?? 'Quay lại'}
            </Button>
          </Link>
        </div>
      )}

      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 'var(--space-4)',
          padding: 'var(--space-5) var(--space-5)',
          borderRadius: 'var(--radius-lg)',
          background: variantStyles.background,
          border: variantStyles.border,
          boxShadow: variantStyles.shadow,
          flexWrap: 'wrap',
        }}
      >
        {icon && (
          <div
            aria-hidden
            style={{
              width: 48,
              height: 48,
              borderRadius: 'var(--radius-md)',
              background: variantStyles.iconBg,
              color: variantStyles.iconColor,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 22,
              flexShrink: 0,
            }}
          >
            {icon}
          </div>
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          {eyebrow && (
            <div
              style={{
                color: variantStyles.eyebrowColor,
                fontSize: 'var(--text-caption)',
                fontWeight: 700,
                letterSpacing: 1.2,
                textTransform: 'uppercase',
                marginBottom: 'var(--space-1)',
              }}
            >
              {eyebrow}
            </div>
          )}
          <h1
            style={{
              margin: 0,
              fontSize: 'var(--text-h1)',
              lineHeight: 'var(--text-h1-lh)',
              color: variantStyles.titleColor,
              fontWeight: 700,
              letterSpacing: '-0.01em',
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p
              style={{
                margin: '6px 0 0',
                fontSize: 'var(--text-body)',
                lineHeight: '22px',
                color: variantStyles.subtitleColor,
              }}
            >
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div
            style={{
              display: 'flex',
              gap: 'var(--space-2)',
              alignSelf: 'center',
              flexWrap: 'wrap',
            }}
          >
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}

function getVariantStyles(variant: PageHeroVariant) {
  switch (variant) {
    case 'accent':
      return {
        background:
          'linear-gradient(135deg, var(--brand-primary-soft) 0%, #ffffff 80%)',
        border: '1px solid rgba(29, 143, 207, 0.18)',
        shadow: 'var(--shadow-flat)',
        iconBg: 'rgba(29, 143, 207, 0.14)',
        iconColor: 'var(--brand-primary)',
        eyebrowColor: 'var(--brand-primary)',
        titleColor: 'var(--ink-900)',
        subtitleColor: 'var(--ink-500)',
      };
    case 'warm':
      return {
        background: 'linear-gradient(135deg, #fef3c7 0%, #fed7aa 100%)',
        border: '1px solid rgba(245, 158, 11, 0.35)',
        shadow: 'var(--shadow-flat)',
        iconBg: 'rgba(255, 255, 255, 0.7)',
        iconColor: 'var(--accent-warm)',
        eyebrowColor: '#92400e',
        titleColor: '#78350f',
        subtitleColor: '#a16207',
      };
    case 'default':
    default:
      return {
        background: 'var(--surface-base)',
        border: '1px solid var(--border-subtle)',
        shadow: 'var(--shadow-flat)',
        iconBg: 'rgba(29, 143, 207, 0.10)',
        iconColor: 'var(--brand-primary)',
        eyebrowColor: 'var(--brand-primary)',
        titleColor: 'var(--ink-900)',
        subtitleColor: 'var(--ink-500)',
      };
  }
}
