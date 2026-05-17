import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/server-public-config';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return buildPageMetadata({
    pageTitle: `Môn học: ${slug}`,
    pageDescription: 'Đề thi và tài liệu trong môn học này',
    path: `/learn/topics/${slug}`,
  });
}

export default function TopicLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
