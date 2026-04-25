'use client';

import { HeartFilled, HeartOutlined } from '@ant-design/icons';
import { App, Tooltip } from 'antd';
import { useState } from 'react';
import { apiFetch } from '@/lib/api';

type Props = {
  examId: string;
  /** Trạng thái ghim ban đầu (SSR-friendly). */
  initialBookmarked?: boolean;
  /** Thay đổi kích thước icon (mặc định 16). */
  size?: number;
  /** Callback khi toggle xong — dùng cho trang "Đề đã lưu" để refresh list. */
  onToggle?: (nextBookmarked: boolean) => void;
  /** Style override (dùng cho vị trí absolute trong card). */
  className?: string;
  style?: React.CSSProperties;
};

/**
 * Nút ghim/lưu đề — optimistic toggle. Tái dùng được ở mọi exam card.
 * - Không bọc trong <Link>: stopPropagation để không navigate khi click star.
 * - Idempotent backend: click nhanh/lặp không gây lỗi.
 */
export function BookmarkButton({
  examId,
  initialBookmarked = false,
  size = 16,
  onToggle,
  className,
  style,
}: Props) {
  const { message } = App.useApp();
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [busy, setBusy] = useState(false);

  const handleClick = async (e: React.MouseEvent) => {
    // Ngăn click bubble lên các thẻ <Link> bao ngoài (list → detail / attempt).
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    const next = !bookmarked;
    // Optimistic: cập nhật UI ngay, rollback nếu fail.
    setBookmarked(next);
    try {
      if (next) {
        await apiFetch(`/exams/${examId}/bookmark`, { method: 'POST' });
        message.success('Đã lưu đề');
      } else {
        await apiFetch(`/exams/${examId}/bookmark`, { method: 'DELETE' });
        message.success('Đã bỏ lưu');
      }
      onToggle?.(next);
    } catch (err) {
      setBookmarked(!next); // rollback
      message.error(err instanceof Error ? err.message : 'Thao tác thất bại');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Tooltip title={bookmarked ? 'Bỏ lưu' : 'Lưu đề để ôn tập sau'} placement="top">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-label={bookmarked ? 'Bỏ lưu đề' : 'Lưu đề'}
        aria-pressed={bookmarked}
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: size + 12,
          height: size + 12,
          border: 'none',
          background: 'transparent',
          cursor: busy ? 'wait' : 'pointer',
          color: bookmarked ? '#ef4444' : 'rgba(0,0,0,0.45)',
          fontSize: size,
          padding: 0,
          borderRadius: 999,
          transition: 'background 0.15s, color 0.15s',
          ...style,
        }}
        onMouseEnter={(e) => {
          if (!busy) e.currentTarget.style.background = 'rgba(239,68,68,0.08)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
      >
        {bookmarked ? <HeartFilled /> : <HeartOutlined />}
      </button>
    </Tooltip>
  );
}
