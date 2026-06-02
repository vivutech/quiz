#!/bin/sh
set -e

# 1. Migration deploy trước — handle các change có data-transformation
#    (vd: add NOT NULL column + backfill từ name). Sau khi migration deploy
#    xong, DB consistent với schema.prisma.
echo "[api] prisma migrate deploy …"
n=0
until npx prisma migrate deploy --schema prisma/schema.prisma; do
  n=$((n + 1))
  if [ "$n" -ge 15 ]; then
    echo "[api] prisma migrate deploy thất bại sau $n lần thử"
    exit 1
  fi
  echo "[api] thử lại migrate deploy sau 3s ($n/15)…"
  sleep 3
done

# 2. (vbsec M7) ĐÃ BỎ `prisma db push --accept-data-loss`.
#    Lệnh này chạy mỗi lần khởi động có thể TỰ DROP cột/bảng khi schema.prisma
#    lệch DB (vd rollback code) → mất dữ liệu thật âm thầm. Nguồn chân lý duy
#    nhất là `migrate deploy` ở bước 1; mọi thay đổi schema phải đi qua migration.

echo "[api] apply legacy SQL patch …"
npx prisma db execute --file prisma/migrations/20260416_legacy_backfill_question_topic_fields/migration.sql --schema prisma/schema.prisma
exec node dist/main.js
