# Luồng: Lưu trữ file (MinIO / S3) & file nộp bài

## 1. Tổng quan

- **Mục đích:** upload file **trực tiếp** lên object storage (không đẩy file qua API Nest làm trung gian), sau đó **đăng ký metadata** vào bảng **`submission_files`** gắn với lượt thi + câu hỏi.
- **Thực thể:** `submission_files` — `storage_url`, `file_name`, `attempt_id`, `question_id`, …

## 2. API

| Bước | Phương thức | Đường dẫn |
|------|-------------|-----------|
| Xin URL upload | `GET` | `/api/storage/presign?key=...&contentType=...` (tùy chọn `&expires=<giây>`, mặc định 3600) |
| Upload file | `PUT` | URL trả về trong `uploadUrl` (client gọi trực tiếp) |
| Ghi nhận bản ghi | `POST` | `/api/attempts/:attemptId/submissions` — body: `questionId`, `storageUrl`, `fileName`, … |
| Xem trong lượt | `GET` | `/api/attempts/:id` — có `submissionFiles` |

Code: `backend/src/storage/`, `backend/src/exam-attempts/` (đăng ký file).

## 3. Biến môi trường (backend)

Cần cấu hình tối thiểu (xem `env.example` gốc repo):

- `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`
- `S3_PUBLIC_BASE_URL` — nếu có, presign trả thêm `publicUrl` thuận tiện cho link tải/xem

Nếu thiếu cấu hình, presign có thể lỗi — xem log backend.

## 4. Case & hướng dẫn sử dụng

### Case A — Học viên đính kèm file ở câu tự luận (Website)

1. Đang ở `/learn/attempt/[attemptId]` với câu **ESSAY** (hoặc luồng có upload).
2. Bấm chọn file → frontend:
   - gọi `GET /api/storage/presign` với `key` duy nhất (ví dụ `attempts/<attemptId>/<questionId>/...`);
   - `PUT` file lên `uploadUrl`;
   - gọi `POST /api/attempts/:attemptId/submissions` với `storageUrl` (thường dùng `publicUrl` hoặc key).
3. Trang hiển thị danh sách file đã nộp (từ `submissionFiles`).

### Case B — Kiểm tra bằng Postman (dev)

1. Login lấy JWT.
2. `GET /api/storage/presign?key=test/demo.txt&contentType=text/plain` + Bearer (mọi role **ADMIN** / **TEACHER** / **STUDENT** đều được).
3. Dùng tool/client `PUT` nội dung lên `uploadUrl`.
4. `POST /api/attempts/<uuid>/submissions` với JSON metadata.

### Case C — Giáo viên xem file khi chấm

1. Mở chi tiết lượt chấm — nếu UI hiển thị link/JSON đáp án, có thể mở `storageUrl` (phải là URL public hoặc có cơ chế signed GET — tuỳ triển khai; hiện lưu chuỗi URL đã đăng ký).

## 5. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| Presign lỗi `S3/MinIO chưa cấu hình` | Thiếu `S3_ENDPOINT` / `S3_ACCESS_KEY` / `S3_SECRET_KEY` — xem `env.example` và log API. |
| PUT upload 403 | Sai key/policy, hết hạn URL, hoặc `Content-Type` không khớp. |
| `POST submissions` 400 | `questionId` không thuộc lượt; hoặc lượt không còn `IN_PROGRESS`. |
