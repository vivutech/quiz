import type { MenuProps } from 'antd';
import { Menu } from 'antd';
import Link from 'next/link';
import {
  ClockCircleOutlined,
  FormOutlined,
  IdcardOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';

/** Luồng học viên: chọn đề → làm bài → xem lịch sử → hồ sơ / phản hồi */
export const learnMenuItems: MenuProps['items'] = [
  {
    key: 'flow-do',
    label: <span>Làm bài &amp; kết quả</span>,
    icon: <FormOutlined />,
    children: [
      {
        key: '/learn',
        icon: <UnorderedListOutlined />,
        label: <Link href="/learn">Danh sách đề</Link>,
      },
      {
        key: '/learn/history',
        icon: <ClockCircleOutlined />,
        label: <Link href="/learn/history">Lịch sử &amp; điểm</Link>,
      },
    ],
  },
  {
    key: 'flow-me',
    label: <span>Tài khoản</span>,
    icon: <IdcardOutlined />,
    children: [
      {
        key: '/learn/profile',
        icon: <IdcardOutlined />,
        label: <Link href="/learn/profile">Hồ sơ &amp; phản hồi</Link>,
      },
    ],
  },
];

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

export function LearnNav({
  pathname,
  onNavigate,
  mode = 'inline',
}: {
  pathname: string;
  onNavigate?: () => void;
  mode?: 'inline' | 'vertical';
}) {
  const selectedKeys = [findSelectedKey(pathname, learnMenuItems)];
  return (
    <Menu
      mode={mode}
      selectedKeys={selectedKeys}
      defaultOpenKeys={['flow-do', 'flow-me']}
      items={learnMenuItems}
      onClick={() => onNavigate?.()}
    />
  );
}

