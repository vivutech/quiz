ALTER TABLE "topics"
ADD COLUMN IF NOT EXISTS "code" VARCHAR(32);

ALTER TABLE "questions"
ADD COLUMN IF NOT EXISTS "source_question_id" VARCHAR(120);

ALTER TABLE "questions"
ADD COLUMN IF NOT EXISTS "pool_path" VARCHAR(500);

WITH topic_base AS (
  SELECT
    t.id,
    UPPER(REGEXP_REPLACE(REGEXP_REPLACE(COALESCE(t.name, ''), '[^A-Za-z0-9]+', '-', 'g'), '(^-+|-+$)', '', 'g')) AS raw_code
  FROM "topics" t
),
topic_norm AS (
  SELECT
    id,
    LEFT(CASE WHEN raw_code = '' THEN 'TOPIC' ELSE raw_code END, 27) AS base_code
  FROM topic_base
),
topic_dedup AS (
  SELECT
    id,
    CASE
      WHEN ROW_NUMBER() OVER (PARTITION BY base_code ORDER BY id) = 1 THEN base_code
      ELSE LEFT(base_code, 27) || '-' || LPAD((ROW_NUMBER() OVER (PARTITION BY base_code ORDER BY id) - 1)::text, 4, '0')
    END AS final_code
  FROM topic_norm
)
UPDATE "topics" t
SET "code" = LEFT(d.final_code, 32)
FROM topic_dedup d
WHERE t.id = d.id
  AND COALESCE(BTRIM(t."code"), '') = '';

UPDATE "questions" q
SET "pool_path" = CONCAT(c."name", ' / ', t."name")
FROM "topics" t
JOIN "categories" c ON c."id" = t."category_id"
WHERE q."topic_id" = t."id"
  AND q."pool_path" IS NULL;

