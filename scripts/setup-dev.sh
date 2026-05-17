#!/usr/bin/env bash
# =============================================================
# setup-dev.sh — Cài đặt môi trường dev một lệnh cho sQUIZ SFB
# =============================================================
# Chạy từ thư mục gốc repo:
#   bash scripts/setup-dev.sh
#
# Các bước:
#   1. Kiểm tra Node.js 20+
#   2. Tạo .env từ env.example nếu chưa có
#   3. Cài đặt tất cả npm dependencies
#   4. Prisma generate
#   5. prisma migrate deploy (áp dụng migration thực)
#      hoặc db push nếu không có shadow DB (dev mới hoàn toàn)
#   6. prisma db seed — nạp dữ liệu mẫu
#   7. In tóm tắt tài khoản + dữ liệu mẫu
# =============================================================

set -euo pipefail

# Màu sắc terminal
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

echo -e "${BOLD}${CYAN}==============================================================${NC}"
echo -e "${BOLD}${CYAN}   sQUIZ SFB — Dev Setup                                      ${NC}"
echo -e "${BOLD}${CYAN}==============================================================${NC}"
echo ""

# ──────────────────────────────────────────────────────────────
# 1. Kiểm tra Node.js >= 20
# ──────────────────────────────────────────────────────────────
echo -e "${CYAN}[1/6] Kiểm tra Node.js...${NC}"
if ! command -v node &>/dev/null; then
  echo -e "${RED}✗  Node.js chưa được cài đặt. Cài Node.js 20+ tại https://nodejs.org${NC}"
  exit 1
fi
NODE_MAJOR=$(node -e "process.stdout.write(String(process.versions.node.split('.')[0]))")
if [ "$NODE_MAJOR" -lt 20 ]; then
  echo -e "${RED}✗  Node.js $NODE_MAJOR.x không đủ yêu cầu. Cần Node.js 20+.${NC}"
  exit 1
fi
echo -e "${GREEN}✓  Node.js $(node --version)${NC}"

# ──────────────────────────────────────────────────────────────
# 2. Tạo .env từ env.example nếu chưa có
# ──────────────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}[2/6] Kiểm tra file .env...${NC}"
if [ ! -f ".env" ]; then
  if [ -f "env.example" ]; then
    cp env.example .env
    echo -e "${YELLOW}⚠  .env chưa tồn tại — đã tạo từ env.example.${NC}"
    echo -e "${YELLOW}   Hãy kiểm tra DATABASE_URL và JWT_SECRET trong .env trước khi tiếp tục.${NC}"
    echo ""
    echo -e "  DATABASE_URL mặc định: ${BOLD}postgresql://postgres:123456@localhost:5432/squiz?schema=public${NC}"
    echo -e "  JWT_SECRET mặc định:   ${BOLD}change-me-in-production-use-long-random-string${NC}"
    echo ""
    read -rp "  Tiếp tục với cấu hình mặc định? [y/N] " confirm
    if [[ ! "$confirm" =~ ^[Yy]$ ]]; then
      echo "Hãy chỉnh .env rồi chạy lại script này."
      exit 0
    fi
  else
    echo -e "${RED}✗  Không tìm thấy env.example. Hãy tạo .env thủ công.${NC}"
    exit 1
  fi
else
  echo -e "${GREEN}✓  .env đã tồn tại${NC}"
fi

# Load DATABASE_URL từ .env
if grep -q '^DATABASE_URL=' .env; then
  export DATABASE_URL
  DATABASE_URL=$(grep '^DATABASE_URL=' .env | head -1 | cut -d'=' -f2-)
  echo -e "   DATABASE_URL: ${DATABASE_URL}"
fi

# ──────────────────────────────────────────────────────────────
# 3. Cài đặt npm dependencies
# ──────────────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}[3/6] Cài đặt npm dependencies...${NC}"
echo "  → root"
npm install --silent
echo "  → backend/"
npm install --silent --prefix backend
echo "  → frontend/cms/"
npm install --silent --prefix frontend/cms
echo "  → frontend/website/"
npm install --silent --prefix frontend/website
echo -e "${GREEN}✓  Dependencies đã cài xong${NC}"

# ──────────────────────────────────────────────────────────────
# 4. Prisma generate
# ──────────────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}[4/6] Prisma generate (tạo Prisma Client)...${NC}"
cd backend
npx prisma generate --schema prisma/schema.prisma 2>&1 | grep -E 'Generated|Error|error' || true
cd "$REPO_ROOT"
echo -e "${GREEN}✓  Prisma Client đã generate${NC}"

# ──────────────────────────────────────────────────────────────
# 5. Apply migrations + schema
# ──────────────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}[5/6] Apply database schema & migrations...${NC}"

cd backend

# Thử prisma migrate deploy trước (nếu có migration history)
if DATABASE_URL="$DATABASE_URL" npx prisma migrate deploy --schema prisma/schema.prisma 2>&1 | tee /tmp/migrate_out.txt; then
  PENDING=$(grep -c 'The following migration' /tmp/migrate_out.txt 2>/dev/null || echo "0")
  echo -e "${GREEN}✓  migrate deploy hoàn tất${NC}"
