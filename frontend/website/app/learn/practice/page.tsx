'use client';

import {
  AimOutlined,
  ArrowRightOutlined,
  BookOutlined,
  BulbOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  FieldTimeOutlined,
  FireOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ReadOutlined,
  RedoOutlined,
  RiseOutlined,
  StarOutlined,
  TeamOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Progress,
  Row,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatExamAvailability, formatExamCourses } from '@/lib/learn-exam';
import {
  fetchPracticeCategories,
  fetchPracticeRecommendations,
  type PracticeCategoryListItem,
  type RecommendationItem,
  type RecommendationReason,
} from '@/lib/practice-browse';
import { BookmarkButton } from '@/components/learn/BookmarkButton';
import { PageHero, PageShell, StatCard } from '@/components/learn/shell';

type ExamBrief = {
  id: string;
  title: string;
  type: 'PRACTICE' | 'MOCK' | 'CONTEST';
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  examCourses?: { course: { id: string; name: string } }[];
  _count?: { attempts?: number };
  isBookmarked?: boolean;
};

type MyAttempt = {
  id: string;
  examId: string;
  status: string;
  startTime: string;
  endTime: string | null;
  totalScore: string | null;
  exam: { id: string; title: string; timeLimitMins: number | null };
};

/** Per-exam aggregate computed from user's attempt history. */
type ExamStats = {
  attemptCount: number;
  bestPercent: number | null;
  lastAttemptAt: string | null;
  inProgressAttemptId: string | null;
  completed: boolean;
};

type SortKey = 'recommended' | 'newest' | 'popular' | 'unattempted' | 'completed';

const ACCENT = '#1d8fcf';

/** Default ExamStats — dùng khi statsByExam chưa có entry cho exam vừa load.
 *  Module-level const để các sub-component khác trong file cùng dùng. */
const emptyStats: ExamStats = {
  attemptCount: 0,
  bestPercent: null,
  lastAttemptAt: null,
  inProgressAttemptId: null,
  completed: false,
};

function percentFromScore(totalScore: string | null): number | null {
  if (totalScore == null) return null;
  const n = Number(totalScore);
  if (!Number.isFinite(n)) return null;
  // Heuristic giống trang lịch sử: API trả thang 0..10 hoặc 0..100
  if (n <= 10) return Math.max(0, Math.min(100, Math.round(n * 10)));
  return Math.max(0, Math.min(100, Math.round(n)));
}

// KpiCard removed — migrated to shared @/components/learn/shell StatCard
// (commit 7716296 + B2 follow-up).

