'use client';

import { StarFilled } from '@ant-design/icons';
import type { CSSProperties } from 'react';

export type CategoryChipItem = {
  id: string;
  name: string;
  subjectCount: number;
  questionCount: number;
};

// FIX-2: Bỏ key 'ALL' — "Tất cả" gây ra grid 100+ môn cùng lúc ("rối"
// theo feedback user). Default rơi vào 'FOLLOWED' (nếu có follow) hoặc
// category đầu. Cross-category browsing giờ qua Search input ở page level.
export type ChipKey = 'FOLLOWED' | string;

type Props = {
  categories: CategoryChipItem[];
  followedCount: number;
  selected: ChipKey;
  onSelect: (key: ChipKey) => void;
};

const ACCENT = '#1d8fcf';

export function CategoryChipBar({ categories, followedCount, selected, onSelect }: Props) {
  return (
    <div
      role="tablist"
      aria-label="Lọc môn học theo danh mục"
      style={{
        display: 'flex',
        gap: 8,
        overflowX: 'auto',
        paddingBottom: 6,
        marginBottom: 12,
        scrollbarWidth: 'thin',
      }}
    >
      {followedCount > 0 && (
        <Chip
          active={selected === 'FOLLOWED'}
          onClick={() => onSelect('FOLLOWED')}
          label={
            <>
              <StarFilled style={{ fontSize: 12, marginRight: 4 }} />
              Đang theo dõi
            </>
          }
          count={followedCount}
        />
      )}
      {categories.map((c) => (
        <Chip
          key={c.id}
          active={selected === c.id}
          onClick={() => onSelect(c.id)}
          label={c.name}
          count={c.questionCount}
        />
      ))}
    </div>
  );
}

function Chip({
  active,
  onClick,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  label: React.ReactNode;
  count?: number;
}) {
  const base: CSSProperties = {
    flex: '0 0 auto',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    height: 32,
    padding: '0 12px',
    borderRadius: 999,
    border: '1px solid',
    fontSize: 13,
    fontWeight: 500,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    transition: 'all 0.15s ease',
    userSelect: 'none',
  };
  const activeStyle: CSSProperties = {
    background: ACCENT,
    borderColor: ACCENT,
    color: '#fff',
  };
  const inactiveStyle: CSSProperties = {
    background: '#fff',
    borderColor: '#e2e8f0',
    color: 'var(--ink-700, #334155)',
  };
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      style={{ ...base, ...(active ? activeStyle : inactiveStyle) }}
    >
      <span>{label}</span>
      {typeof count === 'number' && (
        <span
          style={{
            fontSize: 11,
            fontWeight: 600,
            padding: '1px 6px',
            borderRadius: 999,
            background: active ? 'rgba(255,255,255,0.22)' : '#f1f5f9',
            color: active ? '#fff' : 'var(--ink-500, #64748b)',
            lineHeight: 1.4,
          }}
        >
          {count}
        </span>
      )}
    </button>
  );
}
