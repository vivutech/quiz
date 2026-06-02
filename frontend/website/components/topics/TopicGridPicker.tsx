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
 * unfollow APIs — the parent owns selection state + side effects.
 */

import { CheckOutlined, DownOutlined, SearchOutlined } from '@ant-design/icons';
import { Empty, Input } from 'antd';
import Image from 'next/image';
import { useEffect, useMemo, useState } from 'react';
import { TopicIcon } from '@/components/TopicIcon';

// ── Types ─────────────────────────────────────────────────────────────────

export type TopicForPicker = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  /** Phase X — mã icon từ catalog `lib/topic-icons.ts`. */
  iconCode?: string | null;
  followerCount: number;
  category: { id: string; name: string };
};

interface Props {
  topics: TopicForPicker[];
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  loading?: boolean;
  mode?: 'onboarding' | 'manage';
  showCategoryFilter?: boolean;
  showSearch?: boolean;
  /**
   * 'grid'      : flat grid mọi môn (default — dùng cho manage page).
   * 'accordion' : group theo danh mục, mỗi danh mục là 1 panel thu gọn được.
   *               Giảm tải thị giác cho người mới ở onboarding (30+ môn 1 màn
   *               → ~12 header gọn, mở theo nhu cầu).
   */
  layout?: 'grid' | 'accordion';
}

// ── Color avatars — deterministic from topic id ────────────────────────────

const AVATAR_PALETTES = [
  { bg: '#dbeafe', color: '#1d4ed8' }, // blue
  { bg: '#ede9fe', color: '#6d28d9' }, // violet
  { bg: '#dcfce7', color: '#15803d' }, // green
  { bg: '#fef3c7', color: '#b45309' }, // amber
  { bg: '#fce7f3', color: '#be185d' }, // pink
  { bg: '#e0f2fe', color: '#0369a1' }, // sky
  { bg: '#f3e8ff', color: '#7e22ce' }, // purple
  { bg: '#d1fae5', color: '#065f46' }, // emerald
];

function avatarPalette(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) & 0xffffffff;
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
}

