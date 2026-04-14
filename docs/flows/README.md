# Luồng nghiệp vụ — sQUIZ SFB

Tài liệu **tách theo từng luồng**: mỗi file có **mục đích**, **case**, **hướng dẫn sử dụng** (CMS / Website / API), **lưu ý & xử lý sự cố**.

- Mọi REST endpoint có tiền tố **`/api`**. Swagger: **`/api/docs`** (ví dụ `http://localhost:3000/api/docs`).
- Cổng mặc định khi dev cả repo: API **3000**, CMS **3001**, Website **3002** (xem `env.example` gốc).

| # | Tệp | Luồng |
|---|-----|--------|
| 1 | [01-dang-nhap-va-nhat-ky.md](./01-dang-nhap-va-nhat-ky.md) | Đăng nhập JWT, nhật ký hệ thống |
| 2 | [02-quan-tri-users-va-phong-ban.md](./02-quan-tri-users-va-phong-ban.md) | Người dùng & phòng ban |
| 3 | [03-quan-ly-feedback.md](./03-quan-ly-feedback.md) | Phản hồi học viên / xử lý |
| 4 | [04-ngan-hang-cau-hoi.md](./04-ngan-hang-cau-hoi.md) | Danh mục, chủ đề, tag, câu hỏi |
| 5 | [05-import-ngan-hang-cau.md](./05-import-ngan-hang-cau.md) | Job import câu hỏi |
| 6 | [06-tao-de-va-xuat-ban.md](./06-tao-de-va-xuat-ban.md) | Tạo đề, phần thi, pool, publish |
| 7 | [07-de-dong-ma-tran.md](./07-de-dong-ma-tran.md) | Đề động (`matrix_config`) |
| 8 | [08-hoc-vien-lam-bai-website.md](./08-hoc-vien-lam-bai-website.md) | Làm bài, autosave, đồng hồ, nộp bài |
| 9 | [09-cham-diem.md](./09-cham-diem.md) | Chấm tay, hoàn tất lượt thi |
| 10 | [10-luu-tru-file-minio-s3.md](./10-luu-tru-file-minio-s3.md) | Presign upload, file nộp bài |
| 11 | [11-hanh-chinh-trien-khai.md](./11-hanh-chinh-trien-khai.md) | Môi trường, Docker, Socket, checklist |
| 12 | [12-de-theo-don-vi-va-cua-so-thoi-gian.md](./12-de-theo-don-vi-va-cua-so-thoi-gian.md) | Đề đa đơn vị, cửa sời, giới hạn lượt, snapshot đơn vị |

**Tham chiếu schema & ERD tổng:** [`../erd-squiz-sfb.md`](../erd-squiz-sfb.md)  
**Checklist QA:** [`../qa-checklist.md`](../qa-checklist.md)

### Cách đọc tài liệu luồng

Trong từng file, các phần thường có cấu trúc:

1. **Tổng quan** — bảng dữ liệu / API chính  
2. **Case & hướng dẫn sử dụng** — kịch bản thực tế, bước bấm / gọi API  
3. **Xử lý sự cố** — lỗi thường gặp  

Vai trò trong hệ thống: **ADMIN**, **TEACHER**, **STUDENT** (xem bảng `users.role`).
