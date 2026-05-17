import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { getCurrentTenantId } from '../../common/utils/tenant.util';
import { SystemSettingsService } from '../system/system-settings.service';
import { ExamThemesService } from '../exam-themes/exam-themes.service';
import { SeoOverridesService } from '../seo-overrides/seo-overrides.service';
import { NavMenusService } from '../nav-menus/nav-menus.service';

/**
 * PublicConfigController — endpoint không cần auth, trả config gói gọn
 * cho frontend khởi tạo (logo, brand color, theme list, maintenance flag…).
 *
 * Cache 60s ở edge/CDN qua header Cache-Control.
 */
@ApiTags('public-config')
@Controller('public')
export class PublicConfigController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SystemSettingsService,
    private readonly themes: ExamThemesService,
    private readonly seoOverrides: SeoOverridesService,
    private readonly navMenus: NavMenusService,
  ) {}

  @Get('config')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Bundled public config (no auth)' })
  async getConfig() {
    const tenantId = getCurrentTenantId();
    const [tenant, general, branding, seo, maintenance, themes, header, footer, auth] =
      await Promise.all([
        this.prisma.tenant.findUnique({
          where: { id: tenantId },
          select: { id: true, slug: true, name: true },
        }),
        this.settings.findByCategory('general'),
        this.settings.findByCategory('branding'),
        this.settings.findByCategory('seo'),
        this.settings.findByCategory('maintenance'),
        this.themes.findAll(true),
        this.settings.findByCategory('header'),
        this.settings.findByCategory('footer'),
        this.settings.findByCategory('auth'),
      ]);

    return {
      tenant: tenant ?? { id: tenantId, slug: 'default', name: 'Default' },
      general: pickShape(general, 'general', [
        'siteName',
        'slogan',
        'contactEmail',
        'hotline',
        'timezone',
        'locale',
        'footerText',
      ]),
      branding: pickShape(branding, 'branding', [
        'logoUrl',
        'logoCompactUrl',
        'faviconUrl',
        'brandColor',
      ]),
      seo: pickShape(seo, 'seo', [
        'defaultTitle',
        'titleTemplate',
        'defaultDescription',
        'defaultOgImage',
        'robots',
        'googleAnalyticsId',
        'jsonLdOrganization',
      ]),
      maintenance: pickShape(maintenance, 'maintenance', ['enabled', 'message', 'allowAdmin']),
      themes,
      header: pickShape(header, 'header', [
        'logoDesktopUrl',
        'logoMobileUrl',
        'showSearch',
        'showLanguage',
        'ctaLabel',
        'ctaHref',
        'stickyOnScroll',
        'transparentTop',
      ]),
      footer: pickShape(footer, 'footer', [
        'copyrightText',
        'showNewsletter',
        'columns',
        'socials',
      ]),
      auth: pickShape(auth, 'auth', [
        'heroTitle',
        'heroSubtitle',
        'heroBgImageUrl',
        'heroBgOverlay',
        'heroBgColor',
        'showSocialLogin',
        'termsHref',
        'privacyHref',
      ]),
    };
  }

  @Get('sitemap-data')
  @Header('Cache-Control', 'public, max-age=300')
  @ApiOperation({
    summary:
      'Liệt kê các route public cho sitemap.xml (no auth): exam PUBLISHED + visibility=PUBLIC, course list public',
  })
  async getSitemapData() {
    // Chỉ exam PUBLISHED và visibility=PUBLIC mới được crawl + indexed.
    // COURSE-scoped exams cần auth → loại khỏi sitemap.
    // PRIVATE đương nhiên loại.
    const exams = await this.prisma.exam.findMany({
      where: {
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
      },
      select: { id: true, title: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 5000, // safety cap để không trả file XML khổng lồ
    });

    return {
      exams: exams.map((e) => ({
        id: e.id,
        title: e.title,
        updatedAt: e.updatedAt.toISOString(),
      })),
    };
  }

  @Get('seo')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'SEO meta cho 1 path (no auth). Override hoặc fallback default.' })
  async getSeoForPath(@Query('path') path?: string) {
    const fallback = await this.settings.findByCategory('seo');
    const def = pickShape(fallback, 'seo', [
      'defaultTitle',
      'titleTemplate',
      'defaultDescription',
      'defaultOgImage',
      'robots',
      'googleAnalyticsId',
      'jsonLdOrganization',
    ]) as Record<string, unknown>;

    const baseTitle = (def.defaultTitle as string | undefined) ?? null;
    const baseDescription = (def.defaultDescription as string | undefined) ?? null;
    const baseOg = (def.defaultOgImage as string | undefined) ?? null;
    const baseRobots = (def.robots as string | undefined) ?? null;
    const baseJsonLd = (def.jsonLdOrganization as unknown) ?? null;

    if (path) {
      const o = await this.seoOverrides.findByPath(path);
      if (o && o.isActive) {
        return {
          title: o.title ?? baseTitle,
          description: o.description ?? baseDescription,
          ogImage: o.ogImage ?? baseOg,
          robots: o.robots ?? baseRobots,
          jsonLd: o.jsonLd ?? baseJsonLd,
          customHead: o.customHead ?? null,
        };
      }
    }

    return {
      title: baseTitle,
      description: baseDescription,
      ogImage: baseOg,
      robots: baseRobots,
      jsonLd: baseJsonLd,
      customHead: null,
    };
  }

  @Get('nav-menus/:code')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({
    summary:
      'Nav menu tree theo code (no auth). Chỉ trả items isActive=true. Menu không tồn tại → trả empty (graceful fallback cho public consumer).',
  })
  async getNavMenu(@Param('code') code: string) {
    try {
      return await this.navMenus.getMenuTree(code, true);
    } catch {
      // B3+B4: Public endpoint không nên throw 404 cho missing menu —
      // FE consumer sẽ thấy error message scary. Empty shape lets FE
      // render với 0 items + fallback (hard-coded defaults).
      return { id: null, code, label: code, isActive: false, items: [] };
    }
  }
}

/**
 * Pick các field theo shape camelCase. `source` đã ở dạng camelCase (do
 * SystemSettingsService.findByCategory normalize trước khi trả về).
 * Giữ legacy fallback (full-key snake/camel) cho data cũ chưa migrate.
 */
function pickShape(
  source: Record<string, unknown>,
  category: string,
  shape: string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const camel of shape) {
    const snake = camelToSnake(camel);
    const value =
      source[camel] ??
      source[snake] ??
      source[`${category}.${snake}`] ??
      source[`${category}.${camel}`];
    if (value !== undefined) out[camel] = value;
  }
  return out;
}

function camelToSnake(s: string): string {
  return s.replace(/([A-Z])/g, '_$1').toLowerCase();
}
