'use client';

/**
 * Trang đăng nhập — thiết kế lại đồng bộ trang chủ (xanh học thuật, sạch, hiện đại).
 * Trái: panel thương hiệu gradient + value-props. Phải: form sạch.
 * Giữ nguyên logic auth (login + redirect) + nội dung CMS (logo/siteName/hero).
 */

import { ArrowLeftOutlined, CheckCircleFilled, LockOutlined, MailOutlined } from '@ant-design/icons';
import { App, Button, Form, Input } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getToken, login } from '@/lib/api';
import { useSiteConfig } from '@/lib/public-config';

// Đồng bộ palette giáo dục với trang chủ: indigo + emerald.
const C = { primary: '#4F46E5', primaryDark: '#4338CA', tint: '#EEF2FF', fg: '#0f172a', muted: '#64748b', border: '#e2e8f0' };

export default function LoginPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const { config } = useSiteConfig();
  const [loading, setLoading] = useState(false);

  const general = config?.general;
  const branding = config?.branding;
  const auth = config?.auth;
  const siteName = general?.siteName ?? 'sQUIZ';
  const logoSrc = config?.header?.logoDesktopUrl ?? branding?.logoCompactUrl ?? branding?.logoUrl ?? null;
  const heroTitle = auth?.heroTitle ?? 'Chào mừng trở lại';
  const heroSubtitle = auth?.heroSubtitle ?? 'Đăng nhập để tiếp tục hành trình ôn luyện của bạn.';

  useEffect(() => { if (getToken()) router.replace('/learn'); }, [router]);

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

  const valueProps = [
    'Ngân hàng câu hỏi đa lĩnh vực',
    'Thi thử chấm điểm tự động & AI chấm tự luận',
    'Theo dõi tiến độ và điểm yếu rõ ràng',
  ];

  return (
    <div className="lg-shell">
      {/* Panel thương hiệu (trái) */}
      <aside className="lg-brandpanel">
        <div className="lg-brand-blob lg-blob-1" aria-hidden />
        <div className="lg-brand-blob lg-blob-2" aria-hidden />
        <div className="lg-brand-inner">
          <Link href="/" className="lg-brand-logo">
            {logoSrc ? <Image src={logoSrc} alt={siteName} width={36} height={36} style={{ borderRadius: 8, objectFit: 'contain' }} unoptimized={logoSrc.startsWith('http')} /> : <span className="lg-logo-fallback">s</span>}
            <span>{siteName}</span>
          </Link>
          <div>
            <h1 className="lg-brand-title">{heroTitle}</h1>
            <p className="lg-brand-sub">{heroSubtitle}</p>
            <ul className="lg-vps">
              {valueProps.map((t) => (
                <li key={t}><CheckCircleFilled /> {t}</li>
              ))}
            </ul>
          </div>
          <div className="lg-brand-foot">© {new Date().getFullYear()} {siteName}</div>
        </div>
      </aside>

      {/* Form (phải) */}
      <main className="lg-formside">
        <div className="lg-formcard">
          <Link href="/" className="lg-back"><ArrowLeftOutlined /> Trang chủ</Link>
          <div className="lg-logo-mobile">
            {logoSrc ? <Image src={logoSrc} alt={siteName} width={36} height={36} style={{ borderRadius: 9, objectFit: 'contain' }} unoptimized={logoSrc.startsWith('http')} /> : <span className="lg-logo-fallback" style={{ width: 36, height: 36, fontSize: 18 }}>s</span>}
            <span>{siteName}</span>
          </div>
          <h2 className="lg-h2">Đăng nhập</h2>
          <p className="lg-formsub">Nhập thông tin để vào khu vực ôn luyện &amp; thi thử.</p>

          <Form layout="vertical" onFinish={onFinish} requiredMark={false} size="large">
            <Form.Item label="Email" name="email" rules={[{ required: true, message: 'Vui lòng nhập email' }, { pattern: /^[^@\s]+@[^@\s]+$/, message: 'Email không hợp lệ' }]}>
              <Input prefix={<MailOutlined style={{ color: C.muted }} />} placeholder="you@example.com" autoComplete="username" />
            </Form.Item>
            <Form.Item label="Mật khẩu" name="password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
              <Input.Password prefix={<LockOutlined style={{ color: C.muted }} />} placeholder="••••••••" autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" block loading={loading} className="lg-submit">
              Đăng nhập
            </Button>
          </Form>

          <p className="lg-register">
            Chưa có tài khoản? <Link href="/#bang-gia">Xem các gói &amp; đăng ký</Link>
          </p>
          {(auth?.termsHref || auth?.privacyHref) && (
            <p className="lg-terms">
              Khi đăng nhập, bạn đồng ý với{' '}
              {auth?.termsHref && <Link href={auth.termsHref}>Điều khoản</Link>}
              {auth?.termsHref && auth?.privacyHref && ' & '}
              {auth?.privacyHref && <Link href={auth.privacyHref}>Chính sách</Link>}.
            </p>
          )}
        </div>
      </main>

      <style jsx global>{`
        .lg-shell { display: grid; grid-template-columns: 1.05fr 1fr; min-height: 100dvh; background: #fff; color: ${C.fg}; }
        .lg-brandpanel { position: relative; overflow: hidden; background: linear-gradient(150deg, ${C.primaryDark} 0%, ${C.primary} 55%, #6366f1 100%); color: #fff; padding: 48px; }
        .lg-brand-inner { position: relative; z-index: 2; height: 100%; display: flex; flex-direction: column; justify-content: space-between; gap: 40px; }
        .lg-brand-logo { display: inline-flex; align-items: center; gap: 10px; font-weight: 800; font-size: 20px; color: #fff; text-decoration: none; }
        .lg-logo-fallback { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 10px; background: rgba(255,255,255,.18); color: #fff; font-weight: 800; font-size: 20px; }
        .lg-brand-title { font-size: 38px; line-height: 1.15; font-weight: 800; letter-spacing: -.02em; margin: 0 0 14px; }
        .lg-brand-sub { font-size: 16px; line-height: 1.6; color: rgba(255,255,255,.88); margin: 0 0 28px; max-width: 440px; }
        .lg-vps { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 14px; }
        .lg-vps li { display: flex; align-items: flex-start; gap: 10px; font-size: 15px; color: rgba(255,255,255,.95); }
        .lg-vps li .anticon { color: #fbbf24; margin-top: 3px; font-size: 16px; }
        .lg-brand-foot { font-size: 13px; color: rgba(255,255,255,.65); }
        .lg-brand-blob { position: absolute; border-radius: 50%; filter: blur(8px); opacity: .25; z-index: 1; }
        .lg-blob-1 { width: 320px; height: 320px; background: #818cf8; top: -80px; right: -80px; }
        .lg-blob-2 { width: 260px; height: 260px; background: #3730a3; bottom: -90px; left: -60px; opacity: .35; }
        .lg-formside { display: grid; place-items: center; padding: 40px 24px; }
        .lg-formcard { width: 100%; max-width: 400px; }
        .lg-back { display: inline-flex; align-items: center; gap: 6px; color: ${C.muted}; text-decoration: none; font-size: 14px; margin-bottom: 28px; }
        .lg-back:hover { color: ${C.primary}; }
        .lg-logo-mobile { display: none; align-items: center; gap: 10px; font-weight: 800; font-size: 19px; color: ${C.fg}; margin-bottom: 20px; }
        .lg-h2 { font-size: 28px; font-weight: 800; margin: 0 0 6px; letter-spacing: -.02em; }
        .lg-formsub { color: ${C.muted}; margin: 0 0 24px; font-size: 15px; }
        .lg-submit { height: 46px !important; border-radius: 10px !important; font-weight: 600 !important; font-size: 16px !important; background: ${C.primary} !important; }
        .lg-submit:hover { background: ${C.primaryDark} !important; }
        .lg-register { text-align: center; margin: 18px 0 0; color: ${C.muted}; font-size: 14px; }
        .lg-register a { color: ${C.primary}; font-weight: 600; }
        .lg-terms { text-align: center; margin: 14px 0 0; color: ${C.muted}; font-size: 12px; }
        .lg-formcard .ant-input-affix-wrapper { border-radius: 10px; }
        .lg-formcard .ant-form-item-label > label { font-weight: 600; color: ${C.fg}; }
        @media (max-width: 860px) {
          .lg-shell { grid-template-columns: 1fr; }
          .lg-brandpanel { display: none; }
          .lg-logo-mobile { display: flex; }
          .lg-formside { align-items: start; padding-top: 48px; }
          .lg-back { margin-bottom: 18px; }
        }
      `}</style>
    </div>
  );
}
