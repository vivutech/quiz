# Luồng: Chấm điểm (Giáo viên / Admin)

## 1. Tổng quan

- **Mục đích:** xử lý các lượt thi ở trạng thái **PENDING_GRADING** (thường do câu tự luận / không chấm tự động), nhập điểm từng chi tiết, hoàn tất → **COMPLETED** + `total_score`.

## 2. Thực thể

- `attempt_details` — mỗi dòng một câu trong lượt; chấm tay cập nhật `score_earned`, `teacher_comment`.
- `exam_attempts` — sau chấm: `status = COMPLETED`, `total_score` tổng hợp.

## 3. API

| Phương thức | Đường dẫn | Mô tả |
|-------------|-----------|--------|
| `GET` | `/api/attempts/pending-grading` | Danh sách lượt chờ chấm (ADMIN, TEACHER) |
| `GET` | `/api/attempts/:id` | Chi tiết lượt + snapshot + attemptDetails |
| `PATCH` | `/api/attempts/:id/grade` | Body `{ "details": [ { "id": "<attempt_detail_id>", "scoreEarned": number, "teacherComment": "..." } ] }` |
| `GET` | `/api/exams/:examId/attempts` | Lượt theo một đề (CMS) |

Code: `backend/src/exam-attempts/exam-attempts.service.ts` (`gradeAttempt`).

## 4. Case & hướng dẫn sử dụng

### Case A — Giáo viên xem danh sách chờ chấm

1. Đăng nhập CMS (TEACHER hoặc ADMIN).
2. Vào **Chấm điểm** — `/dashboard/grading`.
3. Chọn một lượt → mở chi tiết `/dashboard/grading/[attemptId]`.

### Case B — Nhập điểm và hoàn tất

1. Trên trang chi tiết, với mỗi **attempt_detail** nhập **điểm** (không vượt max theo slot — UI/API validate).
2. (Tuỳ chọn) nhập **nhận xét**.
3. Bấm **Lưu & hoàn tất chấm** — gọi `PATCH .../grade`.
4. Kiểm tra lượt chuyển **COMPLETED**; học viên xem điểm ở lịch sử (website).

### Case C — Chỉ xem lượt đã nộp (không chờ chấm)

- Lượt **COMPLETED** không nằm trong `pending-grading` — mở bằng `GET /api/attempts/:id` nếu có quyền.

### Case D — Admin chấm thay

- Cùng luồng với giáo viên nếu API cho phép role ADMIN (đối chiếu Swagger).

## 5. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| `Chỉ chấm khi trạng thái PENDING_GRADING` | Lượt chưa submit hoặc đã COMPLETED — kiểm tra `exam_attempts.status`. |
| Điểm không khớp max | So khớp `exam_attempt_questions.points` với từng detail. |