function ExamCard({
  exam,
  stats,
}: {
  exam: ExamBrief;
  stats: ExamStats;
}) {
  const avail = formatExamAvailability(exam.availableFrom, exam.availableUntil);
  const deptText = formatExamCourses(exam.examCourses);
  const maxAttempts = exam.maxAttemptsPerUser ?? null;
  const remaining =
    maxAttempts != null ? Math.max(0, maxAttempts - stats.attemptCount) : null;
  const canStart = avail.canStart && (remaining == null || remaining > 0);

  const statusTag = stats.inProgressAttemptId
    ? { color: 'blue', label: 'Đang làm dở' }
    : stats.completed
    ? { color: 'success', label: 'Đã hoàn thành' }
    : stats.attemptCount > 0
    ? { color: 'geekblue', label: 'Đã làm' }
    : { color: 'default', label: 'Chưa làm' };

  const actionLabel = stats.inProgressAttemptId
    ? 'Tiếp tục làm'
    : stats.attemptCount > 0
    ? 'Làm lại'
    : 'Bắt đầu';
  const actionIcon = stats.inProgressAttemptId ? (
    <PlayCircleOutlined />
  ) : stats.attemptCount > 0 ? (
    <RedoOutlined />
  ) : (
    <ThunderboltOutlined />
  );
  const actionHref = stats.inProgressAttemptId
    ? `/learn/attempt/${stats.inProgressAttemptId}`
    : `/learn/attempt/start?examId=${exam.id}`;

  return (
    <Card
      hoverable
      style={{
        borderRadius: 14,
        border: '1px solid var(--learn-border)',
        height: '100%',
        background: '#ffffff',
        position: 'relative',
      }}
      styles={{ body: { padding: 16, display: 'flex', flexDirection: 'column', gap: 10 } }}
    >
      <BookmarkButton
        examId={exam.id}
        initialBookmarked={exam.isBookmarked ?? false}
        style={{ position: 'absolute', top: 8, right: 8, zIndex: 2 }}
      />
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, paddingRight: 32 }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            background: `${ACCENT}1a`,
            color: ACCENT,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            flexShrink: 0,
          }}
        >
          <ReadOutlined />
        </div>
        <Typography.Paragraph
          strong
          ellipsis={{ rows: 2 }}
          style={{ margin: 0, fontSize: 15, color: 'var(--ink-800)' }}
        >
          {exam.title}
        </Typography.Paragraph>
      </div>

      <Space size={6} wrap>
        <Tag color={statusTag.color} style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}>
          {statusTag.label}
        </Tag>
        {!avail.canStart ? (
          <Tag color="default" style={{ margin: 0, borderRadius: 999 }}>
            {avail.shortLabel}
          </Tag>
        ) : null}
        {remaining != null && remaining <= 2 && remaining > 0 ? (
          <Tag color="orange" style={{ margin: 0, borderRadius: 999 }}>
            Còn {remaining} lượt
          </Tag>
        ) : null}
        {remaining === 0 ? (
          <Tag color="red" style={{ margin: 0, borderRadius: 999 }}>
            Hết lượt
          </Tag>
        ) : null}
      </Space>

      {stats.bestPercent != null ? (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: 'var(--ink-500)',
              marginBottom: 4,
            }}
          >
            <span>Điểm tốt nhất</span>
            <span style={{ fontWeight: 700, color: 'var(--ink-800)' }}>
              {stats.bestPercent}%
            </span>
          </div>
          <Progress
            percent={stats.bestPercent}
            size="small"
            showInfo={false}
            strokeColor={
              stats.bestPercent >= 80
                ? '#10b981'
                : stats.bestPercent >= 60
                ? ACCENT
                : '#f59e0b'
            }
          />
        </div>
      ) : null}

      <Space size={10} wrap style={{ color: 'var(--ink-500)', fontSize: 12 }}>
        {exam.timeLimitMins ? (
          <span>
            <ClockCircleOutlined /> {exam.timeLimitMins} phút
          </span>
        ) : (
          <span>
            <ClockCircleOutlined /> Không giới hạn
          </span>
        )}
        <Tooltip title={deptText}>
          <span
            style={{
              maxWidth: 160,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'inline-block',
              verticalAlign: 'bottom',
            }}
          >
            <TeamOutlined /> {deptText}
          </span>
        </Tooltip>
        {exam._count?.attempts != null ? (
          <span>
            <BookOutlined /> {exam._count.attempts} lượt cộng đồng
          </span>
        ) : null}
        {stats.attemptCount > 0 ? (
          <span>
            <CheckCircleOutlined /> Bạn đã làm {stats.attemptCount} lần
          </span>
        ) : null}
      </Space>

      {/* Action — outline brand, right-aligned (media-card pattern).
          The page already has one filled primary CTA ("Tạo phiên") — every
          card here uses an outline variant so the grid doesn't shout with
          dozens of filled buttons. Hover lifts the outline to a soft fill. */}
      <div
        style={{
          marginTop: 'auto',
          paddingTop: 4,
          display: 'flex',
          justifyContent: 'flex-end',
        }}
      >
        <Link href={actionHref}>
          <Button
            disabled={!canStart && !stats.inProgressAttemptId}
            icon={actionIcon}
            style={{
              borderRadius: 8,
              color: canStart || stats.inProgressAttemptId ? ACCENT : undefined,
              borderColor: canStart || stats.inProgressAttemptId ? ACCENT : undefined,
              fontWeight: 600,
            }}
          >
            {actionLabel}
          </Button>
        </Link>
      </div>
    </Card>
  );
}

/**
 * Compact in-progress row — used inside the "Tổng quan" overview card so
 * KPI stats and resume entries share a single visual block.
 */
