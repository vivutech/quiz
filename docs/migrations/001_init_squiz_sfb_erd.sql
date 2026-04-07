-- sQUIZ SFB — ERD initial migration (PostgreSQL)
-- Khớp 1:1 với docs/erd-squiz-sfb.md
-- Yêu cầu: PostgreSQL >= 13, extension pgcrypto

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- ENUM types (khớp tài liệu ERD)
-- ---------------------------------------------------------------------------

CREATE TYPE user_role AS ENUM ('ADMIN', 'TEACHER', 'STUDENT');
CREATE TYPE user_status AS ENUM ('ACTIVE', 'INACTIVE');
CREATE TYPE feedback_status AS ENUM ('PENDING', 'RESOLVED');

CREATE TYPE question_type AS ENUM (
  'SINGLE_CHOICE',
  'MULTI_CHOICE',
  'ESSAY',
  'LISTENING_MC',
  'READING_MC',
  'ERROR_IDENTIFICATION',
  'OFFICE_TASK'
);

CREATE TYPE question_difficulty AS ENUM ('EASY', 'MEDIUM', 'HARD');

CREATE TYPE exam_display_mode AS ENUM ('ONE_BY_ONE', 'ALL_IN_ONE');
CREATE TYPE exam_status AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

CREATE TYPE exam_attempt_status AS ENUM (
  'IN_PROGRESS',
  'SUBMITTED',
  'PENDING_GRADING',
  'COMPLETED',
  'EXPIRED'
);

CREATE TYPE import_job_status AS ENUM ('PENDING', 'PROCESSING', 'DONE', 'FAILED');

-- ---------------------------------------------------------------------------
-- Core: departments, users
-- ---------------------------------------------------------------------------

CREATE TABLE departments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       VARCHAR(255) NOT NULL
);

CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  full_name       VARCHAR(255) NOT NULL,
  phone           VARCHAR(50),
  role            user_role NOT NULL,
  department_id   UUID REFERENCES departments (id) ON DELETE SET NULL,
  status          user_status NOT NULL DEFAULT 'ACTIVE',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_department_id ON users (department_id);
CREATE INDEX idx_users_role ON users (role);

-- ---------------------------------------------------------------------------
-- system_logs, feedbacks
-- ---------------------------------------------------------------------------

CREATE TABLE system_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  action      VARCHAR(100) NOT NULL,
  endpoint    VARCHAR(500) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_system_logs_user_id ON system_logs (user_id);
CREATE INDEX idx_system_logs_created_at ON system_logs (created_at);

CREATE TABLE feedbacks (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  content      TEXT NOT NULL,
  status       feedback_status NOT NULL DEFAULT 'PENDING',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at  TIMESTAMPTZ
);

CREATE INDEX idx_feedbacks_user_id ON feedbacks (user_id);
CREATE INDEX idx_feedbacks_status ON feedbacks (status);

-- ---------------------------------------------------------------------------
-- Categories, topics, tags, questions
-- ---------------------------------------------------------------------------

CREATE TABLE categories (
  id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL
);

CREATE TABLE topics (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id  UUID NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
  name         VARCHAR(255) NOT NULL
);

CREATE INDEX idx_topics_category_id ON topics (category_id);