else
  MIGRATE_ERR=$(cat /tmp/migrate_out.txt)
  if echo "$MIGRATE_ERR" | grep -q 'shadow database'; then
    # Shadow DB không khả dụng → dùng db push (dev-only, an toàn cho DB mới)
    echo -e "${YELLOW}   Shadow DB không khả dụng — dùng prisma db push (dev only).${NC}"
    DATABASE_URL="$DATABASE_URL" npx prisma db push --schema prisma/schema.prisma --accept-data-loss 2>&1 | tail -5
    echo -e "${GREEN}✓  db push hoàn tất${NC}"
  else
    echo -e "${RED}✗  migrate deploy thất bại:${NC}"
    echo "$MIGRATE_ERR"
    exit 1
  fi
fi

# Apply legacy SQL patch (backfill fields, chỉ cần 1 lần — idempotent)
PATCH_FILE="prisma/migrations/20260416_legacy_backfill_question_topic_fields/migration.sql"
if [ -f "$PATCH_FILE" ]; then
  DATABASE_URL="$DATABASE_URL" npx prisma db execute \
    --file "$PATCH_FILE" \
    --schema prisma/schema.prisma 2>/dev/null || true
fi

cd "$REPO_ROOT"

# ──────────────────────────────────────────────────────────────
# 6. Seed dữ liệu mẫu
# ──────────────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}[6/6] Nạp dữ liệu mẫu (seed)...${NC}"
echo "  Seed idempotent — chạy lại nhiều lần an toàn."
cd backend
DATABASE_URL="$DATABASE_URL" npx prisma db seed --schema prisma/schema.prisma 2>&1 | tail -5
cd "$REPO_ROOT"
echo -e "${GREEN}✓  Seed hoàn tất${NC}"

# ──────────────────────────────────────────────────────────────
# Tóm tắt
# ──────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}${GREEN}══════════════════════════════════════════════════════════════${NC}"
echo -e "${BOLD}${GREEN}   ✅  Setup hoàn tất!                                         ${NC}"
echo -e "${BOLD}${GREEN}══════════════════════════════════════════════════════════════${NC}"
echo ""
echo -e "${BOLD}Tài khoản đăng nhập mẫu:${NC}"
echo ""
echo -e "  ${BOLD}ADMIN:${NC}"
echo -e "    admin@squiz.local          / Admin@123"
echo -e "    le.nam@squiz.local         / Admin@123"
echo ""
echo -e "  ${BOLD}TEACHER (giáo viên):${NC}"
echo -e "    teacher@squiz.local        / Teacher@123"
echo -e "    chau.ngo@squiz.local       / Teacher@123"
echo -e "    duc.nguyen@squiz.local     / Teacher@123"
echo -e "    hanh.tran@squiz.local      / Teacher@123"
echo -e "    tuan.dang@squiz.local      / Teacher@123"
echo -e "    thao.pham@squiz.local      / Teacher@123"
echo ""
echo -e "  ${BOLD}STUDENT (học viên):${NC}"
echo -e "    student@squiz.local        / Student@123   ← có lượt thi COMPLETED"
echo -e "    student2@squiz.local       / Student@123   ← có lượt thi PENDING_GRADING"
echo -e "    anh.ho@squiz.local         / Student@123"
echo -e "    anh.trinh@squiz.local      / Student@123"
echo -e "    dung.dinh@squiz.local      / Student@123"
echo -e "    han.ly@squiz.local         / Student@123"
echo -e "    huyen.nguyen@squiz.local   / Student@123"
echo -e "    linh.do@squiz.local        / Student@123"
echo -e "    long.vu@squiz.local        / Student@123"
echo -e "    mai.phan@squiz.local       / Student@123"
echo -e "    quang.bui@squiz.local      / Student@123"
echo -e "    thai.duong@squiz.local     / Student@123"
echo ""
echo -e "${BOLD}Dữ liệu seed đã có:${NC}"
echo "  • 3 phòng ban (Đào tạo / CNTT / Kinh tế)"
echo "  • RBAC đầy đủ (35 permissions, 3 roles)"
echo "  • 30+ câu hỏi: trắc nghiệm đơn/đa, tự luận, tin học VP, bảo hiểm"
echo "  • 10 đề thi PRACTICE/MOCK (tiếng Anh, CNTT, bảo hiểm)"
echo "  • 6 cuộc thi: 2 đang diễn ra, 2 sắp bắt đầu (pre-register), 1 featured"
echo "    - English Sprint (đang diễn ra)"
echo "    - CNTT Sprint (đang diễn ra)"
echo "    - Olympic Tin học VP (sắp mở, cho phép ghi danh)"
echo "    - BH Chứng chỉ Đại lý Q2 (featured, cho phép ghi danh)"
echo "    - Đại hội Kiến thức Tổng hợp (featured, sắp mở)"
echo "    - Demo Ghi danh & Nhắc giờ (24h tới, 5 học viên đã ghi danh)"
echo "  • Lượt thi mẫu: COMPLETED + PENDING_GRADING"
echo "  • 5 ghi danh cuộc thi mẫu"
echo "  • 2 feedback mẫu"
echo ""
echo -e "${BOLD}Khởi động dự án:${NC}"
echo "  npm run dev"
echo ""
echo -e "  API:     ${CYAN}http://localhost:4000/api${NC}"
echo -e "  Swagger: ${CYAN}http://localhost:4000/api/docs${NC}"
echo -e "  CMS:     ${CYAN}http://localhost:4001${NC}"
echo -e "  Website: ${CYAN}http://localhost:4002${NC}"
echo ""
