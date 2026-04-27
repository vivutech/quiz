# Roadmap: Cải thiện & mở rộng Ôn luyện / Thi thử

> **Phạm vi**: 7 nhóm tính năng theo yêu cầu — từ tái cấu trúc Ôn luyện
> đến Quick Test hằng ngày & Pass Prediction.
>
> **Ngày lập**: 2026-04-27 · **Tác giả**: BA (sQUIZ SFB)

---

## A. Tổng quan thay đổi

| Nhóm | Tính năng cốt lõi | Mới / Cải tiến | Phase |
|------|------------------|---------------|-------|
| 1 | Ôn luyện theo chủ đề + lộ trình dễ→khó | Cải tiến + mới | P1 |
| 2 | Tự tạo bài luyện tập (random theo chủ đề + timer) | Mới | P1 |
| 3 | Học viên tự tạo đề thi thử từ ngân hàng | Mới | P2 |
| 4 | Đề thi tuỳ chọn "ẩn đáp án sau khi nộp" | Cải tiến | P1 |
| 5 | Pass Prediction (dự đoán đỗ) | Mới | P3 |
| 6 | Ôn tập cá nhân hoá / Spaced repetition | Mới | P2 |
| 7 | Quick Test hằng ngày + nhiệm vụ | Mới | P2 |

> **P1 (Sprint 1–2)**: nền tảng & UX cốt lõi · **P2**: data-driven + adaptive · **P3**: ML-light prediction.

---

## B. Phân tích hiện trạng (gap analysis)

### Đang có

- ✅ `Question` đã có `explanation`, `difficulty` (EASY/MEDIUM/HARD), `topicId`.
- ✅ `Topic` thuộc `Category` — sẵn sàng nhóm theo chủ đề.
- ✅ `ExamAttempt` + `ExamAttemptQuestion` lưu chi tiết từng câu trả lời.
- ✅ Đề có `revealCorrectAnswers`? **Cần verify** — hiện kết quả luôn show đáp án.
- ✅ Trang `/learn/results` đã có thống kê `byTopic`, `byDifficulty`, `topicsToReview`.
- ✅ User có `streakDays` (chuỗi ngày học).

### Chưa có (cần thêm)

- ❌ Mode "Ôn luyện" có feedback từng câu (hiện chỉ chạy được như đề thi).
- ❌ Highlight từ khoá pháp lý trong giải thích.
- ❌ User-generated practice / mock exam (đề tự tạo từ ngân hàng).
- ❌ Toggle "ẩn đáp án" cho đề thi.
- ❌ Theo dõi mastery level của user theo từng câu/chủ đề.
- ❌ Daily quest / quick test hằng ngày.
- ❌ Pass prediction model.

---

## C. Chi tiết từng tính năng

### 1. Ôn luyện theo chủ đề + lộ trình dễ→khó

#### 1.1 User Story

> **Là học viên**, tôi muốn chọn 1 chủ đề (ví dụ "Bảo hiểm nhân thọ"),
> hệ thống cho tôi luyện từng câu một, biết kết quả và giải thích ngay
> sau mỗi câu, với độ khó tăng dần — để tôi học hiệu quả hơn so với
> làm cả đề thi 45 phút mới biết đúng/sai.

#### 1.2 Flow

```
/learn/practice
    │
    ├── Chọn chủ đề (3 cấp: Category > Topic > Sub-topic)
    │       ↓
    ├── Chọn cấu hình:
    │   - Số câu (10/20/50)
    │   - Độ khó: Mix tự động dễ→TB→khó (mặc định) | Cố định 1 mức
    │   - Có timer? (mặc định: KHÔNG cho ôn luyện)
    │       ↓
    ├── /learn/practice/session/{id}
    │   ├── Hiển thị câu i/n
    │   ├── User chọn đáp án → "Kiểm tra"
    │   ├── ✅ HIỆN NGAY:
    │   │   - Đúng/Sai (badge xanh/đỏ)
    │   │   - Đáp án đúng (highlighted)
    │   │   - Giải thích (rich text + highlight legal terms)
    │   │   - Câu trả lời của user (so sánh)
    │   ├── Nút "Câu tiếp theo" → next
    │   └── Cuối phiên: tổng kết + gợi ý chủ đề cần ôn thêm
```

