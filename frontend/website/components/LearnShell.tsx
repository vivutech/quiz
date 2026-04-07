'use client';

import {
  ClockCircleOutlined,
  FormOutlined,
  HomeOutlined,
  IdcardOutlined,
  LogoutOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import type { MenuProps } from 'antd';
import { Avatar, Dropdown, Layout, Menu, theme, Typography } from 'antd';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { clearToken, getToken } from '@/lib/api';

const { Header, Content } = Layout;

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
  return hit || '/learn';
}

/** Luồng học viên: chọn đề → làm bài → xem lịch sử → hồ sơ / phản hồi */
const menuItems: MenuProps['items'] = [
  {
    key: 'flow-do',
    label: (
      <span title="Bước 1–2: chọn đề đã xuất bản, làm bài, xem điểm sau này">
        Làm bài &amp; kết quả
      </span>
    ),
    icon: <FormOutlined />,
    children: [
      {
        key: '/learn',
        icon: <UnorderedListOutlined />,
        label: (
          <Link href="/learn" title="Danh sách đề PUBLISHED — bấm «Làm bài» để bắt đầu lượt thi">
            ① Chọn đề (danh sách)
          </Link>
        ),
      },
      {
        key: '/learn/history',
        icon: <ClockCircleOutlined />,
        label: (
          <Link href="/learn/history" title="Các lượt đã nộp — mở xem chi tiết / điểm">
            ② Lịch sử &amp; điểm
          </Link>
        ),
      },
    ],
  },
  {
    key: 'flow-me',
    label: (
      <span title="Thông tin tài khoản và gửi góp ý cho quản trị">
        Tài khoản
      </span>
    ),
    icon: <IdcardOutlined />,
    children: [
      {
        key: '/learn/profile',
        icon: <IdcardOutlined />,
        label: (
          <Link href="/learn/profile" title="Xem hồ sơ, gửi phản hồi hệ thống">
            Hồ sơ &amp; phản hồi
          </Link>
        ),
      },
    ],
  },
];

export function LearnShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setReady(true);
  }, [router]);

  const selectedKeys = useMemo(() => [findSelectedKey(pathname, menuItems)], [pathname]);

  if (!ready) {
    return (
      <div style={{ padding: 48, textAlign: 'center' }}>
        <Typography.Text>Đang tải…</Typography.Text>
      </div>
    );
  }

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header
        style={{
          display: 'flex',
          alignItems: 'center',
          padding: '0 16px',
          background: colorBgContainer,
          borderBottom: '1px solid #f0f0f0',
        }}
      >
        <Typography.Title level={4} style={{ margin: 0, color: '#059669', marginRight: 16 }}>
          <Link href="/learn" style={{ color: 'inherit' }} title="Trang chính ôn luyện">
            sQUIZ — ôn luyện
          </Link>
        </Typography.Title>
        <Menu
          mode="horizontal"
          selectedKeys={selectedKeys}
          defaultOpenKeys={['flow-do', 'flow-me']}
          items={menuItems}
          style={{ flex: 1, minWidth: 0, border: 'none', justifyContent: 'flex-end' }}
        />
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
            <Avatar size="small" style={{ marginRight: 8, background: '#059669' }} icon={<HomeOutlined />} />
            Học viên
          </span>
        </Dropdown>
      </Header>
      <Content style={{ padding: 24, maxWidth: 960, margin: '0 auto', width: '100%' }}>
        <div
          style={{
            background: colorBgContainer,
            padding: 24,
            borderRadius: borderRadiusLG,
            minHeight: 360,
            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          }}
        >
          {children}
        </div>
      </Content>
    </Layout>
  );
}
