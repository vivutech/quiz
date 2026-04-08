'use client';

import { EyeOutlined } from '@ant-design/icons';
import { Button, Table, Tag, Typography, message } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Row = {
  id: string;
  status: string;
  endTime: string | null;
  exam: { id: string; title: string };
  user: { fullName: string; email: string };
};

const ATTEMPT_STATUS_LABELS: Record<string, string> = {
  IN_PROGRESS: 'Đang làm',
  SUBMITTED: 'Đã nộp',
  PENDING_GRADING: 'Chờ chấm',
  COMPLETED: 'Hoàn thành',
  EXPIRED: 'Hết giờ',
};

export default function GradingListPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Row[]>('/attempts/pending-grading');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <Typography.Title level={4}>Chấm bài</Typography.Title>
      <Typography.Paragraph type="secondary">
        Các lượt thi ở trạng thái PENDING_GRADING (tự luận / bài tập cần chấm tay). Mở chi tiết để nhập điểm và hoàn tất.
      </Typography.Paragraph>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={{ pageSize: 12 }}
        columns={[
          { title: 'Đề thi', dataIndex: ['exam', 'title'] },
          { title: 'Học viên', render: (_, r) => `${r.user.fullName} (${r.user.email})` },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            width: 160,
            render: (s: string) => <Tag color="orange">{ATTEMPT_STATUS_LABELS[s] ?? s}</Tag>,
          },
          { title: 'Nộp lúc', dataIndex: 'endTime', width: 200 },
          {
            title: '',
            width: 120,
            render: (_, r) => (
              <Link href={`/dashboard/grading/${r.id}`}>
                <Button type="primary" size="small" icon={<EyeOutlined />}>
                  Mở chấm
                </Button>
              </Link>
            ),
          },
        ]}
      />
    </div>
  );
}