#### 1.3 Data model thay đổi

```prisma
// New model — phiên ôn luyện riêng biệt với ExamAttempt
model PracticeSession {
  id              String                @id @default(uuid()) @db.Uuid
  userId          String                @map("user_id") @db.Uuid
  mode            PracticeMode          // TOPIC | DIFFICULTY | WRONG_REVIEW | DAILY_QUEST | CUSTOM
  topicIds        String[]              @db.Uuid     // chủ đề được chọn
  difficultyMix   Json                  // { EASY: 30, MEDIUM: 50, HARD: 20 } %
  timeLimitMins   Int?                  // null = không giới hạn (mặc định)
  totalQuestions  Int
  status          AttemptStatus
  score           Decimal?              @db.Decimal(5, 2)
  startedAt       DateTime              @default(now())
  finishedAt      DateTime?
  user            User                  @relation(fields: [userId], references: [id])
  questions       PracticeSessionQuestion[]

  @@index([userId, status])
  @@map("practice_sessions")
}

model PracticeSessionQuestion {
  id            String          @id @default(uuid()) @db.Uuid
  sessionId     String          @map("session_id") @db.Uuid
  questionId    String          @map("question_id") @db.Uuid
  position      Int
  userAnswer    Json?
  isCorrect     Boolean?
  answeredAt    DateTime?
  timeSpentSec  Int?            @map("time_spent_sec")

  session       PracticeSession @relation(fields: [sessionId], references: [id], onDelete: Cascade)
  question      Question        @relation(fields: [questionId], references: [id])

  @@unique([sessionId, questionId])
  @@map("practice_session_questions")
}

enum PracticeMode {
  TOPIC
  DIFFICULTY_LADDER  // dễ → TB → khó
  WRONG_REVIEW       // chỉ câu đã làm sai trước đó
  DAILY_QUEST
  CUSTOM             // user-generated
}
```

#### 1.4 Highlight legal terms — implementation

**Approach 1** (đơn giản): admin/giáo viên đánh dấu khi soạn câu — dùng markdown `**Điều 5 BLDS 2015**` hoặc HTML span `<mark class="legal">`.
**Approach 2** (auto): chạy regex match danh sách thuật ngữ chuẩn (Điều X, Khoản Y, Điểm Z, Luật ABC, BLDS, BLHS...).

→ **Khuyến nghị**: kết hợp — admin đánh dấu manual cho câu quan trọng, regex highlight tự động khi render.

```typescript
// frontend: components/practice/ExplanationRenderer.tsx
const LEGAL_REGEX = /(\bĐiều\s+\d+\b|\bKhoản\s+\d+\b|\bĐiểm\s+[a-z]\b|\b(BLDS|BLHS|LDS|LHS)\s+\d{4}?\b)/g;

function highlight(text: string) {
  return text.replace(LEGAL_REGEX, '<mark class="legal-term">$1</mark>');
}
```

CSS: `.legal-term { background: #fef3c7; color: #92400e; padding: 1px 4px; border-radius: 3px; font-weight: 500; }`

---

### 2. Tự tạo bài luyện tập theo chủ đề (random + timer)

#### 2.1 User Story

> **Là học viên**, tôi muốn tự tạo 1 bài luyện 30 câu trong 20 phút từ chủ
> đề "Pháp lý bảo hiểm" và "Quy trình bán hàng" — để rèn luyện đúng phần
> tôi yếu.

#### 2.2 Flow

```
/learn/practice/create
    ├── Form:
    │   - Chủ đề (multi-select, max 5)
    │   - Số câu (5–100)
    │   - Phân bổ độ khó (slider: % EASY/MEDIUM/HARD)
    │   - Timer? (toggle + nhập phút)
    │   - Hiển thị đáp án ngay từng câu (mặc định: BẬT)
    │       ↓
    ├── Generate random từ ngân hàng câu hỏi (filter theo dept của user)
    │       ↓
    └── Bắt đầu PracticeSession (mode=CUSTOM)
```