function ResumeInlineRow({
  attempt,
  exam,
}: {
  attempt: MyAttempt;
  exam: ExamBrief;
}) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 12,
        alignItems: 'center',
        padding: '10px 12px',
        background: '#ffffff',
        borderRadius: 10,
        border: '1px solid #fde68a',
        flexWrap: 'wrap',
      }}
    >
      <Tag
        color="gold"
        style={{ margin: 0, borderRadius: 999, fontWeight: 600, flexShrink: 0 }}
      >
        <FieldTimeOutlined /> Đang dở
      </Tag>
      <Typography.Paragraph
        strong
        ellipsis={{ rows: 1 }}
        style={{ flex: 1, margin: 0, fontSize: 14, minWidth: 160 }}
      >
        {exam.title}
      </Typography.Paragraph>
      <Typography.Text
        type="secondary"
        style={{ fontSize: 12, whiteSpace: 'nowrap' }}
      >
        {new Date(attempt.startTime).toLocaleString('vi-VN')}
      </Typography.Text>
      <Link href={`/learn/attempt/${attempt.id}`}>
        {/* Outline amber — keeps warm signal but doesn't compete with the
            page's single filled primary ("Tạo phiên"). One outline per row
            scales cleanly when there are many in-progress attempts. */}
        <Button
          size="small"
          icon={<PlayCircleOutlined />}
          style={{
            color: '#d97706',
            borderColor: '#fcd34d',
            background: '#fffbeb',
            borderRadius: 8,
            fontWeight: 600,
          }}
        >
          Tiếp tục
        </Button>
      </Link>
    </div>
  );
}

