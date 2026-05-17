import type { MetadataRoute } from 'next';
import { getServerPublicConfig } from '@/lib/server-public-config';

/**
 * Dynamic sitemap.xml.
 *
 * - Bật/tắt qua setting `seo.sitemap_enabled` từ CMS
 * - Liệt kê các route public chính + các đề thi PUBLISHED+PUBLIC fetch từ
 *   `/public/sitemap-data` (max 5000 items)
 * - Next.js tự generate XML từ MetadataRoute.Sitemap
 */
function siteOrigin(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL;
  if (env) return env.replace(/\/+$/, '');
  return 'http://localhost:3002';
}

function apiBase(): string {
  const base =
    process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
    `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '3000'}`;
  return `${base}/api`.replace(/\/+$/, '');
}

type SitemapData = {
  exams: Array<{ id: string; title: string; updatedAt: string }>;
};

async function fetchSitemapData(): Promise<SitemapData> {
  try {
    const res = await fetch(`${apiBase()}/public/sitemap-data`, {
      next: { revalidate: 300, tags: ['sitemap-data'] },
    });
    if (!res.ok) return { exams: [] };
    return (await res.json()) as SitemapData;
  } catch {
    return { exams: [] };
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const config = await getServerPublicConfig();
  const enabled = (config.seo as unknown as { sitemapEnabled?: boolean }).sitemapEnabled ?? true;
  if (!enabled) return [];

  const origin = siteOrigin();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${origin}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${origin}/learn`, lastModified: now, changeFrequency: 'hourly', priority: 0.9 },
    { url: `${origin}/learn/exams`, lastModified: now, changeFrequency: 'hourly', priority: 0.85 },
    { url: `${origin}/learn/contest`, lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: `${origin}/learn/leaderboard`, lastModified: now, changeFrequency: 'daily', priority: 0.6 },
    { url: `${origin}/login`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
  ];

  // NOTE: Hiện tại không có public per-exam detail route (mọi exam đều
  // gated qua /learn/attempt/:attemptId — cần auth). Khi có public exam
  // detail page → uncomment block dưới + map sang URL thực tế.
  //
  // const data = await fetchSitemapData();
  // const examEntries: MetadataRoute.Sitemap = data.exams.map((e) => ({
  //   url: `${origin}/learn/exam/${e.id}`,
  //   lastModified: new Date(e.updatedAt),
  //   changeFrequency: 'weekly',
  //   priority: 0.7,
  // }));
  void fetchSitemapData;

  return staticEntries;
}