CREATE TABLE tags (
  id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE questions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type            question_type NOT NULL,
  topic_id        UUID NOT NULL REFERENCES topics (id) ON DELETE RESTRICT,
  content         TEXT NOT NULL,
  media_urls      JSONB NOT NULL DEFAULT '[]'::jsonb,
  difficulty      question_difficulty NOT NULL,
  options         JSONB,
  correct_answer  JSONB,
  sample_answer   TEXT,
  explanation     TEXT,
  usage_count     INTEGER NOT NULL DEFAULT 0,
  correct_rate    DECIMAL(5, 4),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_questions_topic_id ON questions (topic_id);
CREATE INDEX idx_questions_type ON questions (type);

CREATE TABLE question_tags (
  question_id UUID NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  tag_id      UUID NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
  PRIMARY KEY (question_id, tag_id)
);

CREATE INDEX idx_question_tags_tag_id ON question_tags (tag_id);

-- ---------------------------------------------------------------------------
-- Exams, sections, pools, exam_questions
-- ---------------------------------------------------------------------------

CREATE TABLE exams (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title            VARCHAR(500) NOT NULL,
  instruction      TEXT,
  time_limit_mins  INTEGER,
  is_dynamic       BOOLEAN NOT NULL DEFAULT false,
  matrix_config    JSONB,
  display_mode     exam_display_mode NOT NULL DEFAULT 'ONE_BY_ONE',
  status           exam_status NOT NULL DEFAULT 'DRAFT',
  created_by       UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_exams_created_by ON exams (created_by);
CREATE INDEX idx_exams_status ON exams (status);

CREATE TABLE exam_sections (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id          UUID NOT NULL REFERENCES exams (id) ON DELETE CASCADE,
  order_index      INTEGER NOT NULL,
  code             VARCHAR(50) NOT NULL,
  title            VARCHAR(500) NOT NULL,
  instruction      TEXT,
  time_limit_mins  INTEGER,
  max_score        DECIMAL(10, 2),
  UNIQUE (exam_id, order_index)
);

CREATE INDEX idx_exam_sections_exam_id ON exam_sections (exam_id);

CREATE TABLE exam_question_groups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id  UUID NOT NULL REFERENCES exam_sections (id) ON DELETE CASCADE,
  code        VARCHAR(50) NOT NULL,
  pick_count  INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT chk_exam_question_groups_pick_count CHECK (pick_count >= 1)
);

CREATE INDEX idx_exam_question_groups_section_id ON exam_question_groups (section_id);

CREATE TABLE exam_question_group_members (
  group_id    UUID NOT NULL REFERENCES exam_question_groups (id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  PRIMARY KEY (group_id, question_id)
);

CREATE INDEX idx_exam_question_group_members_question_id ON exam_question_group_members (question_id);

CREATE TABLE exam_questions (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id      UUID NOT NULL REFERENCES exams (id) ON DELETE CASCADE,
  section_id   UUID NOT NULL REFERENCES exam_sections (id) ON DELETE CASCADE,
  question_id  UUID REFERENCES questions (id) ON DELETE RESTRICT,
  order_index  INTEGER NOT NULL,
  points       DECIMAL(10, 4) NOT NULL,
  snapshot     JSONB,
  group_id     UUID REFERENCES exam_question_groups (id) ON DELETE SET NULL,
  CONSTRAINT chk_exam_questions_pool_or_fixed CHECK (
    (group_id IS NOT NULL AND question_id IS NULL)
    OR (group_id IS NULL AND question_id IS NOT NULL)
  ),
  CONSTRAINT chk_exam_questions_points_non_negative CHECK (points >= 0)
);

CREATE INDEX idx_exam_questions_exam_id ON exam_questions (exam_id);
CREATE INDEX idx_exam_questions_section_id ON exam_questions (section_id);
CREATE INDEX idx_exam_questions_question_id ON exam_questions (question_id);
CREATE INDEX idx_exam_questions_group_id ON exam_questions (group_id);

-- Đảm bảo section thuộc đúng exam (idempotent với application validation)
CREATE OR REPLACE FUNCTION trg_exam_questions_section_matches_exam()
RETURNS TRIGGER AS $$
DECLARE
  sec_exam UUID;
BEGIN
  SELECT exam_id INTO sec_exam FROM exam_sections WHERE id = NEW.section_id;
  IF sec_exam IS NULL OR sec_exam <> NEW.exam_id THEN
    RAISE EXCEPTION 'exam_questions.section_id must belong to exam_questions.exam_id';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_exam_questions_section_exam
  BEFORE INSERT OR UPDATE OF exam_id, section_id ON exam_questions
  FOR EACH ROW
  EXECUTE PROCEDURE trg_exam_questions_section_matches_exam();

-- ---------------------------------------------------------------------------
-- Attempts, attempt_questions, attempt_details, files, import
-- ---------------------------------------------------------------------------

CREATE TABLE exam_attempts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  exam_id        UUID NOT NULL REFERENCES exams (id) ON DELETE RESTRICT,
  status         exam_attempt_status NOT NULL DEFAULT 'IN_PROGRESS',
  answers_state  JSONB NOT NULL DEFAULT '{}'::jsonb,
  total_score    DECIMAL(10, 4),
  start_time     TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_time       TIMESTAMPTZ
);

CREATE INDEX idx_exam_attempts_user_id ON exam_attempts (user_id);
CREATE INDEX idx_exam_attempts_exam_id ON exam_attempts (exam_id);
CREATE INDEX idx_exam_attempts_status ON exam_attempts (status);

CREATE TABLE exam_attempt_questions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id         UUID NOT NULL REFERENCES exam_attempts (id) ON DELETE CASCADE,
  exam_question_id   UUID REFERENCES exam_questions (id) ON DELETE SET NULL,
  question_id        UUID NOT NULL REFERENCES questions (id) ON DELETE RESTRICT,
  order_index        INTEGER NOT NULL,
  snapshot           JSONB,
  points             DECIMAL(10, 4) NOT NULL,
  CONSTRAINT chk_exam_attempt_questions_points CHECK (points >= 0)
);

