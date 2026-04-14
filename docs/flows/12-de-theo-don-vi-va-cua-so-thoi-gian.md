# Luồng: Đề theo đơn vị, cửa sời thời gian & giới hạn lượt thi

## 1. Tổng quan

- **Mục đích:** một đề có thể **giới hạn theo một hoặc nhiều phòng ban** (`departments`), có **khung giờ cho phép bắt đầu lượt mới** (`available_from` / `available_until`), và **giới hạn số lượt / user** (`max_attempts_per_user`). Mỗi lượt thi lưu **snapshot đơn vị** để thống kê ổn định.
- **Thực thể:** `exams` (cột bổ sung), `exam_departments`, `exam_attempts.department_id_at_attempt`.
- **Tham chiếu ERD:** [`../erd-squiz-sfb.md`](../erd-squiz-sfb.md) — mục `exams`, `exam_departments`, `exam_attempts`.

---

## 2. Quy tắc nghiệp vụ

### 2.1. Phạm vi đơn vị (`exam_departments`)

| Tình huống | Hành vi |
|------------|--------|
| Không có dòng `exam_departments` cho đề đó | Đề **mở cho mọi đơn vị**. Học viên **không** có `department_id` vẫn thấy đề trong `GET /api/exams` (và có thể Start nếu đủ điều kiện khác). |
| Có ≥1 dòng | Chỉ user có `users.department_id` **trùng** một trong các `department_id` đã gắn mới **thấy đề** (STUDENT) và **Start** được. User **không** có đơn vị **không** được Start với đề đã giới hạn đơn vị. |

### 2.2. Cửa sời thời gian (`exams.available_from`, `exams.available_until`)

- `NULL` = không giới hạn phía đó.
- `POST /api/exams/:examId/attempts/start` từ chối nếu **thời điểm hiện tại** nằm ngoài khoảng (trả lỗi dạng “Đề chưa mở” / “Đề đã đóng”).
- **Danh sách đề** (`GET /api/exams`) có thể vẫn trả đề ngoài khung giờ; **Website** nên disable nút “Làm bài” theo client (đồng bộ UX).

### 2.3. Giới hạn số lượt (`max_attempts_per_user`)

- `NULL` = không giới hạn.
- Đếm **tổng** số bản ghi `exam_attempts` theo `(user_id, exam_id)` (mỗi lượt = một dòng). **Trước** khi tạo lượt mới: nếu đã đạt ngưỡng và không còn lượt `IN_PROGRESS` để tiếp tục → từ chối Start.

### 2.4. Snapshot đơn vị trên lượt thi (`department_id_at_attempt`)

- Lúc **tạo** lượt `IN_PROGRESS`, hệ thống ghi `users.department_id` hiện tại (có thể `NULL`).
- Dùng cho **báo cáo / lịch sử** theo phòng ban; tránh sai lệch khi user đổi đơn vị sau này.

---

## 3. API chính

| Hành động | Phương thức | Đường dẫn | Ghi chú |
|-----------|-------------|-----------|---------|
| Danh sách đề (học viên) | `GET` | `/api/exams` | STUDENT: chỉ `PUBLISHED` + lọc theo đơn vị (xem `ExamsService.findAllForUser`). |
| Chi tiết đề | `GET` | `/api/exams/:id` | STUDENT: 403 nếu không thuộc đơn vị được phép. |
| Cấu hình đề (CMS) | `PATCH` | `/api/exams/:id` | Body có thể gồm `departmentIds[]`, `maxAttemptsPerUser`, `availableFrom`, `availableUntil` (ISO 8601). |
| Bắt đầu lượt | `POST` | `/api/exams/:examId/attempts/start` | Kiểm tra publish + đơn vị + cửa sời + max lượt; tạo `department_id_at_attempt`. |
| Lịch sử của tôi | `GET` | `/api/attempts/me` | Có thể include `departmentAtAttempt` (tên đơn vị lúc thi). |

Chi tiết DTO: Swagger `/api/docs`.

---

## 4. Case & hướng dẫn sử dụng

### Case A — Đề mở cho mọi đơn vị

1. CMS → chi tiết đề → **Phạm vi đơn vị**: không chọn đơn vị nào (hoặc `departmentIds: []`).
2. Học viên bất kỳ đơn vị (kể cả chưa gán đơn vị, tuỳ policy) thấy đề trong danh sách (nếu đã publish).

### Case B — Đề chỉ một hoặc nhiều phòng ban

1. CMS chọn **một hoặc nhiều** đơn vị.
2. Chỉ user có `department_id` khớp mới thấy **GET /exams** và **Start**.

### Case C — Đề có khung giờ

1. CMS đặt **Từ / Đến** (DateTime).
2. Trước giờ mở / sau giờ đóng: Start **không**; Website có thể hiển thị tag “Chưa mở” / “Đã đóng”.

### Case D — Giới hạn 2 lượt / user

1. `max_attempts_per_user = 2`.
2. Sau 2 lượt đã tạo (kể cả đã nộp), lần thứ 3 **Start** bị từ chối (trừ khi nghiệp vụ cho phép xóa lượt — hiện không triển khai).

---

## 5. Seed dữ liệu mẫu (`prisma/seed.ts`)

- Đề **`SEED: Đề thi thử — AI HTT (15 phút)`**: gắn **Khoa CNTT**, `max_attempts_per_user = 5`.
- **`SEED: [DEMO] Đề chỉ Phòng Đào tạo (HV Khoa IT không thấy)`**: chỉ `Phòng Đào tạo` — học viên `student@squiz.local` (Khoa IT) **không** thấy trong danh sách.
- **`SEED: [DEMO] Đề mọi đơn vị — cửa sời + tối đa 2 lượt`**: không dòng `exam_departments`, `max_attempts_per_user = 2`, cửa sời rộng (mặc định seed: ±1 năm).

---

## 6. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|------------|
| 403 “không thuộc đơn vị” | Kiểm tra `users.department_id` và gán đề trong CMS. |
| 400 “Đề chưa mở” / “Đã đóng” | Chỉnh `available_from` / `available_until` hoặc đợi đúng khung giờ. |
| 400 “Hết số lượt thi” | Tăng `max_attempts_per_user` hoặc xóa lượt thi (nếu admin) — tuỳ chính sách. |
| Thống kê sai đơn vị | Dùng `department_id_at_attempt` trên lượt, không dùng `users.department_id` hiện tại cho báo cáo lịch sử. |

---

## 7. Liên kết luồng khác

- Tạo đề & publish: [06-tao-de-va-xuat-ban.md](./06-tao-de-va-xuat-ban.md)
- Học viên làm bài (Website): [08-hoc-vien-lam-bai-website.md](./08-hoc-vien-lam-bai-website.md) — có thêm mục đồng bộ UI/ lỗi Start.
