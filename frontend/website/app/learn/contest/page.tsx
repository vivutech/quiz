'use client';

import { App, Empty, Spin, Typography } from 'antd';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

// ── Types ──────────────────────────────────────────────────────────────────
type ContestBrief = {
  id: string;
  code: string | null;
  title: string;
  shortDesc: string | null;
  bannerUrl: string | null;
  startAt: string;
  endAt: string;
  maxAttemptsPerUser: number | null;
  pickMode: string;
  featured: boolean;
  showCountdown: boolean;
  allowPreRegister: boolean;
  showRegistrants: boolean;
  registerDeadline: string | null;
  timeLimitMins: number | null;
  questionCount: number;
  registrantCount: number;
  isRegistered: boolean;
};

type AvailableContests = {
  ongoing: ContestBrief[];
  upcoming: ContestBrief[];
};

// ── Design tokens ──────────────────────────────────────────────────────────
const INK = '#0a0e1a';
const PAPER = '#fafaf9';
const AMBER = '#b45309';
const AMBER_BRIGHT = '#f59e0b';
const LIVE_RED = '#dc2626';
const MUTE = '#71717a';
const RULE = '#e7e5e4';
const SERIF = '"Iowan Old Style", "Apple Garamond", Georgia, "Times New Roman", serif';

// ── Helpers ────────────────────────────────────────────────────────────────
function pad2(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

function fmtDateLine(iso: string) {
  const d = new Date(iso);
  return {
    day: pad2(d.getDate()),
    month: pad2(d.getMonth() + 1),
    year: d.getFullYear(),
    time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
    monthLabel: d.toLocaleDateString('vi-VN', { month: 'short' }).replace('Tháng ', 'Th '),
  };
}

function generateGradient(id: string): string {
  // Deterministic gradient from id — earthen palette, no clashing colors
  const palettes = [
    ['#1e1b4b', '#312e81', '#b45309'], // indigo → amber
    ['#0c0a09', '#292524', '#b45309'], // ink → amber
    ['#1a1a2e', '#16213e', '#d97706'], // navy → bronze
    ['#1c1917', '#451a03', '#f59e0b'], // black → cinnamon
    ['#0f172a', '#1e293b', '#b45309'], // slate → amber
  ];
  const idx = id.charCodeAt(0) % palettes.length;
  const [a, b, c] = palettes[idx];
  return `linear-gradient(135deg, ${a} 0%, ${b} 55%, ${c} 100%)`;
}

// ── Countdown hook ─────────────────────────────────────────────────────────
function useCountdown(targetIso: string): {
  days: number;
  hours: number;
  mins: number;
  secs: number;
  totalMs: number;
  expired: boolean;
} {
  const [now, setNow] = useState(() => Date.now());
  const target = useMemo(() => new Date(targetIso).getTime(), [targetIso]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const diff = Math.max(0, target - now);
  const days = Math.floor(diff / 86_400_000);
  const hours = Math.floor((diff % 86_400_000) / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  const secs = Math.floor((diff % 60_000) / 1000);
  return { days, hours, mins, secs, totalMs: diff, expired: diff <= 0 };
}

// ── Live pulse dot ─────────────────────────────────────────────────────────
function LivePulse({ size = 8, color = LIVE_RED }: { size?: number; color?: string }) {
  return (
    <span
      style={{
        position: 'relative',
        display: 'inline-flex',
        width: size,
        height: size,
        marginRight: 6,
        verticalAlign: 'baseline',
      }}
    >
      <span
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: '50%',
          background: color,
          animation: 'contestPulse 1.6s ease-out infinite',
        }}
      />
      <span
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: '50%',
          background: color,
        }}
      />
    </span>
  );
}

// ── Section masthead ───────────────────────────────────────────────────────
function SectionRule({
  eyebrow,
  count,
  pulse,
}: {
  eyebrow: string;
  count: number;
  pulse?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        marginBottom: 24,
        paddingBottom: 12,
        borderBottom: `1px solid ${RULE}`,
      }}
    >
      <span
        style={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 1.6,
          textTransform: 'uppercase',
          color: pulse ? LIVE_RED : INK,
          display: 'inline-flex',
          alignItems: 'center',
        }}
      >
        {pulse && <LivePulse size={7} />}
        {eyebrow}
      </span>
      <span
        style={{
          fontFamily: SERIF,
          fontStyle: 'italic',
          fontSize: 13,
          color: MUTE,
        }}
      >
        — {count} {count === 1 ? 'cuộc thi' : 'cuộc thi'}
      </span>
    </div>
  );
}

