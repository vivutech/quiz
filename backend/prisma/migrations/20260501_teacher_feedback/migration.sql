-- Teacher's overall feedback per attempt (separate from per-question teacherComment)
ALTER TABLE "exam_attempts" ADD COLUMN IF NOT EXISTS "teacher_feedback" TEXT;
