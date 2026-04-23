'use client';

import {
  AppstoreOutlined,
  BookOutlined,
  BulbOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  FireOutlined,
  HistoryOutlined,
  PlayCircleOutlined,
  RightOutlined,
  TeamOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Empty, Progress, Spin, Tooltip, Typography } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatExamAvailability } from '@/lib/learn-exam';

/* ── Types ──────────────────────────────────────────────── */

type ExamBrief = {
  id: string;
  title: string;
  type?: 'PRACTICE' | 'MOCK' | 'CONTEST';
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  examDepartments?: { department: { id: string; name: string } }[];
};

type AttemptBrief = {
  id: string;
  status: string;
  startTime: string;
  endTime: string | null;
  totalScore: string | null;
  exam: { title: string };
};

type UserProfile = {
  id: string;
  fullName?: string;
  email?: string;
  departments?: { department: { id: string; name: string } }[];
};

type ContestBrief = {
  id: string;
  title: string;
  startAt: string;
  endAt: string;
  showCountdown: boolean;
  featured: boolean;
  questionCount?: number;
  timeLimitMins?: number | null;
};

type AvailableContests = {
  ongoing: ContestBrief[];
  upcoming: ContestBrief[];
};

/* ── Helpers ─────────────────────────────────────────────── */

const CARD_PALETTES = [
  { bg: 'rgba(29,143,207,0.1)',  color: '#1d8fcf', accent: '#1d8fcf', icon: <BookOutlined /> },
  { bg: 'rgba(124,58,237,0.1)',  color: '#7c3aed', accent: '#7c3aed', icon: <BulbOutlined /> },
  { bg: 'rgba(217,119,6,0.1)',   color: '#d97706', accent: '#d97706', icon: <FireOutlined /> },
  { bg: 'rgba(5,150,105,0.1)',   color: '#059669', accent: '#059669', icon: <TrophyOutlined /> },
  { bg: 'rgba(220,38,38,0.1)',   color: '#dc2626', accent: '#dc2626', icon: <CheckCircleOutlined /> },
  { bg: 'rgba(8,145,178,0.1)',   color: '#0891b2', accent: '#0891b2', icon: <TeamOutlined /> },
];

function examPalette(id: string) {
  let h = 0;
  for (const c of id) h = ((h << 5) - h) + c.charCodeAt(0);
  return CARD_PALETTES[Math.abs(h) % CARD_PALETTES.length];
}

function scorePercent(score: string | null): number | null {
  if (score == null) return null;
  const n = Number(score);
  if (!Number.isFinite(n)) return null;
  if (n <= 10) return Math.round(n * 10);
  return Math.round(n);
}

function fmtRelativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Vừa xong';
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(iso).toLocaleDateString('vi-VN');
}

function statusColor(s: string): string {
  if (s === 'COMPLETED')       return '#10b981';
  if (s === 'IN_PROGRESS')     return '#1d8fcf';
  if (s === 'PENDING_GRADING') return '#f59e0b';
  return 'rgba(0,0,0,0.35)';
}

