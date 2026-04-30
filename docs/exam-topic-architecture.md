# Phương án Cấu trúc: Đề thi ↔ Chủ đề ↔ Câu hỏi

> **Phạm vi**: Giải quyết triệt để mối quan hệ giữa Exam, Topic, Question
> để (1) trang Chủ đề có nội dung "Đề thi liên quan", (2) Thi thử và Ôn luyện
> sắp xếp được theo chủ đề, (3) đề thi nhiều mảng kiến thức (English + IT)
> vẫn vận hành bình thường.
>
> **Ngày lập**: 2026-04-29 · **Trạng thái**: Đề xuất — chờ xác nhận

---

## A. Vấn đề thật vs. ngộ nhận

### Bạn đang lo:

> "Nếu giới hạn 1 đề thi chỉ thuộc 1 chủ đề → giới hạn câu hỏi trong phạm vi hẹp.
> Nếu mở ra → có đề vừa English vừa CNTT → khó sắp xếp."

### Nhưng schema hiện tại đã đúng nguyên tắc:

```
Category (1) ──→ (N) Topic (1) ──→ (N) Question (N) ──→ (N) Exam
                                                    │
                                                qua ExamQuestion
```

- **Question** gắn với **đúng 1 Topic** (atomic — câu hỏi luôn thuộc một mảng kiến thức cụ thể).
- **Exam** là **tập hợp Question** → mặc nhiên đã N–N với Topic qua tầng Question.

→ Nghĩa là **đề thi mixed-content (English + IT) đã có thể tồn tại được**, mà không cần đụng schema. Vấn đề thật chỉ là:

1. Không có cách trả lời câu hỏi "đề này thuộc chủ đề nào để hiển thị / điều hướng?"
2. Không có endpoint trả về "đề thi liên quan" cho trang Topic detail.
3. Không có UX cho admin biết một đề đang phân bố thế nào theo chủ đề.

**Đó là vấn đề trải nghiệm + cache — không phải vấn đề mô hình dữ liệu.**

---

## B. Cách các hệ thống thực tế xử lý

| Hệ thống | Mô hình | Ưu | Nhược |
|----------|---------|-----|-------|
| **AWS / Microsoft cert** | 1 exam = 1 domain duy nhất | Rõ ràng, dễ điều hướng | Không phù hợp đề tổng hợp |
| **IELTS / TOEIC** | Test = 1 skill (Listening / Reading / Writing) | Cố định theo nghiệp vụ | Cần tách N test cho cùng nội dung |
| **Quizlet** | Study set có nhiều **tag** (N–N flat) | Linh hoạt, dễ search | Một bộ xuất hiện ở nhiều topic page → cảm giác trùng |
| **Khan Academy** | Hierarchy nghiêm: Subject → Unit → Lesson → Exercise | Curated, đẹp | Cứng — phải biên soạn theo cây có sẵn |
| **Coursera / edX** | Quiz thuộc đúng 1 Module, Module thuộc 1 Subject | Cấu trúc gọn | Không hỗ trợ exam đa môn |
| **Duolingo** | Question có skill tag, Lesson aggregate skills | Tự động hoá tốt | Không có "đề thi" — chỉ có lesson |
| **Brilliant.org** | Course có problem đa-topic, mỗi problem tag với N topic | Mềm dẻo, scale tốt | Cần admin tag cẩn thận |

### Pattern chung được rút ra

Trong **psychometrics** (lý thuyết test development) có khái niệm chuẩn gọi là **Test Blueprint** (bản đồ trải đề): một ma trận **Topic × Cognitive Level** quy định tỉ lệ câu hỏi mỗi loại trong đề. Ví dụ:

| Topic | Easy | Medium | Hard | Tổng |
|-------|------|--------|------|------|
| English Grammar | 4 | 6 | 2 | 12 (60%) |
| IT Networking | 2 | 4 | 2 | 8 (40%) |
| **Tổng** | 6 | 10 | 4 | **20** |

Đề trên rõ ràng là **đề tổng hợp**, mà chủ đề "chính" (primary) là English Grammar (60%). Đó là cách mọi hệ thống thi học thuật quản lý đề đa môn.

---

## C. Phương án đề xuất: Primary Topic + Distribution Cache

### Triết lý

> **Câu hỏi là đơn vị nguyên tử có 1 chủ đề. Đề thi là tập hợp — quan hệ
> với chủ đề được TÍNH TOÁN từ thành phần câu hỏi, không cần khai báo riêng.**

