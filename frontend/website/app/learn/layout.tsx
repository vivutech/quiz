import type { Metadata } from 'next';
import { LearnShell } from '@/components/LearnShell';
import { buildPageMetadata } from '@/lib/server-public-config';

/** Default metadata cho mọi trang trong /learn/* — chỉ áp dụng nếu trang
 *  con không tự override. Title sẽ là "<page> — <site>" theo template. */
export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    pageTitle: 'Học viên',
    pageDescription: 'Khu vực học viên — ôn luyện, thi thử, theo dõi tiến độ',
    path: '/learn',
  });
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <LearnShell>{children}</LearnShell>;
}