Re-use `PracticeSession` (mode=CUSTOM). Chỉ cần endpoint mới:

```
POST /practice/sessions/create-custom
Body: { topicIds, totalQuestions, difficultyMix, timeLimitMins, revealAnswers }
→ Returns: { sessionId }
```

---

### 3. Học viên tự tạo đề thi thử từ ngân hàng câu hỏi

#### 3.1 User Story

> **Là học viên**, tôi muốn lưu 1 đề thi tự tạo và làm đi làm lại / chia
> sẻ với bạn cùng lớp — không chỉ là 1 phiên dùng 1 lần.

#### 3.2 Khác gì với #2?

| Khía cạnh | #2 Practice tự tạo | #3 Mock exam tự tạo |
|---|---|---|
| Lưu trữ | 1 phiên, dùng xong là xong | Lưu vĩnh viễn, có ID |
| Làm lại | Phải tạo lại | Click "Làm lại" → lượt mới |
| Chia sẻ | Không | Có thể share link với bạn cùng dept |
| Hiển thị | Trong "Lịch sử" | Trong "Đề của tôi" + "Danh sách đề" |

#### 3.3 Data model

Re-use `Exam` model với:
- `createdByUserId` (đã có hoặc thêm)
- `visibility` enum: `PRIVATE` (chỉ creator) | `DEPARTMENT` (cùng dept) | `PUBLIC`
- `type = 'USER_CUSTOM'` (thêm vào enum ExamType)
- Không cần publish workflow — auto status=PUBLISHED khi user tạo xong.

```prisma
enum ExamType {
  PRACTICE
  MOCK
  CONTEST
  USER_CUSTOM     // ← mới
}

enum ExamVisibility {
  PRIVATE
  DEPARTMENT
  PUBLIC
}

model Exam {
  // ... fields hiện có
  createdByUserId String?         @map("created_by_user_id") @db.Uuid
  visibility      ExamVisibility  @default(PRIVATE)
  // ... 
}
```

#### 3.4 UI

- Trang mới `/learn/my-exams` — list đề tự tạo
- Trang `/learn/exams/create` — wizard 3 bước:
  1. Tên + mô tả
  2. Chọn câu hỏi (browse ngân hàng + filter)
  3. Cấu hình (timer, reveal answers, max attempts)

---

### 4. Đề thi tuỳ chọn "ẩn đáp án sau khi nộp"

#### 4.1 Vấn đề

Hiện sau khi nộp, học viên luôn thấy đáp án đúng → không thể tổ chức
thi thật mà giấu đáp án (chống share đáp án ra ngoài).

#### 4.2 Giải pháp

Thêm field `revealAnswersAfterSubmit` vào `Exam`:

```prisma
model Exam {
  // ...
  revealAnswersAfterSubmit Boolean @default(true) @map("reveal_answers_after_submit")
  revealAnswersAt          DateTime?  @map("reveal_answers_at")  // null=never
  // ...
}
```

**3 chế độ**:
- `true` (mặc định): hiện đáp án ngay sau nộp
- `false` + `revealAnswersAt = null`: KHÔNG BAO GIỜ hiện đáp án
- `false` + `revealAnswersAt` set: hiện sau thời điểm cụ thể (vd sau khi cuộc thi kết thúc)

UI Result page:
- Khi `revealAnswers = false`: chỉ hiện điểm + đúng/sai từng câu, KHÔNG hiện `correctAnswer` + KHÔNG hiện `explanation`.

---

### 5. Pass Prediction (dự đoán đỗ)

#### 5.1 User Story

> **Là học viên đang ôn cho kỳ thi chứng chỉ Đại lý Bảo hiểm**, tôi muốn
> biết "với tốc độ và độ chính xác hiện tại, khả năng tôi đỗ thi thật là
> bao nhiêu %?" — để biết cần ôn thêm hay đã sẵn sàng.

#### 5.2 Algorithm v1 (rule-based, không cần ML)

