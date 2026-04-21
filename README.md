# sQUIZ SFB — AI HTT Luyện thi

## Cấu trúc

| Thư mục | Mô tả |
|---------|--------|
| `docs/` | ERD Markdown + migration SQL PostgreSQL (tham chiếu / DBA) |
| `backend/` | API NestJS + Prisma |
| `frontend/cms/` | CMS — cổng mặc định **3001** (`CMS_PORT` trong `.env`) |
| `frontend/website/` | Website học viên — cổng mặc định **3002** (`WEBSITE_PORT`) |

## Yêu cầu

- Node.js 20+
- PostgreSQL (local hoặc Docker)

## Cấu hình môi trường (`.env` ở thư mục gốc)

Sao chép `env.example` → `.env` và chỉnh nếu cần.

Mặc định trong `env.example`:

- **API:** `PORT=3000`
- **CMS / Website:** `CMS_PORT=3001`, `WEBSITE_PORT=3002` — dùng chung khi chạy `npm run dev` ở gốc (script đọc `.env` và gán `PORT` cho từng Next.js)
- **PostgreSQL:** `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` và **`DATABASE_URL`** (chuỗi kết nối Prisma)

Nếu đổi `PORT`, `CMS_PORT` hoặc `WEBSITE_PORT`, hãy cập nhật **`NEXT_PUBLIC_API_URL`** (trỏ đúng cổng API) và **`CORS_ORIGIN`** (danh sách origin CMS + website) cho khớp.

