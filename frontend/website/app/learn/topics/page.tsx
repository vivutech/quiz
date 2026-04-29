'use client';

/**
 * /learn/topics — Explore all topics. Different from the onboarding picker:
 *
 *   - Each topic card is a LINK to /learn/topics/[slug] (not a checkbox)
 *   - FollowButton is inline on each card (single-action, not bulk)
 *   - Filters: search, category chips, segmented "Đã follow / Tất cả"
 *   - Sort: popular (default), newest, name
 *
 * Uses the same data shape as the onboarding picker (TopicForPicker) but a
 * different presentation, so we render with a custom <ExploreCard> instead
 * of <TopicGridPicker>.
 */

import { BulbOutlined, FireOutlined, SortAscendingOutlined } from '@ant-design/icons';
import { Empty, Input, Segmented, Select, Skeleton, Tag, Typography } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHero, PageShell } from '@/components/learn/shell';
import { FollowButton } from '@/components/topics/FollowButton';
import type { TopicForPicker } from '@/components/topics/TopicGridPicker';

const { Text } = Typography;

type ListResponse = {
  items: (TopicForPicker & { isFollowedByMe?: boolean })[];
  total: number;
};

type SortKey = 'popular' | 'newest' | 'name';

const PLACEHOLDER_EMOJIS = ['📚', '💡', '🎯', '🧠', '⚖️', '📊', '💻', '📝', '🔬', '🌐', '🎨', '🏛️'];

function emojiForTopic(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PLACEHOLDER_EMOJIS[h % PLACEHOLDER_EMOJIS.length];
}

export default function ExploreTopicsPage() {
  const [topics, setTopics] = useState<ListResponse['items']>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState<string | 'all'>('all');
  const [followedOnly, setFollowedOnly] = useState<'all' | 'followed'>('all');
  const [sort, setSort] = useState<SortKey>('popular');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const params = new URLSearchParams({
        pageSize: '200',
        sort,
      });
      if (followedOnly === 'followed') params.set('followedByMe', 'true');
      try {
        const r = await apiFetch<ListResponse>(`/topics/feed?${params.toString()}`);
        if (!cancelled) setTopics(r.items);
      } catch {
        if (!cancelled) setTopics([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sort, followedOnly]);

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of topics) map.set(t.category.id, t.category.name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [topics]);

  const visibleTopics = useMemo(() => {
    let list = topics;
    if (activeCat !== 'all') list = list.filter((t) => t.category.id === activeCat);
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          (t.description ?? '').toLowerCase().includes(q),
      );
    }
    return list;
  }, [topics, search, activeCat]);

  /**
   * Local mirror of follow state so optimistic updates from FollowButton
   * propagate back to followerCount + reorder if user is on "followed" tab.
   */
  const onFollowChange = useCallback((topicId: string, followed: boolean) => {
    setTopics((prev) =>
      prev.map((t) =>
        t.id === topicId
          ? {
              ...t,
              isFollowedByMe: followed,
              followerCount: Math.max(0, t.followerCount + (followed ? 1 : -1)),
            }
          : t,
      ),
    );
  }, []);

  return (
    <PageShell>
      <PageHero
        icon={<BulbOutlined />}
        eyebrow="CHỦ ĐỀ"
        title="Khám phá chủ đề"
        subtitle="Tìm chủ đề bạn quan tâm — theo dõi để nhận đề thi và gợi ý ôn luyện phù hợp."
        variant="accent"
      />

      {/* Filter bar */}
      <div
        style={{
          display: 'flex',
          gap: 12,
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <Input.Search
          allowClear
          placeholder="Tìm chủ đề..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ maxWidth: 320, flex: '1 1 240px' }}
        />
        <Segmented
          value={followedOnly}
          onChange={(v) => setFollowedOnly(v as 'all' | 'followed')}
          options={[
            { label: 'Tất cả', value: 'all' },
            { label: <span><FireOutlined /> Đang theo dõi</span>, value: 'followed' },
          ]}
        />
        <Select
          value={sort}
          onChange={(v) => setSort(v)}
          suffixIcon={<SortAscendingOutlined />}
          style={{ minWidth: 160 }}
          options={[
            { label: 'Phổ biến', value: 'popular' },
            { label: 'Mới nhất', value: 'newest' },
            { label: 'Tên A→Z', value: 'name' },
          ]}
        />
      </div>

      {/* Category chips (only render after first load) */}
      {!loading && categories.length > 1 && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18 }}>
          <CategoryChip
            active={activeCat === 'all'}
            onClick={() => setActiveCat('all')}
            label="Tất cả"
            count={topics.length}
          />
          {categories.map((c) => (
            <CategoryChip
              key={c.id}
              active={activeCat === c.id}
              onClick={() => setActiveCat(c.id)}
              label={c.name}
              count={topics.filter((t) => t.category.id === c.id).length}
            />
          ))}
        </div>
      )}

      {loading ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 14,
          }}
        >
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              style={{
                background: '#fff',
                border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
                borderRadius: 14,
                padding: 16,
              }}
            >
              <Skeleton.Image active style={{ width: 64, height: 64, borderRadius: 12 }} />
              <Skeleton active paragraph={{ rows: 2 }} title style={{ marginTop: 12 }} />
            </div>
          ))}
        </div>
      ) : visibleTopics.length === 0 ? (
        <div
          style={{
            background: '#fff',
            borderRadius: 14,
            padding: '48px 16px',
            border: '1px dashed var(--learn-border, rgba(15,23,42,0.12))',
          }}
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Text type="secondary">
                {search.trim()
                  ? `Không tìm thấy chủ đề khớp với "${search}"`
                  : followedOnly === 'followed'
                    ? 'Bạn chưa theo dõi chủ đề nào'
                    : 'Chưa có chủ đề nào'}
              </Text>
            }
          />
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 14,
          }}
        >
          {visibleTopics.map((t) => (
            <ExploreCard key={t.id} topic={t} onFollowChange={onFollowChange} />
          ))}
        </div>
      )}
    </PageShell>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────

