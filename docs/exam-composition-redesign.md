# Phương án Cấu trúc: Soạn đề thi (Section + Mode)

> **Phạm vi**: Tái thiết kế phần soạn đề trong CMS để (1) dẹp các model
> trùng lặp (static slot / pool group / dynamic matrix) đang tồn tại song
> song, (2) cho phép random theo chủ đề ở từng phần thi, (3) đơn giản hoá
> mental model của admin.
>
> **Ngày lập**: 2026-04-30 · **Trạng thái**: ✅ **Phase 1–4 đã triển khai xong** (2026-04-30).
> **Liên quan**: `docs/exam-topic-architecture.md` (Phase A–E vừa hoàn thành).
>
> ## Trạng thái triển khai
>
> | Phase | Status | Output |
> |-------|--------|--------|
> | 1 — Schema + service core | ✅ | `ExamSectionMode` enum, 7 field mới trên `ExamSection`, `ExamCompositionService` (validate + sample), DTO + endpoints, attempts.start dispatch per-section, publish validation. Backend tsc 0 errors. |
> | 2 — Migration legacy data | ✅ | `npm run migrate:exam-composition` (idempotent, --dry-run). Migrated: 2 pool → RANDOM_CURATED, 2 dynamic matrix exams → 5 RANDOM_TOPIC sections. 1 exam giữ legacy do dead topicIds. |
> | 3 — Admin CMS UX | ✅ | SectionModePicker (3-card modal), DifficultyMixInput (toggle + 3 inputs + sum validation), section card với mode badge, "Đổi mode" button. CMS tsc 0 errors. |
> | 4 — Cleanup + doc | ✅ | Doc status updated. `ExamQuestionGroup` schema giữ làm legacy (6 orphan rows), drop schema ở phase sau khi confirm không còn user-facing reference. |
>
> **Browser smoke test verified**: SectionModePicker render đúng 3 mode cards với icon + tagline; per-mode form hiển thị đúng controls; section card sau migration có badge ("Câu cố định" / "Random theo chủ đề" / "Pool bốc thăm") + summary inline (📚 Topic / 🔢 Số câu / 📊 Phân bổ E/M/H).

---

## A. Hiện trạng & vấn đề

### Đang tồn tại 3 model song song

| Model | Cách diễn đạt 1 đề | Vấn đề |
|-------|-----------------------|--------|
| **Static slots** | `ExamQuestion(questionId)` — admin gắn từng câu một, theo thứ tự | OK, nhưng không có shuffle |
| **Pool slots** | `ExamQuestion(groupId)` + `ExamQuestionGroup(pickCount, members[])` | 2 entity rời rạc cho 1 ý tưởng "lấy N trong M" — admin phải tạo group trước, rồi tạo pool slot trỏ tới group |
| **Dynamic matrix** | `Exam.isDynamic = true` + `matrixConfig: { rows: [{topicId, count, difficulty}] }` | Tách rời với section; lưu trên Exam-level — không khớp với cấu trúc phần thi |

### Hệ quả admin gặp phải

1. **Tạo đề random → random toàn ngân hàng câu**: matrix-config không bắt buộc set `topicId` cho mỗi row → admin tạo "đề động" không scope topic, hệ thống lấy bừa.
2. **Không random theo 1 chủ đề / mỗi phần 1 chủ đề khác nhau**: pool group có `members[]` (danh sách câu cụ thể), không có filter `topicId`. Muốn random theo chủ đề phải vừa tạo group + tay chọn câu thuộc topic.
3. **Vừa add manual vừa pool trong cùng 1 phần — phức tạp**: trong 1 section có thể coexist 2 model, gây mơ hồ "đề có bao nhiêu câu thực sự?" + UI rối với 2 nút "Gắn câu" và "Tạo Slot Pool".

---

## B. Triết lý đề xuất

