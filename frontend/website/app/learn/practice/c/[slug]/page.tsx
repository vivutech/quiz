'use client';

/**
 * /learn/practice/c/[slug] — Trang duyệt theo Danh mục (PC-8).
 *
 * Gọi GET /practice/categories/:slug để lấy category meta + danh sách subject
 * với mastery/weakChapter/isFollowed/examCount.
 *
 * Filter chips ở MVP:
 *   - "⭐ Đang theo dõi" (toggle: chỉ subject user follow)
 *   - "Chưa thử"        (toggle: subject mastery = 0 hoặc chưa có data)
 *   - "Có đề"           (toggle: subject có examCount > 0)
 *
 * Sort: Mới (theo name A-Z), Đông follower (theo followerCount desc)
 *
 * Click subject card → /learn/practice/s/[slug] (Phase 2). MVP em link tới
 * /learn/topics/[slug] (đã tồn tại) để có lối đi tạm.
 */

import {
  ArrowLeftOutlined,
  BookOutlined,
  FireOutlined,
  PlayCircleOutlined,
  ReadOutlined,
  RiseOutlined,
  StarFilled,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Row,
  Segmented,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { PageHero, PageShell } from '@/components/learn/shell';
import {
  fetchPracticeCategoryDetail,
  type PracticeCategoryDetail,
  type PracticeCategorySubjectItem,
} from '@/lib/practice-browse';

type FilterKey = 'followed' | 'untried' | 'hasExam';
type SortKey = 'name' | 'popular' | 'mastery-high' | 'mastery-low';

export default function CategoryDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';
  const [detail, setDetail] = useState<PracticeCategoryDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeFilters, setActiveFilters] = useState<Set<FilterKey>>(new Set());
  const [sort, setSort] = useState<SortKey>('name');

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    fetchPracticeCategoryDetail(slug)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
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
  }, [slug]);

  const visibleSubjects = useMemo(() => {
    if (!detail) return [] as PracticeCategorySubjectItem[];
    let rows = [...detail.subjects];
    if (activeFilters.has('followed')) rows = rows.filter((s) => s.isFollowed);
    if (activeFilters.has('untried')) rows = rows.filter((s) => s.mastery === 0);
    if (activeFilters.has('hasExam')) rows = rows.filter((s) => s.examCount > 0);
    switch (sort) {
      case 'name':
        rows.sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        break;
      case 'popular':
        rows.sort((a, b) => b.followerCount - a.followerCount);
        break;
      case 'mastery-high':
        rows.sort((a, b) => b.mastery - a.mastery);
        break;
      case 'mastery-low':
        rows.sort((a, b) => a.mastery - b.mastery);
        break;
    }
    return rows;
  }, [detail, activeFilters, sort]);

  const toggleFilter = (key: FilterKey) => {
    setActiveFilters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  if (loading) {
    return (
      <PageShell>
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin />
        </div>
      </PageShell>
    );
  }
  if (error) {
    return (
      <PageShell>
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ borderRadius: 12, marginTop: 16 }}
          action={
            <Link href="/learn/practice">
              <Button size="small">Quay lại</Button>
            </Link>
          }
        />
      </PageShell>
    );
  }
  if (!detail) return null;

  const totalSubjects = detail.subjects.length;
  const totalExams = detail.subjects.reduce((acc, s) => acc + s.examCount, 0);
  const totalFollowed = detail.subjects.filter((s) => s.isFollowed).length;

  return (
    <PageShell>
      <PageHero
        eyebrow="DANH MỤC"
        title={detail.name}
        subtitle={`${totalSubjects} môn học · ${totalExams} đề ôn luyện${totalFollowed > 0 ? ` · Bạn đang theo dõi ${totalFollowed} môn` : ''}`}
        icon={<BookOutlined style={{ fontSize: 22 }} />}
        back={{ href: '/learn/practice', label: 'Ôn luyện' }}
        actions={
          <Link href="/learn/practice">
            <Button icon={<ArrowLeftOutlined />}>Tất cả danh mục</Button>
          </Link>
        }
      />

      {/* Filter chips */}
      <div
        style={{
          display: 'flex',
          gap: 8,
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: 12,
        }}
      >
        <FilterChip
          label="⭐ Đang theo dõi"
          active={activeFilters.has('followed')}
          onClick={() => toggleFilter('followed')}
          disabled={totalFollowed === 0}
        />
        <FilterChip
          label="Chưa thử"
          active={activeFilters.has('untried')}
          onClick={() => toggleFilter('untried')}
        />
        <FilterChip
          label="Có đề ôn luyện"
          active={activeFilters.has('hasExam')}
          onClick={() => toggleFilter('hasExam')}
        />
        <div style={{ flex: 1 }} />
        <Segmented
          value={sort}
          onChange={(v) => setSort(v as SortKey)}
          options={[
            { label: 'A-Z', value: 'name' },
            { label: 'Đông follower', value: 'popular' },
            { label: 'Mastery cao', value: 'mastery-high' },
            { label: 'Mastery thấp', value: 'mastery-low' },
          ]}
        />
      </div>

      {visibleSubjects.length === 0 ? (
        <Card style={{ borderRadius: 14, border: '1px dashed var(--learn-border, #e5e7eb)' }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              totalSubjects === 0
                ? 'Danh mục này chưa có môn học nào.'
                : 'Không có môn nào khớp bộ lọc hiện tại.'
            }
          />
        </Card>
      ) : (
        <Row gutter={[12, 12]}>
          {visibleSubjects.map((s) => (
            <Col key={s.id} xs={24} sm={12} lg={8}>
              <SubjectCard subject={s} />
            </Col>
          ))}
        </Row>
      )}
    </PageShell>
  );
}

