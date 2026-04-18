#!/usr/bin/env sh
# Gọi trên VPS sau khi clone repo (hoặc cron): kéo code mới và build lại stack Docker.
set -eu
ROOT="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
git pull --ff-only
docker compose -f docker-compose.yml up -d --build
