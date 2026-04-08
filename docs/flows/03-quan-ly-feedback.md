# Luồng: Quản lý phản hồi (Feedback)

## 1. Tổng quan

- **Mục đích:** học viên gửi ý kiến / khiếu nại; quản trị theo dõi và **đánh dấu đã xử lý**.
- **Thực thể:** `feedbacks` — `status`: PENDING | RESOLVED, `resolved_at`.

## 2. API

| Phương thức | Đường dẫn | Ai dùng | Mô tả |
|-------------|-----------|---------|--------|
| `POST` | `/api/feedbacks` | Đã đăng nhập | Gửi phản hồi — body `{ "content": "..." }` |
| `GET` | `/api/feedbacks` | ADMIN, TEACHER | Danh sách |
| `PATCH` | `/api/feedbacks/:id/resolve` | ADMIN | Đánh dấu RESOLVED |

Code: `backend/src/feedbacks/feedbacks.controller.ts`.

## 3. Case & hướng dẫn sử dụng

### Case A — Học viên gửi phản hồi (Website)

1. Đăng nhập website (`/login`).
2. Vào **Hồ sơ / học tập** — trang có form gửi feedback (trong repo: `/learn/profile`).
3. Nhập nội dung → Gửi.
4. Trạng thái ban đầu trong DB: **PENDING**.

### Case B — Admin xem và xử lý (CMS)

1. Đăng nhập CMS bằng **ADMIN**.
2. Vào **Phản hồi** (`/dashboard/feedbacks`).
3. Đọc từng ý kiến; khi đã xử lý xong → dùng chức năng **Resolve** (gọi `PATCH .../resolve`) — trạng thái chuyển **RESOLVED**, có `resolved_at`.

### Case C — Giáo viên chỉ xem danh sách

- `GET /api/feedbacks` cho phép **TEACHER** (theo controller) — dùng để theo dõi, không nhất thiết có quyền resolve (resolve chỉ **ADMIN**).

### Case D — Gọi API thủ công (Postman)

1. Lấy JWT qua `/api/auth/login`.
2. `POST /api/feedbacks` + Bearer token + JSON `{ "content": "Nội dung test" }`.

## 4. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| `401` khi gửi feedback | Chưa đăng nhập hoặc token hết hạn — đăng nhập lại. |
| Không thấy resolve | Chỉ **ADMIN** mới gọi được `PATCH .../resolve` — kiểm tra vai trò. |
