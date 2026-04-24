'use client';

import { LockOutlined, SafetyCertificateOutlined, UserOutlined } from '@ant-design/icons';
import { App, Button, Card, Form, Input, Typography } from 'antd';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { login, setSessionUser, setToken } from '@/lib/api';

/** Inner component — must be wrapped in <Suspense> because it calls useSearchParams(). */
function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState(false);
  const { message } = App.useApp();
  const autoRan = useRef(false);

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

  // Dev auto-login: triggered by DashboardShell when no token in development.
  // Retries up to 8 times with 1s delay to handle NestJS startup race condition.
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    if (searchParams.get('_auto') !== '1') return;
    if (autoRan.current) return;
    autoRan.current = true;

    const email = process.env.NEXT_PUBLIC_DEV_AUTOLOGIN_EMAIL;
    const password = process.env.NEXT_PUBLIC_DEV_AUTOLOGIN_PASSWORD;
    if (!email || !password) {
      // Credential not configured — do nothing and let the user log in manually.
      return;
    }

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tryLogin = async (attempt: number) => {
      if (cancelled) return;
      try {
        const res = await login(email, password);
        if (cancelled) return;
        setToken(res.accessToken);
        setSessionUser(res.user);
        router.replace('/dashboard');
      } catch {
        if (cancelled) return;
        if (attempt < 8) {
          timer = setTimeout(() => tryLogin(attempt + 1), 1000);
        } else {
          message.error('API chưa sẵn sàng — hãy đăng nhập thủ công.');
          setLoading(false);
        }
      }
    };

    setLoading(true);
    tryLogin(0);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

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
            initialValues={process.env.NODE_ENV === 'development' ? { email: 'admin@squiz.local' } : undefined}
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

/** Page default export — wraps LoginContent in Suspense to satisfy Next.js static rendering. */
export default function LoginPage() {
  return (
    <Suspense>
      <LoginContent />
    </Suspense>
  );
}
