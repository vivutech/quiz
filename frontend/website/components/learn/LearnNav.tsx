import type { MenuProps } from 'antd';
import { Menu } from 'antd';
import Link from 'next/link';
import {
  BarChartOutlined,
  BellOutlined,
  BookOutlined,
  ClockCircleOutlined,
  CustomerServiceOutlined,
  FileTextOutlined,
  FormOutlined,
  HeartOutlined,
  HomeOutlined,
  IdcardOutlined,
  LineChartOutlined,
  ReadOutlined,
  ScheduleOutlined,
  ThunderboltFilled,
  TrophyOutlined,
  UserOutlined,
} from '@ant-design/icons';

/** Luồng học viên */
export const learnMenuItems: MenuProps['items'] = [
  {
    key: 'flow-main',
    label: <span>Điều hướng chính</span>,
    icon: <FormOutlined />,
    children: [
      { key: '/learn',             icon: <HomeOutlined />,                                          label: <Link href="/learn">Trang chủ</Link> },
      { key: '/learn/courses',     icon: <BookOutlined />,                                          label: <Link href="/learn/courses">Khoá học của tôi</Link> },
      { key: '/learn/assignments', icon: <ScheduleOutlined />,                                      label: <Link href="/learn/assignments">Bài giao</Link> },
      { key: '/learn/practice',    icon: <ReadOutlined />,                                          label: <Link href="/learn/practice">Ôn luyện</Link> },
      { key: '/learn/quick-test',  icon: <ThunderboltFilled style={{ color: '#f59e0b' }} />,        label: <Link href="/learn/quick-test">Quick Test ⚡</Link> },
      { key: '/learn/exams',       icon: <FileTextOutlined />,                                      label: <Link href="/learn/exams">Thi thử</Link> },
      { key: '/learn/contest',     icon: <TrophyOutlined />,                                        label: <Link href="/learn/contest">Cuộc thi</Link> },
      { key: '/learn/leaderboard', icon: <BarChartOutlined />,                                      label: <Link href="/learn/leaderboard">Bảng xếp hạng</Link> },
    ],
  },
  {
    key: 'flow-me',
    label: <span>Tài khoản</span>,
    icon: <IdcardOutlined />,
    children: [
      { key: '/learn/profile',       icon: <UserOutlined />,            label: <Link href="/learn/profile">Hồ sơ cá nhân</Link> },
      { key: '/learn/results',       icon: <LineChartOutlined />,       label: <Link href="/learn/results">Kết quả học tập</Link> },
      { key: '/learn/history',       icon: <ClockCircleOutlined />,     label: <Link href="/learn/history">Lịch sử làm bài</Link> },
      { key: '/learn/saved',         icon: <HeartOutlined />,           label: <Link href="/learn/saved">Đề đã lưu</Link> },
      { key: '/learn/notifications', icon: <BellOutlined />,            label: <Link href="/learn/notifications">Thông báo</Link> },
      { key: '/learn/support',       icon: <CustomerServiceOutlined />, label: <Link href="/learn/support">Hỗ trợ</Link> },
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
      defaultOpenKeys={['flow-main', 'flow-me']}
      items={learnMenuItems}
      onClick={() => onNavigate?.()}
    />
  );
}
