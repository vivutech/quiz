'use client';

/**
 * DailyActionsRow — always-visible daily quick shortcuts on the home dashboard.
 *
 * Sits BELOW the TodayHero. While TodayHero shows ONE smart contextual CTA
 * (resume/weak/quick-test/streak/new-exam picked by state machine), this row
 * shows persistent quick-launch shortcuts:
 *
 *   [⚡ Quick Test (3 states)] [📚 Ôn nhanh 10 câu] [🔁 Ôn câu sai (if count > 0)]
 *
 * Built with the Phase 1 design tokens (--accent-warm, --brand-primary, etc).
 * Replaces the old qtWidget* / practice10* / dailyActionsRow CSS classes that
 * were removed in Phase 5 cleanup.
 */

import { RightOutlined } from '@ant-design/icons';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

export type QuickTestState =
  | { state: 'notStarted' }
  | { state: 'inProgress'; sessionId: string }
  | {
      state: 'completed';
      sessionId: string;
      correctCount: number;
      totalQuestions: number;
      bonusXp: number;
    }
  | null;

interface DailyActionsRowProps {
  quickTest: QuickTestState;
  /** Optional: number of questions due for spaced-repetition review today.
   *  When > 0, render a 3rd card linking to /learn/practice/review-wrong. */
  wrongReviewCount?: number;
}

export function DailyActionsRow({ quickTest, wrongReviewCount }: DailyActionsRowProps) {
  return (
    <section
      aria-label="Hành động nhanh hôm nay"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 'var(--space-3)',
        marginBottom: 'var(--space-6)',
      }}
    >
      {/* Quick Test — 3 states */}
      {(!quickTest || quickTest.state === 'notStarted') && (
        <ActionCard
          href="/learn/quick-test"
          variant="warm"
          icon="⚡"
          title="Quick Test hôm nay"
          badge="MỚI"
          subtitle={
            <>
              5 câu · 60s · tối đa <strong>+50 XP</strong>
            </>
          }
          cta="Bắt đầu"
        />
      )}

      {quickTest?.state === 'inProgress' && (
        <ActionCard
          href={`/learn/quick-test/run/${quickTest.sessionId}`}
          variant="warm-strong"
          icon="⚡"
          title="Quick Test chưa kết thúc"
          subtitle="Đồng hồ vẫn chạy — quay lại ngay!"
          cta="Tiếp tục"
        />
      )}

      {quickTest?.state === 'completed' && (
        <ActionCard
          href={`/learn/quick-test/result/${quickTest.sessionId}`}
          variant="success"
          icon="✅"
          title="Quick Test xong hôm nay"
          score={`${quickTest.correctCount}/${quickTest.totalQuestions}`}
          subtitle={`+${quickTest.bonusXp} XP · Reset 0h ngày mai 🌙`}
          cta="Xem chi tiết"
          ctaVariant="ghost"
        />
      )}

      {/* Ôn nhanh 10 câu — always available */}
      <ActionCard
        href="/learn/practice/setup?totalQuestions=10"
        variant="brand"
        icon="📚"
        title="Ôn nhanh 10 câu"
        badge="KHÔNG GIỚI HẠN"
        subtitle="Chọn chủ đề bạn quan tâm · chấm + giải thích từng câu"
        cta="Tạo phiên"
      />

      {/* Ôn câu sai — only render if there's something to review */}
      {wrongReviewCount != null && wrongReviewCount > 0 && (
        <ActionCard
          href="/learn/practice/review-wrong"
          variant="danger"
          icon="🔁"
          title="Ôn câu sai"
          badge={`${wrongReviewCount} CÂU`}
          subtitle="Spaced repetition — câu sai quay lại đến khi thuộc"
          cta="Ôn lại"
        />
      )}
    </section>
  );
}

// ── Internal card primitive ──────────────────────────────────────────────────

type CardVariant = 'warm' | 'warm-strong' | 'success' | 'brand' | 'danger';

interface ActionCardProps {
  href: string;
  variant: CardVariant;
  icon: string;
  title: string;
  badge?: string;
  score?: string;
  subtitle: ReactNode;
  cta: string;
  ctaVariant?: 'solid' | 'ghost';
}