export default function PracticeHubPage() {
  const [exams, setExams] = useState<ExamBrief[]>([]);
  const [attempts, setAttempts] = useState<MyAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('recommended');
  const [deptFilter, setDeptFilter] = useState<string | undefined>();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      apiFetch<ExamBrief[]>('/exams?type=PRACTICE').catch(() => [] as ExamBrief[]),
      apiFetch<MyAttempt[]>('/attempts/me').catch(() => [] as MyAttempt[]),
    ])
      .then(([e, a]) => {
        if (cancelled) return;
        setExams(e);
        setAttempts(a);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Compute per-exam stats from user's attempt history (restricted to PRACTICE exams). */
  const statsByExam = useMemo(() => {
    const examIds = new Set(exams.map((e) => e.id));
    const map = new Map<string, ExamStats>();
    for (const a of attempts) {
      if (!examIds.has(a.examId)) continue;
      const prev =
        map.get(a.examId) ??
        ({
          attemptCount: 0,
          bestPercent: null,
          lastAttemptAt: null,
          inProgressAttemptId: null,
          completed: false,
        } as ExamStats);
      prev.attemptCount += 1;
      const pct = percentFromScore(a.totalScore);
      if (pct != null) {
        prev.bestPercent = Math.max(prev.bestPercent ?? 0, pct);
      }
      if (!prev.lastAttemptAt || a.startTime > prev.lastAttemptAt) {
        prev.lastAttemptAt = a.startTime;
      }
      if (a.status === 'IN_PROGRESS' && !prev.inProgressAttemptId) {
        prev.inProgressAttemptId = a.id;
      }
      if (a.status === 'COMPLETED') prev.completed = true;
      map.set(a.examId, prev);
    }
    return map;
  }, [exams, attempts]);

  // emptyStats giờ là module-level const (xem dưới cuối file) — RecommendedZone
  // cần dùng để fallback khi statsByExam chưa có entry cho exam vừa load.

  /** Resume section data — exams where user has an IN_PROGRESS attempt. */
  const inProgressList = useMemo(() => {
    const items: { attempt: MyAttempt; exam: ExamBrief }[] = [];
    const examById = new Map(exams.map((e) => [e.id, e]));
    for (const a of attempts) {
      if (a.status !== 'IN_PROGRESS') continue;
      const exam = examById.get(a.examId);
      if (!exam) continue;
      items.push({ attempt: a, exam });
    }
    // newest first
    items.sort(
      (x, y) =>
        new Date(y.attempt.startTime).getTime() -
        new Date(x.attempt.startTime).getTime(),
    );
    return items;
  }, [exams, attempts]);

  /** KPI values. */
  const kpi = useMemo(() => {
    const examIds = new Set(exams.map((e) => e.id));
    const practiceAttempts = attempts.filter((a) => examIds.has(a.examId));
    const completed = practiceAttempts.filter((a) => a.status === 'COMPLETED').length;
    const inProg = practiceAttempts.filter((a) => a.status === 'IN_PROGRESS').length;
    const pcts = practiceAttempts
      .map((a) => percentFromScore(a.totalScore))
      .filter((p): p is number => p != null);
    const avg =
      pcts.length > 0
        ? Math.round(pcts.reduce((s, p) => s + p, 0) / pcts.length)
        : null;
    return {
      totalExams: exams.length,
      completed,
      inProgress: inProg,
      avgPercent: avg,
    };
  }, [exams, attempts]);

  const deptOptions = useMemo(() => {
    const set = new Map<string, string>();
    for (const e of exams) {
      for (const d of e.examCourses ?? []) {
        set.set(d.course.id, d.course.name);
      }
    }
    return Array.from(set.entries()).map(([value, label]) => ({ value, label }));
  }, [exams]);

  /** Main grid filtering + sorting. */
  const visibleExams = useMemo(() => {
    let list = exams.slice();
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((e) => e.title.toLowerCase().includes(q));
    }
    if (deptFilter) {
      list = list.filter((e) =>
        (e.examCourses ?? []).some((d) => d.course.id === deptFilter),
      );
    }

    const stats = statsByExam;
    switch (sortKey) {
      case 'recommended':
        // Đang làm dở trước → chưa làm → còn lại (theo popular)
        list.sort((a, b) => {
          const sa = stats.get(a.id) ?? emptyStats;
          const sb = stats.get(b.id) ?? emptyStats;
          const rank = (s: ExamStats) =>
            s.inProgressAttemptId ? 0 : s.attemptCount === 0 ? 1 : 2;
          const d = rank(sa) - rank(sb);
          if (d !== 0) return d;
          return (b._count?.attempts ?? 0) - (a._count?.attempts ?? 0);
        });
        break;
      case 'newest':
        list.sort((a, b) => {
          const ta = a.availableFrom ? new Date(a.availableFrom).getTime() : 0;
          const tb = b.availableFrom ? new Date(b.availableFrom).getTime() : 0;
          return tb - ta;
        });
        break;
      case 'popular':
        list.sort(
          (a, b) => (b._count?.attempts ?? 0) - (a._count?.attempts ?? 0),
        );
        break;
      case 'unattempted':
        list = list.filter((e) => (stats.get(e.id)?.attemptCount ?? 0) === 0);
        break;
      case 'completed':
        list = list.filter((e) => stats.get(e.id)?.completed);
        break;
    }
    return list;
  }, [exams, search, sortKey, deptFilter, statsByExam, emptyStats]);

  /** Recommended: top 3 chưa làm, ưu tiên popular. */
  const recommended = useMemo(() => {
    const stats = statsByExam;
    return exams
      .filter((e) => (stats.get(e.id)?.attemptCount ?? 0) === 0)
      .filter((e) => formatExamAvailability(e.availableFrom, e.availableUntil).canStart)
      .sort((a, b) => (b._count?.attempts ?? 0) - (a._count?.attempts ?? 0))
      .slice(0, 3);
  }, [exams, statsByExam]);

  return (
    <PageShell>
      <PageHero
        icon={<AimOutlined />}
        eyebrow="ÔN LUYỆN"
        title="Trung tâm Ôn luyện"
        subtitle="Theo dõi tiến độ, tiếp tục bài đang làm và khám phá đề phù hợp — làm tự do, không giới hạn lượt."
        variant="accent"
        actions={
          <>
            <Link href="/learn/my-exams">
              <Button style={{ borderRadius: 8 }}>Xem đề của tôi</Button>
            </Link>
            <Link href="/learn/exams/create">
              {/* Outline amber — secondary to the page's primary "Tạo phiên" CTA. */}
              <Button
                icon={<PlusOutlined />}
                style={{
                  color: '#d97706',
                  borderColor: '#fcd34d',
                  borderRadius: 8,
                  fontWeight: 600,
                }}
              >
                Tạo đề
              </Button>
            </Link>
          </>
        }
      />

      {/* ── KPI strip — số liệu tổng quan ở trên đầu, không có heading riêng.
            Render ngay cả khi loading với placeholder "—" để tránh layout shift. */}
      <Row
        gutter={[12, 12]}
        style={{ marginBottom: 20 }}
        aria-label="Số liệu tổng quan"
      >
        <Col xs={12} md={6}>
          <StatCard
            icon={<ReadOutlined />}
            label="Đề khả dụng"
            value={loading ? '—' : kpi.totalExams}
            tone="brand"
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            icon={<CheckCircleOutlined />}
            label="Lượt hoàn thành"
            value={loading ? '—' : kpi.completed}
            tone="success"
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            icon={<FieldTimeOutlined />}
            label="Đang làm dở"
            value={loading ? '—' : kpi.inProgress}
            tone="warm"
          />
        </Col>
        <Col xs={12} md={6}>
          <StatCard
            icon={<TrophyOutlined />}
            label="Điểm trung bình"
            value={
              loading
                ? '—'
                : kpi.avgPercent != null
                ? `${kpi.avgPercent}%`
                : '—'
            }
            tone="neutral"
          />
        </Col>
      </Row>

      {/* ── Tiếp tục học — gắn ngay dưới KPI: status → actionable next step.
            Chỉ render khi đã load xong và có bài đang dở. */}
      {!loading && inProgressList.length > 0 && (
        <Card
          size="small"
          styles={{ body: { padding: 14 } }}
          style={{
            marginBottom: 20,
            borderRadius: 12,
            border: '1px solid #fde68a',
            background: 'linear-gradient(135deg, #fffbeb 0%, #ffffff 75%)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <FieldTimeOutlined style={{ color: '#d97706', fontSize: 16 }} />
            <Typography.Text strong style={{ fontSize: 14, color: '#78350f' }}>
              Tiếp tục học ({inProgressList.length})
            </Typography.Text>
          </div>
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            {inProgressList.map(({ attempt, exam }) => (
              <ResumeInlineRow key={attempt.id} attempt={attempt} exam={exam} />
            ))}
          </Space>
        </Card>
      )}

      {/* CTA grid: Phiên mới + Ôn câu sai (Đề của tôi đã chuyển lên PageHero actions)
          marginBottom: 20 để khớp khoảng cách với Space size={20} ở khối dưới — tránh đè lên KPI row */}
      <Row gutter={[12, 12]} style={{ marginBottom: 20 }}>
        <Col xs={24} md={14}>
          <Card
            style={{
              borderRadius: 18,
              border: `1px solid ${ACCENT}33`,
              background: `linear-gradient(135deg, ${ACCENT}08 0%, #fff 60%)`,
              height: '100%',
            }}
            styles={{ body: { padding: 18 } }}
          >
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 14,
                  background: `${ACCENT}1a`,
                  color: ACCENT,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 26,
                  flexShrink: 0,
                }}
              >
                <ThunderboltOutlined />
              </div>
              <div style={{ flex: 1, minWidth: 200 }}>
                <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--ink-800)' }}>
                  Phiên ôn luyện theo môn học <Tag color="processing" style={{ marginLeft: 4 }}>Mới</Tag>
                </div>
                <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
                  Chọn môn học, cấu hình độ khó. Chấm ngay từng câu + giải thích.
                </div>
              </div>
              <Link href="/learn/practice/setup">
                <Button
                  type="primary"
                  icon={<PlayCircleOutlined />}
                  style={{ background: ACCENT, borderColor: ACCENT, borderRadius: 10 }}
                >
                  Tạo phiên
                </Button>
              </Link>
            </div>
          </Card>
        </Col>
        <Col xs={24} md={10}>
          <Card
            style={{
              borderRadius: 18,
              border: '1px solid #fecaca',
              background: 'linear-gradient(135deg, #fef2f2 0%, #fff 60%)',
              height: '100%',
            }}
            styles={{ body: { padding: 18 } }}
          >
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: '#fee2e2',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                  flexShrink: 0,
                }}
              >
                🔁
              </div>
              <div style={{ flex: 1, minWidth: 140 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--ink-800)' }}>
                  Ôn câu sai <Tag color="error" style={{ marginLeft: 4 }}>Mới</Tag>
                </div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                  Spaced repetition — câu sai quay lại đến khi thuộc.
                </div>
              </div>
              <Link href="/learn/practice/review-wrong">
                {/* Outline red — secondary tile, single filled primary stays
                    on the bigger "Tạo phiên" tile to its left. */}
                <Button
                  size="small"
                  style={{
                    color: '#dc2626',
                    borderColor: '#fca5a5',
                    background: '#fef2f2',
                    borderRadius: 8,
                    fontWeight: 600,
                  }}
                >
                  Ôn lại
                </Button>
              </Link>
            </div>
          </Card>
        </Col>
      </Row>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin />
        </div>
      ) : (
        <Space direction="vertical" size={28} style={{ width: '100%' }}>
          {/* ── ZONE 2: Đề xuất CÓ LÝ DO (PC-7) ─────────────────────────────
              Replace "Recommended picks" cũ — không còn lấy "top 3 popular toàn
              hệ thống" mà gọi /practice/recommendations: mix WEAK_CHAPTER +
              UNTRIED + NEW với reason badge ngay trên card. */}
          <RecommendedZone statsByExam={statsByExam} />

          {/* ── ZONE 3: Khám phá theo DANH MỤC (PC-7) ───────────────────────
              Replace "Tất cả đề ôn luyện" flat grid — đề được nhóm vào tile
              category. User click tile → /learn/practice/c/[slug] để xem subjects
              + đề theo môn. Giải quyết vấn đề "ma trận đề" mà user phản ánh. */}
          <CategoryExploreZone />
        </Space>
      )}
    </PageShell>
  );
}

