import type { Metadata } from 'next';
import PracticeSubNav from '@/components/learn/practice/PracticeSubNav';

export const metadata: Metadata = {
  title: 'Trung tâm Ôn luyện',
};

/**
 * Layout cho khu vực `/learn/practice/*` — bọc children bằng sidebar trái
 * (desktop) hoặc drawer (mobile). Sidebar sticky theo viewport.
 *
 * Path-level routing nằm trong children. Layout chỉ lo shell.
 */
export default function PracticeLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        gap: 24,
        alignItems: 'flex-start',
        width: '100%',
      }}
    >
      <PracticeSubNav />
      <main style={{ flex: 1, minWidth: 0 }}>{children}</main>
    </div>
  );
}
