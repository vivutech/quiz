# Thi thử preview đề

← [00 — Tổng quan giáo viên](00-tong-quan.md) · Tiếp theo: [02 — Tạo đề & cuộc thi](02-tao-de-quan-ly-cuoc-thi.md) · [Mục lục](../README.md)

---

**Vấn đề trước đây**: giáo viên tạo xong đề, muốn tự kiểm tra xem đề
chạy đúng không (đáp án đúng có khớp? câu hỏi có lỗi typo? thời gian
hợp lý?) — nhưng nhấn "Bắt Đầu Thi" thì gặp **403 Forbidden** vì
permission `attempts:start` chỉ cấp cho STUDENT.

**Giải pháp**: chế độ **Thi thử Preview**. Giáo viên/Admin được phép
start attempt trên ANY đề `PUBLISHED`, lượt thi này được đánh dấu
`isPreview = true` và **không tính vào BXH/thống kê**. Bạn có thể
chạy đi chạy lại bao nhiêu lần tuỳ ý.

---

## Khi nào dùng?

✅ Sau khi soạn đề trên CMS, **trước khi publish**.
✅ Khi học viên báo lỗi — bạn vào reproduce.
✅ Khi tạo đề cho cuộc thi (nội bộ exam) — không thể thi qua đường
   `/learn/contest` (vì chưa tới startAt) → preview là cách duy nhất.
✅ Khi sửa đáp án/câu hỏi — chạy lại để confirm.

---

## Cách bắt đầu thi thử preview

### Cách 1 — Từ trang thi thử (`/learn/exams`)

1. Đăng nhập với tài khoản TEACHER.
2. Vào `/learn/exams`.
3. Chọn đề muốn test → click **Bắt đầu thi** trên card.

### Cách 2 — Trực tiếp qua URL

```
/learn/attempt/start?examId={EXAM_ID}
```

Lấy `EXAM_ID` từ CMS.

### Cách 3 — Từ trang chi tiết cuộc thi

```
/learn/contest/{CONTEST_ID}
```

→ Click **Vào thi ngay** (giáo viên không bị chặn theo
`startAt`/`endAt` như học viên).

---

## Trang xác nhận trước khi thi

Khi bạn truy cập `/learn/attempt/start?examId=...` ở vai trò TEACHER,
trang sẽ tự nhận biết và hiện thêm 1 banner cảnh báo cùng đổi nhãn nút:

```
┌──────────────────────────────────────────────────────┐
│ [Thi thử] [Từng câu một]                             │
│ TÊN ĐỀ                                               │
├──────────────────────────────────────────────────────┤
│  📄 12       ⏱ 45        📚 2                        │
│  câu hỏi    phút        phần                         │
├──────────────────────────────────────────────────────┤
│ ⚠ LƯU Ý QUAN TRỌNG                                   │
│ • Đếm ngược bắt đầu ngay                             │
│ • Hết 45 phút hệ thống tự nộp                        │
│ • Đáp án autosave                                    │
├──────────────────────────────────────────────────────┤
│ ⚠ Chế độ thi thử (Preview) — dành cho giáo viên/admin│
│   Bạn đang chuẩn bị chạy đề ở chế độ KIỂM TRA.       │
│   Lượt thi này KHÔNG TÍNH VÀO BXH/THỐNG KÊ, không bị │
│   giới hạn cửa sổ thời gian, phòng ban, hay số lượt  │
│   tối đa. Có thể chạy đi chạy lại để kiểm tra đề     │
│   trước khi mở cho học viên.                         │
├──────────────────────────────────────────────────────┤
│           [← Quay lại]   [▶ Bắt Đầu Thi Thử (Preview)]│
└──────────────────────────────────────────────────────┘
```

Nhấn **▶ Bắt Đầu Thi Thử (Preview)** → vào màn hình làm bài.

---

## Trong khi làm bài preview

```
[← Ôn luyện]  [PREVIEW] TÊN ĐỀ
            Lượt thi thử nghiệm dành cho giáo viên — không tính vào BXH/thống kê.
                              [💾 Lưu nháp] [Mục lục] [⛶ Toàn màn hình]

┌──────────────────────────────────────────────────────┐
│ ⚠ Chế độ thi thử (Preview) — bạn đang chạy đề ở chế  │
│   độ kiểm tra dành cho giáo viên/admin. Lượt thi này │
│   KHÔNG TÍNH VÀO BẢNG XẾP HẠNG, không cộng vào thống │
│   kê học tập, và không bị giới hạn số lượt / cửa sổ  │
│   thời gian. Bạn có thể nộp bài để xem kết quả như   │
│   học viên thật.                                     │
└──────────────────────────────────────────────────────┘

[ Đếm ngược 44:58 ]  ← thật, vì bạn cần test cảm nhận thời gian
```

