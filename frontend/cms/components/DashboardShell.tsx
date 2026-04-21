'use client';

import {
  AppstoreOutlined,
  AuditOutlined,
  BookOutlined,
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
import { App, Avatar, Dropdown, Layout, Menu, theme, Typography } from 'antd';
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

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { message } = App.useApp();
  const [ready, setReady] = useState(false);
  const [permissions, setPermissions] = useState<string[]>([]);
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setPermissions(getSessionUser()?.permissions ?? []);
    setReady(true);
  }, [router]);

  useEffect(() => {
    if (!ready) return;
    if (!canAccessPath(permissions, pathname)) {
      message.error('Bạn không có quyền truy cập trang này.');
      router.replace('/dashboard');
    }
  }, [ready, permissions, pathname, router, message]);

  const items = useMemo(() => filterMenuByAccess(permissions, buildMenuItems()), [permissions]);
  const selectedKeys = useMemo(() => [findSelectedKey(pathname, items)], [pathname, items]);

  const autoOpenKeys = useMemo(() => {
    const k = selectedKeys[0];
    if (!k || !k.startsWith('/dashboard')) return [];
    if (
      k.startsWith('/dashboard/categories') ||
      k.startsWith('/dashboard/topics') ||
      k.startsWith('/dashboard/tags') ||
      k.startsWith('/dashboard/questions')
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
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--cms-shell-bg, #eef6fb)',
        }}
      >
        <Typography.Text style={{ color: 'var(--cms-primary, #1d8fcf)', fontSize: 15 }}>Đang tải…</Typography.Text>
      </div>
    );
  }

  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--cms-shell-bg, #eef6fb)' }}>
      <Sider
        breakpoint="lg"
        collapsedWidth={0}
        width={264}
        className="cms-sider"
        style={{
          background: 'var(--cms-gradient, linear-gradient(73deg, rgb(29, 143, 207) 32.85%, rgb(46, 171, 226) 82.8%))',
          boxShadow: '4px 0 24px rgba(29, 143, 207, 0.15)',
        }}
      >
        <div
          style={{
            padding: '18px 18px 14px',
            borderBottom: '1px solid rgba(255,255,255,0.18)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/logo.jpeg"
              alt="sQUIZ"
              width={34}
              height={34}
              style={{
                borderRadius: 12,
                background: 'rgba(255,255,255,0.92)',
                padding: 4,
                boxShadow: '0 8px 20px rgba(0,0,0,0.10)',
              }}
            />
            <Typography.Title level={4} style={{ color: '#fff', margin: 0, fontWeight: 700, letterSpacing: '-0.02em' }}>
              sQUIZ CMS
            </Typography.Title>
          </div>
          <Typography.Text
            style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, display: 'block', marginTop: 6, lineHeight: 1.45 }}
          >
            Hệ thống quản lý luyện thi
          </Typography.Text>
        </div>
        <Menu
          className="cms-sider-menu"
          theme="dark"
          mode="inline"
          openKeys={openKeys}
          onOpenChange={(keys) => setOpenKeys(keys.map(String))}
          selectedKeys={selectedKeys}
          items={items}
        />
      </Sider>
      <Layout style={{ background: 'transparent' }}>
        <Header
          className="cms-main-header"
          style={{
            background: '#ffffff',
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            height: 56,
            lineHeight: '56px',
          }}
        >
          <Dropdown
            menu={{
              items: [
                {
                  key: 'out',
                  icon: <LogoutOutlined />,
                  label: 'Đăng xuất',
                  onClick: () => {
                    clearToken();
                    router.replace('/login');
                  },
                },
              ],
            }}
          >
            <span style={{ cursor: 'pointer', color: 'rgba(0,0,0,0.78)', fontWeight: 500 }}>
              <Avatar
                size="small"
                style={{ marginRight: 8, background: 'var(--cms-gradient)', verticalAlign: 'middle' }}
                icon={<HomeOutlined />}
              />
              Quản trị
            </span>
          </Dropdown>
        </Header>
        <Content
          className="cms-content-wrap"
          style={{
            margin: 20,
            padding: 24,
            background: colorBgContainer,
            borderRadius: borderRadiusLG,
            minHeight: 360,
          }}
        >
          {children}
        </Content>
      </Layout>
    </Layout>
  );
}
