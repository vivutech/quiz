'use client';

import { UserOutlined, SaveOutlined, CameraOutlined } from '@ant-design/icons';
import {
  App,
  Avatar,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  Row,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { apiFetch, getSessionUser, setSessionUser } from '@/lib/api';

type MeRes = {
  id: string;
  email: string;
  fullName: string;
  phone?: string | null;
  role: string;
  department?: { id: string; name: string } | null;
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function ProfilePage() {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [me, setMe] = useState<MeRes | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<MeRes>('/users/me')
      .then((data) => {
        setMe(data);
        form.setFieldsValue({
          fullName: data.fullName,
          email: data.email,
          phone: data.phone ?? '',
        });
      })
      .catch(() => message.error('Không tải được thông tin tài khoản'))
      .finally(() => setLoading(false));
  }, [form, message]);

  const onSave = async (values: { fullName: string; email: string; phone: string }) => {
    setSaving(true);
    try {
      const updated = await apiFetch<MeRes>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: values.fullName.trim(),
          email: values.email.trim().toLowerCase(),
          phone: values.phone?.trim() || undefined,
        }),
      });
      setMe(updated);
      // Sync localStorage session so topbar name updates immediately
      const session = getSessionUser();
      if (session) {
        setSessionUser({ ...session, fullName: updated.fullName, email: updated.email });
      }
      message.success('Đã lưu thông tin');
    } catch (err: unknown) {
      message.error(err instanceof Error ? err.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  const avatarLabel = me ? initials(me.fullName) : <UserOutlined />;

  return (
    <div style={{ maxWidth: 680, margin: '0 auto' }}>
      <Card
        variant="borderless"
        loading={loading}
        style={{
          borderRadius: 14,
          border: '1px solid rgba(0,0,0,0.06)',
          boxShadow: '0 2px 16px rgba(0,0,0,0.05)',
        }}
      >
        {/* Avatar + name header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 20, marginBottom: 28 }}>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <Avatar
              size={76}
              style={{
                background: 'linear-gradient(135deg, #1d8fcf 0%, #0c5fa0 100%)',
                fontSize: 26,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {avatarLabel}
            </Avatar>
            <div
              style={{
                position: 'absolute',
                bottom: 0,
                right: 0,
                width: 22,
                height: 22,
                borderRadius: '50%',
                background: '#fff',
                border: '1.5px solid rgba(0,0,0,0.10)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'default',
                color: 'rgba(0,0,0,0.45)',
              }}
              title="Upload ảnh đại diện (sắp ra mắt)"
            >
              <CameraOutlined style={{ fontSize: 11 }} />
            </div>
          </div>
          <div style={{ minWidth: 0 }}>
            <Typography.Title level={4} style={{ margin: 0, lineHeight: 1.3 }}>
              {me?.fullName || '—'}
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              {me?.email}
            </Typography.Text>
            {me?.role && (
              <div style={{ marginTop: 4 }}>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '1px 8px',
                    borderRadius: 20,
                    background: 'rgba(29,143,207,0.10)',
                    color: '#1d8fcf',
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: '0.03em',
                    textTransform: 'uppercase',
                  }}
                >
                  {me.role}
                </span>
              </div>
            )}
          </div>
        </div>

        <Divider style={{ margin: '0 0 24px' }} />

        <Form
          form={form}
          layout="vertical"
          onFinish={onSave}
          requiredMark={false}
        >
          <Row gutter={16}>
            <Col xs={24} sm={12}>
              <Form.Item
                name="fullName"
                label="Họ và tên"
                rules={[
                  { required: true, message: 'Vui lòng nhập họ tên' },
                  { min: 2, message: 'Ít nhất 2 ký tự' },
                ]}
              >
                <Input placeholder="Nguyễn Văn A" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item
                name="email"
                label="Email"
                rules={[
                  { required: true, message: 'Vui lòng nhập email' },
                  { type: 'email', message: 'Email không hợp lệ' },
                ]}
              >
                <Input placeholder="name@example.com" />
              </Form.Item>
            </Col>
            <Col xs={24} sm={12}>
              <Form.Item name="phone" label="Số điện thoại">
                <Input placeholder="0901 234 567" />
              </Form.Item>
            </Col>
            {me?.department && (
              <Col xs={24} sm={12}>
                <Form.Item label="Phòng ban">
                  <Input value={me.department.name} disabled />
                </Form.Item>
              </Col>
            )}
          </Row>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <Button
              type="primary"
              htmlType="submit"
              icon={<SaveOutlined />}
              loading={saving}
              style={{ minWidth: 120 }}
            >
              Lưu thay đổi
            </Button>
          </div>
        </Form>
      </Card>
    </div>
  );
}
