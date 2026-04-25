'use client';

import {
  ClockCircleOutlined,
  FireOutlined,
  HeartOutlined,
  ReadOutlined,
  RightOutlined,
  TeamOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { App, Card, Empty, Input, Segmented, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { BookmarkButton } from '@/components/learn/BookmarkButton';
import { formatExamAvailability, formatExamDepartments } from '@/lib/learn-exam';

type SavedExam = {
  id: string;
  title: string;
  type: 'PRACTICE' | 'MOCK' | 'CONTEST';
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  examDepartments?: { department: { id: string; name: string } }[];
  _count?: { attempts?: number };
  bookmarkedAt: string;
  isBookmarked: true;
};

const TYPE_LABELS: Record<string, { label: string; color: string }> = {
  PRACTICE: { label: 'Ôn luyện', color: 'blue' },
  MOCK: { label: 'Thi thử', color: 'volcano' },
  CONTEST: { label: 'Cuộc thi', color: 'gold' },
};

export default function SavedExamsPage() {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<SavedExam[]>([]);
  const [filterType, setFilterType] = useState<'ALL' | 'PRACTICE' | 'MOCK'>('ALL');
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await apiFetch<SavedExam[]>('/exams/bookmarks/me');
      setItems(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được danh sách đề đã lưu');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return items.filter((e) => {
      if (filterType !== 'ALL' && e.type !== filterType) return false;
      if (kw && !e.title.toLowerCase().includes(kw)) return false;
      return true;
    });
  }, [items, filterType, search]);

  const handleToggle = (examId: string, nextBookmarked: boolean) => {
    // Sau khi bỏ ghim từ trang này, xoá khỏi list để UX tức thời.
    if (!nextBookmarked) {
      setItems((prev) => prev.filter((x) => x.id !== examId));
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div>
        <Typography.Title level={3} style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
          <HeartOutlined style={{ color: '#ef4444' }} />
          Đề đã lưu
        </Typography.Title>
        <Typography.Text type="secondary">
          Các đề bạn đánh dấu để làm lại hoặc ôn tập sau.
        </Typography.Text>
      </div>

      {/* Filter bar */}
      <Card
        styles={{ body: { padding: 12 } }}
        style={{ borderRadius: 12, border: '1px solid var(--learn-border)' }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <Segmented
            value={filterType}
            onChange={(v) => setFilterType(v as typeof filterType)}
            options={[
              { label: `Tất cả (${items.length})`, value: 'ALL' },
              { label: `Ôn luyện (${items.filter((x) => x.type === 'PRACTICE').length})`, value: 'PRACTICE' },
              { label: `Thi thử (${items.filter((x) => x.type === 'MOCK').length})`, value: 'MOCK' },
            ]}
          />
          <Input.Search
            allowClear
            placeholder="Tìm theo tên đề..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 320, marginLeft: 'auto' }}
          />
        </div>
      </Card>

      {/* List */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '64px 0' }}>
          <Spin />
        </div>
      ) : filtered.length === 0 ? (
        <Card style={{ borderRadius: 12 }}>
          <Empty
            description={
              items.length === 0 ? (
                <span>
                  Chưa có đề nào được lưu. Vào <Link href="/learn">Trang chủ</Link>,{' '}
                  <Link href="/learn/practice">Ôn luyện</Link> hoặc{' '}
                  <Link href="/learn/exams">Thi thử</Link> và bấm <HeartOutlined style={{ color: '#ef4444' }} /> trên
                  card để lưu đề.
                </span>
              ) : (
                'Không có đề nào khớp với bộ lọc hiện tại.'
              )
            }
          />
        </Card>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: 14,
          }}
        >
          {filtered.map((e) => (
            <SavedExamCard key={e.id} exam={e} onToggle={handleToggle} />
          ))}
        </div>
      )}
    </div>
  );
}

function SavedExamCard({
  exam,
  onToggle,
}: {
  exam: SavedExam;
  onToggle: (examId: string, nextBookmarked: boolean) => void;
}) {
  const avail = formatExamAvailability(exam.availableFrom, exam.availableUntil);
  const deptText = formatExamDepartments(exam.examDepartments);
  const tag = TYPE_LABELS[exam.type] || { label: exam.type, color: 'default' };
  const displayTitle = exam.title.replace(/^SEED:\s*/i, '');
  const attemptCount = exam._count?.attempts ?? 0;
  const bookmarkedDate = new Date(exam.bookmarkedAt).toLocaleDateString('vi-VN');

  return (
    <Card
      hoverable
      style={{
        borderRadius: 14,
        border: '1px solid var(--learn-border)',
        position: 'relative',
        height: '100%',
      }}
      styles={{ body: { padding: 16, display: 'flex', flexDirection: 'column', gap: 10, height: '100%' } }}
    >
      <BookmarkButton
        examId={exam.id}
        initialBookmarked
        onToggle={(next) => onToggle(exam.id, next)}
        style={{ position: 'absolute', top: 8, right: 8, zIndex: 2 }}
      />

      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, paddingRight: 32 }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            background: 'rgba(239,68,68,0.1)',
            color: '#ef4444',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            flexShrink: 0,
          }}
        >
          <ReadOutlined />
        </div>
        <Typography.Paragraph
          strong
          ellipsis={{ rows: 2 }}
          style={{ margin: 0, fontSize: 15, color: 'var(--ink-800)' }}
        >
          {displayTitle}
        </Typography.Paragraph>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        <Tag color={tag.color} style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}>
          {tag.label}
        </Tag>
        {avail.canStart ? (
          <Tag color="success" style={{ margin: 0, borderRadius: 999 }}>
            Sẵn sàng
          </Tag>
        ) : (
          <Tag color="default" style={{ margin: 0, borderRadius: 999 }}>
            {avail.shortLabel || 'Ngoài giờ'}
          </Tag>
        )}
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 10,
          fontSize: 12,
          color: 'var(--ink-600)',
        }}
      >
        {exam.timeLimitMins ? (
          <span>
            <ClockCircleOutlined /> {exam.timeLimitMins} phút
          </span>
        ) : null}
        {attemptCount > 0 ? (
          <span>
            <FireOutlined style={{ color: '#f59e0b' }} /> {attemptCount.toLocaleString('vi-VN')} lượt
          </span>
        ) : null}
        {exam.maxAttemptsPerUser != null ? (
          <span>
            <TrophyOutlined /> {exam.maxAttemptsPerUser} lần
          </span>
        ) : null}
        <span>
          <TeamOutlined /> {deptText || 'Mọi đơn vị'}
        </span>
      </div>

      <div
        style={{
          marginTop: 'auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          paddingTop: 4,
        }}
      >
        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
          Lưu ngày {bookmarkedDate}
        </Typography.Text>
        {avail.canStart ? (
          <Link
            href={`/learn/attempt/start?examId=${exam.id}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              color: '#2563eb',
              fontWeight: 600,
              fontSize: 13,
            }}
          >
            Bắt đầu <RightOutlined style={{ fontSize: 10 }} />
          </Link>
        ) : (
          <Typography.Text disabled style={{ fontSize: 13 }}>
            Chưa mở
          </Typography.Text>
        )}
      </div>
    </Card>
  );
}
