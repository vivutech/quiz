#!/bin/sh
set -e
echo "[api] prisma db push …"
n=0
until npx prisma db push --skip-generate --accept-data-loss; do
  n=$((n + 1))
  if [ "$n" -ge 15 ]; then
    echo "[api] prisma db push thất bại sau $n lần thử"
    exit 1
  fi
  echo "[api] thử lại prisma db push sau 3s ($n/15)…"
  sleep 3
done
echo "[api] apply legacy SQL patch …"
npx prisma db execute --file prisma/migrations/20260416_legacy_backfill_question_topic_fields/migration.sql --schema prisma/schema.prisma
exec node dist/main.js