### Thay đổi UI so với học viên

- Title đề có prefix **`[PREVIEW]`**.
- Subtitle đổi thành "Lượt thi thử nghiệm dành cho giáo viên — không tính vào BXH/thống kê."
- Banner Alert vàng cố định ngay dưới header để bạn không nhầm.

### Hành vi giống học viên

- Đếm ngược chạy thật (để bạn cảm nhận đề có quá ngắn/quá dài không).
- Autosave realtime.
- Nộp bài → vào trang kết quả với chấm tự động phần trắc nghiệm.

---

## Sau khi nộp bài preview

### Trang kết quả

Giống học viên: điểm, từng câu Đúng/Sai, đáp án đúng. Bạn dùng để
**đối chiếu**:

- ❓ Câu nào hệ thống chấm sai? → kiểm tra `correctAnswer` trong CMS.
- ❓ Câu nào ý không rõ? → sửa nội dung trong CMS.
- ❓ Đề có 2 câu hỏi giống nhau? → xoá 1 trong CMS.
- ❓ Tự luận có đủ chỗ nhập? → confirm UX OK.

### Trong các thống kê

- BXH overall/exam/contest: **không có** lượt preview.
- `getResultsSummary` cho giáo viên: cũng filter `isPreview=false` →
  bạn không thấy preview của mình trong "Kết quả học tập" cá nhân.
- Lịch sử thi (`/learn/history`): **CÓ** hiện lượt preview, kèm cờ
  để bạn xem lại.

### Sửa đề rồi test lại

Bạn có thể chạy lại bao nhiêu lần tuỳ ý — không bị block bởi:

- Cửa sổ availability đã đóng / chưa mở.
- Phòng ban (department).
- `maxAttemptsPerUser`.
- "Đang có 1 bài thi IN_PROGRESS khác".
- "Đề thuộc cuộc thi" (vẫn vào được không qua /contest).

> ⚠️ **Lưu ý**: hệ thống vẫn block 1 PREVIEW IN_PROGRESS cùng đề. Tức
> nếu bạn đang dở 1 lượt preview của đề X mà nhấn Bắt Đầu lần nữa,
> hệ thống đưa bạn về **lượt cũ** (resume), không tạo mới. Muốn lượt
> mới: nộp/kết thúc lượt cũ trước.

---

## Reset / Xoá lượt preview

Hiện tại không có nút "Xoá preview attempt" trên UI. Lượt preview giữ
trên DB nhưng vô hại. Nếu cần dọn dẹp:

```sql
DELETE FROM exam_attempts
WHERE is_preview = true
  AND user_id = '{teacher_user_id}';
```

(chỉ chạy được nếu bạn có quyền DB admin)

---

## Câu hỏi thường gặp

**Q: Học viên có thể chuyển role thành TEACHER để dùng preview không?**
A: Không. Role chỉ admin gán được. Học viên vẫn bị block ở 403 nếu cố.

**Q: Tôi muốn test đề CHƯA `PUBLISHED`?**
A: Hiện tại preview yêu cầu đề `PUBLISHED`. Cách khắc phục: publish ở
đơn vị test (department riêng cho QA), test xong thì sửa và publish
chính thức.

**Q: Lượt preview của tôi có bị xoá tự động không?**
A: Không. Chúng ở lại DB. Bạn có thể xem trong `/learn/history` (kèm
prefix `[PREVIEW]` trên trang chi tiết).

**Q: Tôi vào `/learn/attempt/start?examId=...` mà vẫn báo Forbidden?**
A: Có thể vì:
1. Tài khoản chưa được gán role TEACHER → liên hệ admin.
2. Token cũ chưa có quyền `attempts:start` mới → đăng xuất + đăng nhập lại.
3. Đề đó status `DRAFT` thay vì `PUBLISHED` → publish trước.

**Q: Preview có gửi notification cho admin không?**
A: Không. Đây là việc nội bộ, không tracking.

---

→ Tiếp theo: [02 — Tạo đề & cuộc thi](02-tao-de-quan-ly-cuoc-thi.md)