// ============================================================================
// ZONE 2 — RECOMMENDED (PC-7): Đề xuất có lý do (WEAK / UNTRIED / NEW)
// ============================================================================

const REASON_META: Record<RecommendationReason, { icon: React.ReactNode; color: string; bg: string }> = {
  WEAK_CHAPTER: { icon: <RiseOutlined />, color: '#dc2626', bg: '#fef2f2' },
  UNTRIED: { icon: <BulbOutlined />, color: '#2563eb', bg: '#eff6ff' },
  NEW: { icon: <StarOutlined />, color: '#7c3aed', bg: '#f5f3ff' },
};

function RecommendedZone({ statsByExam }: { statsByExam: Map<string, ExamStats> }) {
  const [items, setItems] = useState<RecommendationItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchPracticeRecommendations(6)
      .then((rows) => {
        if (cancelled) return;
        setItems(rows);
        setError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Không tải được đề xuất');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section>
      <Space align="center" style={{ marginBottom: 12 }}>
        <FireOutlined style={{ color: '#ef4444', fontSize: 18 }} />
        <Typography.Title level={5} style={{ margin: 0, fontSize: 16 }}>
          Đề xuất theo insight của bạn
        </Typography.Title>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Sửa điểm yếu · chưa thử · đề mới
        </Typography.Text>
      </Space>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 24 }}>
          <Spin size="small" />
        </div>
      ) : error ? (
        <Alert type="warning" showIcon message={error} style={{ borderRadius: 12 }} />
      ) : !items || items.length === 0 ? (
        <Card style={{ borderRadius: 14, border: '1px dashed var(--learn-border, #e5e7eb)' }}>
          <Typography.Text type="secondary">
            Chưa có đề xuất phù hợp. Hãy theo dõi một vài môn học để hệ thống đề xuất chính xác hơn.
          </Typography.Text>
        </Card>
      ) : (
        <Row gutter={[12, 12]}>
          {items.map((rec) => (
            <Col key={rec.exam.id} xs={24} md={12} lg={8}>
              <RecommendationCard rec={rec} stats={statsByExam.get(rec.exam.id) ?? emptyStats} />
            </Col>
          ))}
        </Row>
      )}
    </section>
  );
}

