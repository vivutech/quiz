'use client';

/**
 * DailyActionsRow — 2-column home panel below TodayHero.
 *
 * Layout (per user spec):
 *   ┌─────────────────────────┐  ┌──────────────────────────┐
 *   │ 📚 Ôn nhanh 10 câu     │  │ Tiến độ tổng quan       │
 *   │   (action shortcut)    │  │   3 stats + weekly goal │
 *   └─────────────────────────┘  └──────────────────────────┘
 *
 * Quick Test is intentionally NOT here — it lives in the TodayHero state
 * machine (priority 3). Surfacing it twice on the same fold was redundant.
 *
 * Built with Phase 1 design tokens. Replaces the old qtWidget- and
 * practice10- prefixed CSS classes that were removed in Phase 5 cleanup.
 */

import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  RightOutlined,
} from '@ant-design/icons';
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

interface DailyActionsRowProps {
  /** Number of practice attempts completed by user (lifetime / aggregate). */
  completedCount: number;
  /** Average accuracy percentage 0-100, or null if no completed attempts. */
  avgAccuracyPercent: number | null;
  /** Total time spent learning, pre-formatted (e.g. "21m" / "2h 30m"). */
  timeSpentLabel: string;
  /** Practice attempts done this week (Mon → Sun). */
  weeklyDone: number;
  /** Weekly goal target (e.g. 5). */
  weeklyGoal: number;
}

export function DailyActionsRow({
  completedCount,
  avgAccuracyPercent,
  timeSpentLabel,
  weeklyDone,
  weeklyGoal,
}: DailyActionsRowProps) {
  return (
    <section
      aria-label="Hành động nhanh + Tiến độ tổng quan"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: 'var(--space-3)',
        marginBottom: 'var(--space-6)',
      }}
    >
      <Practice10Card />
      <OverviewCard
        completedCount={completedCount}
        avgAccuracyPercent={avgAccuracyPercent}
        timeSpentLabel={timeSpentLabel}
        weeklyDone={weeklyDone}
        weeklyGoal={weeklyGoal}
      />
    </section>
  );
}

// ── Card 1: Ôn nhanh 10 câu ──────────────────────────────────────────────────

function Practice10Card() {
  return (
    <Link
      href="/learn/practice/setup?totalQuestions=10"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        padding: 'var(--space-4)',
        borderRadius: 'var(--radius-lg)',
        background: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)',
        border: '1px solid rgba(29, 143, 207, 0.30)',
        boxShadow: 'var(--shadow-flat)',
        textDecoration: 'none',
        color: 'inherit',
        transition: `box-shadow var(--duration-base) var(--ease-out),
                     transform var(--duration-base) var(--ease-out),
                     border-color var(--duration-base) var(--ease-out)`,
        minHeight: 84,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-raised)';
        e.currentTarget.style.transform = 'translateY(-1px)';
        e.currentTarget.style.borderColor = 'var(--brand-primary)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-flat)';
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.borderColor = 'rgba(29, 143, 207, 0.30)';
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
        📚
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
              color: 'var(--ink-900)',
            }}
          >
            Ôn nhanh 10 câu
          </span>
          <span
            style={{
              background: 'var(--brand-primary)',
              color: '#fff',
              fontSize: 10,
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: 'var(--radius-sm)',
              letterSpacing: 0.5,
            }}
          >
            KHÔNG GIỚI HẠN
          </span>
        </div>
        <div
          style={{
            fontSize: 'var(--text-body)',
            lineHeight: '20px',
            color: '#1e7bb0',
          }}
        >
          Chọn chủ đề bạn quan tâm · chấm + giải thích từng câu
        </div>
      </div>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: 'var(--brand-primary)',
          color: '#fff',
          fontSize: 'var(--text-body)',
          fontWeight: 700,
          padding: '10px 16px',
          borderRadius: 'var(--radius-md)',
          flexShrink: 0,
          whiteSpace: 'nowrap',
        }}
      >
        Tạo phiên <RightOutlined />
      </div>
    </Link>
  );
}

