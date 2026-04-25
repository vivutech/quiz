'use client';

/**
 * Horizontal bar list for accuracy by category/topic.
 * Có weak highlight (accuracy < threshold) để học viên dễ thấy điểm cần ôn.
 */

import { WarningFilled } from '@ant-design/icons';

type Row = {
  id: string;
  label: string;
  subLabel?: string;
  accuracy: number; // 0-100
  total: number;
  correct: number;
};

type Props = {
  rows: Row[];
  weakThreshold?: number; // default 60
  emptyText?: string;
  /** Optional render cho phần bên phải mỗi dòng (VD: nút "Ôn ngay") */
  renderRight?: (row: Row) => React.ReactNode;
};

export function AccuracyBars({
  rows,
  weakThreshold = 60,
  emptyText = 'Chưa có dữ liệu.',
  renderRight,
}: Props) {
  if (!rows.length) {
    return (
      <div style={{ textAlign: 'center', color: 'rgba(0,0,0,0.45)', padding: '24px 0', fontSize: 13 }}>
        {emptyText}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map((r) => {
        const weak = r.accuracy < weakThreshold;
        const color = weak ? '#ef4444' : r.accuracy >= 80 ? '#10b981' : '#2563eb';
        return (
          <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 4,
                  gap: 8,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--ink-800, #1e293b)',
                    minWidth: 0,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {weak && <WarningFilled style={{ color: '#ef4444', flexShrink: 0 }} />}
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.label}</span>
                  {r.subLabel ? (
                    <span style={{ fontWeight: 400, color: 'rgba(0,0,0,0.5)', fontSize: 12 }}>
                      · {r.subLabel}
                    </span>
                  ) : null}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.5)' }}>
                    {r.correct}/{r.total}
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 700, color, minWidth: 42, textAlign: 'right' }}>
                    {r.accuracy.toFixed(0)}%
                  </span>
                </div>
              </div>
              <div
                style={{
                  height: 8,
                  background: 'rgba(100,116,139,0.14)',
                  borderRadius: 999,
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${Math.min(100, r.accuracy)}%`,
                    height: '100%',
                    background: color,
                    borderRadius: 999,
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
            </div>
            {renderRight ? <div style={{ flexShrink: 0 }}>{renderRight(r)}</div> : null}
          </div>
        );
      })}
    </div>
  );
}
