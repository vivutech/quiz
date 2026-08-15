-- Phase 5 — AI sinh biến thể + kiểm duyệt 2 lớp.
-- Xem docs/plan-nang-cap-level-placement-ai.md

-- ─── 1. Enum question_origin ──────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'question_origin') THEN
    CREATE TYPE "question_origin" AS ENUM ('HUMAN', 'AI_GENERATED');
  END IF;
END$$;

-- ─── 2. questions.origin / parent_question_id / ai_verification ──────────
ALTER TABLE "questions"
  ADD COLUMN IF NOT EXISTS "origin" "question_origin" NOT NULL DEFAULT 'HUMAN',
  ADD COLUMN IF NOT EXISTS "parent_question_id" UUID,
  ADD COLUMN IF NOT EXISTS "ai_verification" JSONB;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'questions_parent_question_id_fkey'
  ) THEN
    ALTER TABLE "questions"
      ADD CONSTRAINT "questions_parent_question_id_fkey"
      FOREIGN KEY ("parent_question_id") REFERENCES "questions"("id") ON DELETE SET NULL;
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS "questions_parent_question_id_idx" ON "questions"("parent_question_id");
CREATE INDEX IF NOT EXISTS "questions_origin_idx" ON "questions"("origin");
