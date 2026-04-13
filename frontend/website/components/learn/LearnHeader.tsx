import { DownOutlined, LogoutOutlined, MenuOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Button, Dropdown, Tag, Typography } from 'antd';
import Image from 'next/image';
import Link from 'next/link';
import type { SessionUser } from '@/lib/api';

function roleLabelVi(role: string): string {
  switch (role) {
    case 'STUDENT':
      return 'Học viên';
    case 'TEACHER':
      return 'Giảng viên';
    case 'ADMIN':
      return 'Quản trị';
    default:
      return 'Người dùng';
  }
}

function initialsFromUser(u: SessionUser): string {
  const n = (u.fullName || '').trim();
  if (n.length >= 2) {
    const parts = n.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return n.slice(0, 2).toUpperCase();
  }
  const e = (u.email || '').split('@')[0] || '?';
  return e.slice(0, 2).toUpperCase();
}

export function LearnHeader({
  user,
  showDrawerButton,
  onOpenDrawer,
  onLogout,
}: {
  user: SessionUser | null;
  showDrawerButton: boolean;
  onOpenDrawer: () => void;
  onLogout: () => void;
}) {
  const displayName = (user?.fullName || '').trim() || user?.email?.split('@')[0] || 'Tài khoản';
  const email = user?.email || '';
  const roleTag = user ? roleLabelVi(user.role) : '';

  return (
    <div className="learnHeaderInner">
      <div className="learnHeaderBar">
        <div className="learnHeaderLeft">
          {showDrawerButton && (
            <Button
              aria-label="Mở menu"
              icon={<MenuOutlined />}
              onClick={onOpenDrawer}
              type="text"
              className="learnHeaderToggle"
            />
          )}
          <Link href="/learn" className="learnHeaderBrand">
            <Image
              src="/landing/logo.jpeg"
              alt="sQUIZ"
              width={34}
              height={34}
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

        <div className="learnHeaderRight">
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'out',
                  icon: <LogoutOutlined />,
                  label: 'Đăng xuất',
                  onClick: onLogout,
                },
              ],
            }}
          >
            <button type="button" className="learnHeaderUser">
              <Avatar size={32} className="learnHeaderAvatar" icon={!user ? <UserOutlined /> : undefined}>
                {user ? initialsFromUser(user) : undefined}
              </Avatar>
              <div className="learnHeaderUserText">
                <div className="learnHeaderUserLine">
                  <span className="learnHeaderUserName">{displayName}</span>
                  {roleTag ? (
                    <Tag color="processing" className="learnHeaderUserRoleTag">
                      {roleTag}
                    </Tag>
                  ) : null}
                </div>
                {email ? (
                  <Typography.Text type="secondary" className="learnHeaderUserEmail">
                    {email}
                  </Typography.Text>
                ) : null}
              </div>
              <DownOutlined className="learnHeaderUserCaret" />
            </button>
          </Dropdown>
        </div>
      </div>
    </div>
  );
}

