'use client';

import { Drawer, Layout, Typography } from 'antd';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch, getSessionUser, getToken, logout, type SessionUser } from '@/lib/api';
import { useSiteConfig } from '@/lib/public-config';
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

  // CMS config — drives sticky header behaviour
  const { config: site } = useSiteConfig();
  const stickyOnScroll = site?.header?.stickyOnScroll !== false; // default true

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setSessionUser(getSessionUser());

    // ── Topic-onboarding gate ─────────────────────────────────────────────
    // STUDENT users with hasCompletedTopicOnboarding=false must pick ≥3
    // topics before they can use the rest of the app (see plan §7.3 + §11
    // AC-001/002). Run BEFORE setReady so the user never sees a flash of
    // /learn content before the redirect. Best-effort: if the endpoint is
    // missing (older backend) or fails, we let the user through rather
    // than soft-locking them out.
    let cancelled = false;
    (async () => {
      try {
        const status = await apiFetch<{ completed: boolean; mustOnboard: boolean }>(
          '/topics/feed/me/onboarding-status',
        );
        if (cancelled) return;
        if (status.mustOnboard) {
          router.replace('/onboarding/topics');
          return;
        }
      } catch {
        // Network/404/older BE — don't trap user. Render normally.
      }
      if (cancelled) return;
      setReady(true);
    })();

    // Fetch completed attempts count for Lv. badge (fire-and-forget)
    apiFetch<{ id: string; status: string }[]>('/attempts/me')
      .then(data => setCompletedCount(data.filter(a => a.status === 'COMPLETED').length))
      .catch(() => { /* silently ignore */ });

    return () => {
      cancelled = true;
    };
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
      <Layout.Header
        className="learnHeader"
        style={{ background: '#ffffff', ...(stickyOnScroll ? {} : { position: 'relative' }) }}
      >
        <LearnHeader
          user={sessionUser}
          pathname={pathname}
          completedCount={completedCount}
          onOpenDrawer={() => setNavOpen(true)}
          onLogout={async () => {
            await logout();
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
