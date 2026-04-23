'use client';

import {
  AppstoreOutlined,
  AuditOutlined,
  BellOutlined,
  BookOutlined,
  CloudUploadOutlined,
  CommentOutlined,
  DownOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  HomeOutlined,
  KeyOutlined,
  LogoutOutlined,
  MenuOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PictureOutlined,
  QuestionCircleOutlined,
  RightOutlined,
  SearchOutlined,
  SettingOutlined,
  TagsOutlined,
  TeamOutlined,
  TrophyOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { App, Avatar, Badge, Drawer, Dropdown, Grid, Input, Layout, Menu, Tooltip, Typography } from 'antd';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { clearToken, getSessionUser, getToken } from '@/lib/api';
import { canAccessPath } from '@/lib/permissions';

const { Header, Sider, Content } = Layout;

/** Walk the menu tree to find the deepest matching route key for the current pathname. */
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
      key: '/dashboard/contests',
      icon: <TrophyOutlined />,
      label: (
        <Link href="/dashboard/contests" title="Tổ chức cuộc thi — chọn đề, thời gian, điều kiện">
          Cuộc thi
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
  ];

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
    { type: 'divider' },
    {
      key: 'group-bank',
      type: 'group',
      label: 'Ngân hàng câu hỏi',
      children: bank,
    },
    {
      key: 'group-exam',
      type: 'group',
      label: 'Đề thi & chấm điểm',
      children: exam,
    },
    {
      key: 'group-sys',
      type: 'group',
      label: 'Quản trị & hỗ trợ',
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
        // For group/submenu nodes: drop entirely when no children remain.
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

type PageMeta = { title: string; parent?: string; parentTitle?: string };

const PAGE_META: Record<string, PageMeta> = {
  '/dashboard': { title: 'Tổng quan' },
  '/dashboard/categories': { title: '① Danh mục', parent: 'Ngân hàng câu hỏi' },
  '/dashboard/topics': { title: '② Chủ đề', parent: 'Ngân hàng câu hỏi' },
  '/dashboard/tags': { title: 'Tags', parent: 'Ngân hàng câu hỏi' },
  '/dashboard/questions': { title: 'Câu hỏi', parent: 'Ngân hàng câu hỏi' },
  '/dashboard/import': { title: 'Import câu (JSON)', parent: 'Ngân hàng câu hỏi' },
  '/dashboard/exams': { title: 'Đề thi', parent: 'Đề thi & chấm điểm' },
  '/dashboard/contests': { title: 'Cuộc thi', parent: 'Đề thi & chấm điểm' },
  '/dashboard/grading': { title: 'Chấm bài', parent: 'Đề thi & chấm điểm' },
  '/dashboard/departments': { title: 'Đơn vị', parent: 'Quản trị & hỗ trợ' },
  '/dashboard/media': { title: 'Thư viện Media', parent: 'Quản trị & hỗ trợ' },
  '/dashboard/feedbacks': { title: 'Phản hồi học viên', parent: 'Quản trị & hỗ trợ' },
  '/dashboard/users': { title: 'Người dùng', parent: 'Quản trị & hỗ trợ' },
  '/dashboard/roles': { title: 'Roles & Permissions', parent: 'Quản trị & hỗ trợ' },
  '/dashboard/system-logs': { title: 'Nhật ký đăng nhập', parent: 'Quản trị & hỗ trợ' },
  '/dashboard/profile': { title: 'Thông tin cá nhân', parent: 'Tài khoản' },
  '/dashboard/change-password': { title: 'Đổi mật khẩu', parent: 'Tài khoản' },
};

function resolvePageMeta(pathname: string): PageMeta {
  if (PAGE_META[pathname]) return PAGE_META[pathname];
  const key = Object.keys(PAGE_META)
    .filter((k) => pathname.startsWith(k + '/'))
    .sort((a, b) => b.length - a.length)[0];
  return key ? PAGE_META[key] : { title: 'sQUIZ CMS' };
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { message } = App.useApp();
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.lg;

  const [ready, setReady] = useState(false);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [sessionUser, setSessionUserState] = useState<{
    fullName?: string;
    email?: string;
    role?: string;
  } | null>(null);

  // Collapsed state persists across reloads on desktop.
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = localStorage.getItem('cms:sider-collapsed');
      if (saved === '1') setCollapsed(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('cms:sider-collapsed', collapsed ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [collapsed]);

  // Close mobile drawer on navigation.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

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
  const items = useMemo(
    () => filterMenuByAccess(permissions, staticItems),
    [permissions, staticItems],
  );
  const selectedKeys = useMemo(() => [findSelectedKey(pathname, items)], [pathname, items]);

  /**
   * Flat icon-only menu for collapsed desktop sidebar.
   * antd's `type:'group'` does NOT support inlineCollapsed — items inside
   * groups are hidden instead of showing as icon-only with tooltips.
   * Solution: extract leaf route items into a flat list; antd renders them
   * correctly in collapsed mode with tooltip labels on hover.
   */
  const collapsedItems = useMemo((): MenuProps['items'] => {
    const flat: NonNullable<MenuProps['items']> = [];
    const walk = (nodes: MenuProps['items']) => {
      if (!nodes) return;
      for (const n of nodes) {
        if (!n || typeof n !== 'object') continue;
        const item = n as { key?: string; children?: MenuProps['items']; type?: string };
        if (item.type === 'divider') continue;
        if (item.children) { walk(item.children); continue; }
        if (item.key && String(item.key).startsWith('/dashboard')) flat.push(n);
      }
    };
    walk(items);
    return flat;
  }, [items]);

  const pageMeta = resolvePageMeta(pathname);

  if (!ready) {
    return (
      <div className="cms-loading-screen">
        <div className="cms-loading-inner">
          <div className="cms-loading-logo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.jpeg" alt="sQUIZ" width={40} height={40} />
          </div>
          <Typography.Text className="cms-loading-text">Đang tải…</Typography.Text>
        </div>
      </div>
    );
  }

  const initials = sessionUser?.fullName
    ? sessionUser.fullName
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : null;

  const userMenu: MenuProps['items'] = [
    {
      key: 'info',
      label: (
        <div className="cms-user-info-popover">
          <div className="cms-user-info-name">{sessionUser?.fullName || 'Quản trị viên'}</div>
          <div className="cms-user-info-email">{sessionUser?.email}</div>
          {sessionUser?.role && <span className="cms-role-badge">{sessionUser.role}</span>}
        </div>
      ),
      disabled: true,
    },
    { type: 'divider' as const },
    {
      key: 'profile',
      icon: <UserOutlined />,
      label: 'Thông tin cá nhân',
      onClick: () => router.push('/dashboard/profile'),
    },
    {
      key: 'change-password',
      icon: <KeyOutlined />,
      label: 'Đổi mật khẩu',
      onClick: () => router.push('/dashboard/change-password'),
    },
    { type: 'divider' as const },
    {
      key: 'out',
      icon: <LogoutOutlined />,
      label: 'Đăng xuất',
      danger: true,
      onClick: () => {
        clearToken();
        router.replace('/login');
      },
    },
  ];

  /** Shared sidebar content — reused between desktop <Sider> and mobile <Drawer>. */
  const renderSidebarBody = (forDrawer: boolean) => (
    <>
      <div className={`cms-sider-logo ${collapsed && !forDrawer ? 'is-collapsed' : ''}`}>
        <div className="cms-sider-logo-mark">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpeg" alt="sQUIZ" width={32} height={32} />
        </div>
        {(!collapsed || forDrawer) && (
          <div className="cms-sider-logo-text">
            <span className="cms-sider-product">sQUIZ CMS</span>
            <span className="cms-sider-tagline">Quản lý luyện thi</span>
          </div>
        )}
      </div>

      <Menu
        className="cms-sider-menu"
        theme="dark"
        mode="inline"
        inlineCollapsed={collapsed && !forDrawer}
        selectedKeys={selectedKeys}
        items={collapsed && !forDrawer ? collapsedItems : items}
      />

      <div className={`cms-sider-footer ${collapsed && !forDrawer ? 'is-collapsed' : ''}`}>
        <Dropdown
          trigger={['click']}
          placement="topLeft"
          menu={{ items: userMenu }}
        >
          <button className="cms-sider-user-btn" type="button" aria-label="Tài khoản">
            <Avatar size={30} className="cms-sider-avatar">
              {initials ?? <UserOutlined />}
            </Avatar>
            {(!collapsed || forDrawer) && (
              <>
                <div className="cms-sider-user-info">
                  <span className="cms-sider-user-name">
                    {sessionUser?.fullName || 'Quản trị'}
                  </span>
                  {sessionUser?.role && (
                    <span className="cms-sider-user-role">{sessionUser.role}</span>
                  )}
                </div>
                <DownOutlined className="cms-sider-user-chev" />
              </>
            )}
          </button>
        </Dropdown>
      </div>
    </>
  );

  return (
    <Layout className="cms-root-layout">
      {/* ── Desktop Sidebar ── */}
      {!isMobile && (
        <Sider
          collapsible
          collapsed={collapsed}
          onCollapse={setCollapsed}
          trigger={null}
          width={248}
          collapsedWidth={72}
          className={`cms-sider ${collapsed ? 'is-collapsed' : ''}`}
        >
          {renderSidebarBody(false)}
        </Sider>
      )}

      {/* ── Mobile Drawer ── */}
      <Drawer
        placement="left"
        open={isMobile && mobileOpen}
        onClose={() => setMobileOpen(false)}
        width={280}
        closeIcon={null}
        styles={{
          body: { padding: 0, background: 'var(--cms-sidebar-bg)', display: 'flex', flexDirection: 'column' },
          header: { display: 'none' },
          wrapper: { boxShadow: '0 0 40px rgba(0,0,0,0.35)' },
        }}
        rootClassName="cms-mobile-drawer"
      >
        {renderSidebarBody(true)}
      </Drawer>

      {/* ── Main column ── */}
      <Layout className="cms-main-col">
        <Header className="cms-topbar">
          <div className="cms-topbar-left">
            {isMobile ? (
              <button
                type="button"
                className="cms-topbar-iconbtn"
                aria-label="Mở menu"
                onClick={() => setMobileOpen(true)}
              >
                <MenuOutlined />
              </button>
            ) : (
              <Tooltip title={collapsed ? 'Mở rộng' : 'Thu gọn'} mouseEnterDelay={0.4}>
                <button
                  type="button"
                  className="cms-topbar-iconbtn"
                  aria-label={collapsed ? 'Mở rộng sidebar' : 'Thu gọn sidebar'}
                  onClick={() => setCollapsed((v) => !v)}
                >
                  {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                </button>
              </Tooltip>
            )}

            <div className="cms-topbar-titleblock">
              {pageMeta.parent && !isMobile && (
                <span className="cms-topbar-crumbs">
                  <span className="cms-topbar-crumb-parent">{pageMeta.parent}</span>
                  <RightOutlined className="cms-topbar-crumb-sep" />
                </span>
              )}
              <span className="cms-topbar-title">{pageMeta.title}</span>
            </div>
          </div>

          <div className="cms-topbar-right">
            {!isMobile && (
              <Input
                prefix={<SearchOutlined />}
                placeholder="Tìm nhanh (câu hỏi, đề, người dùng)…"
                className="cms-topbar-search"
                allowClear
                disabled
              />
            )}

            <Tooltip title="Thông báo" mouseEnterDelay={0.4}>
              <button type="button" className="cms-topbar-iconbtn" aria-label="Thông báo">
                <Badge dot offset={[-2, 2]}>
                  <BellOutlined />
                </Badge>
              </button>
            </Tooltip>

            <span className="cms-topbar-divider" aria-hidden />

            <Dropdown
              trigger={['click']}
              placement="bottomRight"
              menu={{ items: userMenu }}
            >
              <button className="cms-topbar-user" type="button" aria-label="Tài khoản">
                <Avatar size={32} className="cms-topbar-avatar">
                  {initials ?? <UserOutlined />}
                </Avatar>
                {!isMobile && (
                  <div className="cms-topbar-user-info">
                    <span className="cms-topbar-user-name">
                      {sessionUser?.fullName || 'Quản trị'}
                    </span>
                    {sessionUser?.role && (
                      <span className="cms-topbar-user-role">{sessionUser.role}</span>
                    )}
                  </div>
                )}
                {!isMobile && <DownOutlined className="cms-topbar-user-chev" />}
              </button>
            </Dropdown>
          </div>
        </Header>

        <Content className="cms-page-content">
          <div className="cms-page-content-inner">{children}</div>
        </Content>
      </Layout>
    </Layout>
  );
}
