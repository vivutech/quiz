# Content Taxonomy Refactor — Subject + Chapter Hierarchy

**Status:** ✅ APPROVED (2026-05-16) — ready for Tech Lead handoff
**Date:** 2026-05-16
**Owner:** TBD
**Branch:** `feature/subject-chapter-taxonomy`
**Related:** [`docs/domain-model.md`](../../docs/domain-model.md) — domain reference

---

## 1. Problem Summary

### 1.1 Current pain

Hiện tại hệ thống tổ chức câu hỏi theo cấu trúc 2 tầng:

```
Category (Lĩnh vực) → Topic (Chủ đề) → Question (Câu hỏi)
```

Người dùng (giáo viên, admin) phản hồi cấu trúc này **"hơi chung chung"** — Topic làm cả 2 việc: vừa là "môn học" (level 1: Toán, Lý, Hoá) vừa là "chương/đơn vị nội dung" (level 2: Hàm số, Đạo hàm). Hệ quả:

- Topic có 100-500 câu hỏi → khó duyệt, khó assign cho lộ trình tuần.
- Không có khái niệm "chương" trong giáo dục phổ thông — không map được vào nghiệp vụ giáo trình thực tế.
- Không thể tái sử dụng cho **bảo hiểm** (cần Quy trình → Bước) hoặc **ôn thi tuyển dụng** (cần Lĩnh vực → Kỹ năng → Bài tập) — domain bị bó hẹp.

### 1.2 Goal

Refactor thành cấu trúc 3 tầng, tổng quát cho cả giáo dục phổ thông, bảo hiểm, và ôn thi:

```
Category → Subject → Chapter → Question
(Lĩnh vực)  (Môn học)  (Chương)
```

Trong đó:

- **Câu hỏi hiện tại** sẽ được migrate vào 1 Chapter mặc định "Chưa phân loại" trên mỗi Subject (zero data loss).
- **Giáo viên có thể tạo chương mới** trong môn họ phụ trách (RBAC scope).
- **Học viên ôn tập** theo môn (toàn bộ) hoặc theo chương (chuyên sâu).
- **Đề thi** chọn câu theo môn (RANDOM_SUBJECT) hoặc theo chương (RANDOM_CHAPTER).

### 1.3 Affected components

- **Backend (NestJS):** `topics` module (rename Subject), thêm `chapters` module, refactor `questions`, `exams`, `practice-sessions`, `exam-attempts`, `exam-topic-stat`.
- **Frontend CMS** (`frontend/cms`, port 3001): trang quản lý môn + chương, wizard import câu hỏi.
- **Frontend Website** (`frontend/website`, port 3002): trang chi tiết môn (đã có), thêm view theo chương, practice setup hỗ trợ chọn chương.
- **DB Schema:** migration 4-phase zero-downtime.

---

## 2. Glossary

> Xem chi tiết tại [`docs/domain-model.md`](../../docs/domain-model.md).

| Term | Định nghĩa rút gọn |
|------|-------------------|
| **Category** (Lĩnh vực) | Phân loại nội dung cấp cao nhất. Vd: "Khoa học tự nhiên", "Bảo hiểm nhân thọ". |
| **Subject** (Môn học) | Đơn vị môn trong Category. User follow ở mức này. Vd: "Toán", "Quy trình bán". |
| **Chapter** (Chương) | Đơn vị học/ôn tập trong Subject. 1 Question ∈ 1 Chapter. Vd: "Hàm số", "Bước 1 - Khám phá nhu cầu". |
| **Default chapter** | Chapter có `is_default=true` của mỗi Subject. Auto-tạo khi tạo Subject. Là target migration cho câu hỏi cũ. |
| **Tag** | Label cross-cutting M-N với Question. Không phải hierarchy. |

---

## 3. Decisions locked (từ review session 2026-05-15/16)