### Hai trường mới trên Exam

```prisma
model Exam {
  // ... các field hiện có

  // Chủ đề "đại diện" cho đề — dùng để điều hướng, breadcrumb,
  // hiển thị trên topic page mục "Đề thi của chủ đề".
  // NULL nếu admin chưa chọn → fallback = topic có share cao nhất.
  primaryTopicId String? @map("primary_topic_id")
  primaryTopic   Topic?  @relation(fields: [primaryTopicId], references: [id])
}
```

### Bảng cache phân bổ chủ đề

```prisma
model ExamTopicStat {
  examId        String
  topicId       String
  questionCount Int      // số câu của topic này trong đề
  sharePct      Float    // questionCount / tổng câu × 100
  computedAt    DateTime @default(now())

  exam  Exam  @relation(fields: [examId],  references: [id], onDelete: Cascade)
  topic Topic @relation(fields: [topicId], references: [id], onDelete: Cascade)

  @@id([examId, topicId])
  @@index([topicId, sharePct(sort: Desc)])  // tăng tốc topic-page query
}
```

Đây là **materialized view** — tính từ ExamQuestion → Question → Topic, refresh khi:
- Đề chuyển từ DRAFT → PUBLISHED
- Thêm / bớt câu hỏi của một đề đã PUBLISHED
- Một câu hỏi đổi topicId
- Job nightly (an toàn) để tự sửa drift

### Quy tắc xếp đề vào trang Topic

```
Trang Topic X có 3 mục:

1. "Đề chính" (Đề thi của chủ đề)
   → Exam.primaryTopicId = X
   → Đây là canonical home. Một đề chỉ xuất hiện ở đúng 1 trang Topic
     dưới mục này.

2. "Đề liên quan" (mục riêng, hiện khi có ≥ 1 đề)
   → ExamTopicStat WHERE topicId = X AND sharePct ≥ 25%
   AND exam.primaryTopicId ≠ X
   → Đề tổng hợp xuất hiện ở đây dưới các topic phụ.
   → Có chip nhỏ "Tiếng Anh 60% · CNTT 40%" để user hiểu rõ.

3. "Tạo phiên ôn luyện" (đã có, chỉ cần preselect topicId)
```

### Cách primary được chọn

1. **Admin set thủ công** ở exam edit form → giữ nguyên giá trị admin chọn.
2. **Auto-pick (default)**: topic có sharePct cao nhất. Nếu top topic có share < 40% và topic thứ 2 chênh không quá 10pp → đánh dấu đề là "MIXED" và để primaryTopicId = NULL → đề chỉ xuất hiện ở mục "Đề liên quan" trên các topic page liên quan, không có "nhà chính".

→ Mở ra một category mới: **đề tổng hợp** (mixed exam) — có chỗ đứng riêng, không gượng ép gắn vào 1 chủ đề.

### Trang Thi thử / Ôn luyện hưởng lợi gì

- **Filter "Chủ đề tôi theo dõi"** đã có sẵn (followedOnly query đã walk qua ExamQuestion → Topic). Sau khi có ExamTopicStat, query này nhanh hơn (1 join thay vì lồng 3 tầng) và có thể sort theo độ phù hợp (sharePct).
- **Filter mới: "Đề tổng hợp"** — hiển thị primaryTopicId IS NULL.
- **Chip phân bổ** trên ExamCard cho đề mixed: `Tiếng Anh 60% · CNTT 40%` — giúp user chọn đúng đề mong muốn.
- **Practice session theo topicIds** đã hoạt động (PracticeSession.topicIds[]) — không cần đổi gì, chỉ cần điều hướng từ topic page truyền topicId vào setup form.

---

## D. So sánh với các hướng khác (vì sao không chọn)

