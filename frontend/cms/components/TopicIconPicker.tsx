'use client';

/**
 * Modal-style picker cho icon. Layout grid 6 cột, có search + clear button.
 * Dùng trong CMS topics edit modal (Form.Item bọc ngoài để bind value).
 *
 * Interaction:
 *   - Click 1 icon → onChange(code), highlight selected
 *   - Click "Bỏ chọn" → onChange(undefined), fallback emoji sẽ hiện
 *   - Search box filter theo `label` + `keywords` (case-insensitive, ASCII strip)
 */

import { CloseOutlined, SearchOutlined } from '@ant-design/icons';
import { Button, Input, Tooltip } from 'antd';
import { useMemo, useState } from 'react';
import { TOPIC_ICONS } from '@/lib/topic-icons';
import { TopicIcon } from './TopicIcon';

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd');
}

export type TopicIconPickerProps = {
  value?: string | null;
  onChange?: (code: string | undefined) => void;
};

export function TopicIconPicker({ value, onChange }: TopicIconPickerProps) {
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const needle = normalize(q.trim());
    if (!needle) return TOPIC_ICONS;
    return TOPIC_ICONS.filter((e) => {
      const hay = normalize(e.label) + ' ' + normalize(e.code) + ' ' + e.keywords.join(' ');
      return hay.includes(needle);
    });
  }, [q]);

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10, alignItems: 'center' }}>
        <Input
          prefix={<SearchOutlined style={{ color: 'rgba(0,0,0,0.4)' }} />}
          placeholder="Tìm icon (vd: sách, code, ngân hàng…)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          allowClear
          style={{ flex: 1 }}
        />
        {value ? (
          <Tooltip title="Bỏ chọn icon (sẽ dùng emoji 📚 fallback)">
            <Button icon={<CloseOutlined />} onClick={() => onChange?.(undefined)}>
              Bỏ chọn
            </Button>
          </Tooltip>
        ) : null}
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(56px, 1fr))',
          gap: 6,
          maxHeight: 280,
          overflowY: 'auto',
          padding: 4,
          border: '1px solid rgba(0,0,0,0.08)',
          borderRadius: 8,
          background: 'rgba(0,0,0,0.02)',
        }}
      >
        {filtered.map((e) => {
          const selected = e.code === value;
          return (
            <Tooltip key={e.code} title={e.label} placement="top">
              <button
                type="button"
                onClick={() => onChange?.(e.code)}
                style={{
                  width: '100%',
                  aspectRatio: '1 / 1',
                  border: selected ? '2px solid #1d8fcf' : '1px solid rgba(0,0,0,0.08)',
                  background: selected ? 'rgba(29,143,207,0.08)' : '#fff',
                  borderRadius: 8,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all .12s ease',
                  padding: 0,
                }}
                aria-label={`Chọn icon ${e.label}`}
                aria-pressed={selected}
              >
                <TopicIcon code={e.code} size={20} color={selected ? '#1d8fcf' : 'rgba(0,0,0,0.65)'} />
              </button>
            </Tooltip>
          );
        })}
        {filtered.length === 0 ? (
          <div style={{ gridColumn: '1 / -1', padding: 16, textAlign: 'center', color: 'rgba(0,0,0,0.4)' }}>
            Không tìm thấy icon khớp “{q}”
          </div>
        ) : null}
      </div>
    </div>
  );
}
