# Kế hoạch Implement — Nâng cấp SQUIZ: Level · Placement Test · AI sinh câu hỏi

> Rà soát từ "Implementation Plan - Meeting Note (SQUIZ - 13/08)" và **đối chiếu trực tiếp với code thật**
> (`backend/prisma/schema.prisma` 49 models, `src/exams/exam-composition.service.ts`, `src/ai-grading/*`,
> CMS + Website). Mọi file path / tên hàm / số dòng trong tài liệu này đã xác minh trong source.

---

## A. Kết quả rà soát — meeting note đúng/sai chỗ nào so với code thật

| # | Meeting note nói | Code thật | Ảnh hưởng tới plan |
|---|---|---|---|
| A1 | "Question gắn thẳng vào Môn học; Danh mục/Môn học code cứng 2 tầng" | **Sai.** Đã có 3 tầng `Category → Subject (bảng `topics`) → Chapter`; `Question.chapterId` **NOT NULL** — câu hỏi đã gắn vào **lá cây**. Không có `subjectId`/`topicId` trên Question (đã drop ở Phase 5b) | Mục 2.6 của note **nhẹ đi rất nhiều**: "Loại hình" ánh xạ tự nhiên vào **Chapter**. Không cần đập Category/Subject xây `TaxonomyNode` (xem Quyết định D1) |
| A2 | "Shuffle đáp án A/B/C/D chưa xác nhận — cần dev check code" | **Đã có, chạy runtime**: `buildOptionOrder()` (`exam-attempts.service.ts:60`), gate theo `Question.shuffleOptions` (default `true`), hoán vị lưu per-attempt vào `ExamAttemptQuestion.optionOrder`; FE áp tại `applyOptionOrder()` (`learn/attempt/[attemptId]/page.tsx:123`) | Xoá khỏi backlog — không việc gì phải làm |
| A3 | "Vòng đời câu hỏi = Nháp/Đã duyệt" | Đầy đủ hơn: `QuestionLifecycleState = DRAFT / IN_REVIEW / APPROVED / RETIRED` + `GovernanceService` có sẵn `submitQuestionForReview / approveQuestion / rejectQuestion / listQuestionsAwaitingReview` + endpoints (`questions.controller.ts`, quyền `questions:review`) | Hàng đợi duyệt câu AI (mục 7 note) **tái dùng ~90%** — chỉ thêm trường `origin` để lọc |
| A4 | "Pass Mark chưa thấy field nào" | **Đúng.** Không có `passMark` ở đâu; hơn nữa `ExamAttempt` chỉ có `totalScore`, **không có maxScore/scorePercent** → muốn so % phải tự tính `totalScore / Σ ExamAttemptQuestion.points` | Phase 3 phải thêm bước tính % chuẩn hoá (có precedent: `PracticeSession.scorePercent`) |
| A5 | "Bug granularity gán đề ở cấp Course" | **Đúng.** `ExamCourse(examId, courseId)`; check duy nhất `userCanAccessExamByCourses()` (`common/utils/exam-access.util.ts`), enforce tại `ExamAttemptsService.start()` dòng 1190 + 5 call-site listing | Phase 2 đúng hướng; danh sách call-site phải sửa đã chốt bên dưới |
| A6 | "Quick Test là pattern tái dùng cho Placement" | Đúng nhưng có bẫy: Quick Test bốc câu **không lọc `lifecycleState: APPROVED`** (chỉ engine đề thi lọc) | Placement dùng engine **đề thi** (ExamSection random) chứ không dùng đường PracticeSession → tự động có lọc APPROVED |
| A7 | "Hạ tầng AI đa provider tái dùng được" | Đúng: `AiGradingService` có 4 caller (`callAnthropic/callOpenAI/callGoogle/callGemma`) + `throwProviderError` + SSRF guard. **Nhưng** `parseJsonResponse` đang hardcode shape `{score, comment}` | Phase 5 cần refactor nhỏ: tách hàm `completeJson()` generic trước khi viết generator |
| A8 | "Course → Class, Level chỉ là tên gọi của Lớp" | Đúng. `Course` chỉ có `id/name/description`; `Class.status` là string thô; user gắn qua `User.courseId` + `User.classId` + `ClassMember` | Phase 1 thêm trục Level không đụng Class (2 cấu hình song song, đúng đề xuất note) |
| A9 | *(note không nhắc)* | Nhánh route/label vẫn dùng tên cũ: field CMS là `topicId` (≡ subjectId, comment CQ-8), bảng DB vẫn tên `topics`, cột `random_topic_id`… | Plan giữ nguyên quy ước "logical rename, physical name frozen" — KHÔNG rename bảng trong đợt này |
| A10 | *(note không nhắc)* | `ExamType` hiện: `PRACTICE / MOCK / CONTEST / USER_CUSTOM`; CMS cố ý ẩn `CONTEST` khỏi options (`dashboard-labels.ts:101`) | Thêm `LEVEL_ASSESSMENT` là migration enum nhỏ + thêm nhãn VI |