| Phương án | Ưu | Nhược | Vì sao loại |
|-----------|-----|-------|-------------|
| **1 exam = 1 topic (FK cứng)** | Đơn giản, query nhanh | Không hỗ trợ đề mix; phải tách đề English+IT thành 2 đề riêng → trùng câu hỏi | ❌ Trái thực tế nghiệp vụ của bạn |
| **N–N flat tags (bảng ExamTopic)** | Linh hoạt, giống Quizlet | Không có khái niệm "primary" → topic page không có thứ tự; admin phải tag tay → drift theo thời gian | ❌ Nghiệp vụ không có người chuyên tag |
| **Hierarchical category cứng** (Khan Academy) | Đẹp, có cấu trúc | Phải biên soạn lại toàn bộ đề theo cây — work vô tận | ❌ Quá đắt cho dữ liệu cũ |
| **Computed-only (không có primary)** | Không cần admin work | "Nhà chính" của đề không xác định → SEO/breadcrumb mơ hồ; user không biết "đề này về chủ đề gì" | ❌ Mơ hồ với user |
| **Primary + Distribution (đề xuất)** | Có nhà chính rõ + có discovery + tự tính từ câu hỏi + admin override được | Cần 1 bảng cache + recompute hook | ✅ Cân bằng tốt nhất |

---

## E. Lộ trình triển khai

### Phase A — Schema & data layer (1–2 ngày)

- [ ] Migration: thêm `Exam.primaryTopicId` (nullable) + bảng `ExamTopicStat`.
- [ ] Service `examTopicStats.recompute(examId)` — tính từ `ExamQuestion → Question → topicId`, upsert vào `ExamTopicStat`. Xử lý ExamQuestionGroup (nhóm câu randomize) bằng cách lấy tất cả member.
- [ ] Hook recompute vào:
  - `exams.publish()` → recompute primary auto nếu admin chưa set
  - `exams.addQuestion / removeQuestion` (chỉ với exam đã PUBLISHED)
  - `questions.updateTopic()` → recompute tất cả exam có dùng câu này
- [ ] Backfill script: chạy `recompute` cho toàn bộ exam đang PUBLISHED. Set `primaryTopicId` = topic có sharePct cao nhất nếu ≥ 40%, còn lại để NULL (đề mix).
- [ ] Job nightly `cron` để tự sửa drift (idempotent — không tốn gì nếu đã đúng).

### Phase B — Admin UX (1 ngày)

- [ ] Trong form edit exam (admin app): widget "Phân bổ chủ đề" hiển thị live theo câu hỏi đang chọn:
  ```
  ┌─────────────────────────────────────────┐
  │ Phân bổ câu hỏi theo chủ đề             │
  │ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━            │
  │ ▓▓▓▓▓▓▓▓▓▓▓▓ Tiếng Anh    12 (60%) ★   │
  │ ▓▓▓▓▓▓▓▓ CNTT              8 (40%)     │
  │                                         │
  │ Chủ đề chính: [Tiếng Anh ▾] (auto)     │
  │  ◯ Để hệ thống tự chọn                 │
  │  ◯ Đánh dấu đề tổng hợp (mix)          │
  └─────────────────────────────────────────┘
  ```
- [ ] Validation cảnh báo (không block) khi admin chọn primary có sharePct < 30%.
- [ ] Block publish nếu đề có 0 câu hỏi gắn topic (tất cả NULL).

### Phase C — Topic detail backend (1 ngày)

- [ ] `GET /topics/feed/by-slug/:slug/exams?as=primary|related|all&page=&pageSize=`
  - `as=primary` → `WHERE primaryTopicId = topic.id`
  - `as=related` → `JOIN ExamTopicStat WHERE topicId = topic.id AND sharePct ≥ 25 AND primaryTopicId ≠ topic.id`
  - `as=all` → union, primary trước
- [ ] Trả về cùng shape với `/exams` để FE component reuse.
- [ ] Endpoint mới `GET /topics/feed/by-slug/:slug/stats` — số đề chính, đề liên quan, tổng câu hỏi, để hiển thị header trang topic.

### Phase D — Topic detail frontend (½ ngày)

Thay stub "Đề thi liên quan" trong `app/learn/topics/[slug]/page.tsx`:

```
┌── Hero (đã có) ────────────────────────┐
│ [Cover] Topic name                     │
│ ⌗ Category · 1.2k followers · [Follow] │
└────────────────────────────────────────┘

┌── Counters ────────────────────────────┐
│ 8 đề chính · 4 đề liên quan · 245 câu  │
└────────────────────────────────────────┘

┌── Tabs ────────────────────────────────┐
│ [Đề chính (8)] [Đề liên quan (4)] [Ôn luyện] │
└────────────────────────────────────────┘
[Grid ExamCard reuse]
```

- ExamCard không cần đổi — chỉ thêm prop `topicShareHint` để hiển thị chip "Tiếng Anh 60%" cho mục "đề liên quan".

