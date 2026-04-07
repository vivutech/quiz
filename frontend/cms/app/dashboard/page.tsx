'use client';

import { Card, Col, Row, Statistic, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

export default function DashboardPage() {
  const [health, setHealth] = useState<{ database?: string; redis?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ database: string; redis: string }>('/health')
      .then(setHealth)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Lỗi'));
  }, []);

  return (
    <div>
      <Typography.Title level={4}>Tổng quan</Typography.Title>
      <Typography.Paragraph type="secondary">
        Quản trị ngân hàng câu hỏi, chủ đề và đề luyện tập (API backend).
      </Typography.Paragraph>
      <Row gutter={16} style={{ marginTop: 24 }}>
        <Col xs={24} md={12}>
          <Card title="Hệ thống">
            {err && <Typography.Text type="danger">{err}</Typography.Text>}
            {health && (
              <>
                <Statistic title="Database" value={health.database} />
                <Statistic title="Redis" value={health.redis} style={{ marginTop: 16 }} />
              </>
            )}
          </Card>
        </Col>
        <Col xs={24} md={12}>
          <Card title="Hướng dẫn">
            <ul style={{ paddingLeft: 20, margin: 0 }}>
              <li>
                <strong>Ngân hàng câu:</strong> Danh mục → Chủ đề → Tags → Câu hỏi → Import JSON
              </li>
              <li>
                <strong>Đề thi &amp; chấm:</strong> Tạo đề / pool / matrix → xuất bản → mục «Chấm bài» khi có bài chờ chấm
              </li>
              <li>
                <strong>Quản trị &amp; hỗ trợ:</strong> Đơn vị, phản hồi — <strong>Người dùng</strong> &amp; <strong>Nhật ký</strong>: chỉ ADMIN
              </li>
              <li>Backend Swagger: <code>/api/docs</code></li>
            </ul>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
