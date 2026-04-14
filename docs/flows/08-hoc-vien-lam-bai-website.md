# Luồng: Học viên làm bài (Website)

## 1. Tổng quan

- **Mục đích:** vào đề đã publish, **mở lượt thi**, **lưu nháp** (REST + Socket tùy chọn), **đếm ngược thời gian**, **nộp bài**; khi mất mạng có cơ chế **queue cục bộ** và đồng bộ lại.
- **Thực thể:** `exam_attempts`, `exam_attempt_questions`, `attempt_details` (sau submit).

## 2. Trạng thái lượt thi (thực tế triển khai)

- `IN_PROGRESS` — đang làm.
- `EXPIRED` — hết giờ (server áp khi mở chi tiết / lưu / nộp nếu quá `time_limit_mins`).
- `COMPLETED` — đã nộp, chấm xong phần tự động.
- `PENDING_GRADING` — đã nộp, còn câu cần chấm tay.

## 3. API chính

| Bước | Phương thức | Đường dẫn |
|------|-------------|-----------|
| Danh sách đề (publish) | `GET` | `/api/exams` |
| Bắt đầu / tiếp tục | `POST` | `/api/exams/:examId/attempts/start` |
| Chi tiết lượt | `GET` | `/api/attempts/:id` — có `startTime`, `exam.timeLimitMins`, `submissionFiles` |
| Lưu nháp | `PATCH` | `/api/attempts/:id/answers` — body `{ "answersState": { ... } }` |
| Nộp bài | `POST` | `/api/attempts/:id/submit` |
| Lịch sử của tôi | `GET` | `/api/attempts/me` |

### Nhóm hiển thị theo Phần / Pool (Website)

- Website hiển thị câu theo 3 tầng: **Phần thi → Pool (mã pool) → Danh sách câu**.
- Dữ liệu cần cho UI lấy từ `GET /api/attempts/:id`:
  - `examAttemptQuestions[].examQuestion.section` (code/title/orderIndex) — nếu câu sinh từ slot/pool.
  - `examAttemptQuestions[].examQuestion.group` (code/pickCount) — nếu câu sinh từ pool.
  - Với câu sinh từ đề động ma trận (không có `examQuestionId`), UI gom vào nhóm fallback **"Phần tự động"**.

## 4. Case & hướng dẫn sử dụng (Website)

### Case A — Làm bài lần đầu

1. Đăng nhập `/login` (học viên).
2. **Học** → `/learn` — chọn một đề **Đã xuất bản**.
3. Bấm làm bài (link dẫn tới `/learn/attempt/start?examId=<uuid>`).
4. Hệ thống gọi Start → chuyển vào `/learn/attempt/<attemptId>`.
5. Trả lời từng câu; có thể **Lưu nháp** hoặc để **tự lưu** (debounce ~1s + mỗi ~20s).
6. Bấm **Nộp bài** — xem kết quả / trạng thái chờ chấm.

### Case B — Tiếp tục lượt đang làm (chưa nộp)

1. Nếu đã có lượt `IN_PROGRESS` cho đề đó, **Start** trả về **cùng lượt** (backend không tạo lượt mới).
2. Vào trực tiếp `/learn/attempt/<attemptId>` (từ lịch sử hoặc bookmark) — tải lại `answers_state` từ server.

### Case C — Đồng hồ đếm ngược

1. Màn hình hiển thị thời gian còn lại nếu đề có `time_limit_mins` và API trả `startTime`.
2. Khi về **0**, frontend có thể **tự gọi nộp bài**; server cũng có thể chuyển **EXPIRED** nếu quá hạn khi thao tác.

### Case D — Mất mạng giữa chừng

1. Nếu `PATCH` answers thất bại, website có thể lưu tạm vào **sessionStorage** (theo implementation).
2. Khi **có mạng lại** hoặc **mở lại tab**, thử đồng bộ lại lên server.
3. Nên khuyên học viên không đóng trình duyệt trước khi thấy “đã lưu” / nộp thành công.

### Case E — Cuộn đúng câu đang làm

- Trong `answers_state` có khóa meta **`__client`** (do frontend ghi): `currentEaqId` — dùng để khi vào lại trang, cuộn tới câu tương ứng.

### Case F — Socket.IO (song song REST)

1. Sau khi lưu REST thành công, client có thể emit `attempt:autosave` tới namespace `/realtime` (cùng JWT).
2. Cần trỏ đúng **origin API** (không qua rewrite Next): biến `NEXT_PUBLIC_SOCKET_ORIGIN` hoặc `NEXT_PUBLIC_API_ENGINE_PORT` — xem `frontend/website/lib/realtime.ts`.

## 5. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| Không thấy đề | Đề chưa **PUBLISHED** hoặc sai tài khoản. |
| `403` / không Start được | Đề không publish; hoặc vai trò không được phép (xem controller). |
| Hết giờ không nộp được | Trạng thái đã **EXPIRED** — phải tạo/quy định lượt mới theo nghiệp vụ (nếu cho phép). |
| Socket không kết nối | Vẫn lưu bằng REST; kiểm tra cổng API và CORS cho Socket. |

## 6. Đồng bộ với đơn vị, cửa sời & giới hạn lượt

- **Đơn vị:** `GET /api/exams` (học viên) chỉ trả đề **PUBLISHED** và **phù hợp** `users.department_id` (đề không gắn đơn vị nào = mở cho mọi đơn vị). Chi tiết: **[12-de-theo-don-vi-va-cua-so-thoi-gian.md](./12-de-theo-don-vi-va-cua-so-thoi-gian.md)**.
- **Cửa sời / max lượt:** `POST .../attempts/start` có thể trả lỗi (message từ API). Website (`/learn`) nên hiển thị tag trạng thái và **tắt** nút “Làm bài” khi ngoài khung giờ; lỗi khi Start hiển thị rõ (parse `message` JSON).
- **Lịch sử:** `GET /api/attempts/me` có thể kèm `departmentAtAttempt` (đơn vị tại lúc thi).
