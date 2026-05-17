-- Add sectionId to ExamAttemptQuestion so RANDOM_TOPIC / RANDOM_CURATED
-- attempts retain section info (otherwise FE falls back to "Phần tự động").

ALTER TABLE "exam_attempt_questions"
  ADD COLUMN IF NOT EXISTS "section_id" UUID;

CREATE INDEX IF NOT EXISTS "exam_attempt_questions_section_id_idx"
  ON "exam_attempt_questions"("section_id");

ALTER TABLE "exam_attempt_questions"
  ADD CONSTRAINT "exam_attempt_questions_section_id_fkey"
  FOREIGN KEY ("section_id") REFERENCES "exam_sections"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: cho các EAQ legacy mà có examQuestionId, copy section từ
-- examQuestion.section_id (STATIC + RANDOM_CURATED). RANDOM_TOPIC cũ vẫn
-- null; FE handle gracefully.
UPDATE "exam_attempt_questions" eaq
SET "section_id" = eq."section_id"
FROM "exam_questions" eq
WHERE eaq."exam_question_id" = eq."id"
  AND eaq."section_id" IS NULL;
