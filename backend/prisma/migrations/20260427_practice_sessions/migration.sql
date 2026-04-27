-- Phase 1 — Ôn luyện cải tiến
--
-- 1. Thêm `practice_sessions` + `practice_session_questions` để tách phiên ôn
--    luyện ra khỏi ExamAttempt. Phiên ôn luyện cho phép feedback từng câu,
--    không tính vào BXH/thống kê thi.
-- 2. Thêm `reveal_answers_after_submit` + `reveal_answers_at` cho `exams` để
--    giáo viên có thể tạo đề "ẩn đáp án sau khi nộp" (chống share đáp án).

-- ── 1. Enums mới ────────────────────────────────────────────────────────────
CREATE TYPE "practice_mode" AS ENUM (
  'TOPIC',
  'DIFFICULTY_LADDER',
  'WRONG_REVIEW',
  'DAILY_QUEST',
  'CUSTOM'
);

CREATE TYPE "practice_session_status" AS ENUM (
  'IN_PROGRESS',
  'COMPLETED',
  'ABANDONED'
);

-- ── 2. Bảng practice_sessions ───────────────────────────────────────────────
CREATE TABLE "practice_sessions" (
  "id"               UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id"          UUID NOT NULL,
  "mode"             "practice_mode" NOT NULL,
  "topic_ids"        UUID[] NOT NULL DEFAULT '{}',
  "difficulty_mix"   JSONB NOT NULL,
  "time_limit_mins"  INTEGER,
  "reveal_answers"   BOOLEAN NOT NULL DEFAULT TRUE,
  "total_questions"  INTEGER NOT NULL,
  "status"           "practice_session_status" NOT NULL DEFAULT 'IN_PROGRESS',
  "correct_count"    INTEGER NOT NULL DEFAULT 0,
  "answered_count"   INTEGER NOT NULL DEFAULT 0,
  "score_percent"    DECIMAL(5,2),
  "started_at"       TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "finished_at"      TIMESTAMPTZ(6),
  "created_at"       TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  "updated_at"       TIMESTAMPTZ(6) NOT NULL DEFAULT NOW(),
  CONSTRAINT "practice_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "practice_sessions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);

CREATE INDEX "practice_sessions_user_id_status_idx"
  ON "practice_sessions" ("user_id", "status");
CREATE INDEX "practice_sessions_user_id_started_at_idx"
  ON "practice_sessions" ("user_id", "started_at" DESC);
CREATE INDEX "practice_sessions_mode_idx"
  ON "practice_sessions" ("mode");

-- ── 3. Bảng practice_session_questions ──────────────────────────────────────
CREATE TABLE "practice_session_questions" (
  "id"                 UUID NOT NULL DEFAULT gen_random_uuid(),
  "session_id"         UUID NOT NULL,
  "question_id"        UUID NOT NULL,
  "position"           INTEGER NOT NULL,
  "question_snapshot"  JSONB NOT NULL,
  "user_answer"        JSONB,
  "is_correct"         BOOLEAN,
  "answered_at"        TIMESTAMPTZ(6),
  "time_spent_sec"     INTEGER,
  CONSTRAINT "practice_session_questions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "practice_session_questions_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "practice_sessions"("id") ON DELETE CASCADE,
  CONSTRAINT "practice_session_questions_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT
);

CREATE UNIQUE INDEX "practice_session_questions_session_id_position_key"
  ON "practice_session_questions" ("session_id", "position");
CREATE UNIQUE INDEX "practice_session_questions_session_id_question_id_key"
  ON "practice_session_questions" ("session_id", "question_id");
CREATE INDEX "practice_session_questions_question_id_idx"
  ON "practice_session_questions" ("question_id");

-- ── 4. Thêm reveal_answers fields cho exams ─────────────────────────────────
ALTER TABLE "exams"
  ADD COLUMN "reveal_answers_after_submit" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN "reveal_answers_at"           TIMESTAMPTZ(6);
