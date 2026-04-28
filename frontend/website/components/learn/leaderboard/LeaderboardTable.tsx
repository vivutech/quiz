'use client';

/**
 * Bảng xếp hạng — hiển thị top entries + "your rank" separator khi user nằm ngoài top.
 */

import { UserOutlined } from '@ant-design/icons';
import { Avatar, Tag } from 'antd';
import type { LeaderboardEntry } from './types';

type Scope = 'overall' | 'exam' | 'contest';

type Props = {
  rows: LeaderboardEntry[];
  /** Bản ghi của user hiện tại nếu nằm ngoài top-N */
  me: LeaderboardEntry | null;
  scope: Scope;
  emptyText?: string;
};

const RANK_COLORS: Record<number, string> = {
  1: '#f59e0b',
  2: '#94a3b8',
  3: '#f97316',
};

function formatScore(entry: LeaderboardEntry, scope: Scope): string {
  if (scope === 'overall') return entry.score.toFixed(0);
  return entry.score.toFixed(2);
}

function formatDuration(sec: number): string {
  if (sec >= 99999) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function RankBadge({ rank }: { rank: number }) {
  if (rank <= 3) {
    const colors = ['', '#f59e0b', '#94a3b8', '#f97316'];
    const emojis = ['', '🥇', '🥈', '🥉'];
    return (
      <span style={{ fontSize: 18 }}>{emojis[rank]}</span>
    );
  }
  return (
    <span
      style={{
        fontSize: 13,
        fontWeight: 700,
        color: 'rgba(0,0,0,0.5)',
        minWidth: 28,
        textAlign: 'center',
        display: 'inline-block',
      }}
    >
      {rank}
    </span>
  );
}

function EntryRow({ entry, scope, separator }: { entry: LeaderboardEntry; scope: Scope; separator?: boolean }) {
  return (
    <>
      {separator && (
        <div
          style={{
            textAlign: 'center',
            fontSize: 12,
            color: 'rgba(0,0,0,0.35)',
            padding: '6px 0',
            borderTop: '1px dashed #e2e8f0',
            borderBottom: '1px dashed #e2e8f0',
            margin: '4px 0',
          }}
        >
          • • •
        </div>
      )}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '10px 12px',
          borderRadius: 10,
          background: entry.isMe ? 'rgba(37,99,235,0.06)' : 'transparent',
          border: entry.isMe ? '1px solid rgba(37,99,235,0.2)' : '1px solid transparent',
          transition: 'background 0.15s',
        }}
      >
        {/* Rank */}
        <div style={{ width: 32, textAlign: 'center', flexShrink: 0 }}>
          <RankBadge rank={entry.rank} />
        </div>

        {/* Avatar */}
        <Avatar
          size={36}
          style={{
            background: entry.isMe ? '#2563eb' : '#e2e8f0',
            color: entry.isMe ? '#fff' : '#64748b',
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {(entry.fullName[0] ?? '?').toUpperCase()}
        </Avatar>

        {/* Name + dept */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 14,
              fontWeight: entry.isMe ? 700 : 500,
              color: entry.isMe ? '#2563eb' : 'var(--ink-800, #1e293b)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {entry.fullName}
            {entry.isMe && (
              <Tag color="blue" style={{ marginLeft: 8, fontSize: 11, padding: '0 4px' }}>
                Bạn
              </Tag>
            )}
          </div>
          {entry.departmentName && (
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>{entry.departmentName}</div>
          )}
        </div>

        {/* Stats */}
        <div style={{ textAlign: 'right', flexShrink: 0 }}>
          {scope === 'overall' && (
            <>
              <div style={{ fontSize: 15, fontWeight: 700, color: RANK_COLORS[entry.rank] ?? '#1e293b' }}>
                {entry.score.toFixed(0)} <span style={{ fontSize: 11, fontWeight: 400, color: 'rgba(0,0,0,0.4)' }}>XP</span>
              </div>
              {entry.completedAttempts !== undefined && (
                <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.45)' }}>
                  {entry.completedAttempts} lượt
                  {entry.correctRate !== undefined && ` · ${entry.correctRate.toFixed(0)}% đúng`}
                </div>
              )}
            </>
          )}
          {scope === 'exam' && (
            <>
              <div style={{ fontSize: 15, fontWeight: 700, color: RANK_COLORS[entry.rank] ?? '#1e293b' }}>
                {entry.score.toFixed(2)}
              </div>
              <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.45)' }}>
                {entry.correctRate !== undefined && `${entry.correctRate.toFixed(0)}% đúng`}
                {entry.durationSeconds !== undefined && ` · ${formatDuration(entry.durationSeconds)}`}
              </div>
            </>
          )}
          {scope === 'contest' && (
            <>
              <div style={{ fontSize: 15, fontWeight: 700, color: RANK_COLORS[entry.rank] ?? '#1e293b' }}>
                {entry.score.toFixed(2)}
              </div>
              {entry.durationSeconds !== undefined && (
                <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.45)' }}>
                  {formatDuration(entry.durationSeconds)}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

export function LeaderboardTable({ rows, me, scope, emptyText = 'Chưa có dữ liệu xếp hạng.' }: Props) {
  if (!rows.length) {
    return (
      <div
        style={{
          textAlign: 'center',
          color: 'rgba(0,0,0,0.45)',
          padding: '40px 0',
          fontSize: 14,
        }}
      >
        {emptyText}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {rows.map((entry) => (
        <EntryRow key={entry.userId} entry={entry} scope={scope} />
      ))}
      {/* Me entry khi ngoài top-N */}
      {me && <EntryRow entry={me} scope={scope} separator />}
    </div>
  );
}