**Kết luận rà soát:** khung 5 phase của meeting note đúng hướng, nhưng (1) hạng mục nặng nhất — TaxonomyNode — nên **hạ cấp thành relabel + lộ trình mở rộng**, (2) placement nên chạy trên **engine đề thi** thay vì nhân bản Quick Test, (3) cần bổ sung các bảng mà note chưa gọi tên: `UserCourseLevel`, `CourseLevelBand`, `UserCourseLevelHistory`, `ExamLevelScope`.

---

## B. Các quyết định cần chốt trước khi code (Decision Gate)

| ID | Câu hỏi | Khuyến nghị |
|---|---|---|
| **D1** | Có thật sự cần cây phân cấp *không giới hạn tầng* ngay bây giờ? Ví dụ khách chỉ có đúng 3 tầng (Bảo hiểm → Nghiệp vụ → Loại hình) | **Dùng 3 tầng sẵn có** (Category=Danh mục, Subject=Nghiệp vụ, Chapter=Loại hình) + đổi nhãn hiển thị. Nếu sau này cần tầng 4: thêm `Chapter.parentId` self-ref — migration nhỏ, không phá gì. Tiết kiệm ~2 tuần so với TaxonomyNode rewrite, tránh đụng bảng lõi Question |
| **D2** | Deployment bảo hiểm là **instance riêng** hay dùng chung nền tảng đa khối? | Nếu instance riêng (khả năng cao): nhãn "Nghiệp vụ/Loại hình" cấu hình **tĩnh qua SystemSetting** (category `taxonomy`), không cần label-theo-node động |
| **D3** | Đánh giá định kỳ: lên/xuống **đúng 1 bậc** mỗi đợt, hay nhảy thẳng tới level theo điểm? | **±1 bậc về phía resultLevel** (đúng chữ "lên 1 Level / xuống 1 Level" trong note; tránh sốc trải nghiệm khi 1 bài thi tệ kéo tụt 3 bậc). Lần đầu (placement) thì gán thẳng resultLevel |
| **D4** | Placement test **bắt buộc** trước khi vào khoá, hay khuyến khích (banner)? | Khuyến khích + banner nổi bật; cho phép HR bật cờ "bắt buộc" per-course sau |
| **D5** | Xuống level có khoá nội dung level cao hơn không? | Chốt với khách trước Phase 3 (note đã nêu — nghiệp vụ nhạy cảm) |
| **D6** | Bỏ "Lớp" cho khối bảo hiểm? | Giữ model Class nguyên vẹn, **ẩn UI theo cờ trên Course** (`Course.progressionMode`) — đúng khuyến nghị an toàn của note |

---

## C. Kế hoạch theo Phase

> Ước lượng theo dev-day (1 dev quen codebase). Tổng: **~19–26 ngày** 1 dev; 2 dev song song còn **~3 tuần**.
> Mỗi phase kết thúc bằng checklist verify — phase sau chỉ bắt đầu khi phase trước xanh.

### Phase 1 — Trục Level (nền tảng, mọi thứ phụ thuộc) — ~5–6 ngày

**1a. Schema (migration `add_level_axis`)**

```prisma
model Level {                        // bảng level toàn hệ (per instance), KHÔNG enum cứng
  id          String  @id @default(uuid()) @db.Uuid
  code        String  @unique @db.VarChar(32)    // "L1".."L5"
  name        String  @db.VarChar(120)           // "Beginner"…
  orderIndex  Int     @unique                    // 1..n, quyết định lên/xuống
  description String?
  isActive    Boolean @default(true)
}
// Question: + levelId String? @map("level_id") @db.Uuid  (FK SetNull, @@index)
// ExamSection: + randomLevelId String? @map("random_level_id") @db.Uuid (filter bốc câu)
// Course: + progressionMode String @default("CLASS") @db.VarChar(16)  // "CLASS" | "LEVEL" (D6)
```

