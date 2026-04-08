# Luồng: Hành chính triển khai (môi trường, Docker, dev, kiểm thử)

## 1. Kiến trúc chạy mặc định (dev)

| Thành phần | Vai trò | Cổng mặc định |
|------------|---------|----------------|
| **API** (NestJS) | REST + Socket.IO | `3000` — mọi route REST có prefix `/api` |
| **CMS** (Next.js) | Quản trị | `3001` |
| **Website** (Next.js) | Học viên | `3002` |
| **PostgreSQL** | DB | `5432` |

- Website/CMS gọi API qua **rewrite Next**: trình duyệt gọi `http://localhost:<cms|web>/api/...` → proxy tới API (xem `next.config.mjs` từng app).
- **Socket.IO** gắn trực tiếp process API — client cần biết **origin HTTP của API** (thường `http://localhost:3000`), không đi qua rewrite WebSocket; dùng `NEXT_PUBLIC_SOCKET_ORIGIN` / `NEXT_PUBLIC_API_ENGINE_PORT`.

## 2. Case & hướng dẫn sử dụng

### Case A — Chạy lần đầu trên máy dev

1. Cài **Node 20+**, **PostgreSQL** (hoặc Docker chỉ DB).
2. Copy `env.example` → `.env` ở **thư mục gốc repo**, chỉnh `DATABASE_URL` / mật khẩu DB.
3. Từ thư mục gốc: `npm run setup` — Prisma generate, push schema, **seed** tài khoản mẫu.
4. Chạy cả stack: `npm run dev` — đọc `scripts/dev.cjs` (có thể khởi Redis Docker nếu cấu hình `REDIS_URL`).

### Case B — Chỉ chạy Website (hoặc CMS) một mình

1. `cd frontend/website && npm install && npm run dev` (tương tự `frontend/cms`).
2. API phải đang chạy; trong `.env.local` có thể set:
   - `API_INTERNAL_PORT=3000` **hoặc** `API_INTERNAL_BASE=http://127.0.0.1:3000` — dùng cho rewrite Next (`next.config.mjs` → proxy `/api`).
   - `NEXT_PUBLIC_SOCKET_ORIGIN=http://localhost:3000` nếu Socket.IO không nối được (xem `frontend/website/lib/realtime.ts`).

### Case C — Docker Compose (full stack)

1. `docker compose up -d` từ gốc repo (theo `docker-compose.yml`).
2. Chạy seed: `docker compose run --rm seed` (hoặc script tương đương trong README).
3. Truy cập API qua port map; website/cms map ra `WEBSITE_PORT` / `CMS_PORT`.

### Case D — Kiểm tra nhanh sau khi deploy

1. `GET /api/health/live` — liveness (Docker healthcheck dùng endpoint này).
2. `GET /api/health/auth-db` — kiểm tra kết nối DB + có user seed hay không (hữu ích khi login lỗi).
3. `GET /api/docs` — Swagger.
4. Đăng nhập + một thao tác nhỏ trên CMS (ví dụ xem `/dashboard` có gọi `/health`).

### Case E — Đồng bộ CORS

- Biến `CORS_ORIGIN` trong `.env` API nên gồm `http://localhost:3001` và `http://localhost:3002` (hoặc domain thật).

## 3. Tài liệu liên quan trong repo

| Tài liệu | Nội dung |
|----------|----------|
| [`../erd-squiz-sfb.md`](../erd-squiz-sfb.md) | ERD + luồng tổng |
| [`../qa-checklist.md`](../qa-checklist.md) | Checklist QA theo nhóm A–G |
| [`README.md`](../../README.md) (gốc repo) | Cài đặt, cổng, seed account |

## 4. Xử lý sự cố thường gặp

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| Login 401 nhưng đúng mật khẩu | DB chưa seed / API trỏ DB khác — `npm run setup`, kiểm tra `DATABASE_URL`. |
| Website gọi sai API | Kiểm tra rewrite + `API_INTERNAL_BASE` trong Docker; dev dùng `scripts/dev.cjs`. |
| Socket không kết nối | Mở đúng origin API; kiểm tra firewall; JWT còn hạn. |
