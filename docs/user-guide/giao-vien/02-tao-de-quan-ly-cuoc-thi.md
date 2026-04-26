# Tạo đề & quản lý cuộc thi

← [01 — Thi thử preview đề](01-thi-thu-preview.md) · [Mục lục](../README.md)

---

Trang này tóm tắt **luồng** giáo viên thực hiện trên CMS — chi tiết
từng màn hình xem trong `docs/cms-manual-outline-vn.md` hoặc training
nội bộ.

---

## A. Tạo đề thi (PRACTICE / MOCK)

```
1. CMS → Question Bank → tạo các câu hỏi cần thiết
       ↓
2. CMS → Exams → "Tạo đề mới"
       ↓
3. Cấu hình đề: type, displayMode, timeLimit, maxAttempts, dept...
       ↓
4. Thêm câu vào đề (sections > examQuestions)
       ↓
5. Save (status: DRAFT)
       ↓
6. ⭐ THI THỬ PREVIEW (xem [01](01-thi-thu-preview.md))
       ↓
7. Sửa lỗi nếu có → preview lại
       ↓
8. PUBLISH (status: PUBLISHED) → học viên thấy đề
```

### Các trường quan trọng của Exam

| Trường | Ý nghĩa | Lưu ý |
|---|---|---|
| `title` | Tên đề | Học viên thấy ở mọi list |
| `type` | PRACTICE / MOCK / CONTEST | CONTEST = đề internal của cuộc thi, không list ở `/learn/exams` |
| `status` | DRAFT / PUBLISHED / ARCHIVED | Chỉ PUBLISHED mới start được |
| `displayMode` | ONE_BY_ONE / ALL_IN_ONE | UX hiển thị câu hỏi |
| `timeLimitMins` | Phút làm bài | `null` = không giới hạn |
| `maxAttemptsPerUser` | Số lượt / người | `null` = không giới hạn |
| `availableFrom` / `availableUntil` | Cửa sổ thi | `null` = luôn mở |
| `examDepartments[]` | Đơn vị được phép thi | Rỗng = mọi đơn vị |
| `isDynamic` + `matrixConfig` | Đề động theo ma trận | Sinh câu random theo topic + count + points |

### Loại câu hỏi hỗ trợ

| Type | Trắc nghiệm? | Chấm tự động? |
|---|---|---|
| `SINGLE_CHOICE` | ✅ | ✅ |
| `MULTI_CHOICE` | ✅ | ✅ |
| `TRUE_FALSE` | ✅ | ✅ |
| `ERROR_IDENTIFICATION` | ✅ | ✅ |
| `FILL_BLANK` | ✅ | ✅ (so sánh chuỗi) |
| `MATCHING` | ✅ | ✅ |
| `ORDERING` | ✅ | ✅ |
| `ESSAY` | ❌ | ❌ → cần chấm tay |
| `FILE_UPLOAD` | ❌ | ❌ → cần chấm tay |

> Đề có ít nhất 1 câu ESSAY/FILE_UPLOAD → status sau nộp = `PENDING_GRADING`.

---

## B. Tạo cuộc thi

```
1. CMS → Contests → "Tạo cuộc thi mới"
       ↓
2. Cấu hình:
   - title, code, shortDesc, description
   - startAt / endAt (cửa sổ chính)
   - allowPreRegister + registerDeadline (nếu cần ghi danh trước)
   - showRegistrants (cho học viên thấy danh sách ghi danh không?)
   - showCountdown (hiện đếm ngược trước thi không?)
   - announceAfterEnd (BXH ẩn cho đến endAt?)
   - rankCriteria: SCORE / TIME / EARLIEST
   - departmentIds[] (đơn vị được thi)
   - maxAttemptsPerUser
       ↓
3. Hệ thống tự tạo internal Exam (type=CONTEST) gắn với contest
       ↓
4. Bạn thêm câu hỏi vào internal exam (CMS: Contest detail > Questions)
       ↓
5. ⭐ THI THỬ PREVIEW cuộc thi (qua /learn/contest/[id] → Vào thi)
       ↓
6. PUBLISH cuộc thi (status PUBLISHED) → học viên thấy & ghi danh
```

### `rankCriteria`

| Giá trị | Cách sắp xếp BXH |
|---|---|
| `SCORE` (mặc định) | Điểm cao nhất → Thời gian ngắn nhất |
| `TIME` | Thời gian ngắn nhất → Điểm cao nhất |
| `EARLIEST` | Người nộp bài sớm nhất |

### `pickMode`

| Giá trị | Hành vi |
|---|---|
| `FIXED` | Mọi học viên thấy cùng 1 set câu, cùng thứ tự |
| `RANDOM_ORDER` | Cùng câu, đảo thứ tự khác nhau cho mỗi người |
| `RANDOM_SUBSET` | Pick ngẫu nhiên N câu từ kho — mỗi người 1 đề khác |