function topicInitials(name: string): string {
  const words = name
    .replace(/^SEED:\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

// ── Skeleton ───────────────────────────────────────────────────────────────

function SkeletonCard() {
  return (
    <div
      style={{
        background: '#fff',
        borderRadius: 16,
        padding: '14px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        border: '1.5px solid rgba(15,23,42,0.07)',
        animation: 'pulse 1.8s ease-in-out infinite',
      }}
    >
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 12,
          background: '#f1f5f9',
          flexShrink: 0,
        }}
      />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ height: 15, background: '#f1f5f9', borderRadius: 6, width: '70%' }} />
        <div style={{ height: 12, background: '#f8fafc', borderRadius: 6, width: '45%' }} />
      </div>
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export function TopicGridPicker({
  topics,
  selectedIds,
  onToggle,
  loading = false,
  mode = 'onboarding',
  showCategoryFilter = true,
  showSearch = true,
  layout = 'grid',
}: Props) {
  const [search, setSearch] = useState('');
  const [activeCat, setActiveCat] = useState<string | 'all'>('all');
  // Accordion: danh mục nào đang mở. Default mở danh mục đầu tiên (để user
  // thấy ngay có gì bên trong, không phải màn hình toàn header trống).
  const [openCats, setOpenCats] = useState<Set<string>>(new Set());

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of topics) map.set(t.category.id, t.category.name);
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [topics]);

  // Mở sẵn danh mục đầu tiên 1 lần khi topics load (accordion mode).
  useEffect(() => {
    if (layout === 'accordion' && categories.length > 0 && openCats.size === 0) {
      setOpenCats(new Set([categories[0].id]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, categories.length]);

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

  // Group visibleTopics theo danh mục cho accordion layout. Giữ thứ tự
  // category xuất hiện trong `categories` (ổn định).
  const groupedByCategory = useMemo(() => {
    if (layout !== 'accordion') return [];
    const byCat = new Map<string, { id: string; name: string; items: TopicForPicker[] }>();
    for (const cat of categories) {
      byCat.set(cat.id, { id: cat.id, name: cat.name, items: [] });
    }
    for (const t of visibleTopics) {
      byCat.get(t.category.id)?.items.push(t);
    }
    return Array.from(byCat.values()).filter((g) => g.items.length > 0);
  }, [layout, categories, visibleTopics]);

  // Khi đang search → coi như mọi panel có kết quả đều mở (user cần thấy hết
  // match, không phải click mở từng cái).
  const searching = search.trim().length > 0;

  if (loading) {
    return (
      <>
        <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.55} }`}</style>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 10,
          }}
        >
          {Array.from({ length: 9 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </>
    );
  }

  return (
    <div>
      {/* Filter row */}
      {(showSearch || showCategoryFilter) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
          {showSearch && (
            <Input
              allowClear
              prefix={<SearchOutlined style={{ color: 'var(--ink-400)' }} />}
              placeholder="Tìm môn học..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                maxWidth: 380,
                borderRadius: 10,
                height: 40,
                fontSize: 14,
              }}
            />
          )}
          {/* Category chip filter — chỉ cho grid layout. Accordion đã group
              theo danh mục nên chip thừa. */}
          {layout === 'grid' && showCategoryFilter && categories.length > 1 && (
            <div
              style={{
                display: 'flex',
                gap: 6,
                flexWrap: 'wrap',
              }}
            >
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
            borderRadius: 16,
            padding: '48px 16px',
            border: '1.5px dashed rgba(15,23,42,0.10)',
            textAlign: 'center',
          }}
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <span style={{ color: 'var(--ink-500)', fontSize: 14 }}>
                {search.trim()
                  ? `Không tìm thấy môn học khớp với "${search}"`
                  : 'Chưa có môn học trong nhóm này'}
              </span>
            }
          />
        </div>
      ) : layout === 'accordion' ? (
        <div
          role="group"
          aria-label="Chọn môn học quan tâm theo danh mục"
          style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          {groupedByCategory.map((group) => {
            const selectedInCat = group.items.filter((t) => selectedIds.has(t.id)).length;
            const isOpen = searching || openCats.has(group.id);
            return (
              <CategoryAccordion
                key={group.id}
                name={group.name}
                total={group.items.length}
                selectedCount={selectedInCat}
                open={isOpen}
                // Khi đang search, panel luôn mở → disable toggle để không gây nhầm.
                onToggle={
                  searching
                    ? undefined
                    : () =>
                        setOpenCats((prev) => {
                          const next = new Set(prev);
                          if (next.has(group.id)) next.delete(group.id);
                          else next.add(group.id);
                          return next;
                        })
                }
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                    gap: 10,
                    padding: '4px 2px 6px',
                  }}
                >
                  {group.items.map((t) => (
                    <TopicCard
                      key={t.id}
                      topic={t}
                      selected={selectedIds.has(t.id)}
                      onToggle={() => onToggle(t.id)}
                    />
                  ))}
                </div>
              </CategoryAccordion>
            );
          })}
        </div>
      ) : (
        <div
          role="group"
          aria-label={mode === 'onboarding' ? 'Chọn môn học quan tâm' : 'Quản lý môn học'}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 10,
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

// ── Category accordion panel (onboarding layout) ───────────────────────────

function CategoryAccordion({
  name,
  total,
  selectedCount,
  open,
  onToggle,
  children,
}: {
  name: string;
  total: number;
  selectedCount: number;
  open: boolean;
  /** undefined = khoá toggle (vd: đang search, luôn mở). */
  onToggle?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        borderRadius: 14,
        border: `1.5px solid ${selectedCount > 0 ? 'rgba(29,143,207,0.35)' : 'rgba(15,23,42,0.08)'}`,
        background: '#fff',
        overflow: 'hidden',
        transition: 'border-color 180ms ease',
      }}
    >
      {/* Header — click toggle */}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        disabled={!onToggle}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '14px 16px',
          background: selectedCount > 0 ? 'rgba(29,143,207,0.04)' : '#fff',
          border: 'none',
          cursor: onToggle ? 'pointer' : 'default',
          font: 'inherit',
          textAlign: 'left',
        }}
      >
        <span
          style={{
            fontSize: 15,
            fontWeight: 600,
            color: 'var(--ink-900)',
            flex: 1,
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {name}
        </span>

        {/* Selected badge */}
        {selectedCount > 0 && (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              background: 'var(--brand-primary)',
              color: '#fff',
              borderRadius: 999,
              padding: '2px 10px',
              fontSize: 12,
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            <CheckOutlined style={{ fontSize: 10 }} /> {selectedCount}
          </span>
        )}

        {/* Total count */}
        <span
          style={{
            fontSize: 12,
            color: 'var(--ink-400)',
            flexShrink: 0,
          }}
        >
          {total} môn
        </span>

        {/* Chevron */}
        <DownOutlined
          style={{
            fontSize: 12,
            color: 'var(--ink-400)',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 200ms ease',
            flexShrink: 0,
          }}
        />
      </button>

      {/* Body — collapsed via max-height */}
      {open && (
        <div style={{ padding: '0 14px 10px', borderTop: '1px solid rgba(15,23,42,0.05)' }}>
          {children}
        </div>
      )}
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────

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
        border: `1.5px solid ${active ? 'var(--brand-primary)' : 'rgba(15,23,42,0.10)'}`,
        background: active ? 'var(--brand-primary)' : '#fff',
        color: active ? '#fff' : 'var(--ink-600, #4b5563)',
        borderRadius: 999,
        height: 34,
        padding: '0 14px',
        fontSize: 13,
        fontWeight: active ? 600 : 500,
        lineHeight: '32px',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        transition: 'all 180ms ease',
        outline: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      <span>{label}</span>
      <span
        style={{
          fontSize: 11,
          fontWeight: 500,
          background: active ? 'rgba(255,255,255,0.25)' : 'rgba(15,23,42,0.07)',
          padding: '1px 7px',
          borderRadius: 999,
          lineHeight: 1.6,
        }}
      >
        {count}
      </span>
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
  const palette = avatarPalette(topic.id);
  const initials = topicInitials(topic.name);
  const followers = topic.followerCount > 0
    ? `${topic.followerCount.toLocaleString('vi-VN')} quan tâm`
    : 'Mới';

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
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '14px 16px',
        borderRadius: 16,
        background: selected ? '#ebf5ff' : '#fff',
        border: `1.5px solid ${selected ? 'var(--brand-primary)' : 'rgba(15,23,42,0.08)'}`,
        boxShadow: selected
          ? '0 0 0 3px rgba(29,143,207,0.14), 0 2px 8px rgba(29,143,207,0.12)'
          : '0 1px 3px rgba(15,23,42,0.06)',
        transition: 'border-color 160ms ease, box-shadow 160ms ease, background 160ms ease, transform 150ms ease',
        position: 'relative',
        font: 'inherit',
        color: 'inherit',
        WebkitTapHighlightColor: 'transparent',
        touchAction: 'manipulation',
      }}
      onMouseEnter={(e) => {
        if (!selected) {
          e.currentTarget.style.borderColor = 'rgba(29,143,207,0.35)';
          e.currentTarget.style.boxShadow = '0 4px 14px rgba(15,23,42,0.10)';
          e.currentTarget.style.transform = 'translateY(-1px)';
        }
      }}
      onMouseLeave={(e) => {
        if (!selected) {
          e.currentTarget.style.borderColor = 'rgba(15,23,42,0.08)';
          e.currentTarget.style.boxShadow = '0 1px 3px rgba(15,23,42,0.06)';
          e.currentTarget.style.transform = 'translateY(0)';
        }
      }}
    >
      {/* Icon / Cover */}
      <div
        style={{
          width: 48,
          height: 48,
          borderRadius: 12,
          background: topic.imageUrl ? '#f8fafc' : palette.bg,
          color: palette.color,
          fontSize: 15,
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          overflow: 'hidden',
          position: 'relative',
          letterSpacing: '-0.5px',
          border: topic.imageUrl ? 'none' : `1px solid ${palette.color}22`,
        }}
      >
        {topic.imageUrl ? (
          <Image
            src={topic.imageUrl}
            alt=""
            fill
            sizes="48px"
            style={{ objectFit: 'cover' }}
          />
        ) : topic.iconCode ? (
          <TopicIcon code={topic.iconCode} size={22} color={palette.color} />
        ) : (
          <span aria-hidden style={{ userSelect: 'none' }}>{initials}</span>
        )}
      </div>

      {/* Content — minWidth:0 is CRITICAL to prevent flex overflow */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
        {/* Topic name */}
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: selected ? 'var(--brand-primary)' : 'var(--ink-900)',
            lineHeight: 1.35,
            overflow: 'hidden',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            paddingRight: selected ? 24 : 0,
            transition: 'color 160ms ease',
          }}
        >
          {topic.name}
        </div>

        {/* Category + follower row — must not overflow */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflow: 'hidden',
          }}
        >
          <span
            style={{
              fontSize: 11,
              color: 'var(--ink-500)',
              background: 'rgba(15,23,42,0.05)',
              padding: '1px 8px',
              borderRadius: 999,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '55%',
              flexShrink: 1,
            }}
          >
            {topic.category.name}
          </span>
          <span
            style={{
              fontSize: 11,
              color: 'var(--ink-400)',
              whiteSpace: 'nowrap',
              flexShrink: 0,
            }}
          >
            · {followers}
          </span>
        </div>
      </div>

      {/* Selected checkmark badge */}
      {selected && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            width: 22,
            height: 22,
            borderRadius: '50%',
            background: 'var(--brand-primary)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 11,
            boxShadow: '0 2px 8px rgba(29,143,207,0.4)',
            flexShrink: 0,
          }}
        >
          <CheckOutlined />
        </div>
      )}
    </button>
  );
}
