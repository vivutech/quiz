'use client';

import {
  AppstoreOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  HeartFilled,
  SearchOutlined,
  SortAscendingOutlined,
  StarFilled,
  UnlockOutlined,
} from '@ant-design/icons';
import { Empty, Input, Select, Spin } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { NEW_EXAM_WINDOW_DAYS, formatExamAvailability } from '@/lib/learn-exam';
import {
  EXAM_CATEGORIES,
  detectExamCategoryKey,
  getExamCategory,
} from '@/lib/exam-category';
import { ExamCard, type ExamCardData, type UserAttemptInfo } from '@/components/learn/ExamCard';
import {
  PageHero,
  PageShell,
} from '@/components/learn/shell';

// ─── types ────────────────────────────────────────────────────────────────────

/**
 * `ExamBrief` cho danh sách Thi Thử = `ExamCardData` (shared) — giữ alias để
 * minh hoạ thuộc về layer "page", và không phá hợp đồng cũ với phần code
 * dưới (phòng khi tương lai có field thêm chỉ dùng ở page này).
 */
type ExamBrief = ExamCardData;

type AttemptBrief = {
  id: string;
  status: string;
  exam: { id: string; title: string };
};

// Category palette + detection lives in `lib/exam-category.ts` để topic page
// dùng chung — nếu cần modify, sửa ở lib và mọi consumer cập nhật.

// ─── time tier ────────────────────────────────────────────────────────────────

type TimeTier = { key: string; label: string; min: number; max: number };

const TIME_TIERS: TimeTier[] = [
  { key: 'all',    label: 'Mọi thời gian', min: 0,   max: 9999 },
  { key: 'quick',  label: '≤ 20 phút',     min: 0,   max: 20   },
  { key: 'mid',    label: '21–30 phút',    min: 21,  max: 30   },
  { key: 'long',   label: '> 30 phút',     min: 31,  max: 9999 },
];

// ─── sort ─────────────────────────────────────────────────────────────────────

type SortKey = 'newest' | 'popular' | 'time_asc' | 'time_desc';

// ─── page ─────────────────────────────────────────────────────────────────────

type ExamWithCat = ExamBrief & { catKey: string };

