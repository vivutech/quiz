'use client';

/**
 * /learn/topics/[slug] — Topic detail (Phase C wired).
 *
 * Hero: cover image (21:8 banner), title, description, follower count,
 * follow button. Stats row: "X đề chính · Y đề liên quan · Z câu hỏi".
 * Below: "Đề chính" section + "Đề liên quan" section (cả hai đều dùng
 * shared `<ExamCard>`); "Đề liên quan" có chip phân bổ "60% liên quan".
 *
 * Endpoints:
 *   GET /topics/feed/by-slug/:slug                 → topic detail
 *   GET /topics/feed/by-slug/:slug/stats           → counter cho header
 *   GET /topics/feed/by-slug/:slug/exams?as=primary
 *   GET /topics/feed/by-slug/:slug/exams?as=related
 *
 * Backend tự áp visibility (PUBLISHED, dept scope) — FE chỉ render.
 */

import {
  ArrowLeftOutlined,
  BulbOutlined,
  FireOutlined,
  HistoryOutlined,
  PlayCircleFilled,
  RightOutlined,
  RocketOutlined,
  TeamOutlined,
  ThunderboltFilled,
  TrophyOutlined,
} from '@ant-design/icons';
import { App, Badge, Button, Empty, Skeleton, Tabs, Tag, Typography } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { NEW_EXAM_WINDOW_DAYS } from '@/lib/learn-exam';
import { emojiForTopic } from '@/lib/topic-placeholder';
import { PageShell } from '@/components/learn/shell';
import { FollowButton } from '@/components/topics/FollowButton';
import {
  ExamCard,
  type ExamCardData,
  type TopicShare,
  type UserAttemptInfo,
} from '@/components/learn/ExamCard';

const { Title, Paragraph, Text } = Typography;

type TopicDetail = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  followerCount: number;
  status: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
  category: { id: string; name: string };
  createdAt: string;
  isFollowedByMe: boolean;
};

type ExamWithShare = ExamCardData & { topicShare?: TopicShare | null };

