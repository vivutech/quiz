#!/usr/bin/env bash
# Deploy pending changes (M2-5 endpoints + smoke test) to server.
# Run khi server 192.168.1.199 reachable lại.
#
# Prereq:
#   - On the LAN (or VPN connected to it)
#   - sshpass installed: brew install sshpass
#   - SSH password (squiz@192.168.1.199) available
#
# Usage:
#   SSHPASS='sq192570' bash scripts/deploy-pending.sh

set -euo pipefail

SERVER="squiz@192.168.1.199"
REMOTE_DIR="/opt/squiz-sfb/squiz-sfb"
LOCAL_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

cd "$LOCAL_ROOT"

echo "→ Pre-flight: ping server"
if ! ping -c 1 -t 3 192.168.1.199 >/dev/null 2>&1; then
  echo "✗ Server unreachable. Check LAN/VPN connection."
  exit 1
fi

if [ -z "${SSHPASS:-}" ]; then
  echo "✗ SSHPASS env var required."
  exit 1
fi

TS=$(date +%Y%m%d-%H%M%S)

echo "→ [1/5] Backup server DB"
sshpass -e ssh -o StrictHostKeyChecking=no "$SERVER" "
  docker exec squiz-postgres pg_dump -Fc -U postgres squiz > /home/squiz/squiz-db-backup-$TS.dump
  ls -lh /home/squiz/squiz-db-backup-$TS.dump
"

echo "→ [2/5] Rsync code"
sshpass -e rsync -avz --delete \
  --exclude='node_modules' --exclude='.next' --exclude='dist' \
  --exclude='.git' --exclude='.turbo' --exclude='.cache' \
  --exclude='*.log' --exclude='.DS_Store' --exclude='actions-runner' \
  --exclude='.env' --exclude='.env.local' \
  -e "ssh -o StrictHostKeyChecking=no" \
  ./ "$SERVER":"$REMOTE_DIR/"

echo "→ [3/5] Rebuild api + cms + website (new deps Phase A-D)"
# Phase A-D added new packages cho cả 3 services:
#   api:     sanitize-html, docx, pdfmake
#   cms:     @tiptap/*, katex, mathlive
#   website: @tiptap/*, katex, mathlive
# Cần rebuild để pick up package.json mới trong container.
sshpass -e ssh -o StrictHostKeyChecking=no "$SERVER" "
  cd $REMOTE_DIR
  docker compose build api cms website 2>&1 | tail -15
"

echo "→ [4/5] Restart services (api will auto-apply new Prisma migrations via docker-entrypoint)"
sshpass -e ssh -o StrictHostKeyChecking=no "$SERVER" "
  cd $REMOTE_DIR
  docker compose up -d 2>&1 | tail -5
  sleep 8
  docker compose ps 2>&1 | grep -v WARN | head -10
"

echo "→ [5/5] Smoke test"
# WARNING: smoke test login dùng credential default từ seed. Production NÊN
# rotate admin password sau bootstrap + truyền qua env SMOKE_ADMIN_PASSWORD.
ADMIN_PWD="${SMOKE_ADMIN_PASSWORD:-Admin@123}"
sshpass -e ssh -o StrictHostKeyChecking=no "$SERVER" "
  echo '--- API health ---'
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://localhost:3000/api/health
  TOKEN=\$(curl -s -X POST -H 'Content-Type: application/json' -d '{\"email\":\"admin@squiz.local\",\"password\":\"$ADMIN_PWD\"}' http://localhost:3000/api/auth/login | python3 -c 'import sys,json; print(json.load(sys.stdin).get(\"accessToken\",\"\"))')
  if [ -z \"\$TOKEN\" ]; then
    echo '✗ Login failed — smoke test stopped. Check admin password.'
    exit 1
  fi
  echo '--- /api/me/courses ---'
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' -H \"Authorization: Bearer \$TOKEN\" http://localhost:3000/api/me/courses
  echo '--- /api/me/classes ---'
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' -H \"Authorization: Bearer \$TOKEN\" http://localhost:3000/api/me/classes
  echo '--- /api/me/assignments ---'
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' -H \"Authorization: Bearer \$TOKEN\" http://localhost:3000/api/me/assignments
  echo '--- Phase B: /api/practice/categories (sidebar nav) ---'
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' -H \"Authorization: Bearer \$TOKEN\" http://localhost:3000/api/practice/categories
  echo '--- Phase C: /api/reports — sample class export ---'
  CLASS_ID=\$(curl -s -H \"Authorization: Bearer \$TOKEN\" http://localhost:3000/api/classes?limit=1 | python3 -c 'import sys,json;d=json.load(sys.stdin);print((d.get(\"items\",[]) or d)[0].get(\"id\",\"\") if (d.get(\"items\",[]) or d) else \"\")' 2>/dev/null)
  if [ -n \"\$CLASS_ID\" ]; then
    curl -s -o /dev/null -w 'Excel HTTP %{http_code} (size %{size_download})\n' -H \"Authorization: Bearer \$TOKEN\" http://localhost:3000/api/reports/classes/\$CLASS_ID/grades.xlsx
    curl -s -o /dev/null -w 'PDF HTTP %{http_code} (size %{size_download})\n' -H \"Authorization: Bearer \$TOKEN\" http://localhost:3000/api/reports/classes/\$CLASS_ID/grades.pdf
  else
    echo '(skip — no class found)'
  fi
  echo '--- Website /learn/courses ---'
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://localhost:3002/learn/courses
  echo '--- Website /learn/practice (Phase A redesign) ---'
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' http://localhost:3002/learn/practice
  echo '--- CMS /dashboard/classes ---'
  curl -s -o /dev/null -w 'HTTP %{http_code}\n' -L http://localhost:3001/dashboard/classes
"

echo ""
echo "✓ Deploy complete. Backup at /home/squiz/squiz-db-backup-$TS.dump on server."
