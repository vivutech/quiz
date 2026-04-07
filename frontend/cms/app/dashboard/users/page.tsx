'use client';

import { Select, Space, Table, Tag, Typography, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Row = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  department: { name: string } | null;
};

export default function UsersPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Row[]>('/users');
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

  const patch = async (id: string, patch: { role?: string; status?: string }) => {
    try {
      await apiFetch(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(patch) });
      message.success('Đã cập nhật');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  return (
    <div>
      <Typography.Title level={4}>Người dùng</Typography.Title>
      <Typography.Paragraph type="secondary">Chỉ ADMIN. Thay đổi vai trò / trạng thái tài khoản.</Typography.Paragraph>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={{ pageSize: 12 }}
        columns={[
          { title: 'Họ tên', dataIndex: 'fullName' },
          { title: 'Email', dataIndex: 'email' },
          {
            title: 'Vai trò',
            dataIndex: 'role',
            render: (role: string, r) => (
              <Select
                value={role}
                style={{ width: 130 }}
                onChange={(v) => patch(r.id, { role: v })}
                options={[
                  { value: 'ADMIN', label: 'ADMIN' },
                  { value: 'TEACHER', label: 'TEACHER' },
                  { value: 'STUDENT', label: 'STUDENT' },
                ]}
              />
            ),
          },
          {
            title: 'TT',
            dataIndex: 'status',
            width: 130,
            render: (status: string, r) => (
              <Select
                value={status}
                style={{ width: 120 }}
                onChange={(v) => patch(r.id, { status: v })}
                options={[
                  { value: 'ACTIVE', label: 'ACTIVE' },
                  { value: 'INACTIVE', label: 'INACTIVE' },
                ]}
              />
            ),
          },
          {
            title: 'Đơn vị',
            render: (_, r) => r.department?.name || <Tag>—</Tag>,
          },
        ]}
      />
    </div>
  );
}