Seed 5 level mặc định trong `prisma/seed-runner.cjs`.

**1b. Backend**

| Việc | File | Chi tiết |
|---|---|---|
| Module `levels` CRUD | `src/levels/*` (mới) | GET public + CRUD `settings:write`; pattern copy từ module chapters |
| Question nhận `levelId` | `src/questions/questions.service.ts` (`create` ~457, `update`), DTOs | Validate FK; thêm filter `levelId` vào `findAll` + `pickerSearch` (dòng 331) |
| Engine bốc câu lọc Level | `src/exams/exam-composition.service.ts` | Thêm `randomLevelId` vào where builder (dòng 502–544, cả nhánh `sampleTopicByMix` 662); `validateSectionConfig` (94); pool check `checkTopicPool`/`checkChapterPool` cảnh báo khi lọc level làm pool mỏng (tái dùng `POOL_DEPTH_WARN_RATIO`) |
| DTO section | `src/exams/dto/section-mode-config.dto.ts` | + `randomLevelId?: string` (cả create/update section DTO) |

**1c. Taxonomy relabel (thay thế TaxonomyNode — theo D1/D2)**

- SystemSetting category `taxonomy`: `{ tier1Label, tier2Label, tier3Label, questionLevelLabel }` (mặc định "Danh mục/Môn học/Chương/Level"). API đã có sẵn `GET/PATCH /settings/system/:category` — **không cần backend mới**.
- CMS đọc label: `components/DashboardShell.tsx` dòng 98–115 (sidebar "① Lĩnh vực/② Môn học") + breadcrumb 442–443; các label trong `app/dashboard/questions/page.tsx` (filter bar 1685–1825, form "Bước 1 — Phân loại" 2325).
- Website: các chỗ hiển thị `category.name`/nhãn "Môn học" ở `learn/topics/page.tsx`, `learn/practice/*` — chỉ đổi nhãn tĩnh nếu instance riêng (D2).

**1d. CMS UI**

| Việc | File |
|---|---|
| Filter "Level" + cột Level trong Ngân hàng câu hỏi | `frontend/cms/app/dashboard/questions/page.tsx` (filter bar ~1786; form Bước 1 ~2393 cạnh `difficulty`) |
| Trang quản lý Level | `frontend/cms/app/dashboard/levels/page.tsx` (mới, clone categories/page.tsx) |
| Section editor: select "Level (lọc, tuỳ chọn)" cho RANDOM_SUBJECT (4346–4418) + RANDOM_CHAPTER (4427) + picker filters (2768) | `frontend/cms/app/dashboard/exams/[id]/page.tsx`; state `SectionModeFormState` (1499) + `buildSectionPayload` (1539) |

**Verify Phase 1**
- [ ] Migration chạy trên bản sao DB prod (`prisma migrate diff` review trước)
- [ ] Tạo câu hỏi có level → filter theo level ra đúng
- [ ] Section RANDOM_SUBJECT + level → start attempt (cả preview) chỉ bốc câu đúng level, APPROVED
- [ ] Đề cũ (section không set level) hành vi y nguyên — regression test start attempt
- [ ] `npx tsc --noEmit` sạch cả backend + cms

---

### Phase 2 — Gán đề theo Level + gán level học viên — ~3–4 ngày

**Schema (migration `exam_level_scope`)**

```prisma
model ExamLevelScope {               // rỗng = mọi level (giữ hành vi cũ làm mặc định)
  examId  String @db.Uuid
  levelId String @db.Uuid
  @@id([examId, levelId])
}
model UserCourseLevel {              // level hiện tại của học viên trong khoá
  userId        String   @db.Uuid
  courseId      String   @db.Uuid
  levelId       String   @db.Uuid
  updatedAt     DateTime @updatedAt
  @@id([userId, courseId])
}
// ExamAttempt: + levelIdAtAttempt String? (snapshot — precedent: courseIdAtAttempt)
```

**Backend**

