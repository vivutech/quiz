'use client';

import {
  ApartmentOutlined,
  BarChartOutlined,
  BellOutlined,
  BookOutlined,
  ClockCircleOutlined,
  CustomerServiceOutlined,
  FacebookFilled,
  FileTextOutlined,
  HeartOutlined,
  HomeOutlined,
  IdcardOutlined,
  LineChartOutlined,
  MailOutlined,
  QuestionCircleOutlined,
  ReadOutlined,
  SaveOutlined,
  ThunderboltFilled,
  TrophyOutlined,
  UserOutlined,
  YoutubeFilled,
} from '@ant-design/icons';
import Link from 'next/link';
import { useSiteConfig, type FooterColumn, type SocialLink } from '@/lib/public-config';

// ── Icon helpers ──────────────────────────────────────────────────────────────

/** Map explicit iconKey string → antd icon */
function iconForKey(key: string): React.ReactNode {
  switch (key) {
    case 'HomeOutlined':         return <HomeOutlined />;
    case 'BookOutlined':         return <BookOutlined />;
    case 'ReadOutlined':         return <ReadOutlined />;
    case 'FileTextOutlined':     return <FileTextOutlined />;
    case 'TrophyOutlined':       return <TrophyOutlined />;
    case 'BarChartOutlined':     return <BarChartOutlined />;
    case 'ThunderboltFilled':    return <ThunderboltFilled style={{ color: '#f59e0b' }} />;
    case 'UserOutlined':         return <UserOutlined />;
    case 'IdcardOutlined':       return <IdcardOutlined />;
    case 'LineChartOutlined':    return <LineChartOutlined />;
    case 'ClockCircleOutlined':  return <ClockCircleOutlined />;
    case 'HeartOutlined':        return <HeartOutlined />;
    case 'SaveOutlined':         return <SaveOutlined />;
    case 'BellOutlined':         return <BellOutlined />;
    case 'CustomerServiceOutlined': return <CustomerServiceOutlined />;
    case 'MailOutlined':         return <MailOutlined />;
    case 'ApartmentOutlined':    return <ApartmentOutlined />;
    default:                     return <QuestionCircleOutlined />;
  }
}

/** Auto-resolve icon from href when no iconKey provided */
function iconForHref(href: string): React.ReactNode {
  if (href === '/learn')                    return <HomeOutlined />;
  if (href === '/learn/practice')           return <ReadOutlined />;
  if (href === '/learn/quick-test')         return <ThunderboltFilled style={{ color: '#f59e0b' }} />;
  if (href === '/learn/exams')              return <FileTextOutlined />;
  if (href === '/learn/contest')            return <TrophyOutlined />;
  if (href === '/learn/leaderboard')        return <BarChartOutlined />;
  if (href === '/learn/profile')            return <IdcardOutlined />;
  if (href === '/learn/results')            return <LineChartOutlined />;
  if (href === '/learn/history')            return <ClockCircleOutlined />;
  if (href === '/learn/saved')              return <SaveOutlined />;
  if (href === '/learn/notifications')      return <BellOutlined />;
  if (href === '/learn/support')            return <CustomerServiceOutlined />;
  if (href.startsWith('mailto:'))          return <MailOutlined />;
  if (href === '/contact')                  return <MailOutlined />;
  return <BookOutlined />;
}

/** Pick icon: explicit iconKey → href fallback */
function resolveIcon(iconKey: string | undefined, href: string): React.ReactNode {
  return iconKey ? iconForKey(iconKey) : iconForHref(href);
}

// ── Static fallback columns shown when CMS footer has no columns configured ──
const STATIC_COLUMNS: Array<{ heading: string; links: Array<{ href: string; label: string; icon: React.ReactNode; external?: boolean }> }> = [
  {
    heading: 'Khám phá',
    links: [
      { href: '/learn',          label: 'Trang chủ',     icon: <HomeOutlined /> },
      { href: '/learn/practice', label: 'Đề luyện tập',  icon: <BookOutlined /> },
      { href: '/learn/exams',    label: 'Thi thử',       icon: <FileTextOutlined /> },
      { href: '/learn/contest',  label: 'Cuộc thi',      icon: <TrophyOutlined /> },
    ],
  },
  {
    heading: 'Tài khoản',
    links: [
      { href: '/learn/profile',  label: 'Hồ sơ',            icon: <IdcardOutlined /> },
      { href: '/learn/results',  label: 'Kết quả học tập',  icon: <LineChartOutlined /> },
      { href: '/learn/history',  label: 'Lịch sử làm bài',  icon: <ClockCircleOutlined /> },
      { href: '/learn/saved',    label: 'Đề đã lưu',        icon: <SaveOutlined /> },
    ],
  },
  {
    heading: 'Hỗ trợ',
    links: [
      { href: '/learn/support',             label: 'Trung tâm trợ giúp',  icon: <CustomerServiceOutlined /> },
      { href: 'mailto:support@squiz.local', label: 'Liên hệ qua email',   icon: <MailOutlined />, external: true },
    ],
  },
];

