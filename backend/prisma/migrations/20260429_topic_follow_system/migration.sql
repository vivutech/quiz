-- ============================================================================
-- Topic Follow System — Phase 1 schema
--
-- See: tasks/2026-04-29-topic-follow-system/requirements.md
--
-- This migration:
--   1. Creates the `topic_status` enum (ACTIVE | HIDDEN | ARCHIVED).
--   2. Extends `topics` with description, slug, image_url, follower_count,
--      status, created_at, updated_at.
--   3. Creates `user_topic_follows` (composite PK, dual cascade).
--   4. Adds `has_completed_topic_onboarding` to `users` (default false so
--      EVERY existing user is forced through /onboarding/topics on the next
--      login — by design).
--   5. Backfills `slug` for existing topics (vietnamese-aware lower/dash
--      transform; collisions resolved with -2, -3, ... suffix).
--
-- Idempotency: every CREATE / ADD uses IF NOT EXISTS so this file can be
-- re-run on partial-applied databases without errors. The slug backfill
-- only fills NULLs, so a second run is a no-op.
--
-- Reversibility:
--   - DROP TYPE topic_status (after dropping the column)
--   - DROP TABLE user_topic_follows
--   - ALTER TABLE topics DROP COLUMN ...
--   - ALTER TABLE users DROP COLUMN has_completed_topic_onboarding
-- (no down.sql in this project's convention — keep the script handy)
-- ============================================================================

-- ── 1. Enum: topic_status ──────────────────────────────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'topic_status') THEN
    CREATE TYPE topic_status AS ENUM ('ACTIVE', 'HIDDEN', 'ARCHIVED');
  END IF;
END $$;

-- ── 2. Extend topics table ────────────────────────────────────────────────
ALTER TABLE topics ADD COLUMN IF NOT EXISTS slug           VARCHAR(255);
ALTER TABLE topics ADD COLUMN IF NOT EXISTS description    TEXT;
ALTER TABLE topics ADD COLUMN IF NOT EXISTS image_url      VARCHAR(500);
ALTER TABLE topics ADD COLUMN IF NOT EXISTS follower_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE topics ADD COLUMN IF NOT EXISTS status         topic_status NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE topics ADD COLUMN IF NOT EXISTS created_at     TIMESTAMPTZ(6) NOT NULL DEFAULT now();
ALTER TABLE topics ADD COLUMN IF NOT EXISTS updated_at     TIMESTAMPTZ(6) NOT NULL DEFAULT now();

-- Indexes on topics.{status,follower_count} so public list queries
-- (WHERE status = 'ACTIVE' ORDER BY follower_count DESC) are O(log n).
CREATE INDEX IF NOT EXISTS topics_status_idx          ON topics (status);
CREATE INDEX IF NOT EXISTS topics_follower_count_idx  ON topics (follower_count);

-- ── 3. user_topic_follows table ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_topic_follows (
  user_id    UUID            NOT NULL,
  topic_id   UUID            NOT NULL,
  created_at TIMESTAMPTZ(6)  NOT NULL DEFAULT now(),

  PRIMARY KEY (user_id, topic_id),

  CONSTRAINT user_topic_follows_user_id_fkey
    FOREIGN KEY (user_id)  REFERENCES users(id)  ON DELETE CASCADE,
  CONSTRAINT user_topic_follows_topic_id_fkey
    FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);

-- Reverse-lookup indexes (composite PK already covers user_id-only lookup
-- but topic_id-only needs its own index for "users following X").
CREATE INDEX IF NOT EXISTS user_topic_follows_user_id_idx  ON user_topic_follows (user_id);
CREATE INDEX IF NOT EXISTS user_topic_follows_topic_id_idx ON user_topic_follows (topic_id);

-- ── 4. users.has_completed_topic_onboarding flag ──────────────────────────
-- Default false → every existing user will be redirected to /onboarding/topics
-- on next login (intentional — see plan §5.4 / §9.2).
ALTER TABLE users ADD COLUMN IF NOT EXISTS has_completed_topic_onboarding BOOLEAN NOT NULL DEFAULT false;

-- ── 5. Backfill slug for existing topics ──────────────────────────────────
-- Naive vietnamese-aware slugify: lowercase + strip diacritics + replace
-- non-alphanumeric runs with `-`. Collisions get -2, -3, ... suffix.
--
-- Implementation: Postgres unaccent() handles diacritic stripping. The
-- `unaccent` extension may already be installed for full-text search; if
-- not we install it here (idempotent).
CREATE EXTENSION IF NOT EXISTS unaccent;

DO $$
DECLARE
  rec     RECORD;
  base    TEXT;
  candidate TEXT;
  suffix  INT;
BEGIN
  FOR rec IN SELECT id, name FROM topics WHERE slug IS NULL LOOP
    -- 1. lowercase + strip diacritics + collapse non-alphanum to '-'
    base := regexp_replace(
              lower(unaccent(rec.name)),
              '[^a-z0-9]+', '-', 'g'
            );
    -- 2. trim leading/trailing dashes
    base := trim(both '-' from base);
    -- 3. fallback if empty (vd: name was just punctuation)
    IF base = '' OR base IS NULL THEN
      base := 'topic-' || substr(rec.id::text, 1, 8);
    END IF;
    -- 4. truncate to 240 chars (leave room for -NNN suffix within 255)
    IF length(base) > 240 THEN
      base := substr(base, 1, 240);
    END IF;

    -- 5. find unique candidate
    candidate := base;
    suffix := 2;
    WHILE EXISTS (SELECT 1 FROM topics WHERE slug = candidate) LOOP
      candidate := base || '-' || suffix;
      suffix := suffix + 1;
    END LOOP;

    UPDATE topics SET slug = candidate WHERE id = rec.id;
  END LOOP;
END $$;

-- ── 6. Unique index on slug (deferred until backfill complete) ────────────
CREATE UNIQUE INDEX IF NOT EXISTS topics_slug_key ON topics (slug);