function ActionCard({
  href,
  variant,
  icon,
  title,
  badge,
  score,
  subtitle,
  cta,
  ctaVariant = 'solid',
}: ActionCardProps) {
  const palette = getPalette(variant);

  const cardStyle: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-3)',
    padding: 'var(--space-4) var(--space-4)',
    borderRadius: 'var(--radius-lg)',
    background: palette.bg,
    border: `1px solid ${palette.border}`,
    boxShadow: 'var(--shadow-flat)',
    textDecoration: 'none',
    color: 'inherit',
    transition: `box-shadow var(--duration-base) var(--ease-out),
                 transform var(--duration-base) var(--ease-out),
                 border-color var(--duration-base) var(--ease-out)`,
    position: 'relative',
    overflow: 'hidden',
    minHeight: 84,
  };

  const ctaStyle: CSSProperties =
    ctaVariant === 'ghost'
      ? {
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(255, 255, 255, 0.7)',
          color: palette.accent,
          fontSize: 'var(--text-body)',
          fontWeight: 700,
          padding: '8px 14px',
          borderRadius: 'var(--radius-md)',
          border: `1px solid ${palette.border}`,
          flexShrink: 0,
          whiteSpace: 'nowrap',
        }
      : {
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: palette.accent,
          color: '#fff',
          fontSize: 'var(--text-body)',
          fontWeight: 700,
          padding: '10px 16px',
          borderRadius: 'var(--radius-md)',
          flexShrink: 0,
          whiteSpace: 'nowrap',
        };

  return (
    <Link
      href={href}
      style={cardStyle}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-raised)';
        e.currentTarget.style.transform = 'translateY(-1px)';
        e.currentTarget.style.borderColor = palette.accent;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-flat)';
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.borderColor = palette.border;
      }}
    >
      <div
        aria-hidden
        style={{
          width: 44,
          height: 44,
          borderRadius: 'var(--radius-md)',
          background: 'rgba(255, 255, 255, 0.85)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 22,
          flexShrink: 0,
          boxShadow: 'var(--shadow-flat)',
        }}
      >
        {icon}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            flexWrap: 'wrap',
            marginBottom: 2,
          }}
        >
          <span
            style={{
              fontSize: 'var(--text-h3)',
              lineHeight: 'var(--text-h3-lh)',
              fontWeight: 700,
              color: palette.titleColor,
            }}
          >
            {title}
          </span>
          {badge && (
            <span
              style={{
                background: palette.accent,
                color: '#fff',
                fontSize: 10,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 'var(--radius-sm)',
                letterSpacing: 0.5,
              }}
            >
              {badge}
            </span>
          )}
          {score && (
            <span
              style={{
                background: 'var(--accent-success)',
                color: '#fff',
                fontSize: 11,
                fontWeight: 700,
                padding: '3px 9px',
                borderRadius: 'var(--radius-sm)',
                letterSpacing: 0.3,
              }}
            >
              {score}
            </span>
          )}
        </div>
        <div
          style={{
            fontSize: 'var(--text-body)',
            lineHeight: '20px',
            color: palette.subtitleColor,
          }}
        >
          {subtitle}
        </div>
      </div>
      <div style={ctaStyle}>
        {cta} <RightOutlined />
      </div>
    </Link>
  );
}

function getPalette(v: CardVariant) {
  switch (v) {
    case 'warm':
      return {
        bg: 'linear-gradient(135deg, #fef3c7 0%, #fed7aa 100%)',
        border: 'rgba(245, 158, 11, 0.30)',
        accent: 'var(--accent-warm)',
        titleColor: 'var(--ink-900)',
        subtitleColor: '#a16207',
      };
    case 'warm-strong':
      return {
        bg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
        border: '#f59e0b',
        accent: '#d97706',
        titleColor: 'var(--ink-900)',
        subtitleColor: '#a16207',
      };
    case 'success':
      return {
        bg: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
        border: '#86efac',
        accent: 'var(--accent-success)',
        titleColor: 'var(--ink-900)',
        subtitleColor: '#15803d',
      };
    case 'brand':
      return {
        bg: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)',
        border: 'rgba(29, 143, 207, 0.30)',
        accent: 'var(--brand-primary)',
        titleColor: 'var(--ink-900)',
        subtitleColor: '#1e7bb0',
      };
    case 'danger':
      return {
        bg: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)',
        border: 'rgba(220, 38, 38, 0.25)',
        accent: 'var(--accent-danger)',
        titleColor: 'var(--ink-900)',
        subtitleColor: '#b91c1c',
      };
  }
}
