# Cuộc thi & ghi danh

← [02 — Ôn luyện & Thi thử](02-on-luyen-thi-thu.md) · Tiếp theo: [04 — Bảng xếp hạng](04-bang-xep-hang.md) · [Mục lục](../README.md)

---

**Cuộc thi (Contest)** là kỳ thi nội bộ theo đợt — có lịch cố định, điều
kiện tham gia, bảng xếp hạng riêng, và thường có giải thưởng/công nhận
thành tích từ đơn vị. Khác với thi thử thông thường, cuộc thi:

- Có **cửa sổ thời gian** cố định (vd: 08:00 26/04 → 23:59 10/05).
- Có thể yêu cầu **ghi danh trước** trong hạn `registerDeadline`.
- Có **bảng xếp hạng riêng** (chỉ tính lượt thi trong cuộc thi này).
- Thường giới hạn **số lượt / người** (vd 1–3 lần).

---

## Truy cập

Trang `/learn/contest` — click `🏆 Cuộc thi` ở thanh nav trên cùng.

### Bố cục

```
┌─────────────────────────────────────────────────────┐
│ Hero gradient cyan:                                 │
│   [🏆 CUỘC THI]                                      │
│   Tham gia & ghi tên trên bảng vinh danh            │
│   Cuộc thi theo đợt — điều kiện cố định, BXH riêng. │
│             ┌──┐ ┌──┐ ┌──┐                          │
│             │ 2│ │ 4│ │ 1│  ← Đang / Sắp / Đã ghi   │
│             └──┘ └──┘ └──┘     danh                 │
├─────────────────────────────────────────────────────┤
│ [🔥 Đang diễn ra 2] [📅 Sắp 4] [✓ Đã ghi danh 1]    │
│                                  [⏱ Đã kết thúc 0]  │
├─────────────────────────────────────────────────────┤
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐    │
│  │ Đang diễn ra│ │ Đang diễn ra│ │ Đang diễn ra│    │
│  │ Tiêu đề     │ │ Tiêu đề     │ │ Tiêu đề     │    │
│  │ Mô tả ngắn  │ │ Mô tả ngắn  │ │ Mô tả ngắn  │    │
│  │ ⏱ 25p ⭐ 10 │ │ ⏱ 20p ⭐ 6  │ │ ⏱ 30p ⭐ 8  │    │
│  │ Còn lại     │ │ Còn lại     │ │ Còn lại     │    │
│  │ 5d 10:25:42 │ │ 13d 10:25   │ │ 9d 19:55    │    │
│  │[Chi tiết]   │ │[Chi tiết]   │ │[Chi tiết]   │    │
│  │  [Vào thi →]│ │  [Vào thi →]│ │  [Vào thi →]│    │
│  └─────────────┘ └─────────────┘ └─────────────┘    │
└─────────────────────────────────────────────────────┘
```

### 4 tab phân loại

| Tab | Cuộc thi nào hiện ở đây? |
|---|---|
| 🔥 **Đang diễn ra** | `now` nằm trong `[startAt, endAt]` — bạn có thể vào thi ngay |
| 📅 **Sắp diễn ra** | `now < startAt` — chuẩn bị mở; có thể ghi danh nếu được phép |
| ✓ **Đã ghi danh** | Bạn đã bấm "Ghi danh" và chưa huỷ — chưa kết thúc |
| ⏱ **Đã kết thúc** | `endAt < now` — xem lại BXH, kết quả cá nhân |

> Số nhỏ trong pill (vd `2`, `4`) là số lượng — giúp bạn biết phải tab
> nào trước khi click.

---

## Card cuộc thi — chi tiết

| Thành phần | Ý nghĩa |
|---|---|
| Pill trạng thái | 🔥 Đỏ (Đang) · 📅 Xanh (Sắp) · ⏱ Xám (Kết thúc) |
| Pill **✓ Đã ghi danh** | Hiện nếu bạn đã ghi danh thành công |
| Tiêu đề | Click vào **chính tiêu đề** = đi tới trang chi tiết |
| Mô tả ngắn | Tối đa 2 dòng |
| ⏱ X phút | Thời gian làm bài |
| ⭐ X câu | Số câu hỏi |
| 👥 X ghi danh | Tổng đã ghi danh (chỉ hiện nếu cuộc thi cho phép) |
| Pill countdown | Còn lại / Bắt đầu sau · cập nhật từng giây |

### 2 nút phía dưới card

| Nút | Khi nào dùng |
|---|---|
| **Xem chi tiết** | Mọi trường hợp — đi đến trang chi tiết |
| **Vào thi** | Chỉ hiện ở tab Đang diễn ra |
| **Ghi danh** | Chỉ hiện ở tab Sắp + đang trong hạn ghi danh |
| **Huỷ ghi danh** | Hiện ở tab Sắp nếu đã ghi danh |
| **BXH** | Hiện ở tab Đã kết thúc → đi tới trang Bảng xếp hạng |

---

## Trang chi tiết cuộc thi (`/learn/contest/[id]`)

Click `Xem chi tiết` hoặc tiêu đề card → trang chi tiết:

