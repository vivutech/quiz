'use client';

import {
  CalendarOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  FireFilled,
  RightOutlined,
  TeamOutlined,
  TrophyFilled,
} from '@ant-design/icons';
import { App, Button, Empty, Segmented, Spin, Tag, Tooltip } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHeader } from '@/components/learn/PageHeader';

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

type ContestMy = ContestBrief & { status: 'ONGOING' | 'UPCOMING' | 'ENDED' | 'OTHER' };

type AvailableContests = {
  ongoing: ContestBrief[];
  upcoming: ContestBrief[];
};

type Tab = 'ongoing' | 'upcoming' | 'registered' | 'ended';

// ── Tokens (aligned with system: --learn-bg #eef6fb, brand #1d8fcf) ────────
const BRAND = '#1d8fcf';
const BRAND_HOVER = '#1678b3';
const BRAND_BG = '#e7f3fb';
const ONGOING = '#e0392c';
const UPCOMING = '#0f6ca8';
const MUTED = '#64748b';

// ── Countdown hook ─────────────────────────────────────────────────────────
function useCountdown(targetIso: string | null): {
  days: number; hours: number; mins: number; secs: number; expired: boolean;
} {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!targetIso) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);
  if (!targetIso) return { days: 0, hours: 0, mins: 0, secs: 0, expired: true };
  const diff = Math.max(0, new Date(targetIso).getTime() - now);
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff % 86_400_000) / 3_600_000),
    mins: Math.floor((diff % 3_600_000) / 60_000),
    secs: Math.floor((diff % 60_000) / 1000),
    expired: diff <= 0,
  };
}

function pad2(n: number) { return n < 10 ? `0${n}` : String(n); }

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function detectStatus(c: ContestBrief): 'ONGOING' | 'UPCOMING' | 'ENDED' {
  const now = Date.now();
  const s = new Date(c.startAt).getTime();
  const e = new Date(c.endAt).getTime();
  if (now < s) return 'UPCOMING';
  if (now > e) return 'ENDED';
  return 'ONGOING';
}

// ── Status badge ───────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: 'ONGOING' | 'UPCOMING' | 'ENDED' }) {
  const cfg = {
    ONGOING: { label: 'Đang diễn ra', color: ONGOING, bg: '#fff1f0', icon: <FireFilled /> },
    UPCOMING: { label: 'Sắp diễn ra', color: UPCOMING, bg: '#e0f2fe', icon: <CalendarOutlined /> },
    ENDED: { label: 'Đã kết thúc', color: MUTED, bg: '#f1f5f9', icon: <ClockCircleOutlined /> },
  }[status];
  return (
    <span
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        padding: '3px 10px',
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: 0.2,
        color: cfg.color,
        background: cfg.bg,
        border: `1px solid ${cfg.color}33`,
      }}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