// ── Featured live card (hero) ──────────────────────────────────────────────
function FeaturedLiveCard({
  contest,
  starting,
  onStart,
}: {
  contest: ContestBrief;
  starting: boolean;
  onStart: (c: ContestBrief) => void;
}) {
  const cd = useCountdown(contest.endAt);
  const [hover, setHover] = useState(false);
  const bg = contest.bannerUrl
    ? `url(${contest.bannerUrl}) center/cover no-repeat`
    : generateGradient(contest.id);

  return (
    <article
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        position: 'relative',
        borderRadius: 20,
        overflow: 'hidden',
        background: bg,
        minHeight: 380,
        boxShadow: hover
          ? '0 30px 60px -20px rgba(10,14,26,0.45)'
          : '0 20px 40px -25px rgba(10,14,26,0.35)',
        transform: hover ? 'translateY(-3px)' : 'translateY(0)',
        transition: 'transform 320ms cubic-bezier(0.2,0.8,0.2,1), box-shadow 320ms ease',
      }}
    >
      {/* Dark overlay for legibility */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(180deg, rgba(10,14,26,0.15) 0%, rgba(10,14,26,0.55) 60%, rgba(10,14,26,0.92) 100%)',
        }}
      />

      {/* Subtle noise / texture grid */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 28px), repeating-linear-gradient(90deg, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 28px)',
          mixBlendMode: 'overlay',
          opacity: 0.6,
        }}
      />

      {/* Content */}
      <div
        style={{
          position: 'relative',
          padding: 'clamp(28px, 5vw, 56px)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          minHeight: 380,
          color: '#fff',
        }}
      >
        {/* Top: live badge */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 1.8,
              textTransform: 'uppercase',
              padding: '6px 12px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.12)',
              backdropFilter: 'blur(8px)',
              border: '1px solid rgba(255,255,255,0.2)',
            }}
          >
            <LivePulse size={7} />
            ĐANG DIỄN RA
          </span>
          {contest.code && (
            <span
              style={{
                fontFamily: SERIF,
                fontStyle: 'italic',
                fontSize: 14,
                color: 'rgba(255,255,255,0.7)',
              }}
            >
              #{contest.code}
            </span>
          )}
        </div>

        {/* Middle: title + countdown row */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 32,
            flexWrap: 'wrap',
            margin: '32px 0 24px',
          }}
        >
          <div style={{ flex: '1 1 320px', maxWidth: 720 }}>
            <h2
              style={{
                margin: 0,
                fontSize: 'clamp(28px, 4.2vw, 52px)',
                lineHeight: 1.05,
                fontWeight: 800,
                letterSpacing: -0.02 * 16,
                color: '#fff',
              }}
            >
              {contest.title}
            </h2>
            {contest.shortDesc && (
              <p
                style={{
                  margin: '14px 0 0',
                  fontSize: 15,
                  lineHeight: 1.55,
                  color: 'rgba(255,255,255,0.78)',
                  maxWidth: 560,
                }}
              >
                {contest.shortDesc}
              </p>
            )}
          </div>

          {/* Countdown numerals */}
          <div style={{ flex: '0 0 auto', textAlign: 'right' }}>
            <div
              style={{
                fontSize: 10,
                letterSpacing: 1.4,
                textTransform: 'uppercase',
                color: 'rgba(255,255,255,0.6)',
                marginBottom: 8,
                fontWeight: 600,
              }}
            >
              KẾT THÚC SAU
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              {cd.days > 0 && <CountUnit value={cd.days} label="ngày" />}
              <CountUnit value={cd.hours} label="giờ" />
              <CountUnit value={cd.mins} label="phút" />
              <CountUnit value={cd.secs} label="giây" pulse />
            </div>
          </div>
        </div>

        {/* Bottom: stats + CTA */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 24,
            flexWrap: 'wrap',
            paddingTop: 20,
            borderTop: '1px solid rgba(255,255,255,0.18)',
          }}
        >
          <div
            style={{
              display: 'flex',
              gap: 28,
              flexWrap: 'wrap',
              fontSize: 13,
              color: 'rgba(255,255,255,0.72)',
            }}
          >
            <Stat label="Câu hỏi" value={contest.questionCount} />
            {contest.timeLimitMins && (
              <Stat label="Thời gian" value={`${contest.timeLimitMins}'`} />
            )}
            {contest.showRegistrants && contest.registrantCount > 0 && (
              <Stat label="Ghi danh" value={contest.registrantCount} />
            )}
          </div>
          <button
            onClick={() => onStart(contest)}
            disabled={starting}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
              padding: '14px 28px',
              borderRadius: 999,
              border: 'none',
              cursor: starting ? 'wait' : 'pointer',
              fontWeight: 700,
              fontSize: 15,
              letterSpacing: 0.2,
              background: AMBER_BRIGHT,
              color: INK,
              boxShadow: '0 10px 30px -10px rgba(245,158,11,0.6)',
              transition: 'transform 200ms ease, box-shadow 200ms ease',
              transform: hover ? 'translateY(-1px)' : 'translateY(0)',
            }}
          >
            {starting ? 'Đang vào…' : 'Vào thi ngay'}
            <span style={{ fontSize: 18, marginTop: -1 }}>→</span>
          </button>
        </div>
      </div>
    </article>
  );
}

