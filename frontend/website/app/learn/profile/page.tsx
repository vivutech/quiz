'use client';

import { App, Button, Card, Col, Descriptions, Form, Grid, Input, Row, Space, Tag, Typography } from 'antd';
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
  const { message } = App.useApp();
  const screens = Grid.useBreakpoint();
  const [me, setMe] = useState<Me | null>(null);
  const [fb, setFb] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Me>('/users/me')
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setLoading(false));
  }, []);

  const sendFeedback = async () => {
    if (!fb.trim()) {
      message.warning('Nhập nội dung phản hồi');
      return;
    }
    try {
      await apiFetch('/feedbacks', { method: 'POST', body: JSON.stringify({ content: fb.trim() }) });
      message.success('Đã gửi phản hồi');
      setFb('');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  if (loading) {
    return <Typography.Text>Đang tải…</Typography.Text>;
  }

  return (
    <div>
      <Row gutter={[12, 12]}>
        <Col xs={24} md={10}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              border: '1px solid rgba(29,143,207,0.14)',
              boxShadow: '0 12px 34px rgba(29,143,207,0.08)',
              background: 'linear-gradient(135deg, rgba(29,143,207,0.10), rgba(255,255,255,0.98))',
            }}
            styles={{ body: { padding: screens.md ? 18 : 14 } }}
          >
            <Space direction="vertical" style={{ width: '100%' }} size={10}>
              <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                <Typography.Title level={4} style={{ margin: 0 }}>
                  Hồ sơ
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
            </Space>
          </Card>
        </Col>

        <Col xs={24} md={14}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              border: '1px solid rgba(0,0,0,0.06)',
              boxShadow: '0 12px 34px rgba(0,0,0,0.06)',
              background: 'linear-gradient(180deg, rgba(255,255,255,0.92), rgba(255,255,255,1))',
            }}
            styles={{ body: { padding: screens.md ? 18 : 14 } }}
          >
            <Typography.Title level={5} style={{ marginTop: 0 }}>
              Gửi phản hồi
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Góp ý giao diện, nội dung đề, hoặc báo lỗi. Mình sẽ chuyển phản hồi này tới quản trị.
            </Typography.Text>
            <Form layout="vertical" style={{ marginTop: 14 }}>
              <Form.Item label="Nội dung">
                <Input.TextArea
                  rows={5}
                  value={fb}
                  onChange={(e) => setFb(e.target.value)}
                  placeholder="VD: Trang lịch sử khó đọc trên điện thoại; đề ABC bị thiếu câu 3…"
                />
              </Form.Item>
              <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
                <Button type="primary" onClick={sendFeedback}>
                  Gửi phản hồi
                </Button>
              </Space>
            </Form>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
