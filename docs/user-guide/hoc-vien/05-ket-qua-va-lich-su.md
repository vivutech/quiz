# Kết quả, lịch sử & đề đã lưu

← [04 — Bảng xếp hạng](04-bang-xep-hang.md) · Tiếp theo: [06 — FAQ](06-faq.md) · [Mục lục](../README.md)

---

3 trang giúp bạn theo dõi lộ trình học của bản thân:

| Trang | URL | Khi nào dùng |
|---|---|---|
| **Lịch sử** | `/learn/history` | Liệt kê **mọi lượt thi** đã làm |
| **Kết quả học tập** | `/learn/results` | **Phân tích** tổng quan: trend, theo chủ đề, theo độ khó |
| **Đề đã lưu** | `/learn/saved` | Đề bạn đánh dấu ❤ để ôn lại sau |

---

## 1. Lịch sử (`/learn/history`)

### Bố cục

```
Ôn luyện / Lịch sử
Lịch sử luyện tập
Các lượt thi đã tạo. Mở xem để xem đáp án đã nộp / điểm / nhận xét.

┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐
│ 12 │ │  2 │ │  8 │ │  1 │ │  1 │
│Tổng│ │Đang│ │Hoàn│ │Chờ │ │Hết │
│lượt│ │ làm│ │thành│ │chấm│ │giờ │
└────┘ └────┘ └────┘ └────┘ └────┘

[🔍 Tìm theo tên đề hoặc mã lượt...]
[Tất cả] [Đang làm] [Hoàn thành] [Chờ chấm] [Hết giờ]

Đang hiển thị 8 / 12 lượt        Mẹo: bấm vào card để xem chi tiết
```

### 5 stat tiles tóm tắt

| Tile | Trạng thái attempt |
|---|---|
| **Tổng lượt** | Tất cả |
| **Đang làm** | `IN_PROGRESS` (chưa nộp) |
| **Hoàn thành** | `COMPLETED` (chấm xong) |
| **Chờ chấm** | `PENDING_GRADING` (giáo viên chưa chấm tự luận) |
| **Hết giờ** | `EXPIRED` / lượt bị tự nộp do hết thời gian |

### Card lượt thi

Mỗi card hiển thị:
- Tên đề + mã lượt (UUID rút gọn).
- Trạng thái (chip màu).
- Điểm (nếu đã chấm).
- Thời gian làm bài thực tế.
- Ngày nộp bài.

Click → trang attempt chi tiết:
- Nếu `COMPLETED`: xem điểm + đáp án đúng + giải thích.
- Nếu `IN_PROGRESS`: tiếp tục làm bài.
- Nếu `PENDING_GRADING`: xem phần trắc nghiệm đã chấm + chờ tự luận.

### Tìm kiếm & lọc

- Ô **🔍 Tìm theo tên đề / mã lượt**.
- Pills lọc theo trạng thái.

---

## 2. Kết quả học tập (`/learn/results`)

Đây là trang **phân tích sâu** dành cho bạn xem điểm yếu và lộ trình.
Nếu chưa hoàn thành lượt nào, bạn thấy:

```
┌────────────────────────────────────────────────┐
│   📭                                           │
│   Chưa có lượt thi hoàn thành nào.             │
│   Hoàn thành ít nhất 1 đề để xem phân tích.    │
│   [▶ Vào Ôn luyện ngay]                        │
└────────────────────────────────────────────────┘
```

### Khi đã có dữ liệu

#### Section 1 — Overview

```
┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐
│ 12  │ │ 78  │ │ 95  │ │ 4h  │
│Lượt │ │Điểm │ │Cao  │ │TG   │
│hoàn │ │TB   │ │nhất │ │học  │
└─────┘ └─────┘ └─────┘ └─────┘

🔥 Chuỗi học: 5 ngày liên tục
```

#### Section 2 — Trend 30 ngày

Biểu đồ kết hợp:
- **Cột** xanh = số lượt thi mỗi ngày.
- **Đường** vàng = điểm trung bình mỗi ngày.

→ Bạn thấy thói quen học của mình + ngày nào "phong độ tốt".

#### Section 3 — Theo chủ đề

Bảng:

| Chủ đề | Số câu | Đúng | Tỉ lệ |
|---|---|---|---|
| Tiếng Anh | 120 | 96 | 80% |
| CNTT — Mạng | 80 | 60 | 75% |
| CNTT — CSDL | 40 | 28 | **70%** ← yếu nhất |

→ Tỉ lệ thấp nhất được highlight đỏ → tập trung ôn chủ đề đó.

#### Section 4 — Theo độ khó

Pie chart:
- **Dễ**: đúng / tổng
- **Trung bình**: đúng / tổng
- **Khó**: đúng / tổng

#### Section 5 — 5 lượt gần nhất

Card list để bạn click vào ôn lại nhanh.

---

## 3. Đề đã lưu (`/learn/saved`)

```
❤ Đề đã lưu
Các đề bạn đánh dấu để làm lại hoặc ôn tập sau.

[Tất cả 3] [Ôn luyện 2] [Thi thử 1]
[🔍 Tìm theo tên đề...]

┌──────────┐ ┌──────────┐ ┌──────────┐
│Tiếng Anh │ │ Bảo hiểm │ │ CNTT     │
│Đang mở   │ │ Đang mở  │ │ Đang mở  │
│Tên đề... │ │Tên đề... │ │Tên đề... │
│⏱ 30p    │ │⏱ 45p    │ │⏱ 25p    │
│[Bắt đầu]│ │[Bắt đầu]│ │[Bắt đầu]│
└──────────┘ └──────────┘ └──────────┘
```

### Cách lưu một đề

- Trên **mọi card đề** (Trang chủ, Ôn luyện, Thi thử) có icon ❤
  ở góc trên phải.
- Click ❤ trống → đổ đỏ → đề được thêm vào `/learn/saved`.
- Click ❤ đỏ → bỏ lưu.

### Lưu ý

- Lưu đề **không tạo bản sao** — chỉ là bookmark.
- Đề bị admin gỡ → trên trang Saved bạn vẫn thấy nhưng không bấm thi
  được nữa (khoá 🔒).
- Đồng bộ qua server, bạn thấy danh sách giống nhau trên mọi thiết bị.

---

## Mẹo theo dõi tiến độ

- ✅ Sau mỗi tuần: vào **Kết quả học tập** xem trend + chủ đề yếu.
- ✅ Đề khó? Lưu ❤ → quay lại làm sau khi đã ôn.
- ✅ Lịch sử là nguồn ôn cuối cùng — đọc lại đáp án sai trước kỳ thi.
- ✅ Chuỗi học (streak) → cố gắng vào làm 1 đề mỗi ngày, dù ngắn.

---

→ Tiếp theo: [06 — FAQ](06-faq.md)
