-- Seed 2 nav menus mặc định: main (header) + footer-1 (cột liên kết footer)
-- Chạy idempotent — ON CONFLICT DO NOTHING.

DO $$
DECLARE
  tid       UUID;
  menu_main UUID;
  menu_ft1  UUID;
BEGIN
  SELECT id INTO tid FROM "tenants" ORDER BY "created_at" LIMIT 1;
  IF tid IS NULL THEN
    tid := '00000000-0000-0000-0000-000000000001'::uuid;
  END IF;

  -- ─── Menu MAIN (header) ────────────────────────────────────────────────────
  INSERT INTO "nav_menus" ("id", "tenant_id", "code", "label", "is_active")
  VALUES (gen_random_uuid(), tid, 'main', 'Menu chính (Header)', true)
  ON CONFLICT ("tenant_id", "code") DO NOTHING;

  SELECT id INTO menu_main FROM "nav_menus" WHERE "tenant_id" = tid AND "code" = 'main';

  -- Menu items cấp 1 — hrefs dùng /learn/* prefix (authenticated section)
  INSERT INTO "nav_menu_items" ("id", "menu_id", "parent_id", "label", "href", "icon_key", "order_index", "is_active", "visibility")
  VALUES
    (gen_random_uuid(), menu_main, NULL, 'Trang chủ',     '/learn',             'HomeOutlined',      0, true, 'ALL'),
    (gen_random_uuid(), menu_main, NULL, 'Ôn luyện',      '/learn/practice',    'ReadOutlined',      1, true, 'ALL'),
    (gen_random_uuid(), menu_main, NULL, 'Quick Test',    '/learn/quick-test',  'ThunderboltFilled', 2, true, 'ALL'),
    (gen_random_uuid(), menu_main, NULL, 'Thi thử',       '/learn/exams',       'FileTextOutlined',  3, true, 'ALL'),
    (gen_random_uuid(), menu_main, NULL, 'Cuộc thi',      '/learn/contest',     'TrophyOutlined',    4, true, 'ALL'),
    (gen_random_uuid(), menu_main, NULL, 'Bảng xếp hạng', '/learn/leaderboard', 'BarChartOutlined', 5, true, 'ALL')
  ON CONFLICT DO NOTHING;

  -- ─── Menu FOOTER-1 (cột liên kết footer) ──────────────────────────────────
  INSERT INTO "nav_menus" ("id", "tenant_id", "code", "label", "is_active")
  VALUES (gen_random_uuid(), tid, 'footer-1', 'Footer — Hỗ trợ', true)
  ON CONFLICT ("tenant_id", "code") DO NOTHING;

  SELECT id INTO menu_ft1 FROM "nav_menus" WHERE "tenant_id" = tid AND "code" = 'footer-1';

  INSERT INTO "nav_menu_items" ("id", "menu_id", "parent_id", "label", "href", "order_index", "visibility")
  VALUES
    (gen_random_uuid(), menu_ft1, NULL, 'Trung tâm trợ giúp', '/help',    0, 'ALL'),
    (gen_random_uuid(), menu_ft1, NULL, 'Liên hệ',            '/contact', 1, 'ALL'),
    (gen_random_uuid(), menu_ft1, NULL, 'Điều khoản',         '/terms',   2, 'ALL'),
    (gen_random_uuid(), menu_ft1, NULL, 'Chính sách',         '/privacy', 3, 'ALL')
  ON CONFLICT DO NOTHING;

END $$;
