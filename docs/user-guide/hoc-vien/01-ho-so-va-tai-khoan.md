# Hồ sơ & tài khoản

← [00 — Tổng quan](00-tong-quan.md) · Tiếp theo: [02 — Ôn luyện & Thi thử](02-on-luyen-thi-thu.md) · [Mục lục](../README.md)

---

Trang Hồ sơ tại `/learn/profile` là "thẻ cá nhân" của bạn — thay ảnh đại
diện, ảnh bìa, viết giới thiệu, gắn liên kết mạng xã hội. Hệ thống đang
phát triển theo hướng **mạng xã hội học tập nhỏ**, nên hồ sơ hoàn thiện
giúp bạn nổi bật trên BXH và cuộc thi.

---

## Bố cục trang Hồ sơ

```
┌────────────────────────────────────────────────────┐
│   Cover photo (180px)              [📷 Đổi ảnh bìa]│
│                                                    │
│   ┌──┐                                             │
│   │BQ│  Bùi Minh Quang  [Học viên] ✓              │
│   └──┘  🏢 Khoa CNTT · 📅 Tham gia 4/2026          │
│   📷                                                │
│                          [✏ Chỉnh sửa] [🔑 Đổi MK] │
├──────────────────────┬─────────────────────────────┤
│ 📊 Thống kê học tập   │ 👤 Thông tin cá nhân        │
│  ┌──┐ ┌──┐ ┌──┐      │  ✉ Email   quang@...        │
│  │0 │ │0.0│ │0.0│    │  ☎ SĐT     0901 234 567     │
│  └──┘ └──┘ └──┘      │  ⚧ Giới tính  Nam           │
│  Lượt  Điểm  Cao     │  🎂 Sinh nhật 15/01/1990    │
│       TB    nhất     │  📍 Địa điểm   TP. HCM      │
│  ┌────────────┐      │  🔗 Website   squiz.vn       │
│  │  🔥 0d     │      │                              │
│  │  Chuỗi học │      │  [f] [in] [Z] [GitHub]       │
│  └────────────┘      │                              │
└──────────────────────┴─────────────────────────────┘
```

### Khu vực 1 — Hero (cover + avatar)

- **Cover photo**: gradient mặc định màu theo `id` của bạn (deterministic).
  Click nút **📷 Đổi ảnh bìa** ở góc phải để upload ảnh tuỳ ý.
- **Avatar**: ảnh đại diện vòng tròn 100px, viền trắng. Click icon máy ảnh
  ở góc avatar để đổi.
- Bên cạnh tên là **role badge** (Học viên / Giáo viên / Quản trị) +
  **dấu chấm xanh ✓** nếu tài khoản đang ACTIVE.

### Khu vực 2 — Thống kê học tập

| Số | Ý nghĩa |
|---|---|
| Lượt hoàn thành | Tổng số bài đã nộp (chấm xong) |
| Điểm TB | Điểm trung bình các lượt completed |
| Cao nhất | Điểm tốt nhất |
| Chuỗi học | Số ngày liên tiếp có ít nhất 1 lượt thi |

### Khu vực 3 — Thông tin cá nhân

Email, SĐT, giới tính, ngày sinh, địa điểm, website, mạng xã hội
(Facebook / LinkedIn / Zalo / GitHub) — đều tuỳ chọn.

---

## Cách upload Avatar / Cover

### Cách dễ nhất (qua icon máy ảnh)

1. Click vào icon 📷 **trên avatar** (góc dưới phải) hoặc nút **Đổi ảnh
   bìa** trên cover.
2. Hộp chọn file mở ra — chọn ảnh JPG/PNG/WebP/GIF, **tối đa 5 MB**.
3. Hệ thống upload lên server → cập nhật DB → bạn thấy ảnh mới ngay.

### Lỗi có thể gặp

| Lỗi | Lý do | Khắc phục |
|---|---|---|
| `Chỉ chấp nhận ảnh JPG, PNG, WebP, GIF` | File không đúng định dạng | Convert sang JPG hoặc PNG |
| `Ảnh tối đa 5 MB` | File quá lớn | Resize/nén bằng Photos hoặc tinypng.com |
| `Dịch vụ lưu trữ chưa sẵn sàng (503)` | MinIO/S3 đang sửa | Liên hệ admin |

---

## Chỉnh sửa hồ sơ

Nhấn nút **✏ Chỉnh sửa** ở khu hero → mở Drawer bên phải có 3 phần:

### Thông tin cơ bản

- Họ và tên (bắt buộc)
- Email (bắt buộc)
- Số điện thoại
- Giới tính (Nam / Nữ / Khác)
- Ngày sinh

### Giới thiệu bản thân

- **Tiểu sử** (bio): mô tả ngắn về bạn, **tối đa 500 ký tự**.
- **Địa điểm**: ví dụ "Hà Nội, Việt Nam".
- **Website** cá nhân.

### Mạng xã hội

- Facebook URL
- LinkedIn URL
- Zalo (số điện thoại Zalo, hệ thống tự build link `zalo.me/{số}`)
- GitHub URL

→ Nhấn **🟦 Lưu** ở góc trên drawer. Trường rỗng tự động bỏ qua, không
xoá dữ liệu cũ.

---

## Đổi mật khẩu

Nhấn nút **🔑 Đổi mật khẩu** → Drawer xuất hiện:

1. **Mật khẩu hiện tại** — để xác thực bạn là chủ tài khoản.
2. **Mật khẩu mới** — tối thiểu 8 ký tự, bao gồm chữ hoa + chữ thường + số.
3. **Xác nhận mật khẩu mới** — gõ lại để chắc chắn.

→ Nhấn **🟦 Xác nhận**. Sau đó bạn vẫn đăng nhập, nhưng nên đăng xuất
& đăng nhập lại trên các thiết bị khác.

> 💡 Nếu **quên** mật khẩu hiện tại, không có cách tự đổi — liên hệ
> quản trị để reset.

---

## Bảo mật & quyền riêng tư

- Email, SĐT là **bắt buộc** — đơn vị cần để liên hệ.
- Bio, location, social links **tuỳ chọn**.
- Avatar/cover bạn upload là **public** trong nội bộ hệ thống — học viên
  khác có thể nhìn thấy trên BXH/danh sách ghi danh cuộc thi.
- **Đừng chia sẻ tài khoản** — mọi lượt thi đều ghi `userId` và
  `departmentIdAtAttempt` lúc nộp.

---

→ Tiếp theo: [02 — Ôn luyện & Thi thử](02-on-luyen-thi-thu.md)
