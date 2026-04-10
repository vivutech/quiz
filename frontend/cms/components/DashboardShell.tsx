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
  ImportOutlined,
  LogoutOutlined,
  QuestionCircleOutlined,
  SettingOutlined,
  TagsOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Avatar, Dropdown, Layout, Menu, theme, Typography } from 'antd';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { clearToken, getSessionUser, getToken } from '@/lib/api';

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
function buildMenuItems(role: string | undefined): MenuProps['items'] {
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
      key: '/dashboard/import-jobs',
      icon: <ImportOutlined />,
      label: (
        <Link href="/dashboard/import-jobs" title="Import hàng loạt từ URL JSON">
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

  if (role === 'ADMIN') {
    system.push(
      {
        key: '/dashboard/users',
        icon: <UserOutlined />,
        label: (
          <Link href="/dashboard/users" title="Vai trò, trạng thái tài khoản">
            Người dùng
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
  }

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
        <span title="Luồng ngân hàng: danh mục → chủ đề → câu → import">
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

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState<string | undefined>(undefined);
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setRole(getSessionUser()?.role);
    setReady(true);
  }, [router]);

  const items = useMemo(() => buildMenuItems(role), [role]);
  const selectedKeys = useMemo(() => [findSelectedKey(pathname, items)], [pathname, items]);

  const openKeys = useMemo(() => {
    const k = selectedKeys[0];
    if (!k || !k.startsWith('/dashboard')) return ['flow-bank', 'flow-exam', 'flow-sys'];
    if (
      k.startsWith('/dashboard/categories') ||
      k.startsWith('/dashboard/topics') ||
      k.startsWith('/dashboard/tags') ||
      k.startsWith('/dashboard/questions') ||
      k.startsWith('/dashboard/import-jobs')
    ) {
      return ['flow-bank', 'flow-exam', 'flow-sys'];
    }
    if (k.startsWith('/dashboard/exams') || k.startsWith('/dashboard/grading')) {
      return ['flow-bank', 'flow-exam', 'flow-sys'];
    }
    if (
      k.startsWith('/dashboard/departments') ||
      k.startsWith('/dashboard/feedbacks') ||
      k.startsWith('/dashboard/users') ||
      k.startsWith('/dashboard/system-logs')
    ) {
      return ['flow-bank', 'flow-exam', 'flow-sys'];
    }
    return ['flow-bank', 'flow-exam', 'flow-sys'];
  }, [selectedKeys]);

  if (!ready) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Typography.Text>Đang tải…</Typography.Text>
      </div>
    );
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider breakpoint="lg" collapsedWidth={0} width={252}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
          <Typography.Title level={5} style={{ color: '#fff', margin: 0 }}>
            sQUIZ CMS
          </Typography.Title>
          <Typography.Text style={{ color: 'rgba(255,255,255,0.65)', fontSize: 11, display: 'block', marginTop: 4 }}>
            Menu theo luồng nghiệp vụ
          </Typography.Text>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          defaultOpenKeys={['flow-bank', 'flow-exam', 'flow-sys']}
          selectedKeys={selectedKeys}
          items={items}
        />
      </Sider>
      <Layout>
        <Header style={{ background: colorBgContainer, padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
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
            <span style={{ cursor: 'pointer' }}>
              <Avatar size="small" style={{ marginRight: 8 }} icon={<HomeOutlined />} />
              Quản trị
            </span>
          </Dropdown>
        </Header>
        <Content style={{ margin: 24, padding: 24, background: colorBgContainer, borderRadius: borderRadiusLG, minHeight: 360 }}>
          {children}
        </Content>
      </Layout>
    </Layout>
  );
}
