'use client';

/**
 * TodayHero — single primary action for the home dashboard.
 *
 * Replaces the cluttered cmdPanel + dailyActionsRow combo with one
 * smart card that adapts based on user state. Always shows exactly one
 * primary CTA so the user never has to decide what to do "right now".
 *
 * State priority (highest first):
 *   1. RESUME           — has an in-progress practice attempt
 *   2. PLACEMENT        — course uses Level axis, user has no Level yet,
 *                         and an open LEVEL_ASSESSMENT exam is available
 *   3. WEAK_REVIEW      — has a topic with accuracy < 60% & ≥5 attempts
 *   4. QUICK_TEST       — Quick Test not done today
 *   5. STREAK_KEEP      — has streak but no activity today
 *   6. NEW_EXAM         — featured exam never attempted
 *   7. GENERIC_PRACTICE — fallback
 */

import {
  AimOutlined,
  BarChartOutlined,
  FileTextOutlined,
  FireOutlined,
  PlayCircleOutlined,
  RightOutlined,
  ThunderboltFilled,
} from '@ant-design/icons';
import { Button } from 'antd';
import Link from 'next/link';
import { useMemo, type ReactNode } from 'react';

// ── Inputs (caller resolves all data) ────────────────────────────────────────

export interface TodayHeroInput {
  displayName: string;
  level: number;
  totalXp: number;
  streakDays: number;

  /** First in-progress attempt (if any) — drives state 1. */
  inProgress?: { attemptId: string; examTitle: string } | null;

  /**
   * Phase 4 — open placement/assessment exam when the user has no Level yet
   * in a course that uses the Level axis (`Course.progressionMode=LEVEL`).
   * `null` when not applicable (no open exam, or user already has a Level).
   */
  placement?: { examId: string; examTitle: string } | null;

  /** Top weak topic 30d (if any, accuracy < 60% with ≥5 attempts) — state 3. */
  weakTopic?: { topicId: string; topicName: string; accuracy: number } | null;

  /** Quick Test status today — state 3 / status banner. */
  quickTest?:
    | { state: 'notStarted' }
    | { state: 'inProgress'; sessionId: string }
    | { state: 'completed'; sessionId: string; correctCount: number; totalQuestions: number; bonusXp: number }
    | null;

  /** Has user done any practice/exam today? — gates state 4. */
  hasActivityToday?: boolean;

  /** First featured exam never attempted — state 5. */
  newExam?: { id: string; title: string } | null;
}

// ── Decision logic ───────────────────────────────────────────────────────────

interface ActionShape {
  eyebrow: string;
  title: ReactNode;
  description: string;
  cta: { label: string; href: string };
  variant: 'warm' | 'brand' | 'neutral';
  icon: ReactNode;
}