```
Cuộc thi / SEED: ...                              [← Quay lại]
TÊN CUỘC THI

┌─────────────────────────────────────────────────────┐
│ HERO (banner hoặc gradient cyan)                    │
│  [🔥 ĐANG DIỄN RA] [#code]                          │
│                                                     │
│  TÊN CUỘC THI THẬT TO                               │
│  Mô tả ngắn dưới title                              │
│                          🏆 (watermark mờ)          │
│  📅 00:00 20/04 → 23:59 30/04                       │
│  KẾT THÚC SAU  5d 08:37:09     [▶ Vào thi ngay]     │
└─────────────────────────────────────────────────────┘

┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐
│ ⭐ 6 │ │ ⏱ 20p│ │ 👥 0 │ │ 🔥 3 │
│Câu hỏi│ │TG/lượt│ │Ghi   │ │Lượt  │
│      │ │      │ │danh  │ │tối đa│
└──────┘ └──────┘ └──────┘ └──────┘

[ℹ Thông tin] [👥 Người ghi danh (1)]
─────────────────────────────────────
THỂ LỆ & MÔ TẢ
Mô tả dài ...

LỊCH TRÌNH
  Bắt đầu       08:00 26/04/2026
  Kết thúc      17:00 25/05/2026
  Hạn ghi danh  08:00 26/04/2026

TIÊU CHÍ XẾP HẠNG
  🏆 Điểm cao nhất → Thời gian ngắn nhất
```

### Stat tiles 4 cột

- **Số câu hỏi** — số câu trong đề.
- **Thời gian** — phút làm 1 lượt.
- **Đã ghi danh** — tổng số người đã đăng ký.
- **Số lượt tối đa / người** — vd 3 lần.

### Tab "Thông tin"

3 section:

1. **Thể lệ & mô tả**: text dài giáo viên/admin viết.
2. **Lịch trình**: bắt đầu, kết thúc, hạn ghi danh.
3. **Tiêu chí xếp hạng**: cách tính thứ hạng + tag "Công bố sau khi
   kết thúc" nếu cuộc thi đó ẩn BXH cho đến lúc end.

### Tab "Người ghi danh"

- Chỉ hiện nếu cuộc thi bật `showRegistrants=true`.
- Danh sách: avatar (chữ cái đầu tên), tên, đơn vị, ngày ghi danh, số thứ tự.
- Cuộn mượt với nhiều người ghi danh.

---

## Ghi danh trước

### Khi nào cần ghi danh?

- Cuộc thi có flag `allowPreRegister=true`.
- Bạn còn trong hạn `registerDeadline` (mặc định = `startAt` nếu không khai báo).

### Cách ghi danh

#### Từ trang list

- Mở tab **Sắp diễn ra**.
- Card hiện nút **🟦 Ghi danh** → click.
- Toast "Đã ghi danh".
- Card đổi sang nút **Huỷ ghi danh** + xuất hiện pill **✓ Đã ghi danh**.

#### Từ trang chi tiết

- Hero hiện nút **▶ Ghi danh ngay** (nền trắng, chữ cyan).
- Click → toast confirm → reload data.

### Huỷ ghi danh

- Trước khi cuộc thi `startAt` → có nút **Huỷ ghi danh** (chỉ trên tab
  Sắp / chi tiết).
- Sau khi đã `startAt` → KHÔNG huỷ được nữa (system trả lỗi
  *"Cuộc thi đã bắt đầu — không thể huỷ ghi danh"*).

### Trạng thái không ghi danh được

| Trạng thái | Hiển thị | Lý do |
|---|---|---|
| Cuộc thi không bật pre-register | "Chưa mở ghi danh" (xám) | `allowPreRegister=false` |
| Quá hạn ghi danh | "Đã đóng ghi danh" (xám) | `now > registerDeadline` |
| Đã trong startAt-endAt | KHÔNG nút ghi danh | Vào thẳng "Vào thi" |

---

## Vào thi

### Điều kiện

- Cuộc thi đang trong cửa sổ `[startAt, endAt]` ✓
- Bạn thuộc đơn vị được phép (`departmentIds`) ✓ (nếu có khai báo)
- Bạn còn lượt (`maxAttemptsPerUser`) ✓
- Bạn đã ghi danh (nếu cuộc thi yêu cầu)

### Cách bắt đầu

- Click **▶ Vào thi ngay** (hero) hoặc nút **Vào thi** trên card.
- Hệ thống tạo `ExamAttempt` rồi điều hướng `/learn/attempt/{id}`.
- Từ đây làm bài giống thi thường — xem [02 — Ôn luyện & Thi thử](02-on-luyen-thi-thu.md#trong-khi-làm-bài).

### Lỗi có thể gặp

| Lỗi | Khắc phục |
|---|---|
| "Cuộc thi chưa bắt đầu" | Đợi đến `startAt` |
| "Cuộc thi đã kết thúc" | Hết hạn — chỉ xem được BXH |
| "Bạn không thuộc đơn vị được phép tham gia" | Liên hệ admin nếu sai |
| "Đã hết số lượt thi cho phép" | Bạn dùng hết `maxAttemptsPerUser` |

---

## Sau khi cuộc thi kết thúc

- Tab **Đã kết thúc** trong list cuộc thi sẽ chứa các cuộc bạn từng tham gia.
- Trên card có nút **BXH** → đi đến `/learn/leaderboard?scope=contest&contestId=...` để xem thứ hạng.
- Nếu cuộc thi bật `announceAfterEnd=true`, BXH chỉ hiện sau khi `endAt`
  qua → trước đó bạn sẽ thấy "🔒 Đang chờ công bố".

---

→ Tiếp theo: [04 — Bảng xếp hạng](04-bang-xep-hang.md)
