'use client';

import { Button, Descriptions, Form, Input, Typography, message } from 'antd';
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
      <Typography.Title level={4}>Hồ sơ</Typography.Title>
      {me ? (
        <Descriptions bordered column={1} size="small" style={{ marginTop: 16 }}>
          <Descriptions.Item label="Họ tên">{me.fullName}</Descriptions.Item>
          <Descriptions.Item label="Email">{me.email}</Descriptions.Item>
          <Descriptions.Item label="Vai trò">{me.role}</Descriptions.Item>
          <Descriptions.Item label="Trạng thái">{me.status}</Descriptions.Item>
          <Descriptions.Item label="Đơn vị">{me.department?.name ?? '—'}</Descriptions.Item>
        </Descriptions>
      ) : (
        <Typography.Text type="secondary">Không tải được /users/me</Typography.Text>
      )}

      <Typography.Title level={5} style={{ marginTop: 24 }}>
        Gửi phản hồi
      </Typography.Title>
      <Form layout="vertical">
        <Form.Item label="Nội dung">
          <Input.TextArea rows={4} value={fb} onChange={(e) => setFb(e.target.value)} placeholder="Góp ý hệ thống, nội dung ôn tập…" />
        </Form.Item>
        <Button type="primary" onClick={sendFeedback} style={{ background: '#059669' }}>
          Gửi
        </Button>
      </Form>
    </div>
  );
}
