'use client';

import { Drawer, Layout, Typography } from 'antd';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch, clearToken, getSessionUser, getToken, type SessionUser } from '@/lib/api';
import { LearnHeader } from '@/components/learn/LearnHeader';
import { LearnNav } from '@/components/learn/LearnNav';
import { LearnFooter } from '@/components/learn/LearnFooter';

export function LearnShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '/learn';
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [sessionUser, setSessionUser] = useState<SessionUser | null>(null);
  const [completedCount, setCompletedCount] = useState(0);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setReady(true);
    setSessionUser(getSessionUser());

    // Fetch completed attempts count for Lv. badge (fire-and-forget)
    apiFetch<{ id: string; status: string }[]>('/attempts/me')
      .then(data => setCompletedCount(data.filter(a => a.status === 'COMPLETED').length))
      .catch(() => { /* silently ignore */ });
  }, [router]);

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
      <Layout.Header className="learnHeader" style={{ background: '#ffffff' }}>
        <LearnHeader
          user={sessionUser}
          pathname={pathname}
          completedCount={completedCount}
          onOpenDrawer={() => setNavOpen(true)}
          onLogout={() => {
            clearToken();
            router.replace('/login');
          }}
        />
      </Layout.Header>

      <Layout className="learnMain">
        <Layout.Content className="learnContent">
          {children}
          <LearnFooter />
        </Layout.Content>
      </Layout>

      <Drawer
        title="Điều hướng"
        placement="left"
        open={navOpen}
        onClose={() => setNavOpen(false)}
        styles={{ body: { padding: 0 } }}
        width={280}
      >
        <LearnNav pathname={pathname} onNavigate={() => setNavOpen(false)} />
      </Drawer>
    </Layout>
  );
}
