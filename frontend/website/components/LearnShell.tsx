'use client';

import { Button, Drawer, Layout, Space, theme, Typography } from 'antd';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clearToken, getSessionUser, getToken, type SessionUser } from '@/lib/api';
import { LearnHeader } from '@/components/learn/LearnHeader';
import { LearnNav } from '@/components/learn/LearnNav';
import { LearnFooter } from '@/components/learn/LearnFooter';
import { MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons';

export function LearnShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/learn';
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [siderCollapsed, setSiderCollapsed] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const {
    token: { colorBgContainer, borderRadiusLG },
  } = theme.useToken();

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setReady(true);
    setSessionUser(getSessionUser());
  }, [router]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(min-width: 992px)');
    const apply = () => setIsDesktop(mql.matches);
    apply();
    try {
      mql.addEventListener('change', apply);
      return () => mql.removeEventListener('change', apply);
    } catch {
      // Safari fallback
      (mql as unknown as { addListener: (fn: () => void) => void; removeListener: (fn: () => void) => void }).addListener(apply);
      return () =>
        (mql as unknown as { addListener: (fn: () => void) => void; removeListener: (fn: () => void) => void }).removeListener(apply);
    }
  }, []);

  if (!ready) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--learn-bg, #eef6fb)',
        }}
      >
        <Typography.Text style={{ color: '#1d8fcf', fontSize: 15 }}>Đang tải…</Typography.Text>
      </div>
    );
  }

  return (
    <Layout className="learnShell">
      <Layout.Header className="learnHeader" style={{ background: colorBgContainer }}>
        <LearnHeader
          user={sessionUser}
          showDrawerButton={!isDesktop}
          onOpenDrawer={() => setNavOpen(true)}
          onLogout={() => {
            clearToken();
            router.replace('/login');
          }}
        />
      </Layout.Header>

      <Layout className="learnMain">
        <Layout.Sider
          className="learnSider"
          width={260}
          breakpoint="lg"
          collapsed={siderCollapsed}
          collapsedWidth={80}
          trigger={null}
          theme="light"
        >
          <div className="learnSiderInner">
            <Space style={{ width: '100%', justifyContent: 'space-between' }} align="center">
              {!siderCollapsed ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Điều hướng
                </Typography.Text>
              ) : (
                <span />
              )}
              <Button
                aria-label={siderCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
                icon={siderCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                type="text"
                className="learnSiderToggle"
                onClick={() => setSiderCollapsed((v) => !v)}
              />
            </Space>
            <div style={{ marginTop: 8 }}>
              <LearnNav pathname={pathname} />
            </div>
          </div>
        </Layout.Sider>

        <Layout.Content className="learnContent">
          <div className="learnSurface" style={{ borderRadius: borderRadiusLG }}>
            <div className="learnSurfaceInner">{children}</div>
          </div>
          <LearnFooter />
        </Layout.Content>
      </Layout>

      <Drawer
        title="Điều hướng"
        placement="left"
        open={navOpen}
        onClose={() => setNavOpen(false)}
        styles={{ body: { padding: 0 } }}
        width={320}
      >
        <LearnNav pathname={pathname} onNavigate={() => setNavOpen(false)} />
      </Drawer>
    </Layout>
  );
}
