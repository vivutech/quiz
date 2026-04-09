# Luồng: Đề động (ma trận / `matrix_config`)

## 1. Tổng quan

- **Mục đích:** mỗi lần **bắt đầu làm bài**, hệ thống **chọn ngẫu nhiên** câu theo **chủ đề + số lượng + điểm** đã cấu hình trong `matrix_config`, thay vì gắn sẵn từng câu trong đề.
- **Thực thể:** `exams.is_dynamic = true`, `exams.matrix_config`, ít nhất **một** `exam_sections` (yêu cầu kỹ thuật khi Start).

## 2. Cấu hình `matrix_config` (logic code)

Dạng JSON:

```json
{
  "rows": [
    { "topicId": "<uuid-chủ-đề>", "count": 2, "points": 1 },
    { "topicId": "<uuid-chủ-đề-khác>", "count": 1, "points": 2 },
    { "topicId": "<uuid-chủ-đề>", "difficulty": "HARD", "count": 1, "points": 2 }
  ]
}
```

- Parse: `backend/src/common/utils/matrix-config.util.ts` (`parseMatrixRows`).
- **Điều kiện:** trong mỗi `topicId` phải có **đủ** số câu trong ngân hàng (`questions.topic_id`), nếu không Start sẽ lỗi 400.
- **Bổ sung (2026-04):** mỗi dòng có thể có `difficulty` (`EASY` | `MEDIUM` | `HARD`) để lọc theo độ khó.
  - Nếu **không có** `difficulty` ⇒ lấy mọi độ khó trong topic (hành vi cũ).
  - Có thể lặp lại cùng `topicId` nhiều dòng với độ khó/điểm khác nhau.
  - Khi Start, hệ thống **không chọn trùng câu** giữa các dòng (kể cả cùng topic).

## 3. API & luồng kỹ thuật

1. Tạo đề với `isDynamic: true`, `matrixConfig` như trên (`POST /api/exams` hoặc `PATCH`).
2. Tạo **một phần thi** tối thiểu (`POST .../sections`) — đề động dùng phần này khi materialize.
3. **Không** cần (và thường **không có**) `exam_questions` cố định — `examQuestions.length === 0` + `is_dynamic` ⇒ nhánh ma trận trong `ExamAttemptsService.start`.
4. **Publish** đề.
5. Học viên: `POST /api/exams/:examId/attempts/start` → tạo `exam_attempt_questions` với snapshot.

## 4. Case & hướng dẫn sử dụng

### Case A — Giáo viên tạo đề động theo chủ điểm

1. Trong CMS/API: tạo đề, bật **động**, nhập ma trận (topic + count + points) — có thể copy `topicId` từ màn **Chủ đề** hoặc API `GET /api/topics`.
2. Thêm **một phần** (ví dụ "Phần tự động").
3. Publish.
4. Học viên vào **Học** → chọn đề → Start — mỗi lần có thể ra bộ câu khác nhau (random trong topic).

### Case B — Kiểm tra đủ câu trong topic

1. Trước khi publish/start thật: trong CMS/API đếm câu theo `topicId` (hoặc dùng seed đủ câu).
2. Nếu `count` > số câu có sẵn → lỗi khi Start.

### Case C — Kết hợp đề cố định + đề động

- Trong triển khai hiện tại, hệ thống chỉ dùng ma trận khi: `exams.is_dynamic === true` **và** `examQuestions.length === 0`.
- Vì vậy nghiệp vụ được áp dụng là: **Đề động (ma trận) XOR đề theo slot/pool**.
  - Nếu cần “một phần cố định + một phần động” trong cùng một đề, cần mở rộng backend (không nằm trong phạm vi luồng này).

## 5. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| `Đề động cần matrix_config.rows` | Thiếu hoặc sai cấu trúc JSON — sửa `matrix_config`. |
| `Không đủ câu trong topic` | Thêm câu vào ngân hàng đúng `topic_id` hoặc giảm `count`. |
| Thiếu phần thi | Tạo ít nhất một `exam_section`. |
