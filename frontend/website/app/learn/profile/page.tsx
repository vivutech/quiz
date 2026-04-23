'use client';

import { CustomerServiceOutlined } from '@ant-design/icons';
import { Button, Card, Descriptions, Grid, Space, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Me = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  department: { name: string } | null;
};

export default function ProfilePage() {
  const screens = Grid.useBreakpoint();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Me>('/users/me')
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <Typography.Text>Đang tải…</Typography.Text>;
  }

  return (
    <div style={{ maxWidth: 880, margin: '0 auto' }}>
      <Card
        variant="borderless"
        style={{
          borderRadius: 18,
          border: '1px solid rgba(29,143,207,0.14)',
          boxShadow: '0 12px 34px rgba(29,143,207,0.08)',
          background: 'linear-gradient(135deg, rgba(29,143,207,0.10), rgba(255,255,255,0.98))',
        }}
        styles={{ body: { padding: screens.md ? 20 : 14 } }}
      >
        <Space direction="vertical" style={{ width: '100%' }} size={12}>
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            <Typography.Title level={4} style={{ margin: 0 }}>
              Hồ sơ cá nhân
            </Typography.Title>
            {me ? (
              <Tag color={me.status === 'ACTIVE' ? 'green' : 'default'} style={{ borderRadius: 999, margin: 0 }}>
                {me.status}
              </Tag>
            ) : null}
          </Space>

          {me ? (
            <Descriptions bordered column={1} size="small">
              <Descriptions.Item label="Họ tên">{me.fullName}</Descriptions.Item>
              <Descriptions.Item label="Email">{me.email}</Descriptions.Item>
              <Descriptions.Item label="Vai trò">{me.role}</Descriptions.Item>
              <Descriptions.Item label="Đơn vị">{me.department?.name ?? '—'}</Descriptions.Item>
            </Descriptions>
          ) : (
            <Typography.Text type="secondary">Không tải được /users/me</Typography.Text>
          )}

          <div
            style={{
              marginTop: 4,
              padding: '12px 14px',
              borderRadius: 12,
              background: 'rgba(255,255,255,0.7)',
              border: '1px dashed rgba(29,143,207,0.3)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <Space direction="vertical" size={2} style={{ maxWidth: 560 }}>
              <Typography.Text strong>Có góp ý hoặc cần hỗ trợ?</Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                Gửi phản hồi tới quản trị viên và xem lại lịch sử các phản hồi đã được trả lời.
              </Typography.Text>
            </Space>
            <Link href="/learn/support">
              <Button type="primary" icon={<CustomerServiceOutlined />}>
                Gửi phản hồi
              </Button>
            </Link>
          </div>
        </Space>
      </Card>
    </div>
  );
}
