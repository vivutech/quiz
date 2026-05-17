'use client';

/**
 * DailyActionsRow — home panel below TodayHero.
 *
 * Layout:
 *   ┌────────────────┐  ┌────────────────┐  ┌──────────────────────────┐
 *   │ ⚡ Quick Test  │  │ 📚 Ôn nhanh    │  │ Tiến độ tổng quan       │
 *   │  5 câu 60s    │  │   10 câu       │  │   3 stats + weekly goal │
 *   └────────────────┘  └────────────────┘  └──────────────────────────┘
 *
 * Built with Phase 1 design tokens.
 */

import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  ReadOutlined,
  RightOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import Link from 'next/link';
import type { FocusEvent, MouseEvent, ReactNode } from 'react';

/** Card hover/focus helpers. Both mouse hover AND keyboard focus trigger the
 *  same lift effect — without onFocus, tab-navigated users got no
 *  affordance that the card was active. */
function liftCardActive(e: MouseEvent<HTMLAnchorElement> | FocusEvent<HTMLAnchorElement>) {
  e.currentTarget.style.boxShadow = 'var(--shadow-raised)';
  e.currentTarget.style.transform = 'translateY(-1px)';
  e.currentTarget.style.borderColor = 'rgba(29, 143, 207, 0.45)';
}
function liftCardRest(e: MouseEvent<HTMLAnchorElement> | FocusEvent<HTMLAnchorElement>) {
  e.currentTarget.style.boxShadow = 'var(--shadow-flat)';
  e.currentTarget.style.transform = 'translateY(0)';
  e.currentTarget.style.borderColor = 'var(--border-subtle)';
}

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
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: 'var(--space-3)',
        marginBottom: 'var(--space-6)',
      }}
    >
      <QuickTestCard />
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

// ── Card 0: Quick Test ────────────────────────────────────────────────────────

function QuickTestCard() {
  return (
    <Link
      href="/learn/quick-test"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '12px 16px 14px',
        borderRadius: 'var(--radius-lg)',
        background: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)',
        border: '1px solid rgba(245,158,11,0.35)',
        boxShadow: 'var(--shadow-flat)',
        overflow: 'hidden',
        textDecoration: 'none',
        color: 'inherit',
        transition: `box-shadow var(--duration-base) var(--ease-out),
                     transform var(--duration-base) var(--ease-out),
                     border-color var(--duration-base) var(--ease-out)`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-raised)';
        e.currentTarget.style.transform = 'translateY(-1px)';
        e.currentTarget.style.borderColor = 'rgba(245,158,11,0.6)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-flat)';
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.borderColor = 'rgba(245,158,11,0.35)';
      }}
      onFocus={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-raised)';
        e.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onBlur={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-flat)';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      {/* Decorative top stripe — amber */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background: 'linear-gradient(90deg, #f59e0b 0%, #ef4444 100%)',
        }}
      />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 11,
            lineHeight: '14px',
            fontWeight: 700,
            letterSpacing: 1.4,
            textTransform: 'uppercase',
            color: '#b45309',
          }}
        >
          Quick Test
        </span>
        <span
          style={{
            background: '#fef3c7',
            color: '#92400e',
            fontSize: 9,
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: 'var(--radius-sm)',
            letterSpacing: 0.5,
            border: '1px solid rgba(245,158,11,0.30)',
          }}
        >
          1 LẦN/NGÀY
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 10,
        }}
      >
        <Spec icon={<ThunderboltOutlined />} label="Số câu" value="5" unit="câu" valueColor="#f59e0b" />
        <Spec icon={<ClockCircleOutlined />} label="Giới hạn" value="60" unit="giây" />
        <Spec icon={<ThunderboltOutlined />} label="Tối đa" value="+50" unit="XP" valueColor="var(--accent-warm)" />
      </div>

      <div style={{ height: 1, background: 'rgba(245,158,11,0.18)', margin: '2px -2px 0' }} aria-hidden />

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            fontSize: 'var(--text-caption)',
            lineHeight: '16px',
            color: '#a16207',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          Hệ thống tự chọn câu · Reset lúc 0h mỗi ngày
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            background: '#f59e0b',
            color: '#fff',
            fontSize: 'var(--text-caption)',
            fontWeight: 700,
            padding: '6px 12px',
            borderRadius: 'var(--radius-md)',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          Bắt đầu ⚡
        </span>
      </div>
    </Link>
  );
}

// ── Card 1: Ôn nhanh 10 câu ──────────────────────────────────────────────────