| ID | Decision | Lý do |
|----|----------|-------|
| **DEC-1** | **Bỏ `Question.topicId` hoàn toàn.** Query JOIN qua `Chapter.subjectId`. | Tránh denormalization ghost bugs. JOIN index-friendly ~5ms acceptable. |
| **DEC-2** | **Hard-code i18n labels** (vi.json). KHÔNG configurable runtime. | Tránh cascading config bugs + n+1 query overhead. Multi-tenant = branch riêng. |
| **DEC-3** | **Migration 4-phase zero-downtime** (ADD nullable → backfill batched → FK NOT VALID → SET NOT NULL). | Tránh lock table 30-60s khi `ALTER COLUMN SET NOT NULL` trên 100K+ rows. |
| **DEC-4** | **Giữ table name `topics`**, chỉ rename Prisma model → `Subject` (`@@map("topics")`). Tương tự `UserTopicFollow` → `UserSubjectFollow` (giữ table). | Tránh data migration trên live DB. |
| **DEC-5** | **Chapter onDelete = RESTRICT.** Phải reassign câu hỏi trước khi xoá. | Data safety > convenience. Cascade = risk data loss. |
| **DEC-6** | **`Chapter.status` enum: ACTIVE, HIDDEN, ARCHIVED.** Reuse Topic status pattern. | Giáo viên cần "ẩn" chương cũ không dạy nữa. |
| **DEC-7** | **Unique partial index** `WHERE is_default = true` per `subject_id`. | DB-level invariant: 1 default chapter per Subject. |
| **DEC-8** | **`Chapter.code` NOT NULL.** Auto-generate "CH01", "CH02" nếu user không nhập. `@@unique([subjectId, code])`. | Human-readable ID. Tránh NULL bypass uniqueness. |
| **DEC-9** | **Snapshot trong `ExamAttemptDetail`:** `chapterIdAtAttempt`, `chapterNameSnapshot`, `subjectIdAtAttempt`, `subjectNameSnapshot`. | Audit trail + analytics khi câu hỏi đổi chương sau attempt. |
| **DEC-10** | **`subjects:write` permission gộp Chapter CRUD.** Enforce scope qua `@SubjectPermission('write', 'subjectId')` decorator. | Giữ permission flat. Scope check bắt buộc. |
| **DEC-11** | **Audit qua `SystemLog`** với `action=QUESTION_MOVED`, `oldChapterId`, `newChapterId`. | Reuse infra hiện có, không thêm bảng. |
| **DEC-12** | **Default chapter "Chưa phân loại"** khi import nếu user không chọn. Optional override trong wizard. | Trao quyền user, tránh tạo rác. |
| **DEC-13** | **`PracticeSession`: 2-column** (`subjectIds[]` + `chapterIds[]`). Rule: chapterIds override subjectIds khi cả 2 ≠ NULL. **KHÔNG polymorphic JSONB.** | Pragmatism. Migration sang polymorphic là minor task nếu sau này cần. |
| **DEC-14** | **`ExamSection`: rename enum** `RANDOM_TOPIC` → `RANDOM_SUBJECT` (giữ ý nghĩa). Thêm mới `RANDOM_CHAPTER` + `randomChapterId`. | Backward-compat: data cũ tự động hiểu là RANDOM_SUBJECT. |
| **DEC-15** | **Question↔Chapter là 1-N** (1 Question = 1 Chapter). Cross-chapter dùng Tag. | Đơn giản. M-N gây phá vỡ stats. |
| **DEC-16** | **User follow ở mức Subject**, không follow Chapter. | UX: 1 môn có nhiều chương, follow từng cái phiền. |

---

## 4. User Stories

### Persona

- **Admin** — Quản trị toàn hệ thống. CRUD mọi Subject/Chapter.
- **Teacher** — Giáo viên phụ trách 1 hoặc nhiều Subject. CRUD Chapter trong Subject của mình.
- **Student** — Học viên. Follow Subject, ôn tập theo Chapter, làm bài thi.

---

### Epic A: Schema & Domain Model

#### US-A1: Rename Topic → Subject (model only)

**Story:** Là *Tech Lead*, tôi muốn rename Prisma model `Topic` → `Subject` (giữ table `topics`), để đồng nhất ngôn ngữ kỹ thuật với business term mới mà không phải migrate data.

**Priority:** High
**Services:** backend (prisma, topics module)
**Frontend:** N/A

#### US-A2: Thêm model Chapter

**Story:** Là *Tech Lead*, tôi muốn thêm model `Chapter` mới (table `chapters`) là child của Subject, với invariant DB-level: mỗi Subject có đúng 1 default chapter.

**Priority:** High
**Services:** backend (prisma, chapters module)

#### US-A3: Migration zero-downtime cho Question

**Story:** Là *DevOps*, tôi muốn migration thêm `Question.chapterId` không gây downtime > 5s, để deploy giờ làm việc được.

**Priority:** Critical
**Services:** backend (prisma migrations + backfill script)

---

### Epic B: Backend — Chapter CRUD

#### US-B1: Teacher tạo Chapter trong Subject mình phụ trách

**Story:** Là *Teacher* có quyền `subjects:write` trên Subject "Toán", tôi muốn tạo Chapter "Chương 5 - Đạo hàm" trong môn này, để phân nhỏ nội dung cho học sinh ôn tập.

**Priority:** High
**Services:** backend (chapters), frontend (cms)

#### US-B2: Admin/Teacher xem danh sách Chapter của 1 Subject

**Story:** Là *Teacher*, tôi muốn xem danh sách Chapter của môn "Toán" (cả ACTIVE và HIDDEN, phân biệt visual), để quản lý nội dung.

**Priority:** High
**Services:** backend (chapters), frontend (cms)

#### US-B3: Admin/Teacher sửa Chapter

**Story:** Là *Teacher*, tôi muốn sửa tên Chapter "Chương 5 - Đạo hàm" thành "Chương 5 - Đạo hàm và ứng dụng", để cập nhật giáo án mới.