> **Section là đơn vị chứa câu duy nhất. Mỗi section có đúng 1 mode quyết
> định câu hỏi đến từ đâu. Multi-section vẫn được giữ — admin tạo bao nhiêu
> phần tuỳ mục đích nghiệp vụ.**

3 mode cho mỗi `ExamSection` — đáp ứng đủ use case mà không có overlap:

```
┌─────────────────────────────────────────────────────────────────────┐
│ STATIC          — Admin pick từng câu cụ thể, giữ thứ tự            │
│ RANDOM_TOPIC    — Filter {topic, difficulty?, type?}, system sample │
│ RANDOM_CURATED  — Admin tạo pool M câu, system pick K trong M       │
└─────────────────────────────────────────────────────────────────────┘
```

**Không collapse xuống 2 mode** vì 3 mode tách biệt mental model rõ ràng:

| Mode | Khi dùng | Vai trò admin |
|------|----------|---------------|
| STATIC | Đề chuẩn hoá, từng câu phải đúng vị trí (vd reading comprehension passage 1 → questions 1-5) | Curate hoàn toàn, kiểm soát thứ tự |
| RANDOM_TOPIC | Đề luyện tập / thi thử có nhiều phiên bản; ngân hàng đủ lớn | Set filter, không cần touch câu cụ thể |
| RANDOM_CURATED | Đề có pool candidate giới hạn (vd 20 câu vòng 2), hoặc topic không đủ granular | Curate candidate, hệ thống chọn |

---

## C. Mô hình schema

### Schema thay đổi tối thiểu

```prisma
enum ExamSectionMode {
  STATIC
  RANDOM_TOPIC
  RANDOM_CURATED

  @@map("exam_section_mode")
}

model ExamSection {
  // ── Fields hiện có (giữ nguyên) ────────────────────────────────────
  id            String  @id @default(uuid()) @db.Uuid
  examId        String  @map("exam_id") @db.Uuid
  orderIndex    Int     @map("order_index")
  code          String  @db.VarChar(50)
  title         String  @db.VarChar(500)
  instruction   String?
  timeLimitMins Int?    @map("time_limit_mins")
  maxScore      Decimal? @map("max_score") @db.Decimal(10, 2)

  // ── Mới: mode + per-mode config ─────────────────────────────────────
  mode  ExamSectionMode @default(STATIC) @map("mode")

  // STATIC + RANDOM_CURATED dùng chung bảng ExamQuestion (questionId list).
  // STATIC: render toàn bộ ExamQuestion theo orderIndex (giữ cũ).
  // RANDOM_CURATED: ExamQuestion là candidates pool; sample `pickCount` khi attempt start.
  pickCount     Int?    @map("pick_count")    // chỉ dùng khi mode = RANDOM_CURATED
  shuffleOrder  Boolean @default(false) @map("shuffle_order") // áp dụng cho cả STATIC và CURATED khi muốn trộn câu

  // RANDOM_TOPIC: filter + count, KHÔNG có ExamQuestion rows trước attempt
  randomTopicId    String?            @map("random_topic_id") @db.Uuid
  randomType       QuestionType?       @map("random_type")
  randomCount      Int?                @map("random_count")

  // Phân bổ độ khó — áp dụng cho CẢ RANDOM_TOPIC và RANDOM_CURATED.
  //   null  → không phân bổ; sample random toàn pool (default).
  //   set   → object { EASY, MEDIUM, HARD: number }; tổng phải khớp randomCount/pickCount.
  // Lưu Json để khớp với pattern PracticeSession.difficultyMix hiện có.
  difficultyMix    Json?               @map("difficulty_mix") @db.JsonB

  randomTopic   Topic?  @relation("ExamSectionRandomTopic", fields: [randomTopicId], references: [id], onDelete: Restrict)
  exam          Exam    @relation(fields: [examId], references: [id], onDelete: Cascade)
  examQuestions ExamQuestion[]
  // examQuestionGroups[] — keep schema cho legacy; ẩn khỏi UI, dọn ở Phase 4

  @@unique([examId, orderIndex])
  @@index([examId])
  @@index([mode]) // filter "show me TOPIC sections" admin UI
  @@map("exam_sections")
}
```

