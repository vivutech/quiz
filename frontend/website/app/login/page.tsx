'use client';

import { ArrowLeftOutlined, LockOutlined, UserOutlined } from '@ant-design/icons';
import { App, Button, Divider, Form, Input, Space, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getToken, login, setSessionUser, setToken } from '@/lib/api';
import Image from 'next/image';

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const { message } = App.useApp();

  useEffect(() => {
    if (getToken()) {
      router.replace('/learn');
    }
  }, [router]);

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
    <div className="loginShell">
      <div className="loginLeft" aria-hidden>
        <div className="loginLeftInner">
          <div>
            <span className="brandLockup">
              <Image
                src="/landing/logo.jpeg"
                alt="sQUIZ SFB"
                width={34}
                height={34}
                className="brandLogoImg brandLogoImgOnDark"
                priority
              />
              <Typography.Title level={3} style={{ margin: 0 }} className="brandNameOnDark">
                sQUIZ SFB
              </Typography.Title>
            </span>
            <Typography.Paragraph
              style={{
                marginTop: 10,
                color: 'rgba(255,255,255,0.86)',
                maxWidth: 520,
                textShadow: '0 10px 28px rgba(0,0,0,0.25)',
              }}
            >
              Nền tảng ôn luyện &amp; thi thử: làm bài theo đề, tự lưu đáp án và xem lại lịch sử để cải thiện điểm số.
            </Typography.Paragraph>
            <Space wrap>
              <Tag color="processing">Ôn luyện</Tag>
              <Tag color="blue">Thi thử</Tag>
              <Tag color="gold">Autosave</Tag>
            </Space>
          </div>

          <Typography.Text style={{ color: 'rgba(255,255,255,0.72)' }}>
            Gợi ý: dùng tài khoản học viên do quản trị cấp.
          </Typography.Text>
        </div>
      </div>

      <div className="loginRight">
        <div className="loginCard">
          <div className="loginCardTop">
            <Space style={{ width: '100%', justifyContent: 'space-between' }} align="center">
              <Link href="/">
                <Button icon={<ArrowLeftOutlined />} type="text">
                  Trang chủ
                </Button>
              </Link>
              <Tag color="processing">Học viên</Tag>
            </Space>
            <Divider style={{ margin: '12px 0 0 0' }} />
          </div>

          <div className="loginCardBody">
            <Typography.Title level={3} style={{ marginTop: 0, marginBottom: 6 }}>
              Đăng nhập
            </Typography.Title>
            <Typography.Paragraph type="secondary" style={{ marginTop: 0, marginBottom: 18 }}>
              Nhập thông tin để vào khu vực ôn luyện &amp; thi thử.
            </Typography.Paragraph>

            <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
              <Form.Item
                label="Email"
                name="email"
                rules={[
                  { required: true, message: 'Nhập email' },
                  { pattern: /^[^@\s]+@[^@\s]+$/, message: 'Email không hợp lệ' },
                ]}
              >
                <Input prefix={<UserOutlined />} placeholder="you@example.com" size="large" autoComplete="username" />
              </Form.Item>
              <Form.Item label="Mật khẩu" name="password" rules={[{ required: true, message: 'Nhập mật khẩu' }]}>
                <Input.Password prefix={<LockOutlined />} placeholder="••••••••" size="large" autoComplete="current-password" />
              </Form.Item>
              <Form.Item style={{ marginBottom: 0 }}>
                <Button type="primary" htmlType="submit" block size="large" loading={loading} style={{ height: 44 }}>
                  Vào ôn luyện
                </Button>
                <Typography.Text type="secondary" style={{ display: 'block', marginTop: 10, fontSize: 12 }}>
                  Nếu gặp lỗi đăng nhập, vui lòng kiểm tra email/mật khẩu hoặc liên hệ quản trị.
                </Typography.Text>
              </Form.Item>
            </Form>
          </div>
        </div>
      </div>
    </div>
  );
}
