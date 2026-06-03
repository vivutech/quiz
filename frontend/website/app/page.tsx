'use client';

/**
 * Trang chủ công khai (chưa đăng nhập) — landing hiện đại.
 *
 * Thiết kế "thời đại mới": aurora gradient + glassmorphism tinh tế, bento grid,
 * typography fluid (clamp), scroll-reveal, dark mode (auto + toggle), responsive
 * xuất sắc (375→1440+). Palette giáo dục: indigo + emerald.
 *
 * Nội dung CMS: /api/public/landing (hero, features, howItWorks, testimonials,
 * plans, faq, section toggles). Số liệu: /api/public/stats. Câu hỏi: /api/public/sample-question.
 */

import {
  BookOutlined, ClockCircleOutlined, RobotOutlined, LineChartOutlined,
  CheckOutlined, CheckCircleFilled, CloseCircleFilled, ArrowRightOutlined,
  MenuOutlined, CloseOutlined, BulbOutlined, BulbFilled,
} from '@ant-design/icons';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getToken } from '@/lib/api';
import { useSiteConfig } from '@/lib/public-config';

type Feature = { icon?: string; title: string; desc: string };
type Plan = { name: string; price: string; period?: string; highlighted?: boolean; features: string[]; ctaLabel?: string; ctaHref?: string };
type Step = { title: string; desc: string };
type Testimonial = { name: string; role: string; quote: string };
type Faq = { q: string; a: string };
type Landing = {
  hero: { eyebrow?: string; title: string; subtitle?: string; primaryCtaLabel?: string; primaryCtaHref?: string; secondaryCtaLabel?: string; secondaryCtaHref?: string };
  features: Feature[]; plans: Plan[]; howItWorks: Step[]; testimonials: Testimonial[]; faq: Faq[];
  sections: Record<string, boolean | undefined>;
};
type Stats = { subjects: number; exams: number; questions: number; attempts: number; students: number };
type SampleQ = { id: string; content: string; options: { id: string; text: string }[]; subjectName?: string | null };

const FEATURE_ICON: Record<string, React.ReactNode> = {
  book: <BookOutlined />, clock: <ClockCircleOutlined />, robot: <RobotOutlined />, chart: <LineChartOutlined />,
};

async function getJSON<T>(path: string): Promise<T | null> {
  try { const r = await fetch(path, { cache: 'no-store' }); return r.ok ? ((await r.json()) as T) : null; } catch { return null; }
}

