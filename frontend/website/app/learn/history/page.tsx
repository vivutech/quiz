'use client';

import { Button, Card, Empty, Input, Segmented, Space, Table, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { attemptStatusLabel } from '@/lib/learn-exam';
import { PageHeader } from '@/components/learn/PageHeader';

type Row = {
  id: string;
  status: string;
  startTime: string;
  endTime: string | null;
  totalScore: string | null;
  exam: { title: string };
  departmentAtAttempt?: { id: string; name: string } | null;
};

function fmtTime(s: string | null | undefined): string {
  if (!s) return '—';
  // API trả ISO string, hiển thị nhanh theo locale
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s);
  return d.toLocaleString('vi-VN');
}

function durationMins(start: string, end: string | null): string {
  if (!start || !end) return '—';
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return '—';
  const mins = Math.round((b - a) / 60000);
  return `${mins} phút`;
}

export default function HistoryPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'ALL' | Row['status']>('ALL');

  useEffect(() => {
    apiFetch<Row[]>('/attempts/me')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return [...rows]
      .filter((r) => {
        if (status !== 'ALL' && r.status !== status) return false;
        if (qq && !r.exam.title.toLowerCase().includes(qq) && !r.id.toLowerCase().includes(qq)) return false;
        return true;
      })
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
  }, [rows, q, status]);

  return (
    <div>
      <PageHeader
        title="Lịch sử luyện tập"
        subtitle="Các lượt thi đã tạo. Mở xem để xem đáp án đã nộp / điểm / nhận xét."
        crumbs={[{ label: 'Ôn luyện', href: '/learn' }, { label: 'Lịch sử' }]}
      />

      <Card style={{ borderRadius: 14 }}>
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Input.Search
              allowClear
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên đề hoặc mã lượt…"
              style={{ minWidth: 260, flex: 1 }}
            />
            <Segmented
              value={status}
              onChange={(v) => setStatus(v as typeof status)}
              options={[
                { label: 'Tất cả', value: 'ALL' },
                { label: 'Đang làm', value: 'IN_PROGRESS' },
                { label: 'Hoàn thành', value: 'COMPLETED' },
                { label: 'Chờ chấm', value: 'PENDING_GRADING' },
                { label: 'Hết giờ', value: 'EXPIRED' },
              ]}
            />
          </Space>

          {!loading && filtered.length === 0 ? (
            <Empty description="Chưa có lượt thi phù hợp bộ lọc" />
          ) : (
            <Table<Row>
              size="middle"
              rowKey="id"
              loading={loading}
              dataSource={filtered}
              pagination={{ pageSize: 10 }}
              columns={[
                {
                  title: 'Đề',
                  dataIndex: ['exam', 'title'],
                  render: (t: string, r) => (
                    <Space direction="vertical" size={2}>
                      <Typography.Text strong>{t}</Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        Mã lượt: {r.id}
                      </Typography.Text>
                    </Space>
                  ),
                },
                {
                  title: 'Trạng thái',
                  dataIndex: 'status',
                  width: 140,
                  render: (s: string) => <Tag>{attemptStatusLabel(s)}</Tag>,
                },
                {
                  title: 'Đơn vị (lúc thi)',
                  width: 160,
                  ellipsis: true,
                  render: (_, r) => r.departmentAtAttempt?.name ?? '—',
                },
                {
                  title: 'Thời gian',
                  width: 220,
                  render: (_, r) => (
                    <Space direction="vertical" size={2}>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        Bắt đầu: {fmtTime(r.startTime)}
                      </Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        Kết thúc: {fmtTime(r.endTime)}
                      </Typography.Text>
                    </Space>
                  ),
                },
                {
                  title: 'KQ',
                  width: 130,
                  render: (_, r) =>
                    r.totalScore != null ? <Tag color="green">Điểm: {r.totalScore}</Tag> : <Tag>—</Tag>,
                },
                {
                  title: 'Thời lượng',
                  width: 110,
                  render: (_, r) => <Typography.Text>{durationMins(r.startTime, r.endTime)}</Typography.Text>,
                },
                {
                  title: '',
                  width: 120,
                  render: (_, r) => (
                    <Link href={`/learn/history/${r.id}`}>
                      <Button type="link">Xem chi tiết</Button>
                    </Link>
                  ),
                },
              ]}
            />
          )}
        </Space>
      </Card>
    </div>
  );
}
