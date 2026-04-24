-- ============================================================
-- Thêm phân loại đề thi (ExamType) và phân hệ Cuộc thi (Contest)
-- Idempotent: dùng IF NOT EXISTS / DO blocks.
-- ============================================================

-- 1) Enum exam_type (ôn luyện / thi thử / cuộc thi)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'exam_type') THEN
    CREATE TYPE "exam_type" AS ENUM ('PRACTICE', 'MOCK', 'CONTEST');
  END IF;
END$$;

-- 2) Cột exams.type
ALTER TABLE "exams"
  ADD COLUMN IF NOT EXISTS "type" "exam_type" NOT NULL DEFAULT 'PRACTICE';

CREATE INDEX IF NOT EXISTS "exams_type_idx" ON "exams"("type");

-- 3) Enum phụ trợ cho Contest
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'contest_status') THEN
    CREATE TYPE "contest_status" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'contest_pick_mode') THEN
    CREATE TYPE "contest_pick_mode" AS ENUM ('FIXED', 'RANDOM');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'contest_rank_criteria') THEN
    CREATE TYPE "contest_rank_criteria" AS ENUM ('SCORE', 'TIME', 'EARLIEST');
  END IF;
END$$;

-- 4) Bảng contests
CREATE TABLE IF NOT EXISTS "contests" (
  "id"                    uuid                    PRIMARY KEY DEFAULT gen_random_uuid(),
  "code"                  varchar(64),
  "title"                 varchar(500)            NOT NULL,
  "short_desc"            varchar(500),
  "description"           text,
  "banner_url"            varchar(1000),

  "start_at"              timestamptz             NOT NULL,
  "end_at"                timestamptz             NOT NULL,

  "min_level"             integer,
  "max_level"             integer,
  "department_ids"        uuid[]                  NOT NULL DEFAULT '{}',
  "max_attempts_per_user" integer,

  "pick_mode"             "contest_pick_mode"     NOT NULL DEFAULT 'FIXED',
  "leaderboard_enabled"   boolean                 NOT NULL DEFAULT true,
  "rank_criteria"         "contest_rank_criteria" NOT NULL DEFAULT 'SCORE',
  "top_n"                 integer                 NOT NULL DEFAULT 10,
  "announce_after_end"    boolean                 NOT NULL DEFAULT false,

  "show_on_home"          boolean                 NOT NULL DEFAULT true,
  "show_countdown"        boolean                 NOT NULL DEFAULT true,
  "featured"              boolean                 NOT NULL DEFAULT false,

  "status"                "contest_status"        NOT NULL DEFAULT 'DRAFT',
  "created_by"            uuid                    NOT NULL,
  "created_at"            timestamptz             NOT NULL DEFAULT now(),
  "updated_at"            timestamptz             NOT NULL DEFAULT now(),

  CONSTRAINT "contests_code_unique" UNIQUE ("code"),
  CONSTRAINT "contests_created_by_fk" FOREIGN KEY ("created_by")
    REFERENCES "users"("id") ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS "contests_status_idx"   ON "contests"("status");
CREATE INDEX IF NOT EXISTS "contests_start_at_idx" ON "contests"("start_at");
CREATE INDEX IF NOT EXISTS "contests_end_at_idx"   ON "contests"("end_at");
CREATE INDEX IF NOT EXISTS "contests_featured_idx" ON "contests"("featured");

-- 5) Bảng contest_exams (many-to-many)
CREATE TABLE IF NOT EXISTS "contest_exams" (
  "contest_id" uuid    NOT NULL,
  "exam_id"    uuid    NOT NULL,
  "sort_order" integer NOT NULL DEFAULT 0,

  PRIMARY KEY ("contest_id", "exam_id"),
  CONSTRAINT "contest_exams_contest_fk" FOREIGN KEY ("contest_id")
    REFERENCES "contests"("id") ON DELETE CASCADE,
  CONSTRAINT "contest_exams_exam_fk"    FOREIGN KEY ("exam_id")
    REFERENCES "exams"("id")    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "contest_exams_exam_idx" ON "contest_exams"("exam_id");

-- 6) Permissions cho Contest (chỉ thêm nếu chưa có)
INSERT INTO "permissions" ("id", "key", "name", "description", "created_at", "updated_at")
VALUES
  (gen_random_uuid(), 'contests:view',    'Xem cuộc thi',      'Xem danh sách & chi tiết cuộc thi trong CMS', now(), now()),
  (gen_random_uuid(), 'contests:create',  'Tạo cuộc thi',      'Tạo cuộc thi mới',                              now(), now()),
  (gen_random_uuid(), 'contests:update',  'Sửa cuộc thi',      'Chỉnh sửa thông tin / cấu hình cuộc thi',       now(), now()),
  (gen_random_uuid(), 'contests:delete',  'Xoá cuộc thi',      'Xoá cuộc thi',                                   now(), now()),
  (gen_random_uuid(), 'contests:publish', 'Publish cuộc thi',  'Mở/đóng cuộc thi',                               now(), now())
ON CONFLICT ("key") DO NOTHING;
