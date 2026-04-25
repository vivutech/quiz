-- Migration: User profile extended fields
-- Adds social networking fields to the users table

CREATE TYPE "user_gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

ALTER TABLE "users"
  ADD COLUMN "avatar_url"    VARCHAR(1000),
  ADD COLUMN "cover_url"     VARCHAR(1000),
  ADD COLUMN "bio"           VARCHAR(500),
  ADD COLUMN "location"      VARCHAR(100),
  ADD COLUMN "date_of_birth" DATE,
  ADD COLUMN "gender"        "user_gender",
  ADD COLUMN "website"       VARCHAR(500),
  ADD COLUMN "social_links"  JSONB;
