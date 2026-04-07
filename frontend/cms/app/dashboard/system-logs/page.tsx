'use client';

import { Table, Typography, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch, getSessionUser } from '@/lib/api';

type Row = {
  id: string;
  action: string;
  endpoint: string;
  createdAt: string;
  user: { email: string; fullName: string; role: string };
};

export default function SystemLogsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const role = getSessionUser()?.role;

  const load = useCallback(async () => {
    if (role !== 'ADMIN') return;
    setLoading(true);
    try {
      const data = await apiFetch<Row[]>('/system-logs?limit=80');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    load();
  }, [load]);

  if (role !== 'ADMIN') {
    return <Typography.Text type="danger">Chỉ ADMIN xem nhật ký.</Typography.Text>;
  }

  return (
    <div>
      <Typography.Title level={4}>Nhật ký đăng nhập</Typography.Title>
      <Typography.Paragraph type="secondary">system_logs — hành động LOGIN và endpoint.</Typography.Paragraph>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={{ pageSize: 15 }}
        columns={[
          { title: 'Thời gian', dataIndex: 'createdAt', width: 200 },
          { title: 'Người dùng', render: (_, r) => `${r.user.fullName} (${r.user.email})` },
          { title: 'Hành động', dataIndex: 'action', width: 100 },
          { title: 'Endpoint', dataIndex: 'endpoint', ellipsis: true },
        ]}
      />
    </div>
  );
}
