'use client';

/**
 * Trang chủ công khai (chưa đăng nhập) — marketing/landing.
 *
 * Nội dung lấy từ CMS qua /api/public/landing (admin sửa trong Settings → Trang chủ),
 * số liệu từ /api/public/stats, câu hỏi thử sức từ /api/public/sample-question.
 * Thiết kế: chuyên nghiệp – tin cậy – hiện đại (xanh học thuật + neutral).
 */

import {
  BookOutlined,
  ClockCircleOutlined,
  RobotOutlined,
  LineChartOutlined,
  CheckOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  ArrowRightOutlined,
} from '@ant-design/icons';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getToken } from '@/lib/api';
import { useSiteConfig } from '@/lib/public-config';

// Palette giáo dục: indigo (tri thức/tin cậy) + emerald (đúng/tiến bộ).
const C = {
  primary: '#4F46E5', primaryDark: '#4338CA', accent: '#10B981', accentDark: '#059669',
  tint: '#EEF2FF', tintBorder: '#E0E7FF',
  fg: '#0f172a', muted: '#64748b', border: '#e2e8f0', bg: '#ffffff', soft: '#f8fafc',
  success: '#10B981', danger: '#dc2626',
};

type Feature = { icon?: string; title: string; desc: string };
type Plan = { name: string; price: string; period?: string; highlighted?: boolean; features: string[]; ctaLabel?: string; ctaHref?: string };
type Landing = {
  hero: { eyebrow?: string; title: string; subtitle?: string; primaryCtaLabel?: string; primaryCtaHref?: string; secondaryCtaLabel?: string; secondaryCtaHref?: string };
  features: Feature[];
  plans: Plan[];
  sections: { stats?: boolean; sampleQuestion?: boolean; features?: boolean; plans?: boolean };
};
type Stats = { subjects: number; exams: number; questions: number; attempts: number; students: number };
type SampleQ = { id: string; content: string; options: { id: string; text: string }[]; subjectName?: string | null };

const FEATURE_ICON: Record<string, React.ReactNode> = {
  book: <BookOutlined />, clock: <ClockCircleOutlined />, robot: <RobotOutlined />, chart: <LineChartOutlined />,
};

async function getJSON<T>(path: string): Promise<T | null> {
  try { const r = await fetch(path, { cache: 'no-store' }); return r.ok ? ((await r.json()) as T) : null; } catch { return null; }
}

