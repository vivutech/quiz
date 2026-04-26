# Ôn luyện & Thi thử

← [01 — Hồ sơ](01-ho-so-va-tai-khoan.md) · Tiếp theo: [03 — Cuộc thi](03-cuoc-thi.md) · [Mục lục](../README.md)

---

Hệ thống có 2 loại đề chính cho học viên:

| Loại | Đường đi | Đặc điểm |
|---|---|---|
| **Ôn luyện (PRACTICE)** | `/learn/practice` | Tự luyện, **không giới hạn lượt**, thường ngắn |
| **Thi thử (MOCK)** | `/learn/exams` | Mô phỏng kỳ thi thật, có thời gian + điều kiện nghiêm túc |

Đề thuộc cuộc thi (CONTEST) **không hiển thị ở 2 trang trên** — bạn truy
cập qua trang [Cuộc thi](03-cuoc-thi.md).

---

## Trang Ôn luyện (`/learn/practice`)

- Hiển thị grid các đề tự luyện theo chủ đề.
- Mỗi card có: tiêu đề, độ khó, ~thời gian, số lượt bạn đã làm.
- Chọn đề → trang **Trước khi thi** → Bắt Đầu.
- Đề ôn luyện thường:
  - Không giới hạn `maxAttemptsPerUser` (làm bao nhiêu lần tuỳ ý).
  - Hiển thị đáp án đúng + giải thích NGAY sau khi chọn (chế độ học).

> 💡 **Mẹo**: dùng Ôn luyện để học, dùng Thi thử để kiểm tra trình độ.

---

## Trang Thi thử (`/learn/exams`)

### Bố cục

```
┌─────────────────────────────────────────────────────┐
│ Thi thử          9 đề · 24 phút TB · 3 chủ đề       │
├─────────────────────────────────────────────────────┤
│ [Tất cả 9] [Tiếng Anh 3] [CNTT 4] [Bảo hiểm 2]      │
│ [🔍 Tìm theo tên...]   [Mọi thời gian ▼] [Mới nhất▼]│
├─────────────────────────────────────────────────────┤
│  ┌──────────┐ ┌──────────┐ ┌──────────┐             │
│  │ Bảo hiểm │ │ Bảo hiểm │ │ CNTT     │             │
│  │ Đang mở  │ │ Đang mở  │ │ Đang mở  │             │
│  │ Tiêu đề  │ │ Tiêu đề  │ │ Tiêu đề  │             │
│  │ ⏱ 45p   │ │ ⏱ 25p   │ │ ⏱ 30p   │             │
│  │ 🔁 5 lần │ │ 🔁 3 lần │ │ 🔁 3 lần │             │
│  │[Bắt đầu]│ │[Bắt đầu]│ │[Bắt đầu]│             │
│  └──────────┘ └──────────┘ └──────────┘             │
└─────────────────────────────────────────────────────┘
```

### Bộ lọc

- **Chủ đề**: Tất cả / Tiếng Anh / CNTT / Bảo hiểm / Khác (auto-detect từ tiêu đề).
- **Thời gian làm bài**: < 15 phút / 15–30 / 30–60 / > 60.
- **Tìm kiếm**: tên đề (không phân biệt hoa thường).
- **Sắp xếp**: Mới nhất / Phổ biến (theo lượt thi) / Thời gian tăng/giảm dần.

### Thông tin trên card

