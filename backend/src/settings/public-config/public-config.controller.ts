import { Body, Controller, Get, Header, Param, Post, Query } from '@nestjs/common';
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
    const [tenant, general, branding, seo, maintenance, themes, header, footer, auth, taxonomy] =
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
        this.settings.findByCategory('taxonomy'),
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
      // Nhãn 3 tầng phân loại. Chưa cấu hình → giữ nguyên tên mặc định, nên
      // các deployment cũ không đổi gì. Khối bảo hiểm set thành
      // Lĩnh vực / Nghiệp vụ / Loại hình.
      taxonomy: {
        tier1Label: 'Lĩnh vực',
        tier2Label: 'Môn học',
        tier3Label: 'Chương',
        ...pickShape(taxonomy, 'taxonomy', ['tier1Label', 'tier2Label', 'tier3Label']),
      },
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

  // ── Landing page (trang chủ công khai) ────────────────────────────────────

  @Get('landing')
  @Header('Cache-Control', 'public, max-age=60')
  @ApiOperation({ summary: 'Nội dung trang chủ công khai (no auth) — admin sửa trong Settings → Trang chủ.' })
  async getLanding() {
    const s = await this.settings.findByCategory('landing');
    const get = (k: string, def: unknown) => (s[k] !== undefined && s[k] !== null ? s[k] : def);
    return {
      hero: get('hero', {
        eyebrow: 'Nền tảng ôn luyện & thi trực tuyến',
        title: 'Luyện thi thông minh hơn với sQUIZ',
        subtitle:
          'Ngân hàng câu hỏi đa lĩnh vực, thi thử có chấm điểm tự động & AI chấm tự luận, theo dõi tiến độ rõ ràng.',
        primaryCtaLabel: 'Bắt đầu miễn phí',
        primaryCtaHref: '/login',
        secondaryCtaLabel: 'Thử sức ngay',
        secondaryCtaHref: '#thu-suc',
      }),
      features: get('features', [
        { icon: 'book', title: 'Ôn luyện theo môn', desc: 'Hàng nghìn câu hỏi phân theo danh mục, môn học, chương.' },
        { icon: 'clock', title: 'Thi thử có thời gian', desc: 'Mô phỏng kỳ thi thật, chấm điểm tức thì.' },
        { icon: 'robot', title: 'AI chấm tự luận', desc: 'Chấm tự luận theo rubric, phản hồi chi tiết.' },
        { icon: 'chart', title: 'Theo dõi tiến độ', desc: 'Thống kê điểm, chủ đề yếu, lộ trình cải thiện.' },
      ]),
      plans: get('plans', [
        { name: 'Miễn phí', price: '0đ', period: '', highlighted: false, features: ['Ôn luyện cơ bản', 'Một số đề thi thử', 'Theo dõi điểm'], ctaLabel: 'Đăng ký', ctaHref: '/login' },
        { name: 'Pro', price: '99.000đ', period: '/tháng', highlighted: true, features: ['Toàn bộ ngân hàng câu hỏi', 'Thi thử không giới hạn', 'AI chấm tự luận', 'Phân tích chi tiết'], ctaLabel: 'Chọn gói Pro', ctaHref: '/login' },
        { name: 'Premium', price: 'Liên hệ', period: '', highlighted: false, features: ['Tất cả tính năng Pro', 'Lộ trình theo lớp', 'Hỗ trợ ưu tiên'], ctaLabel: 'Liên hệ', ctaHref: '/login' },
      ]),
      howItWorks: get('howItWorks', [
        { title: 'Tạo tài khoản', desc: 'Đăng ký miễn phí trong 30 giây, chọn lĩnh vực bạn quan tâm.' },
        { title: 'Ôn luyện & thi thử', desc: 'Làm bài theo môn/chương, thi thử có chấm điểm tự động & AI.' },
        { title: 'Theo dõi & tiến bộ', desc: 'Xem điểm, chủ đề yếu và lộ trình cải thiện rõ ràng.' },
      ]),
      testimonials: get('testimonials', [
        { name: 'Nguyễn Minh', role: 'Ôn thi chứng chỉ CNTT', quote: 'Ngân hàng câu hỏi rất sát đề, AI chấm tự luận phản hồi chi tiết giúp mình biết sai ở đâu.' },
        { name: 'Trần Thu Hà', role: 'Học viên Pháp luật', quote: 'Giao diện dễ dùng, thi thử có thời gian như thật. Mình tự tin hơn hẳn trước kỳ thi.' },
        { name: 'Lê Quốc', role: 'Ôn thi Bảo hiểm', quote: 'Theo dõi tiến độ trực quan, biết ngay chủ đề nào còn yếu để tập trung luyện.' },
      ]),
      faq: get('faq', [
        { q: 'sQUIZ có miễn phí không?', a: 'Có. Bạn bắt đầu miễn phí với phần ôn luyện cơ bản và một số đề thi thử, nâng cấp khi cần.' },
        { q: 'AI chấm tự luận hoạt động thế nào?', a: 'AI chấm theo rubric (đáp án mẫu/tiêu chí) do giáo viên thiết lập, trả điểm gợi ý + nhận xét chi tiết.' },
        { q: 'Tôi có cần cài đặt gì không?', a: 'Không. sQUIZ chạy trực tiếp trên trình duyệt, cả máy tính lẫn điện thoại.' },
        { q: 'Dữ liệu học tập của tôi có riêng tư không?', a: 'Kết quả và tiến độ chỉ bạn (và giáo viên lớp của bạn) xem được.' },
      ]),
      sections: get('sections', { stats: true, sampleQuestion: true, features: true, howItWorks: true, testimonials: true, plans: true, faq: true }),
    };
  }

  @Get('stats')
  @Header('Cache-Control', 'public, max-age=600')
  @ApiOperation({ summary: 'Thống kê tổng hợp công khai (no auth) — quảng bá: số môn/đề/câu/lượt/học viên.' })
  async getStats() {
    const [subjects, exams, questions, attempts, students] = await this.prisma.$transaction([
      this.prisma.subject.count({ where: { status: 'ACTIVE' } }),
      this.prisma.exam.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.question.count({ where: { lifecycleState: 'APPROVED' } }),
      this.prisma.examAttempt.count({ where: { isPreview: false } }),
      this.prisma.user.count({ where: { role: 'STUDENT' } }),
    ]);
    return { subjects, exams, questions, attempts, students };
  }

  @Get('sample-question')
  @Header('Cache-Control', 'public, max-age=120')
  @ApiOperation({ summary: '1 câu trắc nghiệm APPROVED ngẫu nhiên để khách thử sức (KHÔNG kèm đáp án).' })
  async getSampleQuestion() {
    const total = await this.prisma.question.count({
      where: { lifecycleState: 'APPROVED', type: 'SINGLE_CHOICE' },
    });
    if (total === 0) return null;
    const skip = total > 1 ? Math.floor(Math.random() * total) : 0;
    const q = await this.prisma.question.findFirst({
      where: { lifecycleState: 'APPROVED', type: 'SINGLE_CHOICE' },
      select: { id: true, content: true, options: true, chapter: { select: { subject: { select: { name: true } } } } },
      skip,
    });
    if (!q) return null;
    return {
      id: q.id,
      content: q.content,
      options: q.options, // [{id,text}] — KHÔNG trả correctAnswer
      subjectName: q.chapter?.subject?.name ?? null,
    };
  }

  @Post('sample-question/:id/check')
  @ApiOperation({ summary: 'Chấm câu thử sức phía server (chống lộ đáp án trong DOM). Body: { answer }.' })
  async checkSampleQuestion(@Param('id') id: string, @Body() body: { answer?: string }) {
    const q = await this.prisma.question.findFirst({
      where: { id, lifecycleState: 'APPROVED' },
      select: { correctAnswer: true, explanation: true },
    });
    if (!q) return { correct: false, correctAnswer: null, explanation: null, notFound: true };
    const correctAnswer = q.correctAnswer as unknown;
    const correct = body?.answer != null && JSON.stringify(correctAnswer) === JSON.stringify(body.answer);
    return { correct, correctAnswer, explanation: q.explanation ?? null };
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
