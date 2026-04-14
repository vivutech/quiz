# Tài liệu ERD & nghiệp vụ — sQUIZ SFB (AI HTT Luyện thi)

Tài liệu này gộp **entity gốc** (Requirement Entity) và **bảng bổ sung** để đủ luồng: đề nhiều phần (CNTT/Anh), gắn câu có điểm, pool thay thế, đóng băng câu theo lượt thi, file thực hành, import ngân hàng.

---

## 1. Phạm vi & nguyên tắc

- **Ngân hàng** (`questions`) là master; **cấu hình đề** (`exams` → `exam_sections` → `exam_questions`) là blueprint; **lượt thi** (`exam_attempts` → `exam_attempt_questions` → `attempt_details`) là thực tế (có snapshot).

---

## 2. Danh sách thực thể (cũ + mới)

| # | Thực thể | Vai trò |
|---|----------|---------|
| 1 | `departments` | Đơn vị/phòng ban |
| 2 | `users` | Tài khoản ADMIN / TEACHER / STUDENT |
| 3 | `system_logs` | Audit |
| 4 | `feedbacks` | Phản hồi/khiếu nại |
| 5 | `categories` | Danh mục đào tạo |
| 6 | `topics` | Chủ đề |
| 7 | `tags` | Tag kiến thức |
| 8 | `questions` | Câu hỏi ngân hàng |
| 9 | `question_tags` | N–N Questions ↔ Tags |
| 10 | `exams` | Bộ đề |
| 11 | `exam_sections` | Phần thi (timer/điểm theo phần) |
| 12 | `exam_question_groups` | Pool thay thế |
| 13 | `exam_question_group_members` | Câu trong pool |
| 14 | `exam_questions` | Câu gắn đề/phần (điểm, snapshot, slot pool) |
| 15 | `exam_attempts` | Lượt làm bài |
| 16 | `exam_attempt_questions` | Câu đã resolve/trộn theo lượt |
| 17 | `attempt_details` | Chi tiết trả lời/chấm |
| 18 | `submission_files` | File nộp (thực hành) |
| 19 | `import_jobs` | Job import Word/Excel |
| 20 | `media` | Thư viện file/media (CMS) |
| 21 | `media_folders` | Thư mục lưu trữ media |
| 22 | `exam_departments` | N–N **đề ↔ đơn vị** (phạm vi được thi) |

---

## 3. Thuộc tính chính (khớp migration SQL)

### `departments`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| name | VARCHAR(255) | |

### `users`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| email | VARCHAR(255) UNIQUE | |
| password_hash | VARCHAR(255) | |
| full_name | VARCHAR(255) | |
| phone | VARCHAR(50) | nullable |
| role | `user_role` | ADMIN, TEACHER, STUDENT |
| department_id | UUID FK | nullable → departments |
| status | `user_status` | ACTIVE, INACTIVE |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | |

### `system_logs`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| user_id | UUID FK | → users |
| action | VARCHAR(100) | |
| endpoint | VARCHAR(500) | |
| created_at | TIMESTAMPTZ | |

### `feedbacks`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| user_id | UUID FK | → users |
| content | TEXT | |
| status | `feedback_status` | PENDING, RESOLVED |
| created_at | TIMESTAMPTZ | |
| resolved_at | TIMESTAMPTZ | nullable |

### `categories`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| name | VARCHAR(255) | |

### `topics`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| category_id | UUID FK | → categories |
| name | VARCHAR(255) | |

### `tags`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| name | VARCHAR(100) | UNIQUE |

### `questions`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| type | `question_type` | SINGLE_CHOICE, MULTI_CHOICE, ESSAY, … |
| topic_id | UUID FK | → topics |
| content | TEXT | |
| media_urls | JSONB | default `'[]'` |
| difficulty | `question_difficulty` | EASY, MEDIUM, HARD |
| options | JSONB | nullable |
| correct_answer | JSONB | nullable |
| sample_answer | TEXT | nullable |
| explanation | TEXT | nullable |
| usage_count | INTEGER | default 0 |
| correct_rate | DECIMAL(5,4) | nullable |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | |

### `question_tags`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| question_id | UUID FK | PK |
| tag_id | UUID FK | PK |