```
score = 0.4 × accuracy_30d
      + 0.2 × consistency_30d   // số ngày học liên tục
      + 0.2 × topic_coverage    // % chủ đề đã chạm tới ≥ 5 câu
      + 0.2 × hard_question_acc // accuracy trên câu HARD
```

Mapping `score` → xác suất đỗ:
- ≥ 0.85 → 90% (rất khả quan)
- 0.70–0.84 → 70%
- 0.55–0.69 → 50% (cần ôn thêm)
- < 0.55 → 30% (chưa sẵn sàng)

**Cảnh báo**: hiển thị kèm disclaimer "Dự đoán tham khảo, kết quả thật phụ thuộc nhiều yếu tố."

#### 5.3 UI

- Card trên trang `/learn/results`:
  ```
  🎯 Dự đoán đỗ — Chứng chỉ Đại lý Bảo hiểm
  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Khả năng: 72% (Khá)
  
  Điểm mạnh:
  ✓ Pháp lý cơ bản (87% accuracy)
  ✓ Sản phẩm bảo hiểm nhân thọ (82%)
  
  Cần cải thiện:
  ⚠ Tính phí bảo hiểm (45%) — luyện thêm 15 câu
  ⚠ Quy trình bồi thường (53%)
  
  Đã ôn luyện 12/14 chủ đề · Chuỗi 5 ngày liên tiếp
  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  ```

#### 5.4 Future v2 (ML)

Khi có đủ data (>1000 lượt thi thật + thi thử của cùng người):
- Train logistic regression: features = [accuracy, time_spent, topic_coverage, recent_trend, exam_difficulty_avg]
- Output: P(đỗ | features)
- Service riêng `prediction-service` (FastAPI) hoặc embed trong NestJS với `tfjs-node`

---

### 6. Ôn tập cá nhân hoá (Adaptive / Spaced Repetition)

#### 6.1 User Story

> **Là học viên**, câu nào tôi làm sai, hệ thống nên cho tôi gặp lại
> sau 1 ngày, 3 ngày, 7 ngày — đến khi tôi đúng 3 lần liên tiếp thì
> "thuộc rồi", chuyển sang câu khác.

#### 6.2 Algorithm: SM-2 simplified

Mỗi user × question lưu state:

```prisma
model UserQuestionMastery {
  id              String    @id @default(uuid()) @db.Uuid
  userId          String    @db.Uuid
  questionId      String    @db.Uuid
  ease            Decimal   @default(2.5)   // SM-2 ease factor
  interval        Int       @default(1)     // ngày tới lần ôn tiếp theo
  reps            Int       @default(0)     // số lần đã ôn
  consecutiveCorrect Int    @default(0)
  nextReviewAt    DateTime?
  lastReviewAt    DateTime?
  masteryLevel    Int       @default(0)     // 0: mới, 1: học, 2: đang nhớ, 3: thuộc

  user            User      @relation(fields: [userId], references: [id])
  question        Question  @relation(fields: [questionId], references: [id])

  @@unique([userId, questionId])
  @@index([userId, nextReviewAt])
}
```

Logic update sau mỗi câu trả lời:

```
if correct:
  consecutiveCorrect += 1
  if consecutiveCorrect >= 3: masteryLevel = 3 (thuộc, ngừng ôn)
  interval = max(1, interval × ease)
  ease = ease + 0.1 (max 2.7)
else:
  consecutiveCorrect = 0
  interval = 1 (review lại ngay ngày mai)
  ease = max(1.3, ease - 0.2)
  masteryLevel = max(1, masteryLevel - 1)

nextReviewAt = now + interval days
```

#### 6.3 UI: "Ôn lại câu sai"

- New page `/learn/practice/review-wrong`:
  - "Bạn có 23 câu cần ôn hôm nay" (= count nextReviewAt ≤ now)
  - Vào → PracticeSession mode=WRONG_REVIEW
  - Hệ thống ưu tiên câu masteryLevel thấp + nextReviewAt gần nhất

---

### 7. Quick Test hằng ngày + Daily Quest

#### 7.1 User Story

