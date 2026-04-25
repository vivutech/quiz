'use client';

import {
  AppstoreOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  FireOutlined,
  LockOutlined,
  RightOutlined,
  SearchOutlined,
  SortAscendingOutlined,
  TeamOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { Button, Empty, Input, Select, Spin, Tag } from 'antd';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatExamAvailability } from '@/lib/learn-exam';
import { BookmarkButton } from '@/components/learn/BookmarkButton';

// ─── types ────────────────────────────────────────────────────────────────────

type ExamBrief = {
  id: string;
  title: string;
  type: string;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  examDepartments?: { department: { id: string; name: string } }[];
  _count?: { attempts?: number };
  createdAt?: string;
  isBookmarked?: boolean;
};

// ─── category config ──────────────────────────────────────────────────────────

type Category = {
  key: string;
  label: string;
  color: string;
  bg: string;
  border: string;
  keywords: string[];
};

const CATS: Category[] = [
  {
    key: 'all',
    label: 'Tất cả',
    color: '#334155',
    bg: '#f1f5f9',
    border: '#cbd5e1',
    keywords: [],
  },
  {
    key: 'en',
    label: 'Tiếng Anh',
    color: '#059669',
    bg: '#ecfdf5',
    border: '#6ee7b7',
    keywords: ['tiếng anh', 'english', ' en —', 'anh —'],
  },
  {
    key: 'cntt',
    label: 'CNTT',
    color: '#2563eb',
    bg: '#eff6ff',
    border: '#93c5fd',
    keywords: ['cntt', 'tin học', 'công nghệ', 'it —', 'mạng', 'cơ sở dữ liệu', 'an toàn thông tin'],
  },
  {
    key: 'bh',
    label: 'Bảo hiểm',
    color: '#d97706',
    bg: '#fffbeb',
    border: '#fcd34d',
    keywords: [' bh —', 'bảo hiểm'],
  },
  {
    key: 'other',
    label: 'Khác',
    color: '#7c3aed',
    bg: '#f5f3ff',
    border: '#c4b5fd',
    keywords: [],
  },
];

function detectCat(title: string): string {
  const t = title.toLowerCase();
  for (const c of CATS.slice(1, -1)) {
    if (c.keywords.some((k) => t.includes(k))) return c.key;
  }
  return 'other';
}

function getCat(key: string): Category {
  return CATS.find((c) => c.key === key) ?? CATS[CATS.length - 1];
}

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

// ─── card component ───────────────────────────────────────────────────────────

