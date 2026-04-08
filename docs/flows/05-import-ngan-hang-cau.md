# Luồng: Import ngân hàng câu (Import jobs)

## 1. Tổng quan

- **Mục đích:** nhập hàng loạt câu từ **một URL trả về JSON** (mảng object), có **job** để theo dõi trạng thái và lỗi từng dòng.
- **Thực thể:** `import_jobs` — `PENDING` → `PROCESSING` → `DONE` / `FAILED`.

## 2. API

| Phương thức | Đường dẫn | Mô tả |
|-------------|-----------|--------|
| `POST` | `/api/import-jobs` | Body: `{ "sourceFileUrl": "https://..." }` — URL phải **GET** được và trả JSON mảng |
| `GET` | `/api/import-jobs` | Danh sách job |
| `POST` | `/api/import-jobs/:id/process` | **Xử lý đồng bộ** trong request — tải JSON, insert `questions` |

Quyền: thường **ADMIN**, **TEACHER** (xem Swagger).  
Code: `backend/src/import-jobs/import-jobs.service.ts` — parse từng phần tử mảng.

## 3. Định dạng JSON (tối thiểu)

Mỗi phần tử trong mảng nên có (theo service):

- `topicId` (UUID, bắt buộc)
- `type` (enum `QuestionType`, bắt buộc)
- `content` (string, bắt buộc)
- Tuỳ chọn: `difficulty`, `options`, `correctAnswer`, `sampleAnswer`, `explanation`, `mediaUrls`

Nếu một dòng lỗi → ghi vào `errorReport`, các dòng khác vẫn có thể import được.

## 4. Case & hướng dẫn sử dụng

### Case A — Import từ file host tĩnh (dev)

1. Chuẩn bị file `.json` đặt ở chỗ có URL public (hoặc dùng dịch vụ paste raw).
2. Đăng nhập CMS → **Import jobs** (`/dashboard/import-jobs`).
3. **Tạo job** — dán `sourceFileUrl`.
4. Bấm **Process** (hoặc gọi API `POST .../process`) — chờ kết quả **DONE** / **FAILED**.
5. Mở chi tiết job xem `result_summary`, `error_report`.

### Case B — Chỉ người tạo job được process (hoặc ADMIN)

- Service kiểm tra `createdById` — **ADMIN** có thể xử lý job của người khác (xem code `processJob`).

### Case C — Import lặp lại an toàn

- Không có “upsert theo mã câu” mặc định trong flow import đơn giản — mỗi lần process có thể **thêm câu mới**. Nếu cần idempotent, phải mở rộng logic (ngoài phạm vi mô tả ngắn).

## 5. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| `FAILED` / timeout tải URL | URL phải trả **200** và body là **mảng JSON**; kiểm tra firewall, HTTPS, CORS (server backend gọi `fetch` ra ngoài). |
| `topicId` không tồn tại | Tạo chủ đề trước trong CMS; copy đúng UUID. |
| Không insert được câu nào | Xem `errorReport.messages` trong job. |

## 6. Ghi chú kiến trúc

- **Worker RabbitMQ** có thể tách bước sau; hiện tại xử lý **trong API** khi gọi `/process`.
