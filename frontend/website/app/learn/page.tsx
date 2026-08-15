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
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatExamAvailability, isAttemptStillActive } from '@/lib/learn-exam';
import { pad2 } from '@/lib/quiz';
// emojiForTopic removed — topic cards now use deterministic letter-avatars
import { BookmarkButton } from '@/components/learn/BookmarkButton';
import { TodayHero } from '@/components/learn/home/TodayHero';
import { DailyActionsRow } from '@/components/learn/home/DailyActionsRow';
import { MyClassStrip } from '@/components/learn/home/MyClassStrip';
import { PageShell } from '@/components/learn/shell';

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
  examCourses?: { course: { id: string; name: string } }[];
  isBookmarked?: boolean;
};

type AttemptBrief = {
  id: string;
  status: string;
  startTime: string;
  endTime: string | null;
  totalScore: string | null;
  exam: { id: string; title: string; timeLimitMins?: number | null };
};

type UserProfile = {
  id: string;
  fullName?: string;
  email?: string;
  courses?: { course: { id: string; name: string } }[];
};

/** Phase 4 (Placement Test UX) — GET /placement/status shape. */
type PlacementStatus = {
  hasLevel: boolean;
  currentLevel: { id: string; code: string; name: string; orderIndex: number } | null;
  openAssessmentExams: { id: string; title: string }[];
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

const DISPLAY_MODE_LABELS: Record<string, string> = {
  ALL_IN_ONE: '1 trang',
  ONE_BY_ONE: 'Từng câu',
};

const EXAMS_PER_PAGE  = 3;
const TOPICS_PER_PAGE = 4;

/* ── Topic letter-avatar helpers ─────────────────────────────────────────
 * Deterministic color palette seeded from topic ID — same system used by
 * TopicGridPicker so every surface renders the same color for a given topic. */
const TOPIC_AVATAR_PALETTES = [
  { bg: '#dbeafe', color: '#1d4ed8' }, // blue
  { bg: '#ede9fe', color: '#6d28d9' }, // violet
  { bg: '#dcfce7', color: '#15803d' }, // green
  { bg: '#fef3c7', color: '#b45309' }, // amber
  { bg: '#fce7f3', color: '#be185d' }, // pink
  { bg: '#e0f2fe', color: '#0369a1' }, // sky
  { bg: '#f3e8ff', color: '#7e22ce' }, // purple
  { bg: '#d1fae5', color: '#065f46' }, // emerald
] as const;
function topicAvatarPalette(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) & 0xffffffff;
  return TOPIC_AVATAR_PALETTES[Math.abs(hash) % TOPIC_AVATAR_PALETTES.length];
}
function topicInitials(name: string): string {
  const words = name.replace(/^SEED:\s*/i, '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/* ── SVG Combo Chart — stock-and-volume layout ──────────────────────────
 *
 * Two stacked panels sharing the X-axis (like stock price + volume):
 *   • Top  (taller)  : line + dot + filled area — daily attempt count.
 *   • Bot  (shorter) : amber bars — daily average score (0-100).
 * Days with no scored attempt render a small dash on the volume baseline
 * so the eye still has a tick to anchor on, instead of an empty slot. */
function SvgComboChart({
  data,
}: {
  data: { label: string; count: number; score: number | null }[];
}) {
  const W = 260, H = 196;
  const PAD = { t: 14, b: 18, l: 8, r: 8 };
  const innerW = W - PAD.l - PAD.r;

  // Panel geometry — top panel ~70%, bottom panel ~30%
  const TOP_TOP = PAD.t;            // 14
  const TOP_H   = 110;
  const TOP_BOT = TOP_TOP + TOP_H;  // 124
  const GAP     = 12;
  const BOT_TOP = TOP_BOT + GAP;    // 136
  const BOT_H   = 50;
  const BOT_BOT = BOT_TOP + BOT_H;  // 186
  const LABEL_Y = H - 5;            // 191

  const n    = data.length;
  const slot = innerW / n;
  const barW = Math.min(20, slot * 0.5);

  const SCORE_MAX = 100;
  const maxCount  = Math.max(...data.map((d) => d.count), 1);

  // Line points (count) — centered in slot so they line up with bars
  const points = data.map((d, i) => ({
    x: PAD.l + slot * i + slot / 2,
    y: TOP_BOT - (d.count / maxCount) * TOP_H,
    count: d.count,
  }));
  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const areaD =
    `M${points[0].x},${TOP_BOT} ` +
    points.map((p) => `L${p.x},${p.y}`).join(' ') +
    ` L${points[points.length - 1].x},${TOP_BOT} Z`;

  return (
    <div className="bentoChartWrap bentoChartWrapCombo">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id="bentoComboLineGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#1d8fcf" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#1d8fcf" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bentoComboBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor="#f59e0b" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.45" />
          </linearGradient>
        </defs>

        {/* ── TOP PANEL: line chart for attempt count ── */}
        {/* baseline */}
        <line
          x1={PAD.l} x2={W - PAD.r}
          y1={TOP_BOT} y2={TOP_BOT}
          stroke="rgba(15,23,42,0.08)" strokeWidth="1"
        />
        <path d={areaD} fill="url(#bentoComboLineGrad)" />
        <path
          d={pathD}
          fill="none" stroke="#1d8fcf" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round"
        />
        {points.map((p, i) => (
          <g key={`pt-${i}`}>
            <circle cx={p.x} cy={p.y} r={3.5} fill="#1d8fcf" />
            {p.count > 0 && (
              <text
                x={p.x} y={p.y - 7} textAnchor="middle"
                fontSize="9" fontWeight="700" fill="#1d8fcf"
              >
                {p.count}
              </text>
            )}
          </g>
        ))}
        {/* axis hint, top panel */}
        <text
          x={W - PAD.r} y={TOP_TOP + 8} textAnchor="end"
          fontSize="9" fontWeight="600" fill="rgba(15,23,42,0.4)"
        >
          Lượt
        </text>

        {/* ── BOTTOM PANEL: bars for avg score ── */}
        <line
          x1={PAD.l} x2={W - PAD.r}
          y1={BOT_BOT} y2={BOT_BOT}
          stroke="rgba(15,23,42,0.08)" strokeWidth="1"
        />
        {data.map((d, i) => {
          const cx = PAD.l + slot * i + slot / 2;
          const v  = d.score ?? 0;
          const h  = v > 0 ? (v / SCORE_MAX) * BOT_H : 0;
          const y  = BOT_BOT - h;
          if (h <= 0) {
            return (
              <line
                key={`bar-${i}`}
                x1={cx - 4} x2={cx + 4}
                y1={BOT_BOT} y2={BOT_BOT}
                stroke="rgba(15,23,42,0.22)" strokeWidth="1.5" strokeLinecap="round"
              />
            );
          }
          return (
            <rect
              key={`bar-${i}`}
              x={cx - barW / 2} y={y} width={barW} height={h}
              rx={2} fill="url(#bentoComboBarGrad)"
            />
          );
        })}
        {/* axis hint, bottom panel */}
        <text
          x={W - PAD.r} y={BOT_TOP - 2} textAnchor="end"
          fontSize="9" fontWeight="600" fill="#b45309"
        >
          Điểm /100
        </text>

        {/* ── shared X-axis day labels ── */}
        {data.map((d, i) => {
          const cx = PAD.l + slot * i + slot / 2;
          return (
            <text
              key={`x-${i}`} x={cx} y={LABEL_Y}
              textAnchor="middle" fontSize="10" fill="rgba(15,23,42,0.4)"
            >
              {d.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

/* ── Dot-navigation for paginated sections ────────────────────────────── */
function DotNav({
  total,
  current,
  onChange,
}: {
  total: number;
  current: number;
  onChange: (i: number) => void;
}) {
  if (total <= 1) return null;
  return (
    <div
      role="tablist"
      aria-label="Chọn trang"
      style={{ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 14 }}
    >
      {Array.from({ length: total }, (_, i) => (
        <button
          key={i}
          type="button"
          role="tab"
          aria-selected={i === current}
          aria-label={`Trang ${i + 1}`}
          onClick={() => onChange(i)}
          style={{
            width: i === current ? 20 : 8,
            height: 8,
            borderRadius: 999,
            border: 'none',
            background: i === current
              ? 'var(--brand, #1d8fcf)'
              : 'rgba(15,23,42,0.15)',
            cursor: i === current ? 'default' : 'pointer',
            padding: 0,
            transition: 'width 200ms ease, background 200ms ease',
            outline: 'none',
            flexShrink: 0,
          }}
        />
      ))}
    </div>
  );
}

/* Recommended-topic emoji helper now lives in @/lib/topic-placeholder so all
 * 5 topic surfaces (home + explore + detail + onboarding picker + profile)
 * agree on the same fallback for a given topic id. */

type RecommendedTopic = {
  topicId: string;
  topicSlug: string | null;
  topicName: string;
  imageUrl: string | null;
  categoryId: string;
  categoryName: string;
  accuracy: number;
  doneCount: number;
  weak: boolean;
  /** Phase 4 — algo-aware fields (BE may return for older clients too). */
  isFollowedByMe?: boolean;
  hasActivity?: boolean;
};

/** Lightweight shape for "Môn học tôi follow" tab on home — comes from
 *  /topics/feed/me/followed which returns full topic rows; we only use
 *  enough fields to mount inside <bentoTopicCard>. */
type FollowedTopic = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  category: { id: string; name: string };
  followerCount: number;
};

type LeaderboardEntry = {
  rank: number;
  userId: string;
  fullName: string;
  courseName: string | null;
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

  // Recommended topics for "Môn học bạn nên ôn tiếp" tile (real data, 30d history).
  const [recommendedTopics, setRecommendedTopics] = useState<RecommendedTopic[]>([]);

  // Phase 4 — Placement Test UX: null = not applicable / not loaded yet.
  const [placementStatus, setPlacementStatus] = useState<PlacementStatus | null>(null);

  // Phase 4 — Topic follow personalization on home.
  // - examsFollowedOnly: segmented filter on "Đề thi nổi bật" tile.
  // - followedTopics: list backing the "Tôi follow" tab on the topics tile.
  // - examsByFollowed: separate cache so toggling Tất cả/Followed is instant.
  const [examsFollowedOnly, setExamsFollowedOnly] = useState(false);
  const [examsByFollowed, setExamsByFollowed] = useState<ExamBrief[] | null>(null);
  /**
   * Track whether the user has manually toggled the exams filter this session.
   * If so, we don't override their choice when followedTopics arrives later
   * (avoids the auto-default flipping their explicit "Tất cả" preference).
   */
  const examsFilterUserSetRef = useRef(false);
  const [topicsTab, setTopicsTab] = useState<'followed' | 'all'>('followed');
  const [followedTopics, setFollowedTopics] = useState<FollowedTopic[]>([]);

  // Real leaderboard for "Xếp hạng" tile — top 5 + isMe highlight.
  const [leaderboard, setLeaderboard] = useState<LeaderboardResult | null>(null);

  // Dot-navigation page indices for the two paginated sections.
  const [examsPage,  setExamsPage]  = useState(0);
  const [topicsPage, setTopicsPage] = useState(0);

  /* ── data load ── */
  const load = useCallback(async () => {
    setLoading(true);

    // CRITICAL PATH — TodayHero + DailyActionsRow need user/attempts/
    // gamification/quickTest/exams. Fetch these first and unblock the
    // above-the-fold render as soon as they settle.
    const criticalPath = await Promise.allSettled([
      apiFetch<ExamBrief[]>('/exams'),
      apiFetch<AttemptBrief[]>('/attempts/me'),
      apiFetch<UserProfile>('/users/me'),
      apiFetch<{ level: number; totalXp: number; xpInLevel: number; xpToNext: number; percentToNext: number; streakDays: number }>('/gamification/me'),
      apiFetch<
        | { state: 'notStarted' }
        | { state: 'inProgress'; sessionId: string }
        | { state: 'completed'; sessionId: string; correctCount: number; totalQuestions: number; bonusXp: number }
      >('/quick-test/today'),
      apiFetch<PlacementStatus>('/placement/status'),
    ]);
    const [examsRes, attemptsRes, userRes, gamRes, qtRes, placementRes] = criticalPath;
    setExams(examsRes.status === 'fulfilled' ? examsRes.value : []);
    setAttempts(attemptsRes.status === 'fulfilled' ? attemptsRes.value : []);
    setUser(userRes.status === 'fulfilled' ? userRes.value : null);
    setGamification(gamRes.status === 'fulfilled' ? gamRes.value : null);
    setQuickTest(qtRes.status === 'fulfilled' ? qtRes.value : null);
    // Best-effort — course may not use the Level axis at all (older backend
    // or non-STUDENT role would also 404/err here); just hide the banner.
    setPlacementStatus(placementRes.status === 'fulfilled' ? placementRes.value : null);
    setLoading(false); // unblock above-the-fold render

    // BACKGROUND PATH — secondary widgets (contest countdown, daily quest
    // progress, recommended topics, leaderboard, followed topics). These
    // can load late without blocking the primary CTA. Fire-and-forget.
    void Promise.allSettled([
      apiFetch<AvailableContests>('/contests/available'),
      apiFetch<{ id: string; questType: string; status: string; rewardXp: number }[]>('/daily-quests/today'),
      apiFetch<RecommendedTopic[]>('/practice/sessions/topics/recommended?limit=9'),
      apiFetch<LeaderboardResult>('/leaderboards/overall?period=30d&limit=5'),
      apiFetch<FollowedTopic[]>('/topics/feed/me/followed'),
    ]).then(([contestsRes, questRes, topicsRes, lbRes, followedRes]) => {
      setContests(
        contestsRes.status === 'fulfilled'
          ? contestsRes.value
          : { ongoing: [], upcoming: [] },
      );
      setQuests(questRes.status === 'fulfilled' ? questRes.value : []);
      setRecommendedTopics(topicsRes.status === 'fulfilled' ? topicsRes.value : []);
      setLeaderboard(lbRes.status === 'fulfilled' ? lbRes.value : null);
      setFollowedTopics(followedRes.status === 'fulfilled' ? followedRes.value : []);
    });
  }, []);

  // Lazy-load `examsByFollowed` the first time the user toggles the filter.
  // Cached for the rest of the session — refresh on next page mount.
  useEffect(() => {
    if (!examsFollowedOnly) return;
    if (examsByFollowed !== null) return;
    let cancelled = false;
    apiFetch<ExamBrief[]>('/exams?followedOnly=true')
      .then((r) => {
        if (!cancelled) setExamsByFollowed(r);
      })
      .catch(() => {
        if (!cancelled) setExamsByFollowed([]);
      });
    return () => {
      cancelled = true;
    };
  }, [examsFollowedOnly, examsByFollowed]);

  useEffect(() => { load(); }, [load]);

  /**
   * Auto-prioritise followed-topic exams: when followedTopics arrives non-empty
   * and the user hasn't manually toggled the filter yet, default the
   * "Đề thi nổi bật" tile to "Theo môn học tôi theo dõi". Mirrors the topics
   * tile which already defaults to the followed tab in the same condition.
   * One-shot — won't re-flip if the user has explicitly chosen "Tất cả".
   */
  useEffect(() => {
    if (examsFilterUserSetRef.current) return;
    if (followedTopics.length === 0) return;
    setExamsFollowedOnly(true);
  }, [followedTopics.length]);

  /** Wrapper that marks the user-set flag so auto-default no longer applies. */
  const handleExamsFilterChange = useCallback((next: boolean) => {
    examsFilterUserSetRef.current = true;
    setExamsFollowedOnly(next);
  }, []);

  // Reset exam page when the filter/tab changes so users don't end up on a
  // now-empty page after switching "Tất cả" ↔ "Theo môn học tôi follow".
  useEffect(() => { setExamsPage(0); }, [activeTab, selectedDept, examsFollowedOnly]);
  // Reset topics page when the user switches between "Tôi follow" and "Gợi ý".
  useEffect(() => { setTopicsPage(0); }, [topicsTab]);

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
      for (const d of e.examCourses ?? []) map.set(d.course.id, d.course.name);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [exams]);

  const filteredExams = useMemo(() => {
    // Phase 4 — when "Theo môn học tôi follow" is on, swap the source list
    // for the BE-filtered one. While that fetch is in flight (null) we
    // optimistically show empty rather than the unfiltered list, so the
    // user never sees a flash of "all exams" appearing under the
    // followed-only toggle.
    const sourceList = examsFollowedOnly ? (examsByFollowed ?? []) : exams;
    return sourceList.filter(e => {
      if (activeTab === 'topic' && e.type && e.type !== 'PRACTICE') return false;
      if (activeTab === 'exam' && e.type && e.type !== 'MOCK') return false;
      if (activeTab === 'inprogress') {
        // Match by examId — multiple exams can share a title, matching on
        // title would collapse them and falsely promote unrelated attempts.
        const inProg = attempts.some(a => a.exam.id === e.id && a.status === 'IN_PROGRESS');
        if (!inProg) return false;
      }
      if (selectedDept !== 'ALL') {
        const inDept = e.examCourses?.some(d => d.course.id === selectedDept);
        if (!inDept) return false;
      }
      return true;
    });
  }, [exams, examsFollowedOnly, examsByFollowed, attempts, activeTab, selectedDept]);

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

  /* ── TodayHero state-machine inputs ────────────────────────────── */
  // First STILL-ACTIVE in-progress attempt — for "Tiếp tục" priority.
  // Filter out attempts whose deadline has passed: status='IN_PROGRESS' alone
  // can be stale (BE auto-expire runs on /attempt/start, not eagerly), so
  // promoting an expired attempt would funnel the user into a route that the
  // server immediately closes. Local check matches /attempt/start behaviour.
  const firstInProgress = useMemo(() => {
    const a = attempts.find(
      (x) =>
        x.status === 'IN_PROGRESS' &&
        isAttemptStillActive({ startTime: x.startTime, timeLimitMins: x.exam?.timeLimitMins }),
    );
    if (!a) return null;
    return { attemptId: a.id, examTitle: a.exam.title };
  }, [attempts]);

  // Phase 4 — placement banner input: only when the user has no Level yet
  // AND at least one LEVEL_ASSESSMENT exam is open for their course.
  const placementForHero = useMemo(() => {
    if (!placementStatus || placementStatus.hasLevel) return null;
    const first = placementStatus.openAssessmentExams[0];
    if (!first) return null;
    return { examId: first.id, examTitle: first.title };
  }, [placementStatus]);

  // Top weak topic — accuracy < 60% with ≥5 attempts
  const topWeakTopic = useMemo(() => {
    const w = recommendedTopics.find((t) => t.weak && t.accuracy < 60 && t.doneCount >= 5);
    if (!w) return null;
    return { topicId: w.topicId, topicName: w.topicName, accuracy: w.accuracy };
  }, [recommendedTopics]);

  // First exam never attempted — for "Đề mới" priority
  const newExam = useMemo(() => {
    // Match by examId — title can collide across exams.
    const attemptedExamIds = new Set(attempts.map((a) => a.exam.id));
    return exams.find((e) => !attemptedExamIds.has(e.id)) ?? null;
  }, [exams, attempts]);

  // Has any activity today? — for streak-keep priority
  const hasActivityToday = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return attempts.some((a) => new Date(a.startTime).getTime() >= today.getTime());
  }, [attempts]);

  const featuredExams = useMemo(() =>
    filteredExams.slice().sort((a, b) => {
      const aOk = formatExamAvailability(a.availableFrom, a.availableUntil).canStart;
      const bOk = formatExamAvailability(b.availableFrom, b.availableUntil).canStart;
      return aOk === bOk ? 0 : aOk ? -1 : 1;
    }).slice(0, 6),
  [filteredExams]);

  // Pagination — computed every render (cheap slice ops, no need for useMemo).
  const examsPageCount = Math.max(1, Math.ceil(featuredExams.length / EXAMS_PER_PAGE));
  const pagedExams     = featuredExams.slice(
    examsPage * EXAMS_PER_PAGE,
    (examsPage + 1) * EXAMS_PER_PAGE,
  );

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

  /* 7-day avg score (percent) — derived from completed attempts only.
     value=null when there's no scored attempt that day → renders as a dash. */
  const sevenDayAvgScore = useMemo(() => {
    const now = new Date();
    const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(now);
      d.setDate(d.getDate() - (6 - i));
      const scores = attempts
        .filter((a) => {
          if (a.status !== 'COMPLETED') return false;
          const da = new Date(a.startTime);
          return da.getFullYear() === d.getFullYear() &&
                 da.getMonth()    === d.getMonth()    &&
                 da.getDate()     === d.getDate();
        })
        .map((a) => scorePercent(a.totalScore))
        .filter((s): s is number => s != null);
      const value = scores.length === 0
        ? null
        : Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length);
      return { label: DAY_LABELS[d.getDay()], value };
    });
  }, [attempts]);

  /* Combo series — one row per day with both metrics. Used by SvgComboChart. */
  const comboData = useMemo(() =>
    sevenDayData.map((d, i) => ({
      label: d.label,
      count: d.count,
      score: sevenDayAvgScore[i]?.value ?? null,
    })),
  [sevenDayData, sevenDayAvgScore]);

  const dailyAvgOverall = useMemo(() => {
    const vals = sevenDayAvgScore
      .map((d) => d.value)
      .filter((v): v is number => v != null);
    if (vals.length === 0) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [sevenDayAvgScore]);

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
    <PageShell>
      <div className="bentoDash">
      <div className="bentoGrid">

        {/* ─── TIER 1 — TODAY HERO (span 12, single primary action) ─── */}
        <div style={{ gridColumn: 'span 12' }}>
          <TodayHero
            displayName={displayName}
            level={gamification?.level ?? 1}
            totalXp={gamification?.totalXp ?? 0}
            streakDays={gamification?.streakDays ?? 0}
            inProgress={firstInProgress}
            placement={placementForHero}
            weakTopic={topWeakTopic}
            quickTest={quickTest}
            hasActivityToday={hasActivityToday}
            newExam={newExam}
          />
        </div>

        {/* ─── TIER 1.2 — My class context (chỉ render nếu user có lớp/bài giao) ─── */}
        <div style={{ gridColumn: 'span 12' }}>
          <MyClassStrip />
        </div>

        {/* ─── TIER 1.5 — Practice 10 shortcut + Tiến độ tổng quan ─── */}
        <div style={{ gridColumn: 'span 12' }}>
          <DailyActionsRow
            completedCount={stats.completed}
            avgAccuracyPercent={stats.avgScore}
            timeSpentLabel={timeSpentLabel}
            weeklyDone={weeklyDone}
            weeklyGoal={WEEKLY_GOAL}
          />
        </div>

        {/* ─── FILTER PILLS (span 12, standalone row) ─── */}
        <div className="bentoFilterBar" role="tablist" aria-label="Bộ lọc">
          {([
            { key: 'topic',      icon: <AppstoreOutlined />,   label: 'Theo môn học' },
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
          <div className="bentoChipBar" aria-label="Lọc theo khoá học">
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
        <section
          className="bentoTile bentoExams"
          aria-label={examsFollowedOnly ? 'Đề thi cho bạn' : 'Đề thi nổi bật'}
        >
          <div className="bentoTileTitle bentoTileTitleRow">
            <span>
              {examsFollowedOnly ? '🎯 ' : '🔥 '}
              <span>{examsFollowedOnly ? 'Đề thi cho bạn' : 'Đề thi nổi bật'}</span>
            </span>
            <div className="bentoExamsHeadRight">
              {/* Phase 4 — segmented filter: followed topics vs all. Hidden
                  when user follows 0 topic (avoids a tab that would always
                  return empty). "Theo môn học tôi theo dõi" comes first because
                  it is now the auto-default for users with ≥1 followed topic. */}
              {followedTopics.length > 0 && (
                <div
                  role="tablist"
                  aria-label="Lọc theo môn học tôi theo dõi"
                  style={{
                    display: 'inline-flex',
                    background: 'rgba(15,23,42,0.04)',
                    borderRadius: 999,
                    padding: 2,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={examsFollowedOnly}
                    onClick={() => handleExamsFilterChange(true)}
                    style={{
                      cursor: 'pointer',
                      border: 'none',
                      background: examsFollowedOnly ? '#fff' : 'transparent',
                      color: examsFollowedOnly ? '#1d8fcf' : 'var(--ink-500)',
                      borderRadius: 999,
                      padding: '5px 12px',
                      boxShadow: examsFollowedOnly ? '0 1px 2px rgba(15,23,42,0.10)' : 'none',
                      transition: 'all 140ms ease',
                    }}
                  >
                    Môn học tôi theo dõi
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!examsFollowedOnly}
                    onClick={() => handleExamsFilterChange(false)}
                    style={{
                      cursor: 'pointer',
                      border: 'none',
                      background: !examsFollowedOnly ? '#fff' : 'transparent',
                      color: !examsFollowedOnly ? '#1d8fcf' : 'var(--ink-500)',
                      borderRadius: 999,
                      padding: '5px 12px',
                      boxShadow: !examsFollowedOnly ? '0 1px 2px rgba(15,23,42,0.10)' : 'none',
                      transition: 'all 140ms ease',
                    }}
                  >
                    Tất cả
                  </button>
                </div>
              )}
              {filteredExams.length > 3 && (
                <Link href="/learn/practice" className="bentoTileLink">
                  Xem tất cả
                </Link>
              )}
            </div>
          </div>

          <div className="bentoExamsGrid">
            {pagedExams.length === 0 ? (
              examsFollowedOnly && examsByFollowed === null ? (
                /* Loading state for the followed-only filter — first toggle */
                <div
                  style={{
                    gridColumn: '1 / -1',
                    padding: '32px 16px',
                    textAlign: 'center',
                    color: 'var(--ink-400)',
                    fontSize: 13,
                  }}
                >
                  <Spin size="small" /> <span style={{ marginLeft: 8 }}>Đang tải đề thi cho bạn…</span>
                </div>
              ) : examsFollowedOnly && examsByFollowed !== null ? (
                /* Empty under followed filter — guide back to "Tất cả" */
                <div
                  style={{
                    gridColumn: '1 / -1',
                    padding: '28px 16px',
                    textAlign: 'center',
                    background: 'rgba(29,143,207,0.04)',
                    border: '1px dashed rgba(29,143,207,0.22)',
                    borderRadius: 12,
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--ink-800)', marginBottom: 6 }}>
                    Chưa có đề thi cho môn học bạn theo dõi
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--ink-500)', marginBottom: 14 }}>
                    Hãy thử xem các đề khác hoặc theo dõi thêm môn học mới.
                  </div>
                  <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                    <Button
                      type="primary"
                      size="small"
                      onClick={() => handleExamsFilterChange(false)}
                      style={{ background: '#1d8fcf', borderColor: '#1d8fcf' }}
                    >
                      Xem tất cả đề thi
                    </Button>
                    <Link href="/learn/topics">
                      <Button size="small">Theo dõi môn học mới</Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <Empty description="Không có đề phù hợp" style={{ padding: '20px 0', gridColumn: '1 / -1' }} />
              )
            ) : pagedExams.map(e => {
              const win       = formatExamAvailability(e.availableFrom, e.availableUntil);
              const locked    = !win.canStart;
              const icon      = examIcon(e.id);
              const isTimed   = e.timeLimitMins != null && e.timeLimitMins > 0;
              const modeLabel = DISPLAY_MODE_LABELS[e.displayMode] ?? e.displayMode;
              const dept      = e.examCourses?.[0]?.course?.name;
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
          <DotNav total={examsPageCount} current={examsPage} onChange={setExamsPage} />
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
            ) : recentAttempts.slice(0, 4).map((a) => {
              const pct  = scorePercent(a.totalScore);
              const band = pct == null ? null : pct >= 80 ? 'high' : pct >= 50 ? 'mid' : 'low';
              const isInProgress = a.status === 'IN_PROGRESS';
              return (
                <Link
                  key={a.id}
                  href={isInProgress ? `/learn/attempt/${a.id}` : `/learn/history/${a.id}`}
                  className="bentoRecentItem"
                >
                  <div className="bentoRecentRow1">
                    <div className="bentoRecentTitle">{a.exam.title}</div>
                    {pct !== null ? (
                      <span className={`bentoRecentChip bentoRecentChip-${band}`}>
                        {pct}
                        <span className="bentoRecentChipMax">/100</span>
                      </span>
                    ) : (
                      <span className="bentoRecentChip bentoRecentChipNeutral">
                        {statusLabel(a.status)}
                      </span>
                    )}
                  </div>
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
                    <div className={`bentoRecentBar bentoRecentBar-${band}`}>
                      <div className="bentoRecentBarFill" style={{ width: `${pct}%` }} />
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
          {/* foot summary — mirrors the chart card's foot for visual symmetry */}
          <div className="bentoRecentFoot">
            <span>Đã làm: <strong>{stats.completed}</strong></span>
            <span>
              TB điểm:{' '}
              <strong>{stats.avgScore != null ? stats.avgScore : '—'}</strong>
              {stats.avgScore != null && '/100'}
            </span>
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

          <SvgComboChart data={comboData} />

          <div className="bentoChartFoot">
            <span>Tổng: <strong>{attempts.length}</strong> lượt</span>
            <span>
              TB điểm:{' '}
              <strong>{dailyAvgOverall != null ? dailyAvgOverall : '—'}</strong>
              {dailyAvgOverall != null && '/100'}
            </span>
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

        {/* ─── TOPICS (span 12) ───
            Phase 4: 2 tabs ("Tôi follow" / "Tất cả") so users see their own
            curated topics first. Default tab is "followed" when followedTopics
            is non-empty, else falls back to "all" (current recommended algo). */}
        <section className="bentoTile bentoTopics" aria-label="Môn học gợi ý">
          <div className="bentoTileTitle bentoTileTitleRow">
            <span>
              <BulbOutlined />
              <span>{topicsTab === 'followed' ? 'Môn học tôi theo dõi' : 'Môn học bạn nên ôn tiếp'}</span>
            </span>
            <div className="bentoExamsHeadRight">
              {/* Tabs: only render when user has at least 1 followed topic.
                  Otherwise hide the toggle and just show "All" recommendations. */}
              {followedTopics.length > 0 && (
                <div
                  role="tablist"
                  aria-label="Lọc môn học"
                  style={{
                    display: 'inline-flex',
                    background: 'rgba(15,23,42,0.04)',
                    borderRadius: 999,
                    padding: 2,
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={topicsTab === 'followed'}
                    onClick={() => setTopicsTab('followed')}
                    style={{
                      cursor: 'pointer',
                      border: 'none',
                      background: topicsTab === 'followed' ? '#fff' : 'transparent',
                      color: topicsTab === 'followed' ? '#1d8fcf' : 'var(--ink-500)',
                      borderRadius: 999,
                      padding: '5px 12px',
                      boxShadow: topicsTab === 'followed' ? '0 1px 2px rgba(15,23,42,0.10)' : 'none',
                      transition: 'all 140ms ease',
                    }}
                  >
                    Tôi follow
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={topicsTab === 'all'}
                    onClick={() => setTopicsTab('all')}
                    style={{
                      cursor: 'pointer',
                      border: 'none',
                      background: topicsTab === 'all' ? '#fff' : 'transparent',
                      color: topicsTab === 'all' ? '#1d8fcf' : 'var(--ink-500)',
                      borderRadius: 999,
                      padding: '5px 12px',
                      boxShadow: topicsTab === 'all' ? '0 1px 2px rgba(15,23,42,0.10)' : 'none',
                      transition: 'all 140ms ease',
                    }}
                  >
                    Gợi ý
                  </button>
                </div>
              )}
              <Link href="/learn/topics" className="bentoTileLink">
                Khám phá
              </Link>
            </div>
          </div>
          {(() => {
            // Pick which list to render based on the active tab.
            const useFollowed = topicsTab === 'followed' && followedTopics.length > 0;
            const isEmpty = useFollowed
              ? followedTopics.length === 0
              : recommendedTopics.length === 0;

            if (isEmpty) {
              return (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={
                    <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                      {useFollowed
                        ? 'Bạn chưa theo dõi môn học nào'
                        : 'Chưa có dữ liệu — hãy ôn vài câu để hệ thống gợi ý môn học phù hợp'}
                    </Typography.Text>
                  }
                  style={{ padding: '12px 0' }}
                />
              );
            }

            const totalTopicsCount = useFollowed ? followedTopics.length : recommendedTopics.length;
            const topicsPageCount  = Math.max(1, Math.ceil(totalTopicsCount / TOPICS_PER_PAGE));
            const topicsStart      = topicsPage * TOPICS_PER_PAGE;
            const topicsEnd        = topicsStart + TOPICS_PER_PAGE;
            return (
              <>
                <div className={`bentoTopicsGrid${useFollowed ? ' bentoTopicsGrid--followed' : ''}`}>
                  {useFollowed
                    ? followedTopics.slice(topicsStart, topicsEnd).map((t) => {
                        const palette = topicAvatarPalette(t.id);
                        return (
                          <Link
                            key={t.id}
                            href={t.slug ? `/learn/topics/${t.slug}` : `/learn/practice/setup?totalQuestions=10`}
                            className="bentoTopicCard bentoTopicCard--cover"
                          >
                            {/* Cover — 16:9 image OR letter monogram fallback */}
                            <div className="bentoTopicCover">
                              {t.imageUrl ? (
                                <Image
                                  src={t.imageUrl}
                                  alt=""
                                  fill
                                  sizes="(max-width: 720px) 50vw, 280px"
                                  style={{ objectFit: 'cover' }}
                                />
                              ) : (
                                <div
                                  className="bentoTopicCoverLetter"
                                  style={{
                                    background: `linear-gradient(135deg, ${palette.bg} 0%, #fff 100%)`,
                                    color: palette.color,
                                  }}
                                  aria-hidden
                                >
                                  {topicInitials(t.name)}
                                </div>
                              )}
                              {/* Floating "Đang theo dõi" badge — top-right */}
                              <span className="bentoTopicCoverBadge" aria-hidden>
                                <CheckCircleOutlined /> Theo dõi
                              </span>
                            </div>
                            {/* Body */}
                            <div className="bentoTopicBody">
                              <div className="bentoTopicLabel">{t.name}</div>
                              {t.description && (
                                <div className="bentoTopicDesc">{t.description}</div>
                              )}
                              <div className="bentoTopicMetaRow">
                                <span className="bentoTopicCatChip">{t.category.name}</span>
                                <span className="bentoTopicFollowers" aria-label={`${t.followerCount} người theo dõi`}>
                                  <TeamOutlined aria-hidden />{' '}
                                  {t.followerCount.toLocaleString('vi-VN')}
                                </span>
                              </div>
                            </div>
                          </Link>
                        );
                      })
                    : recommendedTopics.slice(topicsStart, topicsEnd).map((t) => (
                        <Link
                          key={t.topicId}
                          href={
                            t.topicSlug
                              ? `/learn/topics/${t.topicSlug}`
                              : `/learn/practice/setup?totalQuestions=10`
                          }
                          className="bentoTopicCard"
                        >
                          {/* Letter-avatar */}
                          <div
                            className="bentoTopicIcon"
                            style={{
                              background: topicAvatarPalette(t.topicId).bg,
                              color: topicAvatarPalette(t.topicId).color,
                            }}
                            aria-hidden
                          >
                            {topicInitials(t.topicName)}
                          </div>
                          <div className="bentoTopicBody">
                            <div className="bentoTopicLabel">
                              {t.topicName}
                              {t.weak && <span className="bentoTopicWeakBadge">YẾU</span>}
                              {t.isFollowedByMe && !t.weak && (
                                <span className="bentoTopicFollowPill bentoTopicFollowPill--sm">✓</span>
                              )}
                            </div>
                            <div className="bentoTopicStats">
                              {t.hasActivity === false ? (
                                <span style={{ color: '#1d8fcf', fontWeight: 600 }}>Khám phá</span>
                              ) : (
                                <>
                                  <span
                                    style={{
                                      color:
                                        t.accuracy >= 70
                                          ? '#15803d'
                                          : t.accuracy >= 50
                                            ? '#a16207'
                                            : '#dc2626',
                                      fontWeight: 700,
                                    }}
                                  >
                                    {t.accuracy}%
                                  </span>{' '}
                                  đúng · {t.doneCount} câu
                                </>
                              )}
                              {' '}<span className="bentoTopicCatChip">{t.categoryName}</span>
                            </div>
                            {/* Accuracy bar — only for topics with activity */}
                            {t.hasActivity !== false && (
                              <div className="bentoTopicAccBar" aria-hidden>
                                <div
                                  className="bentoTopicAccFill"
                                  style={{
                                    width: `${Math.min(100, t.accuracy)}%`,
                                    background:
                                      t.accuracy >= 70
                                        ? '#16a34a'
                                        : t.accuracy >= 50
                                          ? '#d97706'
                                          : '#dc2626',
                                  }}
                                />
                              </div>
                            )}
                          </div>
                          <RightOutlined className="bentoTopicArrow" aria-hidden />
                        </Link>
                      ))}
                </div>
                <DotNav total={topicsPageCount} current={topicsPage} onChange={setTopicsPage} />
              </>
            );
          })()}
        </section>

      </div>
      </div>
    </PageShell>
  );
}
