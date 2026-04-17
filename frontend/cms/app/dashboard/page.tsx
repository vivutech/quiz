'use client';

import { HomeOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Card, Col, Row, Statistic, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';

export default function DashboardPage() {
  const { message } = App.useApp();
  const [health, setHealth] = useState<{ database?: string; redis?: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    try {
      const h = await apiFetch<{ database: string; redis: string }>('/health');
      setHealth(h);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Lỗi');
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <DashboardListShell
      icon={<HomeOutlined />}
      title="Tổng quan"
      description="Quản trị ngân hàng câu hỏi, chủ đề và đề luyện tập (API backend). Dưới đây là trạng thái kết nối nhanh."
      headerExtra={
        <Button icon={<ReloadOutlined />} onClick={() => load()}>
          Làm mới
        </Button>
      }
      wrapTableCard={false}
    >
      <Row gutter={[16, 16]}>
        <Col xs={24} md={12}>
          <Card
            variant="borderless"
            title="Hệ thống"
            style={{
              borderRadius: 12,
              border: '1px solid rgba(0, 0, 0, 0.06)',
              boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
            }}
          >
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
          <Card
            variant="borderless"
            title="Hướng dẫn"
            style={{
              borderRadius: 12,
              border: '1px solid rgba(0, 0, 0, 0.06)',
              boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
            }}
          >
            <ul style={{ paddingLeft: 20, margin: 0 }}>
              <li>
                <strong>Ngân hàng câu:</strong> Danh mục → Chủ đề → Tags → Câu hỏi → Import JSON
              </li>
              <li>
                <strong>Đề thi &amp; chấm:</strong> Tạo đề / pool / matrix → xuất bản → mục «Chấm bài» khi có bài chờ chấm
              </li>
              <li>
                <strong>Quản trị &amp; hỗ trợ:</strong> Đơn vị, phản hồi — <strong>Người dùng</strong> &amp;{' '}
                <strong>Nhật ký</strong>: chỉ ADMIN
              </li>
              <li>
                Backend Swagger: <code>/api/docs</code>
              </li>
            </ul>
          </Card>
        </Col>
      </Row>
    </DashboardListShell>
  );
}
