# Tổng quan vai trò Giáo viên

← [Mục lục chính](../README.md) · Tiếp theo: [01 — Thi thử preview đề](01-thi-thu-preview.md)

---

Giáo viên (TEACHER) trong sQUIZ SFB có vai trò **soạn đề, kiểm tra đề,
mở cuộc thi, chấm bài**. Tài liệu này tập trung vào những gì bạn làm
**trên website học viên** (`/learn/*`). Việc soạn câu hỏi và đề thi
thường thực hiện trên CMS — xem `docs/cms-manual-outline-vn.md`.

---

## Bạn được làm gì?

### Ở website học viên (`/learn/*`)

| Trang | Quyền |
|---|---|
| Tất cả trang học viên | ✅ Xem giống học viên |
| `/learn/attempt/start?examId=...` | ✅ **Thi thử preview** đề bất kỳ — không bị giới hạn cửa sổ thời gian, phòng ban, số lượt |
| `/learn/contest/[id]` | ✅ Vào thi cuộc thi để kiểm tra đề (preview mode) |

### Ở CMS (riêng URL)

| Mục | Quyền (permission) |
|---|---|
| Categories / Topics / Tags | `categories:*`, `topics:*`, `tags:*` |
| Question bank | `questions:*`, `media:*` |
| Đề thi | `exams:write`, `exams:publish` |
| Cuộc thi | `contests:view`, `contests:create`, `contests:update`, `contests:publish` |
| Chấm bài | `grading:read`, `grading:write` |
| Lượt thi (CMS view) | `attempts:read` |
| Phòng ban (chỉ xem) | `departments:read` |
| Phản hồi học viên | `feedbacks:read`, `feedbacks:resolve` |

### Bạn KHÔNG được làm

| Hành động | Lý do |
|---|---|
| Quản lý người dùng (tạo/xoá user) | Quyền `rbac:*` chỉ ADMIN có |
| Tạo/sửa Phòng ban | Cùng lý do |
| Cấu hình Storage / Email / Notification global | ADMIN |
| Truy cập panel Admin (RBAC, audit logs) | ADMIN |

---

## Workflow điển hình

```
1. Tạo câu hỏi (CMS)
       ↓
2. Tạo đề + nhúng câu hỏi (CMS)
       ↓
3. ⭐ THI THỬ PREVIEW (website /learn) — kiểm tra đề chạy đúng
       ↓
4. PUBLISH đề (CMS)
       ↓
5. (Tuỳ chọn) Tạo Cuộc thi gắn đề + cấu hình lịch (CMS)
       ↓
6. Học viên thi → bạn chấm tự luận (CMS Grading)
       ↓
7. Theo dõi BXH + góp ý từ học viên (CMS Feedback)
```

> Bước **3 — Thi thử preview** là điểm khác biệt mới nhất. Trước đây
> giáo viên không thể tự thi đề mình tạo (permission `attempts:start`
> chỉ cấp cho học viên). Nay bạn có thể test trực tiếp — xem chi tiết
> tại [01 — Thi thử preview](01-thi-thu-preview.md).

---

## Phân biệt: Preview vs Thật

Khi bạn vào `/learn/attempt/start?examId=...`, hệ thống TỰ ĐỘNG đặt cờ
`isPreview = true` cho mọi lượt thi của bạn. Lượt preview KHÁC lượt
thật ở các điểm:

| Khía cạnh | Lượt PREVIEW (giáo viên) | Lượt THẬT (học viên) |
|---|---|---|
| Bị giới hạn cửa sổ `availableFrom`/`availableUntil`? | ❌ Không | ✅ Có |
| Bị giới hạn `departmentIds`? | ❌ Không | ✅ Có |
| Bị giới hạn `maxAttemptsPerUser`? | ❌ Không | ✅ Có |
| Khoá khi đề thuộc cuộc thi (`contestId != null`)? | ❌ Không | ✅ Có (phải vào qua /contest) |
| Tính vào BXH? | ❌ Không | ✅ Có |
| Tính vào `completedAttempts` của user? | ❌ Không | ✅ Có |
| Hiển thị trong `/learn/results-summary`? | ❌ Không | ✅ Có |
| Hiển thị trong `/learn/history`? | ✅ Có (kèm tag `[PREVIEW]`) | ✅ Có |
| Lưu trên DB? | ✅ Có | ✅ Có |

→ Bạn có thể test thoải mái mà không lo "bẩn" thống kê thật.

---

## Đăng nhập

Vẫn cùng URL `/login` như học viên. Hệ thống nhận diện role qua quyền
`attempts:preview` đã cấp khi seed.

> 💡 Nếu vừa được nâng quyền lên TEACHER, **đăng xuất → đăng nhập lại**
> để JWT mới có đủ permissions.

---

## Cấu trúc tài liệu giáo viên

- [01 — Thi thử preview đề](01-thi-thu-preview.md) — luồng test đề trước khi mở cho học viên.
- [02 — Tạo đề & quản lý cuộc thi](02-tao-de-quan-ly-cuoc-thi.md) — giới thiệu nhanh, chi tiết xem CMS manual.

---

→ Tiếp theo: [01 — Thi thử preview đề](01-thi-thu-preview.md)