> **Là học viên**, tôi muốn 1 nhiệm vụ "5 câu trong 90 giây" mỗi ngày
> để duy trì thói quen — và được +50 XP nếu hoàn thành.

#### 7.2 Cơ chế

- **Nhiệm vụ hàng ngày** (reset 0h mỗi ngày):
  - 🎯 Quick Test: 5 câu / 90 giây / random từ chủ đề user yếu nhất → +50 XP
  - 📚 Ôn 10 câu bất kỳ → +30 XP
  - ⚡ Ôn 1 chủ đề mới chưa từng làm → +40 XP
  - 🔥 Duy trì streak (làm ít nhất 1 phiên hôm nay) → +20 XP

- **Streak**:
  - Đã có `User.streakDays` — extend logic update khi user làm ít nhất 1 phiên/ngày.
  - Mất streak nếu bỏ qua 1 ngày (trừ 1 "freeze ticket" miễn phí mỗi tháng — feature future).

- **Achievements / huy hiệu** (future):
  - 🏅 "Người siêng năng": streak 7 ngày
  - 🏅 "Cao thủ": 100 câu HARD đúng

#### 7.3 Data model

```prisma
model DailyQuest {
  id          String          @id @default(uuid()) @db.Uuid
  userId      String          @db.Uuid
  questDate   DateTime        @db.Date    // ngày của quest này
  questType   DailyQuestType  // QUICK_TEST | PRACTICE_10 | NEW_TOPIC | STREAK_KEEP
  targetValue Int             // số câu cần đạt
  currentValue Int            @default(0)
  completedAt DateTime?
  rewardXp    Int

  user User @relation(fields: [userId], references: [id])

  @@unique([userId, questDate, questType])
  @@map("daily_quests")
}

enum DailyQuestType {
  QUICK_TEST
  PRACTICE_10
  NEW_TOPIC
  STREAK_KEEP
}
```

#### 7.4 UI

- Widget trên `/learn` (trang chủ):
  ```
  🎯 Nhiệm vụ hôm nay — 27/04
  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  ✅ Quick Test 5 câu (đã làm) +50 XP
  ⏳ Ôn 10 câu (3/10) +30 XP
  ⏳ Khám phá chủ đề mới +40 XP
  🔥 Streak: 5 ngày liên tiếp
  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  ```

- Trang riêng `/learn/daily-quest` chi tiết hơn.

---

## D. DB schema thay đổi (tổng hợp)

### Models mới

| Model | Mục đích |
|-------|----------|
| `PracticeSession` | Phiên ôn luyện (khác ExamAttempt) |
| `PracticeSessionQuestion` | Chi tiết từng câu trong phiên |
| `UserQuestionMastery` | SM-2 spaced repetition state |
| `DailyQuest` | Nhiệm vụ hàng ngày |

### Models cập nhật

| Model | Thêm field | Lý do |
|-------|-----------|-------|
| `Question` | `legalTermsHighlights Json?` | Lưu danh sách thuật ngữ pháp lý đã đánh dấu |
| `Exam` | `revealAnswersAfterSubmit Boolean` | Toggle ẩn đáp án |
| `Exam` | `revealAnswersAt DateTime?` | Hẹn giờ hiện đáp án |
| `Exam` | `createdByUserId String?` | User tự tạo đề |
| `Exam` | `visibility Enum` | PRIVATE/DEPARTMENT/PUBLIC |
| `User` | (đã có streakDays) | – |

### Enums mới

- `PracticeMode`: TOPIC, DIFFICULTY_LADDER, WRONG_REVIEW, DAILY_QUEST, CUSTOM
- `ExamType`: thêm USER_CUSTOM
- `ExamVisibility`: PRIVATE, DEPARTMENT, PUBLIC
- `DailyQuestType`: QUICK_TEST, PRACTICE_10, NEW_TOPIC, STREAK_KEEP

---

## E. API endpoints mới

### Practice

