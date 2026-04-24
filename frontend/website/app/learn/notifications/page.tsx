'use client';

import { BellOutlined, CheckOutlined, InboxOutlined } from '@ant-design/icons';
import { App, Button, Empty, Segmented, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchNotifications,
  formatRelativeTime,
  markAllNotificationsRead,
  markNotificationRead,
  notificationTypeLabel,
  type NotificationItem,
  type NotificationType,
} from '@/lib/notifications';

type FilterKey = 'all' | 'unread' | NotificationType;

const FILTERS: { value: FilterKey; label: string }[] = [
  { value: 'all',               label: 'Tất cả' },
  { value: 'unread',            label: 'Chưa đọc' },
  { value: 'EXAM_PUBLISHED',    label: 'Đề mới' },
  { value: 'ATTEMPT_GRADED',    label: 'Có điểm' },
  { value: 'CONTEST_STARTING',  label: 'Cuộc thi' },
  { value: 'ANNOUNCEMENT',      label: 'Thông báo' },
];

/** Page size — comfortable for a "latest first" inbox; "Tải thêm" at the bottom. */
const PAGE_SIZE = 50;

export default function NotificationsPage() {
  const { message } = App.useApp();
  const router = useRouter();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async (f: FilterKey) => {
    setLoading(true);
    try {
      const query =
        f === 'all'
          ? { limit: PAGE_SIZE }
          : f === 'unread'
          ? { unreadOnly: true, limit: PAGE_SIZE }
          : { type: f, limit: PAGE_SIZE };
      const rows = await fetchNotifications(query);
      setItems(rows);
    } catch (err) {
      message.error((err as Error).message || 'Không tải được thông báo');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(filter);
  }, [filter, load]);

  const unreadCount = useMemo(() => items.filter((x) => !x.isRead).length, [items]);

  const handleOpen = async (n: NotificationItem) => {
    if (!n.isRead) {
      setBusyId(n.id);
      try {
        await markNotificationRead(n.id);
        setItems((prev) =>
          prev.map((x) => (x.id === n.id ? { ...x, isRead: true, readAt: new Date().toISOString() } : x)),
        );
      } catch {
        /* ignore */
      } finally {
        setBusyId(null);
      }
    }
    if (n.link) router.push(n.link);
  };

  const handleMarkOneRead = async (e: React.MouseEvent, n: NotificationItem) => {
    e.stopPropagation();
    if (n.isRead || busyId === n.id) return;
    setBusyId(n.id);
    try {
      await markNotificationRead(n.id);
      setItems((prev) =>
        prev.map((x) => (x.id === n.id ? { ...x, isRead: true, readAt: new Date().toISOString() } : x)),
      );
    } catch (err) {
      message.error((err as Error).message || 'Không thể đánh dấu đã đọc');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAll = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setItems((prev) => prev.map((x) => ({ ...x, isRead: true, readAt: x.readAt || new Date().toISOString() })));
      message.success('Đã đánh dấu tất cả thông báo là đã đọc');
    } catch (err) {
      message.error((err as Error).message || 'Không thể đánh dấu tất cả đã đọc');
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="notifPage">
      <header className="notifPageHead">
        <div className="notifPageHeadLeft">
          <div className="notifPageIcon" aria-hidden>
            <BellOutlined />
          </div>
          <div>
            <Typography.Title level={3} className="notifPageTitle">
              Thông báo
            </Typography.Title>
            <Typography.Text type="secondary">
              Cập nhật về đề mới, kết quả chấm bài và hoạt động hệ thống.
            </Typography.Text>
          </div>
        </div>
        <Button
          type="primary"
          icon={<CheckOutlined />}
          disabled={unreadCount === 0 || markingAll}
          loading={markingAll}
          onClick={handleMarkAll}
        >
          Đánh dấu tất cả đã đọc
        </Button>
      </header>

      <div className="notifPageToolbar">
        <Segmented
          value={filter}
          onChange={(v) => setFilter(v as FilterKey)}
          options={FILTERS.map((f) => ({ label: f.label, value: f.value }))}
        />
      </div>

      <section className="notifPageList" aria-busy={loading}>
        {loading ? (
          <div className="notifPageLoading">
            <Spin />
          </div>
        ) : items.length === 0 ? (
          <div className="notifPageEmpty">
            <Empty
              image={<InboxOutlined style={{ fontSize: 44, color: 'rgba(15,23,42,0.25)' }} />}
              imageStyle={{ height: 60 }}
              description={
                filter === 'unread'
                  ? 'Không có thông báo chưa đọc'
                  : 'Chưa có thông báo nào trong mục này'
              }
            >
              {filter !== 'all' && (
                <Button type="link" onClick={() => setFilter('all')}>
                  Xem tất cả
                </Button>
              )}
            </Empty>
          </div>
        ) : (
          <ul className="notifPageRows" role="list">
            {items.map((n) => {
              const busy = busyId === n.id;
              const onActivate = () => {
                if (!busy) handleOpen(n);
              };
              return (
                <li key={n.id}>
                  <div
                    role="button"
                    tabIndex={busy ? -1 : 0}
                    aria-disabled={busy || undefined}
                    className={`notifRow${n.isRead ? '' : ' notifRowUnread'}${busy ? ' notifRowBusy' : ''}`}
                    onClick={onActivate}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onActivate();
                      }
                    }}
                  >
                    {!n.isRead && <span className="notifRowDot" aria-label="Chưa đọc" />}
                    <div className="notifRowBody">
                      <div className="notifRowTop">
                        <Tag color="blue" className="notifRowTag">
                          {notificationTypeLabel(n.type)}
                        </Tag>
                        <span className="notifRowTime">{formatRelativeTime(n.createdAt)}</span>
                      </div>
                      <div className="notifRowTitle">{n.title}</div>
                      {n.body ? <div className="notifRowText">{n.body}</div> : null}
                      {n.link ? (
                        <div className="notifRowLinkHint">
                          <Link href={n.link} onClick={(e) => e.stopPropagation()}>
                            Mở liên kết →
                          </Link>
                        </div>
                      ) : null}
                    </div>
                    {!n.isRead && (
                      <Button
                        size="small"
                        type="text"
                        icon={<CheckOutlined />}
                        onClick={(e) => handleMarkOneRead(e, n)}
                        loading={busy}
                        className="notifRowMark"
                        aria-label="Đánh dấu đã đọc"
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
