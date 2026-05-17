-- AI Auto Grading: add option to exam to auto-grade essay questions on submit
ALTER TABLE "exams" ADD COLUMN IF NOT EXISTS "ai_auto_grade_essay" BOOLEAN NOT NULL DEFAULT false;
