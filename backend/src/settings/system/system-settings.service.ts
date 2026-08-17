import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogService } from '../../common/services/audit-log.service';
import { getCurrentTenantId } from '../../common/utils/tenant.util';

const SUPPORTED_CATEGORIES = [
  'general', 'branding', 'seo', 'maintenance', 'misc',
  'header', 'footer', 'auth',
  // Nhãn hiển thị 3 tầng phân loại câu hỏi. Mỗi deployment tự đặt tên theo
  // nghiệp vụ của mình (khối bảo hiểm: Lĩnh vực / Nghiệp vụ / Loại hình;
  // khối đào tạo chung: Lĩnh vực / Môn học / Chương). Đổi tên gọi KHÔNG cần
  // sửa code — đúng yêu cầu "bổ sung sau này không phải sửa cấu trúc".
  'taxonomy',
] as const;
export type SystemSettingCategory = (typeof SUPPORTED_CATEGORIES)[number];

/**
 * Convention: full key trong DB = `${category}.${shortKeyCamelCase}`.
 * Legacy seed dùng snake_case → cần tự động convert khi đọc.
 *
 * `snake_case` → `camelCase` (vd "site_name" → "siteName").
 */
function snakeToCamel(s: string): string {
  return s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
}

/**
 * SystemSettingsService — KV store cho cấu hình "phẳng" theo category.
 *
 * Key dạng `<category>.<shortKey>` — vd "general.site_name", "branding.logo_url".
 * Value JSON tự do (string/number/object).
 */
@Injectable()
export class SystemSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  /**
   * Trả flat object cho 1 category, **với short key camelCase**.
   * Vd category=general → `{ siteName, slogan, contactEmail, ... }`.
   *
   * Strip prefix `${category}.` rồi convert snake_case (legacy seed) → camelCase.
   * Frontend dashboard form đọc trực tiếp `data.siteName` không cần biết DB layout.
   */
  async findByCategory(category: string): Promise<Record<string, unknown>> {
    const tenantId = getCurrentTenantId();
    const rows = await this.prisma.systemSetting.findMany({
      where: { tenantId, category },
      orderBy: { key: 'asc' },
    });
    const prefix = `${category}.`;
    const out: Record<string, unknown> = {};
    for (const r of rows) {
      const short = r.key.startsWith(prefix) ? r.key.slice(prefix.length) : r.key;
      const camel = snakeToCamel(short);
      out[camel] = r.value as unknown;
    }
    return out;
  }

  async getByKey(key: string) {
    const tenantId = getCurrentTenantId();
    return this.prisma.systemSetting.findUnique({
      where: { tenantId_key: { tenantId, key } },
    });
  }

  /** Tất cả setting cho tenant, group theo category. Short key camelCase. */
  async getAll(): Promise<Record<string, Record<string, unknown>>> {
    const tenantId = getCurrentTenantId();
    const rows = await this.prisma.systemSetting.findMany({
      where: { tenantId },
      orderBy: [{ category: 'asc' }, { key: 'asc' }],
    });
    const out: Record<string, Record<string, unknown>> = {};
    for (const r of rows) {
      if (!out[r.category]) out[r.category] = {};
      const prefix = `${r.category}.`;
      const short = r.key.startsWith(prefix) ? r.key.slice(prefix.length) : r.key;
      const camel = snakeToCamel(short);
      out[r.category][camel] = r.value as unknown;
    }
    return out;
  }

  /**
   * Bulk upsert KV cho 1 category. Snapshot before/after rồi audit log.
   * `kv` map shortKey -> value; key đầy đủ sẽ là `${category}.${shortKey}`.
   */
  async bulkUpsert(
    category: string,
    kv: Record<string, unknown>,
    userId: string,
    endpoint: string,
  ): Promise<{ ok: true; updated: number }> {
    const tenantId = getCurrentTenantId();
    const entries = Object.entries(kv ?? {});
    if (!entries.length) return { ok: true, updated: 0 };

    const fullKeys = entries.map(([k]) => `${category}.${k}`);
    const beforeRows = await this.prisma.systemSetting.findMany({
      where: { tenantId, key: { in: fullKeys } },
    });
    const before: Record<string, unknown> = {};
    for (const r of beforeRows) before[r.key] = r.value as unknown;

    const after: Record<string, unknown> = {};
    await this.prisma.$transaction(async (tx) => {
      for (const [shortKey, value] of entries) {
        const fullKey = `${category}.${shortKey}`;
        const json = (value ?? null) as Prisma.InputJsonValue;
        await tx.systemSetting.upsert({
          where: { tenantId_key: { tenantId, key: fullKey } },
          create: {
            tenantId,
            key: fullKey,
            value: json,
            category,
            updatedBy: userId,
          },
          update: {
            value: json,
            category,
            updatedBy: userId,
          },
        });
        after[fullKey] = value;
      }
    });

    await this.audit.log({
      userId,
      action: `settings.${category}.update`,
      endpoint,
      payload: { before, after },
    });

    return { ok: true, updated: entries.length };
  }
}
