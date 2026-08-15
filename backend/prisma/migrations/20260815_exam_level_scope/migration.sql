-- Phase 2 — Gán đề theo Level + Level hiện tại của học viên theo khoá
-- Xem docs/plan-nang-cap-level-placement-ai.md

-- ─── 1. exam_level_scopes ─────────────────────────────────────────────────
-- Rỗng (không có row nào cho 1 examId) = mở cho mọi Level — giữ nguyên hành
-- vi cũ làm mặc định cho mọi đề hiện có (giống ExamCourse rỗng = mọi khoá).
CREATE TABLE "exam_level_scopes" (
  "exam_id"  UUID NOT NULL,
  "level_id" UUID NOT NULL,

  CONSTRAINT "exam_level_scopes_pkey" PRIMARY KEY ("exam_id", "level_id"),
  CONSTRAINT "exam_level_scopes_exam_id_fkey"
    FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE,
  CONSTRAINT "exam_level_scopes_level_id_fkey"
    FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE CASCADE
);

CREATE INDEX "exam_level_scopes_level_id_idx" ON "exam_level_scopes"("level_id");

-- ─── 2. user_course_levels ────────────────────────────────────────────────
-- Level hiện tại của 1 học viên trong 1 course. Nguồn chân lý duy nhất dùng
-- để gate quyền thi theo exam_level_scopes (KHÔNG nhúng vào JWT — level có
-- thể đổi giữa phiên đăng nhập qua Phase 3 promote/demote).
CREATE TABLE "user_course_levels" (
  "user_id"    UUID NOT NULL,
  "course_id"  UUID NOT NULL,
  "level_id"   UUID NOT NULL,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "user_course_levels_pkey" PRIMARY KEY ("user_id", "course_id"),
  CONSTRAINT "user_course_levels_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "user_course_levels_course_id_fkey"
    FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE,
  CONSTRAINT "user_course_levels_level_id_fkey"
    FOREIGN KEY ("level_id") REFERENCES "levels"("id") ON DELETE RESTRICT
);

CREATE INDEX "user_course_levels_course_id_idx" ON "user_course_levels"("course_id");
CREATE INDEX "user_course_levels_level_id_idx" ON "user_course_levels"("level_id");

-- ─── 3. exam_attempts.level_id_at_attempt (snapshot) ─────────────────────
ALTER TABLE "exam_attempts"
  ADD COLUMN "level_id_at_attempt" UUID;

ALTER TABLE "exam_attempts"
  ADD CONSTRAINT "exam_attempts_level_id_at_attempt_fkey"
  FOREIGN KEY ("level_id_at_attempt") REFERENCES "levels"("id") ON DELETE SET NULL;

CREATE INDEX "exam_attempts_level_id_at_attempt_idx" ON "exam_attempts"("level_id_at_attempt");

-- ─── 4. Không cần permission mới: endpoint gán Level cho thành viên khoá  --
--    học tái dùng `departments:write` (courses module đang dùng key cũ    --
--    "departments" cho mọi hành động ghi, kể cả quản lý thành viên).      --