function pickAction(state: TodayHeroInput): ActionShape {
  // 1. Resume in-progress attempt — highest priority (avoid abandonment)
  if (state.inProgress) {
    return {
      eyebrow: 'TIẾP TỤC',
      title: state.inProgress.examTitle,
      description: 'Bạn có một bài đang làm dở — tiếp tục nhanh để không mất tiến độ.',
      cta: {
        label: 'Tiếp tục bài',
        href: `/learn/attempt/${state.inProgress.attemptId}`,
      },
      variant: 'warm',
      icon: <PlayCircleOutlined />,
    };
  }

  // 2. Placement/assessment — foundational, but never interrupts a resume
  if (state.placement) {
    return {
      eyebrow: 'BÀI XẾP LEVEL',
      title: 'Làm bài xếp Level của bạn',
      description: 'Chỉ mất vài phút — hệ thống sẽ gợi ý đề và câu hỏi vừa sức hơn sau khi biết Level của bạn.',
      cta: {
        label: 'Bắt đầu ngay',
        href: `/learn/attempt/start?examId=${state.placement.examId}`,
      },
      variant: 'brand',
      icon: <BarChartOutlined />,
    };
  }

  // 3. Weak-topic review — most learning value
  if (state.weakTopic) {
    return {
      eyebrow: 'ÔN ĐIỂM YẾU',
      title: `Ôn lại "${state.weakTopic.topicName}"`,
      description: `Tỉ lệ đúng hiện tại ${state.weakTopic.accuracy}% — luyện 10 câu để củng cố. +30 XP nếu hoàn thành.`,
      cta: {
        label: 'Bắt đầu ôn',
        href: '/learn/practice/setup?totalQuestions=10',
      },
      variant: 'warm',
      icon: <AimOutlined />,
    };
  }

  // 4. Quick Test if not done today
  if (state.quickTest?.state === 'notStarted') {
    return {
      eyebrow: 'QUICK TEST HÔM NAY',
      title: '5 câu · 60 giây · tối đa +50 XP',
      description: 'Test phản xạ hằng ngày — hệ thống tự chọn câu theo lĩnh vực bạn quan tâm.',
      cta: { label: 'Bắt đầu ngay', href: '/learn/quick-test' },
      variant: 'warm',
      icon: <ThunderboltFilled />,
    };
  }

  if (state.quickTest?.state === 'inProgress') {
    return {
      eyebrow: 'QUICK TEST CHƯA XONG',
      title: 'Đồng hồ vẫn đang chạy',
      description: 'Quay lại tiếp tục Quick Test — hết giờ sẽ tự nộp.',
      cta: {
        label: 'Tiếp tục',
        href: `/learn/quick-test/run/${state.quickTest.sessionId}`,
      },
      variant: 'warm',
      icon: <ThunderboltFilled />,
    };
  }

  // 5. Streak-keeping practice if streak alive but no activity today
  if (state.streakDays > 0 && state.hasActivityToday === false) {
    return {
      eyebrow: `🔥 GIỮ STREAK ${state.streakDays} NGÀY`,
      title: 'Một phiên ngắn để giữ chuỗi',
      description: 'Hôm nay bạn chưa làm gì — chỉ cần 5-10 câu là streak được tính.',
      cta: {
        label: 'Ôn 10 câu nhanh',
        href: '/learn/practice/setup?totalQuestions=10',
      },
      variant: 'warm',
      icon: <FireOutlined />,
    };
  }

  // 6. New exam never attempted
  if (state.newExam) {
    return {
      eyebrow: 'ĐỀ MỚI',
      title: state.newExam.title,
      description: 'Đề thi mới — thử sức xem mình tới đâu.',
      cta: {
        label: 'Làm thử ngay',
        href: `/learn/attempt/start?examId=${state.newExam.id}`,
      },
      variant: 'brand',
      icon: <FileTextOutlined />,
    };
  }

  // 7. Generic fallback
  return {
    eyebrow: 'GỢI Ý',
    title: 'Tạo phiên ôn 10 câu',
    description: 'Chọn môn học bạn quan tâm và bắt đầu — chấm ngay từng câu, có giải thích.',
    cta: {
      label: 'Tạo phiên',
      href: '/learn/practice/setup?totalQuestions=10',
    },
    variant: 'brand',
    icon: <AimOutlined />,
  };
}

// ── Component ────────────────────────────────────────────────────────────────

export function TodayHero(props: TodayHeroInput) {
  // Memoize on the data inputs that drive the state machine — `pickAction`
  // is pure but allocates JSX (icons), so re-running on every parent render
  // creates fresh React elements unnecessarily.
  const action = useMemo(
    () => pickAction(props),
    // Flat deps — only the fields pickAction reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      props.inProgress?.attemptId,
      props.placement?.examId,
      props.weakTopic?.topicId,
      props.weakTopic?.accuracy,
      props.quickTest?.state,
      props.streakDays,
      props.hasActivityToday,
      props.newExam?.id,
    ],
  );
  const greeting = greetingForHour();
  const palette = getPalette(action.variant);

  return (
    <section
      aria-label="Hôm nay nên làm"
      style={{
        borderRadius: 'var(--radius-xl)',
        padding: '24px 24px 28px',
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        boxShadow: 'var(--shadow-raised)',
        position: 'relative',
        overflow: 'hidden',
        marginBottom: 'var(--space-6)',
      }}
    >
      {/* Decorative watermark */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: -30,
          right: -30,
          fontSize: 220,
          opacity: 0.06,
          transform: 'rotate(-15deg)',
          color: palette.accent,
          pointerEvents: 'none',
          lineHeight: 1,
        }}
      >
        {action.icon}
      </div>

      {/* Greeting strip */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
          marginBottom: 'var(--space-4)',
          position: 'relative',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-2)' }}>
          <span aria-hidden style={{ fontSize: 22, lineHeight: 1 }}>
            {greeting.emoji}
          </span>
          <span style={{ fontSize: 'var(--text-body)', color: palette.subtitleColor }}>
            {greeting.label},
          </span>
          <strong
            style={{
              fontSize: 'var(--text-h2)',
              color: palette.titleColor,
              fontWeight: 700,
              letterSpacing: '-0.01em',
            }}
          >
            {props.displayName}
          </strong>
        </div>

        <Link
          href="/learn/daily-quest"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 'var(--space-2)',
            padding: '6px 12px',
            borderRadius: 'var(--radius-pill)',
            background: 'rgba(255, 255, 255, 0.6)',
            backdropFilter: 'blur(8px)',
            color: palette.titleColor,
            fontSize: 'var(--text-caption)',
            fontWeight: 600,
            textDecoration: 'none',
            border: `1px solid ${palette.border}`,
          }}
        >
          <span style={{ background: palette.accent, color: '#fff', padding: '2px 8px', borderRadius: 'var(--radius-sm)' }}>
            Lv.{props.level}
          </span>
          <span style={{ color: palette.subtitleColor }}>•</span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            {props.totalXp.toLocaleString('vi-VN')} XP
          </span>
          <span style={{ color: palette.subtitleColor }}>•</span>
          <span>🔥 {props.streakDays}</span>
        </Link>
      </div>

      {/* Action card */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          gap: 'var(--space-2)',
        }}
      >
        <span
          style={{
            color: palette.accent,
            fontSize: 'var(--text-caption)',
            fontWeight: 700,
            letterSpacing: 1.5,
            textTransform: 'uppercase',
          }}
        >
          {action.eyebrow}
        </span>

        <h2
          style={{
            margin: 0,
            fontSize: 'var(--text-display)',
            lineHeight: '40px',
            color: palette.titleColor,
            fontWeight: 800,
            letterSpacing: '-0.02em',
          }}
        >
          {action.title}
        </h2>

        <p
          style={{
            margin: 0,
            fontSize: 'var(--text-body-lg)',
            lineHeight: '24px',
            color: palette.subtitleColor,
            maxWidth: 520,
          }}
        >
          {action.description}
        </p>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 'var(--space-3)',
            marginTop: 'var(--space-3)',
          }}
        >
          <Link href={action.cta.href}>
            <Button
              type="primary"
              size="large"
              icon={<RightOutlined />}
              iconPosition="end"
              style={{
                height: 52,
                fontSize: 'var(--text-h3)',
                fontWeight: 700,
                paddingInline: 28,
                borderRadius: 'var(--radius-md)',
                background: palette.accent,
                borderColor: palette.accent,
                boxShadow: `0 8px 24px ${palette.shadow}`,
              }}
            >
              {action.cta.label}
            </Button>
          </Link>

          <SecondaryActions />
        </div>
      </div>
    </section>
  );
}