**Priority:** Medium
**Services:** backend (chapters), frontend (cms)

#### US-B4: Admin/Teacher xoá Chapter (RESTRICT)

**Story:** Là *Teacher*, khi xoá Chapter có câu hỏi, hệ thống chặn lại và yêu cầu tôi reassign câu hỏi sang Chapter khác trước, để tránh mất data.

**Priority:** Medium
**Services:** backend (chapters), frontend (cms)

#### US-B5: Admin/Teacher ẩn Chapter (status=HIDDEN)

**Story:** Là *Teacher*, tôi muốn ẩn Chapter cũ năm trước khỏi UI student mà không xoá data, để giữ history.

**Priority:** Medium
**Services:** backend (chapters)

---

### Epic C: Backend — Question lifecycle

#### US-C1: Tạo câu hỏi gắn vào Chapter

**Story:** Là *Teacher*, khi tạo câu hỏi mới, tôi phải chọn Chapter cụ thể (không chỉ Subject), để câu hỏi nằm đúng nơi trong giáo trình.

**Priority:** High
**Services:** backend (questions), frontend (cms)

#### US-C2: Di chuyển câu hỏi giữa các Chapter (có audit log)

**Story:** Là *Teacher*, tôi muốn di chuyển 10 câu hỏi từ "Chương 4 - Hàm số" sang "Chương 5 - Đạo hàm", và hệ thống ghi audit log để truy vết.

**Priority:** Medium
**Services:** backend (questions, system-log), frontend (cms)

#### US-C3: Import câu hỏi với default Chapter

**Story:** Là *Admin*, khi import batch câu hỏi qua Excel, nếu file không chỉ định Chapter, hệ thống tự động assign vào Chapter "Chưa phân loại" của Subject, để tránh fail toàn batch.

**Priority:** High
**Services:** backend (questions/import), frontend (cms)

#### US-C4: Wizard import cho phép override default chapter

**Story:** Là *Admin*, trong wizard import, tôi có thể chọn Chapter cụ thể để gán cho cả batch (override default), để không phải sửa từng câu sau import.

**Priority:** Medium
**Services:** frontend (cms)

---

### Epic D: Backend — Exam & Practice integration

#### US-D1: ExamSection mode RANDOM_SUBJECT (renamed)

**Story:** Là *Teacher*, các đề thi cũ với `mode=RANDOM_TOPIC` vẫn chạy bình thường sau migration (auto-rename thành RANDOM_SUBJECT — nghĩa giữ nguyên: random K câu trong 1 môn).

**Priority:** Critical (backward compat)
**Services:** backend (exams, prisma migration)

#### US-D2: ExamSection mode RANDOM_CHAPTER (mới)

**Story:** Là *Teacher*, khi tạo đề thi, tôi có thể chọn "Random 10 câu trong Chapter X" để kiểm tra chuyên sâu 1 chương.

**Priority:** High
**Services:** backend (exams), frontend (cms)

#### US-D3: PracticeSession theo Subject (toàn bộ)

**Story:** Là *Student*, tôi muốn ôn tập toàn bộ môn "Toán" (tất cả chương), để chuẩn bị thi cuối kỳ.

**Priority:** High
**Services:** backend (practice-sessions), frontend (website)

#### US-D4: PracticeSession theo Chapter (chuyên sâu)

**Story:** Là *Student*, tôi muốn ôn riêng "Chương 5 - Đạo hàm" trước khi kiểm tra 15 phút, để focus chuyên đề.

**Priority:** High
**Services:** backend (practice-sessions), frontend (website)

#### US-D5: ExamAttempt snapshot fields

**Story:** Là *Teacher*, khi xem lại bài thi cũ 6 tháng trước, tôi vẫn thấy "Câu này thuộc Chương X tại thời điểm thi" — kể cả khi tôi đã di chuyển câu hỏi sang Chương khác sau đó.

**Priority:** High
**Services:** backend (exam-attempts)

---

### Epic E: Frontend CMS

#### US-E1: Trang chi tiết Subject với tab Chapters

**Story:** Là *Teacher*, vào trang `/dashboard/subjects/[id]`, tôi thấy tab "Chương" liệt kê các Chapter (sortable, có nút tạo mới), để quản lý cấu trúc môn.

**Priority:** High
**Frontend:** cms

#### US-E2: Câu hỏi grouped theo Chapter

**Story:** Là *Teacher*, ở trang `/dashboard/questions`, tôi có filter "Chương" (sau khi chọn Subject), để duyệt câu hỏi theo chương.

**Priority:** Medium
**Frontend:** cms

#### US-E3: Bulk move câu hỏi giữa Chapters

**Story:** Là *Teacher*, tôi chọn nhiều câu hỏi → bấm "Chuyển Chương" → chọn Chapter đích → confirm, để bulk-move 10-100 câu trong 1 lần.

**Priority:** Medium
**Frontend:** cms

---

