-- Phase 2 — Spaced repetition + Daily Quest + Gamification (XP/level/streak)
--
-- 1. Thêm fields gamification cho `users`: total_xp, current_level,
--    streak_days, last_active_date.
-- 2. Bảng `user_question_mastery` lưu trạng thái thuộc bài SM-2 simplified.
-- 3. Bảng `daily_quests` lưu nhiệm vụ hằng ngày của user.

-- ── 1. Enums mới ────────────────────────────────────────────────────────────
CREATE TYPE "daily_quest_type" AS ENUM (
  'QUICK_TEST',
  'PRACTICE_N',
  'NEW_TOPIC',
  'STREAK_KEEP'
);

CREATE TYPE "daily_quest_status" AS ENUM (
  'ACTIVE',
  'COMPLETED',
  'EXPIRED'
);

-- ── 2. Bổ sung trường gamification trên users ───────────────────────────────
ALTER TABLE "users"
  ADD COLUMN "total_xp"           INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "current_level"      INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "streak_days"        INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "last_active_date"   DATE;

CREATE INDEX "users_total_xp_idx" ON "users" ("total_xp" DESC);

-- ── 3. Bảng user_question_mastery (SM-2) ────────────────────────────────────
CREATE TABLE "user_question_mastery" (
  "id"                   UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id"              UUID NOT NULL,
  "question_id"          UUID NOT NULL,
  "ease"                 DECIMAL(3,2) NOT NULL DEFAULT 2.50,
  "interval"             INTEGER NOT NULL DEFAULT 1,
  "reps"                 INTEGER NOT NULL DEFAULT 0,
  "consecutive_correct"  INTEGER NOT NULL DEFAULT 0,
  "total_attempts"       INTEGER NOT NULL DEFAULT 0,
  "total_correct"        INTEGER NOT NULL DEFAULT 0,
  "mastery_level"        INTEGER NOT NULL DEFAULT 0,
  "last_reviewed_at"     TIMESTAMPTZ(6),
  "next_review_at"       TIMESTAMPTZ(6),
  "created_at"           TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"           TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "user_question_mastery_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_question_mastery_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "user_question_mastery_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT
);

CREATE UNIQUE INDEX "user_question_mastery_user_id_question_id_key"
  ON "user_question_mastery" ("user_id", "question_id");
CREATE INDEX "user_question_mastery_user_id_next_review_at_idx"
  ON "user_question_mastery" ("user_id", "next_review_at");
CREATE INDEX "user_question_mastery_user_id_mastery_level_idx"
  ON "user_question_mastery" ("user_id", "mastery_level");

-- ── 4. Bảng daily_quests ────────────────────────────────────────────────────
CREATE TABLE "daily_quests" (
  "id"            UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id"       UUID NOT NULL,
  "quest_date"    DATE NOT NULL,
  "quest_type"    "daily_quest_type" NOT NULL,
  "target_value"  INTEGER NOT NULL,
  "current_value" INTEGER NOT NULL DEFAULT 0,
  "status"        "daily_quest_status" NOT NULL DEFAULT 'ACTIVE',
  "reward_xp"     INTEGER NOT NULL,
  "completed_at"  TIMESTAMPTZ(6),
  "session_id"    UUID,
  "created_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"    TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "daily_quests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "daily_quests_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);

CREATE UNIQUE INDEX "daily_quests_user_id_quest_date_quest_type_key"
  ON "daily_quests" ("user_id", "quest_date", "quest_type");
CREATE INDEX "daily_quests_user_id_quest_date_idx"
  ON "daily_quests" ("user_id", "quest_date");
CREATE INDEX "daily_quests_status_idx"
  ON "daily_quests" ("status");
