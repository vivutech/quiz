-- Phase 3 — User-created exams + visibility scope
--
-- 1. Thêm value `USER_CUSTOM` vào enum `exam_type` (đề do học viên tự tạo).
-- 2. Thêm enum `exam_visibility` (PRIVATE / DEPARTMENT / PUBLIC).
-- 3. Thêm cột `visibility` cho `exams` — mặc định PUBLIC để tương thích đề cũ.

-- ── 1. Bổ sung value cho enum exam_type ─────────────────────────────────────
ALTER TYPE "exam_type" ADD VALUE IF NOT EXISTS 'USER_CUSTOM';

-- ── 2. Enum exam_visibility ─────────────────────────────────────────────────
CREATE TYPE "exam_visibility" AS ENUM ('PRIVATE', 'DEPARTMENT', 'PUBLIC');

-- ── 3. Cột visibility trên exams ────────────────────────────────────────────
ALTER TABLE "exams"
  ADD COLUMN "visibility" "exam_visibility" NOT NULL DEFAULT 'PUBLIC';

CREATE INDEX "exams_visibility_idx" ON "exams" ("visibility");
