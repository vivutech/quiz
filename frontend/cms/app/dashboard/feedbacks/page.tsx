'use client';

import { CheckOutlined } from '@ant-design/icons';
import { Button, Table, Tag, Typography, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch, getSessionUser } from '@/lib/api';

type Row = {
  id: string;
  content: string;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  user: { fullName: string; email: string };
};

export default function FeedbacksPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const role = getSessionUser()?.role;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Row[]>('/feedbacks');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resolve = async (id: string) => {
    try {
      await apiFetch(`/feedbacks/${id}/resolve`, { method: 'PATCH' });
      message.success('Đã đánh dấu xử lý');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  return (
    <div>
      <Typography.Title level={4}>Phản hồi</Typography.Title>
      <Typography.Paragraph type="secondary">Phản hồi từ học viên / người dùng.</Typography.Paragraph>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={{ pageSize: 10 }}
        columns={[
          { title: 'Người gửi', render: (_, r) => `${r.user.fullName} (${r.user.email})` },
          { title: 'Nội dung', dataIndex: 'content', ellipsis: true },
          {
            title: 'TT',
            dataIndex: 'status',
            width: 110,
            render: (s: string) => <Tag color={s === 'RESOLVED' ? 'green' : 'gold'}>{s}</Tag>,
          },
          { title: 'Gửi lúc', dataIndex: 'createdAt', width: 200 },
          {
            title: '',
            width: 120,
            render: (_, r) =>
              role === 'ADMIN' && r.status === 'PENDING' ? (
                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => resolve(r.id)}>
                  Xử lý
                </Button>
              ) : null,
          },
        ]}
      />
    </div>
  );
}
