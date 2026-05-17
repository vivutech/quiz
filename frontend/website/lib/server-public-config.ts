/**
 * Server-side fetcher cho /api/public/config & /api/public/seo.
 *
 * Khác với `lib/public-config.ts` (browser-only với hook React), file này
 * chỉ chạy ở server (RSC, Route Handlers, generateMetadata). Cache bằng
 * Next.js `fetch` revalidate (60s) để tránh hammer backend.
 *
 * Fallback an toàn khi backend down → app vẫn render (degraded mode).
 */

import type { PublicConfig } from './public-config';

function apiBase(): string {
  const base =
    process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
    `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '3000'}`;
  return `${base}/api`.replace(/\/+$/, '');
}

const FALLBACK_CONFIG: PublicConfig = {
  tenant: { id: '', slug: 'default', name: 'sQUIZ SFB' },
  general: {
    siteName: 'sQUIZ SFB',
    slogan: '',
    contactEmail: '',
    hotline: '',
    timezone: 'Asia/Ho_Chi_Minh',
    locale: 'vi',
    footerText: '© 2026 sQUIZ SFB',
  },
  branding: { logoUrl: null, logoCompactUrl: null, faviconUrl: null, brandColor: '#1d8fcf' },
  seo: {
    defaultTitle: 'sQUIZ SFB — Ôn luyện',
    titleTemplate: '%page% — %site%',
    defaultDescription: 'Hệ thống ôn luyện & luyện thi',
    defaultOgImage: null,
    robots: 'index,follow',
    googleAnalyticsId: '',
    jsonLdOrganization: null,
  },
  maintenance: { enabled: false, message: '', allowAdmin: true },
  themes: [],
  header: {
    logoDesktopUrl: null,
    logoMobileUrl: null,
    showSearch: true,
    showLanguage: false,
    ctaLabel: 'Bắt đầu học',
    ctaHref: '/learn',
    stickyOnScroll: true,
    transparentTop: false,
  },
  footer: {
    copyrightText: '© 2026 sQUIZ SFB. All rights reserved.',
    showNewsletter: false,
    columns: [],
    socials: [],
  },
  auth: {
    heroTitle: 'Chào mừng trở lại',
    heroSubtitle: 'Đăng nhập để tiếp tục hành trình học tập của bạn.',
    heroBgImageUrl: null,
    heroBgOverlay: 0.45,
    heroBgColor: '#0f172a',
    showSocialLogin: false,
    termsHref: '/terms',
    privacyHref: '/privacy',
  },
};

export async function getServerPublicConfig(): Promise<PublicConfig> {
  try {
    const res = await fetch(`${apiBase()}/public/config`, {
      next: { revalidate: 60, tags: ['public-config'] },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as PublicConfig;
  } catch {
    return FALLBACK_CONFIG;
  }
}

export type SeoMeta = {
  title?: string | null;
  description?: string | null;
  ogImage?: string | null;
  robots?: string | null;
  jsonLd?: unknown;
  customHead?: string | null;
};

/** Lookup SEO override theo path. Trả null nếu không có override. */
export async function getServerSeoOverride(path: string): Promise<SeoMeta | null> {
  try {
    const url = `${apiBase()}/public/seo?path=${encodeURIComponent(path)}`;
    const res = await fetch(url, { next: { revalidate: 60, tags: ['seo-overrides'] } });
    if (!res.ok) return null;
    const data = (await res.json()) as SeoMeta;
    return data;
  } catch {
    return null;
  }
}

/**
 * Build Next.js Metadata từ config + override.
 *
 * @param pageTitle Tên trang (vd "Hồ sơ", "Đề thi"). Sẽ chèn vào title template.
 * @param pageDescription Description cho trang.
 * @param path URL path để lookup SEO override (vd "/learn/profile").
 */
import type { Metadata } from 'next';

export async function buildPageMetadata(args: {
  pageTitle?: string;
  pageDescription?: string;
  path?: string;
}): Promise<Metadata> {
  const config = await getServerPublicConfig();
  const override = args.path ? await getServerSeoOverride(args.path) : null;

  const titleTemplate = config.seo.titleTemplate || '%page% — %site%';
  const siteName = config.general.siteName || 'sQUIZ SFB';

  const overrideTitle = override?.title || null;
  const computedTitle =
    overrideTitle ||
    (args.pageTitle
      ? titleTemplate.replace('%page%', args.pageTitle).replace('%site%', siteName)
      : config.seo.defaultTitle || siteName);

  const description =
    override?.description || args.pageDescription || config.seo.defaultDescription;

  const ogImage = override?.ogImage || config.seo.defaultOgImage;
  const robots = override?.robots || config.seo.robots || 'index,follow';
  const favicon = config.branding.faviconUrl;

  const meta: Metadata = {
    title: computedTitle,
    description,
    robots,
    openGraph: {
      title: computedTitle,
      description: description ?? undefined,
      siteName,
      images: ogImage ? [{ url: ogImage }] : undefined,
      locale: config.general.locale === 'en' ? 'en_US' : 'vi_VN',
      type: 'website',
    },
  };
  if (favicon) {
    meta.icons = { icon: favicon };
  }
  return meta;
}
