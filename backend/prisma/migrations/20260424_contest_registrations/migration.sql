-- Pre-registration cho Cuộc thi: cho phép học viên ghi danh trước
-- khi cuộc thi bắt đầu, nhận thông báo nhắc giờ.

ALTER TABLE "contests"
  ADD COLUMN "allow_pre_register" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "show_registrants"    BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "register_deadline"   TIMESTAMPTZ(6);

CREATE TABLE "contest_registrations" (
  "id"                 UUID         NOT NULL,
  "contest_id"         UUID         NOT NULL,
  "user_id"            UUID         NOT NULL,
  "registered_at"      TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "cancelled_at"       TIMESTAMPTZ(6),
  "notified_start_at"  TIMESTAMPTZ(6),
  CONSTRAINT "contest_registrations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "contest_registrations_contest_id_user_id_key"
  ON "contest_registrations"("contest_id", "user_id");
CREATE INDEX "contest_registrations_user_id_idx"
  ON "contest_registrations"("user_id");
CREATE INDEX "contest_registrations_contest_id_cancelled_at_idx"
  ON "contest_registrations"("contest_id", "cancelled_at");

ALTER TABLE "contest_registrations"
  ADD CONSTRAINT "contest_registrations_contest_id_fkey"
  FOREIGN KEY ("contest_id") REFERENCES "contests"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "contest_registrations"
  ADD CONSTRAINT "contest_registrations_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
