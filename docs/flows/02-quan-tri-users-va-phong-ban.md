# Luồng: Quản trị người dùng & phòng ban

## 1. Tổng quan

- **Mục đích:** quản lý cơ cấu tổ chức (**phòng ban**) và **tài khoản** (vai trò, trạng thái, gán phòng ban).
- **Thực thể:** `departments`, `users` (`role`: ADMIN | TEACHER | STUDENT, `status`: ACTIVE | INACTIVE).

## 2. API (rút gọn)

| Module | Base | Ghi chú |
|--------|------|---------|
| Departments | `/api/departments` | CRUD — chi tiết quyền xem Swagger |
| Users | `/api/users` | CRUD — thường dành cho ADMIN |

Code: `backend/src/departments/`, `backend/src/users/`.

## 3. Case & hướng dẫn sử dụng

### Case A — Tạo phòng ban mới (ADMIN)

1. Đăng nhập CMS bằng tài khoản **ADMIN**.
2. Vào **Phòng ban** (`/dashboard/departments`).
3. Tạo mới: nhập **tên** phòng ban → Lưu.
4. (Tuỳ UI) Sửa / xóa nếu cần — cần lưu ý user đang gán `department_id` trước khi xóa.

### Case B — Tạo tài khoản giáo viên / học viên

1. Vào **Người dùng** (`/dashboard/users`).
2. Tạo user mới: email (duy nhất), họ tên, **vai trò**, (tuỳ chọn) phòng ban, mật khẩu.
3. Giao tài khoản cho người dùng để đăng nhập CMS hoặc website tương ứng vai trò.

### Case C — Vô hiệu hóa tài khoản (không xóa lịch sử)

1. Sửa user → đặt `status` = **INACTIVE**.
2. User đó **không đăng nhập** được (backend từ chối).

### Case D — Gán học viên vào phòng ban

1. Sửa user **STUDENT** (hoặc tạo mới) → chọn **department** phù hợp.
2. Dùng cho báo cáo / lọc sau này (theo thiết kế nghiệp vụ).

## 4. Quyền truy cập (tham khảo)

- Thực tế **theo decorator `@Roles`** trên từng endpoint — luôn đối chiếu **Swagger** `/api/docs` khi thêm tính năng mới.
- Mặc định: quản trị user/phòng ban thường là **ADMIN**.

## 5. Xử lý sự cố

| Hiện tượng | Hướng xử lý |
|------------|-------------|
| Không tạo được user (trùng email) | Email phải **unique** — đổi email hoặc sửa user cũ. |
| Xóa phòng ban lỗi FK | Kiểm tra còn `users.department_id` trỏ tới phòng ban đó — gỡ gán trước. |
