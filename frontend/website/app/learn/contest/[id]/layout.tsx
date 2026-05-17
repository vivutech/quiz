import type { Metadata } from 'next';
import { buildPageMetadata } from '@/lib/server-public-config';

/**
 * Per-route metadata cho /learn/contest/[id].
 *
 * Logic:
 * - Lookup `SeoOverride` theo path `/learn/contest/:id` → admin có thể tuỳ
 *   chỉnh title/description/og cho từng cuộc thi qua CMS settings/seo
 * - Nếu không có override → fallback "Cuộc thi" + site default từ
 *   `system_settings.seo.*`
 *
 * Page bên dưới là client component (`'use client'`) — Next.js cho phép
 * `generateMetadata` đặt ở layout của route ngay cả khi page là client.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return buildPageMetadata({
    pageTitle: 'Cuộc thi',
    pageDescription: 'Thông tin và bảng xếp hạng cuộc thi',
    path: `/learn/contest/${id}`,
  });
}

export default function ContestLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
