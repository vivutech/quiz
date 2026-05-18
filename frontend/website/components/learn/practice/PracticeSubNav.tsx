'use client';

/**
 * PracticeSubNav — sidebar trái cho khu vực `/learn/practice/*`.
 *
 * Sections:
 *   1. Top-level: Trang chính / Tạo phiên / Ôn câu sai / Lịch sử
 *   2. Danh mục: list 12 category với slug → /learn/practice/c/[slug]
 *   3. Môn tôi theo dõi (Phase 2 — placeholder grayed out cho MVP)
 *
 * Layout:
 *   - Desktop (≥ lg): cố định 220px, sticky scroll trong viewport.
 *   - Mobile (< lg): ẩn, mở qua Drawer trigger (FloatButton hoặc inline button).
 *
 * Active state: highlight khi pathname khớp href hoặc slug. Active rule không
 * dùng strict equality — `/learn/practice/setup` vẫn highlight "Tạo phiên"
 * khi sang subpath nhỏ hơn.
 */

import {
  ArrowLeftOutlined,
  BookOutlined,
  ClockCircleOutlined,
  ExperimentOutlined,
  FireOutlined,
  HomeOutlined,
  MenuOutlined,
  TagOutlined,
} from '@ant-design/icons';
import { Badge, Button, Divider, Drawer, Spin, Typography } from 'antd';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  fetchPracticeCategories,
  type PracticeCategoryListItem,
} from '@/lib/practice-browse';

const { Text } = Typography;

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  /** Pathname startsWith pattern. Empty string = exact match cần thiết. */
  matchPrefix: string;
}

const TOP_ITEMS: NavItem[] = [
  { href: '/learn/practice', label: 'Trang chính', icon: <HomeOutlined />, matchPrefix: '' },
  {
    href: '/learn/practice/setup',
    label: 'Tạo phiên',
    icon: <ExperimentOutlined />,
    matchPrefix: '/learn/practice/setup',
  },
  {
    // Route gốc là /review-wrong (giữ nguyên để không vỡ existing bookmarks).
    // PC-P2-4 chỉ enhance nội dung với breakdown theo môn.
    href: '/learn/practice/review-wrong',
    label: 'Ôn câu sai',
    icon: <FireOutlined />,
    matchPrefix: '/learn/practice/review-wrong',
  },
  // Phase 2: lịch sử phiên — placeholder href, sẽ wire khi PC-P2-5 done.
  {
    href: '/learn/practice/history',
    label: 'Lịch sử phiên',
    icon: <ClockCircleOutlined />,
    matchPrefix: '/learn/practice/history',
  },
];

function isActive(pathname: string, item: NavItem): boolean {
  if (item.matchPrefix === '') {
    // Trang chính: chỉ match khi pathname là `/learn/practice` (không phải subpath).
    return pathname === '/learn/practice' || pathname === '/learn/practice/';
  }
  return pathname === item.matchPrefix || pathname.startsWith(item.matchPrefix + '/');
}

function isCategoryActive(pathname: string, slug: string): boolean {
  return pathname === `/learn/practice/c/${slug}` || pathname.startsWith(`/learn/practice/c/${slug}/`);
}