### Sao không tách bảng riêng cho mỗi mode?

- Tất cả 3 mode chỉ thêm 6 field nullable trên `ExamSection` — chi phí thấp.
- Tách bảng (`StaticSection`, `RandomTopicSection`, `CuratedSection`) sẽ phức tạp hoá code đọc đề (3 lần JOIN union).
- Kiểm tra "đúng field cho đúng mode" làm ở service layer (validation), không cần schema enforcement.

### Bảng cũ giữ làm legacy

- `ExamQuestionGroup`, `ExamQuestionGroupMember` — không xoá, để đọc data cũ trong khi migration.
- `Exam.isDynamic` + `Exam.matrixConfig` — giữ nhưng admin UI không cho tạo mới; chỉ render read-only cho đề đang còn flag = true.

---

## D. Per-mode chi tiết

### 🟦 Mode STATIC

**Khi nào dùng**: đề chuẩn (TOEIC mock, đề thi chính thức), reading comprehension nhóm, sequential tutorial.

**Schema usage**:
- `mode = STATIC`
- `ExamQuestion` rows với `questionId` (mỗi row 1 câu cụ thể)
- `pickCount = NULL` (lấy hết)
- `shuffleOrder = false` (mặc định) hoặc `true` nếu admin muốn trộn

**Khi attempt start**:
```sql
SELECT * FROM exam_questions WHERE section_id = X
ORDER BY order_index
-- Nếu shuffleOrder = true thì shuffle ở app layer
```

**UI**:
```
Phần I — Đọc hiểu (STATIC, 10 câu)
  ☐ Trộn thứ tự câu trong phần
  
  ┌─ Câu 1 ──────────────────────────────────┐
  │ Read the passage and answer Q1-3...      │
  └──────────────────────────────────────────┘
  ┌─ Câu 2 ──────────────────────────────────┐
  ...
  [+ Thêm câu hỏi vào phần]
```

### 🟩 Mode RANDOM_TOPIC

**Khi nào dùng**: đề luyện tập có nhiều phiên bản, đề auto-generate từ ngân hàng đủ lớn.

**Schema usage**:
- `mode = RANDOM_TOPIC`
- `randomTopicId` REQUIRED (publish blocked nếu null)
- `randomType` optional
- `randomCount` REQUIRED, ≥ 1
- `difficultyMix` optional (null = random toàn pool; set = phân bổ E/M/H)
- KHÔNG có `ExamQuestion` rows lúc soạn đề

**Khi attempt start (no mix)**:
```ts
const candidates = await prisma.question.findMany({
  where: {
    topicId: section.randomTopicId,
    ...(section.randomType && { type: section.randomType }),
  },
  select: { id: true },
});
const sampled = sample(candidates, section.randomCount); // Fisher-Yates
```

**Khi attempt start (có difficultyMix)**:
```ts
// Sample 3 lần riêng cho mỗi độ khó, đảm bảo đúng phân bổ.
const mix = section.difficultyMix; // { EASY: 2, MEDIUM: 6, HARD: 2 }
const buckets = await Promise.all(
  (['EASY', 'MEDIUM', 'HARD'] as const).map(async (d) => {
    if (!mix[d]) return [];
    const candidates = await prisma.question.findMany({
      where: { topicId: section.randomTopicId, difficulty: d, ...(section.randomType && { type: section.randomType }) },
      select: { id: true },
    });
    return sample(candidates, mix[d]);
  })
);
const sampled = shuffle(buckets.flat());
```

**Validation publish**: 
- Candidates ≥ randomCount; nếu có mix thì mỗi bucket độ khó phải có ≥ count tương ứng.
- Tổng `mix.EASY + mix.MEDIUM + mix.HARD === randomCount`.

