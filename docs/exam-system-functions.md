# sQUIZ — Hệ thống Đề thi & Sinh đề (Phase X)

**Version:** Phase X final (post-cleanup, 2026-04-30)
**Status:** Authoritative — mọi cơ chế cũ (đề động / pool group / matrix) đã retired.

Tài liệu này mô tả đầy đủ các chức năng đang chạy của hệ thống, dùng để onboarding developer mới + rà soát code/UI/data.

---

## 1. Mô hình composition (cốt lõi)

### Một đề thi = N phần thi (Section), mỗi phần có 1 trong 3 mode:

| Mode | Câu hỏi đến từ đâu | Khi nào dùng |
|------|--------------------|--------------|
| **STATIC** | Admin pick từng câu cố định, lưu trong `ExamQuestion(questionId)`. Học viên thấy đúng các câu admin pick, theo `orderIndex`. Có `shuffleOrder` optional. | Đề chuẩn, kỳ thi nghiêm túc, đề mẫu cho ôn luyện. |
| **RANDOM_TOPIC** | Mỗi lượt thi, hệ thống sample `randomCount` câu APPROVED từ `Question` table có `topicId = section.randomTopicId` (filter optional `randomType` + `difficultyMix`). Không có `ExamQuestion` rows. | Ngân hàng đủ lớn, mỗi học viên thi đề khác nhau, chống lộ đề. |
| **RANDOM_CURATED** | Admin curate pool M câu (mỗi câu là 1 `ExamQuestion(questionId)` row), hệ thống bốc `pickCount` câu mỗi lượt thi (M ≥ pickCount). Có thể `difficultyMix` để bốc theo phân bổ độ khó. | Pool curated, fair-play (cùng độ khó), mỗi học viên có thể thấy câu khác nhau nhưng từ cùng pool. |

### Tổng số câu của 1 đề (`expectedQuestionCount`)

```
total = Σ section.expectedCount, where:
  STATIC          → count(ExamQuestion với questionId)
  RANDOM_TOPIC    → randomCount
  RANDOM_CURATED  → pickCount   (KHÔNG phải |pool|)
```

→ Helper: `ExamCompositionService.expectedQuestionCount(examId)` + `expectedQuestionCountBulk(examIds)`.

⚠️ **Không dùng `_count.examQuestions`** — sai cho RANDOM_TOPIC (luôn 0) và RANDOM_CURATED (over-counts toàn bộ pool).

---

## 2. Chức năng theo role

### 2.1 Admin / Teacher (CMS)

#### Tạo đề (CMS `/dashboard/exams/[id]`)
1. **Tạo metadata đề**: title, type (PRACTICE/MOCK/CONTEST/USER_CUSTOM), instruction, timeLimitMins, displayMode, departmentIds.
2. **Thêm phần thi** (`Section editor modal`):
   - Chọn 1 trong 3 mode (Tự chọn câu hỏi / Random theo chủ đề / Pool bốc thăm).
   - Nhập tên phần (mã phần optional — auto-gen từ title nếu để trống).
   - **STATIC**: pick câu hỏi từ ngân hàng + chọn shuffleOrder + điểm/câu.
   - **RANDOM_TOPIC**: chọn topic + số câu + `difficultyMix` optional.
   - **RANDOM_CURATED**: nhập `pickCount` + `difficultyMix` optional + pick câu vào pool.
3. **Sửa phần thi** (`Sửa` button trong section row):
   - Modal load lại với data hiện có (questionIds preloaded cho STATIC/CURATED).
   - Đổi mode → cảnh báo wipe data trước khi save.
   - Backend `syncSectionQuestions` diff add/remove câu (preserve orderIndex của câu cũ).
4. **Xóa phần thi**: cascade-delete tất cả ExamQuestion + reset `exam_topic_stats`.
5. **Pre-publish checklist** (`/exams/:id/validate-publish`):
   - ≥ 1 phần thi
   - Mỗi phần đáp ứng config theo mode (STATIC ≥1 câu, RANDOM_TOPIC có topic+count+đủ pool, RANDOM_CURATED có pickCount+đủ pool)
   - DifficultyMix tổng = count
   - reviewState = APPROVED
