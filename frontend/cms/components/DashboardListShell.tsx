'use client';

import { Card, Col, Row, Space, Typography } from 'antd';
import type { CSSProperties, ReactNode } from 'react';

const HEADER_CARD_STYLE: CSSProperties = {
  borderRadius: 12,
  border: '1px solid rgba(29, 143, 207, 0.14)',
  background:
    'linear-gradient(135deg, rgba(29, 143, 207, 0.07) 0%, rgba(255, 255, 255, 0.98) 42%, rgba(255, 255, 255, 1) 100%)',
  boxShadow: '0 4px 20px rgba(29, 143, 207, 0.06)',
};

const FILTER_CARD_STYLE: CSSProperties = {
  borderRadius: 12,
  border: '1px solid rgba(0, 0, 0, 0.06)',
  boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
};

const TABLE_CARD_STYLE: CSSProperties = {
  borderRadius: 12,
  border: '1px solid rgba(0, 0, 0, 0.06)',
  overflow: 'hidden',
  boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
};

export const DASHBOARD_ICON_BOX_STYLE: CSSProperties = {
  width: 48,
  height: 48,
  borderRadius: 12,
  background: 'linear-gradient(73deg, rgb(29, 143, 207) 32.85%, rgb(46, 171, 226) 82.8%)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: '#fff',
  fontSize: 22,
  boxShadow: '0 6px 16px rgba(29, 143, 207, 0.35)',
  flexShrink: 0,
};

type Props = {
  icon: ReactNode;
  title: string;
  description: string;
  /** Nút bên phải header (vd. Làm mới, Thêm) */
  headerExtra?: ReactNode;
  /** Nội dung card bộ lọc (tùy chọn) */
  filters?: ReactNode;
  /** false: không bọc children trong card bảng (overview, media, …) */
  wrapTableCard?: boolean;
  children: ReactNode;
};

export function DashboardListShell({
  icon,
  title,
  description,
  headerExtra,
  filters,
  wrapTableCard = true,
  children,
}: Props) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card variant="borderless" style={HEADER_CARD_STYLE} styles={{ body: { padding: '20px 24px' } }}>
        <Row gutter={[16, 16]} align="middle">
          <Col flex="auto">
            <Space align="start" size={14}>
              <div style={DASHBOARD_ICON_BOX_STYLE}>{icon}</div>
              <div>
                <Typography.Title level={4} style={{ margin: 0, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  {title}
                </Typography.Title>
                <Typography.Paragraph type="secondary" style={{ margin: '6px 0 0', maxWidth: 640, marginBottom: 0 }}>
                  {description}
                </Typography.Paragraph>
              </div>
            </Space>
          </Col>
          {headerExtra ? (
            <Col>
              <div className="cms-list-header-extra">
                <Space wrap>{headerExtra}</Space>
              </div>
            </Col>
          ) : null}
        </Row>
      </Card>

      {filters ? (
        <Card variant="borderless" style={FILTER_CARD_STYLE} styles={{ body: { padding: '16px 20px' } }}>
          {filters}
        </Card>
      ) : null}

      {wrapTableCard ? (
        <Card variant="borderless" style={TABLE_CARD_STYLE} styles={{ body: { padding: 0 } }}>
          {children}
        </Card>
      ) : (
        children
      )}
    </div>
  );
}
