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
  TrophyOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Avatar, Button, Dropdown, Input, Tag, Typography } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import type { SessionUser } from '@/lib/api';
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

const NAV_ITEMS = [
  { href: '/learn',             label: 'Trang chủ',     icon: <HomeOutlined /> },
  { href: '/learn/practice',    label: 'Ôn luyện',      icon: <ReadOutlined /> },
  { href: '/learn/exams',       label: 'Thi thử',       icon: <FileTextOutlined /> },
  { href: '/learn/contest',     label: 'Cuộc thi',      icon: <TrophyOutlined /> },
  { href: '/learn/leaderboard', label: 'Bảng xếp hạng', icon: <BarChartOutlined /> },
];

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/learn') return pathname === '/learn';
  return pathname === href || pathname.startsWith(href + '/');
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
            <Image
              src="/landing/logo.jpeg"
              alt="sQUIZ"
              width={32}
              height={32}
              className="brandLogoImg brandLogoImgOnLight"
              priority
            />
            <div className="learnHeaderBrandText">
              <Typography.Text strong className="learnHeaderBrandName">
                sQUIZ SFB
              </Typography.Text>
              <Typography.Text type="secondary" className="learnHeaderBrandSub">
                Ôn luyện &amp; thi thử
              </Typography.Text>
            </div>
          </Link>
        </div>

        {/* ── CENTER: search + nav (desktop only) ── */}
        <div className="learnHeaderCenter">
          <div className="learnHeaderSearchWrap">
            <Input
              prefix={<SearchOutlined style={{ color: 'rgba(0,0,0,0.3)', fontSize: 13 }} />}
              placeholder="Tìm kiếm đề thi, chủ đề, tài liệu..."
              style={{ borderRadius: 10, fontSize: 13 }}
              aria-label="Tìm kiếm"
            />
          </div>
          <nav className="learnHeaderNav" aria-label="Điều hướng chính">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`learnHeaderNavItem${isNavActive(pathname, item.href) ? ' learnHeaderNavItemActive' : ''}`}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            ))}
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