6. **Quy trình duyệt** (`Phase 5`):
   - DRAFT → IN_REVIEW (Gửi duyệt) → APPROVED → publish được
   - REJECTED → DRAFT (sửa) → IN_REVIEW

#### Quản lý câu hỏi (CMS `/dashboard/questions`)
- CRUD câu hỏi với `lifecycleState` (DRAFT/IN_REVIEW/APPROVED/RETIRED).
- Chỉ câu APPROVED mới được pick vào đề.
- `findUsages` — admin xem 1 câu đang dùng ở đề nào (chỉ direct usage; RANDOM_TOPIC sample tại runtime nên không count).
- Lock check: câu đang được dùng trong đề có lượt thi đang IN_PROGRESS → không cho update.

### 2.2 Student (Website)

#### Trang chủ (`/learn`)
- Hiển thị đề mới + đề tiếp tục dở dang (PRACTICE).
- Daily quests (Phase 2 mastery).
- Streak.

#### Danh sách đề
- `/learn/exams` — Thi thử (MOCK type).
- `/learn/practice` — Ôn luyện (PRACTICE type).
- `/learn/contest` — Cuộc thi.
- `/learn/my-exams` — Đề tự tạo (USER_CUSTOM).
- Mỗi card hiển thị: số câu (`questionCount`), thời gian, độ phổ biến, primary topic chip, top topic chips (cho mix exams ≥40%).

#### Chi tiết đề
- `/learn/exams/[id]` — Mock detail.
- `/learn/topic/[slug]` — đề theo topic (primary + related ≥25%).

#### Làm bài
- `/learn/attempt/start?examId=...` — start attempt (POST `/exam-attempts/start`).
- Backend sample câu hỏi theo mode mỗi section (Pass 1: RANDOM_*, Pass 2: STATIC).
- `optionOrder` permutation cho anti-cheat (nếu Question có shuffleOptions).
- `/learn/attempt/[id]` — render câu hỏi (theo displayMode ONE_BY_ONE / ALL_IN_ONE).
- Save answers periodically; Submit endpoint chấm điểm + reveal answers theo `revealAnswersAfterSubmit`/`revealAnswersAt`.

#### Tự tạo đề (Phase 3)
- `/learn/exams/create` — pick câu từ ngân hàng → tạo đề USER_CUSTOM (auto STATIC, auto-PUBLISHED).

---

## 3. Sinh đề tại runtime (`exam-attempts.service.start`)

```
START attempt
├── Load exam + sections + examQuestions (eager, with section + question)
├── Validate access (role + dept + availability + maxAttemptsPerUser + IN_PROGRESS guard)
├── Create ExamAttempt
└── Two-pass dispatch:
    ├── Pass 1: NON-STATIC sections
    │   ├── for each section in mode RANDOM_TOPIC | RANDOM_CURATED:
    │   │   ├── ExamCompositionService.sampleQuestionsForAttempt(sectionId)
    │   │   │   ├── RANDOM_TOPIC  → query Question table với filter
    │   │   │   │   + difficultyMix bucket sampling nếu có
    │   │   │   └── RANDOM_CURATED → từ ExamQuestion (questionId) candidates
    │   │   │       + difficultyMix bucket sampling nếu có
    │   │   └── for each sampledId: build snapshot, optionOrder, create ExamAttemptQuestion
    └── Pass 2: STATIC sections
        └── for each ExamQuestion in section: create ExamAttemptQuestion (preserve orderIndex)
```

→ `orderIndex` cho ExamAttemptQuestion cộng dồn qua cả 2 pass (đề-level order).
→ `optionOrder` permutation lưu trên ExamAttemptQuestion (Phase 6 anti-cheat).
→ Throw nếu cuối cùng `orderIndex === 0` (đề không có câu nào).

---

## 4. Topic Distribution (`exam_topic_stats`)

Cache table `exam_topic_stats` lưu phân bổ topic theo "câu kỳ vọng" của đề:

### Recompute logic (`ExamTopicStatsService.recompute`)

