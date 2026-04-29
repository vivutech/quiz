'use client';

/**
 * MyFollowedTopicsSection — profile-page tile that lists every topic the
 * user currently follows, with inline unfollow + a link to /learn/topics
 * to discover more.
 *
 * Renders a compact version (no full-bleed cards) since it lives inside
 * the profile page's narrow column. Each row is a clickable Link to the
 * topic's detail page; the unfollow button stops propagation so the link
 * doesn't fire on button click.
 */

import { CheckCircleFilled, MinusCircleOutlined, RightOutlined } from '@ant-design/icons';
import { App, Button, Card, Empty, Skeleton, Tag, Typography } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Text } = Typography;

const PLACEHOLDER_EMOJIS = ['📚', '💡', '🎯', '🧠', '⚖️', '📊', '💻', '📝', '🔬', '🌐', '🎨', '🏛️'];

function emojiForTopic(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PLACEHOLDER_EMOJIS[h % PLACEHOLDER_EMOJIS.length];
}

type FollowedRow = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  followerCount: number;
  category: { id: string; name: string };
  followedAt: string;
};

export function MyFollowedTopicsSection() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<FollowedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch<FollowedRow[]>('/topics/feed/me/followed');
      setRows(r);
    } catch {
      // silent — leave previous state if refresh fails
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onUnfollow = useCallback(
    async (id: string, name: string) => {
      setPendingId(id);
      // Optimistic remove
      const prev = rows;
      setRows((cur) => cur.filter((r) => r.id !== id));
      try {
        await apiFetch(`/topics/feed/${id}/follow`, { method: 'DELETE' });
        message.success(`Đã bỏ theo dõi "${name}"`);
      } catch (e) {
        // Revert
        setRows(prev);
        message.error(e instanceof Error ? e.message : 'Không bỏ theo dõi được');
      } finally {
        setPendingId(null);
      }
    },
    [rows, message],
  );

  return (
    <Card
      title={
        <span style={{ fontSize: 14, fontWeight: 600 }}>
          <CheckCircleFilled style={{ color: '#1d8fcf', marginRight: 6 }} />
          Chủ đề tôi theo dõi
          {!loading && rows.length > 0 && (
            <Tag
              bordered={false}
              style={{
                marginLeft: 8,
                fontSize: 11,
                background: 'rgba(29,143,207,0.10)',
                color: '#1d8fcf',
              }}
            >
              {rows.length}
            </Tag>
          )}
        </span>
      }
      extra={
        <Link href="/learn/topics" style={{ fontSize: 13, color: '#1d8fcf' }}>
          Khám phá <RightOutlined style={{ fontSize: 10 }} />
        </Link>
      }
      style={{ borderRadius: 14 }}
      styles={{ body: { padding: 0 } }}
    >
      {loading ? (
        <div style={{ padding: 16 }}>
          <Skeleton active paragraph={{ rows: 3 }} />
        </div>
      ) : rows.length === 0 ? (
        <div style={{ padding: '32px 16px' }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Text type="secondary" style={{ fontSize: 13 }}>
                Bạn chưa theo dõi chủ đề nào
              </Text>
            }
          >
            <Link href="/learn/topics">
              <Button type="primary" size="small" style={{ background: '#1d8fcf', borderColor: '#1d8fcf' }}>
                Khám phá chủ đề
              </Button>
            </Link>
          </Empty>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {rows.map((row, i) => (
            <FollowedRowItem
              key={row.id}
              row={row}
              isLast={i === rows.length - 1}
              loading={pendingId === row.id}
              onUnfollow={() => onUnfollow(row.id, row.name)}
            />
          ))}
        </div>
      )}
    </Card>
  );
}

function FollowedRowItem({
  row,
  isLast,
  loading,
  onUnfollow,
}: {
  row: FollowedRow;
  isLast: boolean;
  loading: boolean;
  onUnfollow: () => void;
}) {
  return (
    <Link
      href={row.slug ? `/learn/topics/${row.slug}` : '#'}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 16px',
        borderBottom: isLast ? 'none' : '1px solid var(--learn-border, rgba(15,23,42,0.06))',
        textDecoration: 'none',
        color: 'inherit',
        transition: 'background 140ms ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(29,143,207,0.04)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent';
      }}
    >
      {/* Thumb */}
      <div
        style={{
          width: 44,
          height: 44,
          borderRadius: 10,
          background: row.imageUrl
            ? '#f8fafc'
            : 'linear-gradient(135deg, rgba(29,143,207,0.12) 0%, rgba(29,143,207,0.04) 100%)',
          color: '#1d8fcf',
          fontSize: 22,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          overflow: 'hidden',
          position: 'relative',
        }}
      >
        {row.imageUrl ? (
          <Image
            src={row.imageUrl}
            alt=""
            fill
            sizes="44px"
            style={{ objectFit: 'cover' }}
          />
        ) : (
          <span aria-hidden>{emojiForTopic(row.id)}</span>
        )}
      </div>

      {/* Title + meta */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 14,
            fontWeight: 600,
            color: 'var(--ink-900)',
            display: '-webkit-box',
            WebkitLineClamp: 1,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {row.name}
        </div>
        <div style={{ fontSize: 11, color: 'var(--ink-500)', marginTop: 2 }}>
          {row.category.name} · {row.followerCount.toLocaleString('vi-VN')} người theo dõi
        </div>
      </div>

      {/* Unfollow */}
      <Button
        size="small"
        icon={<MinusCircleOutlined />}
        loading={loading}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onUnfollow();
        }}
        style={{
          borderRadius: 8,
          color: '#dc2626',
          borderColor: 'rgba(220,38,38,0.30)',
          background: '#fff',
          fontWeight: 500,
        }}
      >
        Bỏ theo dõi
      </Button>
    </Link>
  );
}