| Việc | File / vị trí |
|---|---|
| Mở rộng access check: `userCanAccessExam(userCourseId, userLevelId, examCourses, examLevels)` | `src/common/utils/exam-access.util.ts` |
| Enforce khi start attempt (message VI riêng cho sai level) + snapshot `levelIdAtAttempt` | `src/exam-attempts/exam-attempts.service.ts` — check tại 1190 (trong `if (!isPreview)`), snapshot cạnh 1274 |
| 5 call-site listing dùng chung predicate | `src/exams/exams.service.ts` 144–148, 467–471, 558–562, 636; `src/practice-sessions/practice-browse.service.ts` 744–748 |
| Ghi scope khi update exam (pattern deleteMany+createMany như examCourse 894–896) | `src/exams/exams.service.ts` |
| Endpoint HR gán level tay: `PUT /courses/:id/members/:userId/level` | `src/courses/*` |

**CMS** — tab "Phạm vi khoá học & lượt thi" (`exams/[id]/page.tsx` 3295–3540): dưới `courseIds` (3350) thêm `levelIds` multi-select "Level được phép thi — không chọn = mọi Level"; load/submit theo pattern `courseIds` (2364 / 2573). Trang course members: cột + action "Gán Level".

**Verify Phase 2**
- [ ] Khoá có 3 level, đề gán level 2 → user level 1 không thấy/không start được; user level 2 OK; preview TEACHER bypass như cũ
- [ ] Đề không gán level → mọi level thấy (regression khối ngoại ngữ)
- [ ] Attempt lưu `levelIdAtAttempt` đúng

---

### Phase 3 — "Đề kiểm tra Level" 2 chiều (engine chung với Placement) — ~4–5 ngày

**Schema (migration `level_assessment`)**

```prisma
// ExamType: + LEVEL_ASSESSMENT
model CourseLevelBand {              // thang điểm % → level, cấu hình 1 lần/khoá
  id         String  @id @default(uuid()) @db.Uuid
  courseId   String  @db.Uuid
  levelId    String  @db.Uuid
  minPercent Decimal @db.Decimal(5,2)   // band = [minPercent của level này, minPercent của level trên)
  @@unique([courseId, levelId])
}
model UserCourseLevelHistory {       // audit — HR bảo hiểm cần truy vết lên/xuống
  id String @id @default(uuid()) @db.Uuid
  userId String; courseId String; attemptId String?
  fromLevelId String?; toLevelId String
  changeType String @db.VarChar(16)     // PLACEMENT | PROMOTE | DEMOTE | KEEP | MANUAL
  createdAt DateTime @default(now())
}
```

**Backend — `src/level-assessment/level-assessment.service.ts` (mới)**

- `applyResult(attemptId)`:
  1. Load attempt + exam; chỉ chạy khi `exam.type === LEVEL_ASSESSMENT` và `status === COMPLETED` và `!isPreview`.
  2. `percent = totalScore / Σ(ExamAttemptQuestion.points) × 100` (chuẩn hoá — A4).
  3. `resultLevel` = band cao nhất có `minPercent ≤ percent` (theo `CourseLevelBand` của `courseIdAtAttempt`).
  4. Chưa có `UserCourseLevel` → gán thẳng (`PLACEMENT`). Đã có → dịch **±1 `orderIndex`** về phía resultLevel (`PROMOTE`/`DEMOTE`/`KEEP`) — theo D3.
  5. Ghi `UserCourseLevelHistory`. Idempotent theo `attemptId` (1 attempt chỉ apply 1 lần).
- **Hook ở cả 2 đường finalize** (đề có essay sẽ đi vòng PENDING_GRADING):
  - Auto-finalize sau submit: trong `tryAiAutoGradeWithStats` / nơi set `COMPLETED` (`exam-attempts.service.ts:1603+`)
  - Sau khi giáo viên chấm xong (`gradeAttempt` path set COMPLETED)
  - Lưu ý: `LEVEL_ASSESSMENT` phải nằm nhóm auto-finalize giống PRACTICE nếu không có essay.
- Validate publish: đề `LEVEL_ASSESSMENT` bắt buộc có ≥1 `examCourses` **và** khoá đó đã cấu hình đủ band (chặn tại `validateExamForPublish`, `exam-composition.service.ts:264`).

**CMS**

| Việc | File |
|---|---|
| "Loại đề" thêm `LEVEL_ASSESSMENT` ("Kiểm tra Level") + màu/desc | `frontend/cms/lib/dashboard-labels.ts` (EXAM_TYPE_VI ~101, `examTypeSelectableOptions`) — modal tạo đề dùng chung (`exams/page.tsx` 783–813) |
| Tab **"Level"** thứ 4 trong chi tiết khoá: bảng band % → level + danh sách level học viên + lịch sử lên/xuống | `frontend/cms/app/dashboard/courses/[id]/page.tsx` — chèn vào `items` của Tabs (dòng 501, sau `'content'`) |