type PaginatedExams = {
  items: ExamWithShare[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type TopicStats = {
  primaryCount: number;
  relatedCount: number;
  totalQuestions: number;
};

type AttemptBrief = {
  id: string;
  status: string;
  exam: { id: string; title: string };
};

/**
 * Phase D — Practice presets cho tab "Ôn luyện" trên topic detail.
 * Mỗi preset = một query string `?topicId=X&totalQuestions=N` đi tới
 * `/learn/practice/setup` (đã hỗ trợ sẵn 2 param này).
 *
 * Hoist module-scope để tránh re-allocate JSX icons mỗi render. Khi muốn
 * tinh chỉnh số câu hoặc thêm preset, sửa duy nhất ở đây.
 */
type PracticePreset = {
  key: string;
  icon: React.ReactNode;
  title: string;
  questions: number;
  duration: string;
  desc: string;
  tone: string;
  border: string;
  recommended?: boolean;
};

const PRACTICE_PRESETS: PracticePreset[] = [
  {
    key: 'quick',
    icon: <RocketOutlined style={{ color: '#16a34a' }} />,
    title: 'Ôn nhanh',
    questions: 5,
    duration: '~5 phút',
    desc: 'Khởi động nhanh, kiểm tra cảm giác trước khi đi sâu.',
    tone: 'rgba(22,163,74,0.10)',
    border: 'rgba(22,163,74,0.30)',
  },
  {
    key: 'standard',
    icon: <PlayCircleFilled style={{ color: '#1d8fcf' }} />,
    title: 'Ôn tiêu chuẩn',
    questions: 15,
    duration: '~15 phút',
    desc: 'Phù hợp cho buổi luyện tập hằng ngày.',
    tone: 'rgba(29,143,207,0.10)',
    border: 'rgba(29,143,207,0.30)',
    recommended: true,
  },
  {
    key: 'deep',
    icon: <ThunderboltFilled style={{ color: '#d97706' }} />,
    title: 'Ôn sâu',
    questions: 30,
    duration: '~30 phút',
    desc: 'Cover trải dài độ khó — gần như mô phỏng đề thi.',
    tone: 'rgba(217,119,6,0.10)',
    border: 'rgba(217,119,6,0.30)',
  },
];

export default function TopicDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { message } = App.useApp();
  const slug = typeof params?.slug === 'string' ? params.slug : '';

  const [topic, setTopic] = useState<TopicDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    (async () => {
      try {
        const r = await apiFetch<TopicDetail>(`/topics/feed/by-slug/${slug}`);
        if (!cancelled) setTopic(r);
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : '';
        if (msg.toLowerCase().includes('không tìm thấy') || msg.includes('404')) {
          setNotFound(true);
        } else {
          message.error(msg || 'Không tải được môn học');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, message]);

  if (loading) {
    return (
      <PageShell>
        <div style={{ marginBottom: 12 }}>
          <Link href="/learn/topics" style={{ color: '#1d8fcf', fontSize: 13 }}>
            <ArrowLeftOutlined /> Quay lại danh sách môn học
          </Link>
        </div>
        <div
          style={{
            background: '#fff',
            borderRadius: 18,
            overflow: 'hidden',
            border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
          }}
        >
          <Skeleton.Image active style={{ width: '100%', height: 220 }} />
          <div style={{ padding: 24 }}>
            <Skeleton active paragraph={{ rows: 3 }} title />
          </div>
        </div>
      </PageShell>
    );
  }

  if (notFound || !topic) {
    return (
      <PageShell>
        <div
          style={{
            background: '#fff',
            borderRadius: 14,
            padding: 48,
            textAlign: 'center',
            border: '1px dashed var(--learn-border, rgba(15,23,42,0.12))',
          }}
        >
          <Title level={4} style={{ margin: '0 0 8px' }}>
            Không tìm thấy môn học
          </Title>
          <Paragraph type="secondary" style={{ margin: 0 }}>
            Môn học có thể đã bị ẩn hoặc không tồn tại.
          </Paragraph>
          <div style={{ marginTop: 18 }}>
            <Button type="primary" onClick={() => router.push('/learn/topics')}>
              Khám phá môn học khác
            </Button>
          </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div style={{ marginBottom: 12 }}>
        <Link href="/learn/topics" style={{ color: '#1d8fcf', fontSize: 13 }}>
          <ArrowLeftOutlined /> Quay lại danh sách môn học
        </Link>
      </div>

      {/* Hero */}
      <div
        style={{
          background: '#fff',
          borderRadius: 18,
          overflow: 'hidden',
          border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
          marginBottom: 20,
        }}
      >
        {/* Cover */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '21 / 8',
            background: topic.imageUrl
              ? '#f8fafc'
              : 'linear-gradient(135deg, rgba(29,143,207,0.18) 0%, rgba(29,143,207,0.04) 100%)',
            color: '#1d8fcf',
            fontSize: 96,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {topic.imageUrl ? (
            <Image
              src={topic.imageUrl}
              alt=""
              fill
              sizes="(max-width: 768px) 100vw, 1200px"
              style={{ objectFit: 'cover' }}
              priority
            />
          ) : (
            <span aria-hidden>{emojiForTopic(topic.id)}</span>
          )}
        </div>

        {/* Body */}
        <div style={{ padding: '24px 28px 26px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Tag
              bordered={false}
              style={{
                margin: 0,
                fontSize: 11,
                padding: '2px 10px',
                background: 'rgba(15,23,42,0.04)',
                fontWeight: 600,
              }}
            >
              {topic.category.name}
            </Tag>
            {topic.status === 'HIDDEN' && (
              <Tag color="default" bordered={false} style={{ margin: 0 }}>
                Bản nháp (admin xem trước)
              </Tag>
            )}
          </div>

          <Title level={2} style={{ margin: '0 0 10px', lineHeight: 1.25 }}>
            {topic.name}
          </Title>

          {topic.description && (
            <Paragraph
              style={{
                margin: '0 0 16px',
                fontSize: 15,
                lineHeight: 1.65,
                color: 'var(--ink-700)',
                maxWidth: 800,
              }}
            >
              {topic.description}
            </Paragraph>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <Text type="secondary" style={{ fontSize: 14 }}>
              <TeamOutlined style={{ marginRight: 6 }} />
              <strong style={{ color: 'var(--ink-900)' }}>
                {topic.followerCount.toLocaleString('vi-VN')}
              </strong>{' '}
              người đang theo dõi
            </Text>
            <FollowButton
              topicId={topic.id}
              initialFollowed={topic.isFollowedByMe}
              onChange={(followed) =>
                setTopic((prev) =>
                  prev
                    ? {
                        ...prev,
                        isFollowedByMe: followed,
                        followerCount: Math.max(0, prev.followerCount + (followed ? 1 : -1)),
                      }
                    : prev,
                )
              }
            />
          </div>
        </div>
      </div>

      {/* Phase 3 (taxonomy refactor) — Các chương trong môn học */}
      <TopicChaptersSection topic={topic} />

      {/* Phase C — Đề thi của môn học (primary + related). */}
      <TopicExamsSection topic={topic} />
    </PageShell>
  );
}

// ─── Topic Chapters Section ─────────────────────────────────────────────────────
//
// Phase 3 (taxonomy refactor) — Hiển thị danh sách Chapter ACTIVE của môn này.
// Mỗi chương click vào → mở /learn/practice/setup pre-fill chương đó.

type ChapterCard = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  questionCount: number;
};

function TopicChaptersSection({ topic }: { topic: TopicDetail }) {
  const [chapters, setChapters] = useState<ChapterCard[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!topic.id) return;
    let cancelled = false;
    setLoading(true);
    apiFetch<{ items: ChapterCard[]; total: number }>(
      `/chapters?subjectId=${topic.id}&status=ACTIVE`,
    )
      .then((res) => {
        if (cancelled) return;
        setChapters(res.items);
      })
      .catch(() => {
        if (cancelled) return;
        setChapters([]);
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [topic.id]);

  // Ẩn section khi:
  // - Đang loading lần đầu → skeleton
  // - Không có chương nào → không hiển thị
  // - Chỉ có 1 chương mặc định và 0 câu → không có gì để show
  const visibleChapters = chapters.filter((c) => c.questionCount > 0);

  if (loading) {
    return (
      <section style={{ marginTop: 32 }}>
        <Skeleton active paragraph={{ rows: 3 }} />
      </section>
    );
  }

  if (visibleChapters.length === 0) return null;

  return (
    <section style={{ marginTop: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <Title level={4} style={{ margin: 0 }}>
          Các chương trong môn này
        </Title>
        <Text type="secondary" style={{ fontSize: 14 }}>
          {visibleChapters.length} chương · {visibleChapters.reduce((s, c) => s + c.questionCount, 0).toLocaleString('vi-VN')} câu hỏi
        </Text>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: 12,
        }}
      >
        {visibleChapters.map((c) => (
          <Link
            key={c.id}
            href={`/learn/practice/setup?topicId=${topic.id}&chapterId=${c.id}`}
            style={{
              display: 'block',
              padding: '14px 16px',
              border: '1px solid rgba(0, 0, 0, 0.08)',
              borderRadius: 12,
              background: '#fff',
              transition: 'all 0.18s ease',
              textDecoration: 'none',
            }}
            className="chapter-card"
            onMouseEnter={(e) => {
              const el = e.currentTarget;
              el.style.borderColor = '#1d8fcf';
              el.style.boxShadow = '0 4px 16px rgba(29, 143, 207, 0.15)';
              el.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget;
              el.style.borderColor = 'rgba(0, 0, 0, 0.08)';
              el.style.boxShadow = 'none';
              el.style.transform = 'none';
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <code
                style={{
                  background: c.isDefault ? '#f5f5f5' : 'rgba(29, 143, 207, 0.1)',
                  color: c.isDefault ? '#999' : '#1d8fcf',
                  padding: '2px 8px',
                  borderRadius: 6,
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                {c.code}
              </code>
              <Text strong style={{ fontSize: 12, color: '#666' }}>
                {c.questionCount} câu
              </Text>
            </div>
            <Text strong style={{ fontSize: 15, color: 'rgba(0, 0, 0, 0.88)', display: 'block', marginBottom: 4 }}>
              {c.name}
            </Text>
            {c.description && (
              <Text type="secondary" style={{ fontSize: 12.5, display: 'block' }} ellipsis={{ tooltip: c.description }}>
                {c.description}
              </Text>
            )}
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 4, color: '#1d8fcf', fontSize: 12, fontWeight: 500 }}>
              <PlayCircleFilled />
              <span>Ôn tập chương này</span>
              <RightOutlined style={{ fontSize: 10 }} />
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ─── Topic Exams Section ────────────────────────────────────────────────────────
//
// Tách thành component riêng để useEffect/useState của nó không lẫn vào
// hooks chính của TopicDetailPage. Cũng làm code page chính ngắn hơn.

function TopicExamsSection({ topic }: { topic: TopicDetail }) {
  const { message } = App.useApp();

  const [stats, setStats] = useState<TopicStats | null>(null);
  const [primary, setPrimary] = useState<PaginatedExams | null>(null);
  const [related, setRelated] = useState<PaginatedExams | null>(null);
  const [attempts, setAttempts] = useState<AttemptBrief[]>([]);
  const [loading, setLoading] = useState(true);

  const slug = topic.slug;

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [s, p, r, a] = await Promise.all([
          apiFetch<TopicStats>(`/topics/feed/by-slug/${slug}/stats`),
          apiFetch<PaginatedExams>(
            `/topics/feed/by-slug/${slug}/exams?as=primary&pageSize=50`,
          ),
          apiFetch<PaginatedExams>(
            `/topics/feed/by-slug/${slug}/exams?as=related&pageSize=50`,
          ),
          apiFetch<AttemptBrief[]>('/attempts/me').catch(() => [] as AttemptBrief[]),
        ]);
        if (cancelled) return;
        setStats(s);
        setPrimary(p);
        setRelated(r);
        setAttempts(Array.isArray(a) ? a : []);
      } catch (e) {
        if (!cancelled) {
          message.error(
            e instanceof Error ? e.message : 'Không tải được đề thi của môn học',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, message]);

  // Build examId → user attempt map (drives "Tiếp tục/Làm lại" CTA + hint)
  const examAttemptMap = useMemo(() => {
    const m = new Map<string, UserAttemptInfo>();
    for (const a of attempts) {
      const cur = m.get(a.exam.id) ?? { completed: 0, inProgress: false };
      if (a.status === 'COMPLETED') cur.completed += 1;
      if (a.status === 'IN_PROGRESS') cur.inProgress = true;
      m.set(a.exam.id, cur);
    }
    return m;
  }, [attempts]);

  // examIds đề mới (created within window) — flag badge "Mới" trong card
  const newExamIds = useMemo(() => {
    const cutoff = Date.now() - NEW_EXAM_WINDOW_DAYS * 86_400_000;
    const ids = new Set<string>();
    const all = [
      ...(primary?.items ?? []),
      ...(related?.items ?? []),
    ];
    for (const e of all) {
      if (e.createdAt && new Date(e.createdAt).getTime() >= cutoff) {
        ids.add(e.id);
      }
    }
    return ids;
  }, [primary, related]);

  const primaryItems = primary?.items ?? [];
  const relatedItems = related?.items ?? [];
  const hasPrimary = primaryItems.length > 0;
  const hasRelated = relatedItems.length > 0;

  // Auto-select tab đầu tiên có nội dung. "practice" luôn available nên fallback.
  // useState init một lần dựa trên load đầu — không tự đổi khi user đã chọn tab khác.
  const [activeTab, setActiveTab] = useState<string>('primary');
  const [tabInitialized, setTabInitialized] = useState(false);

  useEffect(() => {
    if (loading || tabInitialized) return;
    const next = hasPrimary
      ? 'primary'
      : hasRelated
        ? 'related'
        : 'practice';
    setActiveTab(next);
    setTabInitialized(true);
  }, [loading, hasPrimary, hasRelated, tabInitialized]);

  if (loading) {
    return (
      <div
        style={{
          background: '#fff',
          borderRadius: 14,
          padding: 24,
          border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
        }}
      >
        <Skeleton active paragraph={{ rows: 4 }} title />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Stats row — header counter cho discovery */}
      {stats && (stats.primaryCount > 0 || stats.relatedCount > 0 || stats.totalQuestions > 0) && (
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
            background: '#fff',
            borderRadius: 14,
            padding: '14px 18px',
            border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
          }}
        >
          <StatChip
            icon={<BulbOutlined style={{ color: '#1d8fcf' }} />}
            label="Đề chính"
            value={stats.primaryCount}
          />
          <StatChip
            icon={<FireOutlined style={{ color: '#f59e0b' }} />}
            label="Đề liên quan"
            value={stats.relatedCount}
          />
          <StatChip
            icon={<TrophyOutlined style={{ color: '#16a34a' }} />}
            label="Câu hỏi"
            value={stats.totalQuestions}
          />
        </div>
      )}

      {/* ── Tabs: 3 mục — đề chính / đề liên quan / ôn luyện ─────────
          Tab "primary" và "related" disabled khi rỗng (giữ trong nav để user
          biết "có 2 nhóm tồn tại" thay vì hide hẳn — discoverability tốt hơn).
          Tab "practice" luôn enabled — dù không có đề nào, học viên vẫn ôn được. */}
      <Tabs
        activeKey={activeTab}
        onChange={setActiveTab}
        size="large"
        tabBarStyle={{ marginBottom: 0 }}
        style={{ background: '#fff', borderRadius: 14, padding: '4px 14px 14px', border: '1px solid var(--learn-border, rgba(15,23,42,0.08))' }}
        items={[
          {
            key: 'primary',
            disabled: !hasPrimary,
            label: (
              <TabLabel
                icon={<BulbOutlined />}
                title="Đề chính"
                count={primaryItems.length}
                muted={!hasPrimary}
              />
            ),
            children: (
              <ExamGrid
                emptyHint="Môn học này chưa có đề nào với primary là môn học này. Xem mục 'Đề liên quan' hoặc tạo phiên ôn luyện."
                items={primaryItems}
                topic={topic}
                attemptMap={examAttemptMap}
                newIds={newExamIds}
                subtitle={`${primaryItems.length} đề thi có môn học chính là "${topic.name}"`}
              />
            ),
          },
          {
            key: 'related',
            disabled: !hasRelated,
            label: (
              <TabLabel
                icon={<ThunderboltFilled />}
                title="Đề liên quan"
                count={relatedItems.length}
                muted={!hasRelated}
              />
            ),
            // User-facing copy hard-codes "≥ 25%" để khớp với
            // RELATED_THRESHOLD_PCT ở backend (`exams.service.ts`).
            // Khi backend thay đổi ngưỡng, sửa cả 2 chỗ.
            children: (
              <ExamGrid
                emptyHint="Chưa có đề tổng hợp nào chứa ≥ 25% câu của môn học này."
                items={relatedItems}
                topic={topic}
                attemptMap={examAttemptMap}
                newIds={newExamIds}
                subtitle="Đề tổng hợp có nội dung của môn học này (chiếm ≥ 25% số câu) — có chip phần trăm trên từng card."
              />
            ),
          },
          {
            key: 'practice',
            label: (
              <TabLabel
                icon={<PlayCircleFilled />}
                title="Ôn luyện"
              />
            ),
            children: <PracticeTab topic={topic} hasQuestions={Boolean(stats && stats.totalQuestions > 0)} />,
          },
        ]}
      />
    </div>
  );
}

// ─── small helper components ────────────────────────────────────────────────────

function StatChip({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 14px',
        borderRadius: 999,
        background: 'rgba(15,23,42,0.04)',
        fontSize: 13,
      }}
    >
      {icon}
      <span style={{ color: 'var(--ink-700)' }}>{label}</span>
      <strong style={{ color: 'var(--ink-900)', fontVariantNumeric: 'tabular-nums' }}>
        {value.toLocaleString('vi-VN')}
      </strong>
    </div>
  );
}

/**
 * Tab label — icon + title + Badge với count.
 * Badge ẩn khi count undefined (vd tab "Ôn luyện" không có số) hoặc 0
 * (tab disabled — không cần show "0").
 */
function TabLabel({
  icon,
  title,
  count,
  muted,
}: {
  icon: React.ReactNode;
  title: string;
  count?: number;
  muted?: boolean;
}) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        opacity: muted ? 0.55 : 1,
      }}
    >
      {icon}
      <span>{title}</span>
      {typeof count === 'number' && count > 0 && (
        <Badge
          count={count}
          style={{
            backgroundColor: muted ? 'rgba(15,23,42,0.18)' : '#1d8fcf',
            color: '#fff',
            fontSize: 11,
            minWidth: 18,
            height: 18,
            lineHeight: '18px',
            padding: '0 6px',
            boxShadow: 'none',
          }}
        />
      )}
    </span>
  );
}

/**
 * Tab content — grid of ExamCards + subtitle. Show empty hint khi list rỗng
 * (chỉ xảy ra khi tab disabled bị bypass; defensive).
 */
function ExamGrid({
  items,
  topic,
  attemptMap,
  newIds,
  subtitle,
  emptyHint,
}: {
  items: ExamWithShare[];
  topic: TopicDetail;
  attemptMap: Map<string, UserAttemptInfo>;
  newIds: Set<string>;
  subtitle: string;
  emptyHint: string;
}) {
  if (items.length === 0) {
    return (
      <div style={{ padding: '32px 0', textAlign: 'center' }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Text type="secondary" style={{ fontSize: 13 }}>
              {emptyHint}
            </Text>
          }
        />
        <div style={{ marginTop: 16 }}>
          <Link href={`/learn/practice/setup?topicId=${topic.id}`}>
            <Button type="primary">Tạo phiên ôn luyện ngay</Button>
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div style={{ paddingTop: 16 }}>
      <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 14 }}>
        {subtitle}
      </Text>
      <div className="mxGrid">
        {items.map((e) => (
          <ExamCard
            key={e.id}
            exam={e}
            userAttempt={attemptMap.get(e.id) ?? null}
            isNew={newIds.has(e.id)}
            topicShare={e.topicShare}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Phase D — Tab "Ôn luyện": 3 quick-start preset (5 / 15 / 30 câu) + một
 * link "Tuỳ chỉnh chi tiết" sang setup page để admin sâu hơn (chọn độ khó,
 * shuffle, v.v.).
 *
 * "Ôn nhanh" (key='quick') dùng one-tap direct-start: bấm → gọi API tạo
 * phiên ngay → redirect /practice/session/:id. Không qua setup page.
 * Hai preset còn lại vẫn đi qua setup để user có thể tinh chỉnh.
 */
function PracticeTab({
  topic,
  hasQuestions,
}: {
  topic: TopicDetail;
  hasQuestions: boolean;
}) {
  const router = useRouter();
  const { message } = App.useApp();
  const [startingKey, setStartingKey] = useState<string | null>(null);

  const handleQuickStart = async (p: PracticePreset) => {
    if (!hasQuestions || startingKey) return;
    setStartingKey(p.key);
    try {
      const session = await apiFetch<{ id: string }>('/practice/sessions/by-topic', {
        method: 'POST',
        body: JSON.stringify({
          topicIds: [topic.id],
          totalQuestions: p.questions,
          revealAnswers: true,
        }),
      });
      router.push(`/learn/practice/session/${session.id}`);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không thể tạo phiên ôn luyện');
      setStartingKey(null);
    }
  };

  return (
    <div style={{ paddingTop: 16 }}>
      {!hasQuestions && (
        <div
          style={{
            background: 'rgba(245,158,11,0.08)',
            border: '1px solid rgba(245,158,11,0.25)',
            borderRadius: 10,
            padding: '10px 14px',
            marginBottom: 18,
            fontSize: 13,
            color: '#92400e',
          }}
        >
          ⚠ Môn học này chưa có câu hỏi nào trong hệ thống. Vui lòng quay lại sau khi
          ngân hàng câu hỏi được bổ sung — hoặc thử ôn luyện tổng hợp ở các môn học khác.
        </div>
      )}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: 14,
        }}
      >
        {PRACTICE_PRESETS.map((p) => {
          const isQuick = p.key === 'quick';
          const isLoading = startingKey === p.key;
          const disabled = !hasQuestions || (startingKey !== null && !isLoading);
          const cardContent = (
            <div
              className="topicPracticeCard"
              style={{
                position: 'relative',
                background: '#fff',
                borderRadius: 14,
                padding: 18,
                border: `1px solid ${p.border}`,
                transition: 'transform 180ms ease, box-shadow 180ms ease',
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                cursor: disabled ? 'default' : 'pointer',
                opacity: disabled ? 0.5 : 1,
              }}
            >
              {p.recommended && (
                <Tag
                  color="blue"
                  style={{
                    position: 'absolute',
                    top: 12,
                    right: 12,
                    margin: 0,
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 0.4,
                  }}
                >
                  ĐỀ XUẤT
                </Tag>
              )}
              {isQuick && (
                <Tag
                  color="green"
                  style={{
                    position: 'absolute',
                    top: 12,
                    right: 12,
                    margin: 0,
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: 0.4,
                  }}
                >
                  1 CHẠM
                </Tag>
              )}
              <div
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 12,
                  background: p.tone,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 22,
                }}
              >
                {p.icon}
              </div>
              <div>
                <Text strong style={{ fontSize: 16, color: 'var(--ink-900)', display: 'block' }}>
                  {p.title}
                </Text>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  {p.questions} câu · {p.duration}
                </Text>
              </div>
              <Paragraph
                type="secondary"
                style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}
              >
                {p.desc}
              </Paragraph>
              <div
                style={{
                  marginTop: 'auto',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  color: isQuick ? '#16a34a' : '#1d8fcf',
                  fontSize: 13,
                  fontWeight: 600,
                  paddingTop: 4,
                }}
              >
                {isLoading ? (
                  <>
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        border: '2px solid currentColor',
                        borderTopColor: 'transparent',
                        borderRadius: '50%',
                        display: 'inline-block',
                        animation: 'spin 0.6s linear infinite',
                      }}
                    />
                    Đang tạo phiên…
                  </>
                ) : isQuick ? (
                  <>Bắt đầu ngay ⚡</>
                ) : (
                  <>Bắt đầu <RightOutlined style={{ fontSize: 10 }} /></>
                )}
              </div>
            </div>
          );

          // "Ôn nhanh" → one-tap direct start (no setup page)
          if (isQuick) {
            return (
              <div
                key={p.key}
                role="button"
                tabIndex={disabled ? -1 : 0}
                onClick={() => { if (!disabled) void handleQuickStart(p); }}
                onKeyDown={(e) => {
                  if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    void handleQuickStart(p);
                  }
                }}
                style={{ textDecoration: 'none', outline: 'none' }}
              >
                {cardContent}
              </div>
            );
          }

          // "Ôn tiêu chuẩn" + "Ôn sâu" → qua setup page để tinh chỉnh
          return (
            <Link
              key={p.key}
              href={
                hasQuestions
                  ? `/learn/practice/setup?topicId=${topic.id}&totalQuestions=${p.questions}`
                  : '#'
              }
              style={{
                textDecoration: 'none',
                pointerEvents: hasQuestions ? 'auto' : 'none',
              }}
              aria-disabled={!hasQuestions}
            >
              {cardContent}
            </Link>
          );
        })}
      </div>

      {/* Custom + spaced repetition links */}
      <div
        style={{
          display: 'flex',
          gap: 18,
          marginTop: 22,
          paddingTop: 18,
          borderTop: '1px dashed var(--learn-border, rgba(15,23,42,0.10))',
          flexWrap: 'wrap',
        }}
      >
        <Link
          href={`/learn/practice/setup?topicId=${topic.id}`}
          style={{ color: '#1d8fcf', fontSize: 13, fontWeight: 500 }}
        >
          ⚙ Tuỳ chỉnh chi tiết (số câu, độ khó, shuffle…)
        </Link>
        <Link
          href="/learn/practice"
          style={{ color: 'var(--ink-700)', fontSize: 13 }}
        >
          <HistoryOutlined /> Xem các phiên ôn luyện đã tạo
        </Link>
      </div>

      <style jsx>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
        .topicPracticeCard:hover {
          transform: translateY(-2px);
          box-shadow: 0 6px 20px rgba(15, 23, 42, 0.08);
        }
      `}</style>
    </div>
  );
}
