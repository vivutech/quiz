# Luồng: Ngân hàng câu hỏi

## 1. Tổng quan

- **Mục đích:** xây dựng **kho câu hỏi** dùng chung cho mọi đề; cấu trúc: **Danh mục** → **Chủ đề** → **Câu hỏi**, kèm **tag** lọc/ma trận.
- **Thực thể:** `categories`, `topics`, `questions`, `tags`, `question_tags`.

## 2. API (module)

| Module | Base URL |
|--------|----------|
| Danh mục | `/api/categories` |
| Chủ đề | `/api/topics` |
| Tag | `/api/tags` |
| Câu hỏi | `/api/questions` |

Chi tiết tham số từng endpoint: **Swagger** `/api/docs`.

## 3. Case & hướng dẫn sử dụng

### Case A — Thiết lập cấu trúc mới (lần đầu)

1. Đăng nhập **CMS** (ADMIN hoặc TEACHER — tuỳ quyền API).
2. **Danh mục** (`/dashboard/categories`): tạo ví dụ "Tiếng Anh AI HTT", "Tin học VP".
3. **Chủ đề** (`/dashboard/topics`): mỗi chủ đề **gắn một danh mục** — ví dụ "Ngữ pháp", "Từ vựng".
4. **Tag** (`/dashboard/tags`): tạo tag kiến thức ngắn (`grammar`, `excel`, …) để gắn vào câu.

### Case B — Tạo một câu hỏi trắc nghiệm

1. Vào **Câu hỏi** (`/dashboard/questions`).
2. Chọn **chủ đề**, **loại câu** (SINGLE_CHOICE, MULTI_CHOICE, …), **độ khó**.
3. Nhập **nội dung**, **đáp án** (JSON `options`), **đáp án đúng** (`correctAnswer` — định dạng theo loại câu).
4. Gắn **tag** (nếu UI hỗ trợ).
5. Lưu — câu nằm trong ngân hàng, chưa gắn đề cho đến khi soạn đề.

### Case C — Tạo câu tự luận (ESSAY)

1. Chọn type **ESSAY**; có thể điền `sample_answer`, `explanation` cho giáo viên chấm.
2. Câu này thường dẫn tới trạng thái lượt thi **PENDING_GRADING** sau khi học viên nộp.

### Case D — Sửa / ẩn câu khỏi đề tương lai

1. Sửa nội dung trên CMS — **lưu ý:** đề đã có **snapshot** tại lượt thi cũ không tự đổi ngược; chỉ ảnh hưởng đề/ lượt **mới** (tùy cách triển khai publish/snapshot).

### Case E — Tra cứu nhanh bằng API

1. `GET /api/questions?...` (filter theo Swagger) để kiểm tra dữ liệu sau seed hoặc import.

## 4. Quan hệ với đề thi

- **Ngân hàng** = master `questions`.
- **Đề** (`exams` → `exam_questions`) chỉ **tham chiếu** hoặc **pool** — không thay thế bảng `questions` trừ khi dùng snapshot trong lượt thi.

## 5. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| Không tạo được chủ đề | Kiểm tra đã chọn **categoryId** hợp lệ. |
| Câu hỏi không hiện trong đề động | Đề động lọc theo **topicId** trong `matrix_config` — đảm bảo có đủ câu trong topic đó. |
