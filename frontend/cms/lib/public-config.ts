/**
 * Public system config fetcher.
 *
 * Bridges the website to /api/public/config (no auth) which returns:
 *   { tenant, general, branding, seo, maintenance, themes }
 *
 * - Browser-side cached in module memory (TTL 60s) to avoid refetching on
 *   every component render
 * - Falls back to hardcoded defaults if the API is unreachable
 * - Themes from the API are merged on top of hardcoded fallbacks: custom
 *   themes appended; built-ins overridden if admin tweaked label/gradient
 */
'use client';

import { useEffect, useState } from 'react';
import { THEME_PRESETS, type ThemePreset } from './exam-theme-presets';

export type FooterColumn = {
  title: string;
  links: { label: string; href: string; iconKey?: string }[];
};

export type SocialLink = {
  platform: 'facebook' | 'youtube' | 'zalo' | 'twitter' | 'instagram' | 'tiktok' | string;
  url: string;
};

export type PublicConfig = {
  tenant: { id: string; slug: string; name: string };
  general: {
    siteName: string;
    slogan: string;
    contactEmail: string;
    hotline: string;
    timezone: string;
    locale: string;
    footerText: string;
  };
  branding: {
    logoUrl: string | null;
    logoCompactUrl: string | null;
    faviconUrl: string | null;
    brandColor: string;
  };
  seo: {
    defaultTitle: string;
    titleTemplate: string;
    defaultDescription: string;
    defaultOgImage: string | null;
    robots: string;
    googleAnalyticsId: string;
    jsonLdOrganization: unknown;
  };
  maintenance: {
    enabled: boolean;
    message: string;
    allowAdmin: boolean;
  };
  themes: ThemePreset[];
  header: {
    logoDesktopUrl: string | null;
    logoMobileUrl: string | null;
    showSearch: boolean;
    showLanguage: boolean;
    ctaLabel: string;
    ctaHref: string;
    stickyOnScroll: boolean;
    transparentTop: boolean;
  };
  footer: {
    copyrightText: string;
    showNewsletter: boolean;
    columns: FooterColumn[];
    socials: SocialLink[];
  };
  auth: {
    heroTitle: string;
    heroSubtitle: string;
    heroBgImageUrl: string | null;
    heroBgOverlay: number;
    heroBgColor: string;
    showSocialLogin: boolean;
    termsHref: string;
    privacyHref: string;
  };
  /**
   * Nhãn 3 tầng phân loại câu hỏi. Đặt tên theo nghiệp vụ của từng deployment
   * (bảo hiểm: Lĩnh vực / Nghiệp vụ / Loại hình) mà không phải sửa code.
   */
  taxonomy: TaxonomyLabels;
};

export type TaxonomyLabels = {
  tier1Label: string;
  tier2Label: string;
  tier3Label: string;
};

export const DEFAULT_TAXONOMY_LABELS: TaxonomyLabels = {
  tier1Label: 'Lĩnh vực',
  tier2Label: 'Môn học',
  tier3Label: 'Chương',
};

let cache: { at: number; data: PublicConfig } | null = null;
const TTL_MS = 60 * 1000;

function apiBase(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.origin.replace(/\/+$/, '')}/api`;
  }
  const base =
    process.env.API_INTERNAL_BASE?.replace(/\/+$/, '') ||
    `http://127.0.0.1:${process.env.API_INTERNAL_PORT || '3000'}`;
  return `${base}/api`.replace(/\/+$/, '');
}

/** Fetch public config với in-memory cache TTL 60s. Server-safe. */
export async function fetchPublicConfig(force = false): Promise<PublicConfig> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.data;
  try {
    const res = await fetch(`${apiBase()}/public/config`, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as PublicConfig;
    cache = { at: Date.now(), data };
    return data;
  } catch {
    // Fallback shape — keeps app rendering when backend down
    return {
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
        defaultTitle: 'sQUIZ SFB',
        titleTemplate: '%page% — %site%',
        defaultDescription: '',
        defaultOgImage: null,
        robots: 'index,follow',
        googleAnalyticsId: '',
        jsonLdOrganization: null,
      },
      maintenance: { enabled: false, message: '', allowAdmin: true },
      themes: THEME_PRESETS,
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
      taxonomy: { ...DEFAULT_TAXONOMY_LABELS },
    };
  }
}

/**
 * Merge themes from API with hardcoded fallback. API themes take precedence;
 * any hardcoded built-in not returned by the API still appears (defensive).
 */
export function mergeThemes(apiThemes: ThemePreset[] | undefined): ThemePreset[] {
  if (!apiThemes || apiThemes.length === 0) return THEME_PRESETS;
  const map = new Map<string, ThemePreset>();
  for (const t of THEME_PRESETS) map.set(t.key, t);
  for (const t of apiThemes) map.set(t.key, t);
  return Array.from(map.values());
}

/**
 * React hook — load themes lazily on the client. SSR returns hardcoded
 * defaults to avoid Suspense/hydration mismatch; client refetches once mounted.
 */
export function useExamThemes(): { themes: ThemePreset[]; loading: boolean } {
  const [themes, setThemes] = useState<ThemePreset[]>(THEME_PRESETS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchPublicConfig()
      .then((cfg) => {
        if (!cancelled) {
          setThemes(mergeThemes(cfg.themes));
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { themes, loading };
}

/**
 * Site config hook — full PublicConfig (general/branding/seo/maintenance).
 * Components dùng để render logo, brand color, site name v.v. dynamic.
 *
 * SSR-safe: trả về fallback shape ngay lập tức, refetch sau khi mount.
 */
/**
 * Nhãn 3 tầng phân loại — dùng ở mọi chỗ hiển thị "Môn học"/"Chương" trong CMS.
 *
 * Trả nhãn mặc định ngay lần render đầu (tránh nháy chữ), rồi thay bằng nhãn
 * admin cấu hình sau khi fetch xong. Không có cấu hình → giữ tên mặc định, nên
 * các deployment khác không bị đổi chữ ngoài ý muốn.
 */
export function useTaxonomyLabels(): TaxonomyLabels {
  const [labels, setLabels] = useState<TaxonomyLabels>(DEFAULT_TAXONOMY_LABELS);

  useEffect(() => {
    let cancelled = false;
    fetchPublicConfig()
      .then((cfg) => {
        if (!cancelled && cfg.taxonomy) {
          setLabels({ ...DEFAULT_TAXONOMY_LABELS, ...cfg.taxonomy });
        }
      })
      .catch(() => {
        /* giữ nhãn mặc định */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return labels;
}

export function useSiteConfig(): { config: PublicConfig | null; loading: boolean } {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchPublicConfig()
      .then((cfg) => {
        if (!cancelled) {
          setConfig(cfg);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { config, loading };
}