// ── Card ───────────────────────────────────────────────────────────────────
function ContestCard({
  contest,
  starting,
  registering,
  onStart,
  onRegister,
  onUnregister,
}: {
  contest: ContestBrief;
  starting: boolean;
  registering: boolean;
  onStart: (c: ContestBrief) => void;
  onRegister: (c: ContestBrief) => void;
  onUnregister: (c: ContestBrief) => void;
}) {
  const status = detectStatus(contest);
  const target = status === 'UPCOMING' ? contest.startAt : status === 'ONGOING' ? contest.endAt : null;
  const cd = useCountdown(target);
  const startMs = new Date(contest.startAt).getTime();
  const regDeadline = contest.registerDeadline
    ? new Date(contest.registerDeadline).getTime()
    : startMs;
  const canRegister =
    status === 'UPCOMING' && contest.allowPreRegister && Date.now() < regDeadline;

  return (
    <div className="mxCard" style={{ gap: 14 }}>
      {/* top: status + register pill */}
      <div className="mxCardTop">
        <StatusBadge status={status} />
        {contest.isRegistered && (
          <Tag
            bordered={false}
            style={{
              margin: 0, borderRadius: 999, fontSize: 11, fontWeight: 700,
              color: BRAND, background: BRAND_BG, padding: '2px 10px',
            }}
          >
            <CheckCircleFilled style={{ marginRight: 4 }} /> Đã ghi danh
          </Tag>
        )}
      </div>

      {/* title + code */}
      <div>
        <Link
          href={`/learn/contest/${contest.id}`}
          style={{
            color: 'var(--ink-800,#1e293b)',
            fontSize: 16,
            fontWeight: 700,
            lineHeight: 1.4,
            display: 'block',
            textDecoration: 'none',
          }}
        >
          {contest.title}
        </Link>
        {contest.code && (
          <div style={{ fontSize: 12, color: MUTED, marginTop: 2 }}>#{contest.code}</div>
        )}
      </div>

      {/* desc */}
      {contest.shortDesc && (
        <div
          style={{
            fontSize: 13, color: 'var(--ink-700,#334155)', lineHeight: 1.55,
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {contest.shortDesc}
        </div>
      )}

      {/* meta */}
      <div
        style={{
          display: 'flex', flexWrap: 'wrap', gap: '6px 14px',
          fontSize: 12, color: MUTED, fontVariantNumeric: 'tabular-nums',
        }}
      >
        {contest.timeLimitMins && (
          <span><ClockCircleOutlined /> {contest.timeLimitMins} phút</span>
        )}
        <span><TrophyFilled style={{ color: '#f59e0b' }} /> {contest.questionCount} câu</span>
        {contest.registrantCount > 0 && (
          <span><TeamOutlined /> {contest.registrantCount} ghi danh</span>
        )}
      </div>

      {/* countdown if active */}
      {status !== 'ENDED' && (
        <div
          style={{
            display: 'flex', alignItems: 'baseline', gap: 8,
            padding: '8px 12px',
            borderRadius: 10,
            background: status === 'ONGOING' ? '#fff7f5' : BRAND_BG,
            border: `1px solid ${status === 'ONGOING' ? '#fecdd3' : '#bae6fd'}`,
          }}
        >
          <span style={{ fontSize: 11, color: MUTED, fontWeight: 600 }}>
            {status === 'ONGOING' ? 'Còn lại' : 'Bắt đầu sau'}
          </span>
          <span
            style={{
              fontSize: 14, fontWeight: 700,
              color: status === 'ONGOING' ? ONGOING : BRAND,
              fontVariantNumeric: 'tabular-nums',
              marginLeft: 'auto',
            }}
          >
            {cd.days > 0 && `${cd.days}d `}
            {pad2(cd.hours)}:{pad2(cd.mins)}:{pad2(cd.secs)}
          </span>
        </div>
      )}

      <div style={{ flex: 1 }} />

      {/* CTA */}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <Link href={`/learn/contest/${contest.id}`} style={{ flex: 1 }}>
          <Button block size="middle">
            Xem chi tiết
          </Button>
        </Link>
        {status === 'ONGOING' ? (
          <Button
            type="primary"
            loading={starting}
            onClick={() => onStart(contest)}
            style={{ flex: 1, background: BRAND, fontWeight: 600 }}
          >
            Vào thi <RightOutlined />
          </Button>
        ) : status === 'UPCOMING' ? (
          contest.isRegistered ? (
            <Button
              loading={registering}
              onClick={() => onUnregister(contest)}
              style={{ flex: 1 }}
            >
              Huỷ ghi danh
            </Button>
          ) : canRegister ? (
            <Button
              type="primary"
              loading={registering}
              onClick={() => onRegister(contest)}
              style={{ flex: 1, background: BRAND, fontWeight: 600 }}
            >
              Ghi danh
            </Button>
          ) : (
            <Tooltip
              title={contest.allowPreRegister ? 'Đã đóng ghi danh' : 'Chưa mở ghi danh'}
            >
              <Button block disabled style={{ flex: 1 }}>
                Chưa mở
              </Button>
            </Tooltip>
          )
        ) : (
          <Link href={`/learn/leaderboard?scope=contest&contestId=${contest.id}`} style={{ flex: 1 }}>
            <Button block>BXH</Button>
          </Link>
        )}
      </div>
    </div>
  );
}

// ── Hero strip ─────────────────────────────────────────────────────────────
function ContestHero({
  ongoing,
  upcoming,
  myRegistered,
}: {
  ongoing: number;
  upcoming: number;
  myRegistered: number;
}) {
  return (
    <div
      style={{
        position: 'relative',
        borderRadius: 18,
        padding: '26px 28px',
        marginBottom: 18,
        overflow: 'hidden',
        // Slightly darker gradient at the title side so white text always sits
        // on a richly colored field — keeps WCAG AA contrast comfortably.
        background:
          'linear-gradient(120deg, #0b4f80 0%, #0f6ca8 40%, #1d8fcf 100%)',
        boxShadow: '0 8px 24px -16px rgba(15,108,168,0.55)',
      }}
    >
      {/* radial glow for depth on the right */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          right: -120,
          top: -120,
          width: 420,
          height: 420,
          background:
            'radial-gradient(circle, rgba(255,255,255,0.18) 0%, transparent 60%)',
          pointerEvents: 'none',
        }}
      />
      {/* subtle grid texture */}
      <div
        aria-hidden
        style={{
          position: 'absolute', inset: 0,
          backgroundImage:
            'repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 24px), repeating-linear-gradient(0deg, rgba(255,255,255,0.05) 0px, rgba(255,255,255,0.05) 1px, transparent 1px, transparent 24px)',
          mixBlendMode: 'overlay',
          opacity: 0.7,
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'relative',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 24,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ minWidth: 0, flex: '1 1 280px' }}>
          <div
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              fontSize: 11, fontWeight: 700, letterSpacing: 1.8,
              padding: '5px 12px', borderRadius: 999,
              background: 'rgba(255,255,255,0.22)',
              color: '#fff',
              marginBottom: 14,
              backdropFilter: 'blur(6px)',
              border: '1px solid rgba(255,255,255,0.3)',
            }}
          >
            <TrophyFilled style={{ color: '#fde68a' }} /> CUỘC THI
          </div>
          {/* Use a div instead of <h2> so global "h2 { color: var(--ink-800) }"
              doesn't override our white headline color. */}
          <div
            style={{
              color: '#fff',
              fontSize: 26,
              fontWeight: 800,
              lineHeight: 1.2,
              letterSpacing: -0.5,
              textShadow: '0 1px 2px rgba(0,0,0,0.18)',
            }}
          >
            Tham gia & ghi tên trên bảng vinh danh
          </div>
          <div
            style={{
              fontSize: 14,
              color: 'rgba(255,255,255,0.92)',
              marginTop: 8,
              maxWidth: 480,
              lineHeight: 1.55,
            }}
          >
            Cuộc thi theo đợt — điều kiện cố định, BXH riêng, công nhận thành tích.
          </div>
        </div>

        {/* stat tiles */}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <StatTile label="Đang diễn ra" value={ongoing} tone="live" />
          <StatTile label="Sắp mở" value={upcoming} tone="upcoming" />
          <StatTile label="Đã ghi danh" value={myRegistered} tone="mine" />
        </div>
      </div>
    </div>
  );
}

function StatTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'live' | 'upcoming' | 'mine';
}) {
  const cfg = {
    // Solid-white tile with brand text — high contrast against blue hero
    live: { bg: '#fff', num: '#0f6ca8', label: '#475569', dot: '#e0392c' },
    upcoming: { bg: '#fff', num: '#0f6ca8', label: '#475569', dot: '#1d8fcf' },
    // Warm amber tile so "Đã ghi danh" stands out from the blue siblings
    mine: { bg: '#fef3c7', num: '#92400e', label: '#78350f', dot: '#d97706' },
  }[tone];
  return (
    <div
      style={{
        position: 'relative',
        minWidth: 110,
        padding: '12px 18px 14px',
        background: cfg.bg,
        borderRadius: 12,
        boxShadow: '0 8px 16px -10px rgba(0,0,0,0.18)',
      }}
    >
      <span
        aria-hidden
        style={{
          position: 'absolute',
          top: 10, left: 12,
          width: 6, height: 6,
          borderRadius: '50%',
          background: cfg.dot,
        }}
      />
      <div
        style={{
          fontSize: 28,
          fontWeight: 800,
          color: cfg.num,
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1.1,
          textAlign: 'center',
        }}
      >
        {value}
      </div>
      <div
        style={{
          fontSize: 11,
          color: cfg.label,
          marginTop: 4,
          letterSpacing: 0.3,
          textAlign: 'center',
          fontWeight: 600,
        }}
      >
        {label}
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────
export default function ContestPage() {
  const router = useRouter();
  const { message } = App.useApp();

  const [available, setAvailable] = useState<AvailableContests>({ ongoing: [], upcoming: [] });
  const [myRegs, setMyRegs] = useState<ContestMy[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('ongoing');
  const [startingId, setStartingId] = useState<string | null>(null);
  const [registeringId, setRegisteringId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [a, mine] = await Promise.all([
        apiFetch<AvailableContests>('/contests/available').catch(() => ({ ongoing: [], upcoming: [] })),
        apiFetch<ContestMy[]>('/contests/me/registered').catch(() => []),
      ]);
      setAvailable(a);
      setMyRegs(Array.isArray(mine) ? mine : []);
    } catch {
      // swallow
    }
  }, []);

  const onStart = async (c: ContestBrief) => {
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

  const onRegister = async (c: ContestBrief) => {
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

  const onUnregister = async (c: ContestBrief) => {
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
    reload().finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reload]);

  // List per tab
  const counts = useMemo(
    () => ({
      ongoing: available.ongoing.length,
      upcoming: available.upcoming.length,
      registered: myRegs.filter((c) => c.status !== 'ENDED').length,
      ended: myRegs.filter((c) => c.status === 'ENDED').length,
    }),
    [available, myRegs],
  );

  const list: ContestBrief[] = useMemo(() => {
    if (tab === 'ongoing') return available.ongoing;
    if (tab === 'upcoming') return available.upcoming;
    if (tab === 'registered') return myRegs.filter((c) => c.status !== 'ENDED');
    return myRegs.filter((c) => c.status === 'ENDED');
  }, [tab, available, myRegs]);

  const emptyMsg = {
    ongoing: 'Hiện không có cuộc thi nào đang diễn ra.',
    upcoming: 'Chưa có cuộc thi sắp tới — hãy quay lại sau.',
    registered: 'Bạn chưa ghi danh cuộc thi nào. Hãy mở tab "Sắp diễn ra" để ghi danh.',
    ended: 'Bạn chưa tham gia cuộc thi nào đã kết thúc.',
  }[tab];

  return (
    // width: 100% locks cross-axis stretch inside the .learnContent flex column
    // — without this, narrow tab content can pull the whole shell narrower.
    <div className="mxShell" style={{ width: '100%' }}>
      <PageHeader
        title="Cuộc thi"
        subtitle="Tham gia theo đợt — điều kiện, thời gian cố định và bảng xếp hạng riêng."
      />

      <ContestHero
        ongoing={counts.ongoing}
        upcoming={counts.upcoming}
        myRegistered={counts.registered + counts.ended}
      />

      {/* Tabs */}
      <div style={{ marginBottom: 18, overflowX: 'auto' }}>
        <Segmented
          value={tab}
          onChange={(v) => setTab(v as Tab)}
          options={[
            {
              label: (
                <span>
                  <FireFilled style={{ color: ONGOING, marginRight: 6 }} />
                  Đang diễn ra <CountPill n={counts.ongoing} />
                </span>
              ),
              value: 'ongoing',
            },
            {
              label: (
                <span>
                  <CalendarOutlined style={{ color: UPCOMING, marginRight: 6 }} />
                  Sắp diễn ra <CountPill n={counts.upcoming} />
                </span>
              ),
              value: 'upcoming',
            },
            {
              label: (
                <span>
                  <CheckCircleFilled style={{ color: BRAND, marginRight: 6 }} />
                  Đã ghi danh <CountPill n={counts.registered} />
                </span>
              ),
              value: 'registered',
            },
            {
              label: (
                <span>
                  <ClockCircleOutlined style={{ color: MUTED, marginRight: 6 }} />
                  Đã kết thúc <CountPill n={counts.ended} />
                </span>
              ),
              value: 'ended',
            },
          ]}
        />
      </div>

      {loading ? (
        <div className="mxLoadingWrap"><Spin size="large" /></div>
      ) : list.length === 0 ? (
        <div className="mxEmptyWrap">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={emptyMsg}
          />
        </div>
      ) : (
        <div className="mxGrid">
          {list.map((c) => (
            <ContestCard
              key={c.id}
              contest={c}
              starting={startingId === c.id}
              registering={registeringId === c.id}
              onStart={onStart}
              onRegister={onRegister}
              onUnregister={onUnregister}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CountPill({ n }: { n: number }) {
  return (
    <span
      style={{
        marginLeft: 4,
        fontSize: 11,
        padding: '0 6px',
        borderRadius: 999,
        background: 'rgba(15,23,42,0.06)',
        color: 'rgba(15,23,42,0.65)',
        fontVariantNumeric: 'tabular-nums',
        fontWeight: 600,
      }}
    >
      {n}
    </span>
  );
}
