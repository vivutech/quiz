'use client';

import {
  AppstoreOutlined,
  AuditOutlined,
  BookOutlined,
  CloudUploadOutlined,
  CommentOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  HomeOutlined,
  PictureOutlined,
  LogoutOutlined,
  QuestionCircleOutlined,
  SettingOutlined,
  TagsOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { App, Avatar, Dropdown, Layout, Menu, Typography } from 'antd';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { clearToken, getSessionUser, getToken } from '@/lib/api';
import { canAccessPath } from '@/lib/permissions';

const { Header, Sider, Content } = Layout;

function findSelectedKey(pathname: string, items: MenuProps['items']): string {
  const paths: string[] = [];
  const walk = (nodes: MenuProps['items']) => {
    if (!nodes) return;
    for (const n of nodes) {
      if (!n || typeof n !== 'object') continue;
      const item = n as { key?: string; children?: MenuProps['items'] };
      const k = item.key;
      if (k && String(k).startsWith('/')) paths.push(String(k));
      if (item.children) walk(item.children);
    }
  };
  walk(items);
  const hit = paths
    .filter((p) => pathname === p || pathname.startsWith(p + '/'))
    .sort((a, b) => b.length - a.length)[0];
  return hit || '/dashboard';
}

/** Menu theo luồng tài liệu: ngân hàng → đề thi → quản trị / phản hồi */
function buildMenuItems(): MenuProps['items'] {
  const bank: MenuProps['items'] = [
    {
      key: '/dashboard/categories',
      icon: <AppstoreOutlined />,
      label: (
        <Link href="/dashboard/categories" title="Bước 1: tạo danh mục lớn">
          ① Danh mục
        </Link>
      ),
    },
    {
      key: '/dashboard/topics',
      icon: <BookOutlined />,
      label: (
        <Link href="/dashboard/topics" title="Bước 2: chủ đề thuộc danh mục">
          ② Chủ đề
        </Link>
      ),
    },
    {
      key: '/dashboard/tags',
      icon: <TagsOutlined />,
      label: (
        <Link href="/dashboard/tags" title="Gắn nhãn cho câu (tùy chọn)">
          Tags
        </Link>
      ),
    },
    {
      key: '/dashboard/questions',
      icon: <QuestionCircleOutlined />,
      label: (
        <Link href="/dashboard/questions" title="Soạn câu trong chủ đề">
          Câu hỏi
        </Link>
      ),
    },
    {
      key: '/dashboard/import',
      icon: <CloudUploadOutlined />,
      label: (
        <Link href="/dashboard/import" title="Import hàng loạt từ JSON / Excel">
          Import câu (JSON)
        </Link>
      ),
    },
  ];

  const exam: MenuProps['items'] = [
    {
      key: '/dashboard/exams',
      icon: <FileTextOutlined />,
      label: (
        <Link href="/dashboard/exams" title="Tạo đề, phần thi, pool, matrix, xuất bản">
          Đề thi (tạo & xuất bản)
        </Link>
      ),
    },
    {
      key: '/dashboard/grading',
      icon: <AuditOutlined />,
      label: (
        <Link href="/dashboard/grading" title="Tự luận / bài chờ chấm tay">
          Chấm bài (chờ chấm)
        </Link>
      ),
    },
  ];

  const system: MenuProps['items'] = [
    {
      key: '/dashboard/departments',
      icon: <TeamOutlined />,
      label: (
        <Link href="/dashboard/departments" title="Đơn vị / khoa">
          Đơn vị
        </Link>
      ),
    },
    {
      key: '/dashboard/media',
      icon: <PictureOutlined />,
      label: (
        <Link href="/dashboard/media" title="Quản lý thư viện media">
          Thư viện Media
        </Link>
      ),
    },
    {
      key: '/dashboard/feedbacks',
      icon: <CommentOutlined />,
      label: (
        <Link href="/dashboard/feedbacks" title="Phản hồi từ học viên — xử lý PENDING">
          Phản hồi học viên
        </Link>
      ),
    },
  ];

  system.push(
    {
      key: '/dashboard/users',
      icon: <UserOutlined />,
      label: (
        <Link href="/dashboard/users" title="Quản lý người dùng & gán role">
          Người dùng
        </Link>
      ),
    },
    {
      key: '/dashboard/roles',
      icon: <SettingOutlined />,
      label: (
        <Link href="/dashboard/roles" title="Quản trị Role/Permission">
          Roles &amp; permissions
        </Link>
      ),
    },
    {
      key: '/dashboard/system-logs',
      icon: <FileSearchOutlined />,
      label: (
        <Link href="/dashboard/system-logs" title="Đăng nhập và thao tác audit">
          Nhật ký đăng nhập
        </Link>
      ),
    },
  );

  return [
    {
      key: '/dashboard',
      icon: <HomeOutlined />,
      label: (
        <Link href="/dashboard" title="Trạng thái API & hướng dẫn nhanh">
          Tổng quan
        </Link>
      ),
    },
    {
      type: 'divider',
    },
    {
      key: 'flow-bank',
      icon: <BookOutlined />,
      label: (
        <span title="Luồng ngân hàng: danh mục → chủ đề → câu">
          Ngân hàng câu
        </span>
      ),
      children: bank,
    },
    {
      key: 'flow-exam',
      icon: <FileTextOutlined />,
      label: (
        <span title="Luồng đề thi: soạn đề → học viên làm → chấm">
          Đề thi &amp; chấm điểm
        </span>
      ),
      children: exam,
    },
    {
      key: 'flow-sys',
      icon: <SettingOutlined />,
      label: (
        <span title="Đơn vị, phản hồi, tài khoản (ADMIN)">
          Quản trị &amp; hỗ trợ
        </span>
      ),
      children: system,
    },
  ];
}

function filterMenuByAccess(perms: string[] | undefined, items: MenuProps['items']): MenuProps['items'] {
  const walk = (nodes: MenuProps['items']): MenuProps['items'] => {
    if (!nodes) return nodes;
    const out: NonNullable<MenuProps['items']> = [];
    for (const n of nodes) {
      if (!n || typeof n !== 'object') continue;
      const item = n as { key?: string; children?: MenuProps['items']; type?: string };
      if (item.type === 'divider') {
        out.push(n);
        continue;
      }
      const key = item.key ? String(item.key) : '';
      const children = item.children ? walk(item.children) : item.children;
      const isRouteKey = key.startsWith('/dashboard');
      const ok = !isRouteKey || canAccessPath(perms, key);
      if (!ok) continue;
      if (children && Array.isArray(children)) {
        const cleaned = children.filter(Boolean);
        if (item.children && cleaned.length === 0 && !isRouteKey) {
          continue;
        }
        out.push({ ...(n as object), children: cleaned } as unknown as NonNullable<MenuProps['items']>[number]);
      } else {
        out.push(n);
      }
    }
    return out;
  };
  return walk(items);
}

const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Tổng quan',
  '/dashboard/categories': '① Danh mục',
  '/dashboard/topics': '② Chủ đề',
  '/dashboard/tags': 'Tags',
  '/dashboard/questions': 'Câu hỏi',
  '/dashboard/import': 'Import câu (JSON)',
  '/dashboard/exams': 'Đề thi',
  '/dashboard/grading': 'Chấm bài',
  '/dashboard/departments': 'Đơn vị',
  '/dashboard/media': 'Thư viện Media',
  '/dashboard/feedbacks': 'Phản hồi học viên',
  '/dashboard/users': 'Người dùng',
  '/dashboard/roles': 'Roles & Permissions',
  '/dashboard/system-logs': 'Nhật ký đăng nhập',
};

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { message } = App.useApp();
  const [ready, setReady] = useState(false);
  const [permissions, setPermissions] = useState<string[]>([]);

  const [sessionUser, setSessionUserState] = useState<{ fullName?: string; email?: string; role?: string } | null>(null);

  useEffect(() => {
    if (!getToken()) {
      const isDev = process.env.NODE_ENV === 'development';
      router.replace(isDev ? '/login?_auto=1' : '/login');
      return;
    }
    const u = getSessionUser();
    setPermissions(u?.permissions ?? []);
    setSessionUserState(u ?? null);
    setReady(true);
  }, [router]);

  useEffect(() => {
    if (!ready) return;
    if (!canAccessPath(permissions, pathname)) {
      message.error('Bạn không có quyền truy cập trang này.');
      router.replace('/dashboard');
    }
  }, [ready, permissions, pathname, router, message]);

  // Build the full menu tree once — icons, labels, and hrefs are static. Only
  // the permission filter re-runs when `permissions` changes.
  const staticItems = useMemo(() => buildMenuItems(), []);
  const items = useMemo(() => filterMenuByAccess(permissions, staticItems), [permissions, staticItems]);
  const selectedKeys = useMemo(() => [findSelectedKey(pathname, items)], [pathname, items]);

  const autoOpenKeys = useMemo(() => {
    const k = selectedKeys[0];
    if (!k || !k.startsWith('/dashboard')) return [];
    if (
      k.startsWith('/dashboard/categories') ||
      k.startsWith('/dashboard/topics') ||
      k.startsWith('/dashboard/tags') ||
      k.startsWith('/dashboard/questions') ||
      k.startsWith('/dashboard/import')
    ) {
      return ['flow-bank'];
    }
    if (k.startsWith('/dashboard/exams') || k.startsWith('/dashboard/grading')) {
      return ['flow-exam'];
    }
    if (
      k.startsWith('/dashboard/departments') ||
      k.startsWith('/dashboard/media') ||
      k.startsWith('/dashboard/feedbacks') ||
      k.startsWith('/dashboard/roles') ||
      k.startsWith('/dashboard/users') ||
      k.startsWith('/dashboard/system-logs')
    ) {
      return ['flow-sys'];
    }
    return [];
  }, [selectedKeys]);
  const [openKeys, setOpenKeys] = useState<string[]>(autoOpenKeys);

  useEffect(() => {
    // Khi đổi route, tự bung đúng 1 nhóm liên quan (không bung tất cả submenu mặc định).
    setOpenKeys(autoOpenKeys);
  }, [autoOpenKeys]);

  if (!ready) {
    return (
      <div className="cms-loading-screen">
        <div className="cms-loading-inner">
          <div className="cms-loading-logo">
            <img src="/logo.jpeg" alt="sQUIZ" width={40} height={40} />
          </div>
          <Typography.Text className="cms-loading-text">Đang tải…</Typography.Text>
        </div>
      </div>
    );
  }

  const initials = sessionUser?.fullName
    ? sessionUser.fullName.split(' ').map((w) => w[0]).slice(-2).join('').toUpperCase()
    : null;

  return (
    <Layout className="cms-root-layout">
      {/* ── Sidebar ── */}
      <Sider
        breakpoint="lg"
        collapsedWidth={0}
        width={248}
        className="cms-sider"
      >
        {/* Logo */}
        <div className="cms-sider-logo">
          <div className="cms-sider-logo-mark">
            <img src="/logo.jpeg" alt="sQUIZ" width={32} height={32} />
          </div>
          <div className="cms-sider-logo-text">
            <span className="cms-sider-product">sQUIZ CMS</span>
            <span className="cms-sider-tagline">Quản lý luyện thi</span>
          </div>
        </div>

        {/* Nav */}
        <Menu
          className="cms-sider-menu"
          theme="dark"
          mode="inline"
          openKeys={openKeys}
          onOpenChange={(keys) => setOpenKeys(keys.map(String))}
          selectedKeys={selectedKeys}
          items={items}
        />

        {/* User footer inside sidebar */}
        <div className="cms-sider-footer">
          <Avatar size={28} className="cms-sider-avatar">
            {initials ?? <UserOutlined />}
          </Avatar>
          <div className="cms-sider-user-info">
            <span className="cms-sider-user-name">{sessionUser?.fullName || 'Quản trị'}</span>
            {sessionUser?.role && (
              <span className="cms-sider-user-role">{sessionUser.role}</span>
            )}
          </div>
          <Dropdown
            trigger={['click']}
            placement="topRight"
            menu={{
              items: [
                {
                  key: 'info',
                  label: (
                    <div style={{ padding: '4px 0', minWidth: 180 }}>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{sessionUser?.fullName}</div>
                      <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginTop: 2 }}>{sessionUser?.email}</div>
                    </div>
                  ),
                  disabled: true,
                },
                { type: 'divider' as const },
                {
                  key: 'out',
                  icon: <LogoutOutlined />,
                  label: 'Đăng xuất',
                  danger: true,
                  onClick: () => { clearToken(); router.replace('/login'); },
                },
              ],
            }}
          >
            <button className="cms-sider-footer-btn" aria-label="Tài khoản" type="button">
              <SettingOutlined />
            </button>
          </Dropdown>
        </div>
      </Sider>

      {/* ── Main column ── */}
      <Layout className="cms-main-col">
        {/* Topbar */}
        <Header className="cms-topbar">
          <div className="cms-topbar-left">
            {/* Page title derived from pathname */}
            <span className="cms-topbar-title">
              {PAGE_TITLES[pathname] ?? PAGE_TITLES[
                Object.keys(PAGE_TITLES).find((k) => pathname.startsWith(k + '/')) ?? ''
              ] ?? 'sQUIZ CMS'}
            </span>
          </div>
          <div className="cms-topbar-right">
            <Dropdown
              trigger={['click']}
              placement="bottomRight"
              menu={{
                items: [
                  {
                    key: 'info',
                    label: (
                      <div style={{ padding: '6px 4px', minWidth: 200 }}>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{sessionUser?.fullName || 'Quản trị viên'}</div>
                        <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)', marginTop: 2 }}>{sessionUser?.email}</div>
                        {sessionUser?.role && (
                          <span className="cms-role-badge">{sessionUser.role}</span>
                        )}
                      </div>
                    ),
                    disabled: true,
                  },
                  { type: 'divider' as const },
                  {
                    key: 'out',
                    icon: <LogoutOutlined />,
                    label: 'Đăng xuất',
                    danger: true,
                    onClick: () => { clearToken(); router.replace('/login'); },
                  },
                ],
              }}
            >
              <button className="cms-topbar-user" type="button" aria-label="Tài khoản">
                <Avatar size={32} className="cms-topbar-avatar">
                  {initials ?? <UserOutlined />}
                </Avatar>
                <div className="cms-topbar-user-info">
                  <span className="cms-topbar-user-name">{sessionUser?.fullName || 'Quản trị'}</span>
                  {sessionUser?.role && (
                    <span className="cms-topbar-user-role">{sessionUser.role}</span>
                  )}
                </div>
              </button>
            </Dropdown>
          </div>
        </Header>

        {/* Content */}
        <Content className="cms-page-content">
          {children}
        </Content>
      </Layout>
    </Layout>
  );
}
