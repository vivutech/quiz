import {
  BarChartOutlined,
  BellOutlined,
  ClockCircleOutlined,
  CustomerServiceOutlined,
  DownOutlined,
  FileTextOutlined,
  HomeOutlined,
  LineChartOutlined,
  LogoutOutlined,
  MenuOutlined,
  ReadOutlined,
  SaveOutlined,
  SearchOutlined,
  ThunderboltFilled,
  TrophyOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Dropdown, Input, Tag, Typography } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import type { SessionUser } from '@/lib/api';
import { useSiteConfig, useNavMenu, type NavItem } from '@/lib/public-config';
import { NotificationBell } from './NotificationBell';

function roleLabelVi(role: string): string {
  switch (role) {
    case 'STUDENT': return 'Học viên';
    case 'TEACHER': return 'Giảng viên';
    case 'ADMIN':   return 'Quản trị';
    default:        return 'Người dùng';
  }
}

function initialsFromUser(u: SessionUser): string {
  const n = (u.fullName || '').trim();
  if (n.length >= 2) {
    const parts = n.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return n.slice(0, 2).toUpperCase();
  }
  return ((u.email || '').split('@')[0] || '?').slice(0, 2).toUpperCase();
}

/** Pseudo-level from attempt count so the badge feels live */
function computeLevel(completedCount: number): number {
  if (completedCount <= 0) return 1;
  if (completedCount < 3) return 2;
  if (completedCount < 8) return 3;
  if (completedCount < 18) return 5;
  if (completedCount < 35) return 8;
  return Math.min(50, 10 + Math.floor(completedCount / 5));
}

const STATIC_NAV_ITEMS = [
  { href: '/learn',             label: 'Trang chủ',     icon: <HomeOutlined /> },
  { href: '/learn/practice',    label: 'Ôn luyện',      icon: <ReadOutlined /> },
  { href: '/learn/quick-test',  label: 'Quick Test',    icon: <ThunderboltFilled style={{ color: '#f59e0b' }} />, highlight: true },
  { href: '/learn/exams',       label: 'Thi thử',       icon: <FileTextOutlined /> },
  { href: '/learn/contest',     label: 'Cuộc thi',      icon: <TrophyOutlined /> },
  { href: '/learn/leaderboard', label: 'Bảng xếp hạng', icon: <BarChartOutlined /> },
];

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/learn') return pathname === '/learn';
  return pathname === href || pathname.startsWith(href + '/');
}

/** Map CMS iconKey string → antd icon node */
function iconForKey(key: string | null) {
  switch (key) {
    case 'HomeOutlined':      return <HomeOutlined />;
    case 'ReadOutlined':      return <ReadOutlined />;
    case 'ThunderboltFilled': return <ThunderboltFilled style={{ color: '#f59e0b' }} />;
    case 'FileTextOutlined':  return <FileTextOutlined />;
    case 'TrophyOutlined':    return <TrophyOutlined />;
    case 'BarChartOutlined':  return <BarChartOutlined />;
    default:                  return <ReadOutlined />;
  }
}

/** Map dynamic NavItem (from CMS) to the shape our nav renderer expects.
 *  Safety check: every item must have href starting with /learn to be considered
 *  valid for the learn-section header. If ANY item fails, return null so the
 *  caller falls back to STATIC_NAV_ITEMS. */
function mapDynamicNavItems(items: NavItem[]): typeof STATIC_NAV_ITEMS | null {
  const active = items
    .filter((item) => item.isActive && (item.visibility === 'ALL' || item.visibility === 'PUBLIC'))
    .sort((a, b) => a.orderIndex - b.orderIndex);

  // Guard: all active items must target the /learn section
  const allLearnPaths = active.every(
    (item) => item.href === '/learn' || item.href.startsWith('/learn/'),
  );
  if (!allLearnPaths || active.length === 0) return null;

  return active.map((item) => ({
    href: item.href,
    label: item.label,
    icon: iconForKey(item.iconKey),
    target: item.target,
    highlight: item.href === '/learn/quick-test', // restore Quick Test highlight
  }));
}

