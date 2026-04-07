'use client';

import { LockOutlined, UserOutlined } from '@ant-design/icons';
import { Button, Card, Form, Input, Typography, message } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login, setSessionUser, setToken } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const onFinish = async (v: { email: string; password: string }) => {
    setLoading(true);
    try {
      const res = await login(v.email, v.password);
      setToken(res.accessToken);
      setSessionUser(res.user);
      message.success('Đăng nhập thành công');
      router.replace('/learn');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)',
      }}
    >
      <Card style={{ width: 400, boxShadow: '0 4px 24px rgba(5,150,105,0.15)' }}>
        <Typography.Title level={3} style={{ textAlign: 'center', marginBottom: 8 }}>
          Đăng nhập học viên
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ textAlign: 'center', marginBottom: 24 }}>
          sQUIZ SFB — ôn luyện online
        </Typography.Paragraph>
        <Form layout="vertical" onFinish={onFinish}>
          <Form.Item
            name="email"
            rules={[
              { required: true, message: 'Nhập email' },
              { pattern: /^[^@\s]+@[^@\s]+$/, message: 'Email không hợp lệ (hỗ trợ domain .local)' },
            ]}
          >
            <Input prefix={<UserOutlined />} placeholder="Email" size="large" />
          </Form.Item>
          <Form.Item name="password" rules={[{ required: true, message: 'Nhập mật khẩu' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="Mật khẩu" size="large" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" block size="large" loading={loading} style={{ background: '#059669' }}>
              Đăng nhập
            </Button>
          </Form.Item>
        </Form>
        <Typography.Paragraph style={{ textAlign: 'center', marginBottom: 0 }}>
          <Link href="/">← Về trang chủ</Link>
        </Typography.Paragraph>
      </Card>
    </div>
  );
}