### Phase E — Discovery enhancements (later, optional)

- [ ] Filter pill mới ở Thi Thử: **"Đề tổng hợp"** (primaryTopicId IS NULL).
- [ ] Trên ExamCard: hiển thị chip phân bổ topic cho đề mix, ẩn cho đề thuần.
- [ ] Sort "Phù hợp nhất" cho user đã follow ≥ 3 topic — dựa trên sharePct cumulative của các topic họ follow.

---

## F. Edge cases & rủi ro

### 1. Đề cũ chưa có topicId trên câu hỏi

Hiện schema yêu cầu `Question.topicId` bắt buộc → đã an toàn. Backfill chỉ chạy với câu đã có topic. Nếu phát hiện exam có câu thiếu topic → block publish (đã đề ra ở Phase B).

### 2. Câu hỏi trong ExamQuestionGroup (random pool)

Service `recompute` phải gom toàn bộ member của group qua `ExamQuestionGroupMember`. Đã ghi rõ ở Phase A. (Đây là TODO đã được note sẵn ở `exams.service.ts` line 72.)

### 3. Topic bị xoá

Topic schema hiện có `onDelete: Restrict` — nếu có question gắn vào topic, topic không xoá được. An toàn. Nếu admin force-delete (qua status ARCHIVED), `ExamTopicStat` cascade-delete row của topic đó, primaryTopicId đặt NULL → recompute sẽ chọn primary mới.

### 4. Đề có 100% câu cùng 1 topic nhưng admin muốn đánh là mix

Cho admin set primaryTopicId thủ công, tôn trọng admin. Đề là quy ước nghiệp vụ — không over-automate.

### 5. Drift giữa cache và truth

Hooks bao phủ flow chính (publish, add/remove question, retag question). Cron nightly là backstop. Cache có `computedAt` → có thể debug khi nghi ngờ.

### 6. Performance khi có 100k+ exam × 200 topic

`ExamTopicStat` worst case ~ N exam × trung bình 2–3 topic/exam = 200k–300k row. Có index `(topicId, sharePct DESC)` → query topic page là index-only scan. Không vấn đề.

---

## G. Quyết định cần xác nhận trước khi triển khai

1. **Ngưỡng sharePct cho "đề liên quan"**: đề xuất 25%. Nếu thấp quá, đề chỉ có 2 câu của topic vẫn xuất hiện → noise. Nếu cao quá (50%+), đề mix nhẹ bị ẩn.
   → **Đề xuất**: 25%, có thể tinh chỉnh sau khi nhìn data thật.

2. **Ngưỡng primary auto**: đề xuất 40% (top topic ≥ 40% mới được chọn auto). Dưới ngưỡng → đề mix.
   → **Đề xuất**: 40%, hoặc cho phép admin chỉnh ở Settings.

3. **Đề mix có hiển thị ở "Khám phá"** ngoài topic page riêng không?
   → **Đề xuất**: Có. Tạo "pseudo topic" tên *Đề tổng hợp* trong UI để user vẫn discover được. Không tạo Topic record thật — chỉ là filter.

4. **Có cho user tự tạo đề thi mix từ nhiều topic không?**
   → Tính năng này đã có trong roadmap (mục #3 P2). Phương án này tương thích — đề user-tạo đi theo cùng quy tắc auto-pick primary.

---

## H. Tổng kết

| Khía cạnh | Trước | Sau |
|-----------|-------|-----|
| Mô hình | Exam ↛ Topic (không link) | Exam → primaryTopic + ExamTopicStat |
| Đề mix | Không có chỗ đứng | First-class (mục riêng "Đề tổng hợp") |
| Topic page | Stub trống | Có "Đề chính" + "Đề liên quan" + CTA ôn luyện |
| Admin work | — | Auto, override khi cần |
| Schema migration | — | 1 cột mới + 1 bảng cache |
| Phá vỡ existing | Không | Hoàn toàn backward compatible |
| Effort | — | 4–5 ngày |

> **Phương án triệt để**: Câu hỏi giữ 1:1 với Topic (atomic). Đề thi
> tự nhiên N:N với Topic qua câu hỏi. Cache mối quan hệ + cho admin
> set "nhà chính" = giải quyết được cả navigation lẫn discovery, đồng
> thời cho phép đề tổng hợp tồn tại như công dân hạng nhất.
