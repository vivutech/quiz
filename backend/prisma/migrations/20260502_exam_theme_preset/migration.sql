-- Theme preset for exam attempt page (gradient + accent color).
ALTER TABLE "exams" ADD COLUMN IF NOT EXISTS "theme_preset" VARCHAR(32);