**UI**:
```
Phần II — Ngữ pháp ngẫu nhiên (RANDOM_TOPIC, 10 câu)
  
  Chủ đề:    [SEED: Ngữ pháp ▾]
  Loại câu:  [MCQ ▾]         (optional)
  Số câu:    [10]
  
  ☑ Phân bổ theo độ khó                     ← BẬT để chia tỷ lệ
     Dễ:         [2]   (pool: 8 câu  ✓)
     Trung bình: [6]   (pool: 14 câu ✓)
     Khó:        [2]   (pool: 5 câu  ✓)
     Tổng = 10 (khớp Số câu) ✓
  
  ✓ Hệ thống sẽ sample đúng tỷ lệ E/M/H khi học viên start.
```

```
[Khi không tích "Phân bổ theo độ khó"]
   Random toàn pool — không quan tâm độ khó.
```

### 🟧 Mode RANDOM_CURATED

**Khi nào dùng**: pool có hạn (vd 25 câu thi vòng 2), topic không đủ granular, fairness (đảm bảo loại bỏ câu đã dùng đợt trước), HOẶC admin muốn pick + tỷ lệ độ khó cụ thể từ ngân hàng.

**Schema usage**:
- `mode = RANDOM_CURATED`
- `ExamQuestion` rows với `questionId` (= candidate pool, M câu — admin tự chọn)
- `pickCount` REQUIRED, 1 ≤ pickCount ≤ M
- `shuffleOrder = true` (auto-set)
- `difficultyMix` optional (null = random toàn pool; set = phân bổ E/M/H)

**Khi attempt start (no mix)**:
```ts
const candidates = await prisma.examQuestion.findMany({
  where: { sectionId: section.id },
  include: { question: { select: { id: true, difficulty: true } } },
});
const sampled = sample(candidates, section.pickCount);
```

**Khi attempt start (có difficultyMix)**:
```ts
// Pool candidates đã có difficulty (qua join Question), bucket lại + sample mỗi bucket.
const mix = section.difficultyMix; // { EASY: 2, MEDIUM: 5, HARD: 3 }
const candidates = await prisma.examQuestion.findMany({
  where: { sectionId: section.id },
  include: { question: { select: { id: true, difficulty: true } } },
});
const buckets = groupBy(candidates, (c) => c.question.difficulty);
const sampled = (['EASY','MEDIUM','HARD'] as const).flatMap((d) => 
  sample(buckets[d] ?? [], mix[d] ?? 0)
);
```

**Validation publish**:
- `candidates.length >= pickCount`.
- Nếu có mix: mỗi bucket độ khó trong pool ≥ count tương ứng. Vd mix yêu cầu 3 hard, pool chỉ có 2 hard → block + báo "Pool thiếu 1 câu Khó".
- Tổng `mix.EASY + mix.MEDIUM + mix.HARD === pickCount`.

**UI**:
```
Phần III — Pick + tỷ lệ E/M/H (RANDOM_CURATED, pick 10/25)
  
  Pool candidates:  25 câu  (8 Dễ · 12 Trung bình · 5 Khó)
  ┌─ Câu A (Trung bình)  [×]
  ├─ Câu B (Khó)         [×]
  ├─ ... 23 câu còn lại
  [+ Thêm câu vào pool]
  
  Số câu lấy ra:    [10]   (1..25)
  
  ☑ Phân bổ theo độ khó
     Dễ:         [2]   (pool: 8 câu  ✓)
     Trung bình: [6]   (pool: 12 câu ✓)
     Khó:        [2]   (pool: 5 câu  ✓)
     Tổng = 10 (khớp Số câu) ✓
```

```
[Khi không tích "Phân bổ theo độ khó"]
   Random 10 câu trong 25 candidates, không quan tâm độ khó.
```

---

## E. Quy tắc UX cốt lõi

### 1. 1 section = 1 mode
Khi tạo section, admin chọn mode trước (radio). Sau đó UI **chỉ show controls phù hợp mode**:

```
[+ Tạo Phần thi]

  Câu hỏi đến từ:
  ◉ Câu cụ thể (admin chọn từng câu, theo thứ tự)            ← STATIC
  ◯ Random theo chủ đề (filter topic + difficulty + type)    ← RANDOM_TOPIC
  ◯ Random từ danh sách câu cụ thể (curated pool)            ← RANDOM_CURATED
  
  [Tiếp tục]
```

### 2. Đổi mode = wipe + confirm
Đổi STATIC → RANDOM_TOPIC sẽ xoá tất cả ExamQuestion rows; đổi RANDOM_TOPIC → STATIC sẽ wipe random config. Confirm dialog: "Sẽ xoá toàn bộ câu hỏi/cấu hình của phần này. Tiếp tục?".

### 3. Validation publish toàn diện
| Mode | Điều kiện publish |
|------|---------|
| STATIC | ≥ 1 câu hỏi |
| RANDOM_TOPIC | `randomTopicId` set + `randomCount` ≥ 1 + pool ≥ randomCount; nếu có `difficultyMix` thì `sum(mix) == randomCount` + mỗi bucket trong topic ≥ count tương ứng |
| RANDOM_CURATED | `pickCount` set + ExamQuestion rows ≥ pickCount; nếu có `difficultyMix` thì `sum(mix) == pickCount` + pool có đủ câu mỗi bucket độ khó |

Ngoài ra: tất cả section của đề phải pass; nếu fail bất kỳ section → publish block với message rõ section nào lỗi.

### 4. Display config (existing) giữ nguyên
`ONE_BY_ONE` vs `ALL_IN_ONE` ở exam level, không liên quan section mode.

### 5. Random fairness
Cùng đề + cùng config → 2 lượt thi của 2 học viên có thể khác nhau (đó là mục đích). UI cảnh báo admin trong mode RANDOM_TOPIC + RANDOM_CURATED: "Lưu ý: học viên A và B có thể thi câu khác nhau".

### 6. ExamAttempt snapshot
Khi attempt start, các câu được sample → tạo `ExamAttemptQuestion` rows + lưu `snapshot` JSON để khi chấm bài / review không bị ảnh hưởng nếu admin sau đó sửa câu hỏi gốc. Pattern này đã có sẵn — không đổi.

---

## F. Migration legacy data

Một script chạy 1 lần convert toàn bộ:

