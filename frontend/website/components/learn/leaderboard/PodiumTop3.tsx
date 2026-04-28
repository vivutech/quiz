'use client';

/**
 * Top 3 Podium — hiển thị 3 vị trí đầu tiên theo kiểu bục huy chương.
 * Thứ tự hiển thị: #2 (trái) — #1 (giữa, cao nhất) — #3 (phải)
 */

import { CrownFilled } from '@ant-design/icons';
import { Avatar, Tag } from 'antd';
import type { LeaderboardEntry } from './types';

type Props = {
  top3: LeaderboardEntry[];
};

const PODIUM_CONFIG = [
  { rankSlot: 1, heightPct: 100, bg: '#fbbf24', textColor: '#92400e', label: '1' },
  { rankSlot: 0, heightPct: 72, bg: '#e2e8f0', textColor: '#475569', label: '2' },
  { rankSlot: 2, heightPct: 55, bg: '#fed7aa', textColor: '#9a3412', label: '3' },
];

const MEDALS = ['', '🥇', '🥈', '🥉'];

function PodiumSlot({
  entry,
  heightPct,
  bg,
  textColor,
  label,
}: {
  entry: LeaderboardEntry | undefined;
  heightPct: number;
  bg: string;
  textColor: string;
  label: string;
}) {
  const rankNum = parseInt(label, 10);
  const isEmpty = !entry;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        flex: 1,
      }}
    >
      {/* Avatar + name (above podium) */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        {rankNum === 1 && !isEmpty && (
          <CrownFilled style={{ color: '#f59e0b', fontSize: 20 }} />
        )}
        <Avatar
          size={rankNum === 1 ? 56 : 44}
          style={{
            background: isEmpty ? '#e2e8f0' : `${bg}cc`,
            color: isEmpty ? '#94a3b8' : textColor,
            fontSize: rankNum === 1 ? 22 : 17,
            fontWeight: 700,
            flexShrink: 0,
            border: entry?.isMe ? '2px solid #2563eb' : undefined,
          }}
        >
          {isEmpty ? '?' : (entry.fullName[0] ?? '?').toUpperCase()}
        </Avatar>
        {!isEmpty && (
          <>
            <div
              style={{
                fontSize: rankNum === 1 ? 14 : 12,
                fontWeight: 600,
                color: entry.isMe ? '#2563eb' : 'var(--ink-800, #1e293b)',
                maxWidth: 100,
                textAlign: 'center',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {entry.fullName}
            </div>
            <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.45)', marginTop: -3 }}>
              {entry.departmentName ?? '—'}
            </div>
            <div
              style={{
                fontSize: rankNum === 1 ? 16 : 14,
                fontWeight: 700,
                color: textColor,
              }}
            >
              {entry.score.toFixed(entry.score % 1 === 0 ? 0 : 2)}
            </div>
          </>
        )}
        {isEmpty && (
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.3)', textAlign: 'center' }}>
            Chưa có
          </div>
        )}
      </div>

      {/* Podium block */}
      <div
        style={{
          width: '100%',
          height: `${heightPct * 1.5}px`,
          background: bg,
          borderRadius: '8px 8px 0 0',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
          paddingTop: 8,
        }}
      >
        <span style={{ fontSize: 20, fontWeight: 800, color: textColor, opacity: 0.7 }}>
          {MEDALS[rankNum]}
        </span>
      </div>
    </div>
  );
}

export function PodiumTop3({ top3 }: Props) {
  const [first, second, third] = [top3[0], top3[1], top3[2]];

  if (!first) {
    return (
      <div style={{ textAlign: 'center', color: 'rgba(0,0,0,0.45)', padding: '32px 0' }}>
        Chưa có dữ liệu xếp hạng.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, width: '100%', maxWidth: 400, margin: '0 auto' }}>
      {/* #2 left */}
      <PodiumSlot entry={second} heightPct={72} bg="#e2e8f0" textColor="#475569" label="2" />
      {/* #1 center */}
      <PodiumSlot entry={first} heightPct={100} bg="#fbbf24" textColor="#92400e" label="1" />
      {/* #3 right */}
      <PodiumSlot entry={third} heightPct={55} bg="#fed7aa" textColor="#9a3412" label="3" />
    </div>
  );
}
