'use client';

import { CheckCircleFilled, PlusOutlined, StarFilled } from '@ant-design/icons';
import { Button, Empty, Tag, Typography } from 'antd';
import type { CSSProperties } from 'react';

const { Text } = Typography;
const ACCENT = '#1d8fcf';

export type SubjectGridItem = {
  id: string;
  name: string;
  categoryName: string;
  questionCount: number;
  followed: boolean;
};

type Props = {
  items: SubjectGridItem[];
  selectedIds: Set<string>;
  maxReached: boolean;
  /** Khi có 1 category cụ thể đang chọn (không phải ALL/FOLLOWED), hiển thị quick-action. */
  bulkAddLabel?: string | null;
  bulkAddDisabled?: boolean;
  onPick: (subjectId: string) => void;
  onBulkAdd?: () => void;
  emptyMessage?: string;
};

export function SubjectGrid({
  items,
  selectedIds,
  maxReached,
  bulkAddLabel,
  bulkAddDisabled,
  onPick,
  onBulkAdd,
  emptyMessage,
}: Props) {
  if (items.length === 0) {
    return (
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description={
          <Text type="secondary" style={{ fontSize: 13 }}>
            {emptyMessage ?? 'Không có môn học phù hợp'}
          </Text>
        }
        style={{ margin: '12px 0' }}
      />
    );
  }

  return (
    <div>
      {bulkAddLabel && (
        <div style={{ marginBottom: 10 }}>
          <Button
            size="small"
            type="dashed"
            icon={<PlusOutlined />}
            onClick={onBulkAdd}
            disabled={bulkAddDisabled}
            style={{
              borderColor: ACCENT,
              color: bulkAddDisabled ? undefined : ACCENT,
              borderRadius: 999,
              height: 28,
              fontSize: 12,
            }}
          >
            {bulkAddLabel}
          </Button>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: 10,
        }}
      >
        {items.map((s) => {
          const picked = selectedIds.has(s.id);
          const disabled = picked || (maxReached && !picked) || s.questionCount === 0;
          return (
            <SubjectCard
              key={s.id}
              item={s}
              picked={picked}
              disabled={disabled}
              onClick={() => !disabled && onPick(s.id)}
            />
          );
        })}
      </div>
    </div>
  );
}

function SubjectCard({
  item,
  picked,
  disabled,
  onClick,
}: {
  item: SubjectGridItem;
  picked: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  const cardStyle: CSSProperties = {
    position: 'relative',
    padding: '10px 12px',
    borderRadius: 12,
    border: picked ? `1px solid ${ACCENT}` : '1px solid #e2e8f0',
    background: picked ? 'rgba(29, 143, 207, 0.06)' : '#fff',
    cursor: disabled ? 'default' : 'pointer',
    opacity: disabled && !picked ? 0.55 : 1,
    transition: 'all 0.15s ease',
    minHeight: 72,
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
  };

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={picked}
      style={{ ...cardStyle, textAlign: 'left', font: 'inherit' }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <Text strong style={{ fontSize: 13, lineHeight: 1.35, flex: 1 }}>
          {item.name}
        </Text>
        {picked ? (
          <CheckCircleFilled style={{ color: ACCENT, fontSize: 18, flexShrink: 0 }} />
        ) : (
          <span
            aria-hidden
            style={{
              width: 22,
              height: 22,
              borderRadius: 999,
              border: '1px dashed #cbd5e1',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94a3b8',
              flexShrink: 0,
            }}
          >
            <PlusOutlined style={{ fontSize: 11 }} />
          </span>
        )}
      </div>

      <Text type="secondary" style={{ fontSize: 11, lineHeight: 1.4 }}>
        {item.categoryName}
      </Text>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 'auto' }}>
        <Tag
          style={{
            margin: 0,
            fontSize: 11,
            padding: '0 6px',
            lineHeight: '18px',
            background: item.questionCount === 0 ? '#fef2f2' : '#f1f5f9',
            color: item.questionCount === 0 ? '#b91c1c' : 'var(--ink-700, #334155)',
            border: 'none',
            borderRadius: 6,
          }}
        >
          {item.questionCount === 0 ? 'Chưa có câu hỏi' : `${item.questionCount} câu`}
        </Tag>
        {item.followed && (
          <Tag
            style={{
              margin: 0,
              fontSize: 10,
              padding: '0 6px',
              lineHeight: '18px',
              background: 'transparent',
              color: '#f59e0b',
              border: '1px solid #fde68a',
              borderRadius: 6,
            }}
          >
            <StarFilled style={{ fontSize: 10, marginRight: 2 }} />
            Theo dõi
          </Tag>
        )}
      </div>
    </button>
  );
}