| Dữ liệu cũ | Migration |
|-----------|-----------|
| Section + ExamQuestion(questionId) tĩnh | `mode = STATIC`, `shuffleOrder = false`, giữ ExamQuestion rows, `difficultyMix = null` |
| Section + ExamQuestion(groupId) + group có 1 member | `mode = STATIC`, replace với ExamQuestion(questionId = member's questionId), drop group |
| Section + ExamQuestion(groupId) + group có N members, pickCount = K | `mode = RANDOM_CURATED`, `pickCount = K`, ExamQuestion rows = group.members, `difficultyMix = null` |
| Exam.isDynamic + matrixConfig (1 row, có topicId, không có difficulty filter) | 1 Section.mode = RANDOM_TOPIC với row's topicId + count, `difficultyMix = null` |
| Exam.isDynamic + matrixConfig (1 row, có topicId + difficulty) | 1 Section.mode = RANDOM_TOPIC với topicId + count, `difficultyMix = { [difficulty]: count, others: 0 }` |
| Exam.isDynamic + matrixConfig (N rows cùng topicId nhưng khác difficulty) | 1 Section.mode = RANDOM_TOPIC với topicId, `randomCount = sum(counts)`, `difficultyMix = { E: x, M: y, H: z }` từ các rows |
| Exam.isDynamic + matrixConfig (N rows khác topicId) | N Sections, mỗi section là RANDOM_TOPIC từ row tương ứng |
| Exam.isDynamic + matrixConfig với row missing topicId | Section.mode = RANDOM_TOPIC, randomTopicId = NULL → block publish, cảnh báo admin "set topic trước khi xuất bản" |

Sau migration: `Exam.isDynamic = false` cho tất cả, `matrixConfig = null`. Bảng `ExamQuestionGroup` + `ExamQuestionGroupMember` giữ schema (read-only, không tạo mới), drop ở phase dọn dẹp tương lai.

---

## G. Lộ trình triển khai

### Phase 1 — Schema & service core (1.5 ngày)

- [ ] Migration: thêm `ExamSectionMode` enum + 6 field trên `ExamSection`
- [ ] Backfill: tất cả section hiện có → `mode = STATIC`, `shuffleOrder = false` (giữ behavior cũ)
- [ ] Service `ExamCompositionService`:
  - [ ] `createSection(examId, mode, config)` — validate config khớp mode
  - [ ] `updateSectionMode(sectionId, newMode)` — wipe trong transaction + recompute exam_topic_stats nếu cần
  - [ ] `validateSectionForPublish(sectionId)` — return errors per mode
- [ ] Sửa `attempts.service.ts.startAttempt()`: nếu section là RANDOM_TOPIC → sample candidates ngay tại start, tạo ExamAttemptQuestion rows. RANDOM_CURATED tương tự nhưng query từ ExamQuestion pool.

### Phase 2 — Migrate legacy data (½ ngày)

- [ ] Script CLI `scripts/migrate-exam-composition.cjs`:
  - Convert pool group → RANDOM_CURATED
  - Convert dynamic matrix → multiple RANDOM_TOPIC sections
  - Dry-run mode + report đầy đủ trước khi commit
- [ ] Verify post-migration: zero `Exam.isDynamic = true`, zero `ExamQuestionGroup` được referenced từ ExamQuestion mới (tạo từ ngày X trở đi).

### Phase 3 — Admin UX rebuild (1.5 ngày)

CMS `app/dashboard/exams/[id]/page.tsx`:
- [ ] Thay tab "Cấu hình" hiện tại bằng "Phần thi" — mỗi section một card, mode badge
- [ ] Modal "Tạo phần thi": radio chọn mode trước, sau đó show form khác nhau theo mode
- [ ] Section card hiển thị tóm tắt theo mode:
  - STATIC: "10 câu cố định, theo thứ tự"
  - RANDOM_TOPIC: "Random 5 câu / Topic 'Ngữ pháp' / Trung bình"
  - RANDOM_CURATED: "Pick 5 / pool 15 candidates"
- [ ] Confirm dialog khi đổi mode (wipe data)
- [ ] Pre-publish validation: hiển thị lỗi per-section trước khi cho phép publish

### Phase 4 — Cleanup & docs (½ ngày)

- [ ] Drop UI references tới "Pool group" / "Dynamic matrix"
- [ ] Update `docs/exam-topic-architecture.md` cross-reference Phase E
- [ ] Update user manual nội bộ
- [ ] Sau 1 sprint không có issue: tạo migration drop `ExamQuestionGroup` + `ExamQuestionGroupMember` + `Exam.isDynamic` + `Exam.matrixConfig`

**Tổng**: ~4 ngày effort.

---

## H. Edge cases & rủi ro

### 1. Đề có 1 phần "blend nhiều topic" (vd 30% English + 40% IT + 30% BH)
**Cách xử lý**: admin tạo 3 sub-section, mỗi section RANDOM_TOPIC một topic. UI hiển thị tự nhiên là "Phần I, Phần II, Phần III". Nếu sau này nghiệp vụ thực sự cần "1 phần blend", thêm mode `RANDOM_BLEND` (array of {topicId, count}) — YAGNI giờ.

### 2. RANDOM_TOPIC pool không đủ tại runtime
Ví dụ: section yêu cầu 5 câu English / Hard, nhưng tại lúc học viên start chỉ có 3 câu. Pre-publish validation ngăn case này, nhưng nếu admin xoá câu sau khi publish → cảnh báo + ngăn start (lỗi thân thiện: "Đề tạm không khả dụng, liên hệ giảng viên").

### 3. RANDOM_CURATED có overlap với attempt cũ
Học viên thi 2 lượt → có thể ra trùng câu (random độc lập). Pattern fairness: thêm option "không trùng câu giữa các lượt" (lưu seed per user) — nâng cấp sau, không scope ban đầu.

### 4. Editing section đã có lượt thi
Admin sửa section đã có ExamAttempt sẽ ảnh hưởng kết quả. Lock pattern hiện tại (`assertExamMutable`) ngăn chặn — giữ nguyên. RANDOM_TOPIC không lock vì sample dynamic; nhưng đổi `randomTopicId` → cảnh báo "lượt thi cũ giữ topic cũ; lượt mới sẽ dùng topic mới".

### 5. Question bị xoá / archive khi đang ở pool RANDOM_CURATED
Foreign key `ExamQuestion.questionId` đã `onDelete: Restrict` — không thể xoá câu khi đang trong pool. Admin phải remove khỏi pool trước.

### 6. Section reorder vẫn hoạt động
`reorderSections` API hiện có không phụ thuộc mode → giữ nguyên.

---

## I. So sánh experience admin

### Trước (3 model lẫn lộn):

```
┌─ Tạo đề
│  ├─ ☐ Bật đề động (matrix)
│  │     [Add row: topic + count + difficulty]   ← model A
│  │     ⚠ Section bị bypass
│  │
│  └─ Tạo Phần thi
│      ├─ [+ Gắn câu hỏi vào đề]                 ← model B (static)
│      └─ [+ Tạo Pool group]                      ← model C, 2 bước:
│          ↓ vào group: [+ Add member]
│          ↓ ra section: [+ Tạo Slot pool] trỏ tới group
└─
```

3 path tạo đề khác nhau. Admin phải biết khi nào dùng cái nào.

### Sau:

```
┌─ Tạo đề
│  └─ Tạo Phần thi (multi)
│      └─ Mode:
│         ◯ Câu cụ thể (STATIC)
│         ◯ Random theo chủ đề (RANDOM_TOPIC)
│         ◯ Random từ pool curated (RANDOM_CURATED)
│         → form khác nhau theo mode
└─
```

1 path. Multi-section vẫn được giữ. Mỗi section một mode rõ ràng.

---

## J. Tổng kết

| Khía cạnh | Trước | Sau |
|-----------|-------|-----|
| Model | 3 song song (static + group/pool + matrix) | 3 mode trong 1 section |
| Multi-section | Có | Có (giữ nguyên) |
| Random theo chủ đề từng phần | Không native | First-class |
| Random toàn ngân hàng | Default behaviour của matrix | Cần admin chủ động set topic = NULL → publish block |
| Tạo "đề mix nhiều topic" | Lẫn lộn matrix với section | Tạo nhiều section (rõ ràng) |
| **Pick từ ngân hàng + tỷ lệ E/M/H** | **Chỉ khả dụng qua matrix exam-level, không section-level** | **Native trên cả RANDOM_TOPIC và RANDOM_CURATED qua `difficultyMix`** |
| Schema | Phức tạp 3 entity (Group, GroupMember, MatrixConfig) | 1 enum + 7 field nullable trên ExamSection |
| Mental model admin | 3 path khác nhau | 1 path → chọn 1 trong 3 mode + optional difficulty mix |
| Migration | — | 1 script một lần, idempotent |
| Effort | — | 4 ngày (theo phase) |

> **Kết luận**: giữ multi-section như mong muốn, hợp nhất 3 model cũ thành 3
> mode "có ý nghĩa rõ ràng" trên section. Admin có 1 lối tư duy duy nhất:
> "đề có N phần, mỗi phần là 1 trong 3 kiểu". Schema thay đổi tối thiểu,
> migration không phá vỡ data cũ, validation publish phòng ngừa lỗi runtime.
