# Bảng xếp hạng

← [03 — Cuộc thi](03-cuoc-thi.md) · Tiếp theo: [05 — Kết quả & lịch sử](05-ket-qua-va-lich-su.md) · [Mục lục](../README.md)

---

Trang `/learn/leaderboard` cho bạn so tài với học viên khác qua **3 phạm
vi xếp hạng**. Mỗi phạm vi có cách tính điểm và sắp xếp khác nhau.

```
┌─────────────────────────────────────────────────────┐
│ 🏆 Bảng xếp hạng                                    │
│ So tài với học viên khác — điểm thi, tỉ lệ đúng     │
│ và thành tích cuộc thi.                             │
├─────────────────────────────────────────────────────┤
│ [🌐 Toàn hệ thống] [📄 Theo đề thi] [🏆 Theo cuộc]  │
│                          [7 ngày] [30 ngày] [Tất cả]│
├─────────────────────────────────────────────────────┤
│  🏆 Top 3 học viên                                  │
│             ┌─────┐                                 │
│             │  1  │ ← Học viên mẫu                  │
│      ┌─────┐│ 👑  │┌─────┐                          │
│      │  2  ││10135││  3  │                          │
│      └─────┘└─────┘└─────┘                          │
│   Chưa có    Học viên   Chưa có                     │
│             Khoa CNTT                               │
├─────────────────────────────────────────────────────┤
│  Hạng  Tên             Đơn vị     Điểm    Đúng     │
│  4    Nguyễn A         CNTT       95.2    98%      │
│  5    Trần B           Toán       88.1    91%      │
│  ...                                                │
│  ───────  •••  ───────                              │
│  42    BẠN — Bùi Quang  CNTT      72.5    78%      │
└─────────────────────────────────────────────────────┘
```

---

## 3 phạm vi xếp hạng

### 1. 🌐 Toàn hệ thống (`scope=overall`)

- Lấy **tất cả** lượt thi `COMPLETED` của học viên — KHÔNG bao gồm đề
  cuộc thi (đề `contestId != null` bị loại).
- Lượt thi **preview của giáo viên** không tính.
- Có **bộ lọc thời gian** (period filter): 7 ngày / 30 ngày / Tất cả.

#### Công thức XP

```
XP = completedAttempts × 10
   + avgScore × 20
   + correctRate × 100
```

Trong đó:
- `completedAttempts` = số bài đã hoàn thành.
- `avgScore` = điểm trung bình tất cả lượt.
- `correctRate` = tỉ lệ đúng tổng (correct / total questions).

→ Học viên nào kết hợp **làm nhiều + điểm cao + tỉ lệ đúng cao** sẽ
lên đầu BXH.

### 2. 📄 Theo đề thi (`scope=exam`)

- Bạn **chọn 1 đề** từ dropdown.
- BXH liệt kê người thi đề đó, sắp xếp theo **điểm cao nhất → thời
  gian ngắn nhất**.
- Mỗi học viên chỉ được tính **lượt tốt nhất** trên đề.
- Không có period filter.

### 3. 🏆 Theo cuộc thi (`scope=contest`)

- Bạn chọn 1 cuộc thi từ dropdown.
- Sắp xếp theo `rankCriteria` của cuộc thi đó:

| `rankCriteria` | Sort |
|---|---|
| `SCORE` | Điểm cao → Thời gian ngắn |
| `TIME` | Thời gian ngắn → Điểm cao |
| `EARLIEST` | Người nộp bài sớm nhất |

#### Trường hợp đặc biệt

- **`announceAfterEnd=true`**: trước khi `endAt` qua, bạn thấy card
  khoá 🔒 "Đang chờ công bố — kết quả sẽ hiện sau khi cuộc thi kết thúc".
- **Chưa có dữ liệu**: hiện empty-state "Chưa có kết quả cuộc thi".

---

## Hiển thị

### Top 3 — Podium

3 cột bậc thang dạng:

```
        ┌────┐
        │ 👑 │  ← Top 1, cao 100% + vương miện
   ┌────┘1   └────┐
   │ 🥈        🥉 │
   │ 2          3 │  ← Top 2 (72%) trái, Top 3 (55%) phải
   └────────────┘
```

- Tên + đơn vị in dưới.
- Điểm/XP in trên đỉnh cột.
- Nếu chưa đủ 3 người: cột trống "Chưa có" + dấu hỏi mờ.

### Bảng — rank 4 trở lên

- Hạng 4, 5, 6 ... (sequential).
- Cột: Hạng · Tên · Đơn vị · Điểm · Tỉ lệ đúng.
- Hàng của **bạn** (nếu trong top N) → highlight nền xanh nhạt + tag
  **"Bạn"**.

### "Bạn" ngoài top N

Nếu bạn ở hạng > 50 (limit mặc định) → hệ thống vẫn tìm và **hiển thị
riêng** ở cuối bảng:

```
...
50  Phạm Z       Toán    60.1   65%
─── ••• ───
72  BẠN — A      CNTT    52.3   58%   ← highlight
```

→ Bạn luôn biết mình đứng thứ mấy, ngay cả khi không lọt top.

---

## Bộ lọc thời gian (chỉ cho Toàn hệ thống)

```
[7 ngày] [30 ngày] [Tất cả]
```

- **7 ngày**: chỉ tính lượt có `endTime >= now - 7 ngày`. Phù hợp xem
  ai active gần đây.
- **30 ngày**: thường dùng cho BXH tháng.
- **Tất cả**: từ trước đến giờ.

> 💡 Nếu BXH "Tất cả" toàn người cũ, đổi sang **7 ngày** để xem ai đang
> hot trong tuần này.

---

## Mẹo lên BXH

| Mục tiêu | Hành động |
|---|---|
| Tăng XP nhanh | Làm nhiều đề ngắn (tăng `completedAttempts × 10`) |
| Lên hạng "Theo đề" | Thi lại đề đó nhiều lần để có lượt điểm cao |
| Lên hạng cuộc thi | Đăng ký sớm, thi ngày đầu (tránh deadline đông), chọn lượt thử dạng nháp trước nếu cuộc thi cho phép |
| Tránh bị tụt hạng | Duy trì **chuỗi học** (streak) — vào làm bài đều mỗi ngày |

---

## Câu hỏi thường gặp

**BXH bao lâu cập nhật?**
→ Realtime — sau khi nộp bài và chấm xong, lượt thi vào BXH ngay (sau ≤ 1s).

**Lượt PREVIEW của giáo viên có tính BXH không?**
→ Không. Backend filter `isPreview: false` ở mọi query BXH.

**Tôi không thấy mình trong BXH dù đã thi?**
→ Lý do có thể:
- Lượt thi đang `PENDING_GRADING` (chờ chấm tự luận).
- Đề có `contestId` → không vào BXH overall mà vào BXH contest.
- Period filter đang lọc 7 ngày mà bạn thi cũ hơn.

**Tại sao BXH cuộc thi báo "Đang chờ công bố"?**
→ Cuộc thi bật `announceAfterEnd=true` — phải chờ qua `endAt`.

---

→ Tiếp theo: [05 — Kết quả & lịch sử](05-ket-qua-va-lich-su.md)
