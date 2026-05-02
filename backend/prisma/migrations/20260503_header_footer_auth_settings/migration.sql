-- Seed system_settings cho 3 category mới: header, footer, auth
-- QUAN TRỌNG: id cột không có DEFAULT ở DB, phải dùng gen_random_uuid() explicit.
-- Idempotent: ON CONFLICT ("tenant_id", "key") DO NOTHING.

DO $$
DECLARE
  tid UUID;
BEGIN
  SELECT id INTO tid FROM "tenants" ORDER BY "created_at" LIMIT 1;
  IF tid IS NULL THEN
    tid := '00000000-0000-0000-0000-000000000001'::uuid;
  END IF;

  -- ─── HEADER settings ────────────────────────────────────────────────────────
  INSERT INTO "system_settings" ("id", "tenant_id", "key", "value", "category", "updated_by")
  VALUES
    (gen_random_uuid(), tid, 'header.logoDesktopUrl',   'null'::jsonb,         'header', NULL),
    (gen_random_uuid(), tid, 'header.logoMobileUrl',    'null'::jsonb,         'header', NULL),
    (gen_random_uuid(), tid, 'header.showSearch',       'true'::jsonb,         'header', NULL),
    (gen_random_uuid(), tid, 'header.showLanguage',     'false'::jsonb,        'header', NULL),
    (gen_random_uuid(), tid, 'header.ctaLabel',         '"Bắt đầu học"'::jsonb,'header', NULL),
    (gen_random_uuid(), tid, 'header.ctaHref',          '"/learn"'::jsonb,     'header', NULL),
    (gen_random_uuid(), tid, 'header.stickyOnScroll',   'true'::jsonb,         'header', NULL),
    (gen_random_uuid(), tid, 'header.transparentTop',   'false'::jsonb,        'header', NULL)
  ON CONFLICT ("tenant_id", "key") DO NOTHING;

  -- ─── FOOTER settings ────────────────────────────────────────────────────────
  INSERT INTO "system_settings" ("id", "tenant_id", "key", "value", "category", "updated_by")
  VALUES
    (gen_random_uuid(), tid, 'footer.copyrightText',
      '"© 2026 sQUIZ SFB. All rights reserved."'::jsonb, 'footer', NULL),
    (gen_random_uuid(), tid, 'footer.showNewsletter',
      'false'::jsonb, 'footer', NULL),
    (gen_random_uuid(), tid, 'footer.columns',
      '[
        {"title": "Khám phá", "links": [
          {"label": "Ôn luyện",      "href": "/learn/practice"},
          {"label": "Thi thử",       "href": "/learn/exams"},
          {"label": "Cuộc thi",      "href": "/learn/contest"},
          {"label": "Xếp hạng",      "href": "/learn/leaderboard"}
        ]},
        {"title": "Tài khoản", "links": [
          {"label": "Hồ sơ",          "href": "/learn/profile"},
          {"label": "Kết quả",        "href": "/learn/results"},
          {"label": "Lịch sử",        "href": "/learn/history"}
        ]}
      ]'::jsonb, 'footer', NULL),
    (gen_random_uuid(), tid, 'footer.socials',
      '[]'::jsonb, 'footer', NULL)
  ON CONFLICT ("tenant_id", "key") DO NOTHING;

  -- ─── AUTH (login page) settings ────────────────────────────────────────────
  INSERT INTO "system_settings" ("id", "tenant_id", "key", "value", "category", "updated_by")
  VALUES
    (gen_random_uuid(), tid, 'auth.heroTitle',
      '"Chào mừng trở lại"'::jsonb, 'auth', NULL),
    (gen_random_uuid(), tid, 'auth.heroSubtitle',
      '"Đăng nhập để tiếp tục hành trình học tập của bạn."'::jsonb, 'auth', NULL),
    (gen_random_uuid(), tid, 'auth.heroBgImageUrl',
      'null'::jsonb, 'auth', NULL),
    (gen_random_uuid(), tid, 'auth.heroBgOverlay',
      '0.45'::jsonb, 'auth', NULL),
    (gen_random_uuid(), tid, 'auth.heroBgColor',
      '"#0f172a"'::jsonb, 'auth', NULL),
    (gen_random_uuid(), tid, 'auth.showSocialLogin',
      'false'::jsonb, 'auth', NULL),
    (gen_random_uuid(), tid, 'auth.termsHref',
      '"/terms"'::jsonb, 'auth', NULL),
    (gen_random_uuid(), tid, 'auth.privacyHref',
      '"/privacy"'::jsonb, 'auth', NULL)
  ON CONFLICT ("tenant_id", "key") DO NOTHING;

END $$;