```
weight = Map<topicId, number>
for each section:
  STATIC:
    for each ExamQuestion(questionId):
      weight[question.topicId] += 1
  RANDOM_TOPIC:
    weight[section.randomTopicId] += section.randomCount
  RANDOM_CURATED:
    perItem = section.pickCount / |section.examQuestions|
    for each ExamQuestion in pool:
      weight[question.topicId] += perItem

total = Σ weight
sharePct[topic] = weight[topic] / total × 100

primaryTopicId =
  IF top topic.sharePct ≥ 40%   → top topic
  IF admin override (manual set) → giữ
  ELSE                           → null (đề tổng hợp)
```

### Trigger recompute
Mỗi mutation thay đổi cấu trúc đề:
- `addSection` / `updateSection` (mode/topic/count change) / `removeSection`
- `addExamQuestion` / `removeExamQuestionSlot` / `syncSectionQuestions` (questionIds diff)
- `publish`
- Question topic change → `recomputeForQuestion` walk các đề có direct slot đó

### Chip phân bổ trên ExamCard
- Đề có `primaryTopicId` → category chip duy nhất.
- Đề tổng hợp (`primaryTopicId = null`) → top-3 topic chips + sharePct.

---

## 5. Ôn luyện & Practice Sessions

| Mode | Source | Mục đích |
|------|--------|----------|
| `TOPIC` | Pick câu từ Question table theo topic | Tự chọn topic ôn |
| `WRONG_REVIEW` | Câu user đã sai trong attempts gần đây | Ôn lại điểm yếu |
| `DAILY_QUEST` | Câu hỏi gắn với daily quest (5 câu / 90s, etc.) | Daily challenge |
| ~~`DIFFICULTY_LADDER`~~ | Deprecated, never wired | — |
| ~~`CUSTOM`~~ | Replaced by TOPIC | — |

→ Practice sessions không reuse Exam composition — query trực tiếp từ Question table.

---

## 6. Schema chính (Phase X)

### Exam
- id, title, type (enum), status (DRAFT/PUBLISHED/ARCHIVED), reviewState (DRAFT/IN_REVIEW/APPROVED/REJECTED).
- timeLimitMins, maxAttemptsPerUser, availableFrom/Until.
- displayMode (ONE_BY_ONE/ALL_IN_ONE).
- revealAnswersAfterSubmit, revealAnswersAt.
- primaryTopicId (auto-pick by stats hoặc admin override).
- contestId (nếu là internal exam của 1 cuộc thi).
- ~~isDynamic, matrixConfig~~ — DROPPED Phase X.

### ExamSection
- examId, orderIndex, code, title, instruction.
- mode (`STATIC|RANDOM_TOPIC|RANDOM_CURATED`).
- shuffleOrder (STATIC + CURATED).
- pickCount (RANDOM_CURATED).
- randomTopicId, randomType, randomCount (RANDOM_TOPIC).
- difficultyMix Json (RANDOM_TOPIC + RANDOM_CURATED).

### ExamQuestion
- examId, sectionId, orderIndex, points, snapshot Json.
- questionId (REQUIRED in Phase X — pool slot retired).
- ~~groupId~~ — DROPPED Phase X.

### ~~ExamQuestionGroup, ExamQuestionGroupMember~~ — DROPPED Phase X.

---

## 7. Endpoint reference (selection)

### CMS / Admin
- `GET /exams` — list theo dept/type/status, với top topic chips.
- `GET /exams/:id` — detail + sections + examQuestions + questionCount.
- `POST /exams` — tạo metadata.
- `PATCH /exams/:id` — update metadata + departmentIds (KHÔNG nhận isDynamic/matrixConfig).
- `DELETE /exams/:id`.
- `POST /exams/:id/publish` — publish (sau khi reviewState=APPROVED + validate-publish ok).
- `GET /exams/:id/validate-publish` — pre-publish checklist.
- `POST /exams/:id/sections` — addSection (with optional questionIds + pointsPerQuestion).
- `PATCH /exams/sections/:sectionId` — updateSection (mode change wipe data; questionIds diff).
- `DELETE /exams/sections/:sectionId` — cascade.
- `POST /exams/:id/exam-questions` — backward-compat add 1 câu (UI mới không gọi).
- `PATCH /exams/exam-questions/:slotId` — orderIndex/points/snapshot.
- `DELETE /exams/exam-questions/:slotId`.
- `POST /exams/:id/submit-review`, `/approve-review`, `/reject-review` — governance.