export default function PracticeSubNav() {
  const pathname = usePathname() ?? '';
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cats, setCats] = useState<PracticeCategoryListItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPracticeCategories()
      .then((rows) => {
        if (cancelled) return;
        setCats(rows);
        setError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Không tải được danh mục');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Đóng drawer khi điều hướng sang trang khác — UX standard cho mobile sidebar.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  const navBody = useMemo(
    () => (
      <NavBody
        pathname={pathname}
        cats={cats}
        loading={loading}
        error={error}
        onItemClick={() => setDrawerOpen(false)}
      />
    ),
    [pathname, cats, loading, error],
  );

  return (
    <>
      {/* Desktop sidebar — visible from `lg` breakpoint. */}
      <aside className="practice-sidebar-desktop" aria-label="Điều hướng Ôn luyện">
        {navBody}
      </aside>

      {/* Mobile trigger — fixed button bottom-left, only when sidebar hidden. */}
      <Button
        type="primary"
        shape="circle"
        size="large"
        icon={<MenuOutlined />}
        onClick={() => setDrawerOpen(true)}
        className="practice-sidebar-trigger-mobile"
        aria-label="Mở menu Ôn luyện"
      />

      <Drawer
        title="Trung tâm Ôn luyện"
        placement="left"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={280}
        styles={{ body: { padding: 0 } }}
      >
        {navBody}
      </Drawer>

      {/* `style jsx global` — Ant Design Button render thẻ con KHÔNG có jsx
          scope class, nên selector scoped không match. Global cần thiết để
          media query hide button trên desktop.

          KHÔNG bỏ `overflow-x: hidden` — nav children có badge + tag count
          dễ tràn nhẹ qua width 240 (đo được +8px). Force ellipsis của name
          không đủ vì badge/count nằm cùng dòng. */}
      <style jsx global>{`
        .practice-sidebar-desktop {
          display: none;
        }
        .practice-sidebar-trigger-mobile {
          position: fixed !important;
          left: 16px;
          bottom: 20px;
          z-index: 999;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        }
        @media (min-width: 992px) {
          .practice-sidebar-desktop {
            display: block;
            position: sticky;
            top: 80px;
            align-self: flex-start;
            width: 240px;
            flex-shrink: 0;
            max-height: calc(100vh - 100px);
            overflow-y: auto;
            overflow-x: hidden;
            padding: 8px 0;
            box-sizing: border-box;
          }
          .practice-sidebar-desktop nav {
            box-sizing: border-box;
            width: 100%;
            max-width: 100%;
          }
          .practice-sidebar-desktop a {
            box-sizing: border-box;
            max-width: 100%;
            min-width: 0;
          }
          .practice-sidebar-trigger-mobile {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}

function NavBody({
  pathname,
  cats,
  loading,
  error,
  onItemClick,
}: {
  pathname: string;
  cats: PracticeCategoryListItem[] | null;
  loading: boolean;
  error: string | null;
  onItemClick?: () => void;
}) {
  return (
    <nav style={{ padding: '8px 4px' }}>
      <div style={{ padding: '4px 12px 8px' }}>
        <Link
          href="/learn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 12,
            color: 'var(--ink-500, #6b7280)',
            textDecoration: 'none',
          }}
          onClick={onItemClick}
        >
          <ArrowLeftOutlined style={{ fontSize: 11 }} /> Quay lại Trang học
        </Link>
      </div>

      <div style={{ padding: '0 12px' }}>
        <Text
          style={{
            display: 'block',
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: 0.5,
            color: 'var(--ink-500, #6b7280)',
            textTransform: 'uppercase',
            marginBottom: 6,
          }}
        >
          ÔN LUYỆN
        </Text>
      </div>

      {TOP_ITEMS.map((item) => (
        <NavLink
          key={item.href}
          href={item.href}
          label={item.label}
          icon={item.icon}
          active={isActive(pathname, item)}
          onClick={onItemClick}
        />
      ))}

      <Divider style={{ margin: '12px 12px' }} />

      <div style={{ padding: '0 12px' }}>
        <Text
          style={{
            display: 'block',
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: 0.5,
            color: 'var(--ink-500, #6b7280)',
            textTransform: 'uppercase',
            marginBottom: 6,
          }}
        >
          DANH MỤC
        </Text>
      </div>

      {loading && (
        <div style={{ padding: '12px 16px' }}>
          <Spin size="small" /> <Text type="secondary" style={{ fontSize: 12, marginLeft: 6 }}>Đang tải…</Text>
        </div>
      )}
      {error && (
        <div style={{ padding: '8px 16px' }}>
          <Text type="danger" style={{ fontSize: 12 }}>{error}</Text>
        </div>
      )}
      {!loading && !error && cats && cats.length === 0 && (
        <div style={{ padding: '8px 16px' }}>
          <Text type="secondary" style={{ fontSize: 12 }}>Chưa có danh mục nào</Text>
        </div>
      )}
      {!loading && !error && cats?.map((cat) => (
        <CategoryLink
          key={cat.id}
          slug={cat.slug}
          name={cat.name}
          examCount={cat.examCount}
          followedCount={cat.followedSubjectCount}
          active={isCategoryActive(pathname, cat.slug)}
          onClick={onItemClick}
        />
      ))}
    </nav>
  );
}

function NavLink({
  href,
  label,
  icon,
  active,
  onClick,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 14px',
        margin: '0 4px',
        borderRadius: 8,
        color: active ? 'var(--accent-700, #1d4ed8)' : 'var(--ink-700, #374151)',
        background: active ? 'var(--accent-50, #eff6ff)' : 'transparent',
        fontWeight: active ? 600 : 500,
        fontSize: 14,
        textDecoration: 'none',
        transition: 'background-color 0.15s',
      }}
    >
      <span style={{ fontSize: 16, color: active ? 'var(--accent-600, #2563eb)' : 'var(--ink-500, #6b7280)' }}>
        {icon}
      </span>
      <span style={{ flex: 1 }}>{label}</span>
    </Link>
  );
}

function CategoryLink({
  slug,
  name,
  examCount,
  followedCount,
  active,
  onClick,
}: {
  slug: string;
  name: string;
  examCount: number;
  followedCount: number;
  active: boolean;
  onClick?: () => void;
}) {
  return (
    <Link
      href={`/learn/practice/c/${slug}`}
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '7px 14px',
        margin: '0 4px',
        borderRadius: 8,
        color: active ? 'var(--accent-700, #1d4ed8)' : 'var(--ink-700, #374151)',
        background: active ? 'var(--accent-50, #eff6ff)' : 'transparent',
        fontSize: 13,
        textDecoration: 'none',
        fontWeight: active ? 600 : 400,
      }}
    >
      <BookOutlined
        style={{
          fontSize: 13,
          flexShrink: 0,
          color: active ? 'var(--accent-600, #2563eb)' : 'var(--ink-400, #9ca3af)',
        }}
      />
      {/* min-width:0 cần thiết để flex item shrink xuống dưới content width —
          không có nó, span ellipsis "nuốt" badge/count đẩy ra ngoài 240px. */}
      <span
        style={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}
        title={name}
      >
        {name}
      </span>
      {followedCount > 0 && (
        <Badge
          count={followedCount}
          size="small"
          style={{
            backgroundColor: 'var(--warning-500, #f59e0b)',
            fontSize: 10,
            flexShrink: 0,
          }}
          title={`${followedCount} môn đang theo dõi`}
        />
      )}
      {examCount > 0 && (
        <span style={{ fontSize: 11, color: 'var(--ink-400, #9ca3af)', flexShrink: 0 }}>
          <TagOutlined style={{ fontSize: 10 }} /> {examCount}
        </span>
      )}
    </Link>
  );
}
