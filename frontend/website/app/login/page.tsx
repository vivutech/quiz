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
        <div className="lg-brand-blob lg-blob-3" aria-hidden />
        <div className="lg-brand-grid" aria-hidden />
        <div className="lg-brand-inner">
          <Link href="/" className="lg-brand-logo">
            {logoSrc ? <Image src={logoSrc} alt={siteName} width={36} height={36} style={{ borderRadius: 8, objectFit: 'contain' }} unoptimized={logoSrc.startsWith('http')} /> : <span className="lg-logo-fallback">s</span>}
            <span>{siteName}</span>
          </Link>
          <div className="lg-brand-mid">
            <span className="lg-eyebrow">✦ Nền tảng ôn luyện &amp; thi trực tuyến</span>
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

        /* ── Panel thương hiệu: aurora động + glass, đồng bộ trang chủ ── */
        .lg-brandpanel { position: relative; overflow: hidden; color: #fff; padding: clamp(36px,4vw,56px);
          background: radial-gradient(120% 120% at 12% 0%, #6366f1 0%, ${C.primary} 42%, ${C.primaryDark} 100%); }
        .lg-brand-inner { position: relative; z-index: 3; height: 100%; display: flex; flex-direction: column; justify-content: space-between; gap: clamp(28px,4vw,48px); max-width: 520px; }
        .lg-brand-logo { display: inline-flex; align-items: center; gap: 10px; font-weight: 800; font-size: 20px; color: #fff; text-decoration: none; }
        .lg-logo-fallback { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 11px; background: rgba(255,255,255,.18); color: #fff; font-weight: 800; font-size: 20px; }
        .lg-brand-mid { display: flex; flex-direction: column; }
        .lg-eyebrow { align-self: flex-start; display: inline-block; background: rgba(255,255,255,.16); color: #fff; font-weight: 600; font-size: 13px; padding: 6px 14px; border-radius: 999px; margin-bottom: 20px; backdrop-filter: blur(6px); }
        .lg-brand-title { color: #fff; font-size: clamp(30px,3.4vw,42px); line-height: 1.12; font-weight: 800; letter-spacing: -.025em; margin: 0 0 14px; }
        .lg-brand-sub { font-size: clamp(15px,1.4vw,17px); line-height: 1.6; color: rgba(255,255,255,.86); margin: 0 0 28px; max-width: 440px; }
        .lg-vps { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px; }
        .lg-vps li { display: flex; align-items: center; gap: 12px; font-size: 15px; color: #fff; padding: 12px 16px; border-radius: 13px;
          background: rgba(255,255,255,.10); border: 1px solid rgba(255,255,255,.16); backdrop-filter: blur(8px); }
        .lg-vps li .anticon { color: #34d399; font-size: 18px; flex-shrink: 0; }
        .lg-brand-foot { font-size: 13px; color: rgba(255,255,255,.6); }

        .lg-brand-blob { position: absolute; border-radius: 50%; filter: blur(60px); z-index: 1; pointer-events: none; }
        .lg-blob-1 { width: 360px; height: 360px; background: #a78bfa; top: -120px; right: -80px; opacity: .55; animation: lg-aur 15s ease-in-out infinite; }
        .lg-blob-2 { width: 300px; height: 300px; background: #34d399; bottom: -120px; left: -60px; opacity: .32; animation: lg-aur 18s ease-in-out infinite reverse; }
        .lg-blob-3 { width: 280px; height: 280px; background: #818cf8; top: 38%; left: 30%; opacity: .4; animation: lg-aur 21s ease-in-out infinite; }
        @keyframes lg-aur { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(26px,18px) scale(1.12); } }
        .lg-brand-grid { position: absolute; inset: 0; z-index: 2; pointer-events: none; opacity: .5;
          background-image: linear-gradient(rgba(255,255,255,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.05) 1px, transparent 1px);
          background-size: 38px 38px; mask-image: radial-gradient(80% 80% at 30% 20%, #000 0%, transparent 75%); }

        /* ── Cột form: nền tinh tế + card nổi ── */
        .lg-formside { display: grid; place-items: center; padding: 40px 24px;
          background: radial-gradient(90% 70% at 100% 0%, ${C.tint} 0%, #fff 60%); }
        .lg-formcard { width: 100%; max-width: 420px; background: #fff; border: 1px solid ${C.border}; border-radius: 20px;
          padding: clamp(28px,3vw,40px); box-shadow: 0 24px 60px rgba(15,23,42,.08); }
        .lg-back { display: inline-flex; align-items: center; gap: 6px; color: ${C.muted}; text-decoration: none; font-size: 14px; margin-bottom: 24px; }
        .lg-back:hover { color: ${C.primary}; }
        .lg-logo-mobile { display: none; align-items: center; gap: 10px; font-weight: 800; font-size: 19px; color: ${C.fg}; margin-bottom: 20px; }
        .lg-h2 { font-size: 28px; font-weight: 800; margin: 0 0 6px; letter-spacing: -.02em; color: ${C.fg}; }
        .lg-formsub { color: ${C.muted}; margin: 0 0 24px; font-size: 15px; }
        .lg-submit { height: 48px !important; border-radius: 12px !important; font-weight: 600 !important; font-size: 16px !important; background: ${C.primary} !important; box-shadow: 0 10px 22px rgba(79,70,229,.28) !important; }
        .lg-submit:hover { background: ${C.primaryDark} !important; transform: translateY(-1px); }
        .lg-register { text-align: center; margin: 18px 0 0; color: ${C.muted}; font-size: 14px; }
        .lg-register a { color: ${C.primary}; font-weight: 600; }
        .lg-terms { text-align: center; margin: 14px 0 0; color: ${C.muted}; font-size: 12px; }
        .lg-formcard .ant-input-affix-wrapper { border-radius: 11px; padding-top: 9px; padding-bottom: 9px; }
        .lg-formcard .ant-form-item-label > label { font-weight: 600; color: ${C.fg}; }

        @media (prefers-reduced-motion: reduce) { .lg-brand-blob { animation: none !important; } }
        @media (max-width: 860px) {
          .lg-shell { grid-template-columns: 1fr; }
          .lg-brandpanel { display: none; }
          .lg-logo-mobile { display: flex; }
          .lg-formside { align-items: start; padding-top: 44px; background: #fff; }
          .lg-formcard { border: none; box-shadow: none; padding: 0; max-width: 400px; }
          .lg-back { margin-bottom: 18px; }
        }
      `}</style>
    </div>
  );
}