| Method | Path | Mô tả |
|--------|------|-------|
| POST | `/practice/sessions/by-topic` | Tạo phiên theo chủ đề (mode=TOPIC) |
| POST | `/practice/sessions/custom` | Tạo phiên tuỳ biến (mode=CUSTOM) |
| POST | `/practice/sessions/wrong-review` | Phiên ôn câu sai (mode=WRONG_REVIEW) |
| GET | `/practice/sessions/:id` | Chi tiết phiên (gồm câu hiện tại + state) |
| POST | `/practice/sessions/:id/answer` | Nộp đáp án 1 câu, trả về kết quả + giải thích |
| POST | `/practice/sessions/:id/finish` | Kết thúc phiên |
| GET | `/practice/wrong-review/count` | Số câu cần ôn lại hôm nay |

### User-generated exams

| Method | Path | Mô tả |
|--------|------|-------|
| POST | `/exams/user-custom` | Tạo đề tự custom |
| GET | `/exams/my-created` | Đề user đã tạo |
| PATCH | `/exams/:id/visibility` | Đổi visibility |

### Pass prediction

| Method | Path | Mô tả |
|--------|------|-------|
| GET | `/predictions/pass-probability?targetExamId=...` | Dự đoán đỗ |

### Daily quest

| Method | Path | Mô tả |
|--------|------|-------|
| GET | `/daily-quests/today` | Quest hôm nay (auto-generate nếu chưa có) |
| POST | `/daily-quests/:id/check-progress` | Cron hoặc trigger sau mỗi practice |

---

## F. UI / Trang mới

| URL | Mục đích |
|-----|----------|
| `/learn/practice` (revamp) | Hub ôn luyện: theo chủ đề, custom, ôn câu sai, daily quest |
| `/learn/practice/topic/[topicId]` | Setup phiên theo 1 chủ đề |
| `/learn/practice/create` | Form tự tạo phiên |
| `/learn/practice/session/[id]` | Làm bài (per-question reveal) |
| `/learn/practice/review-wrong` | Phiên ôn câu sai (SM-2) |
| `/learn/daily-quest` | Daily quest detail |
| `/learn/exams/create` | Wizard tạo đề thi tự custom |
| `/learn/my-exams` | List đề user đã tạo |

---

## G. Phân chia phase implementation

### Phase 1 — Foundation (Sprint 1–2, 2 tuần)

**Mục tiêu**: tách Practice khỏi Exam; immediate feedback; toggle ẩn đáp án.

- [ ] Migration: thêm `PracticeSession`, `PracticeSessionQuestion`
- [ ] Backend: `PracticeService` + 4 endpoints (by-topic, by-id, answer, finish)
- [ ] Frontend: revamp `/learn/practice` thành hub
- [ ] Frontend: page `/learn/practice/session/[id]` với immediate feedback
- [ ] Frontend: legal terms regex highlighter
- [ ] Migration: thêm `Exam.revealAnswersAfterSubmit`
- [ ] Backend: filter `correctAnswer` + `explanation` khi `revealAnswers=false`
- [ ] CMS: toggle "Ẩn đáp án sau khi nộp" ở Exam config
- [ ] Frontend: result page tôn trọng flag

**Acceptance**:
- AC-001: Học viên chọn chủ đề → làm 10 câu → mỗi câu sau khi chọn đáp án thấy ngay đúng/sai + giải thích.
- AC-002: Đề thi có toggle "Ẩn đáp án" → sau khi nộp KHÔNG thấy `correctAnswer`.

### Phase 2 — Personalization (Sprint 3–5, 3 tuần)

**Mục tiêu**: adaptive learning + daily quest.

- [ ] Migration: `UserQuestionMastery`, `DailyQuest`
- [ ] Backend: SM-2 logic update sau mỗi câu trong PracticeSession
- [ ] Backend: endpoint `/practice/wrong-review/count`
- [ ] Backend: cron job tạo daily quest mỗi đêm
- [ ] Frontend: page `/learn/practice/review-wrong`
- [ ] Frontend: widget "Nhiệm vụ hôm nay" trên `/learn`
- [ ] Frontend: page `/learn/daily-quest` đầy đủ
- [ ] Frontend: form tự tạo phiên `/learn/practice/create`

