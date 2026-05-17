-- ============================================================================
-- System Config Module — Phase 1 foundation.
--
-- Bảng mới:
--   tenants            (multi-tenant — single tenant default seeded)
--   system_settings    (KV store cấu hình system-wide; scoped theo tenant)
--   exam_themes        (preset giao diện màn làm bài; replace hardcode)
--   seo_overrides      (per-path SEO meta override)
--
-- Seed:
--   - 1 default tenant
--   - 8 built-in exam themes (migrate từ frontend/website/lib/exam-theme-presets.ts)
--   - default rows cho system_settings: general / branding / seo / maintenance
-- ============================================================================

-- ── 1. Tenants ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "tenants" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug"        VARCHAR(60)  NOT NULL UNIQUE,
  "name"        VARCHAR(255) NOT NULL,
  "description" TEXT,
  "is_active"   BOOLEAN      NOT NULL DEFAULT true,
  "created_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now()
);

-- Seed default tenant — id cố định để application/seed reference được
INSERT INTO "tenants" ("id", "slug", "name", "description")
VALUES (
  '00000000-0000-0000-0000-000000000001',
  'default',
  'Default Tenant',
  'Tenant mặc định dùng khi hệ thống chạy single-tenant.'
)
ON CONFLICT ("slug") DO NOTHING;

