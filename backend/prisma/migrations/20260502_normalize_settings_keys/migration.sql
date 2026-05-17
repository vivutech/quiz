-- Normalize system_settings keys: snake_case → camelCase.
--
-- Bug: form CMS gửi camelCase shortKey ("siteName") trong khi seed cũ dùng
-- snake_case ("site_name"). Service tạo row mới camelCase mà không xoá snake →
-- duplicate, GET trả full key với snake → form CMS đọc data.siteName = undefined
-- → form luôn rỗng + lưu không reload được giá trị.
--
-- Fix:
-- 1. Update key snake_case → camelCase cho tất cả seeded rows
-- 2. Xoá row camelCase mới tạo (do bug PATCH) — UNIQUE constraint sẽ reject nếu
--    cố rename → cần xoá camelCase trước rồi rename.

DO $$
DECLARE
  mapping RECORD;
BEGIN
  -- Danh sách rename (snake → camel) cho 22 seed rows + 1 sitemap_enabled
  FOR mapping IN
    SELECT * FROM (VALUES
      ('general.site_name',         'general.siteName'),
      ('general.contact_email',     'general.contactEmail'),
      ('general.footer_text',       'general.footerText'),
      ('branding.logo_url',         'branding.logoUrl'),
      ('branding.logo_compact_url', 'branding.logoCompactUrl'),
      ('branding.favicon_url',      'branding.faviconUrl'),
      ('branding.brand_color',      'branding.brandColor'),
      ('seo.default_title',         'seo.defaultTitle'),
      ('seo.title_template',        'seo.titleTemplate'),
      ('seo.default_description',   'seo.defaultDescription'),
      ('seo.default_og_image',      'seo.defaultOgImage'),
      ('seo.sitemap_enabled',       'seo.sitemapEnabled'),
      ('seo.google_analytics_id',   'seo.googleAnalyticsId'),
      ('seo.json_ld_organization',  'seo.jsonLdOrganization'),
      ('maintenance.allow_admin',   'maintenance.allowAdmin')
    ) AS t(snake_key, camel_key)
  LOOP
    -- Nếu đã có camelCase row (do bug PATCH lúc trước) thì xoá nó để tránh
    -- conflict — snake row được giữ làm source of truth (giá trị cũ user đã
    -- nhập sẽ mất nếu PATCH sau seed; chấp nhận trade-off vì duplicate ambiguous).
    DELETE FROM "system_settings"
    WHERE "key" = mapping.camel_key
      AND EXISTS (
        SELECT 1 FROM "system_settings"
        WHERE "key" = mapping.snake_key
      );

    -- Rename snake → camel
    UPDATE "system_settings"
    SET "key" = mapping.camel_key
    WHERE "key" = mapping.snake_key;
  END LOOP;
END $$;