**Acceptance**:
- AC-003: User làm sai câu X → ngày mai vào "Ôn câu sai" thấy câu X.
- AC-004: Mỗi ngày có 4 quest, hoàn thành đủ → +140 XP.
- AC-005: User tạo phiên 30 câu, 3 chủ đề, timer 20 phút → chạy được.

### Phase 3 — Pass Prediction & User-Created Exams (Sprint 6–8, 3 tuần)

**Mục tiêu**: nâng cao UX + dự đoán.

- [ ] Migration: `Exam.createdByUserId`, `visibility`, `ExamType.USER_CUSTOM`
- [ ] Backend: endpoint tạo đề user-custom
- [ ] Frontend: wizard `/learn/exams/create`
- [ ] Frontend: page `/learn/my-exams`
- [ ] Backend: pass-prediction service (rule-based v1)
- [ ] Frontend: card dự đoán trên `/learn/results`

**Acceptance**:
- AC-006: User tạo đề riêng từ ngân hàng → làm + làm lại được.
- AC-007: Dự đoán hiển thị % với breakdown 4 yếu tố.

---

## H. Effort estimate

| Phase | Backend (giờ) | Frontend (giờ) | DB/Migration | Total |
|-------|--------------|---------------|-------------|-------|
| P1 | 32 | 40 | 4 | **76h ≈ 2 tuần dev** |
| P2 | 40 | 48 | 6 | **94h ≈ 2.5 tuần** |
| P3 | 28 | 36 | 4 | **68h ≈ 1.5 tuần** |
| **Tổng** | 100 | 124 | 14 | **238h ≈ 6 tuần dev** |

---

## I. Risks & mitigation

| Risk | Mức độ | Mitigation |
|------|--------|-----------|
| SM-2 algorithm phức tạp, debug khó | Medium | Bắt đầu version đơn giản (interval = 1, 3, 7 ngày — không cần ease factor). Iterate. |
| Pass prediction sai lệch → mất uy tín | High | Hiển thị disclaimer rõ. Khuyến nghị dùng nội bộ trước khi public. |
| User-created exams làm DB phình to | Low-Medium | Limit 50 đề / user. Cron dọn đề private không động > 6 tháng. |
| Daily quest trùng lặp nhàm chán | Medium | Random hoá chủ đề + xen kẽ quest type. |
| Highlight legal terms regex sai | Low | Cho admin tự override bằng markdown markup. |

---

## J. Open questions cần user confirm

1. **Lộ trình "dễ → khó" trong ôn luyện**: tự động (algorithm chia 30/50/20%) hay học viên chọn?
Vừa tự động, vừa cho học viên chọn.
2. **Đề user tự tạo có hiển thị BXH không?** Nếu có thì BXH theo `examId` có ý nghĩa với đề private?
Không, đây chỉ dùng để cá nhân hoá.
3. **Pass prediction targeting**: chỉ áp dụng cho 1 cuộc thi cụ thể (user chọn) hay tổng quát theo dept?
Tổng quát
4. **Daily quest reset time**: 0h theo timezone server (Asia/Ho_Chi_Minh) hay cá nhân hoá theo user?
Cá nhân hoá theo múi giờ của User chọn. Mặc định hệ thống là Asia/HO_CHI_MINH
5. **Gamification scope**: chỉ XP + streak, hay thêm huy hiệu, level, leaderboard riêng cho daily quest?
Tất cả
6. **Mobile-first hay desktop-first** cho practice session UI?
Desktop first
---

## K. Tài liệu liên quan (sẽ cập nhật sau khi implement)

- `docs/user-guide/hoc-vien/02-on-luyen-thi-thu.md` — cập nhật flow mới
- `docs/user-guide/hoc-vien/05-ket-qua-va-lich-su.md` — thêm pass prediction
- New: `docs/user-guide/hoc-vien/07-daily-quest.md`
- New: `docs/user-guide/hoc-vien/08-on-tap-ca-nhan-hoa.md`

---

*Phiên bản roadmap: v1.0 — chờ user review & approve trước khi implement*