function RecommendationCard({ rec, stats }: { rec: RecommendationItem; stats: ExamStats }) {
  const meta = REASON_META[rec.reason];
  const subjectName = rec.exam.primarySubject?.name ?? 'Đề tổng hợp';
  const categoryName = rec.exam.primarySubject?.category.name ?? null;

  return (
    <Card
      hoverable
      styles={{ body: { padding: 14 } }}
      style={{ borderRadius: 14, border: '1px solid var(--learn-border, #e5e7eb)', height: '100%' }}
    >
      {/* Reason badge ngay đầu card — informational, không phải primary CTA */}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          fontSize: 11,
          fontWeight: 600,
          padding: '3px 10px',
          borderRadius: 999,
          color: meta.color,
          background: meta.bg,
          marginBottom: 10,
        }}
      >
        <span style={{ fontSize: 11 }}>{meta.icon}</span>
        {rec.reasonText}
      </div>

      <Typography.Title
        level={5}
        style={{ margin: 0, fontSize: 15, color: 'var(--ink-800, #1f2937)', lineHeight: 1.4 }}
        ellipsis={{ rows: 2 }}
      >
        {rec.exam.title}
      </Typography.Title>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8, marginBottom: 12 }}>
        <Tag style={{ fontSize: 11, margin: 0 }}>{subjectName}</Tag>
        {categoryName ? (
          <Tag style={{ fontSize: 11, margin: 0, background: '#f3f4f6', border: 'none' }}>{categoryName}</Tag>
        ) : null}
      </div>

      <Space size={12} style={{ fontSize: 12, color: 'var(--ink-500, #6b7280)' }}>
        {rec.exam.timeLimitMins ? (
          <span>
            <ClockCircleOutlined /> {rec.exam.timeLimitMins} phút
          </span>
        ) : (
          <span>Không giới hạn</span>
        )}
        <span>
          <ReadOutlined /> {rec.exam._count.examQuestions} câu
        </span>
        {stats.attemptCount > 0 ? (
          <span style={{ color: '#10b981' }}>
            <CheckCircleOutlined /> Đã làm {stats.attemptCount}
          </span>
        ) : null}
      </Space>

      <Link href={`/learn/attempt/start?examId=${rec.exam.id}`} style={{ marginTop: 12, display: 'block' }}>
        <Button type="primary" block icon={<PlayCircleOutlined />}>
          Bắt đầu
        </Button>
      </Link>
    </Card>
  );
}

