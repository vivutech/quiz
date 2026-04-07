#!/bin/sh
set -e
echo "[api] prisma db push …"
n=0
until npx prisma db push --skip-generate; do
  n=$((n + 1))
  if [ "$n" -ge 15 ]; then
    echo "[api] prisma db push thất bại sau $n lần thử"
    exit 1
  fi
  echo "[api] thử lại prisma db push sau 3s ($n/15)…"
  sleep 3
done
exec node dist/main.js