function CategoryChip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        cursor: 'pointer',
        border: `1px solid ${active ? '#1d8fcf' : 'rgba(15,23,42,0.10)'}`,
        background: active ? 'rgba(29,143,207,0.10)' : '#fff',
        color: active ? '#1d8fcf' : 'var(--ink-700)',
        borderRadius: 999,
        padding: '6px 14px',
        fontSize: 13,
        fontWeight: active ? 600 : 500,
        transition: 'all 160ms ease',
      }}
    >
      {label}
      <span style={{ marginLeft: 6, fontSize: 11, opacity: 0.7 }}>{count}</span>
    </button>
  );
}

function ExploreCard({
  topic,
  onFollowChange,
}: {
  topic: TopicForPicker & { isFollowedByMe?: boolean };
  onFollowChange: (topicId: string, followed: boolean) => void;
}) {
  return (
    <Link
      href={topic.slug ? `/learn/topics/${topic.slug}` : '#'}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        padding: 16,
        background: '#fff',
        border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
        borderRadius: 14,
        textDecoration: 'none',
        color: 'inherit',
        transition: 'border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'rgba(29,143,207,0.30)';
        e.currentTarget.style.boxShadow = '0 8px 22px rgba(15,23,42,0.08)';
        e.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--learn-border, rgba(15,23,42,0.08))';
        e.currentTarget.style.boxShadow = 'none';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
    >
      {/* Cover */}
      <div
        style={{
          width: '100%',
          aspectRatio: '16 / 9',
          borderRadius: 10,
          background: topic.imageUrl
            ? '#f8fafc'
            : 'linear-gradient(135deg, rgba(29,143,207,0.14) 0%, rgba(29,143,207,0.04) 100%)',
          color: '#1d8fcf',
          fontSize: 56,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {topic.imageUrl ? (
          <Image
            src={topic.imageUrl}
            alt=""
            fill
            sizes="(max-width: 640px) 100vw, 280px"
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <span aria-hidden>{emojiForTopic(topic.id)}</span>
        )}
      </div>

      {/* Title + desc */}
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 16,
            fontWeight: 600,
            color: 'var(--ink-900)',
            lineHeight: 1.35,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {topic.name}
        </div>
        {topic.description && (
          <div
            style={{
              fontSize: 13,
              color: 'var(--ink-500)',
              lineHeight: 1.45,
              marginTop: 4,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {topic.description}
          </div>
        )}
      </div>

      {/* Footer: meta + follow */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginTop: 4,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
          <Tag
            bordered={false}
            style={{
              margin: 0,
              fontSize: 11,
              padding: '0 8px',
              background: 'rgba(15,23,42,0.04)',
            }}
          >
            {topic.category.name}
          </Tag>
          <Text type="secondary" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>
            {topic.followerCount.toLocaleString('vi-VN')} người
          </Text>
        </div>
        <FollowButton
          topicId={topic.id}
          initialFollowed={topic.isFollowedByMe ?? false}
          onChange={(followed) => onFollowChange(topic.id, followed)}
          size="small"
        />
      </div>
    </Link>
  );
}