| Icon | Ý nghĩa |
|---|---|
| Pill xanh **Đang mở** | Đề đang trong cửa sổ thi |
| Pill xám **Chưa mở** | Đề chưa tới `availableFrom` |
| 🔒 | Đề đã đóng (`availableUntil` đã qua) |
| ⏱ X phút | Thời gian làm bài |
| 🔁 X lần | Số lượt còn lại của bạn |
| ❤️ | Đã đánh dấu đề (saved/bookmarked) — xem [Đề đã lưu](05-ket-qua-va-lich-su.md#đề-đã-lưu) |

---

## Trang trước khi thi (`/learn/attempt/start?examId=...`)

Khi bạn click một card, hệ thống **không lập tức tạo lượt** mà đưa bạn
qua trang xác nhận để đảm bảo bạn sẵn sàng:

```
┌─────────────────────────────────────────────────────┐
│ [Thi thử] [Từng câu một]                            │
│ TÊN ĐỀ                                              │
│ Mô tả ngắn về đề                                    │
├─────────────────────────────────────────────────────┤
│  📄 12       ⏱ 45        📚 2                       │
│  câu hỏi    phút        phần                        │
├─────────────────────────────────────────────────────┤
│  ① CẤU TRÚC BÀI THI                                 │
│  ▸ Phần I — Trắc nghiệm (10 câu)                    │
│  ▸ Phần II — Tự luận nghiệp vụ (2 câu)              │
├─────────────────────────────────────────────────────┤
│  ⚠ LƯU Ý QUAN TRỌNG                                 │
│  • Đếm ngược bắt đầu ngay khi nhấn Bắt Đầu          │
│  • Hết 45 phút hệ thống tự nộp bài                  │
│  • Không mở thêm bài thi khác                       │
│  • Đáp án autosave liên tục                         │
├─────────────────────────────────────────────────────┤
│             [← Quay lại]   [▶ Bắt Đầu Thi]          │
└─────────────────────────────────────────────────────┘
```

### Các Alert đặc biệt có thể xuất hiện

| Alert | Lý do | Hành động |
|---|---|---|
| ℹ️ "Bạn đã mở bài thi này trước đó" | Có lượt IN_PROGRESS cùng đề | Nút đổi thành **▶ Tiếp Tục Bài Thi** |
| ⚠️ "Bạn đang có bài thi khác chưa hoàn thành" | IN_PROGRESS đề khác | Phải nộp/huỷ bài kia trước |
| ℹ️ "Đề này thuộc một cuộc thi" | Đề thuộc Contest | Bạn được điều hướng sang trang Cuộc thi |
| ❌ "Không thể bắt đầu bài thi" | Vd: hết lượt, hết cửa sổ | Đọc message chi tiết bên dưới Alert |

---

## Trong khi làm bài

### Header bài thi

```
[← Ôn luyện]  TIÊU ĐỀ ĐỀ
            Làm bài và nộp kết quả. Hệ thống tự lưu đáp án.
                              [💾 Lưu nháp] [Mục lục] [⛶ Toàn màn hình]
```

### Banner đếm ngược

- Hiện ngay dưới header.
- Format: **HH:MM:SS** (giờ:phút:giây).
- Còn dưới 5 phút → đổi sang **vàng cảnh báo**.
- Còn dưới 1 phút → đổi **đỏ** + rung nhẹ.

### Thanh tiến độ

```
██████░░░░  60% · Đã trả lời 9/15 câu
[Lịch sử] [Danh sách đề]
```

### Khu vực câu hỏi

- Hiển thị TỪNG CÂU MỘT (`displayMode: ONE_BY_ONE`) hoặc TẤT CẢ
  (`ALL_IN_ONE`) tuỳ cấu hình đề.
- Header câu hỏi có:
  - Mã câu (vd "EN — Trắc nghiệm tổng hợp · Câu 1/6")
  - Nút `Mục lục` để nhảy giữa câu
  - Nút `Toàn màn hình`
  - Số "đ ã l à m" — số câu đã có đáp án

### Các loại câu hỏi

| Type | Cách trả lời |
|---|---|
| **SINGLE_CHOICE** | Chọn 1 đáp án (radio button) |
| **MULTI_CHOICE** | Tick nhiều đáp án (checkbox) — không tích = sai |
| **TRUE_FALSE** | Chọn Đúng / Sai |
| **ERROR_IDENTIFICATION** | Chọn lỗi sai trong câu/đoạn |
| **FILL_BLANK** | Gõ đáp án vào ô trống |
| **MATCHING** | Kéo thả ghép cặp |
| **ORDERING** | Sắp xếp các phần tử theo thứ tự |
| **ESSAY** | Soạn văn bản dài — autosave từng vài giây |
| **FILE_UPLOAD** | Đính kèm file (Word/PDF/ảnh) — upload qua MinIO/S3 |

### Cơ chế lưu

- **Realtime autosave**: mỗi thay đổi đáp án → server qua WebSocket
  (`attempt:autosave`).
- Tag `Đã lưu` ở header chỉ thời điểm save gần nhất.
- Mất mạng tạm thời? → trình duyệt lưu local + gửi lại khi online.
- Refresh tab → quay lại đúng câu đang làm.

### Mục lục

Nút "Mục lục" mở Drawer/Modal hiển thị toàn bộ câu hỏi:

- 🟢 Câu đã trả lời
- ⚪ Câu chưa trả lời
- 🚩 Câu bạn đánh dấu để xem lại sau

Nhấn vào số câu → nhảy đến câu đó.

---

## Nộp bài

### Cách nộp

- Nhấn nút **🟦 Nộp bài** (cuối câu cuối cùng hoặc trên thanh điều hướng).
- Confirm modal: "Bạn đã trả lời X/N câu — chắc chắn nộp?".
- Sau khi nộp, không quay lại sửa được nữa.

### Hết giờ

Khi đếm ngược về 0:
- Hệ thống **auto-submit** ngay tại deadline.
- Trạng thái thành `COMPLETED` (chấm tự động xong) hoặc `PENDING_GRADING`
  (nếu có câu tự luận chờ giáo viên chấm).

### Sau khi nộp

| Trạng thái | Bạn thấy gì |
|---|---|
| `COMPLETED` | Trang **Kết quả**: tổng điểm, từng câu Đúng/Sai, đáp án đúng, giải thích |
| `PENDING_GRADING` | Banner "Chờ chấm tự luận" — phần trắc nghiệm đã có điểm tạm thời |
| Sau khi giáo viên chấm | Bạn nhận **Thông báo** + có nhận xét từng câu |

---

## Mẹo làm bài hiệu quả

- ✅ Đọc kỹ **LƯU Ý QUAN TRỌNG** trước khi bấm Bắt Đầu — đặc biệt với
  đề có giới hạn lượt (vd 3 lần).
- ✅ Câu khó → bỏ qua, làm câu dễ trước → quay lại bằng Mục lục.
- ✅ Câu tự luận: viết vào **Notes** rồi paste vào ô câu trả lời — tránh
  mất bài khi reload.
- ✅ Còn 5 phút: ngừng làm câu mới, **rà soát** câu đã làm.
- ❌ Đừng mở Dev Tools / inspect — không có lợi và bị log.
- ❌ Đừng paste nội dung từ web khác — đa số đề có quy định đạo đức.

---

→ Tiếp theo: [03 — Cuộc thi](03-cuoc-thi.md)