-- ── 2. system_settings ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "system_settings" (
  "id"         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"  UUID         NOT NULL,
  "key"        VARCHAR(120) NOT NULL,
  "value"      JSONB        NOT NULL,
  "category"   VARCHAR(40)  NOT NULL,
  "updated_by" UUID,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

  CONSTRAINT "system_settings_tenant_key_unique" UNIQUE ("tenant_id", "key"),
  CONSTRAINT "system_settings_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "system_settings_tenant_category_idx"
  ON "system_settings" ("tenant_id", "category");

-- Seed default settings cho default tenant
INSERT INTO "system_settings" ("tenant_id", "key", "value", "category") VALUES
  -- general
  ('00000000-0000-0000-0000-000000000001', 'general.site_name',     '"sQUIZ SFB"',                 'general'),
  ('00000000-0000-0000-0000-000000000001', 'general.slogan',        '"Nền tảng thi & ôn luyện trực tuyến"', 'general'),
  ('00000000-0000-0000-0000-000000000001', 'general.contact_email', '"contact@example.com"',       'general'),
  ('00000000-0000-0000-0000-000000000001', 'general.hotline',       '""',                          'general'),
  ('00000000-0000-0000-0000-000000000001', 'general.timezone',      '"Asia/Ho_Chi_Minh"',          'general'),
  ('00000000-0000-0000-0000-000000000001', 'general.locale',        '"vi"',                        'general'),
  ('00000000-0000-0000-0000-000000000001', 'general.footer_text',   '"© 2026 sQUIZ SFB"',          'general'),
  -- branding
  ('00000000-0000-0000-0000-000000000001', 'branding.logo_url',           'null',          'branding'),
  ('00000000-0000-0000-0000-000000000001', 'branding.logo_compact_url',   'null',          'branding'),
  ('00000000-0000-0000-0000-000000000001', 'branding.favicon_url',        'null',          'branding'),
  ('00000000-0000-0000-0000-000000000001', 'branding.brand_color',        '"#1d8fcf"',     'branding'),
  -- seo
  ('00000000-0000-0000-0000-000000000001', 'seo.default_title',           '"sQUIZ SFB — Nền tảng thi & ôn luyện"', 'seo'),
  ('00000000-0000-0000-0000-000000000001', 'seo.title_template',          '"%page% — %site%"', 'seo'),
  ('00000000-0000-0000-0000-000000000001', 'seo.default_description',     '"Nền tảng thi và ôn luyện trực tuyến cho học viên và doanh nghiệp."', 'seo'),
  ('00000000-0000-0000-0000-000000000001', 'seo.default_og_image',        'null',          'seo'),
  ('00000000-0000-0000-0000-000000000001', 'seo.robots',                  '"index,follow"','seo'),
  ('00000000-0000-0000-0000-000000000001', 'seo.sitemap_enabled',         'true',          'seo'),
  ('00000000-0000-0000-0000-000000000001', 'seo.google_analytics_id',     '""',            'seo'),
  ('00000000-0000-0000-0000-000000000001', 'seo.json_ld_organization',    '{"@context":"https://schema.org","@type":"Organization","name":"sQUIZ SFB"}', 'seo'),
  -- maintenance
  ('00000000-0000-0000-0000-000000000001', 'maintenance.enabled',         'false',         'maintenance'),
  ('00000000-0000-0000-0000-000000000001', 'maintenance.message',         '"Hệ thống đang bảo trì. Vui lòng quay lại sau ít phút."', 'maintenance'),
  ('00000000-0000-0000-0000-000000000001', 'maintenance.allow_admin',     'true',          'maintenance')
ON CONFLICT ("tenant_id", "key") DO NOTHING;

-- ── 3. exam_themes ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "exam_themes" (
  "id"            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"     UUID         NOT NULL,
  "key"           VARCHAR(40)  NOT NULL,
  "label"         VARCHAR(120) NOT NULL,
  "description"   TEXT,
  "gradient"      TEXT         NOT NULL,
  "accent_color"  VARCHAR(20)  NOT NULL,
  "preview_color" VARCHAR(20)  NOT NULL,
  "is_built_in"   BOOLEAN      NOT NULL DEFAULT false,
  "is_active"     BOOLEAN      NOT NULL DEFAULT true,
  "sort_order"    INTEGER      NOT NULL DEFAULT 0,
  "created_by"    UUID,
  "created_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

  CONSTRAINT "exam_themes_tenant_key_unique" UNIQUE ("tenant_id", "key"),
  CONSTRAINT "exam_themes_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "exam_themes_tenant_active_sort_idx"
  ON "exam_themes" ("tenant_id", "is_active", "sort_order");

-- Seed 8 built-in themes
INSERT INTO "exam_themes"
  ("tenant_id", "key", "label", "description", "gradient", "accent_color", "preview_color", "is_built_in", "sort_order")
VALUES
  ('00000000-0000-0000-0000-000000000001', 'slate',   'Slate (mặc định)',  'Trung tính, dễ chịu cho mọi loại đề',                  'linear-gradient(145deg,#1e293b 0%,#334155 55%,#475569 100%)', '#64748b', '#334155', true, 1),
  ('00000000-0000-0000-0000-000000000001', 'ocean',   'Ocean',             'Xanh biển — phù hợp với đề tài chính, công nghệ',        'linear-gradient(145deg,#0c4a6e 0%,#0369a1 55%,#0284c7 100%)', '#0284c7', '#0369a1', true, 2),
  ('00000000-0000-0000-0000-000000000001', 'forest',  'Forest',            'Xanh lá — phù hợp với đề y tế, môi trường',              'linear-gradient(145deg,#14532d 0%,#15803d 55%,#16a34a 100%)', '#16a34a', '#15803d', true, 3),
  ('00000000-0000-0000-0000-000000000001', 'sunset',  'Sunset',            'Cam ấm — phù hợp với đề kỹ năng mềm, sáng tạo',          'linear-gradient(145deg,#7c2d12 0%,#c2410c 55%,#ea580c 100%)', '#ea580c', '#c2410c', true, 4),
  ('00000000-0000-0000-0000-000000000001', 'royal',   'Royal',             'Tím royal — phù hợp với cuộc thi, đề chuyên môn',        'linear-gradient(145deg,#4c1d95 0%,#6d28d9 55%,#7c3aed 100%)', '#7c3aed', '#6d28d9', true, 5),
  ('00000000-0000-0000-0000-000000000001', 'ruby',    'Ruby',              'Đỏ ruby — phù hợp với đề pháp luật, an toàn',            'linear-gradient(145deg,#7f1d1d 0%,#b91c1c 55%,#dc2626 100%)', '#dc2626', '#b91c1c', true, 6),
  ('00000000-0000-0000-0000-000000000001', 'emerald', 'Emerald',           'Ngọc lục bảo — phù hợp với đề bảo hiểm, đầu tư',         'linear-gradient(145deg,#064e3b 0%,#047857 55%,#059669 100%)', '#059669', '#047857', true, 7),
  ('00000000-0000-0000-0000-000000000001', 'mono',    'Monochrome',        'Đen trắng — tập trung tối đa, không phân tâm',           'linear-gradient(145deg,#0f172a 0%,#1e293b 55%,#334155 100%)', '#475569', '#1e293b', true, 8)
ON CONFLICT ("tenant_id", "key") DO NOTHING;

-- ── 4. seo_overrides ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "seo_overrides" (
  "id"           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id"    UUID         NOT NULL,
  "path_pattern" VARCHAR(255) NOT NULL,
  "title"        VARCHAR(255),
  "description"  TEXT,
  "og_image"     VARCHAR(500),
  "robots"       VARCHAR(80),
  "json_ld"      JSONB,
  "custom_head"  TEXT,
  "is_active"    BOOLEAN      NOT NULL DEFAULT true,
  "created_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at"   TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

  CONSTRAINT "seo_overrides_tenant_path_unique" UNIQUE ("tenant_id", "path_pattern"),
  CONSTRAINT "seo_overrides_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "seo_overrides_tenant_active_idx"
  ON "seo_overrides" ("tenant_id", "is_active");

-- ── 5. system_logs.payload — audit log payload (before/after diff JSON) ────
ALTER TABLE "system_logs" ADD COLUMN IF NOT EXISTS "payload" JSONB;

-- ── 6. RBAC seed: thêm settings:* permissions ──────────────────────────────
DO $$
DECLARE
  admin_role_id UUID;
  perm_read_id  UUID;
  perm_write_id UUID;
  perm_del_id   UUID;
BEGIN
  -- Tạo permissions nếu chưa có
  INSERT INTO "permissions" ("id", "key", "name", "description")
  VALUES
    (gen_random_uuid(), 'settings:read',   'Xem cấu hình hệ thống',   'Đọc tất cả setting (general/branding/seo/themes/maintenance)'),
    (gen_random_uuid(), 'settings:write',  'Sửa cấu hình hệ thống',   'Tạo và cập nhật setting'),
    (gen_random_uuid(), 'settings:delete', 'Xoá cấu hình hệ thống',   'Xoá theme custom, override, hay tenant')
  ON CONFLICT ("key") DO NOTHING;

  -- Tìm role ADMIN system code (case-insensitive — DB seed dùng 'ADMIN')
  SELECT id INTO admin_role_id FROM "roles" WHERE upper("code") = 'ADMIN' LIMIT 1;

  IF admin_role_id IS NOT NULL THEN
    SELECT id INTO perm_read_id  FROM "permissions" WHERE "key" = 'settings:read';
    SELECT id INTO perm_write_id FROM "permissions" WHERE "key" = 'settings:write';
    SELECT id INTO perm_del_id   FROM "permissions" WHERE "key" = 'settings:delete';

    INSERT INTO "role_permissions" ("role_id", "permission_id")
    VALUES
      (admin_role_id, perm_read_id),
      (admin_role_id, perm_write_id),
      (admin_role_id, perm_del_id)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;
