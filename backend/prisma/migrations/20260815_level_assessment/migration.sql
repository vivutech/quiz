-- Phase 3 — Đề kiểm tra Level 2 chiều (dùng chung cho Placement Test lẫn
-- đánh giá định kỳ). Xem docs/plan-nang-cap-level-placement-ai.md

-- ─── 1. Enum exam_type: thêm LEVEL_ASSESSMENT ────────────────────────────
ALTER TYPE "exam_type" ADD VALUE IF NOT EXISTS 'LEVEL_ASSESSMENT';

-- ─── 2. course_level_bands ────────────────────────────────────────────────
-- Thang điểm % → Level, cấu hình 1 lần cho mỗi Course. Dùng chung cho
-- Placement Test (Phase 4) lẫn đánh giá định kỳ.
CREATE TABLE "course_level_bands" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "course_id"   UUID NOT NULL,
  "level_id"    UUID NOT NULL,
  "min_percent" DECIMAL(5, 2) NOT NULL,

  CONSTRAINT "course_level_bands_course_id_fkey"
    FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE,
  CONSTRAINT "course_level_bands_level_id_fkey"
    FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE CASCADE,
  CONSTRAINT "course_level_bands_course_id_level_id_key" UNIQUE ("course_id", "level_id")
);

CREATE INDEX "course_level_bands_course_id_idx" ON "course_level_bands"("course_id");

-- ─── 3. user_course_level_history ─────────────────────────────────────────
-- Audit trail mỗi lần Level của học viên trong 1 Course thay đổi.
CREATE TABLE "user_course_level_history" (
  "id"            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id"       UUID NOT NULL,
  "course_id"     UUID NOT NULL,
  "attempt_id"    UUID,
  "from_level_id" UUID,
  "to_level_id"   UUID NOT NULL,
  "change_type"   VARCHAR(16) NOT NULL,
  "created_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "user_course_level_history_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "user_course_level_history_course_id_fkey"
    FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE,
  CONSTRAINT "user_course_level_history_attempt_id_fkey"
    FOREIGN KEY ("attempt_id") REFERENCES "exam_attempts"("id") ON DELETE SET NULL,
  CONSTRAINT "user_course_level_history_from_level_id_fkey"
    FOREIGN KEY ("from_level_id") REFERENCES "levels"("id") ON DELETE SET NULL,
  CONSTRAINT "user_course_level_history_to_level_id_fkey"
    FOREIGN KEY ("to_level_id") REFERENCES "levels"("id") ON DELETE RESTRICT
);

CREATE INDEX "user_course_level_history_user_id_course_id_idx" ON "user_course_level_history"("user_id", "course_id");
CREATE INDEX "user_course_level_history_attempt_id_idx" ON "user_course_level_history"("attempt_id");
