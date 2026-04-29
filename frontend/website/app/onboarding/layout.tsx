'use client';

/**
 * Onboarding shell — minimal chrome (logo + logout). Lives outside the
 * LearnShell tree on purpose so LearnShell's onboarding-gate redirect doesn't
 * trap the user in a redirect loop on this very page.
 *
 * Auth check IS still required: someone hitting /onboarding/topics without a
 * token gets sent back to /login.
 */

import { Layout, Typography } from 'antd';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { clearToken, getSessionUser, getToken, type SessionUser } from '@/lib/api';

const HEADER_HEIGHT = 56;

export default function OnboardingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    if (!getToken()) {
      router.replace('/login');
      return;
    }
    setUser(getSessionUser());
    setReady(true);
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
        <Typography.Text style={{ color: '#1d8fcf', fontSize: 15 }}>
          Đang tải…
        </Typography.Text>
      </div>
    );
  }

  return (
    <Layout style={{ minHeight: '100vh', background: 'var(--learn-bg, #eef6fb)' }}>
      <Layout.Header
        style={{
          background: '#ffffff',
          borderBottom: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 24px',
          height: HEADER_HEIGHT,
          lineHeight: 1,
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Image
            src="/landing/logo.jpeg"
            alt="sQuiz"
            width={32}
            height={32}
            style={{ borderRadius: 8 }}
            priority
          />
          <Typography.Text strong style={{ fontSize: 16, color: '#1d8fcf' }}>
            sQUIZ SFB
          </Typography.Text>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {user?.fullName && (
            <Typography.Text style={{ fontSize: 13, color: 'var(--ink-700)' }}>
              {user.fullName}
            </Typography.Text>
          )}
          <button
            type="button"
            onClick={() => {
              clearToken();
              router.replace('/login');
            }}
            style={{
              cursor: 'pointer',
              border: 'none',
              background: 'transparent',
              color: 'var(--ink-500)',
              fontSize: 13,
              padding: '6px 8px',
            }}
          >
            Đăng xuất
          </button>
        </div>
      </Layout.Header>
      <Layout.Content>{children}</Layout.Content>
    </Layout>
  );
}