### `exams`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| title | VARCHAR(500) | |
| instruction | TEXT | nullable |
| time_limit_mins | INTEGER | nullable — tổng hoặc mặc định |
| is_dynamic | BOOLEAN | default false |
| matrix_config | JSONB | nullable |
| display_mode | `exam_display_mode` | ONE_BY_ONE, ALL_IN_ONE |
| status | `exam_status` | DRAFT, PUBLISHED, ARCHIVED |
| max_attempts_per_user | INTEGER | nullable — tối đa số lượt thi / user; `NULL` = không giới hạn |
| available_from | TIMESTAMPTZ | nullable — bắt đầu cho phép **mở lượt mới** |
| available_until | TIMESTAMPTZ | nullable — hết hạn mở lượt mới |
| created_by | UUID FK | → users |
| created_at | TIMESTAMPTZ | |
| updated_at | TIMESTAMPTZ | |

**Quy tắc phạm vi đơn vị:** bảng `exam_departments` liên kết đề với một hoặc nhiều `departments`. **Không có dòng** nào cho một đề ⇒ đề **mở cho mọi đơn vị** (học viên không có `department_id` vẫn thấy đề “mở” trong `GET /exams`). Có ít nhất một dòng ⇒ chỉ user có `users.department_id` **trùng** một trong các đơn vị đó mới thấy đề / `Start` được.

### `exam_departments`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| exam_id | UUID FK | PK — → exams (ON DELETE CASCADE) |
| department_id | UUID FK | PK — → departments (ON DELETE CASCADE) |

### `exam_sections`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| exam_id | UUID FK | → exams |
| order_index | INTEGER | |
| code | VARCHAR(50) | THEORY, PRACTICAL, LISTENING, … |
| title | VARCHAR(500) | |
| instruction | TEXT | nullable |
| time_limit_mins | INTEGER | nullable |
| max_score | DECIMAL(10,2) | nullable |

### `exam_question_groups`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| section_id | UUID FK | → exam_sections |
| code | VARCHAR(50) | |
| pick_count | INTEGER | default 1, check >= 1 |

### `exam_question_group_members`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| group_id | UUID FK | PK |
| question_id | UUID FK | PK → questions |

### `exam_questions`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| exam_id | UUID FK | → exams |
| section_id | UUID FK | → exam_sections |
| question_id | UUID FK | → questions, **nullable** nếu slot pool |
| order_index | INTEGER | |
| points | DECIMAL(10,4) | |
| snapshot | JSONB | nullable |
| group_id | UUID FK | nullable → exam_question_groups |

Ràng buộc logic: `(group_id IS NOT NULL AND question_id IS NULL) OR (group_id IS NULL AND question_id IS NOT NULL)` — triển khai bằng CHECK trong SQL.

### `exam_attempts`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| user_id | UUID FK | → users |
| exam_id | UUID FK | → exams |
| status | `exam_attempt_status` | |
| answers_state | JSONB | default `'{}'` |
| total_score | DECIMAL(10,4) | nullable |
| start_time | TIMESTAMPTZ | |
| end_time | TIMESTAMPTZ | nullable |
| department_id_at_attempt | UUID FK | nullable → departments — **snapshot** đơn vị của user tại lúc bắt đầu lượt (thống kê ổn định khi user đổi phòng) |

### `exam_attempt_questions`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| attempt_id | UUID FK | → exam_attempts |
| exam_question_id | UUID FK | nullable → exam_questions |
| question_id | UUID FK | → questions |
| order_index | INTEGER | |
| snapshot | JSONB | nullable |
| points | DECIMAL(10,4) | |

### `attempt_details`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| attempt_id | UUID FK | → exam_attempts |
| question_id | UUID FK | → questions |
| exam_attempt_question_id | UUID FK | nullable → exam_attempt_questions |
| student_answer | JSONB | nullable — linh hoạt text/option/file ref |
| is_correct | BOOLEAN | nullable |
| score_earned | DECIMAL(10,4) | nullable |
| teacher_comment | TEXT | nullable |

### `submission_files`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| attempt_id | UUID FK | → exam_attempts |
| question_id | UUID FK | → questions |
| storage_url | TEXT | |
| file_name | VARCHAR(500) | |
| mime_type | VARCHAR(255) | nullable |
| size_bytes | BIGINT | nullable |
| uploaded_by | UUID FK | → users |
| created_at | TIMESTAMPTZ | |

### `import_jobs`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| created_by | UUID FK | → users |
| status | `import_job_status` | |
| source_file_url | TEXT | |
| result_summary | JSONB | nullable |
| error_report | JSONB | nullable |
| created_at | TIMESTAMPTZ | |