function CountUnit({ value, label, pulse }: { value: number; label: string; pulse?: boolean }) {
  return (
    <div
      style={{
        minWidth: 56,
        padding: '8px 10px',
        background: 'rgba(255,255,255,0.08)',
        backdropFilter: 'blur(6px)',
        borderRadius: 8,
        border: '1px solid rgba(255,255,255,0.12)',
        textAlign: 'center',
      }}
    >
      <div
        style={{
          fontSize: 26,
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1,
          color: '#fff',
          animation: pulse ? 'contestSecPulse 1s ease-in-out infinite' : 'none',
        }}
      >
        {pad2(value)}
      </div>
      <div
        style={{
          marginTop: 4,
          fontSize: 9,
          letterSpacing: 1.2,
          textTransform: 'uppercase',
          color: 'rgba(255,255,255,0.6)',
          fontWeight: 600,
        }}
      >
        {label}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', gap: 2 }}>
      <span
        style={{
          fontSize: 9,
          letterSpacing: 1.2,
          textTransform: 'uppercase',
          color: 'rgba(255,255,255,0.5)',
          fontWeight: 600,
        }}
      >
        {label}
      </span>
      <span style={{ fontWeight: 700, fontSize: 14, color: '#fff' }}>{value}</span>
    </span>
  );
}

// ── Compact ongoing card (for ongoing #2+) ─────────────────────────────────
function OngoingCard({
  contest,
  starting,
  onStart,
}: {
  contest: ContestBrief;
  starting: boolean;
  onStart: (c: ContestBrief) => void;
}) {
  const cd = useCountdown(contest.endAt);
  const [hover, setHover] = useState(false);
  const bg = contest.bannerUrl
    ? `url(${contest.bannerUrl}) center/cover no-repeat`
    : generateGradient(contest.id);

  return (
    <article
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        borderRadius: 16,
        overflow: 'hidden',
        background: '#fff',
        border: `1px solid ${RULE}`,
        boxShadow: hover ? '0 18px 38px -22px rgba(10,14,26,0.35)' : '0 8px 20px -16px rgba(10,14,26,0.18)',
        transform: hover ? 'translateY(-2px)' : 'translateY(0)',
        transition: 'transform 240ms ease, box-shadow 240ms ease',
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
      }}
    >
      {/* Cover band */}
      <div
        style={{
          position: 'relative',
          height: 110,
          background: bg,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'linear-gradient(180deg, rgba(10,14,26,0.05) 0%, rgba(10,14,26,0.45) 100%)',
          }}
        />
        <span
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 10,
            fontWeight: 700,
            letterSpacing: 1.4,
            textTransform: 'uppercase',
            padding: '4px 10px',
            borderRadius: 999,
            background: 'rgba(255,255,255,0.95)',
            color: LIVE_RED,
          }}
        >
          <LivePulse size={6} />
          LIVE
        </span>
      </div>

      <div style={{ padding: '18px 20px 16px', display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
        <h3
          style={{
            margin: 0,
            fontSize: 17,
            fontWeight: 700,
            color: INK,
            lineHeight: 1.3,
          }}
        >
          {contest.title}
        </h3>
        {contest.shortDesc && (
          <p
            style={{
              margin: 0,
              fontSize: 13,
              color: MUTE,
              lineHeight: 1.55,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {contest.shortDesc}
          </p>
        )}
        <div style={{ flex: 1 }} />
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            paddingTop: 12,
            borderTop: `1px solid ${RULE}`,
          }}
        >
          <span style={{ fontSize: 11, color: MUTE, fontVariantNumeric: 'tabular-nums' }}>
            Còn {cd.days > 0 && `${cd.days}d `}
            {pad2(cd.hours)}:{pad2(cd.mins)}:{pad2(cd.secs)}
          </span>
          <button
            onClick={() => onStart(contest)}
            disabled={starting}
            style={{
              border: `1px solid ${AMBER}`,
              background: hover ? AMBER : 'transparent',
              color: hover ? '#fff' : AMBER,
              fontWeight: 700,
              fontSize: 12,
              padding: '6px 14px',
              borderRadius: 999,
              cursor: starting ? 'wait' : 'pointer',
              transition: 'all 200ms ease',
              letterSpacing: 0.2,
            }}
          >
            {starting ? 'Đang vào…' : 'Vào thi →'}
          </button>
        </div>
      </div>
    </article>
  );
}

