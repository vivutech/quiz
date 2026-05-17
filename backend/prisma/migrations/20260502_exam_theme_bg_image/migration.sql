-- ExamTheme: thêm field ảnh nền + opacity
-- bg_image_url     TEXT NULL          — URL ảnh nền (S3 hoặc CDN)
-- bg_image_opacity FLOAT DEFAULT 0.3  — opacity 0..1 của layer ảnh phía trên gradient
ALTER TABLE "exam_themes"
  ADD COLUMN IF NOT EXISTS "bg_image_url" TEXT,
  ADD COLUMN IF NOT EXISTS "bg_image_opacity" DOUBLE PRECISION NOT NULL DEFAULT 0.3;
