# Tổng quan & bắt đầu nhanh

← [Mục lục](../README.md) · Tiếp theo: [01 — Hồ sơ & tài khoản](01-ho-so-va-tai-khoan.md)

---

## sQUIZ SFB là gì?

sQUIZ SFB là nền tảng **ôn luyện & thi thử nội bộ** dành cho học viên.
Bạn có thể:

- Làm các đề **thi thử (mock)** để chuẩn bị kỳ thi thật.
- **Ôn luyện** với các đề tự luyện không giới hạn lượt.
- Tham gia **cuộc thi theo đợt** — có lịch cố định, BXH riêng, công nhận thành tích.
- Xem **bảng xếp hạng** toàn hệ thống / theo đề / theo cuộc thi.
- Theo dõi **kết quả học tập** cá nhân, đánh dấu đề yêu thích để ôn lại sau.

---

## Bắt đầu nhanh — 5 bước

```
1. Đăng nhập
2. Cập nhật hồ sơ (avatar, ảnh bìa, thông tin cơ bản)
3. Mở "Ôn luyện" hoặc "Thi thử" → chọn đề → Bắt đầu
4. Làm bài (autosave) → Nộp bài
5. Xem điểm + đáp án + nhận xét
```

### 1. Đăng nhập

- Mở `https://squiz.<đơn-vị-của-bạn>.com/login` (hỏi quản trị nếu chưa biết URL).
- Nhập **email + mật khẩu** đơn vị cấp cho bạn.
- Sau đăng nhập, bạn về thẳng **Trang chủ** (`/learn`).

### 2. Trang chủ — bạn thấy gì?

| Khu vực | Nội dung |
|---|---|
| Hero "Hôm nay bạn muốn luyện gì?" | Lời chào + 2 nút lớn `Ôn luyện` / `Thi thử` |
| **Tiến độ tổng quan** | Số bài đã làm, tỉ lệ đúng, thời gian học |
| **Đề thi nổi bật** | 3 đề được đề xuất theo chủ đề / phòng ban |
| **Cuộc thi sắp diễn ra** | Đếm ngược cuộc thi gần nhất + nút ghi danh nhanh |
| **Mục tiêu tuần** | Thanh tiến độ "X/5 đề mỗi tuần" |

### 3. Thanh điều hướng (top nav)

| Mục | Đường tới | Chức năng |
|---|---|---|
| 🏠 Trang chủ | `/learn` | Dashboard cá nhân |
| 📚 Ôn luyện | `/learn/practice` | Đề tự luyện, làm không giới hạn |
| 📝 Thi thử | `/learn/exams` | Đề thi giống thi thật |
| 🏆 Cuộc thi | `/learn/contest` | Cuộc thi theo đợt |
| 📊 Bảng xếp hạng | `/learn/leaderboard` | BXH 3 phạm vi |
| 🔔 Thông báo | Chuông góc phải | Nhắc giờ, kết quả, hệ thống |
| 👤 Avatar góc phải | Menu | Hồ sơ, Đề đã lưu, Đăng xuất |

### 4. Bắt đầu một bài thi

1. Vào **Thi thử** hoặc **Ôn luyện**.
2. Lọc theo chủ đề (Tiếng Anh / CNTT / Bảo hiểm…) hoặc thời gian.
3. Click card đề → trang **Trước khi thi** hiển thị:
   - Số câu, thời gian, số lượt tối đa.
   - Cấu trúc đề (các phần / chương).
   - Lưu ý quan trọng (đếm ngược tự động, autosave, không mở bài khác…).
4. Nhấn **🟦 Bắt Đầu Thi** → bạn vào màn hình làm bài.

### 5. Trong khi làm bài

- Đáp án **autosave realtime** — bạn không cần nhấn nút lưu.
- Có thể `Lưu nháp` để chắc chắn (gửi state lên server ngay).
- Đồng hồ đếm ngược ở góc — khi còn < 5 phút sẽ chuyển vàng cảnh báo.
- Thanh **Mục lục** giúp nhảy nhanh giữa các câu (có dấu chấm cho câu đã trả lời).
- Câu tự luận có thể đính kèm file (Word, PDF, ảnh) — file lưu lên S3/MinIO.
- Hết giờ: hệ thống **tự nộp** + chấm tự động phần trắc nghiệm.

### 6. Sau khi nộp

- Trang kết quả: điểm tổng, từng câu Đúng/Sai, đáp án đúng, nhận xét giáo viên (nếu có).
- Lượt thi vào **Lịch sử** (`/learn/history`) để bạn xem lại bất cứ lúc nào.
- Nếu đề có chấm tay → trạng thái `Chờ chấm` → bạn nhận thông báo khi giáo viên chấm xong.

---

## Hành vi cần biết

- ❌ **Không mở 2 bài thi cùng lúc**: hệ thống chặn — phải nộp/huỷ bài cũ trước.
- ⏰ **Hết giờ là tự nộp** — không thể trì hoãn.
- 💾 Mất mạng tạm thời? Trình duyệt giữ bản nháp; **gửi lại khi có mạng**.
- 🚫 Đóng tab/refresh KHÔNG mất bài — bạn quay lại và tiếp tục.
- 🛑 Nếu thấy câu hỏi sai/lỗi: dùng nút **Gửi phản hồi** ở chân trang.

---

## Khi gặp lỗi

| Triệu chứng | Việc cần làm |
|---|---|
| `401 Unauthorized` / "Phiên đã hết hạn" | Đăng xuất → Đăng nhập lại |
| `403 Forbidden resource` khi nhấn Bắt Đầu | Đề có thể không thuộc đơn vị bạn — liên hệ quản trị |
| Đếm ngược về 0 nhưng không tự nộp | Refresh trang — hệ thống sẽ tự xử lý expiry |
| Avatar/Cover upload báo 503 | Dịch vụ lưu trữ tạm dừng — thử lại sau ít phút |

---

→ Tiếp theo: [01 — Hồ sơ & tài khoản](01-ho-so-va-tai-khoan.md)