**Verify Phase 3**
- [ ] Cấu hình band 0–40→L1, 41–60→L2… ; publish đề LEVEL_ASSESSMENT thiếu band → bị chặn với message rõ
- [ ] User mới thi 55% → gán L2 (PLACEMENT); user L2 thi 90% → lên L3 (PROMOTE); thi 10% → xuống L1 (DEMOTE); thi lại cùng attempt không apply đôi
- [ ] Đề có essay: level chỉ đổi **sau khi chấm xong**, không đổi lúc submit

---

### Phase 4 — Placement Test UX (trên nền Phase 3) — ~3 ngày

Placement = **đề `LEVEL_ASSESSMENT` đầu tiên của học viên trong khoá** — không xây engine riêng. Đề placement do HR soạn bằng section editor sẵn có: mỗi section = `RANDOM_SUBJECT` + `randomLevelId` một level → tự trải đều câu theo level (tái dùng 100% engine Phase 1, có lọc APPROVED — tránh bẫy A6).

**Backend** — `GET /placement/status?courseId=` (mới, mỏng): trả `{ hasLevel, currentLevel, openAssessmentExams[] }` (lọc đề `LEVEL_ASSESSMENT` PUBLISHED trong scope course của user).

**Website**

| Việc | File / vị trí |
|---|---|
| Trang mời làm placement (ngoài LearnShell — tránh redirect loop, cùng lý do `onboarding/layout.tsx` tách riêng) | `frontend/website/app/onboarding/placement/page.tsx` (mới); route đã được middleware bảo vệ (`middleware.ts:18`) |
| Banner "Làm bài xếp level" ở learn home | `app/learn/page.tsx` — div `span 12` cạnh `MyClassStrip` (838–841) hoặc thêm state vào `components/learn/home/TodayHero.tsx` (đã là state machine) |
| Màn kết quả: hiển thị **Level đạt được** | Clone layout `app/learn/quick-test/result/[id]/page.tsx` (nhẹ nhất) + tái dùng `PassPredictionCard`/`AccuracyBars` từ `components/learn/results/` |
| Gate mềm: nếu course `progressionMode=LEVEL` và user chưa có level → banner nổi bật (D4: không ép cứng) | `components/LearnShell.tsx` (mở rộng gate 31–54) |

**Verify Phase 4**
- [ ] User mới: onboarding topics → banner placement → làm bài → màn kết quả hiện level → learn home hiện level hiện tại, đề đúng level mở ra
- [ ] User đã có level: không thấy banner placement; thấy đề đánh giá định kỳ khi HR publish (notification fanout sẵn có của `exams.service.publish`)

---

### Phase 5 — AI sinh biến thể + kiểm duyệt 2 lớp — ~5–7 ngày

**Schema (migration `question_origin_ai`)**

```prisma
// enum QuestionOrigin { HUMAN, AI_GENERATED }
// Question: + origin QuestionOrigin @default(HUMAN)
//           + parentQuestionId String? @db.Uuid   // self-ref → câu gốc
//           + aiVerification Json?                // {model, agreed, aiAnswer, reason, verifiedAt}
```

**Backend — module `src/ai-authoring/` (mới)**

1. **Refactor tiền đề (nhỏ):** tách từ `AiGradingService` một hàm generic `completeJson(prompt, provider?, parse?)` dùng chung 4 caller + `throwProviderError` + SSRF guard — vì `parseJsonResponse` hiện hardcode `{score, comment}` (A7). Không đổi hành vi chấm bài (regression test grading).
2. `QuestionVariantGeneratorService.generateVariants(questionId, n, provider?)`:
   - Prompt: giữ core-concept, cấm đổi dữ kiện nghiệp vụ/số liệu; output JSON `{content, options, correctAnswer, explanation}`.
   - Bản ghi mới **kế thừa** `chapterId, levelId, difficulty, type, tags` từ câu gốc; `origin=AI_GENERATED`, `parentQuestionId`, `lifecycleState=IN_REVIEW` (vào thẳng hàng đợi duyệt); `sourceQuestionId` auto qua `source-question-id.util.ts` sẵn có.
   - Cap chi phí/ngày theo pattern `AI_GRADE_DAILY_CAP` (`exam-attempts.service.ts`).
