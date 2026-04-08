# Luồng: Đăng nhập & nhật ký hệ thống

## 1. Tổng quan

- **Mục đích:** xác thực người dùng bằng **JWT**; ghi nhật ký đăng nhập trong **`system_logs`**.
- **Thực thể:** `users` (mật khẩu bcrypt, vai trò, trạng thái), `system_logs` (`action`, `endpoint`, thời gian).

## 2. API & module

| Phương thức | Đường dẫn | Mô tả |
|-------------|-----------|--------|
| `POST` | `/api/auth/login` | Body JSON: `{ "email": "...", "password": "..." }` → `{ accessToken, user }` |

- Code: `backend/src/auth/` (controller, service, DTO).
- Sau khi đăng nhập, client lưu `accessToken` (website/CMS dùng `localStorage`) và gửi header:  
  `Authorization: Bearer <accessToken>` cho mọi API cần đăng nhập.

## 3. Case & hướng dẫn sử dụng

### Case A — Đăng nhập CMS (Quản trị / Giáo viên)

1. Mở trình duyệt: `http://localhost:3001/login` (hoặc cổng `CMS_PORT` trong `.env`).
2. Nhập email / mật khẩu tài khoản seed (ví dụ admin: `admin@squiz.local` / `Admin@123` — xem README repo sau `npm run setup`).
3. Sau khi thành công, CMS chuyển vào dashboard; token được dùng cho các API kế tiếp.

### Case B — Đăng nhập Website (Học viên)

1. Mở: `http://localhost:3002/login`.
2. Dùng tài khoản **STUDENT** (ví dụ `student@squiz.local` / `Student@123`).
3. Chuyển tới khu vực **Học** (`/learn`).

### Case C — Gọi API từ Swagger / Postman / curl

1. `POST http://localhost:3000/api/auth/login`  
   Header: `Content-Type: application/json`  
   Body: `{"email":"admin@squiz.local","password":"Admin@123"}`
2. Copy `accessToken` từ response.
3. Gọi API khác với: `Authorization: Bearer <accessToken>`.

### Case D — Kiểm tra nhật ký LOGIN

- Sau mỗi lần đăng nhập thành công, backend tạo bản ghi **LOGIN** trong `system_logs` (kèm endpoint dạng `POST /api/auth/login`).
- **CMS:** mở trang **System logs** (`/dashboard/system-logs`) để xem (nếu đã triển khai UI; dữ liệu nằm trong bảng `system_logs`).

## 4. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| `401` "Email hoặc mật khẩu không đúng" | Kiểm tra DB đã **seed** (`npm run setup` từ thư mục gốc); đảm bảo API và Prisma cùng `DATABASE_URL`. |
| Không đăng nhập được từ website nhưng Swagger được | Kiểm tra website gọi đúng API (rewrite `/api`); CORS `CORS_ORIGIN` có `http://localhost:3002`. |
| Tài khoản `INACTIVE` | Cập nhật `users.status` = `ACTIVE` qua CMS/API user (ADMIN). |

**Chẩn đoán nhanh (môi trường dev):** `GET /api/health/auth-db` — xem có user seed hay không.  
**Script:** trong thư mục `backend`: `npm run verify:auth`.
