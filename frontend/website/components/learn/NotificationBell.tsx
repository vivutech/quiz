'use client';

import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import { Badge, Button, Empty, Popover, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchNotifications,
  fetchUnreadCount,
  formatRelativeTime,
  markAllNotificationsRead,
  markNotificationRead,
  notificationTypeLabel,
  type NotificationItem,
} from '@/lib/notifications';

/** Cadence for refreshing the unread badge when the popover is closed. */
const POLL_INTERVAL_MS = 30_000;
/** Max rows rendered in the dropdown — keep it compact; full list lives on /learn/notifications. */
const BELL_LIST_LIMIT = 8;

/**
 * Header notification bell — live badge + preview popover.
 *
 * Only renders for authenticated sessions; the parent (`LearnHeader`) is always
 * mounted under an authenticated shell, so we don't guard against anon here.
 */
export function NotificationBell() {
  const router = useRouter();

  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  // Poll guard: avoid racing an in-flight refresh and avoid polling when tab is hidden.
  const inFlightRef = useRef(false);

  const refreshCount = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    try {
      const n = await fetchUnreadCount();
      setUnread(n);
    } catch {
      /* silent: badge just stays at last known value */
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  const refreshList = useCallback(async () => {
    setLoadingList(true);
    try {
      const rows = await fetchNotifications({ limit: BELL_LIST_LIMIT });
      setItems(rows);
    } catch {
      setItems([]);
    } finally {
      setLoadingList(false);
    }
  }, []);

  // Initial fetch + polling while visible.
  useEffect(() => {
    refreshCount();
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      refreshCount();
    };
    const timer = window.setInterval(tick, POLL_INTERVAL_MS);
    const onVis = () => {
      if (document.visibilityState === 'visible') refreshCount();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [refreshCount]);

  // Load list whenever the popover opens.
  useEffect(() => {
    if (open) refreshList();
  }, [open, refreshList]);

  const handleItemClick = async (n: NotificationItem) => {
    setOpen(false);
    // Mark-as-read is best-effort; don't block navigation.
    if (!n.isRead) {
      setBusyId(n.id);
      try {
        await markNotificationRead(n.id);
        setUnread((c) => Math.max(0, c - 1));
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, isRead: true, readAt: new Date().toISOString() } : x)),
        );
      } catch {
        /* ignore */
      } finally {
        setBusyId(null);
      }
    }
    if (n.link) {
      router.push(n.link);
    } else {
      router.push('/learn/notifications');
    }
  };

  const handleMarkAll = async () => {
    if (unread === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setUnread(0);
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true, readAt: x.readAt || new Date().toISOString() })));
    } catch {
      /* ignore */
    } finally {
      setMarkingAll(false);
    }
  };

  const content = (
    <div className="notifPopover" role="region" aria-label="Thông báo gần đây">
      <div className="notifPopoverHead">
        <Typography.Text strong>Thông báo</Typography.Text>
        <Button
          type="link"
          size="small"
          icon={<CheckOutlined />}
          disabled={unread === 0 || markingAll}
          loading={markingAll}
          onClick={handleMarkAll}
        >
          Đánh dấu đã đọc
        </Button>
      </div>

      <div className="notifPopoverList">
        {loadingList ? (
          <div className="notifPopoverLoading">
            <Spin size="small" />
          </div>
        ) : items.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông báo" />
        ) : (
          items.map((n) => (
            <button
              key={n.id}
              type="button"
              className={`notifItem${n.isRead ? '' : ' notifItemUnread'}`}
              onClick={() => handleItemClick(n)}
              disabled={busyId === n.id}
            >
              {!n.isRead && <span className="notifItemDot" aria-hidden />}
              <div className="notifItemBody">
                <div className="notifItemTop">
                  <Tag color="blue" className="notifItemTag">
                    {notificationTypeLabel(n.type)}
                  </Tag>
                  <span className="notifItemTime">{formatRelativeTime(n.createdAt)}</span>
                </div>
                <div className="notifItemTitle">{n.title}</div>
                {n.body ? <div className="notifItemText">{n.body}</div> : null}
              </div>
            </button>
          ))
        )}
      </div>

      <div className="notifPopoverFoot">
        <Link href="/learn/notifications" onClick={() => setOpen(false)}>
          Xem tất cả
        </Link>
      </div>
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={setOpen}
      placement="bottomRight"
      arrow={false}
      overlayClassName="notifPopoverOverlay"
      destroyOnHidden
    >
      <Badge count={unread} size="small" overflowCount={99}>
        <button type="button" className="learnHeaderBell" aria-label="Thông báo">
          <BellOutlined />
        </button>
      </Badge>
    </Popover>
  );
}
