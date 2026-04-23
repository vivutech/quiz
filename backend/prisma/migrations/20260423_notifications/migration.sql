-- Thông báo in-app cho học viên (chuông header + trang /learn/notifications).
-- Ghi đè không phá hủy: idempotent để re-run an toàn trong dev.

-- 1. Enum loại thông báo
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'notification_type') THEN
    CREATE TYPE "notification_type" AS ENUM (
      'EXAM_PUBLISHED',
      'ATTEMPT_GRADED',
      'ATTEMPT_SUBMITTED',
      'CONTEST_STARTING',
      'CONTEST_REMINDER',
      'ANNOUNCEMENT',
      'SYSTEM'
    );
  END IF;
END$$;

-- 2. Bảng notifications
CREATE TABLE IF NOT EXISTS "notifications" (
  "id"         UUID                NOT NULL DEFAULT gen_random_uuid(),
  "user_id"    UUID                NOT NULL,
  "type"       "notification_type" NOT NULL,
  "title"      VARCHAR(255)        NOT NULL,
  "body"       TEXT,
  "link"       VARCHAR(500),
  "data"       JSONB,
  "is_read"    BOOLEAN             NOT NULL DEFAULT FALSE,
  "read_at"    TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6)      NOT NULL DEFAULT NOW(),
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- 3. Khóa ngoại user_id (xoá user kéo theo xoá thông báo)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'notifications_user_id_fkey'
  ) THEN
    ALTER TABLE "notifications"
      ADD CONSTRAINT "notifications_user_id_fkey"
      FOREIGN KEY ("user_id") REFERENCES "users"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END$$;

-- 4. Index: liệt kê theo user + thời gian mới nhất, và theo trạng thái đã đọc.
CREATE INDEX IF NOT EXISTS "notifications_user_id_created_at_idx"
  ON "notifications" ("user_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "notifications_user_id_is_read_idx"
  ON "notifications" ("user_id", "is_read");
