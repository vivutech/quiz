import type { MetadataRoute } from 'next';
import { getServerPublicConfig } from '@/lib/server-public-config';

/**
 * Dynamic robots.txt sinh từ system_settings.seo.robots.
 *
 * - 'index,follow' → cho phép crawl tất cả
 * - 'noindex,*'    → chặn toàn site
 *
 * Khi maintenance mode bật → tự động noindex để tránh search engine cache
 * trang bảo trì.
 */
function siteOrigin(): string {
  const env = process.env.NEXT_PUBLIC_SITE_URL || process.env.SITE_URL;
  if (env) return env.replace(/\/+$/, '');
  return 'http://localhost:3002';
}

export default async function robots(): Promise<MetadataRoute.Robots> {
  const config = await getServerPublicConfig();
  const robotsRule = config.seo.robots || 'index,follow';
  const noindex = config.maintenance.enabled || /noindex/i.test(robotsRule);
  const origin = siteOrigin();

  if (noindex) {
    return {
      rules: [{ userAgent: '*', disallow: '/' }],
    };
  }

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/dashboard/', '/api/', '/login'],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