// ── Card 2: Tiến độ tổng quan ────────────────────────────────────────────────

interface OverviewCardProps {
  completedCount: number;
  avgAccuracyPercent: number | null;
  timeSpentLabel: string;
  weeklyDone: number;
  weeklyGoal: number;
}

function OverviewCard({
  completedCount,
  avgAccuracyPercent,
  timeSpentLabel,
  weeklyDone,
  weeklyGoal,
}: OverviewCardProps) {
  const weeklyPct = Math.min(100, Math.round((weeklyDone / Math.max(1, weeklyGoal)) * 100));

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 'var(--space-4)',
        padding: 'var(--space-4) var(--space-5)',
        borderRadius: 'var(--radius-lg)',
        background: 'var(--surface-base)',
        border: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-flat)',
      }}
    >
      <div
        style={{
          fontSize: 'var(--text-h3)',
          lineHeight: 'var(--text-h3-lh)',
          fontWeight: 700,
          color: 'var(--ink-900)',
        }}
      >
        Tiến độ tổng quan
      </div>

      {/* 3 inline stats */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 'var(--space-2)',
        }}
      >
        <Stat icon={<FileTextOutlined />} label="Làm bài" value={completedCount} unit="đề" />
        <Stat
          icon={<CheckCircleOutlined />}
          label="Đúng"
          value={avgAccuracyPercent != null ? avgAccuracyPercent : '—'}
          unit={avgAccuracyPercent != null ? '%' : ''}
        />
        <Stat icon={<ClockCircleOutlined />} label="Thời gian" value={timeSpentLabel} />
      </div>

      {/* Weekly goal with progress bar */}
      <div style={{ marginTop: 'auto' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            marginBottom: 6,
          }}
        >
          <span
            style={{
              fontSize: 'var(--text-body)',
              color: 'var(--ink-500)',
            }}
          >
            Mục tiêu tuần
          </span>
          <span
            style={{
              fontSize: 'var(--text-body)',
              fontWeight: 700,
              color: 'var(--ink-900)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {weeklyDone}/{weeklyGoal} đề
          </span>
        </div>
        <div
          style={{
            position: 'relative',
            height: 8,
            borderRadius: 'var(--radius-pill)',
            background: 'var(--ink-100)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              width: `${weeklyPct}%`,
              height: '100%',
              background:
                weeklyPct >= 100
                  ? 'linear-gradient(90deg, var(--brand-primary), var(--accent-success))'
                  : 'var(--brand-primary)',
              transition: 'width var(--duration-slow) var(--ease-out)',
            }}
          />
        </div>
        <div
          style={{
            textAlign: 'right',
            marginTop: 4,
            fontSize: 'var(--text-caption)',
            color: weeklyPct >= 100 ? 'var(--accent-success)' : 'var(--ink-500)',
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {weeklyPct}%
        </div>
      </div>
    </div>
  );
}

interface StatProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  unit?: string;
}

function Stat({ icon, label, value, unit }: StatProps) {
  const wrap: CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-2)',
    minWidth: 0,
  };
  return (
    <div style={wrap}>
      <div
        aria-hidden
        style={{
          width: 36,
          height: 36,
          borderRadius: 'var(--radius-md)',
          background: 'var(--brand-primary-soft)',
          color: 'var(--brand-primary)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 16,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            fontSize: 'var(--text-caption)',
            lineHeight: 'var(--text-caption-lh)',
            color: 'var(--ink-500)',
            whiteSpace: 'nowrap',
          }}
        >
          {label}
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 4,
            fontSize: 'var(--text-h1)',
            lineHeight: '1.1',
            fontWeight: 800,
            color: 'var(--ink-900)',
            fontVariantNumeric: 'tabular-nums',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {value}
          {unit && (
            <span
              style={{
                fontSize: 'var(--text-body)',
                fontWeight: 500,
                color: 'var(--ink-500)',
              }}
            >
              {unit}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