3. `AiAnswerVerifierService.verify(questionId)` (Lớp 1): agent độc lập **giải lại** câu (không đưa đáp án vào prompt) → so với `correctAnswer` (dùng `normalizeCorrectAnswer` từ `questions/duplicates.util.ts`) → ghi `aiVerification`; lệch thì `agreed=false` + reason. **Chỉ cảnh báo, không auto-reject.**
4. Chạy verify tự động ngay sau generate; chống trùng bằng `findDuplicates` (fingerprint) với câu gốc + kho.
5. Endpoints: `POST /questions/:id/generate-variants` (`questions:write`), `POST /questions/:id/ai-verify` (`questions:review`), mở rộng `GET /questions` filter `origin`. **Approve/Reject tái dùng nguyên** `GovernanceService` (A3 — reject đưa về DRAFT).

**CMS** (`questions/page.tsx`)

- Nút "Sinh biến thể AI" per-row (chỉ hiện với câu APPROVED) + modal chọn số lượng/provider.
- Filter "Nguồn: Người soạn / AI sinh" + preset tab **"AI chờ duyệt"** (`origin=AI_GENERATED & lifecycleState=IN_REVIEW`).
- Trên hàng đợi: badge đối chiếu Lớp 1 (✓ AI đồng thuận / ⚠ lệch đáp án + lý do), nút Approve/Reject 1-click (endpoint sẵn có), link mở câu gốc (`parentQuestionId`).

**Guardrail bắt buộc (rủi ro nghiệp vụ bảo hiểm):** không tồn tại đường nào để câu `AI_GENERATED` ra học viên khi chưa APPROVED — engine bốc câu đã lọc `lifecycleState: 'APPROVED'` cứng (xác minh tại `exam-composition.service.ts:502+`), giữ nguyên bất biến này.

**Verify Phase 5**
- [ ] Sinh 5 biến thể từ 1 câu → cả 5 ở IN_REVIEW, kế thừa đúng chapter/level/type, có kết quả verify
- [ ] Cố tình sửa correctAnswer sai → verifier flag ⚠ đúng
- [ ] Approve → câu vào kho, bốc được vào đề; Reject → về DRAFT kèm comment
- [ ] Chấm bài AI (grading) chạy y nguyên sau refactor (regression)

---

## D. Thứ tự & song song hoá

```
Tuần 1        Tuần 2         Tuần 3         Tuần 4
Dev A: P1a+1b ──► P2 ──► P3 ─────────► P5 (backend)
Dev B: P1c+1d ──────► P3 (CMS tab Level) ──► P4 ──► P5 (CMS)
```

- P1a (Level schema/engine) và P1c/1d (relabel + UI) độc lập — chạy song song.
- P2 phụ thuộc P1a. P3 phụ thuộc P2 (cần `UserCourseLevel`). P4 phụ thuộc P3. P5 độc lập từ sau P1 (chỉ cần `levelId` trên Question để kế thừa).
- Mỗi phase 1 nhánh + PR riêng; migration thứ tự: `add_level_axis` → `exam_level_scope` → `level_assessment` → `question_origin_ai`.

## E. Rủi ro & câu hỏi mở (mang đi họp khách)

1. **D1–D6 ở mục B phải chốt trước khi bắt đầu** — đặc biệt D1 (3 tầng đủ chưa) quyết định tiết kiệm ~2 tuần.
2. AI paraphrase nội dung bảo hiểm: rủi ro sai số liệu phí/điều khoản → 2 lớp duyệt là bắt buộc, **không bao giờ auto-publish** (đã ràng trong thiết kế Phase 5).
3. Xuống level: học viên có được báo trước/ôn tập không, có khoá nội dung không (D5) — chốt trước Phase 3.
4. Placement bộ câu chưa đủ đại diện → xếp sai level: chạy thử nội bộ với dữ liệu bảo hiểm thật; band % chỉnh được per-course không cần deploy lại.
5. Dữ liệu 413 câu hiện chưa có level: kịch bản migrate = để trống (`levelId` nullable) + màn gán hàng loạt theo filter (tái dùng pattern `bulkMoveChapter` sẵn có) — HR gán dần, không chặn go-live.
