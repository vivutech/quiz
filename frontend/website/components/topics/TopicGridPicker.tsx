'use client';

/**
 * TopicGridPicker — shared grid component used in two places (per plan Q7):
 *
 *   mode='onboarding' : pick ≥3 topics, no inline unfollow, "Tiếp tục" CTA
 *                       lives in the parent (sticky bar). Counter shown.
 *   mode='manage'     : already-followed list, click toggles follow state
 *                       inline. Allow 0..N. No counter / no min-select.
 *
 * The component itself is purely presentational: it doesn't call follow/
 * unfollow APIs — the parent owns selection state + side effects. That lets
 * onboarding batch the ids into one POST while manage mode can fire
 * follow/unfollow per click.
 *
 * Loading: shows a 6-card skeleton (per requirements §10 polish + UI/UX skill
 * `progressive-loading` rule).
 */

import { CheckOutlined } from '@ant-design/icons';
import { Empty, Input, Skeleton, Tag, Typography } from 'antd';
import Image from 'next/image';
import { useMemo, useState } from 'react';

const { Text } = Typography;

export type TopicForPicker = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  followerCount: number;
  category: { id: string; name: string };
};

interface Props {
  topics: TopicForPicker[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  loading?: boolean;
  mode?: 'onboarding' | 'manage';
  /** Show category-filter chips above the grid. Default: true. */
  showCategoryFilter?: boolean;
  /** Show search box above the grid. Default: true. */
  showSearch?: boolean;
}

const PLACEHOLDER_EMOJIS = ['📚', '💡', '🎯', '🧠', '⚖️', '📊', '💻', '📝', '🔬', '🌐', '🎨', '🏛️'];

/** Stable emoji per topic id (deterministic so reorders don't flicker). */
function emojiForTopic(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PLACEHOLDER_EMOJIS[h % PLACEHOLDER_EMOJIS.length];
}

export function TopicGridPicker({
  topics,
  selectedIds,
  onToggle,
  loading = false,
  mode = 'onboarding',
  showCategoryFilter = true,
  showSearch = true,
}: Props) {
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState<string | 'all'>('all');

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

  if (loading) {
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: 12,
        }}
      >
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            style={{
              border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
              borderRadius: 14,
              padding: 16,
              background: '#fff',
            }}
          >
            <Skeleton.Avatar active size={48} shape="square" style={{ borderRadius: 10 }} />
            <Skeleton active paragraph={{ rows: 2 }} title={{ width: '60%' }} style={{ marginTop: 12 }} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div>
      {/* Filter row — search + category chips */}
      {(showSearch || showCategoryFilter) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 16 }}>
          {showSearch && (
            <Input.Search
              allowClear
              placeholder="Tìm chủ đề theo tên..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ maxWidth: 420 }}
            />
          )}
          {showCategoryFilter && categories.length > 1 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
        </div>
      )}

      {visibleTopics.length === 0 ? (
        <div
          style={{
            background: '#fff',
            borderRadius: 14,
            padding: '40px 16px',
            border: '1px dashed var(--learn-border, rgba(15,23,42,0.12))',
          }}
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Text type="secondary">
                {search.trim()
                  ? `Không tìm thấy chủ đề khớp với "${search}"`
                  : 'Chưa có chủ đề trong nhóm này'}
              </Text>
            }
          />
        </div>
      ) : (
        <div
          role="group"
          aria-label={mode === 'onboarding' ? 'Chọn chủ đề quan tâm' : 'Quản lý chủ đề'}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 12,
          }}
        >
          {visibleTopics.map((t) => (
            <TopicCard
              key={t.id}
              topic={t}
              selected={selectedIds.has(t.id)}
              onToggle={() => onToggle(t.id)}
            />
          ))}
        </div>
      )}
    </div>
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

function TopicCard({
  topic,
  selected,
  onToggle,
}: {
  topic: TopicForPicker;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={selected}
      aria-label={`${selected ? 'Bỏ chọn' : 'Chọn'} ${topic.name}`}
      onClick={onToggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
      style={{
        cursor: 'pointer',
        textAlign: 'left',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: 14,
        borderRadius: 14,
        background: '#fff',
        border: `2px solid ${selected ? '#1d8fcf' : 'rgba(15,23,42,0.08)'}`,
        boxShadow: selected
          ? '0 12px 28px rgba(29,143,207,0.18)'
          : '0 1px 2px rgba(15,23,42,0.04)',
        transition: 'border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease',
        position: 'relative',
        font: 'inherit',
        color: 'inherit',
      }}
      onMouseEnter={(e) => {
        if (!selected) {
          e.currentTarget.style.borderColor = 'rgba(29,143,207,0.30)';
          e.currentTarget.style.boxShadow = '0 6px 18px rgba(15,23,42,0.08)';
        }
      }}
      onMouseLeave={(e) => {
        if (!selected) {
          e.currentTarget.style.borderColor = 'rgba(15,23,42,0.08)';
          e.currentTarget.style.boxShadow = '0 1px 2px rgba(15,23,42,0.04)';
        }
      }}
    >
      {/* Selected badge */}
      {selected && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            width: 24,
            height: 24,
            borderRadius: '50%',
            background: '#1d8fcf',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            boxShadow: '0 4px 12px rgba(29,143,207,0.35)',
          }}
        >
          <CheckOutlined />
        </div>
      )}

      {/* Cover / placeholder */}
      <div
        style={{
          width: 56,
          height: 56,
          borderRadius: 12,
          background: topic.imageUrl
            ? '#f8fafc'
            : 'linear-gradient(135deg, rgba(29,143,207,0.12) 0%, rgba(29,143,207,0.04) 100%)',
          color: '#1d8fcf',
          fontSize: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {topic.imageUrl ? (
          <Image
            src={topic.imageUrl}
            alt=""
            fill
            sizes="56px"
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <span aria-hidden>{emojiForTopic(topic.id)}</span>
        )}
      </div>

      {/* Title + description */}
      <div style={{ minHeight: 60 }}>
        <div
          style={{
            fontSize: 15,
            fontWeight: 600,
            color: 'var(--ink-900)',
            lineHeight: 1.3,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            paddingRight: selected ? 32 : 0,
          }}
        >
          {topic.name}
        </div>
        {topic.description && (
          <div
            style={{
              fontSize: 12,
              color: 'var(--ink-500)',
              lineHeight: 1.4,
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

      {/* Meta */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto' }}>
        <Tag
          bordered={false}
          style={{ margin: 0, fontSize: 11, padding: '0 8px', background: 'rgba(15,23,42,0.04)' }}
        >
          {topic.category.name}
        </Tag>
        <Text type="secondary" style={{ fontSize: 11 }}>
          {topic.followerCount.toLocaleString('vi-VN')} người quan tâm
        </Text>
      </div>
    </button>
  );
}
