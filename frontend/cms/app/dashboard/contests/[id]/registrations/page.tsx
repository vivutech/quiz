'use client';

import {
  ArrowLeftOutlined,
  ReloadOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Checkbox,
  Empty,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Registration = {
  id: string;
  registeredAt: string;
  cancelledAt: string | null;
  user: {
    id: string;
    fullName: string;
    email?: string;
    department: { id: string; name: string } | null;
  };
};

const C = { ink: 'rgba(0, 0, 0, 0.88)', primary: '#1d8fcf' };

export default function ContestRegistrationsPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { message } = App.useApp();

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Registration[]>([]);
  const [includeCancelled, setIncludeCancelled] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const qs = includeCancelled ? '?includeCancelled=1' : '';
      const data = await apiFetch<Registration[]>(
        `/contests/${id}/registrations${qs}`,
      );
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được danh sách');
    } finally {
      setLoading(false);
    }
  }, [id, includeCancelled, message]);

  useEffect(() => {
    load();
  }, [load]);

  const columns: ColumnsType<Registration> = [
    {
      title: '#',
      width: 56,
      render: (_v, _r, i) => i + 1,
    },
    {
      title: 'Họ tên',
      dataIndex: ['user', 'fullName'],
      render: (v: string) => <strong>{v}</strong>,
    },
    {
      title: 'Email',
      dataIndex: ['user', 'email'],
      render: (v?: string) =>
        v ? <Typography.Text copyable>{v}</Typography.Text> : '—',
    },
    {
      title: 'Đơn vị',
      dataIndex: ['user', 'department', 'name'],
      render: (v?: string) => v ?? <Typography.Text type="secondary">—</Typography.Text>,
    },
    {
      title: 'Thời điểm ghi danh',
      dataIndex: 'registeredAt',
      render: (v: string) => new Date(v).toLocaleString('vi-VN'),
      sorter: (a, b) =>
        new Date(a.registeredAt).getTime() - new Date(b.registeredAt).getTime(),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'cancelledAt',
      render: (v: string | null) =>
        v ? (
          <Tag color="default" style={{ borderRadius: 999 }}>
            Đã huỷ
          </Tag>
        ) : (
          <Tag color="blue" style={{ borderRadius: 999 }}>
            Đang ghi danh
          </Tag>
        ),
    },
  ];

  const active = rows.filter((r) => !r.cancelledAt).length;
  const cancelled = rows.filter((r) => r.cancelledAt).length;

  return (
    <div style={{ padding: 16 }}>
      <Space
        align="center"
        size={12}
        style={{ marginBottom: 16, flexWrap: 'wrap' }}
      >
        <Link href={`/dashboard/contests/${id}`}>
          <Button icon={<ArrowLeftOutlined />} shape="circle" />
        </Link>
        <TeamOutlined style={{ color: C.primary, fontSize: 20 }} />
        <Typography.Title level={4} style={{ margin: 0, color: C.ink }}>
          Danh sách ghi danh
        </Typography.Title>
        <Tag color="blue" style={{ borderRadius: 999 }}>
          {active} đang ghi danh
        </Tag>
        {cancelled > 0 ? (
          <Tag style={{ borderRadius: 999 }}>{cancelled} đã huỷ</Tag>
        ) : null}
      </Space>

      <Card
        size="small"
        style={{
          borderRadius: 16,
          border: '1px solid rgba(29,143,207,0.10)',
        }}
        styles={{ body: { padding: 14 } }}
      >
        <Space
          style={{
            marginBottom: 12,
            justifyContent: 'space-between',
            display: 'flex',
            width: '100%',
          }}
        >
          <Checkbox
            checked={includeCancelled}
            onChange={(e) => setIncludeCancelled(e.target.checked)}
          >
            Hiển thị cả bản ghi đã huỷ
          </Checkbox>
          <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
            Tải lại
          </Button>
        </Space>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <Spin />
          </div>
        ) : rows.length === 0 ? (
          <Empty description="Chưa có ai ghi danh" />
        ) : (
          <Table<Registration>
            rowKey="id"
            columns={columns}
            dataSource={rows}
            pagination={{ pageSize: 20, showSizeChanger: false }}
            size="middle"
          />
        )}
      </Card>
    </div>
  );
}
