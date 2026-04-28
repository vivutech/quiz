-- Enforce one Quick Test (mode='DAILY_QUEST') per user per local day at the
-- DB layer. Previously the once-per-day rule was app-level only — two
-- concurrent POST /quick-test/start calls could both pass the existence
-- check and create two sessions, awarding double bonus XP.
--
-- Timezone: server runs Asia/Ho_Chi_Minh (UTC+7). The index uses the same
-- timezone so the bucket boundary aligns with the app-level todayDateOnly()
-- logic. Changing server TZ will require dropping and recreating this index.
--
-- Why a partial index (not @@unique on schema.prisma):
--   - The uniqueness only applies when mode='DAILY_QUEST' — TOPIC and
--     WRONG_REVIEW sessions are unconstrained.
--   - Prisma's @@unique doesn't support WHERE clauses; raw SQL is required.

CREATE UNIQUE INDEX IF NOT EXISTS practice_sessions_user_daily_quest_unique
  ON practice_sessions (
    user_id,
    ((started_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
  )
  WHERE mode = 'DAILY_QUEST';
