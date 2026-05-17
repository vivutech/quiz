-- Phase X — Drop legacy exam composition structures.
--
-- Section + Mode (STATIC / RANDOM_TOPIC / RANDOM_CURATED) is now the sole
-- composition system. Legacy "đề động" (isDynamic + matrixConfig) and
-- "pool group" (ExamQuestionGroup + ExamQuestionGroupMember + ExamQuestion.groupId)
-- have been migrated to RANDOM_TOPIC sections + RANDOM_CURATED candidates
-- via `scripts/migrate-exam-composition.cjs` and `scripts/cleanup-legacy-exam-data.cjs`.
--
-- This migration drops the now-orphan schema artifacts. RUN ORDER:
--   1. Drop FK from ExamQuestion.groupId (no rows expected — cleanup wiped them).
--   2. Drop ExamQuestionGroupMember table.
--   3. Drop ExamQuestionGroup table.
--   4. Drop ExamQuestion.groupId column + index.
--   5. Drop Exam.isDynamic + Exam.matrixConfig columns.
--
-- All DDL is idempotent via IF EXISTS.

-- ── Step 1: detach FK before dropping columns ────────────────────────────
ALTER TABLE "exam_questions"
  DROP CONSTRAINT IF EXISTS "exam_questions_group_id_fkey";

DROP INDEX IF EXISTS "exam_questions_group_id_idx";

-- ── Step 2: drop pool group member table ─────────────────────────────────
DROP TABLE IF EXISTS "exam_question_group_members" CASCADE;

-- ── Step 3: drop pool group table ────────────────────────────────────────
DROP TABLE IF EXISTS "exam_question_groups" CASCADE;

-- ── Step 4: drop ExamQuestion.groupId column ─────────────────────────────
ALTER TABLE "exam_questions"
  DROP COLUMN IF EXISTS "group_id";

-- ── Step 5: drop Exam.isDynamic + matrixConfig columns ───────────────────
ALTER TABLE "exams"
  DROP COLUMN IF EXISTS "is_dynamic";

ALTER TABLE "exams"
  DROP COLUMN IF EXISTS "matrix_config";
