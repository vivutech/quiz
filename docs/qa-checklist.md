# Checklist QA — sQUIZ SFB (đối chiếu `docs/erd-squiz-sfb.md`)

**Mô tả luồng nghiệp vụ theo từng chủ đề:** [`docs/flows/README.md`](./flows/README.md)

Ghi chú: API có tiền tố global **`/api`**. Swagger: `http://localhost:3000/api/docs`.

---

## A. Quản trị & phản hồi

| Bước | Việc cần test | Gợi ý |
|------|----------------|--------|
| A1 | Đăng nhập CMS (`admin@squiz.local` / `Admin@123`) | `POST /api/auth/login` |
| A2 | Sau login có bản ghi `system_logs` (LOGIN) | DB hoặc trang **System logs** CMS |
| A3 | CRUD **Phòng ban** | `/dashboard/departments` |
| A4 | CRUD **Người dùng** | `/dashboard/users` |
| A5 | **Feedback**: tạo / xem PENDING → chuyển RESOLVED | `/dashboard/feedbacks` |
| A6 | Học viên gửi feedback từ website | `/learn/profile` → gửi nội dung |

---

## B. Ngân hàng câu

| Bước | Việc cần test | Gợi ý |
|------|----------------|--------|
| B1 | CRUD **Danh mục** | `/dashboard/categories` |
| B2 | CRUD **Chủ đề** (gắn danh mục) | `/dashboard/topics` |
| B3 | CRUD **Tag** | `/dashboard/tags` |
| B4 | CRUD **Câu hỏi** + gắn tag | `/dashboard/questions` |
| B5 | **Import job**: tạo job → **Process** | `/dashboard/import-jobs`; API `POST /api/import-jobs`, `POST /api/import-jobs/:id/process` (JSON mảng câu từ URL) |

---

## C. Tạo đề & xuất bản

| Bước | Việc cần test | Gợi ý |
|------|----------------|--------|
| C1 | Tạo đề DRAFT | `/dashboard/exams` → tạo mới |
| C2 | Thêm **nhiều phần** (`exam_sections`) | Chi tiết đề `/dashboard/exams/[id]` |
| C3 | Thêm slot câu **cố định** | Thêm `exam_questions` có `question_id` |
| C4 | Thêm **pool**: tạo group + member + slot chỉ `group_id` | API exams groups/members |
| C5 | **Publish** → đề PUBLISHED | Nút publish trên CMS / `POST /api/exams/:id/publish` |
| C6 | **Đề động** (`is_dynamic` + `matrix_config.rows`) | Seed có đề matrix; Start từ website |

---

## D. Học viên — làm bài (website)

| Bước | Việc cần test | Gợi ý |
|------|----------------|--------|
| D1 | Đăng nhập (`student@squiz.local` / `Student@123`) | `http://localhost:3002/login` |
| D2 | Xem danh sách đề đã publish | `/learn` |
| D3 | **Start** lượt thi | `/learn/attempt/start?examId=...` → `POST /api/exams/:examId/attempts/start` |
| D4 | Làm MC / đa chọn / tự luận | `/learn/attempt/[attemptId]` |
| D5 | **Lưu nháp** (autosave `answers_state`) | Tự động ~1s sau khi đổi đáp án + mỗi ~20s; `PATCH /api/attempts/:id/answers`; Socket.IO namespace `/realtime` event `attempt:autosave` (song song). `answers_state.__client` lưu câu đang làm để cuộn lại khi mở tiếp. |
| D5b | **Đồng hồ đếm ngược** | Theo `start_time` + `time_limit_mins`; hết giờ tự gọi nộp bài. |
| D5c | **Mất mạng** | `sessionStorage` queue — khi online / tải lại trang đồng bộ lên server. |
| D6 | **Đính kèm file** (tự luận): presign + đăng ký bản ghi | Upload trên câu ESSAY; cần MinIO/S3 cấu hình |
| D7 | **Nộp bài** | `POST /api/attempts/:id/submit` → COMPLETED hoặc PENDING_GRADING |
| D8 | **Hết giờ** → EXPIRED | Đề có `time_limit_mins`; mở lại lượt sau khi quá giờ → cảnh báo / không lưu được |
| D9 | Lịch sử lượt thi | `/learn/history` |

---

## E. Giáo viên / Admin — chấm điểm

| Bước | Việc cần test | Gợi ý |
|------|----------------|--------|
| E1 | Danh sách **chờ chấm** | `/dashboard/grading` — `GET /api/attempts/pending-grading` |
| E2 | Mở chi tiết lượt, nhập điểm / nhận xét | `/dashboard/grading/[attemptId]` — `PATCH /api/attempts/:id/grade` |
| E3 | Sau chấm → trạng thái **COMPLETED** + `total_score` | Kiểm tra lại lượt / website history |

---

## F. Trạng thái & dữ liệu

| Mục | Kỳ vọng |
|-----|---------|
| `exam_attempts` sau nộp | **COMPLETED** (tự chấm) hoặc **PENDING_GRADING** (tự luận/chấm tay) |
| Hết giờ | **EXPIRED** khi hệ thống áp (mở chi tiết / lưu / nộp) |
| Enum **SUBMITTED** | Giữ trong schema; luồng hiện không dùng làm trạng thái dừng sau nộp |
| `submission_files` | Có bản ghi sau upload + `POST .../submissions` |

---

## G. Hạ tầng & biên lỗi

| Mục | Kiểm tra |
|-----|----------|
| DB đã **migrate + seed** | `npm run setup` từ thư mục gốc |
| Website gọi API | Cùng origin `/api` + rewrite Next (xem `frontend/website/next.config.mjs`) |
| MinIO/S3 | `S3_*` trong `.env` — presign upload thất bại nếu thiếu |
