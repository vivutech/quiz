import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { getCurrentTenantId } from '../../common/utils/tenant.util';
import { sanitizeHeadHtml } from '../../common/utils/sanitize-rich-html.util';
import { CreateSeoOverrideDto } from './dto/create-seo-override.dto';
import { UpdateSeoOverrideDto } from './dto/update-seo-override.dto';

/**
 * SeoOverridesService — quản lý override metadata SEO theo path.
 *
 * Match exact theo `pathPattern`. Wildcard chưa hỗ trợ ở MVP, có thể thêm
 * sau bằng glob/regex matching trong findByPath.
 */
@Injectable()
export class SeoOverridesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  findAll() {
    const tenantId = getCurrentTenantId();
    return this.prisma.seoOverride.findMany({
      where: { tenantId },
      orderBy: { pathPattern: 'asc' },
    });
  }

  async findOne(id: string) {
    const tenantId = getCurrentTenantId();
    const o = await this.prisma.seoOverride.findFirst({ where: { id, tenantId } });
    if (!o) throw new NotFoundException('SEO override không tồn tại');
    return o;
  }

  async findByPath(path: string) {
    if (!path) return null;
    const tenantId = getCurrentTenantId();
    return this.prisma.seoOverride.findUnique({
      where: { tenantId_pathPattern: { tenantId, pathPattern: path } },
    });
  }

  async create(dto: CreateSeoOverrideDto, userId: string, endpoint: string) {
    const tenantId = getCurrentTenantId();
    const existed = await this.prisma.seoOverride.findUnique({
      where: { tenantId_pathPattern: { tenantId, pathPattern: dto.pathPattern } },
    });
    if (existed) {
      throw new ConflictException(`Đã có override cho path "${dto.pathPattern}"`);
    }

    const created = await this.prisma.seoOverride.create({
      data: {
        tenantId,
        pathPattern: dto.pathPattern,
        title: dto.title ?? null,
        description: dto.description ?? null,
        ogImage: dto.ogImage ?? null,
        robots: dto.robots ?? null,
        jsonLd: (dto.jsonLd ?? Prisma.JsonNull) as Prisma.InputJsonValue,
        // vbsec M4: sanitize HTML chèn <head> (strip script/on*/js:) chống stored XSS.
        customHead: dto.customHead != null ? sanitizeHeadHtml(dto.customHead) : null,
        isActive: dto.isActive ?? true,
      },
    });

    await this.audit.log({
      userId,
      action: 'seo_overrides.create',
      endpoint,
      payload: { created },
    });

    return created;
  }

  async update(id: string, dto: UpdateSeoOverrideDto, userId: string, endpoint: string) {
    const before = await this.findOne(id);

    const data: Prisma.SeoOverrideUpdateInput = {
      ...(dto.pathPattern !== undefined ? { pathPattern: dto.pathPattern } : {}),
      ...(dto.title !== undefined ? { title: dto.title } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.ogImage !== undefined ? { ogImage: dto.ogImage } : {}),
      ...(dto.robots !== undefined ? { robots: dto.robots } : {}),
      ...(dto.jsonLd !== undefined
        ? { jsonLd: (dto.jsonLd ?? Prisma.JsonNull) as Prisma.InputJsonValue }
        : {}),
      ...(dto.customHead !== undefined
        ? { customHead: dto.customHead != null ? sanitizeHeadHtml(dto.customHead) : null }
        : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    };

    const after = await this.prisma.seoOverride.update({ where: { id }, data });

    await this.audit.log({
      userId,
      action: 'seo_overrides.update',
      endpoint,
      payload: { before, after },
    });

    return after;
  }

  async remove(id: string, userId: string, endpoint: string) {
    await this.findOne(id);
    const deleted = await this.prisma.seoOverride.delete({ where: { id } });
    await this.audit.log({
      userId,
      action: 'seo_overrides.delete',
      endpoint,
      payload: { deleted },
    });
    return { ok: true };
  }
}