function SecondaryActions() {
  const items: { href: string; label: string; icon: ReactNode }[] = [
    { href: '/learn/practice', label: 'Ôn luyện', icon: <AimOutlined /> },
    { href: '/learn/exams', label: 'Thi thử', icon: <FileTextOutlined /> },
    { href: '/learn/my-exams', label: 'Đề của tôi', icon: <PlayCircleOutlined /> },
  ];
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 'var(--radius-pill)',
            background: 'rgba(255, 255, 255, 0.7)',
            color: 'var(--ink-700)',
            fontSize: 'var(--text-body)',
            fontWeight: 500,
            textDecoration: 'none',
            border: '1px solid var(--border-default)',
            transition: 'background var(--duration-fast) var(--ease-out)',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = '#fff')}
          onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(255, 255, 255, 0.7)')}
        >
          <span aria-hidden style={{ fontSize: 14, color: 'var(--ink-500)' }}>
            {it.icon}
          </span>
          {it.label}
        </Link>
      ))}
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function greetingForHour(): { emoji: string; label: string } {
  const h = new Date().getHours();
  if (h < 12) return { emoji: '☀️', label: 'Chào buổi sáng' };
  if (h < 18) return { emoji: '⛅', label: 'Chào buổi chiều' };
  return { emoji: '🌙', label: 'Chào buổi tối' };
}

function getPalette(variant: ActionShape['variant']) {
  switch (variant) {
    case 'warm':
      return {
        bg: 'linear-gradient(135deg, #fef3c7 0%, #fed7aa 100%)',
        border: 'rgba(245, 158, 11, 0.30)',
        accent: 'var(--accent-warm)',
        titleColor: '#78350f',
        subtitleColor: '#a16207',
        shadow: 'rgba(245, 158, 11, 0.30)',
      };
    case 'brand':
      return {
        bg: 'linear-gradient(135deg, var(--brand-primary-soft) 0%, #ffffff 80%)',
        border: 'rgba(29, 143, 207, 0.25)',
        accent: 'var(--brand-primary)',
        titleColor: 'var(--ink-900)',
        subtitleColor: 'var(--ink-500)',
        shadow: 'rgba(29, 143, 207, 0.25)',
      };
    case 'neutral':
    default:
      return {
        bg: 'linear-gradient(135deg, #f8fafc 0%, #ffffff 80%)',
        border: 'var(--border-default)',
        accent: 'var(--ink-700)',
        titleColor: 'var(--ink-900)',
        subtitleColor: 'var(--ink-500)',
        shadow: 'rgba(15, 23, 42, 0.10)',
      };
  }
}