### `media`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| folder_id | UUID FK | nullable → `media_folders` |
| storage_key | VARCHAR(1000) | S3/MinIO object key |
| url | VARCHAR(1000) | Public URL or presigned download URL |
| file_name | VARCHAR(500) | Stored/display file name |
| mime_type | VARCHAR(255) | nullable |
| size_bytes | BIGINT | nullable |
| created_by | UUID FK | → `users` (uploader) |
| created_at | TIMESTAMPTZ | |

### `media_folders`

| Cột | Kiểu | Ghi chú |
|-----|------|---------|
| id | UUID PK | |
| parent_id | UUID FK | nullable → `media_folders` (self-parent) |
| name | VARCHAR(255) | |
| created_by | UUID FK | → `users` |
| created_at | TIMESTAMPTZ | |

---

## 4. Enum (PostgreSQL `CREATE TYPE`)

| Tên | Giá trị |
|-----|---------|
| `user_role` | ADMIN, TEACHER, STUDENT |
| `user_status` | ACTIVE, INACTIVE |
| `feedback_status` | PENDING, RESOLVED |
| `question_type` | SINGLE_CHOICE, MULTI_CHOICE, ESSAY, LISTENING_MC, READING_MC, ERROR_IDENTIFICATION, OFFICE_TASK |
| `question_difficulty` | EASY, MEDIUM, HARD |
| `exam_display_mode` | ONE_BY_ONE, ALL_IN_ONE |
| `exam_status` | DRAFT, PUBLISHED, ARCHIVED |
| `exam_attempt_status` | IN_PROGRESS, SUBMITTED, PENDING_GRADING, COMPLETED, EXPIRED |
| `import_job_status` | PENDING, PROCESSING, DONE, FAILED |

---

## 5. Quan hệ FK (tóm tắt)

- `departments` 1 — * `users`
- `users` 1 — * `system_logs`, `feedbacks`, `exams` (created_by), `exam_attempts`, `import_jobs`, `submission_files`
- `categories` 1 — * `topics` 1 — * `questions`
- `questions` * — * `tags` qua `question_tags`
- `exams` 1 — * `exam_sections`, `exam_questions`, `exam_attempts`
- `exam_sections` 1 — * `exam_questions`, `exam_question_groups`
- `exam_question_groups` * — * `questions` qua `exam_question_group_members`
- `exam_attempts` 1 — * `exam_attempt_questions`, `attempt_details`, `submission_files`
- `exam_attempt_questions` 0..1 — * `attempt_details`

- `media_folders` 1 — * `media`
- `users` 1 — * `media` (uploaded by / created_by)
- `media_folders` 1 — * `media_folders` (parent/children self-relation)

---

## 6. Sơ đồ ERD (Mermaid)

```mermaid
erDiagram
  departments ||--o{ users : has
  users ||--o{ system_logs : creates
  users ||--o{ feedbacks : sends
  users ||--o{ exams : creates
  users ||--o{ exam_attempts : takes
  users ||--o{ import_jobs : creates
  users ||--o{ submission_files : uploads
  media_folders ||--o{ media : contains
  users ||--o{ media : uploads
  media_folders ||--o{ media_folders : contains

  categories ||--o{ topics : contains
  topics ||--o{ questions : classifies

  questions ||--o{ question_tags : has
  tags ||--o{ question_tags : tagged

  exams ||--o{ exam_sections : has
  exams ||--o{ exam_questions : includes
  exams ||--o{ exam_attempts : generates

  exam_sections ||--o{ exam_questions : orders
  exam_sections ||--o{ exam_question_groups : pools

  exam_question_groups ||--o{ exam_question_group_members : contains
  questions ||--o{ exam_question_group_members : member

  questions ||--o{ exam_questions : referenced

  exam_attempts ||--o{ exam_attempt_questions : materializes
  questions ||--o{ exam_attempt_questions : instance
  exam_questions ||--o{ exam_attempt_questions : from_slot

  exam_attempts ||--o{ attempt_details : details
  questions ||--o{ attempt_details : answers
  exam_attempt_questions ||--o{ attempt_details : binds

  exam_attempts ||--o{ submission_files : attaches
  questions ||--o{ submission_files : for_task
```

---

## 7. Luồng end-to-end (nghiệp vụ)

### Quản trị & phản hồi

1. Đăng nhập → ghi `system_logs` (LOGIN).
2. CRUD `users`, `departments`.
3. `feedbacks`: tạo PENDING → xử lý RESOLVED (`resolved_at`).

