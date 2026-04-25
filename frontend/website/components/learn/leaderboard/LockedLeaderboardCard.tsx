'use client';

/**
 * Hiển thị khi leaderboard cuộc thi chưa được công bố
 * (announceAfterEnd = true và cuộc thi chưa kết thúc).
 */

import { LockFilled } from '@ant-design/icons';
import type { AvailableContest } from './types';

type Props = {
  contest: AvailableContest;
};

export function LockedLeaderboardCard({ contest }: Props) {
  const endDate = new Date(contest.endAt);
  const fmtDate = endDate.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 12,
        padding: '40px 24px',
        borderRadius: 12,
        border: '1.5px dashed #cbd5e1',
        background: 'rgba(248,250,252,0.8)',
        textAlign: 'center',
      }}
    >
      <LockFilled style={{ fontSize: 36, color: '#94a3b8' }} />
      <div>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
          Bảng xếp hạng chưa mở
        </div>
        <div style={{ fontSize: 13, color: 'rgba(0,0,0,0.5)' }}>
          Kết quả sẽ được công bố sau khi cuộc thi kết thúc vào lúc&nbsp;
          <strong>{fmtDate}</strong>.
        </div>
      </div>
    </div>
  );
}
