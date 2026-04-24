'use client';

import { ToolOutlined } from '@ant-design/icons';
import { Button, Card, Space, Tag, Typography } from 'antd';
import Link from 'next/link';
import type { ReactNode } from 'react';

export function StubPage({
  title,
  subtitle,
  description,
  icon,
  tagColor = 'processing',
  tagText = 'Sắp ra mắt',
}: {
  title: string;
  subtitle?: string;
  description?: string;
  icon?: ReactNode;
  tagColor?: string;
  tagText?: string;
}) {
  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: '24px 16px' }}>
      <Card
        style={{
          borderRadius: 16,
          border: '1px solid #e6f1fa',
          background:
            'linear-gradient(135deg, #f3f9ff 0%, #ffffff 60%)',
        }}
        styles={{ body: { padding: '36px 28px' } }}
      >
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 14,
              background: '#e8f3ff',
              color: '#1d8fcf',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 26,
            }}
          >
            {icon ?? <ToolOutlined />}
          </div>
          <Space direction="vertical" size={6}>
            <Tag color={tagColor} style={{ marginInlineEnd: 0 }}>
              {tagText}
            </Tag>
            <Typography.Title level={2} style={{ margin: 0 }}>
              {title}
            </Typography.Title>
            {subtitle ? (
              <Typography.Text type="secondary" style={{ fontSize: 15 }}>
                {subtitle}
              </Typography.Text>
            ) : null}
          </Space>
          {description ? (
            <Typography.Paragraph type="secondary" style={{ maxWidth: 640, margin: 0 }}>
              {description}
            </Typography.Paragraph>
          ) : null}
          <Space wrap>
            <Link href="/learn">
              <Button type="primary">Về trang chủ</Button>
            </Link>
            <Link href="/learn/history">
              <Button>Xem lịch sử làm bài</Button>
            </Link>
          </Space>
        </Space>
      </Card>
    </div>
  );
}