/** Đếm số động (count-up) — tôn trọng prefers-reduced-motion. */
function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(value); return; }
    const dur = 900; const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setN(Math.round(value * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{n.toLocaleString('vi-VN')}</>;
}

export default function LandingPage() {
  const { config: site } = useSiteConfig();
  const [loggedIn, setLoggedIn] = useState(false);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => { setLoggedIn(!!getToken()); }, []);
  useEffect(() => {
    getJSON<Landing>('/api/public/landing').then(setLanding);
    getJSON<Stats>('/api/public/stats').then(setStats);
  }, []);

  // Scroll-reveal: phần tử [data-reveal] fade-up khi vào viewport (1 lần).
  // reduced-motion: CSS fallback cho hiện ngay; observer vẫn chạy nhẹ nhàng.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const els = Array.from(document.querySelectorAll('[data-reveal]'));
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('lp-in'); io.unobserve(e.target); }
      }),
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [landing, stats]);

  const siteName = site?.general?.siteName || 'sQUIZ';
  const logoUrl = site?.header?.logoDesktopUrl || site?.branding?.logoUrl || null;
  const hero = landing?.hero;
  const sections = landing?.sections ?? { stats: true, sampleQuestion: true, features: true, plans: true };
  const goApp = loggedIn ? '/learn' : '/login';

  const statItems = stats ? [
    { label: 'Môn học', value: stats.subjects },
    { label: 'Đề thi', value: stats.exams },
    { label: 'Câu hỏi', value: stats.questions },
    { label: 'Lượt làm bài', value: stats.attempts },
    { label: 'Học viên', value: stats.students },
  ] : [];

  return (
    <div style={{ background: C.bg, color: C.fg, minHeight: '100dvh' }}>
      <header className="lp-header">
        <div className="lp-container lp-headinner">
          <Link href="/" className="lp-brand">
            {logoUrl ? <Image src={logoUrl} alt={siteName} width={36} height={36} style={{ borderRadius: 8, objectFit: 'contain' }} /> : <span className="lp-logo-fallback">s</span>}
            <span>{siteName}</span>
          </Link>
          <nav className="lp-nav">
            <a href="#tinh-nang">Tính năng</a>
            <a href="#thu-suc">Thử sức</a>
            <a href="#bang-gia">Bảng giá</a>
          </nav>
          <div className="lp-headcta">
            <Link href="/login" className="lp-btn lp-btn-ghost">Đăng nhập</Link>
            <Link href={goApp} className="lp-btn lp-btn-primary">{hero?.primaryCtaLabel || 'Bắt đầu miễn phí'}</Link>
          </div>
        </div>
      </header>

      <section className="lp-hero">
        <div className="lp-container lp-hero-grid">
          <div className="lp-hero-text">
            {hero?.eyebrow && <span className="lp-eyebrow">{hero.eyebrow}</span>}
            <h1 className="lp-h1">{hero?.title || 'Luyện thi thông minh hơn với sQUIZ'}</h1>
            <p className="lp-sub">{hero?.subtitle || 'Ngân hàng câu hỏi đa lĩnh vực, thi thử chấm điểm tự động & AI chấm tự luận, theo dõi tiến độ rõ ràng.'}</p>
            <div className="lp-hero-cta">
              <Link href={hero?.primaryCtaHref || goApp} className="lp-btn lp-btn-primary lp-btn-lg">{hero?.primaryCtaLabel || 'Bắt đầu miễn phí'} <ArrowRightOutlined /></Link>
              <a href={hero?.secondaryCtaHref || '#thu-suc'} className="lp-btn lp-btn-outline lp-btn-lg">{hero?.secondaryCtaLabel || 'Thử sức ngay'}</a>
            </div>
            <p className="lp-trust">Miễn phí bắt đầu · Không cần thẻ · Hủy bất cứ lúc nào</p>
          </div>
          <div className="lp-hero-art" aria-hidden>
            <div className="lp-hero-blob" />
            <div className="lp-mock">
              <div className="lp-mock-top">
                <span className="lp-mock-dot" /><span className="lp-mock-dot" /><span className="lp-mock-dot" />
                <span className="lp-mock-tag">Đề thi thử</span>
              </div>
              <div className="lp-mock-q">Câu 1 · Thuật toán nào là mã hóa đối xứng?</div>
              <div className="lp-mock-opt lp-mock-correct"><span>A</span> AES <CheckCircleFilled /></div>
              <div className="lp-mock-opt"><span>B</span> RSA</div>
              <div className="lp-mock-opt"><span>C</span> ECC</div>
              <div className="lp-mock-bar"><i style={{ width: '72%' }} /></div>
              <div className="lp-mock-meta"><span>Tiến độ 72%</span><span>Điểm 8.5</span></div>
            </div>
            <div className="lp-card-float lp-card-a"><RobotOutlined /> AI chấm tự luận</div>
          </div>
        </div>
      </section>

      {sections.stats !== false && statItems.length > 0 && (
        <section className="lp-stats">
          <div className="lp-container lp-stats-grid" data-reveal>
            {statItems.map((s) => (
              <div key={s.label} className="lp-stat">
                <div className="lp-stat-num"><CountUp value={s.value} />+</div>
                <div className="lp-stat-label">{s.label}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {sections.sampleQuestion !== false && <SampleQuestionBlock goApp={goApp} />}

      {sections.features !== false && (
        <section id="tinh-nang" className="lp-section">
          <div className="lp-container">
            <h2 className="lp-h2">Vì sao chọn {siteName}?</h2>
            <div className="lp-feat-grid">
              {(landing?.features ?? []).map((f, i) => (
                <div key={i} className="lp-feat" data-reveal style={{ transitionDelay: `${i * 70}ms` }}>
                  <div className="lp-feat-icon">{FEATURE_ICON[f.icon || ''] ?? <CheckOutlined />}</div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {sections.plans !== false && (landing?.plans?.length ?? 0) > 0 && (
        <section id="bang-gia" className="lp-section lp-section-soft">
          <div className="lp-container">
            <h2 className="lp-h2">Chọn gói phù hợp</h2>
            <p className="lp-section-sub">Bắt đầu miễn phí, nâng cấp khi cần.</p>
            <div className="lp-plan-grid">
              {(landing?.plans ?? []).map((p, i) => (
                <div key={i} className={`lp-plan${p.highlighted ? ' lp-plan-hot' : ''}`} data-reveal style={{ transitionDelay: `${i * 80}ms` }}>
                  {p.highlighted && <span className="lp-plan-badge">Phổ biến</span>}
                  <h3 className="lp-plan-name">{p.name}</h3>
                  <div className="lp-plan-price">{p.price}<span>{p.period}</span></div>
                  <ul className="lp-plan-feats">
                    {(p.features ?? []).map((ft, j) => <li key={j}><CheckOutlined /> {ft}</li>)}
                  </ul>
                  <Link href={p.ctaHref || goApp} className={`lp-btn ${p.highlighted ? 'lp-btn-primary' : 'lp-btn-outline'}`} style={{ width: '100%', justifyContent: 'center' }}>{p.ctaLabel || 'Chọn'}</Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="lp-cta-final">
        <div className="lp-container" data-reveal>
          <h2>Sẵn sàng nâng điểm số của bạn?</h2>
          <p>Tham gia cùng hàng nghìn học viên đang ôn luyện mỗi ngày.</p>
          <Link href={goApp} className="lp-btn lp-btn-accent lp-btn-lg">{hero?.primaryCtaLabel || 'Bắt đầu miễn phí'} <ArrowRightOutlined /></Link>
          <div className="lp-cta-note">Miễn phí bắt đầu · Không cần thẻ tín dụng</div>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-container">
          <span>© {new Date().getFullYear()} {siteName}. {site?.general?.footerText || 'Nền tảng ôn luyện & thi trực tuyến.'}</span>
        </div>
      </footer>

      <style jsx global>{`
        .lp-container { max-width: 1140px; margin: 0 auto; padding: 0 20px; }
        .lp-header { position: sticky; top: 0; z-index: 50; background: rgba(255,255,255,0.85); backdrop-filter: blur(8px); border-bottom: 1px solid ${C.border}; }
        .lp-headinner { display: flex; align-items: center; gap: 24px; height: 64px; }
        .lp-brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 19px; color: ${C.fg}; text-decoration: none; }
        .lp-logo-fallback { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 9px; background: ${C.primary}; color: #fff; font-weight: 800; }
        .lp-nav { display: flex; gap: 24px; margin-left: auto; }
        .lp-nav a { color: ${C.muted}; text-decoration: none; font-weight: 500; font-size: 15px; }
        .lp-nav a:hover { color: ${C.primary}; }
        .lp-headcta { display: flex; gap: 10px; }
        .lp-btn { display: inline-flex; align-items: center; gap: 8px; padding: 9px 16px; border-radius: 10px; font-weight: 600; font-size: 14px; text-decoration: none; cursor: pointer; border: 1px solid transparent; transition: all .18s ease; }
        .lp-btn-lg { padding: 13px 24px; font-size: 16px; }
        .lp-btn-primary { background: ${C.primary}; color: #fff; }
        .lp-btn-primary:hover { background: ${C.primaryDark}; }
        .lp-btn-accent { background: #fff; color: ${C.primary}; }
        .lp-btn-accent:hover { background: ${C.tint}; }
        .lp-btn-ghost { color: ${C.fg}; background: transparent; }
        .lp-btn-ghost:hover { background: ${C.soft}; }
        .lp-btn-outline { background: #fff; color: ${C.primary}; border-color: ${C.primary}; }
        .lp-btn-outline:hover { background: #eef2ff; }
        .lp-hero { padding: 72px 0 56px; background: radial-gradient(1200px 400px at 80% -10%, #e0e7ff 0%, transparent 60%), ${C.bg}; }
        .lp-hero-grid { display: grid; grid-template-columns: 1.1fr .9fr; gap: 40px; align-items: center; }
        .lp-eyebrow { display: inline-block; background: #eef2ff; color: ${C.primary}; font-weight: 600; font-size: 13px; padding: 6px 12px; border-radius: 999px; margin-bottom: 16px; }
        .lp-h1 { font-size: 48px; line-height: 1.1; font-weight: 800; letter-spacing: -0.02em; margin: 0 0 16px; }
        .lp-sub { font-size: 18px; line-height: 1.6; color: ${C.muted}; margin: 0 0 28px; max-width: 540px; }
        .lp-hero-cta { display: flex; gap: 12px; flex-wrap: wrap; }
        .lp-trust { margin-top: 16px; font-size: 13px; color: ${C.muted}; }
        .lp-hero-art { position: relative; min-height: 320px; }
        .lp-hero-blob { position: absolute; inset: 0; margin: auto; width: 280px; height: 280px; background: linear-gradient(135deg, ${C.primary}, #818cf8); border-radius: 32px; transform: rotate(8deg); opacity: .12; }
        .lp-card-float { position: absolute; background: #fff; border: 1px solid ${C.border}; border-radius: 14px; padding: 11px 15px; font-weight: 600; font-size: 14px; box-shadow: 0 16px 36px rgba(2,6,23,.14); display: flex; gap: 8px; align-items: center; color: ${C.accent}; z-index: 3; animation: lp-float 3.5s ease-in-out infinite; }
        .lp-card-a { bottom: 24px; right: -6px; }
        .lp-mock { position: relative; z-index: 2; background: #fff; border: 1px solid ${C.border}; border-radius: 18px; padding: 18px; box-shadow: 0 24px 60px rgba(2,6,23,.14); max-width: 360px; margin: 0 auto; }
        .lp-mock-top { display: flex; align-items: center; gap: 6px; margin-bottom: 14px; }
        .lp-mock-dot { width: 9px; height: 9px; border-radius: 50%; background: #e2e8f0; }
        .lp-mock-tag { margin-left: auto; font-size: 11px; font-weight: 700; color: ${C.primary}; background: #eef2ff; padding: 3px 10px; border-radius: 999px; }
        .lp-mock-q { font-weight: 700; font-size: 15px; line-height: 1.4; margin-bottom: 12px; }
        .lp-mock-opt { display: flex; align-items: center; gap: 10px; border: 1.5px solid ${C.border}; border-radius: 10px; padding: 10px 12px; margin-bottom: 8px; font-size: 14px; color: ${C.fg}; }
        .lp-mock-opt span { width: 22px; height: 22px; border-radius: 6px; background: #f1f5f9; color: ${C.muted}; display: grid; place-items: center; font-weight: 700; font-size: 12px; }
        .lp-mock-correct { border-color: #16a34a; background: #f0fdf4; }
        .lp-mock-correct span { background: #dcfce7; color: #16a34a; }
        .lp-mock-correct .anticon { margin-left: auto; color: #16a34a; }
        .lp-mock-bar { height: 7px; border-radius: 999px; background: #eef2f7; margin-top: 14px; overflow: hidden; }
        .lp-mock-bar i { display: block; height: 100%; background: ${C.primary}; border-radius: 999px; }
        .lp-mock-meta { display: flex; justify-content: space-between; font-size: 12px; color: ${C.muted}; margin-top: 8px; }
        @keyframes lp-float { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }
        @keyframes lp-fadeup { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        .lp-hero-text > * { animation: lp-fadeup .5s ease both; }
        .lp-hero-art { animation: lp-fadeup .6s ease .1s both; }
        /* Scroll-reveal: fade-up khi cuộn tới (thêm class .lp-in qua IntersectionObserver). */
        [data-reveal] { opacity: 0; transform: translateY(24px); transition: opacity .55s cubic-bezier(.22,1,.36,1), transform .55s cubic-bezier(.22,1,.36,1); will-change: opacity, transform; }
        [data-reveal].lp-in { opacity: 1; transform: none; }
        @media (prefers-reduced-motion: reduce) { [data-reveal] { opacity: 1 !important; transform: none !important; } }
        .lp-stats { border-top: 1px solid ${C.border}; border-bottom: 1px solid ${C.border}; background: ${C.soft}; }
        .lp-stats-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 16px; padding: 32px 20px; }
        .lp-stat { text-align: center; }
        .lp-stat-num { font-size: 32px; font-weight: 800; color: ${C.primary}; font-variant-numeric: tabular-nums; }
        .lp-stat-label { font-size: 14px; color: ${C.muted}; margin-top: 4px; }
        .lp-section { padding: 64px 0; }
        .lp-section-soft { background: ${C.soft}; }
        .lp-h2 { font-size: 32px; font-weight: 800; text-align: center; margin: 0 0 8px; letter-spacing: -0.02em; }
        .lp-section-sub { text-align: center; color: ${C.muted}; margin: 0 0 36px; }
        .lp-feat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-top: 36px; }
        .lp-feat { background: #fff; border: 1px solid ${C.border}; border-radius: 16px; padding: 24px; transition: all .18s ease; }
        .lp-feat:hover { box-shadow: 0 12px 30px rgba(2,6,23,.08); transform: translateY(-3px); }
        .lp-feat-icon { width: 46px; height: 46px; border-radius: 12px; background: #eef2ff; color: ${C.primary}; display: grid; place-items: center; font-size: 22px; margin-bottom: 14px; }
        .lp-feat h3 { font-size: 17px; margin: 0 0 6px; }
        .lp-feat p { color: ${C.muted}; font-size: 14px; line-height: 1.55; margin: 0; }
        .lp-plan-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; align-items: stretch; }
        .lp-plan { position: relative; background: #fff; border: 1px solid ${C.border}; border-radius: 18px; padding: 28px 24px; display: flex; flex-direction: column; }
        .lp-plan-hot { border-color: ${C.primary}; box-shadow: 0 16px 40px rgba(37,99,235,.14); }
        .lp-plan-badge { position: absolute; top: -12px; left: 50%; transform: translateX(-50%); background: ${C.primary}; color: #fff; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 999px; }
        .lp-plan-name { font-size: 18px; margin: 0 0 8px; }
        .lp-plan-price { font-size: 34px; font-weight: 800; margin-bottom: 18px; }
        .lp-plan-price span { font-size: 15px; font-weight: 500; color: ${C.muted}; }
        .lp-plan-feats { list-style: none; padding: 0; margin: 0 0 22px; flex: 1; }
        .lp-plan-feats li { display: flex; gap: 8px; align-items: flex-start; padding: 7px 0; color: ${C.fg}; font-size: 14px; }
        .lp-plan-feats li .anticon { color: ${C.success}; margin-top: 3px; }
        .lp-cta-final { position: relative; overflow: hidden; background: radial-gradient(900px 300px at 50% -20%, #6366f1 0%, transparent 70%), linear-gradient(135deg, ${C.primaryDark}, ${C.primary}); color: #fff; text-align: center; padding: 72px 0; }
        .lp-cta-final .lp-container { position: relative; z-index: 2; }
        .lp-cta-final h2 { color: #fff; font-size: 34px; font-weight: 800; letter-spacing: -.02em; margin: 0 auto 12px; max-width: 640px; }
        .lp-cta-final p { color: rgba(255,255,255,.9); margin: 0 auto 28px; font-size: 17px; max-width: 520px; }
        .lp-cta-note { margin-top: 16px; font-size: 13px; color: rgba(255,255,255,.78); }
        .lp-footer { border-top: 1px solid ${C.border}; padding: 28px 0; color: ${C.muted}; font-size: 14px; text-align: center; }
        @media (max-width: 900px) {
          .lp-nav { display: none; }
          .lp-hero-grid { grid-template-columns: 1fr; }
          .lp-hero-art { display: none; }
          .lp-h1 { font-size: 34px; }
          .lp-stats-grid { grid-template-columns: repeat(3, 1fr); row-gap: 24px; }
          .lp-feat-grid { grid-template-columns: 1fr 1fr; }
          .lp-plan-grid { grid-template-columns: 1fr; }
        }
        @media (max-width: 560px) {
          .lp-stats-grid { grid-template-columns: repeat(2, 1fr); }
          .lp-feat-grid { grid-template-columns: 1fr; }
          .lp-headcta .lp-btn-ghost { display: none; }
        }
        /* reduced-motion: đã xử lý toàn cục ở globals.css (*{animation/transition !important}) */
      `}</style>
    </div>
  );
}

/** Khối "Thử sức 1 câu" — câu hỏi thật, chấm phía server, gợi mở đăng ký. */
function SampleQuestionBlock({ goApp }: { goApp: string }) {
  const [q, setQ] = useState<SampleQ | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<{ correct: boolean; correctAnswer: unknown; explanation: string | null } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => { getJSON<SampleQ>('/api/public/sample-question').then(setQ); }, []);

  const submit = async (optId: string) => {
    if (result || loading) return;
    setPicked(optId);
    setLoading(true);
    try {
      const res = await fetch(`/api/public/sample-question/${q!.id}/check`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer: optId }),
      });
      if (res.ok) setResult(await res.json());
    } catch { /* noop */ }
    setLoading(false);
  };

  if (!q) return null;
  const correctId = result ? String(result.correctAnswer).replace(/"/g, '') : null;

  return (
    <section id="thu-suc" className="lp-section">
      <div className="lp-container" style={{ maxWidth: 760 }}>
        <h2 className="lp-h2">Thử sức ngay với 1 câu hỏi</h2>
        <p className="lp-section-sub">Chọn đáp án để xem kết quả tức thì — không cần đăng ký.</p>
        <div style={{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 18, padding: 28, boxShadow: '0 10px 30px rgba(2,6,23,.06)' }}>
          {q.subjectName && <span className="lp-eyebrow" style={{ marginBottom: 12 }}>{q.subjectName}</span>}
          <p style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.5, margin: '0 0 18px' }}>{q.content}</p>
          <div style={{ display: 'grid', gap: 10 }}>
            {q.options?.map((o) => {
              const isPicked = picked === o.id;
              const isCorrect = !!result && correctId === o.id;
              const isWrongPick = !!result && isPicked && !isCorrect;
              let border = C.border, bg = '#fff';
              if (isCorrect) { border = C.success; bg = '#f0fdf4'; }
              else if (isWrongPick) { border = C.danger; bg = '#fef2f2'; }
              return (
                <button key={o.id} onClick={() => submit(o.id)} disabled={!!result || loading}
                  aria-pressed={isPicked}
                  style={{ textAlign: 'left', display: 'flex', alignItems: 'center', gap: 12, padding: '13px 16px', borderRadius: 12, border: `1.5px solid ${border}`, background: bg, color: C.fg, cursor: result ? 'default' : 'pointer', font: 'inherit', fontSize: 15, fontWeight: 500, transition: 'all .15s ease' }}>
                  <span style={{ width: 26, height: 26, borderRadius: 7, background: '#eef2ff', color: C.primary, display: 'grid', placeItems: 'center', fontWeight: 700, flexShrink: 0 }}>{o.id}</span>
                  <span style={{ flex: 1, color: C.fg }}>{o.text}</span>
                  {isCorrect && <CheckCircleFilled style={{ color: C.success }} />}
                  {isWrongPick && <CloseCircleFilled style={{ color: C.danger }} />}
                </button>
              );
            })}
          </div>
          {result && (
            <div style={{ marginTop: 18, padding: 16, borderRadius: 12, background: result.correct ? '#f0fdf4' : '#fffbeb', border: `1px solid ${result.correct ? '#bbf7d0' : '#fde68a'}` }}>
              <strong style={{ color: result.correct ? C.success : '#b45309' }}>
                {result.correct ? 'Chính xác!' : 'Chưa đúng — đừng lo!'}
              </strong>
              {result.explanation && <p style={{ margin: '6px 0 0', color: C.muted, fontSize: 14, lineHeight: 1.55 }}>{result.explanation}</p>}
              <div>
                <Link href={goApp} className="lp-btn lp-btn-primary" style={{ marginTop: 14 }}>
                  Đăng ký để luyện hàng nghìn câu <ArrowRightOutlined />
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