function Practice10Card() {
  return (
    <Link
      href="/learn/practice/setup?totalQuestions=10"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '12px 16px 14px',
        borderRadius: 'var(--radius-lg)',
        background: 'var(--surface-base)',
        border: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-flat)',
        overflow: 'hidden',
        textDecoration: 'none',
        color: 'inherit',
        transition: `box-shadow var(--duration-base) var(--ease-out),
                     transform var(--duration-base) var(--ease-out),
                     border-color var(--duration-base) var(--ease-out)`,
      }}
      onMouseEnter={liftCardActive}
      onMouseLeave={liftCardRest}
      onFocus={liftCardActive}
      onBlur={liftCardRest}
    >
      {/* Decorative top stripe — pure brand (action card) */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background:
            'linear-gradient(90deg, var(--brand-primary) 0%, var(--brand-primary-light) 100%)',
          opacity: 0.85,
        }}
      />

      {/* Eyebrow — same family as OverviewCard / TodayHero */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <span
          style={{
            fontSize: 11,
            lineHeight: '14px',
            fontWeight: 700,
            letterSpacing: 1.4,
            textTransform: 'uppercase',
            color: 'var(--brand-primary)',
          }}
        >
          Ôn luyện nhanh
        </span>
        <span
          style={{
            background: 'var(--brand-primary-soft)',
            color: 'var(--brand-primary)',
            fontSize: 9,
            fontWeight: 700,
            padding: '2px 7px',
            borderRadius: 'var(--radius-sm)',
            letterSpacing: 0.5,
            border: '1px solid rgba(29, 143, 207, 0.20)',
          }}
        >
          KHÔNG GIỚI HẠN
        </span>
      </div>

      {/* 3 spec columns — mirrors Overview KPI rhythm */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 10,
        }}
      >
        <Spec icon={<ReadOutlined />} label="Số câu" value="10" unit="câu" />
        <Spec icon={<ClockCircleOutlined />} label="Thời gian" value="~12" unit="phút" />
        <Spec
          icon={<ThunderboltOutlined />}
          label="Phần thưởng"
          value="+30"
          unit="XP"
          valueColor="var(--accent-warm)"
        />
      </div>

      {/* Hairline divider */}
      <div style={{ height: 1, background: 'var(--ink-100)', margin: '2px -2px 0' }} aria-hidden />

      {/* Footer: subtitle + CTA */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            fontSize: 'var(--text-caption)',
            lineHeight: '16px',
            color: 'var(--ink-500)',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          Chọn môn học bạn quan tâm · chấm + giải thích
        </span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            background: 'var(--brand-primary)',
            color: '#fff',
            fontSize: 'var(--text-caption)',
            fontWeight: 700,
            padding: '6px 12px',
            borderRadius: 'var(--radius-md)',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          Tạo phiên <RightOutlined />
        </span>
      </div>
    </Link>
  );
}

interface SpecProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  unit?: string;
  valueColor?: string;
}

