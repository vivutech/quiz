'use client';

import { Button, Col, Row, Space, Typography } from 'antd';
import Link from 'next/link';

export default function LandingPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(160deg, #ecfdf5 0%, #f0fdf4 40%, #fff 100%)' }}>
      <header style={{ padding: '16px 48px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography.Title level={4} style={{ margin: 0, color: '#059669' }}>
          sQUIZ SFB
        </Typography.Title>
        <Space>
          <Link href="/login">
            <Button type="primary" style={{ background: '#059669' }}>
              Đăng nhập
            </Button>
          </Link>
        </Space>
      </header>
      <main style={{ padding: '64px 48px', maxWidth: 960, margin: '0 auto' }}>
        <Row gutter={[24, 24]} align="middle">
          <Col xs={24} md={14}>
            <Typography.Title level={1} style={{ fontSize: '2.2rem', marginBottom: 16 }}>
              Ôn luyện thông minh
            </Typography.Title>
            <Typography.Paragraph type="secondary" style={{ fontSize: 16 }}>
              Làm bài trắc nghiệm, tự luận, theo dõi tiến độ và lịch sử luyện tập. Kết nối cùng hệ thống quản lý đề và
              ngân hàng câu hỏi.
            </Typography.Paragraph>
            <Space style={{ marginTop: 24 }}>
              <Link href="/login">
                <Button type="primary" size="large" style={{ background: '#059669' }}>
                  Bắt đầu
                </Button>
              </Link>
            </Space>
          </Col>
          <Col xs={24} md={10}>
            <div
              style={{
                borderRadius: 12,
                padding: 24,
                background: '#fff',
                boxShadow: '0 8px 32px rgba(5,150,105,0.12)',
              }}
            >
              <Typography.Title level={5}>Tính năng</Typography.Title>
              <ul style={{ paddingLeft: 20, margin: 0, lineHeight: 1.8 }}>
                <li>Làm bài theo đề / phần thi</li>
                <li>Tự động lưu bài làm (realtime)</li>
                <li>Xem lời giải và điểm số</li>
              </ul>
            </div>
          </Col>
        </Row>
      </main>
    </div>
  );
}
