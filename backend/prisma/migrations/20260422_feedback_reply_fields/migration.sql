-- Thêm trường reply / repliedBy / type cho bảng feedbacks và status REPLIED

-- 1. Mở rộng enum FeedbackStatus (nếu giá trị 'REPLIED' chưa tồn tại)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'feedback_status'
      AND e.enumlabel = 'REPLIED'
  ) THEN
    ALTER TYPE "feedback_status" ADD VALUE 'REPLIED' AFTER 'PENDING';
  END IF;
END$$;

-- 2. Thêm các cột mới (idempotent)
ALTER TABLE "feedbacks"
  ADD COLUMN IF NOT EXISTS "type"           VARCHAR(40)    NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS "subject"        VARCHAR(255),
  ADD COLUMN IF NOT EXISTS "reply"          TEXT,
  ADD COLUMN IF NOT EXISTS "replied_at"     TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "replied_by_id"  UUID;

-- 3. Khóa ngoại repliedBy -> users
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'feedbacks_replied_by_id_fkey'
  ) THEN
    ALTER TABLE "feedbacks"
      ADD CONSTRAINT "feedbacks_replied_by_id_fkey"
      FOREIGN KEY ("replied_by_id") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END$$;

-- 4. Index cho repliedById
CREATE INDEX IF NOT EXISTS "feedbacks_replied_by_id_idx" ON "feedbacks"("replied_by_id");