### Student
- `GET /exams` (filtered theo role).
- `GET /exams/:id`.
- `POST /exam-attempts/start` (body `{ examId }` qua page route).
- `PATCH /exam-attempts/:id/answers` — save partial.
- `POST /exam-attempts/:id/submit` — finalize + grade.
- `GET /exam-attempts/:id` — review attempt (with reveal logic).

### Contest
- `GET /contests` — list (questionCount expected).
- `GET /contests/:id` — detail.
- `POST /contests/:id/attempts/start` — start với contest rules + delegate vào exam-attempts.start.

---

## 8. Cleanup history (Phase X)

### Schema dropped
- `Exam.isDynamic` (Boolean)
- `Exam.matrixConfig` (Json)
- `ExamQuestion.groupId` (uuid + index + FK)
- Table `ExamQuestionGroup`
- Table `ExamQuestionGroupMember`

### Code dropped
- `parseMatrixRows`, `pickRandom` (matrix variant), `ensureDefaultDynamicSection`, `deleteAutoDynamicSections`
- Pool group CRUD: `addQuestionGroup`, `addGroupMember`, `removeGroupMember`, `removeQuestionGroup`, `patchQuestionGroup`
- Endpoints: `POST /sections/:id/groups`, `POST /groups/:id/members`, `DELETE /groups/*`, `PATCH /groups/:id`
- DTOs: `CreateQuestionGroupDto`, `PatchQuestionGroupDto`
- Util: `matrix-config.util.ts`
- Frontend CMS: 1102 lines (matrix panel, pool group panel, slot modal, dynamic toggle).

### Data migrated
- 1 dynamic exam → 3 RANDOM_TOPIC sections.
- 4 legacy pool slots wiped.
- 6 ExamQuestionGroup rows wiped (with cascade).

---

## 9. Known limitations & future work

- **Topic distribution dust threshold**: `DUST_TOPIC_THRESHOLD_PCT` (default 5%) ẩn topic phụ trong chip. Có thể tunable per-product.
- **RANDOM_CURATED weight**: hiện tính `pickCount / poolSize` cho mỗi candidate (xấp xỉ "câu kỳ vọng"). Nếu admin set difficultyMix, có thể fine-tune theo bucket — nhưng hiện đủ chính xác cho UI chip.
- **Anti-cheat**: option shuffle (Phase 6) đã wired. Đối với RANDOM_TOPIC + RANDOM_CURATED, bốc khác câu mỗi lượt thi cũng là anti-cheat.
- **Pool depth warning**: validateExamForPublish trả warning nếu pool ratio thấp (< 1.5× pickCount) — soft signal, admin có thể publish.

---

## 10. Test scenarios (smoke)

```
1. Tạo đề mới, thêm 1 STATIC section với 5 câu, publish → start attempt → 5 câu đúng thứ tự.
2. Tạo đề mới, thêm 1 RANDOM_TOPIC section (topic A, 10 câu), publish → start attempt → 10 câu RANDOM từ topic A.
3. Tạo đề mới, thêm 1 RANDOM_CURATED section (pool 20 câu, pickCount 10), publish → mỗi attempt 10 câu khác nhau.
4. Đề mix: 1 STATIC (3 câu) + 1 RANDOM_TOPIC (5 câu) + 1 RANDOM_CURATED (4/8 câu) → questionCount = 12, attempt = 12 câu.
5. Đề có difficultyMix EASY=2, MEDIUM=5, HARD=3 → bucket sampling đúng tỉ lệ.
6. Đề có pool < pickCount → publish fail với error rõ ràng.
7. Question lifecycleState != APPROVED → không thêm được vào đề.
8. Section delete → cascade clean ExamQuestion; topic stats refresh.
```