### Epic F: Frontend Website

#### US-F1: Practice setup chọn Subject HOẶC Chapter

**Story:** Là *Student* ở `/learn/practice/setup`, tôi chọn Subject "Toán" → hệ thống auto-list các Chapter → tôi tick chọn (optional) các Chapter cụ thể hoặc để trống = toàn môn.

**Priority:** High
**Frontend:** website

#### US-F2: Trang chi tiết Subject hiển thị Chapters

**Story:** Là *Student* ở `/learn/topics/[slug]` (route giữ nguyên — DEC-2 không đổi URL), tôi thấy danh sách Chapter với số câu hỏi/% mastery của mỗi chương, để biết chỗ nào yếu cần ôn.

**Priority:** Medium
**Frontend:** website

---

## 5. Functional Requirements

### FR-Schema

- **FR-1:** Thêm model `Chapter` với fields: `id`, `subjectId`, `code` (NOT NULL, unique trong subject), `name`, `description?`, `orderIndex` (default 0), `isDefault` (default false), `status` (enum), `createdAt`, `updatedAt`. — Service: `backend/prisma`
- **FR-2:** Thêm partial unique index: `CREATE UNIQUE INDEX one_default_chapter_per_subject ON chapters(subject_id) WHERE is_default = true;` — Service: `backend/prisma`
- **FR-3:** Question schema: thêm `chapterId` (UUID, FK→chapters, ON DELETE RESTRICT). Trong **Phase 1 nullable**, Phase 4 SET NOT NULL. Bỏ `topicId` ở Phase 5 (deprecation). — Service: `backend/prisma`
- **FR-4:** ExamSection schema: rename enum value `RANDOM_TOPIC` → `RANDOM_SUBJECT`. Thêm `RANDOM_CHAPTER` + cột `randomChapterId`. — Service: `backend/prisma`
- **FR-5:** PracticeSession schema: rename `topicIds` → `subjectIds`. Thêm `chapterIds UUID[]`. — Service: `backend/prisma`
- **FR-6:** ExamAttemptDetail schema: thêm 4 cột snapshot — `chapterIdAtAttempt`, `chapterNameSnapshot`, `subjectIdAtAttempt`, `subjectNameSnapshot`. — Service: `backend/prisma`
- **FR-7:** Tạo Chapter mặc định "Chưa phân loại" (`is_default=true`, code=`DEFAULT`) cho MỖI Subject hiện có trong phase migration. — Service: `backend/prisma` (backfill script)

### FR-API — Chapter CRUD

- **FR-8:** `POST /chapters` — tạo Chapter. Body: `{ subjectId, code?, name, description?, orderIndex?, status? }`. Permission: `subjects:write` + scope check trên `subjectId`. Nếu `code` blank, auto-gen "CHnn". — Service: `backend/chapters`
- **FR-9:** `GET /chapters?subjectId=&status=` — list Chapter của 1 Subject. Permission: `subjects:read`. Default filter `status=ACTIVE`, query `?status=ALL` để xem cả HIDDEN/ARCHIVED. — Service: `backend/chapters`
- **FR-10:** `PATCH /chapters/:id` — sửa name/description/orderIndex/status. Permission: `subjects:write` + scope. — Service: `backend/chapters`
- **FR-11:** `DELETE /chapters/:id` — xoá Chapter. Trả 400 với message "Còn N câu hỏi thuộc Chapter này. Hãy chuyển sang Chapter khác trước." nếu có câu hỏi. Default chapter không xoá được (trả 400). — Service: `backend/chapters`

### FR-API — Question lifecycle

- **FR-12:** `POST /questions` — body BẮT BUỘC `chapterId`. Validate `chapter.subjectId` consistency nếu client cũng gửi `subjectId`. — Service: `backend/questions`
- **FR-13:** `PATCH /questions/:id/move-chapter` — Body: `{ chapterId }`. Service ghi `SystemLog` với `action=QUESTION_MOVED`, `oldChapterId`, `newChapterId`. — Service: `backend/questions`
- **FR-14:** `POST /questions/bulk-move` — Body: `{ questionIds: [], targetChapterId }`. Atomic transaction. — Service: `backend/questions`
- **FR-15:** Import Excel: nếu không có cột chapter_code, auto-assign vào default chapter của Subject. Nếu có chapter_code không match → error per-row. — Service: `backend/questions/import`

### FR-API — Exam & Practice

- **FR-16:** `POST /exams/:id/sections` — chấp nhận `mode: RANDOM_SUBJECT | RANDOM_CHAPTER` (cộng các mode cũ). — Service: `backend/exams`
- **FR-17:** Exam composition resolver: khi `mode=RANDOM_CHAPTER`, pick K câu từ pool `WHERE chapter_id = randomChapterId AND status='APPROVED'`. — Service: `backend/exams`
- **FR-18:** `POST /practice-sessions` — body `{ subjectIds: [], chapterIds: [] }`. Rule: nếu `chapterIds.length > 0`, ignore `subjectIds`; nếu cả 2 empty, error 400. — Service: `backend/practice-sessions`
- **FR-19:** ExamAttempt creation hook: khi tạo `ExamAttemptDetail`, snapshot 4 fields từ question.chapter + chapter.subject. — Service: `backend/exam-attempts`