> Với `RANDOM_*`, đảm bảo bạn TEST PREVIEW vài lần để xác minh distribution.

### `announceAfterEnd`

- `false` (mặc định): BXH cập nhật **realtime** từ khi cuộc thi bắt đầu.
- `true`: BXH **ẩn** cho đến lúc `endAt` qua → tăng kịch tính, tránh
  copycat. Học viên thấy card **🔒 Đang chờ công bố**.

### `showRegistrants`

- `true`: tab "Người ghi danh" hiển thị danh sách + số ghi danh trên card.
- `false`: tab vẫn hiện nhưng nội dung "Cuộc thi này không công khai
  danh sách người ghi danh".

---

## C. Mở cuộc thi cho học viên

Sau khi PUBLISH:

| Trạng thái thời gian | Học viên thấy ở đâu? |
|---|---|
| `now < startAt` | Tab **Sắp diễn ra** — có thể ghi danh nếu `allowPreRegister=true` |
| `startAt ≤ now ≤ endAt` | Tab **Đang diễn ra** — vào thi được |
| `now > endAt` | Tab **Đã kết thúc** — chỉ xem BXH |

Học viên đã ghi danh sẽ luôn thấy ở tab **Đã ghi danh** (kết hợp Đang/Sắp).

---

## D. Chấm bài tự luận

Sau khi học viên nộp bài có ESSAY/FILE_UPLOAD:

```
1. CMS → Attempts → filter status=PENDING_GRADING
       ↓
2. Mở từng lượt → xem câu tự luận → cho điểm + nhận xét
       ↓
3. Save → attempt status đổi thành COMPLETED
       ↓
4. Học viên nhận thông báo (chuông) "Bài của bạn đã được chấm"
       ↓
5. BXH cập nhật (nếu cuộc thi đang chạy & không announceAfterEnd)
```

Permission cần: `grading:read` (xem) + `grading:write` (chấm).

---

## E. Theo dõi & feedback

### CMS → Feedbacks

- Học viên gửi phản hồi từ chân trang website.
- Bạn (`feedbacks:read`) thấy danh sách, có thể trả lời + đóng feedback
  (`feedbacks:resolve`).
- Feedback liên quan câu hỏi → có link đến câu hỏi đó.

### CMS → Attempts (read)

- Bộ lọc theo: đề, học viên, đơn vị, status, ngày.
- Drill-down từng lượt → xem timeline thao tác.

---

## F. Best practice

### Soạn câu hỏi

- ✅ Mỗi câu trắc nghiệm có **đúng 1 đáp án rõ ràng** (tránh "tất cả
  đều đúng" trừ khi cố tình).
- ✅ Đặt `topicId` chính xác → BXH "Theo chủ đề" của học viên có ý nghĩa.
- ✅ Có giải thích (`explanation`) cho mọi câu — học viên học được sau khi sai.

### Soạn đề

- ✅ **PREVIEW trước khi PUBLISH** — bắt buộc.
- ✅ Cân bằng độ khó: 30% Dễ + 50% TB + 20% Khó.
- ✅ `timeLimitMins` = số câu × 1.5–2 phút (tuỳ độ khó).
- ✅ `maxAttemptsPerUser`: 3 lần là phổ biến cho mock; ôn luyện thì `null`.
- ✅ Nếu đề có ESSAY → `displayMode: ONE_BY_ONE` để học viên không bị
  ngợp.

### Mở cuộc thi

- ✅ Đặt `startAt` cách thời điểm publish ít nhất 24h để học viên kịp
  ghi danh.
- ✅ Nhắn admin gửi email/Zalo nhắc trước cuộc thi 1 ngày.
- ✅ `announceAfterEnd=true` cho cuộc thi nghiêm túc → tránh copycat.
- ✅ Sau cuộc thi: viết bài tổng kết (top 3, câu khó nhất...) đăng lên
  bảng tin nội bộ.

---

## G. Khi gặp sự cố

| Sự cố | Hành động |
|---|---|
| Học viên báo "đáp án đúng bị chấm sai" | Mở Preview → reproduce → kiểm `correctAnswer` |
| Cuộc thi đang chạy phát hiện câu lỗi | Sửa câu trong CMS → ảnh hưởng các lượt **chưa nộp**; lượt đã nộp giữ snapshot cũ |
| Cuộc thi cần dời lịch | Sửa `startAt`/`endAt` (chỉ admin có quyền `contests:update`) |
| Học viên không thấy đề | Check: status PUBLISHED? `availableFrom` đã qua? `examDepartments` có dept của họ? |
| Học viên báo bị "Đã hết số lượt" | `maxAttemptsPerUser` quá thấp — admin có thể tăng |

---

← [01 — Thi thử preview](01-thi-thu-preview.md) · [Mục lục](../README.md)