function CountUp({ value }: { value: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setN(value); return; }
    const dur = 900; const start = performance.now(); let raf = 0;
    const tick = (t: number) => { const p = Math.min(1, (t - start) / dur); setN(Math.round(value * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{n.toLocaleString('vi-VN')}</>;
}

export default function LandingPage() {
  const { config: site } = useSiteConfig();
  const [loggedIn, setLoggedIn] = useState(false);
  const [landing, setLanding] = useState<Landing | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => { setLoggedIn(!!getToken()); }, []);
  useEffect(() => { getJSON<Landing>('/api/public/landing').then(setLanding); getJSON<Stats>('/api/public/stats').then(setStats); }, []);

  // Theme: đọc attribute đã được inline-script trong <head> set sẵn (chống flash);
  // fallback localStorage → hệ thống nếu vì lý do nào đó chưa set.
  useEffect(() => {
    const fromAttr = document.documentElement.dataset.lpTheme as 'light' | 'dark' | undefined;
    const saved = (typeof localStorage !== 'undefined' && localStorage.getItem('lp-theme')) as 'light' | 'dark' | null;
    const sys = typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const t = fromAttr ?? saved ?? sys; setTheme(t); document.documentElement.dataset.lpTheme = t;
  }, []);
  const toggleTheme = () => { const t = theme === 'dark' ? 'light' : 'dark'; setTheme(t); document.documentElement.dataset.lpTheme = t; try { localStorage.setItem('lp-theme', t); } catch { /* */ } };

  useEffect(() => { const onScroll = () => setScrolled(window.scrollY > 12); window.addEventListener('scroll', onScroll, { passive: true }); return () => window.removeEventListener('scroll', onScroll); }, []);

  // Scroll-reveal
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('lp-in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('[data-reveal]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [landing, stats]);

  const siteName = site?.general?.siteName || 'sQUIZ';
  const logoUrl = site?.header?.logoDesktopUrl || site?.branding?.logoUrl || null;
  const hero = landing?.hero;
  const sec = landing?.sections ?? {};
  const on = (k: string) => sec[k] !== false;
  const goApp = loggedIn ? '/learn' : '/login';

  const statItems = stats ? [
    { label: 'Môn học', value: stats.subjects }, { label: 'Đề thi', value: stats.exams },
    { label: 'Câu hỏi', value: stats.questions }, { label: 'Lượt làm bài', value: stats.attempts },
    { label: 'Học viên', value: stats.students },
  ] : [];

  const navLinks = (
    <>
      <a href="#tinh-nang" onClick={() => setMenuOpen(false)}>Tính năng</a>
      <a href="#cach-hoat-dong" onClick={() => setMenuOpen(false)}>Cách hoạt động</a>
      <a href="#thu-suc" onClick={() => setMenuOpen(false)}>Thử sức</a>
      <a href="#bang-gia" onClick={() => setMenuOpen(false)}>Bảng giá</a>
      <a href="#faq" onClick={() => setMenuOpen(false)}>FAQ</a>
    </>
  );

  return (
    <div className="lp-root">
      {/* Header */}
      <header className={`lp-header${scrolled ? ' lp-header-scrolled' : ''}`}>
        <div className="lp-container lp-headinner">
          <Link href="/" className="lp-brand">
            {logoUrl ? <Image src={logoUrl} alt={siteName} width={34} height={34} style={{ borderRadius: 8, objectFit: 'contain' }} /> : <span className="lp-logo-fallback">s</span>}
            <span>{siteName}</span>
          </Link>
          <nav className="lp-nav">{navLinks}</nav>
          <div className="lp-headcta">
            <button className="lp-icon-btn" onClick={toggleTheme} aria-label="Đổi giao diện sáng/tối">{theme === 'dark' ? <BulbFilled /> : <BulbOutlined />}</button>
            <Link href="/login" className="lp-btn lp-btn-ghost lp-hide-sm">Đăng nhập</Link>
            <Link href={goApp} className="lp-btn lp-btn-primary lp-hide-sm">{hero?.primaryCtaLabel || 'Bắt đầu miễn phí'}</Link>
            <button className="lp-icon-btn lp-menu-btn" onClick={() => setMenuOpen((v) => !v)} aria-label="Mở menu" aria-expanded={menuOpen}>{menuOpen ? <CloseOutlined /> : <MenuOutlined />}</button>
          </div>
        </div>
        {menuOpen && <nav className="lp-drawer">{navLinks}<Link href="/login" className="lp-btn lp-btn-ghost" onClick={() => setMenuOpen(false)}>Đăng nhập</Link><Link href={goApp} className="lp-btn lp-btn-primary" onClick={() => setMenuOpen(false)}>{hero?.primaryCtaLabel || 'Bắt đầu miễn phí'}</Link></nav>}
      </header>

      {/* Hero */}
      <section className="lp-hero">
        <div className="lp-aurora" aria-hidden><span /><span /><span /></div>
        <div className="lp-container lp-hero-grid">
          <div className="lp-hero-text">
            {hero?.eyebrow && <span className="lp-eyebrow">✦ {hero.eyebrow}</span>}
            <h1 className="lp-h1">{hero?.title || 'Luyện thi thông minh hơn với sQUIZ'}</h1>
            <p className="lp-sub">{hero?.subtitle || 'Ngân hàng câu hỏi đa lĩnh vực, thi thử chấm điểm tự động & AI chấm tự luận, theo dõi tiến độ rõ ràng.'}</p>
            <div className="lp-hero-cta">
              <Link href={hero?.primaryCtaHref || goApp} className="lp-btn lp-btn-primary lp-btn-lg">{hero?.primaryCtaLabel || 'Bắt đầu miễn phí'} <ArrowRightOutlined /></Link>
              <a href={hero?.secondaryCtaHref || '#thu-suc'} className="lp-btn lp-btn-outline lp-btn-lg">{hero?.secondaryCtaLabel || 'Thử sức ngay'}</a>
            </div>
            <p className="lp-trust">Miễn phí bắt đầu · Không cần thẻ · Hủy bất cứ lúc nào</p>
          </div>
          <div className="lp-hero-art" aria-hidden>
            <div className="lp-glass lp-mock">
              <div className="lp-mock-top"><span className="lp-mock-dot" /><span className="lp-mock-dot" /><span className="lp-mock-dot" /><span className="lp-mock-tag">Đề thi thử</span></div>
              <div className="lp-mock-q">Câu 1 · Thuật toán nào là mã hóa đối xứng?</div>
              <div className="lp-mock-opt lp-mock-correct"><span>A</span> AES <CheckCircleFilled /></div>
              <div className="lp-mock-opt"><span>B</span> RSA</div>
              <div className="lp-mock-opt"><span>C</span> ECC</div>
              <div className="lp-mock-bar"><i style={{ width: '72%' }} /></div>
              <div className="lp-mock-meta"><span>Tiến độ 72%</span><span>Điểm 8.5</span></div>
            </div>
            <div className="lp-glass lp-chip lp-chip-a"><RobotOutlined /> AI chấm tự luận</div>
            <div className="lp-glass lp-chip lp-chip-b"><LineChartOutlined /> +28% điểm số</div>
          </div>
        </div>
      </section>

      {/* Stats */}
      {on('stats') && statItems.length > 0 && (
        <section className="lp-statsband">
          <div className="lp-container lp-stats-grid" data-reveal>
            {statItems.map((s) => (
              <div key={s.label} className="lp-stat"><div className="lp-stat-num"><CountUp value={s.value} />+</div><div className="lp-stat-label">{s.label}</div></div>
            ))}
          </div>
        </section>
      )}

      {/* Thử sức */}
      {on('sampleQuestion') && <SampleQuestionBlock goApp={goApp} />}

      {/* Bento features */}
      {on('features') && (
        <section id="tinh-nang" className="lp-section">
          <div className="lp-container">
            <SectionHead eyebrow="Tính năng" title={`Vì sao chọn ${siteName}?`} sub="Mọi thứ bạn cần để luyện thi hiệu quả, trong một nền tảng." />
            <div className="lp-bento" data-reveal>
              {(landing?.features ?? []).map((f, i) => (
                <div key={i} className={`lp-bento-item${i === 0 ? ' lp-bento-lg' : ''}`}>
                  <div className="lp-feat-icon">{FEATURE_ICON[f.icon || ''] ?? <CheckOutlined />}</div>
                  <h3>{f.title}</h3><p>{f.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* How it works */}
      {on('howItWorks') && (landing?.howItWorks?.length ?? 0) > 0 && (
        <section id="cach-hoat-dong" className="lp-section lp-section-soft">
          <div className="lp-container">
            <SectionHead eyebrow="Cách hoạt động" title="Bắt đầu trong 3 bước" sub="Đơn giản, nhanh gọn — học được ngay." />
            <div className="lp-steps" data-reveal>
              {(landing?.howItWorks ?? []).map((s, i) => (
                <div key={i} className="lp-step"><div className="lp-step-num">{i + 1}</div><h3>{s.title}</h3><p>{s.desc}</p></div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Testimonials */}
      {on('testimonials') && (landing?.testimonials?.length ?? 0) > 0 && (
        <section className="lp-section">
          <div className="lp-container">
            <SectionHead eyebrow="Cảm nhận học viên" title="Được tin dùng bởi người học khắp nơi" />
            <div className="lp-tst-grid" data-reveal>
              {(landing?.testimonials ?? []).map((t, i) => (
                <figure key={i} className="lp-tst">
                  <blockquote>“{t.quote}”</blockquote>
                  <figcaption><span className="lp-avatar">{t.name.charAt(0)}</span><span><b>{t.name}</b><i>{t.role}</i></span></figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Pricing */}
      {on('plans') && (landing?.plans?.length ?? 0) > 0 && (
        <section id="bang-gia" className="lp-section lp-section-soft">
          <div className="lp-container">
            <SectionHead eyebrow="Bảng giá" title="Chọn gói phù hợp" sub="Bắt đầu miễn phí, nâng cấp khi cần." />
            <div className="lp-plan-grid" data-reveal>
              {(landing?.plans ?? []).map((p, i) => (
                <div key={i} className={`lp-plan${p.highlighted ? ' lp-plan-hot' : ''}`} style={{ transitionDelay: `${i * 70}ms` }} data-reveal>
                  {p.highlighted && <span className="lp-plan-badge">Phổ biến</span>}
                  <h3 className="lp-plan-name">{p.name}</h3>
                  <div className="lp-plan-price">{p.price}<span>{p.period}</span></div>
                  <ul className="lp-plan-feats">{(p.features ?? []).map((ft, j) => <li key={j}><CheckOutlined /> {ft}</li>)}</ul>
                  <Link href={p.ctaHref || goApp} className={`lp-btn ${p.highlighted ? 'lp-btn-primary' : 'lp-btn-outline'}`} style={{ width: '100%', justifyContent: 'center' }}>{p.ctaLabel || 'Chọn'}</Link>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      {on('faq') && (landing?.faq?.length ?? 0) > 0 && (
        <section id="faq" className="lp-section">
          <div className="lp-container lp-faq-wrap">
            <SectionHead eyebrow="FAQ" title="Câu hỏi thường gặp" />
            <div className="lp-faq" data-reveal>
              {(landing?.faq ?? []).map((f, i) => (
                <details key={i} className="lp-faq-item"><summary>{f.q}<ArrowRightOutlined className="lp-faq-chev" /></summary><div className="lp-faq-a">{f.a}</div></details>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA */}
      <section className="lp-cta-final">
        <div className="lp-container" data-reveal>
          <h2>Sẵn sàng nâng điểm số của bạn?</h2>
          <p>Tham gia cùng hàng nghìn học viên đang ôn luyện mỗi ngày.</p>
          <Link href={goApp} className="lp-btn lp-btn-accent lp-btn-lg">{hero?.primaryCtaLabel || 'Bắt đầu miễn phí'} <ArrowRightOutlined /></Link>
          <div className="lp-cta-note">Miễn phí bắt đầu · Không cần thẻ tín dụng</div>
        </div>
      </section>

      <footer className="lp-footer"><div className="lp-container">© {new Date().getFullYear()} {siteName}. {site?.general?.footerText || 'Nền tảng ôn luyện & thi trực tuyến.'}</div></footer>

      <style jsx global>{`
        :root {
          --lp-bg:#ffffff; --lp-surface:#ffffff; --lp-soft:#f8fafc; --lp-fg:#0f172a; --lp-muted:#64748b;
          --lp-border:#e7e9f0; --lp-primary:#4F46E5; --lp-primary-2:#4338CA; --lp-accent:#10B981;
          --lp-tint:#EEF2FF; --lp-glass:rgba(255,255,255,.7); --lp-glass-bd:rgba(255,255,255,.6);
          --lp-shadow:0 18px 50px rgba(2,6,23,.10); --lp-shadow-sm:0 8px 24px rgba(2,6,23,.07);
        }
        :root[data-lp-theme="dark"] {
          --lp-bg:#0b1020; --lp-surface:#131a2e; --lp-soft:#0e1424; --lp-fg:#e9edf5; --lp-muted:#9aa6bd;
          --lp-border:#243049; --lp-primary:#818cf8; --lp-primary-2:#6366f1; --lp-accent:#34d399;
          --lp-tint:rgba(129,140,248,.14); --lp-glass:rgba(20,28,48,.55); --lp-glass-bd:rgba(255,255,255,.12);
          --lp-shadow:0 18px 50px rgba(0,0,0,.45); --lp-shadow-sm:0 8px 24px rgba(0,0,0,.4);
        }
        .lp-root { background:var(--lp-bg); color:var(--lp-fg); min-height:100dvh; transition:background .3s ease,color .3s ease; }
        .lp-container { max-width:1160px; margin:0 auto; padding:0 clamp(16px,4vw,24px); }
        .lp-header { position:sticky; top:0; z-index:50; border-bottom:1px solid transparent;
          background:color-mix(in srgb, var(--lp-bg) 60%, transparent);
          backdrop-filter:blur(14px); transition:background .25s ease, border-color .25s ease, box-shadow .25s ease; }
        .lp-header-scrolled { background:color-mix(in srgb, var(--lp-bg) 80%, transparent); border-bottom-color:var(--lp-border); box-shadow:var(--lp-shadow-sm); }
        .lp-headinner { display:flex; align-items:center; gap:20px; height:64px; }
        .lp-brand { display:flex; align-items:center; gap:10px; font-weight:800; font-size:19px; color:var(--lp-fg); text-decoration:none; }
        .lp-logo-fallback { display:grid; place-items:center; width:34px; height:34px; border-radius:9px; background:var(--lp-primary); color:#fff; font-weight:800; }
        .lp-nav { display:flex; gap:22px; margin-left:auto; }
        .lp-nav a { color:var(--lp-muted); text-decoration:none; font-weight:500; font-size:15px; transition:color .15s; }
        .lp-nav a:hover { color:var(--lp-primary); }
        .lp-headcta { display:flex; gap:8px; align-items:center; margin-left:0; }
        .lp-nav + .lp-headcta { margin-left:0; }
        .lp-nav { margin-left:auto; } .lp-headcta { margin-left:16px; }
        .lp-icon-btn { display:grid; place-items:center; width:40px; height:40px; border-radius:10px; border:1px solid var(--lp-border); background:var(--lp-surface); color:var(--lp-fg); cursor:pointer; font-size:16px; transition:all .15s; }
        .lp-icon-btn:hover { border-color:var(--lp-primary); color:var(--lp-primary); }
        .lp-menu-btn { display:none; }
        .lp-btn { display:inline-flex; align-items:center; gap:8px; padding:9px 16px; border-radius:11px; font-weight:600; font-size:14px; text-decoration:none; cursor:pointer; border:1px solid transparent; transition:transform .15s ease, background .15s ease, box-shadow .15s ease; }
        .lp-btn:active { transform:scale(.97); }
        .lp-btn-lg { padding:13px 24px; font-size:16px; }
        .lp-btn-primary { background:var(--lp-primary); color:#fff; box-shadow:0 8px 20px color-mix(in srgb, var(--lp-primary) 35%, transparent); }
        .lp-btn-primary:hover { background:var(--lp-primary-2); transform:translateY(-2px); }
        .lp-btn-outline { background:var(--lp-surface); color:var(--lp-primary); border-color:var(--lp-primary); }
        .lp-btn-outline:hover { background:var(--lp-tint); }
        .lp-btn-ghost { color:var(--lp-fg); background:transparent; }
        .lp-btn-ghost:hover { background:var(--lp-soft); }
        .lp-btn-accent { background:#fff; color:var(--lp-primary); }
        .lp-btn-accent:hover { transform:translateY(-2px); }
        .lp-drawer { display:flex; flex-direction:column; gap:6px; padding:12px clamp(16px,4vw,24px) 18px; background:var(--lp-bg); border-bottom:1px solid var(--lp-border); }
        .lp-drawer a { padding:10px 4px; color:var(--lp-fg); text-decoration:none; font-weight:500; border-bottom:1px solid var(--lp-border); }
        .lp-drawer .lp-btn { margin-top:6px; justify-content:center; }

        /* Kéo hero lên dưới header để gradient chạy sát đỉnh trang, header frosted đè lên. */
        .lp-hero { position:relative; overflow:hidden; margin-top:-64px; padding:calc(64px + clamp(40px,7vw,72px)) 0 clamp(40px,6vw,60px); }
        .lp-aurora { position:absolute; inset:0; z-index:0; pointer-events:none; filter:blur(70px); opacity:.55; }
        .lp-aurora span { position:absolute; border-radius:50%; }
        .lp-aurora span:nth-child(1){ width:480px;height:480px; background:var(--lp-primary); top:-160px; left:-80px; animation:lp-aur 14s ease-in-out infinite; }
        .lp-aurora span:nth-child(2){ width:420px;height:420px; background:var(--lp-accent); top:-120px; right:-60px; animation:lp-aur 16s ease-in-out infinite reverse; }
        .lp-aurora span:nth-child(3){ width:360px;height:360px; background:#a78bfa; bottom:-180px; left:40%; animation:lp-aur 18s ease-in-out infinite; }
        @keyframes lp-aur { 0%,100%{ transform:translate(0,0) scale(1); } 50%{ transform:translate(30px,20px) scale(1.1); } }
        .lp-hero-grid { position:relative; z-index:1; display:grid; grid-template-columns:1.08fr .92fr; gap:clamp(28px,5vw,48px); align-items:center; }
        .lp-eyebrow { display:inline-block; background:var(--lp-tint); color:var(--lp-primary); font-weight:600; font-size:13px; padding:6px 13px; border-radius:999px; margin-bottom:18px; }
        .lp-h1 { font-size:clamp(32px,5.2vw,54px); line-height:1.08; font-weight:800; letter-spacing:-.025em; margin:0 0 18px; color:var(--lp-fg); }
        .lp-sub { font-size:clamp(16px,2vw,19px); line-height:1.6; color:var(--lp-muted); margin:0 0 28px; max-width:560px; }
        .lp-hero-cta { display:flex; gap:12px; flex-wrap:wrap; }
        .lp-trust { margin-top:16px; font-size:13px; color:var(--lp-muted); }
        .lp-hero-art { position:relative; min-height:320px; }
        .lp-glass { background:var(--lp-glass); backdrop-filter:blur(14px); border:1px solid var(--lp-glass-bd); box-shadow:var(--lp-shadow); }
        .lp-mock { border-radius:18px; padding:18px; max-width:380px; margin:0 auto; position:relative; z-index:2; }
        .lp-mock-top { display:flex; align-items:center; gap:6px; margin-bottom:14px; }
        .lp-mock-dot { width:9px; height:9px; border-radius:50%; background:var(--lp-border); }
        .lp-mock-tag { margin-left:auto; font-size:11px; font-weight:700; color:var(--lp-primary); background:var(--lp-tint); padding:3px 10px; border-radius:999px; }
        .lp-mock-q { font-weight:700; font-size:15px; line-height:1.4; margin-bottom:12px; color:var(--lp-fg); }
        .lp-mock-opt { display:flex; align-items:center; gap:10px; border:1.5px solid var(--lp-border); border-radius:10px; padding:10px 12px; margin-bottom:8px; font-size:14px; color:var(--lp-fg); }
        .lp-mock-opt span { width:22px; height:22px; border-radius:6px; background:var(--lp-soft); color:var(--lp-muted); display:grid; place-items:center; font-weight:700; font-size:12px; }
        .lp-mock-correct { border-color:var(--lp-accent); background:color-mix(in srgb, var(--lp-accent) 12%, transparent); }
        .lp-mock-correct span { background:color-mix(in srgb, var(--lp-accent) 22%, transparent); color:var(--lp-accent); }
        .lp-mock-correct .anticon { margin-left:auto; color:var(--lp-accent); }
        .lp-mock-bar { height:7px; border-radius:999px; background:var(--lp-soft); margin-top:14px; overflow:hidden; }
        .lp-mock-bar i { display:block; height:100%; background:var(--lp-primary); }
        .lp-mock-meta { display:flex; justify-content:space-between; font-size:12px; color:var(--lp-muted); margin-top:8px; }
        .lp-chip { position:absolute; z-index:3; border-radius:13px; padding:10px 14px; font-weight:600; font-size:13px; display:flex; gap:8px; align-items:center; animation:lp-float 4s ease-in-out infinite; }
        .lp-chip-a { bottom:18px; right:-8px; color:var(--lp-accent); }
        .lp-chip-b { top:4px; left:-12px; color:var(--lp-primary); animation-delay:1.2s; }
        @keyframes lp-float { 0%,100%{ transform:translateY(0); } 50%{ transform:translateY(-9px); } }

        .lp-statsband { border-top:1px solid var(--lp-border); border-bottom:1px solid var(--lp-border); background:var(--lp-soft); }
        .lp-stats-grid { display:grid; grid-template-columns:repeat(5,1fr); gap:16px; padding:clamp(24px,4vw,34px) 0; }
        .lp-stat { text-align:center; }
        .lp-stat-num { font-size:clamp(24px,3.5vw,34px); font-weight:800; color:var(--lp-primary); font-variant-numeric:tabular-nums; }
        .lp-stat-label { font-size:14px; color:var(--lp-muted); margin-top:4px; }

        .lp-section { padding:clamp(48px,7vw,72px) 0; }
        .lp-section-soft { background:var(--lp-soft); }
        .lp-shead { text-align:center; margin-bottom:clamp(28px,4vw,40px); }
        .lp-shead .lp-eyebrow { margin-bottom:12px; }
        .lp-h2 { font-size:clamp(26px,3.6vw,36px); font-weight:800; letter-spacing:-.02em; margin:0 0 8px; color:var(--lp-fg); }
        .lp-shead p { color:var(--lp-muted); margin:0; font-size:16px; }

        .lp-bento { display:grid; grid-template-columns:repeat(3,1fr); gap:18px; }
        .lp-bento-item { background:var(--lp-surface); border:1px solid var(--lp-border); border-radius:18px; padding:24px; transition:transform .2s ease, box-shadow .2s ease; }
        .lp-bento-item:hover { transform:translateY(-4px); box-shadow:var(--lp-shadow); }
        .lp-bento-lg { grid-column:span 2; background:linear-gradient(135deg, var(--lp-primary), var(--lp-primary-2)); }
        .lp-feat-icon { width:48px; height:48px; border-radius:13px; background:var(--lp-tint); color:var(--lp-primary); display:grid; place-items:center; font-size:23px; margin-bottom:14px; }
        .lp-bento-item h3 { font-size:18px; margin:0 0 6px; color:var(--lp-fg); }
        .lp-bento-item p { color:var(--lp-muted); font-size:14px; line-height:1.55; margin:0; }
        /* Card indigo lớn: chữ trắng — đặt sau + specificity cao hơn (.lp-bento-item.lp-bento-lg) để thắng rule chung. */
        .lp-bento-item.lp-bento-lg h3 { color:#fff; }
        .lp-bento-item.lp-bento-lg p { color:rgba(255,255,255,.92); }
        .lp-bento-item.lp-bento-lg .lp-feat-icon { background:rgba(255,255,255,.18); color:#fff; }

        .lp-steps { display:grid; grid-template-columns:repeat(3,1fr); gap:20px; counter-reset:step; }
        .lp-step { position:relative; text-align:center; padding:8px 12px; }
        .lp-step-num { width:54px; height:54px; border-radius:50%; margin:0 auto 14px; display:grid; place-items:center; font-weight:800; font-size:22px; color:#fff; background:linear-gradient(135deg, var(--lp-primary), var(--lp-accent)); box-shadow:var(--lp-shadow-sm); }
        .lp-step h3 { font-size:17px; margin:0 0 6px; color:var(--lp-fg); }
        .lp-step p { color:var(--lp-muted); font-size:14px; line-height:1.55; margin:0; }

        .lp-tst-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:18px; }
        .lp-tst { background:var(--lp-surface); border:1px solid var(--lp-border); border-radius:18px; padding:24px; margin:0; box-shadow:var(--lp-shadow-sm); }
        .lp-tst blockquote { margin:0 0 16px; font-size:15px; line-height:1.6; color:var(--lp-fg); }
        .lp-tst figcaption { display:flex; gap:12px; align-items:center; }
        .lp-avatar { width:40px; height:40px; border-radius:50%; background:var(--lp-tint); color:var(--lp-primary); display:grid; place-items:center; font-weight:800; flex-shrink:0; }
        .lp-tst figcaption b { display:block; color:var(--lp-fg); font-size:14px; }
        .lp-tst figcaption i { color:var(--lp-muted); font-size:13px; font-style:normal; }

        .lp-plan-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:18px; align-items:stretch; }
        .lp-plan { position:relative; background:var(--lp-surface); border:1px solid var(--lp-border); border-radius:18px; padding:28px 24px; display:flex; flex-direction:column; transition:transform .2s ease; }
        .lp-plan:hover { transform:translateY(-4px); }
        .lp-plan-hot { border-color:var(--lp-primary); box-shadow:0 16px 40px color-mix(in srgb, var(--lp-primary) 22%, transparent); }
        .lp-plan-badge { position:absolute; top:-12px; left:50%; transform:translateX(-50%); background:var(--lp-primary); color:#fff; font-size:12px; font-weight:700; padding:4px 12px; border-radius:999px; }
        .lp-plan-name { font-size:18px; margin:0 0 8px; color:var(--lp-fg); }
        .lp-plan-price { font-size:34px; font-weight:800; margin-bottom:18px; color:var(--lp-fg); }
        .lp-plan-price span { font-size:15px; font-weight:500; color:var(--lp-muted); }
        .lp-plan-feats { list-style:none; padding:0; margin:0 0 22px; flex:1; }
        .lp-plan-feats li { display:flex; gap:8px; align-items:flex-start; padding:7px 0; color:var(--lp-fg); font-size:14px; }
        .lp-plan-feats li .anticon { color:var(--lp-accent); margin-top:3px; }

        .lp-faq-wrap { max-width:760px; }
        .lp-faq-item { border:1px solid var(--lp-border); border-radius:13px; margin-bottom:10px; background:var(--lp-surface); overflow:hidden; }
        .lp-faq-item summary { list-style:none; cursor:pointer; padding:16px 18px; font-weight:600; color:var(--lp-fg); display:flex; align-items:center; justify-content:space-between; gap:12px; }
        .lp-faq-item summary::-webkit-details-marker { display:none; }
        .lp-faq-chev { transition:transform .2s ease; color:var(--lp-muted); }
        .lp-faq-item[open] .lp-faq-chev { transform:rotate(90deg); }
        .lp-faq-a { padding:0 18px 16px; color:var(--lp-muted); font-size:14px; line-height:1.6; }

        .lp-cta-final { position:relative; overflow:hidden; background:linear-gradient(135deg, var(--lp-primary-2), var(--lp-primary)); color:#fff; text-align:center; padding:clamp(52px,7vw,72px) 0; }
        .lp-cta-final h2 { color:#fff; font-size:clamp(26px,3.6vw,34px); font-weight:800; margin:0 auto 12px; max-width:640px; }
        .lp-cta-final p { color:rgba(255,255,255,.9); margin:0 auto 28px; font-size:17px; max-width:520px; }
        .lp-cta-note { margin-top:16px; font-size:13px; color:rgba(255,255,255,.78); }
        .lp-footer { border-top:1px solid var(--lp-border); padding:28px 0; color:var(--lp-muted); font-size:14px; text-align:center; }

        .lp-hero-text > * { animation:lp-fadeup .5s ease both; }
        .lp-hero-art { animation:lp-fadeup .6s ease .1s both; }
        @keyframes lp-fadeup { from { opacity:0; transform:translateY(16px); } to { opacity:1; transform:none; } }
        [data-reveal] { opacity:0; transform:translateY(24px); transition:opacity .55s cubic-bezier(.22,1,.36,1), transform .55s cubic-bezier(.22,1,.36,1); }
        [data-reveal].lp-in { opacity:1; transform:none; }
        @media (prefers-reduced-motion: reduce) { [data-reveal]{ opacity:1!important; transform:none!important; } .lp-aurora span,.lp-chip{ animation:none!important; } }

        @media (max-width:900px) {
          .lp-nav { display:none; } .lp-menu-btn { display:grid; } .lp-hide-sm { display:none; }
          .lp-hero-grid { grid-template-columns:1fr; } .lp-hero-art { display:none; }
          .lp-stats-grid { grid-template-columns:repeat(3,1fr); row-gap:22px; }
          .lp-bento { grid-template-columns:1fr 1fr; } .lp-bento-lg { grid-column:span 2; }
          .lp-steps, .lp-tst-grid, .lp-plan-grid { grid-template-columns:1fr; }
        }
        @media (max-width:560px) {
          .lp-stats-grid { grid-template-columns:repeat(2,1fr); }
          .lp-bento, .lp-bento-lg { grid-template-columns:1fr; grid-column:auto; }
        }
      `}</style>
    </div>
  );
}

function SectionHead({ eyebrow, title, sub }: { eyebrow: string; title: string; sub?: string }) {
  return (
    <div className="lp-shead" data-reveal>
      <span className="lp-eyebrow">{eyebrow}</span>
      <h2 className="lp-h2">{title}</h2>
      {sub && <p>{sub}</p>}
    </div>
  );
}

function SampleQuestionBlock({ goApp }: { goApp: string }) {
  const [q, setQ] = useState<SampleQ | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [result, setResult] = useState<{ correct: boolean; correctAnswer: unknown; explanation: string | null } | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => { getJSON<SampleQ>('/api/public/sample-question').then(setQ); }, []);
  const submit = async (optId: string) => {
    if (result || loading) return;
    setPicked(optId); setLoading(true);
    try { const res = await fetch(`/api/public/sample-question/${q!.id}/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer: optId }) }); if (res.ok) setResult(await res.json()); } catch { /* */ }
    setLoading(false);
  };
  if (!q) return null;
  const correctId = result ? String(result.correctAnswer).replace(/"/g, '') : null;
  return (
    <section id="thu-suc" className="lp-section">
      <div className="lp-container" style={{ maxWidth: 760 }}>
        <SectionHead eyebrow="Trải nghiệm thử" title="Thử sức ngay với 1 câu hỏi" sub="Chọn đáp án để xem kết quả tức thì — không cần đăng ký." />
        <div className="lp-glass" style={{ borderRadius: 18, padding: 'clamp(20px,4vw,28px)' }}>
          {q.subjectName && <span className="lp-eyebrow" style={{ marginBottom: 12 }}>{q.subjectName}</span>}
          <p style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.5, margin: '0 0 18px', color: 'var(--lp-fg)' }}>{q.content}</p>
          <div style={{ display: 'grid', gap: 10 }}>
            {q.options?.map((o) => {
              const isPicked = picked === o.id; const isCorrect = !!result && correctId === o.id; const isWrong = !!result && isPicked && !isCorrect;
              return (
                <button key={o.id} onClick={() => submit(o.id)} disabled={!!result || loading} aria-pressed={isPicked}
                  className={`lp-sq-opt${isCorrect ? ' lp-sq-correct' : ''}${isWrong ? ' lp-sq-wrong' : ''}`}>
                  <span className="lp-sq-key">{o.id}</span><span style={{ flex: 1 }}>{o.text}</span>
                  {isCorrect && <CheckCircleFilled style={{ color: 'var(--lp-accent)' }} />}{isWrong && <CloseCircleFilled style={{ color: '#ef4444' }} />}
                </button>
              );
            })}
          </div>
          {result && (
            <div style={{ marginTop: 18, padding: 16, borderRadius: 12, background: result.correct ? 'color-mix(in srgb, var(--lp-accent) 12%, transparent)' : 'rgba(245,158,11,.12)', border: `1px solid ${result.correct ? 'var(--lp-accent)' : '#fbbf24'}` }}>
              <strong style={{ color: result.correct ? 'var(--lp-accent)' : '#b45309' }}>{result.correct ? 'Chính xác!' : 'Chưa đúng — đừng lo!'}</strong>
              {result.explanation && <p style={{ margin: '6px 0 0', color: 'var(--lp-muted)', fontSize: 14, lineHeight: 1.55 }}>{result.explanation}</p>}
              <div><Link href={goApp} className="lp-btn lp-btn-primary" style={{ marginTop: 14 }}>Đăng ký để luyện hàng nghìn câu <ArrowRightOutlined /></Link></div>
            </div>
          )}
        </div>
      </div>
      <style jsx global>{`
        .lp-sq-opt { text-align:left; display:flex; align-items:center; gap:12px; padding:13px 16px; border-radius:12px; border:1.5px solid var(--lp-border); background:var(--lp-surface); color:var(--lp-fg); cursor:pointer; font:inherit; font-size:15px; font-weight:500; transition:border-color .15s, background .15s; }
        .lp-sq-opt:hover:not(:disabled) { border-color:var(--lp-primary); }
        .lp-sq-opt:disabled { cursor:default; }
        .lp-sq-key { width:26px; height:26px; border-radius:7px; background:var(--lp-tint); color:var(--lp-primary); display:grid; place-items:center; font-weight:700; flex-shrink:0; }
        .lp-sq-correct { border-color:var(--lp-accent); background:color-mix(in srgb, var(--lp-accent) 12%, transparent); }
        .lp-sq-wrong { border-color:#ef4444; background:rgba(239,68,68,.08); }
      `}</style>
    </section>
  );
}