### FR-Frontend CMS

- **FR-20:** `/dashboard/subjects/[id]` — thêm tab "Chương" với bảng Chapter (cột: code, name, # câu hỏi, status, actions). — Frontend: cms
- **FR-21:** Modal tạo/sửa Chapter — fields: code (placeholder "Tự sinh CHnn"), name, description (textarea), status select. — Frontend: cms
- **FR-22:** `/dashboard/questions` — thêm filter "Chương" (depends on Subject filter). — Frontend: cms
- **FR-23:** Bulk action "Chuyển Chương" trên table questions. — Frontend: cms
- **FR-24:** Wizard import: thêm bước "Chọn Chapter mặc định cho batch này" (optional, fallback default chapter). — Frontend: cms

### FR-Frontend Website

- **FR-25:** `/learn/practice/setup` — sau khi chọn Subject, hiển thị accordion list các Chapter ACTIVE với checkbox; để trống = toàn môn. — Frontend: website
- **FR-26:** `/learn/topics/[slug]` (giữ URL) — section "Chương" với card per Chapter: tên, % mastery, # câu chưa làm. — Frontend: website

---

## 6. Non-Functional Requirements

### Performance

- **NFR-1:** Migration backfill phase 2: chia batch 1000 rows + `pg_sleep(0.1)` giữa các batch. Total < 30 phút với 200K questions. **NO TABLE LOCK > 5s** ở bất kỳ phase nào.
- **NFR-2:** Query "list questions of subject X" (qua JOIN chapters): p95 < 50ms với 100K questions. Index: `chapters(subject_id)`, `questions(chapter_id)`.
- **NFR-3:** Trang `/dashboard/subjects/[id]` load tab Chương < 500ms (10-50 chapters).
- **NFR-4:** Practice session create với 5 subjects = 50 chapters: pool resolve < 1s.

### Scalability

- **NFR-5:** Schema scale tới 100K Subjects, 1M Chapters, 10M Questions không cần re-design.
- **NFR-6:** `ExamAttemptDetail` snapshot không tăng size > 200 bytes/row (4 fields × 50 bytes avg).

### Security

- **NFR-7:** Mọi Chapter CRUD endpoint phải có `@SubjectPermission('write', 'subjectId')` decorator. Lỗi 403 nếu teacher cố sửa Chapter của Subject khác.
- **NFR-8:** Audit log `QUESTION_MOVED` chứa userId thao tác — không thể giả mạo từ client.
- **NFR-9:** Default chapter không thể bị set `isDefault=false` qua API (validation server-side).

### Reliability

- **NFR-10:** Migration phase 2 (backfill) có thể safely re-run nếu fail giữa chừng (idempotent: `WHERE chapter_id IS NULL`).
- **NFR-11:** Phase 4 (SET NOT NULL) chỉ chạy sau khi verify 100% rows có `chapter_id`. Có script verify trước khi gắn migration.

### i18n

- **NFR-12:** Tất cả label ("Chapter", "Subject"...) lookup từ `locales/vi.json` / `locales/en.json`. KHÔNG DB lookup.

### Backward compatibility

- **NFR-13:** API client cũ gọi `POST /questions` với `topicId` (không có `chapterId`) → backend tạm thời accept trong Phase 1-3 (tự fill `chapterId` = default chapter của Subject). Phase 5: reject với 400. **Deprecation window: 2 sprint.**
- **NFR-14:** Đề thi cũ với `mode=RANDOM_TOPIC` tự động hiểu là `RANDOM_SUBJECT` (enum rename qua `ALTER TYPE RENAME VALUE`).
- **NFR-15:** UserSubjectFollow (renamed) tiếp tục dùng table cũ `user_topic_follows` — không mất data.

---

## 7. Acceptance Criteria

| ID | Story | Criteria | Priority |
|----|-------|----------|----------|
| **AC-001** | US-A1 | Given Prisma schema có `model Topic`, when sau migration, then schema có `model Subject { @@map("topics") }` và build success không error. | Must |
| **AC-002** | US-A2 | Given Subject "Toán" tồn tại, when admin tạo Subject mới "Vật lý", then DB tự động có 1 row trong `chapters` với `subject_id=Lý.id`, `is_default=true`, `code='DEFAULT'`, `name='Chưa phân loại'`. | Must |
| **AC-003** | US-A2 | Given Subject X có 1 default chapter, when cố INSERT chapter thứ 2 với `is_default=true`, then DB throw unique constraint violation. | Must |
| **AC-004** | US-A3 | Given DB có 100K questions trước migration, when chạy migration Phase 1-4 trên staging, then không có ALTER nào lock table > 5s (verify qua `pg_stat_activity`). | Must |
| **AC-005** | US-A3 | Given migration phase 2 đã chạy được 50% rồi crash, when re-run, then tiếp tục từ rows còn `chapter_id IS NULL` (idempotent). | Must |
| **AC-006** | US-A3 | Given migration hoàn tất, when query `SELECT COUNT(*) FROM questions WHERE chapter_id IS NULL`, then = 0. | Must |
| **AC-007** | US-B1 | Given teacher T1 có `subjects:write` trên Subject "Toán", when T1 gọi `POST /chapters { subjectId: Toán.id, name: "Chương 5" }`, then HTTP 201 với chapter.code auto-generated = "CH02" (CH01 đã là default). | Must |
| **AC-008** | US-B1 | Given teacher T1 chỉ có quyền trên "Toán", when T1 gọi `POST /chapters { subjectId: "Lý".id }`, then HTTP 403. | Must |
| **AC-009** | US-B2 | Given Subject X có 3 chapter (1 ACTIVE, 1 HIDDEN, 1 ARCHIVED), when `GET /chapters?subjectId=X.id`, then trả 1 chapter ACTIVE. When `?status=ALL`, then trả cả 3. | Must |
| **AC-010** | US-B4 | Given Chapter có 5 câu hỏi, when `DELETE /chapters/:id`, then HTTP 400 với message tiếng Việt "Còn 5 câu hỏi thuộc chương này. Hãy chuyển sang chương khác trước khi xoá." | Must |
| **AC-011** | US-B4 | Given Chapter là default (is_default=true), when `DELETE`, then HTTP 400 "Không thể xoá chương mặc định." | Must |
| **AC-012** | US-B5 | Given Chapter status=HIDDEN, when student vào `/learn/practice/setup` chọn Subject của Chapter này, then chapter HIDDEN không hiển thị trong dropdown. | Must |
| **AC-013** | US-C1 | Given teacher tạo question, when body thiếu `chapterId`, then HTTP 400 "chapterId là bắt buộc". | Must |
| **AC-014** | US-C1 | Given body có `chapterId=X` và `subjectId=Y` nhưng `chapters[X].subjectId ≠ Y`, then HTTP 400 "Chapter không thuộc Subject này". | Must |
| **AC-015** | US-C2 | Given question Q đang ở chapter A, when `PATCH /questions/Q/move-chapter { chapterId: B.id }`, then question.chapterId=B AND có 1 row SystemLog với `action='QUESTION_MOVED'`, `oldChapterId=A.id`, `newChapterId=B.id`, `userId=current_user`. | Must |
| **AC-016** | US-C3 | Given import Excel 100 câu hỏi với cột `subject_code` nhưng không có `chapter_code`, when import, then 100 câu được assign vào default chapter của subject tương ứng (HTTP 201). | Must |
| **AC-017** | US-C4 | Given import wizard chọn override "Chương 3", when import 50 câu, then tất cả 50 câu thuộc Chương 3 (kể cả file có column chapter_code khác — UI confirm warning). | Should |
| **AC-018** | US-D1 | Given exam cũ có section `mode='RANDOM_TOPIC'` `randomTopicId=X`, when migration chạy, then section.mode='RANDOM_SUBJECT' AND randomSubjectId=X. Composer vẫn pick K câu trong Subject X. | Must |
| **AC-019** | US-D2 | Given teacher tạo exam section `mode=RANDOM_CHAPTER`, `randomChapterId=C`, `numQuestions=10`, when student làm exam, then 10 câu được random từ pool của Chapter C (status APPROVED). | Must |
| **AC-020** | US-D3 | Given student tạo practice session `{ subjectIds: ["Toán"], chapterIds: [] }`, then pool gồm tất cả questions thuộc Subject Toán (mọi Chapter, status ACTIVE). | Must |
| **AC-021** | US-D4 | Given student tạo `{ subjectIds: ["Toán"], chapterIds: ["Chương 5"] }`, then pool chỉ gồm questions của Chương 5 (chapterIds override subjectIds). | Must |
| **AC-022** | US-D5 | Given student làm xong exam → submit, when teacher xem ExamAttemptDetail của câu Q, then thấy `chapterIdAtAttempt`, `chapterNameSnapshot`, `subjectIdAtAttempt`, `subjectNameSnapshot` đều populated. | Must |
| **AC-023** | US-D5 | Given câu Q được move sang Chapter khác 3 tháng sau, when xem lại ExamAttemptDetail cũ, then snapshot fields vẫn giữ giá trị tại thời điểm attempt (không bị update). | Must |
| **AC-024** | US-E1 | Given teacher vào `/dashboard/subjects/[id]`, then thấy tab "Chương" với bảng list (cột: code, name, # câu hỏi, status, actions). Default sort: orderIndex ASC. | Must |
| **AC-025** | US-E2 | Given user ở `/dashboard/questions`, when chọn filter Subject = "Toán", then dropdown filter "Chương" populated với chapters của Toán. | Should |
| **AC-026** | US-E3 | Given user select 10 questions → bấm "Chuyển Chương" → chọn target → confirm, then 10 questions all moved AND 10 SystemLog rows created (1 per question). | Should |
| **AC-027** | US-F1 | Given student ở `/learn/practice/setup` chọn Subject "Toán", when component render, then thấy accordion "Chọn chương cụ thể (tuỳ chọn)" với checkbox list các Chapter ACTIVE. | Must |
| **AC-028** | US-F2 | Given student vào `/learn/topics/toan-12` (URL giữ nguyên), then thấy section "Chương" với card per Chapter (tên, # câu, %mastery). | Should |
| **AC-029** | NFR-1 | Given 200K questions, when chạy migration phase 2 trên staging với traffic mock 100 req/s, then không request nào timeout > 5s. | Must |
| **AC-030** | NFR-2 | Given DB seeded 100K questions, when `GET /questions?subjectId=X.id&page=1&limit=20`, then p95 latency < 50ms (measured 1000 runs). | Must |
| **AC-031** | NFR-7 | Given teacher T1 không có quyền trên Subject S, when T1 thử mọi endpoint Chapter (POST/PATCH/DELETE) với chapter thuộc S, then 403 ở mọi case. | Must |
| **AC-032** | NFR-12 | Given file `vi.json` có `taxonomy.chapter="Chương"`, when render UI, then KHÔNG có chỗ nào hard-code chuỗi "Chapter" hoặc "Chương" trực tiếp trong .tsx (verify qua grep). | Should |
| **AC-033** | NFR-13 | Given Phase 1-3 đang chạy (deprecation window), when API client cũ gọi `POST /questions { topicId: X }` (không gửi chapterId), then HTTP 201 với chapterId = default chapter của Subject X. | Must |
| **AC-034** | NFR-14 | Given exam attempt cũ với section mode=RANDOM_TOPIC trước migration, when student review attempt sau migration, then UI hiển thị "Mode: Random theo Môn" (RANDOM_SUBJECT label) — không broken. | Must |

---

## 8. Events & Communication

| Event | Publisher | Consumer | Type | Trigger |
|-------|-----------|----------|------|---------|
| `question.moved` | questions module | system-log, analytics | sync (internal call) | PATCH /questions/:id/move-chapter |
| `chapter.created` | chapters module | system-log | sync | POST /chapters |
| `chapter.deleted` | chapters module | system-log | sync | DELETE /chapters/:id |

> Hiện tại monolith — dùng sync call qua service injection. Nếu sau split microservice, switch sang event bus.

---

## 9. Out of Scope (defer)

| Item | Lý do defer | Sprint nào? |
|------|-----------|-------------|
| **UserChapterMastery** (track mastery per chapter, not per question) | Cần observability data 2-3 tháng để tune algorithm | Sprint sau khi có data |
| **Sub-chapter / Section** (level 4) | YAGNI. Nếu cần, dùng Tag để label "Section" | Future |
| **M-N Question↔Chapter** (1 câu thuộc nhiều chương) | Phá vỡ stats. Dùng Tag cho cross-cutting | Future, nếu business demand |
| **Polymorphic targets JSONB cho PracticeSession** | 2-column đủ dùng. Migration sang JSONB là minor task | Future, nếu thêm target type |
| **Chapter-level follow** | UX heavy. User follow Subject là đủ | Future |
| **Insurance / employment domain** (tenant variants) | Cần spec riêng. Hard-code i18n đã clear separation | Future (branch riêng) |
| **Migration script tự động ALTER TYPE rename enum value cho RANDOM_TOPIC → RANDOM_SUBJECT trên prod**, fallback nếu Prisma không hỗ trợ | Cần verify Prisma 6.x có hỗ trợ ALTER TYPE RENAME VALUE không. Có thể cần raw SQL migration. | Sprint hiện tại (phải có) — Tech Lead clarify |

---

## 10. Risks

| Risk | Impact | Mitigation |
|------|--------|------------|
| Migration phase 2 backfill chạy quá lâu trên prod (DB lớn) | Slow rollout | Run trên staging trước với production-size snapshot. Measure thực tế. Có thể chia thành nhiều cron job nếu cần. |
| Prisma không hỗ trợ ALTER TYPE RENAME VALUE | Phải viết raw SQL migration | Verify với `prisma migrate diff` + raw SQL fallback. |
| Code path cũ vẫn gửi `topicId` qua API sau Phase 5 | 400 error spam | Sprint 1 deprecation warning trong logs. Audit clients trước khi Phase 5. |
| Teacher test scope bypass | Privilege escalation | Mandatory `@SubjectPermission` decorator. Code review checklist mục bắt buộc. Pen-test sprint cuối. |
| ExamAttempt cũ không có snapshot fields | Analytics gap | Backfill snapshot fields cho attempts hiện có từ current question.chapter (chấp nhận sai số ở data cũ — log warning). |
| UI dev hard-code chuỗi "Chương" thay vì gọi i18n | i18n leak | ESLint rule `no-vietnamese-literal` (custom). Code review. |
| Đề thi đang được làm khi migration chạy | Student attempt bị orphan | Schedule migration ngoài giờ học (00:00-04:00). Maintenance banner 1h trước. |

---

## 11. Implementation phases (high-level — Tech Lead sẽ chi tiết hoá)

```
Phase 0 (prep)        : Domain doc + RBAC scope decorator + test infra
Phase 1 (schema)      : ADD Chapter table, nullable chapter_id on Question
Phase 2 (dual-write)  : Code paths ghi cả topicId + chapterId. Backfill batched.
Phase 3 (read switch) : Code paths đọc qua chapter (JOIN). API mới cho Chapter CRUD.
Phase 4 (enforce)     : ALTER chapter_id SET NOT NULL. FK constraint validated.
Phase 5 (cleanup)     : Bỏ topicId column. Bỏ deprecation accepts. Update docs.
```

**Mỗi phase phải verify được trước khi sang phase tiếp theo.** Phase 4-5 cần monitoring 1-2 sprint giữa chúng.

---

## 12. Resolved technical decisions (Tech Lead clarifications)

| Q | Question | ✅ Resolved (2026-05-16) |
|---|----------|--------------------------|
| **TQ-1** | Prisma 6 có hỗ trợ `ALTER TYPE ... RENAME VALUE` hay phải raw SQL? | **Raw SQL** trong migration `.sql` file kèm `prisma migrate`. Đường dẫn: `backend/prisma/migrations/<timestamp>_rename_random_topic/migration.sql`. |
| **TQ-2** | Snapshot backfill cho ExamAttempt cũ — full backfill hay null-as-unknown? | **Full backfill** từ current `question.chapter` cho mọi ExamAttemptDetail hiện có. Chấp nhận sai số ở data cũ (log warning). Backfill nằm trong Phase 3 migration script. |
| **TQ-3** | Default chapter có visible trên UI student không, hay ẩn? | **Visible** với tên "Chưa phân loại". Student thấy được, không bị confuse. Phân biệt visual subtle (italic, color muted). |
| **TQ-4** | ExamTopicStat — rename thành ExamSubjectStat? Hay thêm ExamChapterStat song song? | **Rename** `ExamTopicStat` → `ExamSubjectStat` (giữ table name `exam_topic_stats` → có thể giữ hoặc rename ở Phase 5). **Thêm `ExamChapterStat`** mới song song (table `exam_chapter_stats`) — Tech Lead schedule trong sprint cùng phase với analytics chapter UC. |

---

## 13. Verification (E2E smoke test)

Sau khi implement xong tất cả phase:

1. **CMS path:**
   - Admin tạo Subject "Toán" → DB có 1 default chapter auto-tạo.
   - Teacher tạo Chapter "Chương 5" trong Toán → list chương có 2 chapter (default + mới).
   - Teacher tạo question gắn vào Chương 5 → question.chapterId = Chương 5.
   - Move question sang Chương 6 → SystemLog có row mới.

2. **Website path (student):**
   - Login student → vào `/learn/practice/setup` → chọn "Toán" → thấy list Chapter.
   - Chọn "Chương 5" → start practice → chỉ thấy câu của Chương 5.
   - Submit → review attempt → UI hiển thị "Chương 5 - Đạo hàm" (từ snapshot field).
   - Teacher move câu đó sang Chương 6 → student xem lại attempt vẫn thấy "Chương 5" (snapshot không đổi).

3. **Cross-check migration:**
   - Đề thi cũ với mode RANDOM_TOPIC → sau migration auto RANDOM_SUBJECT → composer pick đúng.
   - `SELECT * FROM questions WHERE chapter_id IS NULL` → 0 rows.
   - `SELECT subject_id, COUNT(*) FROM chapters WHERE is_default GROUP BY subject_id HAVING COUNT(*) > 1` → 0 rows.

4. **Performance:**
   - p95 latency `GET /questions?subjectId=X` < 50ms.
   - Migration backfill 200K questions < 30 phút trên staging.

---

## Status & next steps

- ✅ Requirements artifact created.
- ✅ Domain model doc — [`docs/domain-model.md`](../../docs/domain-model.md).
- ✅ User approval (2026-05-16) — 16 decisions locked, 4 TQ resolved.
- ⏭️ **Tech Lead phase**: chi tiết hoá Phase 0-5, viết migration SQL, schedule sprint, tạo `tech-design.md` cùng folder.
- ⏭️ Developer: implement theo Phase 0 → 5, mỗi phase verify trước khi sang phase tiếp.
- ⏭️ QA: chạy 34 acceptance criteria (AC-001 → AC-034).

