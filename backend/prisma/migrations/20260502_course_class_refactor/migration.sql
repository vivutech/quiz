-- ===========================================================================
-- Course / Class refactor (formerly Department).
--
-- Rename:
--   departments         -> courses
--   exam_departments    -> exam_courses
--   users.department_id -> users.course_id
--   exam_attempts.department_id_at_attempt -> exam_attempts.course_id_at_attempt
--   contests.department_ids -> contests.course_ids
--   exam_visibility enum: DEPARTMENT -> COURSE
--
-- Add:
--   classes (sub-entity của course; cohort tại các thời điểm khác nhau)
--   class_members (pivot user ↔ class)
--   users.class_id (optional finer-grained membership)
--   exam_attempts.class_id_at_attempt (snapshot)
--   courses.description, courses.created_at, courses.updated_at
--
-- Toàn bộ rename thực hiện in-place qua ALTER TABLE/COLUMN, không drop dữ liệu.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- 1. Rename tables: departments -> courses, exam_departments -> exam_courses
-- ---------------------------------------------------------------------------
ALTER TABLE "departments" RENAME TO "courses";
ALTER TABLE "exam_departments" RENAME TO "exam_courses";

-- Rename PK + indexes nếu có tên cũ explicit (Postgres tự rename PK theo table,
-- nhưng index cũ giữ tên tự động — rename cho dễ debug).
ALTER INDEX IF EXISTS "departments_pkey" RENAME TO "courses_pkey";
ALTER INDEX IF EXISTS "exam_departments_pkey" RENAME TO "exam_courses_pkey";
ALTER INDEX IF EXISTS "exam_departments_department_id_idx" RENAME TO "exam_courses_course_id_idx";

-- ---------------------------------------------------------------------------
-- 2. Rename column exam_courses.department_id -> course_id
-- ---------------------------------------------------------------------------
ALTER TABLE "exam_courses" RENAME COLUMN "department_id" TO "course_id";

-- ---------------------------------------------------------------------------
-- 3. Rename column users.department_id -> users.course_id (+ add class_id)
-- ---------------------------------------------------------------------------
ALTER TABLE "users" RENAME COLUMN "department_id" TO "course_id";
ALTER INDEX IF EXISTS "users_department_id_idx" RENAME TO "users_course_id_idx";

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "class_id" UUID;

CREATE INDEX IF NOT EXISTS "users_class_id_idx" ON "users" ("class_id");

-- ---------------------------------------------------------------------------
-- 4. Rename column exam_attempts.department_id_at_attempt -> course_id_at_attempt
--    + thêm class_id_at_attempt
-- ---------------------------------------------------------------------------
ALTER TABLE "exam_attempts" RENAME COLUMN "department_id_at_attempt" TO "course_id_at_attempt";
ALTER INDEX IF EXISTS "exam_attempts_department_id_at_attempt_idx" RENAME TO "exam_attempts_course_id_at_attempt_idx";

ALTER TABLE "exam_attempts"
  ADD COLUMN IF NOT EXISTS "class_id_at_attempt" UUID;

CREATE INDEX IF NOT EXISTS "exam_attempts_class_id_at_attempt_idx"
  ON "exam_attempts" ("class_id_at_attempt");

-- ---------------------------------------------------------------------------
-- 5. Rename column contests.department_ids -> course_ids
-- ---------------------------------------------------------------------------
ALTER TABLE "contests" RENAME COLUMN "department_ids" TO "course_ids";

-- ---------------------------------------------------------------------------
-- 6. Add metadata columns to courses (description, created_at, updated_at)
-- ---------------------------------------------------------------------------
ALTER TABLE "courses"
  ADD COLUMN IF NOT EXISTS "description" TEXT,
  ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now();

-- ---------------------------------------------------------------------------
-- 7. Rename enum value: exam_visibility DEPARTMENT -> COURSE
--    Postgres ≥ 10 hỗ trợ ALTER TYPE ... RENAME VALUE.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'exam_visibility' AND e.enumlabel = 'DEPARTMENT'
  ) THEN
    ALTER TYPE "exam_visibility" RENAME VALUE 'DEPARTMENT' TO 'COURSE';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 8. Create classes table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "classes" (
  "id"          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "course_id"   UUID NOT NULL,
  "name"        VARCHAR(255) NOT NULL,
  "description" TEXT,
  "starts_at"   TIMESTAMPTZ(6),
  "ends_at"     TIMESTAMPTZ(6),
  "status"      VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  "created_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at"  TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

  CONSTRAINT "classes_course_id_fkey"
    FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "classes_course_id_idx" ON "classes" ("course_id");
CREATE INDEX IF NOT EXISTS "classes_status_idx" ON "classes" ("status");

-- ---------------------------------------------------------------------------
-- 9. Create class_members pivot
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "class_members" (
  "class_id"  UUID NOT NULL,
  "user_id"   UUID NOT NULL,
  "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),

  CONSTRAINT "class_members_pkey" PRIMARY KEY ("class_id", "user_id"),
  CONSTRAINT "class_members_class_id_fkey"
    FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE CASCADE,
  CONSTRAINT "class_members_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "class_members_user_id_idx" ON "class_members" ("user_id");

-- ---------------------------------------------------------------------------
-- 10. FK from users.class_id -> classes.id (sau khi classes table tồn tại)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'users_class_id_fkey'
  ) THEN
    ALTER TABLE "users"
      ADD CONSTRAINT "users_class_id_fkey"
      FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE SET NULL;
  END IF;
END $$;

-- FK from exam_attempts.class_id_at_attempt -> classes.id
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'exam_attempts_class_id_at_attempt_fkey'
  ) THEN
    ALTER TABLE "exam_attempts"
      ADD CONSTRAINT "exam_attempts_class_id_at_attempt_fkey"
      FOREIGN KEY ("class_id_at_attempt") REFERENCES "classes"("id") ON DELETE SET NULL;
  END IF;
END $$;