function FilterChip({
  label,
  active,
  onClick,
  disabled,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{
        padding: '5px 12px',
        borderRadius: 999,
        border: active ? '1px solid #2563eb' : '1px solid #e5e7eb',
        background: active ? '#eff6ff' : '#fff',
        color: active ? '#1d4ed8' : disabled ? '#9ca3af' : '#374151',
        fontSize: 13,
        fontWeight: active ? 600 : 500,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1,
        transition: 'all 0.15s',
      }}
    >
      {label}
    </button>
  );
}

function SubjectCard({ subject }: { subject: PracticeCategorySubjectItem }) {
  // FIX-4b: route sang /learn/topics/[slug] — trang đã có sẵn với layout đẹp
  // (hero + chapter cards + tabs Đề chính/Đề liên quan/Ôn luyện + 3 preset CTA).
  // Trang `/learn/practice/s/[slug]` redirect về đây để giữ URL backward-compat.
  const href = subject.slug ? `/learn/topics/${subject.slug}` : '#';
  const masteryColor =
    subject.mastery >= 70 ? '#10b981' : subject.mastery >= 40 ? '#f59e0b' : '#ef4444';

  return (
    <Card
      hoverable
      styles={{ body: { padding: 16 } }}
      style={{ borderRadius: 14, border: '1px solid var(--learn-border, #e5e7eb)', height: '100%' }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <div
          style={{
            width: 40,
            height: 40,
            flexShrink: 0,
            borderRadius: 10,
            background: '#eff6ff',
            color: '#2563eb',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
          }}
        >
          <BookOutlined />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Typography.Title
            level={5}
            style={{ margin: 0, fontSize: 15, color: 'var(--ink-800, #1f2937)' }}
            ellipsis={{ rows: 2 }}
          >
            {subject.name}
          </Typography.Title>
          {subject.code ? (
            <Typography.Text style={{ fontSize: 11, color: 'var(--ink-400, #9ca3af)' }}>
              {subject.code}
            </Typography.Text>
          ) : null}
        </div>
        {subject.isFollowed ? (
          <StarFilled style={{ color: '#f59e0b', fontSize: 14 }} title="Đang theo dõi" />
        ) : null}
      </div>

      {/* Mastery bar — chỉ hiện khi có data (mastery > 0) */}
      {subject.mastery > 0 ? (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <Typography.Text style={{ fontSize: 11, color: 'var(--ink-500, #6b7280)' }}>
              Tiến độ
            </Typography.Text>
            <Typography.Text style={{ fontSize: 11, fontWeight: 600, color: masteryColor }}>
              {subject.mastery}%
            </Typography.Text>
          </div>
          <div
            style={{
              height: 6,
              background: '#f3f4f6',
              borderRadius: 999,
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${Math.min(100, Math.max(0, subject.mastery))}%`,
                height: '100%',
                background: masteryColor,
                transition: 'width 0.3s',
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Weak chapter hint */}
      {subject.weakChapterCode ? (
        <div
          style={{
            marginTop: 10,
            padding: '6px 10px',
            background: '#fef2f2',
            borderRadius: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: '#dc2626',
          }}
        >
          <RiseOutlined style={{ fontSize: 11 }} />
          Yếu nhất: <strong>{subject.weakChapterCode}</strong>
        </div>
      ) : null}

      <Space size={10} style={{ fontSize: 12, color: 'var(--ink-500, #6b7280)', marginTop: 12 }}>
        <span>
          <BookOutlined /> {subject.chapterCount} chương
        </span>
        {subject.examCount > 0 ? (
          <span>
            <ReadOutlined /> {subject.examCount} đề
          </span>
        ) : (
          <Tag style={{ fontSize: 11, margin: 0 }}>Chưa có đề</Tag>
        )}
        {subject.followerCount > 0 ? (
          <span>
            <FireOutlined /> {subject.followerCount}
          </span>
        ) : null}
      </Space>

      <Link href={href} style={{ display: 'block', marginTop: 12 }}>
        <Button block icon={<PlayCircleOutlined />}>
          Vào môn
        </Button>
      </Link>
    </Card>
  );
}