CREATE INDEX idx_exam_attempt_questions_attempt_id ON exam_attempt_questions (attempt_id);
CREATE INDEX idx_exam_attempt_questions_question_id ON exam_attempt_questions (question_id);
CREATE INDEX idx_exam_attempt_questions_exam_question_id ON exam_attempt_questions (exam_question_id);

CREATE TABLE attempt_details (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id                UUID NOT NULL REFERENCES exam_attempts (id) ON DELETE CASCADE,
  question_id               UUID NOT NULL REFERENCES questions (id) ON DELETE RESTRICT,
  exam_attempt_question_id  UUID REFERENCES exam_attempt_questions (id) ON DELETE SET NULL,
  student_answer            JSONB,
  is_correct                BOOLEAN,
  score_earned              DECIMAL(10, 4),
  teacher_comment           TEXT
);

CREATE INDEX idx_attempt_details_attempt_id ON attempt_details (attempt_id);
CREATE INDEX idx_attempt_details_question_id ON attempt_details (question_id);
CREATE INDEX idx_attempt_details_exam_attempt_question_id ON attempt_details (exam_attempt_question_id);

CREATE TABLE submission_files (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id   UUID NOT NULL REFERENCES exam_attempts (id) ON DELETE CASCADE,
  question_id  UUID NOT NULL REFERENCES questions (id) ON DELETE RESTRICT,
  storage_url  TEXT NOT NULL,
  file_name    VARCHAR(500) NOT NULL,
  mime_type    VARCHAR(255),
  size_bytes   BIGINT,
  uploaded_by  UUID NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_submission_files_attempt_id ON submission_files (attempt_id);
CREATE INDEX idx_submission_files_question_id ON submission_files (question_id);

CREATE TABLE import_jobs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by       UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  status           import_job_status NOT NULL DEFAULT 'PENDING',
  source_file_url  TEXT NOT NULL,
  result_summary   JSONB,
  error_report     JSONB,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_import_jobs_created_by ON import_jobs (created_by);
CREATE INDEX idx_import_jobs_status ON import_jobs (status);

-- ---------------------------------------------------------------------------
-- Comments (documentation trong DB)
-- ---------------------------------------------------------------------------

COMMENT ON TABLE departments IS 'Đơn vị/phòng ban — báo cáo theo department_id trên users';
COMMENT ON TABLE exam_sections IS 'Phần thi (timer/điểm từng phần) — CNTT/Anh';
COMMENT ON TABLE exam_question_groups IS 'Pool câu thay thế (đề Anh)';
COMMENT ON TABLE exam_questions IS 'Câu gắn đề: cố định (question_id) hoặc slot pool (group_id, question_id NULL)';
COMMENT ON TABLE exam_attempt_questions IS 'Danh sách câu đã resolve/trộn cho một lượt thi';
COMMENT ON COLUMN attempt_details.student_answer IS 'JSONB: linh hoạt text / lựa chọn / reference file';