export default function ExamsPage() {
  const [exams, setExams]       = useState<ExamWithCat[]>([]);
  const [examsByFollowed, setExamsByFollowed] = useState<ExamWithCat[] | null>(null);
  const [loading, setLoading]   = useState(true);
  const [activeCat, setActiveCat] = useState('all');
  const [timeTier, setTimeTier] = useState('all');
  const [sort, setSort]         = useState<SortKey>('newest');
  const [search, setSearch]     = useState('');

  /**
   * Smart-filter quick toggles — each is a one-tap pill at the top of the
   * page that replaces the old "dead" stat strip (Đề thi / Avg / Categories).
   *  - openOnly       : only currently-available exams
   *  - bookmarkedOnly : only the user's saved exams
   *  - followedOnly   : only exams matching topics the user follows
   *  - mixedOnly      : Phase E — chỉ đề tổng hợp (primaryTopicId === null)
   */
  const [openOnly, setOpenOnly] = useState(false);
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [followedOnly, setFollowedOnly] = useState(false);
  const [mixedOnly, setMixedOnly] = useState(false);
  /** True/False once detected; null while still loading. */
  const [hasFollowedTopics, setHasFollowedTopics] = useState<boolean | null>(null);
  /** Track manual toggle so auto-default doesn't override the user's choice. */
  const followedFilterUserSetRef = useRef(false);

  /** User's attempt history — drives the "Đã làm / Đang làm" hint per card. */
  const [attempts, setAttempts] = useState<AttemptBrief[]>([]);

  // Mount: fetch all PUBLISHED MOCK exams + lightweight followed-topic
  // detection (just need to know "≥1 ?" to decide on auto-default).
  useEffect(() => {
    setLoading(true);
    apiFetch<ExamBrief[]>('/exams?type=MOCK&status=PUBLISHED&limit=100')
      .then((data) => {
        const arr = Array.isArray(data) ? data : (data as { data: ExamBrief[] }).data ?? [];
        setExams(arr.map((e) => ({ ...e, catKey: detectExamCategoryKey(e.title) })));
      })
      .catch(() => setExams([]))
      .finally(() => setLoading(false));

    // Side-fetch — never blocks main render. Auto-defaults `followedOnly`
    // if the user has at least one followed topic.
    apiFetch<{ id: string }[]>('/topics/feed/me/followed')
      .then((rows) => setHasFollowedTopics(Array.isArray(rows) && rows.length > 0))
      .catch(() => setHasFollowedTopics(false));

    // User attempt history — used to render "Đã làm / Đang làm" hints on cards.
    // Failure is silent: cards will fall back to the generic "Bắt đầu thi" CTA.
    apiFetch<AttemptBrief[]>('/attempts/me')
      .then((rows) => setAttempts(Array.isArray(rows) ? rows : []))
      .catch(() => setAttempts([]));
  }, []);

  // Auto-default the "Theo dõi" filter once we know the user follows ≥1 topic.
  // One-shot — won't override an explicit user choice.
  useEffect(() => {
    if (followedFilterUserSetRef.current) return;
    if (hasFollowedTopics === true) setFollowedOnly(true);
  }, [hasFollowedTopics]);

  // Lazy-fetch the followed-only exam list on first toggle. Cached for the
  // session so toggling is instant after the first hit.
  useEffect(() => {
    if (!followedOnly) return;
    if (examsByFollowed !== null) return;
    let cancelled = false;
    apiFetch<ExamBrief[]>('/exams?type=MOCK&status=PUBLISHED&limit=100&followedOnly=true')
      .then((data) => {
        if (cancelled) return;
        const arr = Array.isArray(data) ? data : (data as { data: ExamBrief[] }).data ?? [];
        setExamsByFollowed(arr.map((e) => ({ ...e, catKey: detectExamCategoryKey(e.title) })));
      })
      .catch(() => {
        if (!cancelled) setExamsByFollowed([]);
      });
    return () => { cancelled = true; };
  }, [followedOnly, examsByFollowed]);

  const handleFollowedToggle = useCallback(() => {
    followedFilterUserSetRef.current = true;
    setFollowedOnly((v) => !v);
  }, []);

  /** Source list — swaps to the followed-cache when filter is on. */
  const sourceList = useMemo<ExamWithCat[]>(() => {
    if (followedOnly) return examsByFollowed ?? [];
    return exams;
  }, [followedOnly, examsByFollowed, exams]);

  // category counts — over the active source (so they shift when "Theo dõi" is on)
  const catCounts = useMemo(() => {
    const map: Record<string, number> = { all: sourceList.length };
    for (const e of sourceList) {
      map[e.catKey] = (map[e.catKey] ?? 0) + 1;
    }
    // roll leftovers into 'other'
    const knownKeys = EXAM_CATEGORIES.map((c) => c.key);
    for (const [k, v] of Object.entries(map)) {
      if (!knownKeys.includes(k)) { map.other = (map.other ?? 0) + v; delete map[k]; }
    }
    return map;
  }, [sourceList]);

  // Quick-filter counts — computed off the FULL list (always-stable counts so
  // toggling the pills doesn't make their numbers jump around).
  const openCount       = useMemo(
    () => exams.filter((e) => formatExamAvailability(e.availableFrom, e.availableUntil).canStart).length,
    [exams],
  );
  const bookmarkedCount = useMemo(() => exams.filter((e) => e.isBookmarked).length, [exams]);
  const followedCount   = examsByFollowed?.length ?? null;
  // Đề "tổng hợp" — primaryTopicId chưa set (admin chưa override + không topic
  // nào ≥ 40%). Tính local từ exams (đã có sẵn topicStats từ Phase E).
  const mixedCount      = useMemo(
    () => exams.filter((e) => e.primaryTopicId == null).length,
    [exams],
  );

  // filtered + sorted list
  const filtered = useMemo(() => {
    const tier = TIME_TIERS.find((t) => t.key === timeTier)!;
    // Quick-filter pills use OR: chọn nhiều → mở rộng kết quả, không thu hẹp.
    // Nếu không pill nào active → không lọc theo pills (show all).
    const anyQuickPill = openOnly || bookmarkedOnly || mixedOnly;
    return sourceList
      .filter((e) => {
        // ── OR logic cho các quick-filter pills ──
        if (anyQuickPill) {
          const passesOpen       = openOnly       && formatExamAvailability(e.availableFrom, e.availableUntil).canStart;
          const passesBookmarked = bookmarkedOnly  && !!e.isBookmarked;
          const passesMixed      = mixedOnly       && e.primaryTopicId == null;
          if (!passesOpen && !passesBookmarked && !passesMixed) return false;
        }
        // ── AND với các filter còn lại (category, time, search) ──
        if (activeCat !== 'all' && e.catKey !== activeCat) return false;
        const mins = e.timeLimitMins ?? 0;
        if (mins < tier.min || mins > tier.max) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          if (!e.title.toLowerCase().includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sort === 'popular')   return (b._count?.attempts ?? 0) - (a._count?.attempts ?? 0);
        if (sort === 'time_asc')  return (a.timeLimitMins ?? 0) - (b.timeLimitMins ?? 0);
        if (sort === 'time_desc') return (b.timeLimitMins ?? 0) - (a.timeLimitMins ?? 0);
        // newest
        return new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();
      });
  }, [sourceList, activeCat, timeTier, sort, search, openOnly, bookmarkedOnly, mixedOnly]);

  const catList = EXAM_CATEGORIES.filter((c) => c.key === 'all' || (catCounts[c.key] ?? 0) > 0);

  /** True when at least one filter is non-default — drives "Xoá bộ lọc" visibility. */
  const hasActiveFilter =
    activeCat !== 'all' ||
    timeTier !== 'all' ||
    search.trim() !== '' ||
    openOnly ||
    bookmarkedOnly ||
    mixedOnly;

  const resetFilters = useCallback(() => {
    setActiveCat('all');
    setTimeTier('all');
    setSearch('');
    setOpenOnly(false);
    setBookmarkedOnly(false);
    setMixedOnly(false);
  }, []);

  /** examId → user's progress on that exam. Built once per attempts change. */
  const examAttemptMap = useMemo(() => {
    const map = new Map<string, UserAttemptInfo>();
    for (const a of attempts) {
      const cur = map.get(a.exam.id) ?? { completed: 0, inProgress: false };
      if (a.status === 'COMPLETED') cur.completed += 1;
      if (a.status === 'IN_PROGRESS') cur.inProgress = true;
      map.set(a.exam.id, cur);
    }
    return map;
  }, [attempts]);

  /** examIds created within NEW_EXAM_WINDOW_DAYS → flagged with the "Mới" badge. */
  const newExamIds = useMemo(() => {
    const cutoff = Date.now() - NEW_EXAM_WINDOW_DAYS * 86_400_000;
    const ids = new Set<string>();
    for (const e of exams) {
      if (e.createdAt && new Date(e.createdAt).getTime() >= cutoff) ids.add(e.id);
    }
    return ids;
  }, [exams]);

  return (
    <PageShell>
      <PageHero
        icon={<FileTextOutlined />}
        eyebrow="THI THỬ"
        title="Thi thử"
        subtitle="Mô phỏng kỳ thi thật với thời gian và điều kiện nghiêm túc."
      />

      {/* ── Smart filter pills — replaces the dead-stat KPI strip.
            Each pill is one-tap clickable to refine results. Counts come from
            the full unfiltered list so the numbers stay stable while toggling. */}
      <div className="mxQuickFilters" role="toolbar" aria-label="Bộ lọc nhanh">
        {hasFollowedTopics && (
          <button
            type="button"
            className={`mxQuickFilterPill${followedOnly ? ' mxQuickFilterPill--active' : ''}`}
            aria-pressed={followedOnly}
            onClick={handleFollowedToggle}
          >
            <span className="mxQuickFilterIcon" style={{ background: 'rgba(220,38,38,0.10)', color: '#dc2626' }}>
              <HeartFilled />
            </span>
            <span className="mxQuickFilterText">
              <span className="mxQuickFilterLabel">Môn học tôi theo dõi</span>
              <span className="mxQuickFilterCount">
                {followedCount == null
                  ? <Spin size="small" />
                  : `${followedCount} đề`}
              </span>
            </span>
          </button>
        )}
        <button
          type="button"
          className={`mxQuickFilterPill${openOnly ? ' mxQuickFilterPill--active' : ''}`}
          aria-pressed={openOnly}
          onClick={() => setOpenOnly((v) => !v)}
        >
          <span className="mxQuickFilterIcon" style={{ background: 'rgba(22,163,74,0.10)', color: '#16a34a' }}>
            <UnlockOutlined />
          </span>
          <span className="mxQuickFilterText">
            <span className="mxQuickFilterLabel">Đang mở</span>
            <span className="mxQuickFilterCount">{openCount} đề</span>
          </span>
        </button>
        <button
          type="button"
          className={`mxQuickFilterPill${bookmarkedOnly ? ' mxQuickFilterPill--active' : ''}`}
          aria-pressed={bookmarkedOnly}
          onClick={() => setBookmarkedOnly((v) => !v)}
        >
          <span className="mxQuickFilterIcon" style={{ background: 'rgba(245,158,11,0.12)', color: '#d97706' }}>
            <StarFilled />
          </span>
          <span className="mxQuickFilterText">
            <span className="mxQuickFilterLabel">Đã đánh dấu</span>
            <span className="mxQuickFilterCount">{bookmarkedCount} đề</span>
          </span>
        </button>
        {/* Phase E — đề tổng hợp (primaryTopicId === null). Chỉ render pill khi
            có ít nhất 1 đề mix trong danh sách — tránh hiển thị "0 đề" gây nhiễu. */}
        {mixedCount > 0 && (
          <button
            type="button"
            className={`mxQuickFilterPill${mixedOnly ? ' mxQuickFilterPill--active' : ''}`}
            aria-pressed={mixedOnly}
            onClick={() => setMixedOnly((v) => !v)}
            title="Đề có nội dung trải đều nhiều môn học (không topic nào ≥ 40%)"
          >
            <span className="mxQuickFilterIcon" style={{ background: 'rgba(124,58,237,0.10)', color: '#7c3aed' }}>
              <AppstoreOutlined />
            </span>
            <span className="mxQuickFilterText">
              <span className="mxQuickFilterLabel">Đề tổng hợp</span>
              <span className="mxQuickFilterCount">{mixedCount} đề</span>
            </span>
          </button>
        )}
      </div>

      {/* ── FILTERS — sticky on scroll so users keep refinement controls
            in reach while browsing long lists. */}
      <div className="mxFilters mxFiltersSticky">
        {/* category tabs */}
        <div className="mxCatTabs">
          {catList.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setActiveCat(c.key)}
              className={`mxCatTab${activeCat === c.key ? ' mxCatTabActive' : ''}`}
              style={
                activeCat === c.key
                  ? { background: c.bg, color: c.color, borderColor: c.border }
                  : undefined
              }
            >
              {c.label}
              {catCounts[c.key] != null && (
                <span className="mxCatTabCount">{catCounts[c.key]}</span>
              )}
            </button>
          ))}
        </div>

        {/* right controls */}
        <div className="mxFilterControls">
          <Input
            prefix={<SearchOutlined style={{ color: 'rgba(0,0,0,0.3)' }} />}
            placeholder="Tìm theo tên đề..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            className="mxSearchInput"
          />

          <Select
            value={timeTier}
            onChange={setTimeTier}
            options={TIME_TIERS.map((t) => ({ label: t.label, value: t.key }))}
            prefix={<ClockCircleOutlined />}
            className="mxFilterSelect"
            style={{ minWidth: 140 }}
          />

          <Select
            value={sort}
            onChange={(v) => setSort(v as SortKey)}
            prefix={<SortAscendingOutlined />}
            options={[
              { label: 'Mới nhất',        value: 'newest'    },
              { label: 'Phổ biến nhất',   value: 'popular'   },
              { label: 'Thời gian tăng',  value: 'time_asc'  },
              { label: 'Thời gian giảm',  value: 'time_desc' },
            ]}
            className="mxFilterSelect"
            style={{ minWidth: 150 }}
          />
        </div>
      </div>

      {/* ── RESULT HINT ── */}
      {!loading && (
        <div className="mxResultHint">
          {filtered.length === sourceList.length
            ? `${sourceList.length} đề thi`
            : `${filtered.length} / ${sourceList.length} đề thi`}
          {followedOnly && ' · Môn học tôi theo dõi'}
          {/* Quick-pill hints: nếu nhiều pill active thì ghép bằng " hoặc " (OR) */}
          {(() => {
            const active = [
              openOnly && 'Đang mở',
              bookmarkedOnly && 'Đã đánh dấu',
              mixedOnly && 'Đề tổng hợp',
            ].filter(Boolean) as string[];
            if (active.length === 0) return null;
            return ` · ${active.join(' hoặc ')}`;
          })()}
          {activeCat !== 'all' && ` · ${getExamCategory(activeCat).label}`}
          {timeTier !== 'all' && ` · ${TIME_TIERS.find((t) => t.key === timeTier)?.label}`}
          {search && ` · "${search}"`}
          {hasActiveFilter && (
            <button
              type="button"
              className="mxResultHintClear"
              onClick={resetFilters}
            >
              Xoá bộ lọc
            </button>
          )}
        </div>
      )}

      {/* ── GRID ── */}
      {loading || (followedOnly && examsByFollowed === null) ? (
        /* Skeleton cards — better perceived performance than a single spinner.
           Shimmer animation honours prefers-reduced-motion via global CSS. */
        <div className="mxGrid" aria-busy="true" aria-label="Đang tải đề thi">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="mxCardSkeleton" aria-hidden />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mxEmptyWrap">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              sourceList.length === 0
                ? followedOnly
                  ? 'Chưa có đề thi cho môn học bạn theo dõi.'
                  : 'Chưa có đề thi thử nào được xuất bản.'
                : 'Không tìm thấy đề thi phù hợp với bộ lọc hiện tại.'
            }
          />
          {hasActiveFilter && (
            <button
              type="button"
              className="mxResetBtn"
              onClick={resetFilters}
            >
              Xoá bộ lọc
            </button>
          )}
          {followedOnly && sourceList.length === 0 && (
            <button
              type="button"
              className="mxResetBtn"
              onClick={handleFollowedToggle}
            >
              Xem tất cả đề thi
            </button>
          )}
        </div>
      ) : (
        <div className="mxGrid">
          {filtered.map((exam) => (
            <ExamCard
              key={exam.id}
              exam={exam}
              userAttempt={examAttemptMap.get(exam.id) ?? null}
              isNew={newExamIds.has(exam.id)}
            />
          ))}
        </div>
      )}
    </PageShell>
  );
}
