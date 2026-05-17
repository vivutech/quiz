# UX Redesign Proposal — Content Taxonomy Pages

**Date:** 2026-05-16
**Status:** 🟡 Awaiting user approval
**Context:** Sau khi triển khai Subject/Chapter, user phản hồi UX cần cải thiện.

---

## 1. Vấn đề được xác định

### 1.1 Layout không nhất quán giữa 3 trang list

**Phát hiện**: Categories và Topics dùng `<DashboardListShell>` (component chuẩn), Questions tự viết layout với `<Card>` riêng. Điều này gây:
- Padding khác nhau → trang Questions "lệch" hơn 2 trang còn lại
- Header style khác nhau
- Filter bar không cùng vị trí
- Toolbar actions không nhất quán

**Root cause**: `questions/page.tsx` có 3929 dòng — quá lớn, đã accumulated tech debt.

### 1.2 Quản lý Chương đặt sai chỗ

**Hiện tại**: Chương quản lý qua **Drawer side panel** mở từ trang Môn học → cảm giác bị giấu, không thuận khi cần xem chi tiết.

**User cần**: Có "không gian" cho chương trong context môn học — vì 1 môn có thể có 10-30 chương.

### 1.3 Form thêm câu hỏi quá phức tạp

**Hiện tại modal có**:
- Step 1: Lĩnh vực + Môn + **Chương** + Loại + Độ khó (5 dropdown)
- Step 2: Nội dung + Media + Options + Correct answer
- Step 3: Sample answer / Listening URL / Tags / Source ID / Pool path
→ **15+ trường** trong 1 modal, user choáng ngợp.

### 1.4 Thiếu shortcut tạo câu hỏi

**Hiện tại**: Phải vào `/dashboard/questions` → "Thêm câu hỏi" → chọn lại Lĩnh vực → chọn Môn → chọn Chương.

**Mong muốn**: Đứng ở trang Môn học hoặc trong drawer chương → bấm "+ Thêm câu vào chương này" → modal mở với môn/chương đã pre-fill.

---

## 2. Đề xuất 3 phương án Redesign

### ⭐ Phương án A (RECOMMEND): Trang chi tiết Môn học

**Cấu trúc mới**:
```
/dashboard/topics                  → list môn (như cũ, fix layout)
/dashboard/topics/[id]             → 🆕 trang chi tiết môn (Tab Layout)
   ├─ Tab "Chương"     → list/CRUD chương trong môn
   ├─ Tab "Câu hỏi"    → list câu hỏi trong môn (có filter chương)
   └─ Tab "Cài đặt"    → edit môn (rename, icon, mô tả...)
```

**Lợi ích**:
- 1 môn = 1 không gian riêng (UX tự nhiên)
- Drawer chương → thành full tab (rộng rãi hơn)
- Nút "Thêm câu hỏi" sống trong context môn → form auto-fill môn + chương
- Trang list môn gọn lại (bỏ drawer phức tạp)

**UX flow**:
```
Trang list Môn học
   ├─ Click tên môn (hoặc icon →) → vào trang chi tiết
   └─ Cột "Chương: 5" → vẫn click vào nhanh xem tab Chương
   
Trang chi tiết môn "Toán"
   ├─ Tab Chương
   │   ├─ List chapter rows + actions
   │   └─ Button "+ Thêm câu hỏi vào chương này" (per row)
   ├─ Tab Câu hỏi
   │   ├─ Pre-filtered theo môn này
   │   ├─ Filter Chapter (dropdown)
   │   └─ Button "+ Thêm câu hỏi" (auto-fill môn)
   └─ Tab Cài đặt
       └─ Form edit name/code/icon/cover/description
```

**Effort**: ~3-4h

---

### Phương án B: Master-Detail trên cùng trang Môn học

**Cấu trúc**:
```
/dashboard/topics
   ├─ LEFT (33%):  List môn — click vào để chọn
   └─ RIGHT (67%): Detail của môn đã chọn (chương + câu hỏi)
```

**Lợi ích**:
- Không cần navigate
- So sánh nhanh giữa các môn

**Hạn chế**:
- Mobile/tablet vỡ layout
- Khó tích hợp với CRUD form (modal đè lên cả 2 column)
- Không phù hợp 120 môn (scroll quá dài)