export function LearnHeader({
  user,
  pathname,
  completedCount = 0,
  onOpenDrawer,
  onLogout,
}: {
  user: SessionUser | null;
  pathname: string;
  completedCount?: number;
  onOpenDrawer: () => void;
  onLogout: () => void;
}) {
  const displayName = (user?.fullName || '').trim() || user?.email?.split('@')[0] || 'Tài khoản';
  const email = user?.email || '';
  const roleTag = user ? roleLabelVi(user.role) : '';
  const level = computeLevel(completedCount);

  // Branding + header config từ CMS
  const { config: site } = useSiteConfig();
  // Desktop logo: header.logoDesktopUrl → branding.logoUrl → static fallback
  const brandLogo =
    site?.header?.logoDesktopUrl ||
    site?.branding?.logoUrl ||
    '/landing/logo.jpeg';
  const brandLogoIsRemote = !!(site?.header?.logoDesktopUrl || site?.branding?.logoUrl);
  const brandName = site?.general?.siteName || 'sQUIZ SFB';
  const brandSlogan = site?.general?.slogan || 'Ôn luyện & thi thử';
  const stickyOnScroll = site?.header?.stickyOnScroll !== false; // default true
  const showSearchBar = site?.header?.showSearch !== false; // default true

  // Dynamic nav from CMS (code = 'main').
  // Falls back to STATIC_NAV_ITEMS when:
  //   - API not yet returned (loading)
  //   - menu null / empty
  //   - any item has href outside /learn/* (data migration not yet run)
  const { menu: mainMenu } = useNavMenu('main');
  const cmsNavItems = mainMenu ? mapDynamicNavItems(mainMenu.items) : null;
  const navItems = cmsNavItems ?? STATIC_NAV_ITEMS;

  return (
    <div className="learnHeaderInner">
      <div className="learnHeaderBar">

        {/* ── LEFT: hamburger + logo ── */}
        <div className="learnHeaderLeft">
          <Button
            aria-label="Mở menu"
            icon={<MenuOutlined />}
            onClick={onOpenDrawer}
            type="text"
            className="learnHeaderToggle"
            style={{ display: 'flex' }}
          />
          <Link href="/learn" className="learnHeaderBrand">
            {brandLogoIsRemote ? (
              // External URL → dùng <img>; next/image cần cấu hình remote pattern
              // mỗi khi admin đổi domain → giữ <img> linh hoạt hơn cho config động.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brandLogo}
                alt={brandName}
                width={32}
                height={32}
                className="brandLogoImg brandLogoImgOnLight"
              />
            ) : (
              <Image
                src={brandLogo}
                alt={brandName}
                width={32}
                height={32}
                className="brandLogoImg brandLogoImgOnLight"
                priority
              />
            )}
            <div className="learnHeaderBrandText">
              <Typography.Text strong className="learnHeaderBrandName">
                {brandName}
              </Typography.Text>
              <Typography.Text type="secondary" className="learnHeaderBrandSub">
                {brandSlogan}
              </Typography.Text>
            </div>
          </Link>
        </div>

        {/* ── CENTER: search + nav (desktop only) ── */}
        <div className="learnHeaderCenter">
          {showSearchBar && (
            <div className="learnHeaderSearchWrap">
              <Input
                prefix={<SearchOutlined style={{ color: 'rgba(0,0,0,0.3)', fontSize: 13 }} />}
                placeholder="Tìm kiếm đề thi, môn học, tài liệu..."
                style={{ borderRadius: 10, fontSize: 13 }}
                aria-label="Tìm kiếm"
              />
            </div>
          )}
          <nav className="learnHeaderNav" aria-label="Điều hướng chính">
            {navItems.map((item) => {
              const active = isNavActive(pathname, item.href);
              const hl = 'highlight' in item && item.highlight;
              const isExternal = 'target' in item && item.target === '_blank';
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  target={isExternal ? '_blank' : undefined}
                  rel={isExternal ? 'noopener noreferrer' : undefined}
                  className={`learnHeaderNavItem${active ? ' learnHeaderNavItemActive' : ''}${hl ? ' learnHeaderNavItemHot' : ''}`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* ── RIGHT: bell + profile ── */}
        <div className="learnHeaderRight">
          <NotificationBell />

          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                { key: 'profile',       icon: <UserOutlined />,            label: <Link href="/learn/profile">Hồ sơ cá nhân</Link> },
                { key: 'results',       icon: <LineChartOutlined />,       label: <Link href="/learn/results">Kết quả học tập</Link> },
                { key: 'history',       icon: <ClockCircleOutlined />,     label: <Link href="/learn/history">Lịch sử làm bài</Link> },
                { key: 'saved',         icon: <SaveOutlined />,            label: <Link href="/learn/saved">Đề đã lưu</Link> },
                { key: 'notifications', icon: <BellOutlined />,            label: <Link href="/learn/notifications">Thông báo</Link> },
                { key: 'support',       icon: <CustomerServiceOutlined />, label: <Link href="/learn/support">Hỗ trợ</Link> },
                { type: 'divider' },
                { key: 'out', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true, onClick: onLogout },
              ],
            }}
          >
            <button type="button" className="learnHeaderUser">
              <Avatar size={32} className="learnHeaderAvatar" icon={!user ? <UserOutlined /> : undefined}>
                {user ? initialsFromUser(user) : undefined}
              </Avatar>
              <div className="learnHeaderUserText">
                <div className="learnHeaderUserLine">
                  <span className="learnHeaderUserName" title={email || undefined}>
                    {displayName}
                  </span>
                  {roleTag ? (
                    <Tag color="processing" className="learnHeaderUserRoleTag">{roleTag}</Tag>
                  ) : null}
                </div>
              </div>
              <span className="learnHeaderLvBadge">Lv.{level}</span>
              <DownOutlined className="learnHeaderUserCaret" />
            </button>
          </Dropdown>
        </div>

      </div>
    </div>
  );
}
