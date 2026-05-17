-- Production cleanup migration.
-- Drops:
--   - ExamQuestion.snapshot column (never populated; dead Json field)
--
-- Note: PracticeMode enum still has DIFFICULTY_LADDER + CUSTOM values
-- as deprecated. They have 0 rows referencing them; harmless. A future
-- migration can drop them once Prisma supports enum value drop natively
-- (currently complex due to PG enum type swap edge case).

ALTER TABLE "exam_questions" DROP COLUMN IF EXISTS "snapshot";