**Effort**: ~4-5h (phức tạp hơn A)

---

### Phương án C: Tab Group ở trang list Câu hỏi

**Cấu trúc**:
```
/dashboard/questions
   ├─ Tab "Theo môn học"  → group rows theo subject (collapsible)
   ├─ Tab "Theo lĩnh vực" → group theo category
   └─ Tab "Phẳng"         → list như cũ
```

**Lợi ích**:
- Giữ flow hiện tại
- User chọn cách xem

**Hạn chế**:
- Không giải quyết được vấn đề "Quản lý chương ở đâu?"
- Câu hỏi vẫn không có context môn

**Effort**: ~2h (không giải quyết hết vấn đề)

---

## 3. Đề xuất song song cho Form "Thêm câu hỏi"

### 3.1 Tách thành 2 mode

**Mode "Nhanh" (mặc định)** — chỉ 4 trường:
- Loại câu (mặc định Single choice)
- Nội dung
- Options (nếu trắc nghiệm)
- Đáp án đúng

→ Môn + Chương + Độ khó: **auto-fill** từ context (đang đứng ở chương nào → tự gán)
hoặc dropdown ẩn trong section "Phân loại" collapsed.

**Mode "Đầy đủ"** — như form hiện tại (mở từ nút "Mở rộng" trong modal nhanh).

### 3.2 Form layout 2 cột thay vì 1 cột dài

```
┌─────────────────────────────────────────────────┐
│  Cột trái (Phân loại)    │  Cột phải (Nội dung) │
│  ─────────────────────    │  ───────────────────  │
│  • Môn học (auto-fill)    │  • Nội dung câu hỏi  │
│  • Chương (auto-fill)     │  • Options           │
│  • Loại câu               │  • Đáp án đúng       │
│  • Độ khó                 │  • Giải thích        │
│  • Tags                   │  • Media URL         │
└─────────────────────────────────────────────────┘
```

→ Modal width 920px (rộng hơn 540px hiện tại) nhưng compact hơn về chiều cao.

**Effort**: ~2-3h

---

## 4. Fix layout lệch (P0 — tách riêng)

### Vấn đề cụ thể

```
/dashboard/categories  → DashboardListShell  → padding 24px, max-width 1400px
/dashboard/topics      → DashboardListShell  → padding 24px, max-width 1400px
/dashboard/questions   → <Card> tự viết      → padding 16-18px, no max-width
```

### Fix

Wrap trang Questions trong `<DashboardListShell>` giống Categories/Topics:

```tsx
<DashboardListShell
  icon={<QuestionCircleOutlined />}
  title="Ngân hàng câu hỏi"
  description="Soạn câu theo môn học, gắn tag..."
  headerExtra={<>Filter chips + Import + Thêm câu</>}
  filters={<FilterRow />}
>
  <Table ... />
</DashboardListShell>
```

**Effort**: ~1h (refactor wrapper, không đụng business logic)

---

## 5. Đề xuất ưu tiên ★

| Phase | Việc | Effort | Impact |
|-------|------|--------|--------|
| **★ P-A** | Fix layout lệch Questions page (refactor wrapper) | 1h | HIGH (cấp thời) |
| **★ P-B** | Tạo `/dashboard/topics/[id]` với 3 tab (Phương án A) | 3-4h | HIGH (UX-changing) |
| **★ P-C** | Form Thêm câu hỏi: Mode Nhanh + 2-col layout | 2-3h | HIGH (giảm friction) |
| P-D | Shortcut "+ Câu vào chương này" từ trang chi tiết môn | 30min (sau P-B) | MEDIUM |
| P-E | Breadcrumb có Chapter context | 30min | LOW (nice-to-have) |

**Tổng P-A + P-B + P-C**: ~7-8h work. Có thể chia 2-3 sessions.

---

## 6. Câu hỏi cần bạn quyết

1. **Chọn Phương án A, B, hay C** cho cấu trúc Chương (recommend **A**)
2. **Form Thêm câu hỏi**: dùng 2-mode (Nhanh / Đầy đủ) hay chỉ refactor 2-cột?
3. **Order thực hiện**: P-A trước (fix layout), rồi P-B, P-C? Hay P-B trước cho user thấy UX mới ngay?

Sau khi bạn confirm, tôi sẽ implement theo thứ tự đã chốt.
