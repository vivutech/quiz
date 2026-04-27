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
import { BookmarkButton } from '@/components/learn/BookmarkButton';
import { DailyQuestWidget } from '@/components/learn/practice/DailyQuestWidget';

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
  isBookmarked?: boolean;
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

/**
 * All exam cards use the same neutral treatment to keep the palette calm.
 * Variety comes from the card content (title, tags, meta) — not from paint.
 */
const EXAM_ICONS = [
  <BookOutlined key="book" />,
  <FileTextOutlined key="file" />,
  <BulbOutlined key="bulb" />,
];

function examIcon(id: string) {
  let h = 0;
  for (const c of id) h = ((h << 5) - h) + c.charCodeAt(0);
  return EXAM_ICONS[Math.abs(h) % EXAM_ICONS.length];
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
  if (s === 'COMPLETED')       return 'var(--ink, #0f172a)';
  if (s === 'IN_PROGRESS')     return 'var(--brand, #1d8fcf)';
  if (s === 'PENDING_GRADING') return 'var(--muted, rgba(15,23,42,0.58))';
  return 'var(--faint, rgba(15,23,42,0.42))';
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

/* ── RECOMMENDED TOPICS — pick deterministic emoji per topicId ────────────── */

const TOPIC_EMOJI_POOL = ['📚', '💡', '🎯', '🧠', '⚖️', '📊', '💻', '📝', '🔬', '🌐', '🎨', '🏛️'];

function emojiForTopic(topicId: string): string {
  let h = 0;
  for (const c of topicId) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TOPIC_EMOJI_POOL[h % TOPIC_EMOJI_POOL.length];
}

type RecommendedTopic = {
  topicId: string;
  topicName: string;
  categoryId: string;
  categoryName: string;
  accuracy: number;
  doneCount: number;
  weak: boolean;
};

type LeaderboardEntry = {
  rank: number;
  userId: string;
  fullName: string;
  departmentName: string | null;
  score: number;
  isMe: boolean;
};

type LeaderboardResult = {
  rows: LeaderboardEntry[];
  me: LeaderboardEntry | null;
  total: number;
};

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

  // Phase 2 gamification + quest snapshot for the compact command panel
  const [gamification, setGamification] = useState<{ level: number; totalXp: number; xpInLevel: number; xpToNext: number; percentToNext: number; streakDays: number } | null>(null);
  const [quests, setQuests] = useState<{ id: string; questType: string; status: string; rewardXp: number }[]>([]);

  // Quick Test today status — gates widget state (notStarted | inProgress | completed)
  const [quickTest, setQuickTest] = useState<
    | { state: 'notStarted' }
    | { state: 'inProgress'; sessionId: string }
    | { state: 'completed'; sessionId: string; correctCount: number; totalQuestions: number; bonusXp: number }
    | null
  >(null);

  // Recommended topics for "Chủ đề bạn nên ôn tiếp" tile (real data, 30d history).
  const [recommendedTopics, setRecommendedTopics] = useState<RecommendedTopic[]>([]);

  // Real leaderboard for "Xếp hạng" tile — top 5 + isMe highlight.
  const [leaderboard, setLeaderboard] = useState<LeaderboardResult | null>(null);

  /* ── data load ── */
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [examsRes, attemptsRes, userRes, contestsRes, gamRes, questRes, qtRes, topicsRes, lbRes] = await Promise.allSettled([
        apiFetch<ExamBrief[]>('/exams'),
        apiFetch<AttemptBrief[]>('/attempts/me'),
        apiFetch<UserProfile>('/users/me'),
        apiFetch<AvailableContests>('/contests/available'),
        apiFetch<{ level: number; totalXp: number; xpInLevel: number; xpToNext: number; percentToNext: number; streakDays: number }>('/gamification/me'),
        apiFetch<{ id: string; questType: string; status: string; rewardXp: number }[]>('/daily-quests/today'),
        apiFetch<
          | { state: 'notStarted' }
          | { state: 'inProgress'; sessionId: string }
          | { state: 'completed'; sessionId: string; correctCount: number; totalQuestions: number; bonusXp: number }
        >('/quick-test/today'),
        apiFetch<RecommendedTopic[]>('/practice/sessions/topics/recommended?limit=4'),
        apiFetch<LeaderboardResult>('/leaderboards/overall?period=30d&limit=5'),
      ]);
      setExams(examsRes.status === 'fulfilled' ? examsRes.value : []);
      setAttempts(attemptsRes.status === 'fulfilled' ? attemptsRes.value : []);
      setUser(userRes.status === 'fulfilled' ? userRes.value : null);
      setContests(
        contestsRes.status === 'fulfilled'
          ? contestsRes.value
          : { ongoing: [], upcoming: [] },
      );
      setGamification(gamRes.status === 'fulfilled' ? gamRes.value : null);
      setQuests(questRes.status === 'fulfilled' ? questRes.value : []);
      setQuickTest(qtRes.status === 'fulfilled' ? qtRes.value : null);
      setRecommendedTopics(topicsRes.status === 'fulfilled' ? topicsRes.value : []);
      setLeaderboard(lbRes.status === 'fulfilled' ? lbRes.value : null);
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

  /* Leaderboard rows + me — real data from /leaderboards/overall */
  const leaderboardRows = useMemo<LeaderboardEntry[]>(() => {
    if (!leaderboard) return [];
    // Backend đã sort + đánh rank; merge `me` vào top nếu user nằm ngoài top-N
    const rows = leaderboard.rows.slice();
    if (leaderboard.me && !rows.some((r) => r.isMe)) {
      rows.push(leaderboard.me);
    }
    return rows.slice(0, 5);
  }, [leaderboard]);

  /* XP / streak — single source of truth là gamification API (không tự tính nữa) */
  const myXp = gamification?.totalXp ?? 0;
  const xpPct = gamification?.percentToNext ?? 0;
  const xpToNextThreshold = (gamification?.xpToNext ?? 100) - (gamification?.xpInLevel ?? 0);
  const streak = gamification?.streakDays ?? 0;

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

        {/* ─── COMMAND PANEL — unified compact dashboard (Phase 4 redesign) ─── */}
        <section className="cmdPanel" aria-label="Bảng điều khiển">
          <div className="cmdPanelInner">
            {/* Top row: greeting · level · streak · CTAs */}
            <div className="cmdPanelTop">
              <div className="cmdPanelGreet">
                <span className="cmdPanelGreetEmoji" aria-hidden>
                  {new Date().getHours() < 12 ? '☀️' : new Date().getHours() < 18 ? '⛅' : '🌙'}
                </span>
                <div className="cmdPanelGreetText">
                  <span className="cmdPanelGreetTime">
                    {new Date().getHours() < 12 ? 'Chào buổi sáng' : new Date().getHours() < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'},
                  </span>
                  <h1 className="cmdPanelTitle">{displayName}</h1>
                </div>
              </div>

              <Link href="/learn/daily-quest" className="cmdPanelLevel" aria-label="Xem chi tiết nhiệm vụ">
                <div className="cmdPanelLevelBadge">Lv.{gamification?.level ?? 1}</div>
                <div className="cmdPanelLevelInfo">
                  <div className="cmdPanelLevelXp">{gamification?.totalXp ?? 0} <span>XP</span></div>
                  <div className="cmdPanelLevelStreak">🔥 {gamification?.streakDays ?? 0} ngày</div>
                </div>
              </Link>

              <div className="cmdPanelCtas">
                <Link href="/learn/practice">
                  <Button type="primary" size="large" className="cmdPanelCtaPrimary" icon={<AppstoreOutlined />}>
                    Ôn luyện
                  </Button>
                </Link>
                <Link href="/learn/exams">
                  <Button size="large" className="cmdPanelCtaGhost" icon={<FileTextOutlined />}>
                    Thi thử
                  </Button>
                </Link>
              </div>
            </div>

            {/* Bottom row: 4 inline stat chips */}
            <div className="cmdPanelStats">
              {/* Quest progress */}
              <Link href="/learn/daily-quest" className="cmdStat cmdStatQuest">
                <div className="cmdStatIcon">🎯</div>
                <div className="cmdStatBody">
                  <div className="cmdStatLabel">Nhiệm vụ hôm nay</div>
                  <div className="cmdStatValue">
                    <strong>{quests.filter((q) => q.status === 'COMPLETED').length}</strong>
                    <span className="cmdStatDim">/{quests.length || 4}</span>
                    <span className="cmdStatHint">+{quests.filter((q) => q.status === 'COMPLETED').reduce((s, q) => s + q.rewardXp, 0)}/{quests.reduce((s, q) => s + q.rewardXp, 0) || 140} XP</span>
                  </div>
                </div>
                <div className="cmdStatArrow">→</div>
              </Link>

              {/* Total exams completed */}
              <div className="cmdStat">
                <div className="cmdStatIcon">📋</div>
                <div className="cmdStatBody">
                  <div className="cmdStatLabel">Đã hoàn thành</div>
                  <div className="cmdStatValue">
                    <strong>{stats.completed}</strong>
                    <span className="cmdStatDim">đề</span>
                    <span className="cmdStatHint">·  {stats.avgScore != null ? `${stats.avgScore}%` : '—'} đúng</span>
                  </div>
                </div>
              </div>

              {/* Time spent */}
              <div className="cmdStat">
                <div className="cmdStatIcon">⏱</div>
                <div className="cmdStatBody">
                  <div className="cmdStatLabel">Thời gian học</div>
                  <div className="cmdStatValue">
                    <strong>{timeSpentLabel}</strong>
                  </div>
                </div>
              </div>

              {/* Weekly goal — with mini progress bar */}
              <div className="cmdStat cmdStatGoal">
                <div className="cmdStatIcon">🎓</div>
                <div className="cmdStatBody">
                  <div className="cmdStatLabel">Mục tiêu tuần</div>
                  <div className="cmdStatValue">
                    <strong>{weeklyDone}/{WEEKLY_GOAL}</strong>
                    <span className="cmdStatDim">đề</span>
                    <span className="cmdStatHint">·  {weeklyPct}%</span>
                  </div>
                  <div className="cmdStatProgress">
                    <div className="cmdStatProgressFill" style={{ width: `${weeklyPct}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ─── DAILY ACTIONS ROW (span 12) ───
            2 widget song song: Quick Test (1/ngày, 5câu/60s) + Ôn nhanh 10 câu
            (shortcut tới setup với count preset). Trên mobile xếp dọc.
        */}
        <section className="dailyActionsRow" aria-label="Hành động nhanh hôm nay">
          {/* Widget 1 — Quick Test (3 trạng thái) */}
          {(!quickTest || quickTest.state === 'notStarted') && (
            <Link href="/learn/quick-test" className="qtWidgetLink qtWidgetActive">
              <div className="qtWidgetIcon" aria-hidden>⚡</div>
              <div className="qtWidgetBody">
                <div className="qtWidgetTitle">
                  Quick Test hôm nay
                  <span className="qtWidgetBadge">MỚI</span>
                </div>
                <div className="qtWidgetSub">
                  5 câu · 60s · tối đa <strong>+50 XP</strong>
                </div>
              </div>
              <div className="qtWidgetCta">
                Bắt đầu <RightOutlined />
              </div>
            </Link>
          )}

          {quickTest?.state === 'inProgress' && (
            <Link href={`/learn/quick-test/run/${quickTest.sessionId}`} className="qtWidgetLink qtWidgetInProgress">
              <div className="qtWidgetIcon" aria-hidden>⚡</div>
              <div className="qtWidgetBody">
                <div className="qtWidgetTitle">Quick Test chưa kết thúc</div>
                <div className="qtWidgetSub">Đồng hồ vẫn chạy — quay lại ngay!</div>
              </div>
              <div className="qtWidgetCta qtWidgetCtaWarn">
                Tiếp tục <RightOutlined />
              </div>
            </Link>
          )}

          {quickTest?.state === 'completed' && (
            <Link href={`/learn/quick-test/result/${quickTest.sessionId}`} className="qtWidgetLink qtWidgetDone">
              <div className="qtWidgetIcon" aria-hidden>✅</div>
              <div className="qtWidgetBody">
                <div className="qtWidgetTitle">
                  Quick Test xong hôm nay
                  <span className="qtWidgetScore">
                    {quickTest.correctCount}/{quickTest.totalQuestions}
                  </span>
                </div>
                <div className="qtWidgetSub">
                  +{quickTest.bonusXp} XP · Reset 0h ngày mai 🌙
                </div>
              </div>
              <div className="qtWidgetCta qtWidgetCtaGhost">
                Xem chi tiết <RightOutlined />
              </div>
            </Link>
          )}

          {/* Widget 2 — Ôn nhanh 10 câu (shortcut tới setup với count preset) */}
          <Link
            href="/learn/practice/setup?totalQuestions=10"
            className="qtWidgetLink practice10Widget"
          >
            <div className="qtWidgetIcon" aria-hidden>📝</div>
            <div className="qtWidgetBody">
              <div className="qtWidgetTitle">
                Ôn nhanh 10 câu
                <span className="practice10Badge">KHÔNG GIỚI HẠN</span>
              </div>
              <div className="qtWidgetSub">
                Chọn chủ đề bạn quan tâm · chấm + giải thích từng câu
              </div>
            </div>
            <div className="qtWidgetCta practice10Cta">
              Tạo phiên <RightOutlined />
            </div>
          </Link>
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
              const icon      = examIcon(e.id);
              const isTimed   = e.timeLimitMins != null && e.timeLimitMins > 0;
              const modeLabel = DISPLAY_MODE_LABELS[e.displayMode] ?? e.displayMode;
              const dept      = e.examDepartments?.[0]?.department?.name;
              return (
                <div key={e.id} className="bentoExamCard" style={{ position: 'relative' }}>
                  <BookmarkButton
                    examId={e.id}
                    initialBookmarked={e.isBookmarked ?? false}
                    style={{ position: 'absolute', top: 8, right: 8, zIndex: 2 }}
                  />
                  <div className="bentoExamCardTop">
                    <div className="bentoExamCardIcon">{icon}</div>
                    <div className="bentoExamCardTitle" style={{ paddingRight: 32 }}>{e.title}</div>
                  </div>
                  <div className="bentoExamCardTags">
                    {dept && <span className="bentoExamTag">{dept}</span>}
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
                        <span className="bentoExamCardCta bentoExamCardCtaDisabled">
                          Chưa mở <RightOutlined />
                        </span>
                      </Tooltip>
                    ) : (
                      <Link
                        href={`/learn/attempt/start?examId=${e.id}`}
                        className="bentoExamCardCta"
                      >
                        Làm ngay <RightOutlined />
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
              <HistoryOutlined />
              <span>Kết quả gần đây</span>
            </span>
            <Link href="/learn/history" className="bentoTileLink">
              Xem tất cả
            </Link>
          </div>
          <div className="bentoRecentList">
            {recentAttempts.length === 0 ? (
              <div className="bentoEmptyInline">Chưa có bài nào</div>
            ) : recentAttempts.slice(0, 3).map(a => {
              const pct = scorePercent(a.totalScore);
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
                        <div className="bentoRecentBarFill" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  {pct !== null && (
                    <span className="bentoRecentScore">{pct}%</span>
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
              <FireOutlined />
              <span>Tiến độ của bạn</span>
            </span>
            <span className="bentoTileMuted">7 ngày qua</span>
          </div>
          <SvgLineChart data={sevenDayData} />
          <div className="bentoChartFoot">
            <span>Tổng: <strong>{attempts.length}</strong> lượt</span>
            <span>TB: <strong>{weekAvg}</strong>/ngày</span>
          </div>
        </section>

        {/* ─── STREAK + ACHIEVEMENTS + LEADERBOARD (span 4) ─── */}
        <section className="bentoTile bentoAchieve" aria-label="Chuỗi học tập & thành tích">
          <div className="bentoTileTitle">
            <FireOutlined />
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
              <span>✨ {myXp} XP · Lv.{gamification?.level ?? 1}</span>
              <span className="bentoAchieveXpNext">
                Còn {Math.max(0, xpToNextThreshold)} XP lên cấp
              </span>
            </div>
            <Progress
              percent={xpPct}
              size={['100%', 6]}
              showInfo={false}
              strokeColor="var(--brand, #1d8fcf)"
              trailColor="rgba(15,23,42,0.06)"
            />
          </div>

          <div className="bentoAchieveLboardHead">
            <span>Xếp hạng (30 ngày)</span>
            <Link href="/learn/leaderboard" className="bentoTileLink">
              Xem bảng xếp hạng
            </Link>
          </div>
          <div className="bentoAchieveLboard">
            {leaderboardRows.length === 0 ? (
              <div className="bentoEmptyInline">Chưa có dữ liệu BXH</div>
            ) : leaderboardRows.slice(0, 3).map(entry => (
              <div
                key={entry.userId}
                className={`bentoLeaderRow${entry.isMe ? ' bentoLeaderRowMe' : ''}`}
              >
                <span className={`bentoLeaderRank${entry.rank <= 3 ? ' bentoLeaderRankTop' : ''}`}>
                  {entry.rank === 1 ? '🥇' : entry.rank === 2 ? '🥈' : entry.rank === 3 ? '🥉' : entry.rank}
                </span>
                <Avatar
                  size={26}
                  style={{
                    flexShrink: 0,
                    background: entry.isMe ? 'var(--brand, #1d8fcf)' : 'rgba(15,23,42,0.08)',
                    color: entry.isMe ? '#fff' : 'rgba(15,23,42,0.6)',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  {entry.fullName.charAt(0).toUpperCase()}
                </Avatar>
                <span className="bentoLeaderName">
                  {entry.isMe ? `${entry.fullName} (bạn)` : entry.fullName}
                </span>
                <span className="bentoLeaderXp">{Math.round(entry.score)} điểm</span>
              </div>
            ))}
          </div>
        </section>

        {/* ─── TOPICS (span 12) ─── */}
        <section className="bentoTile bentoTopics" aria-label="Chủ đề gợi ý">
          <div className="bentoTileTitle bentoTileTitleRow">
            <span>
              <BulbOutlined />
              <span>Chủ đề bạn nên ôn tiếp</span>
            </span>
            <Link href="/learn/practice/setup" className="bentoTileLink">
              Tạo phiên ôn
            </Link>
          </div>
          {recommendedTopics.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  Chưa có dữ liệu — hãy ôn vài câu để hệ thống gợi ý chủ đề phù hợp
                </Typography.Text>
              }
              style={{ padding: '12px 0' }}
            />
          ) : (
            <div className="bentoTopicsGrid">
              {recommendedTopics.map(t => (
                <Link
                  key={t.topicId}
                  href={`/learn/practice/setup?totalQuestions=10`}
                  className="bentoTopicCard"
                >
                  <span className="bentoTopicIcon" aria-hidden>
                    {t.weak ? '🎯' : emojiForTopic(t.topicId)}
                  </span>
                  <div className="bentoTopicBody">
                    <div className="bentoTopicLabel">
                      {t.topicName}
                      {t.weak && (
                        <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: '#dc2626' }}>
                          · YẾU
                        </span>
                      )}
                    </div>
                    <div className="bentoTopicStats">
                      <span style={{ color: t.accuracy >= 70 ? '#15803d' : t.accuracy >= 50 ? '#a16207' : '#dc2626' }}>
                        {t.accuracy}%
                      </span>{' '}
                      đúng <span aria-hidden> · </span>
                      {t.doneCount} câu đã làm <span aria-hidden> · </span>
                      <span style={{ color: '#64748b' }}>{t.categoryName}</span>
                    </div>
                  </div>
                  <RightOutlined className="bentoTopicArrow" aria-hidden />
                </Link>
              ))}
            </div>
          )}
        </section>

      </div>
    </div>
  );
}
