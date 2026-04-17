'use client';

import { LockOutlined, SafetyCertificateOutlined, UserOutlined } from '@ant-design/icons';
import { App, Button, Card, Form, Input, Typography } from 'antd';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { login, setSessionUser, setToken } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const { message } = App.useApp();

  const onFinish = async (v: { email: string; password: string }) => {
    setLoading(true);
    try {
      const res = await login(v.email, v.password);
      setToken(res.accessToken);
      setSessionUser(res.user);
      message.success('Đăng nhập thành công');
      router.replace('/dashboard');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="cms-login-page">
      <div className="cms-login-panel">
        <Card className="cms-login-card-pro" variant="borderless">
          <div className="cms-login-icon-wrap" aria-hidden>
            <SafetyCertificateOutlined />
          </div>
          <span className="cms-login-kicker">Hệ thống quản lý đào tạo</span>
          <Typography.Title level={3} className="cms-login-title">
            Đăng nhập quản trị
          </Typography.Title>
          <Typography.Text className="cms-login-sub">
            sQUIZ SFB — Ngân hàng câu hỏi &amp; đề thi
          </Typography.Text>

          <Form
            className="cms-login-form"
            layout="vertical"
            requiredMark={false}
            onFinish={onFinish}
            initialValues={{ email: 'admin@squiz.local' }}
            size="large"
          >
            <Form.Item
              label="Email"
              name="email"
              rules={[
                { required: true, message: 'Vui lòng nhập email' },
                { pattern: /^[^@\s]+@[^@\s]+$/, message: 'Email không hợp lệ (hỗ trợ domain .local)' },
              ]}
            >
              <Input prefix={<UserOutlined style={{ color: 'rgba(0,0,0,0.35)' }} />} placeholder="ten@domain.com" autoComplete="email" />
            </Form.Item>
            <Form.Item label="Mật khẩu" name="password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
              <Input.Password prefix={<LockOutlined style={{ color: 'rgba(0,0,0,0.35)' }} />} placeholder="••••••••" autoComplete="current-password" />
            </Form.Item>
            <Form.Item style={{ marginTop: 8 }}>
              <Button type="primary" htmlType="submit" block loading={loading} className="cms-login-submit">
                Đăng nhập
              </Button>
            </Form.Item>
          </Form>
        </Card>

        <div className="cms-login-footer">
          Chỉ dành cho tài khoản quản trị được cấp quyền.
          <br />
          © {new Date().getFullYear()} sQUIZ SFB
        </div>
      </div>
    </div>
  );
}