// ============================================================================
// ZONE 3 — CATEGORY EXPLORE (PC-7): Tile lớn cho 12 danh mục
// ============================================================================

function CategoryExploreZone() {
  const [cats, setCats] = useState<PracticeCategoryListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchPracticeCategories()
      .then((rows) => {
        if (cancelled) return;
        setCats(rows);
        setError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Không tải được danh mục');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section>
      <Space align="center" style={{ marginBottom: 12 }}>
        <BookOutlined style={{ color: '#0891b2', fontSize: 18 }} />
        <Typography.Title level={5} style={{ margin: 0, fontSize: 16 }}>
          Khám phá theo danh mục
        </Typography.Title>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Chọn danh mục → chọn môn → đề phù hợp
        </Typography.Text>
      </Space>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 24 }}>
          <Spin size="small" />
        </div>
      ) : error ? (
        <Alert type="warning" showIcon message={error} style={{ borderRadius: 12 }} />
      ) : !cats || cats.length === 0 ? (
        <Card style={{ borderRadius: 14, border: '1px dashed var(--learn-border, #e5e7eb)' }}>
          <Typography.Text type="secondary">Chưa có danh mục nào.</Typography.Text>
        </Card>
      ) : (
        <Row gutter={[12, 12]}>
          {cats.map((cat) => (
            <Col key={cat.id} xs={24} sm={12} lg={8} xl={6}>
              <CategoryTile cat={cat} />
            </Col>
          ))}
        </Row>
      )}
    </section>
  );
}

function CategoryTile({ cat }: { cat: PracticeCategoryListItem }) {
  return (
    <Link href={`/learn/practice/c/${cat.slug}`} style={{ textDecoration: 'none' }}>
      <Card
        hoverable
        styles={{ body: { padding: 16 } }}
        style={{ borderRadius: 14, border: '1px solid var(--learn-border, #e5e7eb)', height: '100%' }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
          <BookOutlined style={{ fontSize: 22, color: '#0891b2' }} />
          {cat.followedSubjectCount > 0 ? (
            <Tag color="orange" style={{ fontSize: 11, margin: 0 }}>
              ⭐ {cat.followedSubjectCount} đang theo dõi
            </Tag>
          ) : null}
        </div>
        <Typography.Title level={5} style={{ margin: 0, fontSize: 15, color: 'var(--ink-800, #1f2937)' }}>
          {cat.name}
        </Typography.Title>
        <Space size={10} style={{ fontSize: 12, color: 'var(--ink-500, #6b7280)', marginTop: 8 }}>
          <span>
            <BookOutlined /> {cat.subjectCount} môn
          </span>
          {cat.examCount > 0 ? (
            <span>
              <ReadOutlined /> {cat.examCount} đề
            </span>
          ) : (
            <span style={{ color: 'var(--ink-400, #9ca3af)' }}>Chưa có đề</span>
          )}
        </Space>
        <div
          style={{
            marginTop: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            color: '#0891b2',
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <span>Vào danh mục</span>
          <ArrowRightOutlined />
        </div>
      </Card>
    </Link>
  );
}
