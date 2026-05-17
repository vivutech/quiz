-- Topic.iconCode — admin chooses an icon from the @ant-design/icons catalog
-- (curated list in frontend/lib/topic-icons.ts). Used as inline avatar in
-- listings + topic detail. Falls back to emoji book when null.

ALTER TABLE "topics" ADD COLUMN IF NOT EXISTS "icon_code" VARCHAR(64);
