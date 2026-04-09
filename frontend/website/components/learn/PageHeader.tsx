'use client';

import { Breadcrumb, Space, Typography } from 'antd';
import Link from 'next/link';

export type Crumb = { label: string; href?: string };

export function PageHeader({
  title,
  subtitle,
  crumbs,
  extra,
}: {
  title: string;
  subtitle?: string;
  crumbs?: Crumb[];
  extra?: React.ReactNode;
}) {
  return (
    <div style={{ marginBottom: 16 }}>
      {crumbs && crumbs.length > 0 && (
        <Breadcrumb
          style={{ marginBottom: 8 }}
          items={crumbs.map((c) =>
            c.href
              ? { title: <Link href={c.href}>{c.label}</Link> }
              : { title: c.label },
          )}
        />
      )}
      <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
        <div style={{ minWidth: 0 }}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          {subtitle && (
            <Typography.Paragraph type="secondary" style={{ margin: '6px 0 0 0' }}>
              {subtitle}
            </Typography.Paragraph>
          )}
        </div>
        {extra}
      </Space>
    </div>
  );
}