function ExamCard({ exam }: { exam: ExamBrief & { catKey: string } }) {
  const cat    = getCat(exam.catKey);
  const avail  = formatExamAvailability(exam.availableFrom, exam.availableUntil);
  const mins   = exam.timeLimitMins ?? 0;
  const att    = exam._count?.attempts ?? 0;
  const locked = !avail.canStart;

  // Strip "SEED: " prefix for display
  const displayTitle = exam.title.replace(/^SEED:\s*/i, '');

  return (
    <div className={`mxCard${locked ? ' mxCardLocked' : ''}`} style={{ position: 'relative' }}>
      <BookmarkButton
        examId={exam.id}
        initialBookmarked={exam.isBookmarked ?? false}
        style={{ position: 'absolute', top: 8, right: 8, zIndex: 2 }}
      />
      {/* top row */}
      <div className="mxCardTop">
        <span
          className="mxCardCatBadge"
          style={{ background: cat.bg, color: cat.color, borderColor: cat.border }}
        >
          {cat.label}
        </span>

        {locked ? (
          <span className="mxCardStatus mxCardStatusLocked">
            <LockOutlined style={{ fontSize: 10 }} /> {avail.shortLabel || 'Đóng'}
          </span>
        ) : (
          <span className="mxCardStatus mxCardStatusOpen">Đang mở</span>
        )}
      </div>

      {/* title */}
      <p className="mxCardTitle" style={{ paddingRight: 32 }}>{displayTitle}</p>

      {/* meta row */}
      <div className="mxCardMeta">
        {mins > 0 && (
          <span className="mxCardMetaItem">
            <ClockCircleOutlined />
            {mins} phút
          </span>
        )}
        {att > 0 && (
          <span className="mxCardMetaItem">
            <FireOutlined style={{ color: '#f59e0b' }} />
            {att.toLocaleString('vi-VN')} lượt
          </span>
        )}
        {exam.maxAttemptsPerUser != null && (
          <span className="mxCardMetaItem">
            <TrophyOutlined />
            {exam.maxAttemptsPerUser} lần thi
          </span>
        )}
        {(!exam.examDepartments?.length) && (
          <span className="mxCardMetaItem">
            <TeamOutlined /> Mọi đơn vị
          </span>
        )}
      </div>

      {/* time bar */}
      {mins > 0 && (
        <div className="mxCardTimeBar">
          <div
            className="mxCardTimeBarFill"
            style={{
              width: `${Math.min(100, (mins / 60) * 100)}%`,
              background: mins <= 20 ? '#10b981' : mins <= 30 ? '#f59e0b' : '#ef4444',
            }}
          />
        </div>
      )}

      {/* cta */}
      <Link href={`/learn/attempt/start?examId=${exam.id}`} className="mxCardCta">
        <button
          type="button"
          className={`mxCardBtn${locked ? ' mxCardBtnDisabled' : ''}`}
          disabled={locked}
        >
          {locked ? 'Chưa mở' : 'Bắt đầu thi'}
          {!locked && <RightOutlined style={{ fontSize: 11 }} />}
        </button>
      </Link>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────

export default function ExamsPage() {
  const [exams, setExams]       = useState<(ExamBrief & { catKey: string })[]>([]);
  const [loading, setLoading]   = useState(true);
  const [activeCat, setActiveCat] = useState('all');
  const [timeTier, setTimeTier] = useState('all');
  const [sort, setSort]         = useState<SortKey>('newest');
  const [search, setSearch]     = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch<ExamBrief[]>('/exams?type=MOCK&status=PUBLISHED&limit=100')
      .then((data) => {
        const arr = Array.isArray(data) ? data : (data as { data: ExamBrief[] }).data ?? [];
        setExams(arr.map((e) => ({ ...e, catKey: detectCat(e.title) })));
      })
      .catch(() => setExams([]))
      .finally(() => setLoading(false));
  }, []);

  // category counts
  const catCounts = useMemo(() => {
    const map: Record<string, number> = { all: exams.length };
    for (const e of exams) {
      map[e.catKey] = (map[e.catKey] ?? 0) + 1;
    }
    // roll leftovers into 'other'
    const knownKeys = CATS.map((c) => c.key);
    for (const [k, v] of Object.entries(map)) {
      if (!knownKeys.includes(k)) { map.other = (map.other ?? 0) + v; delete map[k]; }
    }
    return map;
  }, [exams]);

  // filtered + sorted list
  const filtered = useMemo(() => {
    const tier = TIME_TIERS.find((t) => t.key === timeTier)!;
    return exams
      .filter((e) => {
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
  }, [exams, activeCat, timeTier, sort, search]);

  // summary stats
  const avgMins = useMemo(() => {
    const timed = exams.filter((e) => e.timeLimitMins);
    if (!timed.length) return 0;
    return Math.round(timed.reduce((s, e) => s + (e.timeLimitMins ?? 0), 0) / timed.length);
  }, [exams]);

  const catList = CATS.filter((c) => c.key === 'all' || (catCounts[c.key] ?? 0) > 0);

  return (
    <div className="mxShell">

      {/* ── HERO ── */}
      <div className="mxHero">
        <div className="mxHeroLeft">
          <div className="mxHeroIcon">
            <FileTextOutlined />
          </div>
          <div>
            <h1 className="mxHeroTitle">Thi thử</h1>
            <p className="mxHeroSub">
              Mô phỏng kỳ thi thật với thời gian và điều kiện nghiêm túc.
            </p>
          </div>
        </div>

        <div className="mxHeroStats">
          <div className="mxHeroStat">
            <span className="mxHeroStatVal">{exams.length}</span>
            <span className="mxHeroStatLbl">đề thi</span>
          </div>
          <div className="mxHeroStatDiv" />
          <div className="mxHeroStat">
            <span className="mxHeroStatVal">{avgMins}m</span>
            <span className="mxHeroStatLbl">trung bình</span>
          </div>
          <div className="mxHeroStatDiv" />
          <div className="mxHeroStat">
            <span className="mxHeroStatVal">{catList.length - 1}</span>
            <span className="mxHeroStatLbl">chủ đề</span>
          </div>
        </div>
      </div>

      {/* ── FILTERS ── */}
      <div className="mxFilters">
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
          {filtered.length === exams.length
            ? `${exams.length} đề thi`
            : `${filtered.length} / ${exams.length} đề thi`}
          {activeCat !== 'all' && ` · ${getCat(activeCat).label}`}
          {timeTier !== 'all' && ` · ${TIME_TIERS.find((t) => t.key === timeTier)?.label}`}
          {search && ` · "${search}"`}
        </div>
      )}

      {/* ── GRID ── */}
      {loading ? (
        <div className="mxLoadingWrap">
          <Spin size="large" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mxEmptyWrap">
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              exams.length === 0
                ? 'Chưa có đề thi thử nào được xuất bản.'
                : 'Không tìm thấy đề thi phù hợp với bộ lọc hiện tại.'
            }
          />
          {exams.length > 0 && (
            <button
              type="button"
              className="mxResetBtn"
              onClick={() => { setActiveCat('all'); setTimeTier('all'); setSearch(''); }}
            >
              Xoá bộ lọc
            </button>
          )}
        </div>
      ) : (
        <div className="mxGrid">
          {filtered.map((exam) => (
            <ExamCard key={exam.id} exam={exam} />
          ))}
        </div>
      )}
    </div>
  );
}
