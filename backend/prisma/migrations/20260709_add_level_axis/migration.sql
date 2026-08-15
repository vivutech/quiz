-- Phase 1 — Level axis (Nghiệp vụ/Loại hình/Level upgrade plan)
-- Xem docs/plan-nang-cap-level-placement-ai.md

-- ─── 1. Enum course_progression_mode ────────────────────────────────────────
CREATE TYPE "course_progression_mode" AS ENUM ('CLASS', 'LEVEL');

ALTER TABLE "courses"
  ADD COLUMN "progression_mode" "course_progression_mode" NOT NULL DEFAULT 'CLASS';

-- ─── 2. Bảng levels ──────────────────────────────────────────────────────────
CREATE TABLE "levels" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "code"        VARCHAR(32) NOT NULL,
  "name"        VARCHAR(120) NOT NULL,
  "order_index" INTEGER NOT NULL,
  "description" TEXT,
  "is_active"   BOOLEAN NOT NULL DEFAULT true,
  "created_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX "levels_code_key" ON "levels"("code");
CREATE UNIQUE INDEX "levels_order_index_key" ON "levels"("order_index");
CREATE INDEX "levels_order_index_idx" ON "levels"("order_index");

-- ─── 3. questions.level_id ───────────────────────────────────────────────────
ALTER TABLE "questions"
  ADD COLUMN "level_id" UUID;

ALTER TABLE "questions"
  ADD CONSTRAINT "questions_level_id_fkey"
  FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE SET NULL;

CREATE INDEX "questions_level_id_idx" ON "questions"("level_id");

-- ─── 4. exam_sections.random_level_id (filter Level, kết hợp với subject/chapter) ──
ALTER TABLE "exam_sections"
  ADD COLUMN "random_level_id" UUID;

ALTER TABLE "exam_sections"
  ADD CONSTRAINT "exam_sections_random_level_id_fkey"
  FOREIGN KEY ("random_level_id") REFERENCES "levels"("id") ON DELETE RESTRICT;

CREATE INDEX "exam_sections_random_level_id_idx" ON "exam_sections"("random_level_id");

-- ─── 5. Seed 5 Level mặc định (idempotent) ──────────────────────────────────
INSERT INTO "levels" ("id", "code", "name", "order_index", "description", "is_active")
VALUES
  (gen_random_uuid(), 'L1', 'Beginner',     1, 'Mới bắt đầu', true),
  (gen_random_uuid(), 'L2', 'Elementary',   2, 'Cơ bản', true),
  (gen_random_uuid(), 'L3', 'Intermediate', 3, 'Trung cấp', true),
  (gen_random_uuid(), 'L4', 'Advanced',     4, 'Nâng cao', true),
  (gen_random_uuid(), 'L5', 'Expert',       5, 'Chuyên sâu', true)
ON CONFLICT ("code") DO NOTHING;

-- ─── 6. Permissions catalog: levels:read / levels:write / levels:delete ─────
-- Idempotent — an toàn chạy trên DB đã bootstrap trước đó (không reset RBAC
-- tuỳ biến của các quyền khác, chỉ thêm quyền mới + gán cho ADMIN/TEACHER).
DO $$
DECLARE
  perm_read   UUID;
  perm_write  UUID;
  perm_delete UUID;
  role_admin  UUID;
  role_teacher UUID;
BEGIN
  INSERT INTO "permissions" ("id", "key", "name")
  VALUES (gen_random_uuid(), 'levels:read', 'Level - xem')
  ON CONFLICT ("key") DO NOTHING;

  INSERT INTO "permissions" ("id", "key", "name")
  VALUES (gen_random_uuid(), 'levels:write', 'Level - tạo/sửa')
  ON CONFLICT ("key") DO NOTHING;

  INSERT INTO "permissions" ("id", "key", "name")
  VALUES (gen_random_uuid(), 'levels:delete', 'Level - xóa')
  ON CONFLICT ("key") DO NOTHING;

  SELECT "id" INTO perm_read   FROM "permissions" WHERE "key" = 'levels:read';
  SELECT "id" INTO perm_write  FROM "permissions" WHERE "key" = 'levels:write';
  SELECT "id" INTO perm_delete FROM "permissions" WHERE "key" = 'levels:delete';

  SELECT "id" INTO role_admin   FROM "roles" WHERE "code" = 'ADMIN';
  SELECT "id" INTO role_teacher FROM "roles" WHERE "code" = 'TEACHER';

  -- ADMIN: toàn quyền levels
  IF role_admin IS NOT NULL THEN
    INSERT INTO "role_permissions" ("role_id", "permission_id")
    VALUES (role_admin, perm_read), (role_admin, perm_write), (role_admin, perm_delete)
    ON CONFLICT DO NOTHING;
  END IF;

  -- TEACHER: đọc + tạo/sửa (khớp pattern categories/topics — không có quyền xoá)
  IF role_teacher IS NOT NULL THEN
    INSERT INTO "role_permissions" ("role_id", "permission_id")
    VALUES (role_teacher, perm_read), (role_teacher, perm_write)
    ON CONFLICT DO NOTHING;
  END IF;
END$$;