// ── Editorial schedule row (upcoming) ──────────────────────────────────────
function UpcomingRow({
  contest,
  registering,
  onRegister,
  onUnregister,
}: {
  contest: ContestBrief;
  registering: boolean;
  onRegister: (c: ContestBrief) => void;
  onUnregister: (c: ContestBrief) => void;
}) {
  const cd = useCountdown(contest.startAt);
  const startMs = new Date(contest.startAt).getTime();
  const deadline = contest.registerDeadline
    ? new Date(contest.registerDeadline).getTime()
    : startMs;
  const canRegisterNow = contest.allowPreRegister && Date.now() < deadline;
  const date = fmtDateLine(contest.startAt);
  const [hover, setHover] = useState(false);

  return (
    <article
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        display: 'grid',
        gridTemplateColumns: '92px 1fr auto',
        gap: 24,
        alignItems: 'center',
        padding: '24px 0',
        borderBottom: `1px solid ${RULE}`,
        position: 'relative',
        transition: 'background 200ms ease',
        background: hover ? 'rgba(180,83,9,0.02)' : 'transparent',
      }}
    >
      {/* Date stripe */}
      <div
        style={{
          position: 'relative',
          textAlign: 'center',
          paddingRight: 12,
          borderRight: `1px solid ${RULE}`,
        }}
      >
        <div
          style={{
            fontFamily: SERIF,
            fontWeight: 400,
            fontSize: 44,
            lineHeight: 1,
            color: INK,
            letterSpacing: -2,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {date.day}
        </div>
        <div
          style={{
            marginTop: 6,
            fontSize: 10,
            letterSpacing: 1.6,
            textTransform: 'uppercase',
            color: MUTE,
            fontWeight: 700,
          }}
        >
          {date.monthLabel} · {date.time}
        </div>
      </div>

      {/* Body */}
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
          {contest.isRegistered && (
            <span
              style={{
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: 1.4,
                textTransform: 'uppercase',
                color: AMBER,
                padding: '3px 8px',
                borderRadius: 999,
                background: 'rgba(180,83,9,0.08)',
                border: `1px solid rgba(180,83,9,0.25)`,
              }}
            >
              ✓ Đã ghi danh
            </span>
          )}
          {contest.code && (
            <span
              style={{
                fontFamily: SERIF,
                fontStyle: 'italic',
                fontSize: 12,
                color: MUTE,
              }}
            >
              #{contest.code}
            </span>
          )}
        </div>
        <h3
          style={{
            margin: 0,
            fontSize: 19,
            fontWeight: 700,
            color: INK,
            lineHeight: 1.3,
          }}
        >
          {contest.title}
        </h3>
        {contest.shortDesc && (
          <p
            style={{
              margin: '6px 0 0',
              fontSize: 13,
              color: MUTE,
              lineHeight: 1.55,
              maxWidth: 640,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {contest.shortDesc}
          </p>
        )}
        <div
          style={{
            display: 'flex',
            gap: 18,
            marginTop: 10,
            fontSize: 11,
            color: MUTE,
            flexWrap: 'wrap',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <span>{contest.questionCount} câu</span>
          {contest.timeLimitMins && <span>{contest.timeLimitMins} phút</span>}
          {contest.showRegistrants && contest.registrantCount > 0 && (
            <span>{contest.registrantCount} người đã ghi danh</span>
          )}
          <span style={{ color: AMBER, fontWeight: 600 }}>
            Mở sau{' '}
            {cd.days > 0
              ? `${cd.days}d ${pad2(cd.hours)}h`
              : `${pad2(cd.hours)}:${pad2(cd.mins)}:${pad2(cd.secs)}`}
          </span>
        </div>
      </div>

      {/* Action */}
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {contest.isRegistered ? (
          <button
            onClick={() => onUnregister(contest)}
            disabled={registering}
            style={{
              border: `1px solid ${RULE}`,
              background: '#fff',
              color: MUTE,
              fontWeight: 600,
              fontSize: 12,
              padding: '8px 16px',
              borderRadius: 999,
              cursor: registering ? 'wait' : 'pointer',
              transition: 'all 200ms ease',
            }}
          >
            {registering ? 'Đang huỷ…' : 'Huỷ ghi danh'}
          </button>
        ) : canRegisterNow ? (
          <button
            onClick={() => onRegister(contest)}
            disabled={registering}
            style={{
              border: `1px solid ${INK}`,
              background: hover ? INK : 'transparent',
              color: hover ? '#fff' : INK,
              fontWeight: 700,
              fontSize: 13,
              padding: '10px 20px',
              borderRadius: 999,
              cursor: registering ? 'wait' : 'pointer',
              transition: 'all 200ms ease',
              letterSpacing: 0.2,
            }}
          >
            {registering ? 'Đang ghi…' : 'Ghi danh →'}
          </button>
        ) : (
          <span style={{ fontSize: 12, color: MUTE, fontStyle: 'italic', fontFamily: SERIF }}>
            {contest.allowPreRegister ? 'Đã đóng ghi danh' : 'Chưa mở ghi danh'}
          </span>
        )}
      </div>
    </article>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────
export default function ContestPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const [data, setData] = useState<AvailableContests>({ ongoing: [], upcoming: [] });
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [registeringId, setRegisteringId] = useState<string | null>(null);
  const mountedRef = useRef(false);

  const reload = useCallback(async () => {
    try {
      const d = await apiFetch<AvailableContests>('/contests/available');
      setData(d);
    } catch {
      setData({ ongoing: [], upcoming: [] });
    }
  }, []);

  const startContest = async (c: ContestBrief) => {
    setStartingId(c.id);
    try {
      const res = await apiFetch<{ id: string }>(`/contests/${c.id}/attempts/start`, {
        method: 'POST',
      });
      router.push(`/learn/attempt/${res.id}`);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không vào thi được');
    } finally {
      setStartingId(null);
    }
  };

  const registerContest = async (c: ContestBrief) => {
    setRegisteringId(c.id);
    try {
      await apiFetch(`/contests/${c.id}/register`, { method: 'POST' });
      message.success(`Đã ghi danh "${c.title}"`);
      await reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không ghi danh được');
    } finally {
      setRegisteringId(null);
    }
  };

  const unregisterContest = async (c: ContestBrief) => {
    setRegisteringId(c.id);
    try {
      await apiFetch(`/contests/${c.id}/register`, { method: 'DELETE' });
      message.success('Đã huỷ ghi danh');
      await reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không huỷ được');
    } finally {
      setRegisteringId(null);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reload().finally(() => {
      if (!cancelled) {
        setLoading(false);
        mountedRef.current = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const hasAny = useMemo(
    () => data.ongoing.length + data.upcoming.length > 0,
    [data],
  );
  const featured = data.ongoing[0];
  const restOngoing = data.ongoing.slice(1);

  return (
    <>
      {/* Local CSS for keyframes + entrance animation */}
      <style>{`
        @keyframes contestPulse {
          0% { transform: scale(1); opacity: 0.65; }
          70% { transform: scale(2.2); opacity: 0; }
          100% { transform: scale(2.2); opacity: 0; }
        }
        @keyframes contestSecPulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.55; }
        }
        @keyframes contestFadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .contestStage section,
        .contestStage .contestMast {
          animation: contestFadeUp 600ms cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .contestStage section:nth-of-type(1) { animation-delay: 80ms; }
        .contestStage section:nth-of-type(2) { animation-delay: 180ms; }
        .contestStage section:nth-of-type(3) { animation-delay: 280ms; }
      `}</style>

      <div
        className="contestStage"
        style={{
          position: 'relative',
          maxWidth: 1180,
          margin: '0 auto',
          padding: '0 24px 80px',
          background: PAPER,
          minHeight: '100vh',
        }}
      >
        {/* Atmospheric backdrop */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: 0,
            left: '-10%',
            right: '-10%',
            height: 520,
            zIndex: 0,
            background:
              'radial-gradient(ellipse at 30% 0%, rgba(180,83,9,0.10) 0%, transparent 55%), radial-gradient(ellipse at 80% 20%, rgba(10,14,26,0.05) 0%, transparent 50%)',
            pointerEvents: 'none',
          }}
        />

        {/* Masthead */}
        <header
          className="contestMast"
          style={{
            position: 'relative',
            padding: '56px 0 44px',
            borderBottom: `1px solid ${RULE}`,
            marginBottom: 56,
          }}
        >
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: 2.4,
              textTransform: 'uppercase',
              color: AMBER,
              marginBottom: 18,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span
              style={{
                display: 'inline-block',
                width: 24,
                height: 1.5,
                background: AMBER,
              }}
            />
            sQUIZ Arena · Mùa thi
          </div>
          <h1
            style={{
              margin: 0,
              fontSize: 'clamp(40px, 6vw, 76px)',
              lineHeight: 0.98,
              fontWeight: 800,
              color: INK,
              letterSpacing: -0.04 * 16,
            }}
          >
            Đấu trường{' '}
            <span
              style={{
                fontFamily: SERIF,
                fontStyle: 'italic',
                fontWeight: 400,
                color: AMBER,
              }}
            >
              tri thức
            </span>
            .
          </h1>
          <p
            style={{
              margin: '20px 0 0',
              fontSize: 16,
              lineHeight: 1.6,
              color: MUTE,
              maxWidth: 580,
              fontFamily: SERIF,
              fontStyle: 'italic',
            }}
          >
            Mỗi đợt — một sân khấu mới. Đăng ký, tranh tài và để lại tên trên bảng vinh
            danh của riêng cuộc thi.
          </p>
        </header>

        {/* Content */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '120px 0' }}>
            <Spin size="large" />
          </div>
        ) : !hasAny ? (
          <div
            style={{
              padding: '80px 24px',
              textAlign: 'center',
              border: `1px dashed ${RULE}`,
              borderRadius: 16,
            }}
          >
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <Typography.Text style={{ fontSize: 14, color: MUTE, fontFamily: SERIF, fontStyle: 'italic' }}>
                  Đấu trường đang nghỉ đông.
                  <br />
                  Quay lại sau khi mùa thi mới được công bố.
                </Typography.Text>
              }
            />
          </div>
        ) : (
          <>
            {/* LIVE section */}
            {featured && (
              <section style={{ position: 'relative', zIndex: 1, marginBottom: 64 }}>
                <SectionRule
                  eyebrow="ĐANG DIỄN RA"
                  count={data.ongoing.length}
                  pulse
                />
                <FeaturedLiveCard
                  contest={featured}
                  starting={startingId === featured.id}
                  onStart={startContest}
                />

                {/* Secondary ongoing */}
                {restOngoing.length > 0 && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                      gap: 18,
                      marginTop: 18,
                    }}
                  >
                    {restOngoing.map((c) => (
                      <OngoingCard
                        key={c.id}
                        contest={c}
                        starting={startingId === c.id}
                        onStart={startContest}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* UPCOMING section */}
            {data.upcoming.length > 0 && (
              <section style={{ position: 'relative', zIndex: 1 }}>
                <SectionRule
                  eyebrow="SẮP DIỄN RA"
                  count={data.upcoming.length}
                />
                <div style={{ borderTop: `1px solid ${RULE}` }}>
                  {data.upcoming.map((c) => (
                    <UpcomingRow
                      key={c.id}
                      contest={c}
                      registering={registeringId === c.id}
                      onRegister={registerContest}
                      onUnregister={unregisterContest}
                    />
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}