function Spec({ icon, label, value, unit, valueColor }: SpecProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          fontSize: 10,
          lineHeight: '14px',
          fontWeight: 600,
          letterSpacing: 0.8,
          textTransform: 'uppercase',
          color: 'var(--ink-500)',
        }}
      >
        <span
          aria-hidden
          style={{
            color: 'var(--brand-primary)',
            fontSize: 11,
            display: 'inline-flex',
            alignItems: 'center',
          }}
        >
          {icon}
        </span>
        {label}
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 3,
          fontSize: 22,
          lineHeight: '26px',
          fontWeight: 800,
          letterSpacing: '-0.02em',
          color: valueColor ?? 'var(--ink-900)',
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {value}
        {unit && (
          <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-500)', letterSpacing: 0 }}>
            {unit}
          </span>
        )}
      </div>
    </div>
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
  const goalReached = weeklyPct >= 100;

  return (
    <Link
      href="/learn/results"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: '12px 16px 14px',
        borderRadius: 'var(--radius-lg)',
        background: 'var(--surface-base)',
        border: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-flat)',
        overflow: 'hidden',
        textDecoration: 'none',
        color: 'inherit',
        transition: `box-shadow var(--duration-base) var(--ease-out),
                     transform var(--duration-base) var(--ease-out),
                     border-color var(--duration-base) var(--ease-out)`,
      }}
      onMouseEnter={liftCardActive}
      onMouseLeave={liftCardRest}
      onFocus={liftCardActive}
      onBlur={liftCardRest}
    >
      {/* Decorative top stripe — editorial brand accent (matches TodayHero eyebrow) */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: 3,
          background:
            'linear-gradient(90deg, var(--brand-primary) 0%, var(--brand-primary-light) 50%, var(--accent-success) 100%)',
          opacity: 0.85,
        }}
      />

      {/* Eyebrow micro-label — same family as TodayHero/PageHero eyebrows */}
      <div
        style={{
          fontSize: 11,
          lineHeight: '14px',
          fontWeight: 700,
          letterSpacing: 1.4,
          textTransform: 'uppercase',
          color: 'var(--brand-primary)',
        }}
      >
        Tiến độ tổng quan
      </div>

      {/* 3 KPI columns — big numbers, tiny uppercase labels */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 10,
        }}
      >
        <Kpi icon={<FileTextOutlined />} label="Làm bài" value={completedCount} unit="đề" />
        <Kpi
          icon={<CheckCircleOutlined />}
          label="Đúng"
          value={avgAccuracyPercent != null ? avgAccuracyPercent : '—'}
          unit={avgAccuracyPercent != null ? '%' : ''}
          valueColor={
            avgAccuracyPercent == null
              ? undefined
              : avgAccuracyPercent >= 70
              ? 'var(--accent-success)'
              : avgAccuracyPercent >= 50
              ? '#a16207'
              : 'var(--accent-danger)'
          }
        />
        <Kpi icon={<ClockCircleOutlined />} label="Thời gian" value={timeSpentLabel} />
      </div>

      {/* Hairline divider */}
      <div style={{ height: 1, background: 'var(--ink-100)', margin: '2px -2px 0' }} aria-hidden />

      {/* Weekly goal: label/value on top, slim bar with % chip on right */}
      <div>
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: 6,
          }}
        >
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: 0.8,
              textTransform: 'uppercase',
              color: 'var(--ink-500)',
            }}
          >
            Mục tiêu tuần
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'baseline',
              gap: 6,
              fontSize: 'var(--text-caption)',
              lineHeight: '16px',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <strong style={{ color: 'var(--ink-900)', fontSize: 13 }}>
              {weeklyDone}
              <span style={{ color: 'var(--ink-400)', fontWeight: 500 }}>/{weeklyGoal}</span>
            </strong>
            <span style={{ color: 'var(--ink-500)' }}>đề</span>
            <span
              style={{
                marginLeft: 4,
                background: goalReached ? 'var(--accent-success)' : 'var(--brand-primary)',
                color: '#fff',
                fontSize: 10,
                fontWeight: 700,
                padding: '2px 7px',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              {weeklyPct}%
            </span>
          </span>
        </div>

        {/* Slim segmented bar — 1 segment per goal-unit; filled = done.
            Defensive: if a caller passes weeklyGoal <= 0 we'd end up with
            `repeat(0, 1fr)` which is invalid CSS — fall back to 1 segment. */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${Math.max(1, weeklyGoal)}, 1fr)`,
            gap: 3,
          }}
          role="progressbar"
          aria-valuenow={weeklyPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {Array.from({ length: weeklyGoal }).map((_, i) => {
            const filled = i < weeklyDone;
            return (
              <div
                key={i}
                style={{
                  height: 6,
                  borderRadius: 999,
                  background: filled
                    ? goalReached
                      ? 'var(--accent-success)'
                      : 'var(--brand-primary)'
                    : 'var(--ink-100)',
                  transition: `background var(--duration-slow) var(--ease-out) ${i * 30}ms`,
                }}
              />
            );
          })}
        </div>
      </div>
    </Link>
  );
}

interface KpiProps {
  icon: ReactNode;
  label: string;
  value: ReactNode;
  unit?: string;
  valueColor?: string;
}

function Kpi({ icon, label, value, unit, valueColor }: KpiProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          fontSize: 10,
          lineHeight: '14px',
          fontWeight: 600,
          letterSpacing: 0.8,
          textTransform: 'uppercase',
          color: 'var(--ink-500)',
        }}
      >
        <span
          aria-hidden
          style={{
            color: 'var(--brand-primary)',
            fontSize: 11,
            display: 'inline-flex',
            alignItems: 'center',
          }}
        >
          {icon}
        </span>
        {label}
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 3,
          fontSize: 22,
          lineHeight: '26px',
          fontWeight: 800,
          letterSpacing: '-0.02em',
          color: valueColor ?? 'var(--ink-900)',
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
              fontSize: 11,
              fontWeight: 500,
              color: 'var(--ink-500)',
              letterSpacing: 0,
            }}
          >
            {unit}
          </span>
        )}
      </div>
    </div>
  );
}

