-- Migration: Phase B — anti-cheat events tracking
-- PB-1 — Schema ExamAttemptEvent + enum ExamAttemptEventType

-- Enum trước (PG quy định tạo type trước khi reference)
CREATE TYPE "exam_attempt_event_type" AS ENUM (
  'TAB_HIDDEN',
  'WINDOW_BLUR',
  'FULLSCREEN_EXIT',
  'COPY',
  'PASTE',
  'RIGHT_CLICK',
  'PRINT_ATTEMPT',
  'DEVTOOLS_OPEN',
  'AUTO_SUBMITTED'
);

CREATE TABLE "exam_attempt_events" (
  "id"               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "attempt_id"       UUID NOT NULL,
  "client_event_id"  UUID NOT NULL,
  "type"             "exam_attempt_event_type" NOT NULL,
  "occurred_at"      TIMESTAMPTZ(6) NOT NULL,
  "duration_ms"      INTEGER,
  "metadata"         JSONB,
  "created_at"       TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),

  CONSTRAINT "exam_attempt_events_attempt_id_fkey"
    FOREIGN KEY ("attempt_id") REFERENCES "exam_attempts"("id") ON DELETE CASCADE
);

-- Dedupe key: 1 client_event_id chỉ insert 1 lần per attempt (beacon retry safe)
CREATE UNIQUE INDEX "exam_attempt_events_attempt_client_unique"
  ON "exam_attempt_events"("attempt_id", "client_event_id");

-- Truy vấn timeline theo attempt
CREATE INDEX "exam_attempt_events_attempt_occurred_idx"
  ON "exam_attempt_events"("attempt_id", "occurred_at");

-- Truy vấn aggregate theo loại event (analytics)
CREATE INDEX "exam_attempt_events_type_idx"
  ON "exam_attempt_events"("type");
