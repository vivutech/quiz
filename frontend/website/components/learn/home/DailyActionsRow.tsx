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
        padding: '10px 14px',
        borderRadius: 'var(--radius-lg)',
        background: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)',
        border: '1px solid rgba(29, 143, 207, 0.30)',
        boxShadow: 'var(--shadow-flat)',
        textDecoration: 'none',
        color: 'inherit',
        transition: `box-shadow var(--duration-base) var(--ease-out),
                     transform var(--duration-base) var(--ease-out),
                     border-color var(--duration-base) var(--ease-out)`,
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
          width: 32,
          height: 32,
          borderRadius: 'var(--radius-md)',
          background: 'rgba(255, 255, 255, 0.85)',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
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
          }}
        >
          <span
            style={{
              fontSize: 'var(--text-body-lg)',
              lineHeight: '20px',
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
              fontSize: 9,
              fontWeight: 700,
              padding: '2px 6px',
              borderRadius: 'var(--radius-sm)',
              letterSpacing: 0.5,
            }}
          >
            KHÔNG GIỚI HẠN
          </span>
        </div>
        <div
          style={{
            fontSize: 'var(--text-caption)',
            lineHeight: '16px',
            color: '#1e7bb0',
            marginTop: 1,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          Chọn chủ đề · chấm + giải thích từng câu
        </div>
      </div>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          background: 'var(--brand-primary)',
          color: '#fff',
          fontSize: 'var(--text-caption)',
          fontWeight: 700,
          padding: '6px 12px',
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
        gap: 'var(--space-2)',
        padding: '10px 14px',
        borderRadius: 'var(--radius-lg)',
        background: 'var(--surface-base)',
        border: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-flat)',
      }}
    >
      {/* Top row: title + 3 inline stats — single horizontal line on desktop */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-3)',
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            fontSize: 'var(--text-body-lg)',
            lineHeight: '20px',
            fontWeight: 700,
            color: 'var(--ink-900)',
            whiteSpace: 'nowrap',
          }}
        >
          Tiến độ tổng quan
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'var(--space-3)',
            flexWrap: 'wrap',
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
      </div>

      {/* Weekly goal: label · value · % inline + thin bar below */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 6,
            fontSize: 'var(--text-caption)',
            lineHeight: '16px',
          }}
        >
          <span style={{ color: 'var(--ink-500)' }}>Mục tiêu tuần</span>
          <span
            style={{
              fontWeight: 700,
              color: 'var(--ink-900)',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {weeklyDone}/{weeklyGoal} đề
          </span>
          <span style={{ color: 'var(--ink-400)' }}>·</span>
          <span
            style={{
              color: weeklyPct >= 100 ? 'var(--accent-success)' : 'var(--brand-primary)',
              fontWeight: 700,
              fontVariantNumeric: 'tabular-nums',
              marginLeft: 'auto',
            }}
          >
            {weeklyPct}%
          </span>
        </div>
        <div
          style={{
            position: 'relative',
            height: 4,
            borderRadius: 'var(--radius-pill)',
            background: 'var(--ink-100)',
            overflow: 'hidden',
            marginTop: 4,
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
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
    whiteSpace: 'nowrap',
  };
  return (
    <div style={wrap}>
      <span
        aria-hidden
        style={{
          color: 'var(--brand-primary)',
          fontSize: 14,
          display: 'inline-flex',
          alignItems: 'center',
          flexShrink: 0,
        }}
      >
        {icon}
      </span>
      <span
        style={{
          fontSize: 'var(--text-caption)',
          color: 'var(--ink-500)',
        }}
      >
        {label}
      </span>
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'baseline',
          gap: 2,
          fontSize: 'var(--text-body-lg)',
          lineHeight: 1,
          fontWeight: 700,
          color: 'var(--ink-900)',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
        {unit && (
          <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-500)' }}>{unit}</span>
        )}
      </span>
    </div>
  );
}
