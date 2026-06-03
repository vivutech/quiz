'use client';

import { ArrowLeftOutlined, CheckCircleFilled, LockOutlined, UserOutlined } from '@ant-design/icons';
import { App, Button, Divider, Form, Input, Space, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getToken, login } from '@/lib/api';
import Image from 'next/image';
import { useSiteConfig } from '@/lib/public-config';

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const { message } = App.useApp();
  const { config } = useSiteConfig();

  // Auth config with sensible defaults so UI renders before config loads
  const auth = config?.auth;
  const branding = config?.branding;
  const general = config?.general;

  const heroTitle = auth?.heroTitle ?? 'Chào mừng trở lại';
  const heroSubtitle =
    auth?.heroSubtitle ?? 'Đăng nhập để tiếp tục hành trình học tập của bạn.';
  const heroBgImageUrl = auth?.heroBgImageUrl ?? null;
  const heroBgOverlay = auth?.heroBgOverlay ?? 0.45;
  const heroBgColor = auth?.heroBgColor ?? '#0f172a';

  // Logo: CMS header logo (desktop) → branding compact → branding main → hardcoded
  const headerCfg = config?.header;
  const logoSrc =
    headerCfg?.logoDesktopUrl ??
    branding?.logoCompactUrl ??
    branding?.logoUrl ??
    '/landing/logo.jpeg';
  const siteName = general?.siteName ?? 'sQUIZ SFB';

  useEffect(() => {
    if (getToken()) {
      router.replace('/learn');
    }
  }, [router]);

  const onFinish = async (v: { email: string; password: string }) => {
    setLoading(true);
    try {
      await login(v.email, v.password);
      message.success('Đăng nhập thành công');
      router.replace('/learn');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  // Build inline style for left panel — overrides CSS background when CMS has a custom image
  const leftPanelStyle: React.CSSProperties = heroBgImageUrl
    ? {
        backgroundImage: `url("${heroBgImageUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundColor: heroBgColor,
      }
    : {
        backgroundColor: heroBgColor,
      };

  // Overlay style — applied as a pseudo-overlay via a wrapper div
  const overlayOpacity = heroBgImageUrl ? heroBgOverlay : 0;

  return (
    <div className="loginShell">
      {/* ── Left panel (desktop only) ──────────────────────────────────── */}
      <div className="loginLeft" aria-hidden style={leftPanelStyle}>
        {/* Dynamic overlay — replaces the CSS ::before gradient when custom bg set */}
        {heroBgImageUrl && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: heroBgColor,
              opacity: overlayOpacity,
              zIndex: 1,
            }}
          />
        )}
        <div className="loginLeftInner">
          {/* Brand lockup */}
          <div>
            <span className="brandLockup">
              <Image
                src={logoSrc}
                alt={siteName}
                width={34}
                height={34}
                className="brandLogoImg brandLogoImgOnDark"
                priority
                unoptimized={logoSrc.startsWith('http')}
              />
              <Typography.Title level={3} style={{ margin: 0 }} className="brandNameOnDark">
                {siteName}
              </Typography.Title>
            </span>

            {/* Hero content from CMS */}
            <Typography.Title
              level={2}
              style={{
                marginTop: 32,
                marginBottom: 8,
                color: '#fff',
                textShadow: '0 2px 8px rgba(0,0,0,0.35)',
                fontSize: 26,
                fontWeight: 700,
              }}
            >
              {heroTitle}
            </Typography.Title>
            <Typography.Paragraph
              style={{
                marginTop: 0,
                color: 'rgba(255,255,255,0.86)',
                maxWidth: 480,
                textShadow: '0 1px 4px rgba(0,0,0,0.25)',
                fontSize: 15,
                lineHeight: 1.6,
              }}
            >
              {heroSubtitle}
            </Typography.Paragraph>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              'Ngân hàng câu hỏi đa lĩnh vực',
              'Thi thử chấm điểm tự động & AI chấm tự luận',
              'Theo dõi tiến độ và điểm yếu rõ ràng',
            ].map((t) => (
              <Space key={t} align="start" size={8}>
                <CheckCircleFilled style={{ color: '#fbbf24', marginTop: 3 }} />
                <Typography.Text style={{ color: 'rgba(255,255,255,0.92)', fontSize: 14 }}>{t}</Typography.Text>
              </Space>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right panel — form ────────────────────────────────────────── */}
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
                <Input
                  prefix={<UserOutlined />}
                  placeholder="you@example.com"
                  size="large"
                  autoComplete="username"
                />
              </Form.Item>
              <Form.Item
                label="Mật khẩu"
                name="password"
                rules={[{ required: true, message: 'Nhập mật khẩu' }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="••••••••"
                  size="large"
                  autoComplete="current-password"
                />
              </Form.Item>
              <Form.Item style={{ marginBottom: 0 }}>
                <Button
                  type="primary"
                  htmlType="submit"
                  block
                  size="large"
                  loading={loading}
                  style={{ height: 44 }}
                >
                  Vào ôn luyện
                </Button>
                <Typography.Text type="secondary" style={{ display: 'block', marginTop: 12, fontSize: 13, textAlign: 'center' }}>
                  Chưa có tài khoản?{' '}
                  <Link href="/#bang-gia" style={{ fontWeight: 600 }}>Xem các gói &amp; đăng ký</Link>
                </Typography.Text>
                {(auth?.termsHref || auth?.privacyHref) && (
                  <Typography.Text
                    type="secondary"
                    style={{ display: 'block', marginTop: 10, fontSize: 12, textAlign: 'center' }}
                  >
                    Bằng cách đăng nhập bạn đồng ý với{' '}
                    {auth?.termsHref && (
                      <Link href={auth.termsHref} style={{ fontSize: 12 }}>
                        Điều khoản
                      </Link>
                    )}
                    {auth?.termsHref && auth?.privacyHref && ' & '}
                    {auth?.privacyHref && (
                      <Link href={auth.privacyHref} style={{ fontSize: 12 }}>
                        Chính sách
                      </Link>
                    )}
                  </Typography.Text>
                )}
                {!auth?.termsHref && !auth?.privacyHref && (
                  <Typography.Text
                    type="secondary"
                    style={{ display: 'block', marginTop: 10, fontSize: 12 }}
                  >
                    Nếu gặp lỗi đăng nhập, vui lòng liên hệ quản trị.
                  </Typography.Text>
                )}
              </Form.Item>
            </Form>
          </div>
        </div>
      </div>
    </div>
  );
}
