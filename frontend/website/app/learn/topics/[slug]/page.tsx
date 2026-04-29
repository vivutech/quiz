'use client';

/**
 * /learn/topics/[slug] — Topic detail.
 *
 * Hero: cover image (16:9 banner), title, description, follower count,
 * follow button. Below: stub section "Đề thi liên quan" — will be wired
 * to a real /topics/feed/by-slug/:slug/exams endpoint in Phase 4 (when
 * personalization is built into the existing /exams query).
 *
 * Why a stub instead of empty: shows the user "we're building this" so
 * the slug page never feels broken / under-built, just incomplete in the
 * acceptable way (per skill `empty-data-state` rule).
 */

import { ArrowLeftOutlined, BulbOutlined, TeamOutlined } from '@ant-design/icons';
import { App, Button, Skeleton, Tag, Typography } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageShell } from '@/components/learn/shell';
import { FollowButton } from '@/components/topics/FollowButton';

const { Title, Paragraph, Text } = Typography;

const PLACEHOLDER_EMOJIS = ['📚', '💡', '🎯', '🧠', '⚖️', '📊', '💻', '📝', '🔬', '🌐', '🎨', '🏛️'];

function emojiForTopic(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PLACEHOLDER_EMOJIS[h % PLACEHOLDER_EMOJIS.length];
}

type TopicDetail = {
  id: string;
  slug: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  followerCount: number;
  status: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
  category: { id: string; name: string };
  createdAt: string;
  isFollowedByMe: boolean;
};

export default function TopicDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { message } = App.useApp();
  const slug = typeof params?.slug === 'string' ? params.slug : '';

  const [topic, setTopic] = useState<TopicDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    (async () => {
      try {
        const r = await apiFetch<TopicDetail>(`/topics/feed/by-slug/${slug}`);
        if (!cancelled) setTopic(r);
      } catch (e) {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : '';
        if (msg.toLowerCase().includes('không tìm thấy') || msg.includes('404')) {
          setNotFound(true);
        } else {
          message.error(msg || 'Không tải được chủ đề');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug, message]);

  if (loading) {
    return (
      <PageShell>
        <div style={{ marginBottom: 12 }}>
          <Link href="/learn/topics" style={{ color: '#1d8fcf', fontSize: 13 }}>
            <ArrowLeftOutlined /> Quay lại danh sách chủ đề
          </Link>
        </div>
        <div
          style={{
            background: '#fff',
            borderRadius: 18,
            overflow: 'hidden',
            border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
          }}
        >
          <Skeleton.Image active style={{ width: '100%', height: 220 }} />
          <div style={{ padding: 24 }}>
            <Skeleton active paragraph={{ rows: 3 }} title />
          </div>
        </div>
      </PageShell>
    );
  }

  if (notFound || !topic) {
    return (
      <PageShell>
        <div
          style={{
            background: '#fff',
            borderRadius: 14,
            padding: 48,
            textAlign: 'center',
            border: '1px dashed var(--learn-border, rgba(15,23,42,0.12))',
          }}
        >
          <Title level={4} style={{ margin: '0 0 8px' }}>
            Không tìm thấy chủ đề
          </Title>
          <Paragraph type="secondary" style={{ margin: 0 }}>
            Chủ đề có thể đã bị ẩn hoặc không tồn tại.
          </Paragraph>
          <div style={{ marginTop: 18 }}>
            <Button type="primary" onClick={() => router.push('/learn/topics')}>
              Khám phá chủ đề khác
            </Button>
          </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell>
      <div style={{ marginBottom: 12 }}>
        <Link href="/learn/topics" style={{ color: '#1d8fcf', fontSize: 13 }}>
          <ArrowLeftOutlined /> Quay lại danh sách chủ đề
        </Link>
      </div>

      {/* Hero */}
      <div
        style={{
          background: '#fff',
          borderRadius: 18,
          overflow: 'hidden',
          border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
          marginBottom: 20,
        }}
      >
        {/* Cover */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '21 / 8',
            background: topic.imageUrl
              ? '#f8fafc'
              : 'linear-gradient(135deg, rgba(29,143,207,0.18) 0%, rgba(29,143,207,0.04) 100%)',
            color: '#1d8fcf',
            fontSize: 96,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {topic.imageUrl ? (
            <Image
              src={topic.imageUrl}
              alt=""
              fill
              sizes="(max-width: 768px) 100vw, 1200px"
              style={{ objectFit: 'cover' }}
              priority
            />
          ) : (
            <span aria-hidden>{emojiForTopic(topic.id)}</span>
          )}
        </div>

        {/* Body */}
        <div style={{ padding: '24px 28px 26px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Tag
              bordered={false}
              style={{
                margin: 0,
                fontSize: 11,
                padding: '2px 10px',
                background: 'rgba(15,23,42,0.04)',
                fontWeight: 600,
              }}
            >
              {topic.category.name}
            </Tag>
            {topic.status === 'HIDDEN' && (
              <Tag color="default" bordered={false} style={{ margin: 0 }}>
                Bản nháp (admin xem trước)
              </Tag>
            )}
          </div>

          <Title level={2} style={{ margin: '0 0 10px', lineHeight: 1.25 }}>
            {topic.name}
          </Title>

          {topic.description && (
            <Paragraph
              style={{
                margin: '0 0 16px',
                fontSize: 15,
                lineHeight: 1.65,
                color: 'var(--ink-700)',
                maxWidth: 800,
              }}
            >
              {topic.description}
            </Paragraph>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            <Text type="secondary" style={{ fontSize: 14 }}>
              <TeamOutlined style={{ marginRight: 6 }} />
              <strong style={{ color: 'var(--ink-900)' }}>
                {topic.followerCount.toLocaleString('vi-VN')}
              </strong>{' '}
              người đang theo dõi
            </Text>
            <FollowButton
              topicId={topic.id}
              initialFollowed={topic.isFollowedByMe}
              onChange={(followed) =>
                setTopic((prev) =>
                  prev
                    ? {
                        ...prev,
                        isFollowedByMe: followed,
                        followerCount: Math.max(0, prev.followerCount + (followed ? 1 : -1)),
                      }
                    : prev,
                )
              }
            />
          </div>
        </div>
      </div>

      {/* Stub: Đề thi liên quan — wired in Phase 4 */}
      <div
        style={{
          background: '#fff',
          borderRadius: 14,
          padding: 24,
          border: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <BulbOutlined style={{ color: '#1d8fcf' }} />
          <Title level={5} style={{ margin: 0 }}>
            Đề thi liên quan
          </Title>
        </div>
        <Paragraph type="secondary" style={{ margin: 0, fontSize: 14 }}>
          Đề thi và bài ôn luyện cho chủ đề này sẽ sớm được hiển thị tại đây. Trong khi
          chờ, bạn có thể{' '}
          <Link href="/learn/practice/setup" style={{ color: '#1d8fcf' }}>
            tạo phiên ôn nhanh
          </Link>{' '}
          theo chủ đề này từ trang Ôn luyện.
        </Paragraph>
      </div>
    </PageShell>
  );
}
