-- AI Grading: add grading_rubric to questions table
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "grading_rubric" JSONB;

-- AI Grading: store AI provider configs in app_settings (no new table needed)
-- Key: ai_grading_config, Value: { defaultProvider, providers: { ... } }