Ví dụ:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=123456
DB_NAME=squiz
DATABASE_URL=postgresql://postgres:123456@localhost:5432/squiz?schema=public
```

**Tạo database:** trên PostgreSQL tạo database tên `squiz` (hoặc dùng Docker Compose bên dưới — đã tạo sẵn DB `squiz`).

## Cài đặt dependency (lần đầu)

```bash
npm run install:all
```

Hoặc: `npm install` ở root, rồi `npm install` trong `backend/`, `frontend/cms/`, `frontend/website/`.

## Setup database (migrate Prisma + seed mẫu)

Cần file `.env` ở **thư mục gốc** (đã copy từ `env.example`).

```bash
npm run setup
```

Lệnh này chạy: `prisma generate` → `prisma db push` → `prisma db seed`.

**Tài khoản seed (đăng nhập thử):**

| Email | Mật khẩu | Vai trò |
|--------|-----------|---------|
| `admin@squiz.local` | `Admin@123` | ADMIN |
| `le.nam@squiz.local` | `Admin@123` | ADMIN |
| `teacher@squiz.local` | `Teacher@123` | TEACHER |
| `chau.ngo@squiz.local` | `Teacher@123` | TEACHER |
| `duc.nguyen@squiz.local` | `Teacher@123` | TEACHER |
| `hanh.tran@squiz.local` | `Teacher@123` | TEACHER |
| `tuan.dang@squiz.local` | `Teacher@123` | TEACHER |
| `thao.pham@squiz.local` | `Teacher@123` | TEACHER |
| `student@squiz.local` | `Student@123` | STUDENT |
| `student2@squiz.local` | `Student@123` | STUDENT |
| `anh.ho@squiz.local` | `Student@123` | STUDENT |
| `anh.trinh@squiz.local` | `Student@123` | STUDENT |
| `dung.dinh@squiz.local` | `Student@123` | STUDENT |
| `han.ly@squiz.local` | `Student@123` | STUDENT |
| `huyen.nguyen@squiz.local` | `Student@123` | STUDENT |
| `linh.do@squiz.local` | `Student@123` | STUDENT |
| `long.vu@squiz.local` | `Student@123` | STUDENT |
| `mai.phan@squiz.local` | `Student@123` | STUDENT |
| `quang.bui@squiz.local` | `Student@123` | STUDENT |
| `thai.duong@squiz.local` | `Student@123` | STUDENT |

**Dữ liệu mẫu:** phòng ban, danh mục/chủ đề, tag, nhiều câu hỏi (trắc nghiệm một/một đa đáp, tự luận, tin học VP…), một **đề thi đã publish**, lượt làm bài mẫu, feedback, job import demo. Chạy lại `npm run setup` an toàn (seed idempotent theo tiền tố `SEED:`).

## Chạy toàn bộ dự án (API + CMS + Website)

```bash
npm run dev
```

Một lệnh khởi động (nếu `.env` có **`REDIS_URL`**, script sẽ chạy `docker compose up -d redis` trước rồi chờ cổng Redis mở):

- **API:** [http://localhost:3000/api](http://localhost:3000/api) — Swagger [http://localhost:3000/api/docs](http://localhost:3000/api/docs)
- **CMS:** [http://localhost:3001](http://localhost:3001)
- **Website:** [http://localhost:3002](http://localhost:3002)

Biến môi trường được nạp từ `.env` gốc (kể cả `NEXT_PUBLIC_API_URL` cho Next.js).

### Chạy từng phần riêng (tuỳ chọn)

**Backend**

```bash
cd backend
npm run start:dev
```

**CMS / Website:** có thể dùng `frontend/*/env.local.example` → `.env.local` nếu chạy `npm run dev` trong từng thư mục (không qua `npm run dev` ở root). Khi đó đặt biến **`PORT`** (ví dụ `3001` / `3002`) trong shell hoặc `.env.local` vì Next.js đọc `PORT` cho `next dev` / `next start`.

## Docker

### Một lệnh: backend + frontend + hạ tầng

Trong **thư mục gốc repo** (nơi có `docker-compose.yml`), tạo `.env` (có thể copy `env.docker.example` → `.env`, chỉnh `JWT_SECRET` và cổng nếu cần), rồi:

```bash
docker compose up -d
```

(Tương đương: `npm run docker:stack` — cũng chỉ gọi `docker compose up -d`.)

Lệnh này **không** được gõ thêm tên service phía sau (ví dụ đừng viết `postgres redis`…). Khi đó Compose khởi động **toàn bộ**:

| Thành phần | Service trong Compose |
|------------|------------------------|
| **Backend** (NestJS API) | `api` |
| **Frontend CMS** (Next.js) | `cms` |
| **Frontend website** (Next.js) | `website` |
| PostgreSQL, Redis, MinIO, RabbitMQ | `postgres`, `redis`, `minio`, `rabbitmq` (+ `minio-setup` tạo bucket) |

Lần đầu chạy (chưa có image), Compose **tự build** `api`, `cms`, `website` từ `Dockerfile` rồi chạy. Nếu đã có image cũ và bạn **vừa sửa code**, cần build lại: `docker compose up -d --build` hoặc `npm run docker:up` hoặc `stack-up.cmd` / `./stack-up.sh` / `make up`.

Sau khi container lên (lần đầu API chạy `prisma db push`, có thể ~1 phút):

- **API:** `http://localhost:3000/api` — Swagger `http://localhost:3000/api/docs`
- **CMS:** `http://localhost:3001`
- **Website:** `http://localhost:3002`
- **MinIO console:** `http://localhost:9001` (`minio` / `minio12345`)
- **RabbitMQ UI:** `http://localhost:15672` (`squiz` / `squiz`)

Seed dữ liệu mẫu (một lần):

- **Khuyến nghị (luôn chạy được):** dùng service `seed` (không phụ thuộc `api` đang Up):

```bash
npm run docker:seed
```

Hoặc thủ công: `docker compose up -d postgres` rồi `docker compose run --rm seed`.

- **Nếu container `api` đang chạy:** bạn có thể chạy trực tiếp: `docker compose exec api npx prisma db seed`.

Dừng stack: `npm run docker:down` hoặc `docker compose down`.

**Ghi chú:** `NEXT_PUBLIC_API_URL` trong `.env` được truyền **lúc build** image Next.js — nếu đổi cổng API, chạy lại `docker compose build cms website` (hoặc `docker compose up --build`). Trình duyệt trên máy host vẫn gọi API qua `http://localhost:<PORT>` nên URL đó phải khớp cổng đã publish.

**Lưu ý:** Schema DB trong container do entrypoint API (`prisma db push`) tạo. File `docs/migrations/001_init_squiz_sfb_erd.sql` dùng tham chiếu / triển khai thủ công.

### Chỉ chạy Docker cho DB / Redis / MinIO / RabbitMQ (không có api, cms, website)

Chỉ dùng khi bạn **tự chạy** backend và frontend trên máy (`npm run dev`) nhưng muốn các dịch vụ nền bằng container:

```bash
docker compose up -d postgres redis minio rabbitmq
```

**Cảnh báo:** Nếu gõ `docker compose up -d postgres redis minio rabbitmq` thì **sẽ không** khởi động `api`, `cms`, `website`. Muốn cả project trong Docker thì chỉ dùng `docker compose up -d` (không liệt kê service).

**Lỗi `dependency api failed` / `api` không healthy:** Xem log: `docker compose logs api --tail 80`. Image API dùng Alpine + **OpenSSL** cho Prisma; sau khi đổi `Dockerfile` / `schema.prisma` cần **`docker compose build api --no-cache`** rồi `docker compose up -d`. Healthcheck gọi `GET /api/health/live`; `cms`/`website` chờ `api` healthy.

## Tài liệu ERD

Xem `docs/erd-squiz-sfb.md`.
