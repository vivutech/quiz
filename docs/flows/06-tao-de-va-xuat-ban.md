# Luồng: Tạo đề, phần thi, pool & xuất bản

## 1. Tổng quan

- **Mục đích:** soạn **bộ đề** (nhiều phần), gắn **câu cố định** hoặc **pool random**, rồi **publish** để học viên làm.
- **Thực thể:** `exams`, `exam_sections`, `exam_questions`, `exam_question_groups`, `exam_question_group_members`.

## 2. Khái niệm

| Khái niệm | Ý nghĩa |
|-----------|---------|
| **Phần thi** (`exam_sections`) | Khối nội dung (ví dụ Phần I Trắc nghiệm, Phần II Tự luận), có thể có `time_limit_mins`, `max_score`. |
| **Slot** (`exam_questions`) | Một “ô” trong phần: hoặc **một câu cố định** (`question_id`), hoặc **một pool** (`group_id`, `question_id` null). |
| **Pool** | Nhóm nhiều câu trong ngân hàng; khi **Start** lượt thi, hệ thống **random** đúng `pick_count` câu từ pool. |
| **Publish** | `exams.status = PUBLISHED` — học viên chỉ thấy đề đã publish. |

### Quy tắc chỉnh sửa theo trạng thái (CMS)

- Khi `status = PUBLISHED`: **khóa chỉnh sửa** (không cho thay đổi cấu hình đề, phần, pool, slot, đề động).
- Muốn chỉnh sửa lại: đổi trạng thái sang `DRAFT` hoặc `ARCHIVED` trước (tuỳ nghiệp vụ), sau đó mới thao tác.

## 3. API chính (rút gọn)

| Hành động | Endpoint (pattern) |
|-----------|---------------------|
| Tạo đề nháp | `POST /api/exams` |
| Sửa đề | `PATCH /api/exams/:id` |
| Thêm phần | `POST /api/exams/:id/sections` |
| Tạo pool trong phần | `POST /api/exams/sections/:sectionId/groups` |
| Thêm câu vào pool | `POST /api/exams/groups/:groupId/members` body `{ questionId }` |
| Thêm slot | `POST /api/exams/:id/exam-questions` (body: `questionId` **hoặc** `groupId` + `sectionId`, …) |
| Publish | `POST /api/exams/:id/publish` |
| Đổi trạng thái (DRAFT/PUBLISHED/ARCHIVED) | `PATCH /api/exams/:id` body `{ status }` |

Chi tiết DTO: Swagger `/api/docs` — `backend/src/exams/exams.controller.ts`.

## 4. Case & hướng dẫn sử dụng

### Case A — Đề toàn trắc nghiệm cố định

1. CMS → **Đề thi** (`/dashboard/exams`) → **Tạo mới**.
2. Thêm **phần** (ví dụ "Phần I — TN").
3. Thêm từng **câu** vào phần (chọn câu từ ngân hàng), chỉnh **điểm**, **thứ tự**.
4. **Publish** — kiểm tra không còn lỗi validation (ít nhất một slot hợp lệ — xem `ExamsService.publish`).

### Case B — Đề có pool (random trong nhóm)

1. Tạo đề + phần như Case A.
2. Trong phần: **Tạo nhóm pool** (`groups`) — ví dụ mã `POOL_A`, `pick_count = 2`.
3. **Thêm member:** chọn 4 câu từ ngân hàng vào pool.
4. Thêm **một slot** trỏ vào `groupId` (không set `question_id` cho slot đó).
5. Publish — khi học viên Start, hệ thống chọn **2 trong 4** câu.

### Case C — Đề nhiều phần (CNTT–Anh)

1. Tạo Phần 1 (TN), Phần 2 (TL) — khác `order_index`, có thể khác `time_limit_mins` từng phần (nếu dùng).
2. Gắn câu/slot từng phần.
3. Publish.

### Case D — Sửa đề đang DRAFT

1. Mở chi tiết đề `/dashboard/exams/[id]`.
2. Sửa tiêu đề, thời gian, slot — **chưa publish** thì học viên chưa thấy.

### Case E — Đề cần gỡ publish / lưu trữ

- Dùng cập nhật `status` (DRAFT / ARCHIVED) qua API `PATCH /api/exams/:id` (CMS có `Select` trạng thái).
- Ghi chú: trong CMS hiện tại, đề `PUBLISHED` sẽ bị khóa thao tác; phải đổi trạng thái khác trước khi sửa.

## 5. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| Publish báo thiếu câu | Phải có ít nhất một slot hợp lệ **hoặc** đề động có `matrix_config` (luồng khác). |
| Pool không đủ câu khi Start | Số câu trong pool < `pick_count` — thêm câu vào group hoặc giảm `pick_count`. |
| Học viên không thấy đề | Chỉ **PUBLISHED** mới hiện với STUDENT trong `GET /api/exams`. |

## 6. Phạm vi đơn vị, cửa sời & lượt thi (bổ sung)

Sau khi có cấu trúc phần/slot/pool, có thể cấu hình thêm **đơn vị được phép thi**, **khung giờ mở đề**, **tối đa lượt / user** trên chi tiết đề (CMS) hoặc `PATCH /api/exams/:id`. Chi tiết quy tắc và API: **[12-de-theo-don-vi-va-cua-so-thoi-gian.md](./12-de-theo-don-vi-va-cua-so-thoi-gian.md)**.
