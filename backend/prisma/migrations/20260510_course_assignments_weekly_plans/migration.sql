-- ============================================================
-- Course Assignments + Weekly Plans + Grading audit fields
-- (Course-centric: nội dung gắn với KHOÁ; lớp = cohort thuần)
-- Idempotent: dùng IF NOT EXISTS / DO blocks.
-- ============================================================

-- 1) Enums
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'course_assignment_type') THEN
    CREATE TYPE "course_assignment_type" AS ENUM ('ASSIGNMENT', 'WEEKLY_PLAN', 'PRACTICE_POOL', 'MOCK_SET');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'assignment_schedule_mode') THEN
    CREATE TYPE "assignment_schedule_mode" AS ENUM ('ABSOLUTE', 'RELATIVE', 'NONE');
  END IF;
END$$;

-- 2) Bảng exam_course_assignments
CREATE TABLE IF NOT EXISTS "exam_course_assignments" (
  "id"                 uuid                       PRIMARY KEY DEFAULT gen_random_uuid(),
  "course_id"          uuid                       NOT NULL,
  "exam_id"            uuid                       NOT NULL,
  "type"               "course_assignment_type"   NOT NULL,
  "title"              varchar(500),
  "is_required"        boolean                    NOT NULL DEFAULT false,
  "schedule_mode"      "assignment_schedule_mode" NOT NULL DEFAULT 'NONE',
  "starts_at"          timestamptz,
  "ends_at"            timestamptz,
  "offset_start_days"  integer,
  "offset_end_days"    integer,
  "week_number"        integer,
  "order_index"        integer                    NOT NULL DEFAULT 0,
  "note"               text,
  "assigned_by"        uuid                       NOT NULL,
  "assigned_at"        timestamptz                NOT NULL DEFAULT now(),
  CONSTRAINT "exam_course_assignments_course_fk"
    FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE,
  CONSTRAINT "exam_course_assignments_exam_fk"
    FOREIGN KEY ("exam_id") REFERENCES "exams"("id") ON DELETE CASCADE,
  CONSTRAINT "exam_course_assignments_assigned_by_fk"
    FOREIGN KEY ("assigned_by") REFERENCES "users"("id") ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS "exam_course_assignments_course_type_idx"
  ON "exam_course_assignments"("course_id", "type");
CREATE INDEX IF NOT EXISTS "exam_course_assignments_ends_at_idx"
  ON "exam_course_assignments"("ends_at");
CREATE INDEX IF NOT EXISTS "exam_course_assignments_exam_id_idx"
  ON "exam_course_assignments"("exam_id");
CREATE INDEX IF NOT EXISTS "exam_course_assignments_course_week_idx"
  ON "exam_course_assignments"("course_id", "week_number");

-- 3) Bảng course_weekly_plans
CREATE TABLE IF NOT EXISTS "course_weekly_plans" (
  "id"                uuid                       PRIMARY KEY DEFAULT gen_random_uuid(),
  "course_id"         uuid                       NOT NULL,
  "week_number"       integer                    NOT NULL,
  "title"             varchar(255)               NOT NULL,
  "description"       text,
  "schedule_mode"     "assignment_schedule_mode" NOT NULL DEFAULT 'RELATIVE',
  "starts_at"         timestamptz,
  "ends_at"           timestamptz,
  "offset_start_days" integer,
  "offset_end_days"   integer,
  "created_at"        timestamptz                NOT NULL DEFAULT now(),
  "updated_at"        timestamptz                NOT NULL DEFAULT now(),
  CONSTRAINT "course_weekly_plans_course_fk"
    FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE,
  CONSTRAINT "course_weekly_plans_course_week_unique"
    UNIQUE ("course_id", "week_number")
);

CREATE INDEX IF NOT EXISTS "course_weekly_plans_course_id_idx"
  ON "course_weekly_plans"("course_id");

-- 4) Audit chấm điểm cho exam_attempts
ALTER TABLE "exam_attempts"
  ADD COLUMN IF NOT EXISTS "graded_by"  uuid,
  ADD COLUMN IF NOT EXISTS "graded_at"  timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'exam_attempts_graded_by_fk'
  ) THEN
    ALTER TABLE "exam_attempts"
      ADD CONSTRAINT "exam_attempts_graded_by_fk"
        FOREIGN KEY ("graded_by") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END$$;

CREATE INDEX IF NOT EXISTS "exam_attempts_graded_by_at_idx"
  ON "exam_attempts"("graded_by", "graded_at" DESC);

-- 5) Backfill: với các attempt đã COMPLETED và có teacherFeedback,
--    đặt graded_at = end_time fallback. Không backfill graded_by (giữ NULL).
UPDATE "exam_attempts"
SET    "graded_at" = COALESCE("end_time", now())
WHERE  "status" = 'COMPLETED'
  AND  "teacher_feedback" IS NOT NULL
  AND  "graded_at" IS NULL;