function statusLabel(s: string): string {
  if (s === 'COMPLETED')       return 'Hoàn thành';
  if (s === 'IN_PROGRESS')     return 'Đang làm';
  if (s === 'PENDING_GRADING') return 'Chờ chấm';
  if (s === 'EXPIRED')         return 'Hết hạn';
  return s;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

const DISPLAY_MODE_LABELS: Record<string, string> = {
  ALL_IN_ONE: '1 trang',
  ONE_BY_ONE: 'Từng câu',
};

/* ── SVG Line Chart ─────────────────────────────────────── */

function SvgLineChart({ data }: { data: { label: string; count: number }[] }) {
  const W = 260, H = 100, PAD = { t: 12, b: 28, l: 8, r: 8 };
  const maxVal = Math.max(...data.map(d => d.count), 1);
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const step   = innerW / (data.length - 1);

  const points = data.map((d, i) => ({
    x: PAD.l + i * step,
    y: PAD.t + innerH - (d.count / maxVal) * innerH,
    count: d.count,
    label: d.label,
  }));

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const areaD = `M${points[0].x},${PAD.t + innerH} ` +
    points.map(p => `L${p.x},${p.y}`).join(' ') +
    ` L${points[points.length - 1].x},${PAD.t + innerH} Z`;

  return (
    <div className="bentoChartWrap">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', overflow: 'visible' }}>
        <defs>
          <linearGradient id="bentoChartGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1d8fcf" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#1d8fcf" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaD} fill="url(#bentoChartGrad)" />
        <path d={pathD} fill="none" stroke="#1d8fcf" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={p.x} cy={p.y} r={3.5} fill="#1d8fcf" />
            {p.count > 0 && (
              <text x={p.x} y={p.y - 8} textAnchor="middle" fontSize="9" fill="#1d8fcf" fontWeight="700">
                {p.count}
              </text>
            )}
          </g>
        ))}
        {points.map((p, i) => (
          <text key={i} x={p.x} y={H - 6} textAnchor="middle" fontSize="10" fill="rgba(15,23,42,0.4)">
            {p.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

/* ── RECOMMENDED TOPICS (static mock) ───────────────────── */

const RECOMMEND_TOPICS = [
  { icon: '💻', label: 'Tin học văn phòng',   color: '#1d8fcf', accuracy: 78, doneCount: 15 },
  { icon: '📊', label: 'Kế toán cơ bản',      color: '#7c3aed', accuracy: 72, doneCount: 12 },
  { icon: '⚖️', label: 'Pháp lý – Quy định', color: '#d97706', accuracy: 68, doneCount:  9 },
  { icon: '📝', label: 'Anh văn chuyên ngành', color: '#059669', accuracy: 75, doneCount: 10 },
];

/* ── Component ───────────────────────────────────────────── */

export default function LearnDashboardPage() {
  const [exams,    setExams]    = useState<ExamBrief[]>([]);
  const [attempts, setAttempts] = useState<AttemptBrief[]>([]);
  const [user,     setUser]     = useState<UserProfile | null>(null);
  const [contests, setContests] = useState<AvailableContests>({ ongoing: [], upcoming: [] });
  const [loading,  setLoading]  = useState(true);
  const [activeTab,    setActiveTab]    = useState<'topic' | 'exam' | 'suggested' | 'inprogress'>('topic');
  const [selectedDept, setSelectedDept] = useState<string>('ALL');
  const [countdown, setCountdown] = useState({ d: 0, h: 0, m: 0, s: 0 });

  /* ── data load ── */
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [examsRes, attemptsRes, userRes, contestsRes] = await Promise.allSettled([
        apiFetch<ExamBrief[]>('/exams'),
        apiFetch<AttemptBrief[]>('/attempts/me'),
        apiFetch<UserProfile>('/users/me'),
        apiFetch<AvailableContests>('/contests/available'),
      ]);
      setExams(examsRes.status === 'fulfilled' ? examsRes.value : []);
      setAttempts(attemptsRes.status === 'fulfilled' ? attemptsRes.value : []);
      setUser(userRes.status === 'fulfilled' ? userRes.value : null);
      setContests(
        contestsRes.status === 'fulfilled'
          ? contestsRes.value
          : { ongoing: [], upcoming: [] },
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  /* ── Cuộc thi sắp tới (đếm ngược) — ưu tiên upcoming, sau đó ongoing ── */
  const highlightContest: ContestBrief | null = useMemo(() => {
    const upcoming = [...contests.upcoming].sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );
    if (upcoming[0]) return upcoming[0];
    const ongoing = [...contests.ongoing].sort(
      (a, b) => new Date(a.endAt).getTime() - new Date(b.endAt).getTime(),
    );
    return ongoing[0] ?? null;
  }, [contests]);

  const highlightMode: 'upcoming' | 'ongoing' | null = useMemo(() => {
    if (!highlightContest) return null;
    const start = new Date(highlightContest.startAt).getTime();
    return start > Date.now() ? 'upcoming' : 'ongoing';
  }, [highlightContest]);

  useEffect(() => {
    if (!highlightContest) {
      setCountdown({ d: 0, h: 0, m: 0, s: 0 });
      return;
    }
    const target =
      highlightMode === 'upcoming'
        ? new Date(highlightContest.startAt)
        : new Date(highlightContest.endAt);
    function tick() {
      const diff = target.getTime() - Date.now();
      if (diff <= 0) {
        setCountdown({ d: 0, h: 0, m: 0, s: 0 });
        return;
      }
      setCountdown({
        d: Math.floor(diff / 86400000),
        h: Math.floor((diff % 86400000) / 3600000),
        m: Math.floor((diff % 3600000) / 60000),
        s: Math.floor((diff % 60000) / 1000),
      });
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [highlightContest, highlightMode]);

  /* ── derived data ── */
  const displayName = useMemo(() => {
    if (user?.fullName?.trim()) {
      const parts = user.fullName.trim().split(/\s+/);
      return parts[parts.length - 1];
    }
    return user?.email?.split('@')[0] || 'bạn';
  }, [user]);

  const deptOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of exams) {
      for (const d of e.examDepartments ?? []) map.set(d.department.id, d.department.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [exams]);

  const filteredExams = useMemo(() =>
    exams.filter(e => {
      if (activeTab === 'topic' && e.type && e.type !== 'PRACTICE') return false;
      if (activeTab === 'exam' && e.type && e.type !== 'MOCK') return false;
      if (activeTab === 'inprogress') {
        const inProg = attempts.some(a => a.exam.title === e.title && a.status === 'IN_PROGRESS');
        if (!inProg) return false;
      }
      if (selectedDept !== 'ALL') {
        const inDept = e.examDepartments?.some(d => d.department.id === selectedDept);
        if (!inDept) return false;
      }
      return true;
    }),
  [exams, attempts, activeTab, selectedDept]);

  const stats = useMemo(() => {
    const completed  = attempts.filter(a => a.status === 'COMPLETED').length;
    const inProgress = attempts.filter(a => a.status === 'IN_PROGRESS').length;
    const scores = attempts
      .filter(a => a.status === 'COMPLETED' && a.totalScore != null)
      .map(a => scorePercent(a.totalScore))
      .filter((s): s is number => s !== null);
    const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, n) => a + n, 0) / scores.length) : null;
    return { completed, inProgress, avgScore };
  }, [attempts]);

  const recentAttempts = useMemo(() =>
    [...attempts]
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
      .slice(0, 5),
  [attempts]);

  const featuredExams = useMemo(() =>
    filteredExams.slice().sort((a, b) => {
      const aOk = formatExamAvailability(a.availableFrom, a.availableUntil).canStart;
      const bOk = formatExamAvailability(b.availableFrom, b.availableUntil).canStart;
      return aOk === bOk ? 0 : aOk ? -1 : 1;
    }).slice(0, 6),
  [filteredExams]);

  /* 7-day activity */
  const sevenDayData = useMemo(() => {
    const now = new Date();
    const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      const count = attempts.filter(a => {
        const da = new Date(a.startTime);
        return da.getFullYear() === d.getFullYear() &&
               da.getMonth()    === d.getMonth()    &&
               da.getDate()     === d.getDate();
      }).length;
      return { label: DAY_LABELS[d.getDay()], count };
    });
  }, [attempts]);

  /* Leaderboard mock */
  const leaderboard = useMemo(() => {
    const myXp = stats.completed * 100 + (stats.avgScore ?? 0) * 5;
    return [
      { id: 'u1', name: 'Trần Minh An',    xp: myXp + 420, rank: 1 },
      { id: 'u2', name: 'Nguyễn Thu Bình', xp: myXp + 180, rank: 2 },
      { id: 'me', name: displayName,        xp: myXp,       rank: 3 },
      { id: 'u3', name: 'Phạm Hoàng Cường', xp: Math.max(0, myXp - 95),  rank: 4 },
      { id: 'u4', name: 'Lê Quỳnh Dao',    xp: Math.max(0, myXp - 220), rank: 5 },
    ];
  }, [stats, displayName]);

  /* XP progress to next level */
  const { myXp, xpPct } = useMemo(() => {
    const xp    = stats.completed * 100 + (stats.avgScore ?? 0) * 5;
    const floor = Math.floor(xp / 500) * 500;
    const pct   = Math.round(((xp - floor) / 500) * 100);
    return { myXp: xp, xpPct: pct };
  }, [stats]);

  /* streak */
  const streak = useMemo(() => {
    let s = 0;
    const now = new Date();
    for (let i = 0; i < 30; i++) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const hasAttempt = attempts.some(a => {
        const da = new Date(a.startTime);
        return da.getFullYear() === d.getFullYear() &&
               da.getMonth()    === d.getMonth()    &&
               da.getDate()     === d.getDate();
      });
      if (!hasAttempt && i > 0) break;
      if (hasAttempt) s++;
    }
    return s;
  }, [attempts]);

  /* weekly goal */
  const weeklyDone = useMemo(() => {
    const now  = new Date();
    const mon  = new Date(now);
    const dow  = now.getDay() || 7;
    mon.setDate(now.getDate() - (dow - 1));
    mon.setHours(0, 0, 0, 0);
    return attempts.filter(a => new Date(a.startTime) >= mon).length;
  }, [attempts]);
  const WEEKLY_GOAL = 5;
  const weeklyPct   = Math.min(100, Math.round((weeklyDone / WEEKLY_GOAL) * 100));

  const weekAvg = useMemo(() =>
    (sevenDayData.reduce((s, d) => s + d.count, 0) / 7).toFixed(1),
  [sevenDayData]);

  /* total time spent across completed/in-progress attempts */
  const timeSpentLabel = useMemo(() => {
    let totalMs = 0;
    for (const a of attempts) {
      const start = new Date(a.startTime).getTime();
      const end   = a.endTime ? new Date(a.endTime).getTime() : start;
      if (end > start) totalMs += end - start;
    }
    const totalMins = Math.round(totalMs / 60000);
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }, [attempts]);

  /* ── loading ── */
  if (loading) {
    return (
      <div style={{ minHeight: 380, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 12 }}>
        <Spin size="large" />
        <Typography.Text type="secondary">Đang tải…</Typography.Text>
      </div>
    );
  }

  /* ── render ── */
  return (
    <div className="bentoDash">
      <div className="bentoGrid">

        {/* ─── HERO (span 8) ─── */}
        <section className="bentoTile bentoHero" aria-label="Chào mừng">
          <div className="bentoHeroBody">
            <div className="bentoHeroGreet">
              <span aria-hidden>
                {new Date().getHours() < 12 ? '☀️' : new Date().getHours() < 18 ? '⛅' : '🌙'}
              </span>
              Xin chào, <strong>{displayName}</strong>! 👋
            </div>
            <h1 className="bentoHeroTitle">Hôm nay bạn muốn luyện gì?</h1>
            <p className="bentoHeroSub">
              Luyện tập mỗi ngày để nâng cao kiến thức và chinh phục mục tiêu của bạn!
            </p>
            <div className="bentoHeroCtas">
              <Link href="/learn/practice">
                <Button type="primary" size="large" className="bentoHeroBtnPrimary" icon={<AppstoreOutlined />}>
                  Ôn luyện
                </Button>
              </Link>
              <Link href="/learn/exams">
                <Button size="large" className="bentoHeroBtnGhost" icon={<FileTextOutlined />}>
                  Thi thử
                </Button>
              </Link>
            </div>
          </div>
          <div className="bentoHeroArt" aria-hidden>
            <div className="bentoHeroArtBlob" />
            <span className="bentoHeroArtEmoji">🎯</span>
          </div>
        </section>

        {/* ─── PROGRESS OVERVIEW (span 4) ─── */}
        <section className="bentoTile bentoOverview" aria-label="Tiến độ tổng quan">
          <div className="bentoTileTitle">Tiến độ tổng quan</div>
          <div className="bentoOverviewRow">
            <div className="bentoOverviewStat">
              <div className="bentoOverviewStatIcon bentoOverviewIconBlue">
                <FileTextOutlined />
              </div>
              <div className="bentoOverviewStatText">
                <div className="bentoOverviewStatLbl">Làm bài</div>
                <div className="bentoOverviewStatVal">
                  {stats.completed}<span>đề</span>
                </div>
              </div>
            </div>
            <div className="bentoOverviewStat">
              <div className="bentoOverviewStatIcon bentoOverviewIconGreen">
                <CheckCircleOutlined />
              </div>
              <div className="bentoOverviewStatText">
                <div className="bentoOverviewStatLbl">Đúng</div>
                <div className="bentoOverviewStatVal">
                  {stats.avgScore != null ? stats.avgScore : '—'}<span>%</span>
                </div>
              </div>
            </div>
            <div className="bentoOverviewStat">
              <div className="bentoOverviewStatIcon bentoOverviewIconOrange">
                <ClockCircleOutlined />
              </div>
              <div className="bentoOverviewStatText">
                <div className="bentoOverviewStatLbl">Thời gian</div>
                <div className="bentoOverviewStatVal bentoOverviewStatValSm">
                  {timeSpentLabel}
                </div>
              </div>
            </div>
          </div>
          <div className="bentoOverviewGoal">
            <div className="bentoOverviewGoalHead">
              <span>Mục tiêu tuần</span>
              <strong>{weeklyDone}/{WEEKLY_GOAL} đề</strong>
            </div>
            <div className="bentoOverviewGoalBar">
              <div className="bentoOverviewGoalBarFill" style={{ width: `${weeklyPct}%` }} />
            </div>
            <div className="bentoOverviewGoalPct">{weeklyPct}%</div>
          </div>
        </section>

        {/* ─── FILTER PILLS (span 12, standalone row) ─── */}
        <div className="bentoFilterBar" role="tablist" aria-label="Bộ lọc">
          {([
            { key: 'topic',      icon: <AppstoreOutlined />,   label: 'Theo chủ đề' },
            { key: 'exam',       icon: <FileTextOutlined />,   label: 'Thi thử'     },
            { key: 'suggested',  icon: <BulbOutlined />,       label: 'Đề gợi ý'    },
            { key: 'inprogress', icon: <PlayCircleOutlined />, label: 'Làm dở'      },
          ] as const).map(t => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={activeTab === t.key}
              className={`bentoPill${activeTab === t.key ? ' bentoPillActive' : ''}`}
              onClick={() => setActiveTab(t.key)}
            >
              {t.icon}<span>{t.label}</span>
              {t.key === 'inprogress' && stats.inProgress > 0 && (
                <span className="bentoPillBadge">{stats.inProgress}</span>
              )}
            </button>
          ))}
        </div>

        {/* ─── DEPT CHIPS (span 12, standalone row) ─── */}
        {(activeTab === 'topic' || activeTab === 'exam') && deptOptions.length > 0 && (
          <div className="bentoChipBar" aria-label="Lọc theo khoa">
            <button
              type="button"
              className={`bentoChip${selectedDept === 'ALL' ? ' bentoChipActive' : ''}`}
              onClick={() => setSelectedDept('ALL')}
            >
              Tất cả
            </button>
            {deptOptions.map(d => (
              <button
                key={d.id}
                type="button"
                className={`bentoChip${selectedDept === d.id ? ' bentoChipActive' : ''}`}
                onClick={() => setSelectedDept(d.id)}
              >
                {d.name}
              </button>
            ))}
          </div>
        )}

        {/* ─── EXAMS (span 8) ─── */}
        <section className="bentoTile bentoExams" aria-label="Đề thi nổi bật">
          <div className="bentoTileTitle bentoTileTitleRow">
            <span>
              🔥 <span>Đề thi nổi bật</span>
            </span>
            {filteredExams.length > 3 && (
              <Link href="/learn/practice" className="bentoTileLink">
                Xem tất cả
              </Link>
            )}
          </div>

          <div className="bentoExamsGrid">
            {featuredExams.length === 0 ? (
              <Empty description="Không có đề phù hợp" style={{ padding: '20px 0', gridColumn: '1 / -1' }} />
            ) : featuredExams.slice(0, 3).map(e => {
              const win       = formatExamAvailability(e.availableFrom, e.availableUntil);
              const locked    = !win.canStart;
              const pal       = examPalette(e.id);
              const isTimed   = e.timeLimitMins != null && e.timeLimitMins > 0;
              const modeLabel = DISPLAY_MODE_LABELS[e.displayMode] ?? e.displayMode;
              const dept      = e.examDepartments?.[0]?.department?.name;
              return (
                <div
                  key={e.id}
                  className="bentoExamCard"
                  style={{ '--exam-accent': pal.accent } as React.CSSProperties}
                >
                  <div className="bentoExamCardTop">
                    <div className="bentoExamCardIcon" style={{ background: pal.bg, color: pal.color }}>
                      {pal.icon}
                    </div>
                    <div className="bentoExamCardTitle">{e.title}</div>
                  </div>
                  <div className="bentoExamCardTags">
                    {dept && (
                      <span className="bentoExamTag" style={{ background: pal.bg, color: pal.color }}>
                        {dept}
                      </span>
                    )}
                    <span className={`bentoExamTag ${locked ? 'bentoExamTagLocked' : 'bentoExamTagReady'}`}>
                      {locked ? (win.shortLabel || 'Ngoài giờ') : 'Sẵn sàng'}
                    </span>
                  </div>
                  <div className="bentoExamCardMeta">
                    {isTimed && (
                      <span className="bentoExamCardStat">
                        <ClockCircleOutlined /> {e.timeLimitMins} phút
                      </span>
                    )}
                    <span className="bentoExamCardStat">{modeLabel}</span>
                  </div>
                  <div className="bentoExamCardFoot">
                    {locked ? (
                      <Tooltip title={win.detail || 'Ngoài khung giờ'}>
                        <Button block type="primary" disabled icon={<PlayCircleOutlined />}>
                          Làm ngay
                        </Button>
                      </Tooltip>
                    ) : (
                      <Link href={`/learn/attempt/start?examId=${e.id}`} style={{ display: 'block' }}>
                        <Button
                          block
                          type="primary"
                          icon={<PlayCircleOutlined />}
                          style={{ background: pal.accent, borderColor: pal.accent }}
                        >
                          Làm ngay
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ─── CONTEST (span 4) ─── */}
        {highlightContest ? (
          <section className="bentoTile bentoContest" aria-label="Cuộc thi">
            <div className="bentoContestHead">
              <TrophyOutlined />
              <span>{highlightMode === 'ongoing' ? 'Đang diễn ra' : 'Cuộc thi sắp diễn ra'}</span>
            </div>
            <div className="bentoContestTitle">{highlightContest.title}</div>
            <div className="bentoCountdownRow">
              {([
                { val: countdown.d, lbl: 'Ngày' },
                { val: countdown.h, lbl: 'Giờ'  },
                { val: countdown.m, lbl: 'Phút' },
                { val: countdown.s, lbl: 'Giây' },
              ] as const).map(u => (
                <div key={u.lbl} className="bentoCountdownUnit">
                  <span className="bentoCountdownNum">{pad2(u.val)}</span>
                  <span className="bentoCountdownLbl">{u.lbl}</span>
                </div>
              ))}
            </div>
            <div className="bentoContestArt" aria-hidden>🏆</div>
            <div className="bentoContestMeta">
              <TeamOutlined /> {contests.ongoing.length + contests.upcoming.length} cuộc thi khả dụng
            </div>
            <Link href="/learn/contest" style={{ marginTop: 'auto' }}>
              <Button type="primary" block className="bentoContestBtn">
                {highlightMode === 'ongoing' ? 'Tham gia ngay' : 'Đăng ký ngay'}
              </Button>
            </Link>
          </section>
        ) : (
          <section className="bentoTile bentoContest bentoContestEmpty" aria-label="Cuộc thi">
            <div className="bentoContestHead">
              <TrophyOutlined />
              <span>Cuộc thi</span>
            </div>
            <div className="bentoContestTitle">Chưa có cuộc thi</div>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Hãy quay lại sau — cuộc thi sẽ được thông báo tại đây.
            </Typography.Text>
            <div className="bentoContestArt" aria-hidden>🏆</div>
          </section>
        )}

        {/* ─── RECENT RESULTS (span 4) ─── */}
        <section className="bentoTile bentoRecent" aria-label="Kết quả gần đây">
          <div className="bentoTileTitle bentoTileTitleRow">
            <span>
              <HistoryOutlined style={{ color: '#7c3aed' }} />
              <span>Kết quả gần đây</span>
            </span>
            <Link href="/learn/history" className="bentoTileLink">
              Xem tất cả
            </Link>
          </div>
          <div className="bentoRecentList">
            {recentAttempts.length === 0 ? (
              <div className="bentoEmptyInline">📝 Chưa có bài nào</div>
            ) : recentAttempts.slice(0, 3).map(a => {
              const pct = scorePercent(a.totalScore);
              const scoreColor = pct == null ? 'rgba(15,23,42,0.4)'
                : pct >= 70 ? '#10b981'
                : pct >= 50 ? '#f59e0b'
                : '#dc2626';
              return (
                <Link
                  key={a.id}
                  href={a.status === 'IN_PROGRESS' ? `/learn/attempt/${a.id}` : `/learn/history/${a.id}`}
                  className="bentoRecentItem"
                >
                  <div className="bentoRecentBody">
                    <div className="bentoRecentTitle">{a.exam.title}</div>
                    <div className="bentoRecentMeta">
                      <span>{fmtRelativeTime(a.startTime)}</span>
                      {pct !== null && (
                        <>
                          <span aria-hidden> · </span>
                          <span style={{ color: statusColor(a.status) }}>{statusLabel(a.status)}</span>
                        </>
                      )}
                    </div>
                    {pct !== null && (
                      <div className="bentoRecentBar">
                        <div className="bentoRecentBarFill" style={{ width: `${pct}%`, background: scoreColor }} />
                      </div>
                    )}
                  </div>
                  {pct !== null && (
                    <span className="bentoRecentScore" style={{ color: scoreColor }}>{pct}%</span>
                  )}
                </Link>
              );
            })}
          </div>
        </section>

        {/* ─── CHART (span 4) ─── */}
        <section className="bentoTile bentoChart" aria-label="Tiến độ của bạn">
          <div className="bentoTileTitle bentoTileTitleRow">
            <span>
              <FireOutlined style={{ color: '#f59e0b' }} />
              <span>Tiến độ của bạn</span>
            </span>
            <span className="bentoTileMuted">7 ngày qua</span>
          </div>
          <SvgLineChart data={sevenDayData} />
          <div className="bentoChartFoot">
            <span>Tổng: <strong style={{ color: '#1d8fcf' }}>{attempts.length}</strong> lượt</span>
            <span>TB: <strong style={{ color: '#10b981' }}>{weekAvg}</strong>/ngày</span>
          </div>
        </section>

        {/* ─── STREAK + ACHIEVEMENTS + LEADERBOARD (span 4) ─── */}
        <section className="bentoTile bentoAchieve" aria-label="Chuỗi học tập & thành tích">
          <div className="bentoTileTitle">
            <FireOutlined style={{ color: '#f59e0b' }} />
            <span>Chuỗi học tập &amp; thành tích</span>
          </div>

          <div className="bentoAchieveStreak">
            <div className="bentoAchieveStreakIcon" aria-hidden>🔥</div>
            <div>
              <div className="bentoAchieveStreakNum">
                {streak}<span>ngày liên tiếp</span>
              </div>
            </div>
          </div>

          <div className="bentoAchieveXp">
            <div className="bentoAchieveXpHead">
              <span>✨ {myXp} XP</span>
              <span className="bentoAchieveXpNext">Cấp tiếp: {Math.ceil(myXp / 500) * 500} XP</span>
            </div>
            <Progress
              percent={xpPct}
              size={['100%', 8]}
              showInfo={false}
              strokeColor={{ '0%': '#f59e0b', '100%': '#1d8fcf' }}
              trailColor="rgba(15,23,42,0.06)"
            />
          </div>

          <div className="bentoAchieveLboardHead">
            <span>Xếp hạng lớp</span>
            <Link href="/learn/leaderboard" className="bentoTileLink">
              Xem bảng xếp hạng
            </Link>
          </div>
          <div className="bentoAchieveLboard">
            {leaderboard.slice(0, 3).map(entry => (
              <div
                key={entry.id}
                className={`bentoLeaderRow${entry.id === 'me' ? ' bentoLeaderRowMe' : ''}`}
              >
                <span className={`bentoLeaderRank${entry.rank <= 3 ? ' bentoLeaderRankTop' : ''}`}>
                  {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : entry.rank}
                </span>
                <Avatar
                  size={26}
                  style={{
                    flexShrink: 0,
                    background: entry.id === 'me' ? '#1d8fcf' : 'rgba(15,23,42,0.08)',
                    color: entry.id === 'me' ? '#fff' : 'rgba(15,23,42,0.6)',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  {entry.name.charAt(0).toUpperCase()}
                </Avatar>
                <span className="bentoLeaderName">
                  {entry.id === 'me' ? `${entry.name} (bạn)` : entry.name}
                </span>
                <span className="bentoLeaderXp">{entry.xp} XP</span>
              </div>
            ))}
          </div>
        </section>

        {/* ─── TOPICS (span 12) ─── */}
        <section className="bentoTile bentoTopics" aria-label="Chủ đề gợi ý">
          <div className="bentoTileTitle bentoTileTitleRow">
            <span>
              <BulbOutlined style={{ color: '#7c3aed' }} />
              <span>Chủ đề bạn nên ôn tiếp</span>
            </span>
            <Link href="/learn/practice" className="bentoTileLink">
              Xem tất cả
            </Link>
          </div>
          <div className="bentoTopicsGrid">
            {RECOMMEND_TOPICS.map(t => (
              <div
                key={t.label}
                className="bentoTopicCard"
                role="button"
                tabIndex={0}
                style={{ '--topic-accent': t.color } as React.CSSProperties}
              >
                <span className="bentoTopicIcon" aria-hidden>{t.icon}</span>
                <div className="bentoTopicBody">
                  <div className="bentoTopicLabel">{t.label}</div>
                  <div className="bentoTopicStats">
                    Tỉ lệ đúng: <strong>{t.accuracy}%</strong>
                    <span aria-hidden> · </span>
                    {t.doneCount} đề đã làm
                  </div>
                </div>
                <RightOutlined className="bentoTopicArrow" aria-hidden />
              </div>
            ))}
          </div>
        </section>

      </div>
    </div>
  );
}
