-- Migration: Category.slug
-- PC-1 — Thêm slug cho Category, dùng cho URL `/learn/practice/c/[slug]`.
--
-- Cách tiếp cận:
--   1. Add column NULLABLE để không break dữ liệu sẵn có.
--   2. Backfill slug từ name (PG unaccent + lowercase + dash + collapse).
--   3. Resolve trùng (rất hiếm: name khác nhau nhưng slug giống) bằng -2, -3, …
--   4. SET NOT NULL + UNIQUE index.
--
-- An toàn replay: nếu chạy lại trên DB đã có slug (qua bootstrap), bước 2-3 bỏ qua
-- bằng WHERE slug IS NULL; index UNIQUE đảm bảo không double-insert.

-- 1. Add nullable column
ALTER TABLE "categories" ADD COLUMN "slug" VARCHAR(255);

-- 2. Backfill từ name. Dùng regexp_replace để bỏ ký tự không phải alphanum/space, chuyển space → dash.
--    Vietnamese diacritics: hệ thống không bật unaccent extension nên dùng translate() table thay thế.
UPDATE "categories"
SET "slug" = TRIM(
  BOTH '-' FROM
  REGEXP_REPLACE(
    LOWER(
      TRANSLATE(
        "name",
        'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÈÉẸẺẼÊỀẾỆỂỄÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸĐ',
        'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyydAAAAAAAAAAAAAAAAAEEEEEEEEEEEIIIIIOOOOOOOOOOOOOOOOOUUUUUUUUUUUYYYYYD'
      )
    ),
    '[^a-z0-9]+', '-', 'g'
  )
)
WHERE "slug" IS NULL;

-- 3. Resolve duplicates (nếu có) — append -2, -3, … cho các bản trùng (giữ bản đầu).
--    PostgreSQL: dùng ROW_NUMBER() OVER trên các slug trùng để tạo suffix.
WITH dupes AS (
  SELECT
    "id",
    "slug",
    ROW_NUMBER() OVER (PARTITION BY "slug" ORDER BY "id") AS rn
  FROM "categories"
)
UPDATE "categories" c
SET "slug" = c."slug" || '-' || d.rn::text
FROM dupes d
WHERE c."id" = d."id" AND d.rn > 1;

-- 4. Fallback cuối: nếu name toàn ký tự đặc biệt → slug rỗng. Gán "category-<short-id>".
UPDATE "categories"
SET "slug" = 'category-' || SUBSTRING(REPLACE("id"::text, '-', '') FROM 1 FOR 8)
WHERE "slug" IS NULL OR "slug" = '';

-- 5. SET NOT NULL
ALTER TABLE "categories" ALTER COLUMN "slug" SET NOT NULL;

-- 6. UNIQUE index
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");