/** Render social icon from platform key */
function SocialIcon({ platform }: { platform: string }) {
  switch (platform.toLowerCase()) {
    case 'facebook':  return <FacebookFilled />;
    case 'youtube':   return <YoutubeFilled />;
    case 'zalo':      return <span style={{ fontWeight: 700, fontSize: 11, lineHeight: 1 }}>Z</span>;
    case 'tiktok':    return <span style={{ fontWeight: 700, fontSize: 11, lineHeight: 1 }}>TT</span>;
    case 'twitter':   return <span style={{ fontWeight: 700, fontSize: 11, lineHeight: 1 }}>X</span>;
    case 'instagram': return <span style={{ fontStyle: 'italic', fontWeight: 700, fontSize: 11, lineHeight: 1 }}>Ig</span>;
    default:          return <span style={{ fontSize: 11, lineHeight: 1 }}>{platform.slice(0, 2).toUpperCase()}</span>;
  }
}

function SocialLinks({ socials }: { socials: SocialLink[] }) {
  if (!socials || socials.length === 0) return null;
  return (
    <div className="learnFooterSocials" aria-label="Mạng xã hội">
      {socials.map((s) => (
        <a
          key={s.platform}
          href={s.url}
          target="_blank"
          rel="noopener noreferrer"
          className="learnFooterSocialBtn"
          aria-label={s.platform}
          title={s.platform}
        >
          <SocialIcon platform={s.platform} />
        </a>
      ))}
    </div>
  );
}

/** Render CMS-managed columns (with icon auto-resolved from iconKey or href) */
function CmsColumn({ col }: { col: FooterColumn }) {
  return (
    <div className="learnFooterCol">
      <h4 className="learnFooterColHead">{col.title}</h4>
      <ul className="learnFooterColList" role="list">
        {col.links.map((link, idx) => {
          const icon = resolveIcon(link.iconKey, link.href);
          const isExternal = link.href.startsWith('mailto:') || link.href.startsWith('http');
          return (
            <li key={`${idx}-${link.href}`}>
              {isExternal ? (
                <a href={link.href} className="learnFooterLink">
                  <span className="learnFooterLinkIcon" aria-hidden>{icon}</span>
                  <span>{link.label}</span>
                </a>
              ) : (
                <Link href={link.href} className="learnFooterLink">
                  <span className="learnFooterLinkIcon" aria-hidden>{icon}</span>
                  <span>{link.label}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Render static fallback columns */
function StaticColumn({ col }: { col: typeof STATIC_COLUMNS[0] }) {
  return (
    <div className="learnFooterCol">
      <h4 className="learnFooterColHead">{col.heading}</h4>
      <ul className="learnFooterColList" role="list">
        {col.links.map((link, idx) => (
          <li key={`${idx}-${link.href}`}>
            {link.external ? (
              <a href={link.href} className="learnFooterLink">
                <span className="learnFooterLinkIcon" aria-hidden>{link.icon}</span>
                <span>{link.label}</span>
              </a>
            ) : (
              <Link href={link.href} className="learnFooterLink">
                <span className="learnFooterLinkIcon" aria-hidden>{link.icon}</span>
                <span>{link.label}</span>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LearnFooter() {
  const { config: site } = useSiteConfig();

  const siteName = site?.general?.siteName || 'sQUIZ SFB';
  const copyrightText = site?.footer?.copyrightText || `© ${new Date().getFullYear()} ${siteName}. All rights reserved.`;
  const columns = site?.footer?.columns ?? [];
  const socials = site?.footer?.socials ?? [];
  const useCmsColumns = columns.length > 0;

  return (
    <footer className="learnFooter" role="contentinfo">
      <div className="learnFooterInner">
        <div className="learnFooterMain">
          {/* Brand column */}
          <div className="learnFooterBrand">
            <div className="learnFooterMark" aria-hidden>
              {siteName.slice(0, 2).toUpperCase()}
            </div>
            <div className="learnFooterBrandBody">
              <p className="learnFooterBrandName">{siteName}</p>
              <p className="learnFooterBrandDesc">
                {site?.general?.slogan ||
                  'Nền tảng ôn luyện & thi thử nội bộ. Học mỗi ngày, tiến bộ mỗi tuần.'}
              </p>
              {socials.length > 0 && <SocialLinks socials={socials} />}
            </div>
          </div>

          {/* Nav columns */}
          <nav className="learnFooterNav" aria-label="Liên kết chân trang">
            {useCmsColumns
              ? columns.map((col, idx) => <CmsColumn key={idx} col={col} />)
              : STATIC_COLUMNS.map((col) => <StaticColumn key={col.heading} col={col} />)}
          </nav>
        </div>

        <div className="learnFooterBottom">
          <p className="learnFooterCopy">{copyrightText}</p>
          <p className="learnFooterMeta" aria-label="Môi trường">
            <span className="learnFooterDot" aria-hidden />
            Hệ thống đang hoạt động
          </p>
        </div>
      </div>
    </footer>
  );
}