### Ngân hàng câu

1. CRUD `categories` → `topics`.
2. CRUD `questions` + `question_tags`.
3. Import: tạo `import_jobs` → xử lý → insert `questions`.

### Tạo đề (thủ công / CNTT–Anh)

1. Tạo `exams` (DRAFT).
2. Tạo `exam_sections` (nhiều phần).
3. Thêm `exam_questions` (điểm, thứ tự); pool: `exam_question_groups` + members, slot `exam_questions` với `group_id`, `question_id` NULL.
4. Publish → `exams.status = PUBLISHED`, optional `snapshot` trên `exam_questions`.

### Đề động (`is_dynamic`)

- `matrix_config` sinh danh sách câu khi Start → materialize vào `exam_attempt_questions`.

### Làm bài

1. Start → `exam_attempts` IN_PROGRESS.
2. Resolve pool + trộn → `exam_attempt_questions` + snapshot.
3. Autosave → `answers_state`.
4. Nộp bài → ghi `end_time`, đồng bộ `answers_state` → `attempt_details`; trạng thái cuối **COMPLETED** (chấm tự động xong) hoặc **PENDING_GRADING** (cần chấm tay).
5. Hết giờ (theo `exams.time_limit_mins` so với `start_time`) → **EXPIRED** (áp khi mở chi tiết / lưu / nộp).

### Chấm

1. Đồng bộ `answers_state` → `attempt_details`.
2. MC: so `correct_answer` trong snapshot → `is_correct`, `score_earned`.
3. Essay / OFFICE_TASK: PENDING_GRADING → GV chấm / file trong `submission_files`.
4. SUM `score_earned` → `total_score`, COMPLETED.

### Trạng thái `exam_attempts`

Luồng triển khai hiện tại (NestJS):

```
IN_PROGRESS → EXPIRED          (hết giờ làm bài)
IN_PROGRESS → COMPLETED      (nộp bài, toàn bộ câu chấm tự động)
IN_PROGRESS → PENDING_GRADING (nộp bài, có câu cần chấm tay)
PENDING_GRADING → COMPLETED   (GV chấm xong)
```

Giá trị enum **SUBMITTED** giữ trong DB để tương thích / mở rộng (ví dụ pipeline nộp bài 2 bước); code hiện không dùng SUBMITTED làm trạng thái dừng sau khi nộp.

### Triển khai API (tham chiếu)

- **File nộp**: `GET /api/storage/presign` (PUT trực tiếp MinIO/S3) → `POST /api/attempts/:attemptId/submissions`.
- **Import ngân hàng**: tạo `import_jobs` rồi gọi `POST /api/import-jobs/:id/process` (xử lý đồng bộ trong request; worker RabbitMQ là tuỳ chọn hạ tầng).

**Luồng nghiệp vụ chi tiết (theo từng file):** xem thư mục [`docs/flows/`](./flows/README.md) — riêng **đề theo đơn vị / cửa sời / lượt thi:** [`docs/flows/12-de-theo-don-vi-va-cua-so-thoi-gian.md`](./flows/12-de-theo-don-vi-va-cua-so-thoi-gian.md).

---

## 8. File migration

Schema khớp 1:1: `docs/migrations/001_init_squiz_sfb_erd.sql`.

**Bổ sung (đề ↔ đơn vị, cửa sời, snapshot lượt thi):** `docs/migrations/002_exam_departments_and_attempt_snapshot.sql` — chạy **sau** `001` trên cùng database.

**Chạy migration (ví dụ):**

```bash
psql -U postgres -d your_database -f docs/migrations/001_init_squiz_sfb_erd.sql
psql -U postgres -d your_database -f docs/migrations/002_exam_departments_and_attempt_snapshot.sql
```

- Bật extension `pgcrypto` (script đã có `CREATE EXTENSION IF NOT EXISTS "pgcrypto"`).
- Trigger `trg_exam_questions_section_exam` đảm bảo `exam_questions.section_id` thuộc đúng `exam_questions.exam_id`.

---

## 9. Ghi chú triển khai

- PostgreSQL ≥ 13; extension `pgcrypto` cho `gen_random_uuid()`.
- `attempt_details.student_answer` dùng **JSONB** (chuỗi/đáp án/mảng id file đều gói trong JSON).
- JSON schema cho `matrix_config`, `answers_state`, `snapshot` nên định nghĩa thêm trong code (OpenAPI / Zod / class-validator).
