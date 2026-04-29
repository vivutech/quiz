# Plan Review + Decisions on Open Questions

**Reviewer:** self-critique pass
**Date:** 2026-04-29
**Refers to:** [`requirements.md`](./requirements.md)

---

## A. Self-Critique Findings (corrections to original plan)

Trước khi trả lời open questions, tôi đã verify lại codebase và phát hiện 5 chỗ plan ban đầu nói chưa đúng/thiếu:

### A1. Recommended algorithm KHÔNG phải SM-2

`requirements.md §6.3` & §14 Q6 nói "hiện SM-2 dựa weak mastery". Sai.

Thực tế (`practice-sessions.service.ts:135-202`):

```ts
// Aggregate practiceSessionQuestion 30 ngày → tính accuracy mỗi topicId
// → sort: weak (accuracy < 70% và total ≥ 5) lên đầu, rồi by total desc
```

→ Đó là **aggregated session-history**, KHÔNG phải SM-2 spaced repetition. SM-2 chỉ áp dụng ở `wrong-review` (mode WRONG_REVIEW). Plan §6.3 cần điều chỉnh: ưu tiên topic followed là **layer mới SẮP THÊM trên** session-aggregation cũ, không phải sửa SM-2.

### A2. Quên xét role không phải STUDENT

Onboarding gate trong plan chặn TẤT CẢ user lúc login. Nhưng TEACHER, ADMIN không làm bài → bắt họ chọn topic là sai UX.

**Fix:** gate chỉ apply với `role === 'STUDENT'`. TEACHER/ADMIN bypass.

### A3. Department restriction chưa được nhắc

`Question` qua `Exam` đã filter theo `examDepartments`. Topic-level theo dõi cần đảm bảo: khi list "đề thi của topic" → vẫn áp filter dept của user, không leak đề ngoài đơn vị.

**Fix:** mọi endpoint `/topics/:slug/exams` phải JOIN qua `userCanAccessExamByDepartments(...)` (helper đã có).

### A4. Topic 0 question không nên xuất hiện ở onboarding

Admin có thể tạo topic empty trước khi import question. Hiển thị trong picker → user follow → vô home thấy "không có gì" → confused.

**Fix:** picker query thêm `WHERE topic.questions.count > 0` (hoặc material-view counter).

### A5. AC-007 (unfollow xuống 0) thiếu rõ ràng

Plan nói "follow 0 topic → fallback toàn bộ" — đúng nhưng chưa ghi rõ: **sau khi onboarded, user có thể unfollow xuống 0 không?**

**Decision proposed:** YES, cho phép. Onboarding chỉ là **1-time event** (ép chọn ≥3 lần đầu). Sau đó user toàn quyền quản lý — có thể về 0 nếu muốn (UI sẽ warn nhưng không block).

Lý do: nếu enforce ≥3 forever, user cảm giác bị locked-in. Mở khoá sau onboarding là pattern phổ biến (Spotify, Twitter, Facebook đều làm vậy với "topics of interest").

---

## B. Trả lời 7 Open Questions ở §14

---

### Q1. Slug uniqueness scope: global hay theo category?

**Quyết định: GLOBAL (unique trên toàn bộ table)**

**Reasoning:**
- URL ngắn gọn `/learn/topics/bao-hiem-nhan-tho` đẹp hơn `/learn/topics/bao-hiem/bao-hiem-nhan-tho`
- Topic name trong cùng category đã unique de-facto (admin tự sort), conflict cross-category cực hiếm
- Auto-resolve collision đơn giản: nếu trùng → append `-2`, `-3`... (vd: `excel`, `excel-2`)
- Reduce index complexity (1 unique index vs composite)

**Trade-off chấp nhận:**
- Khi 2 category có topic name khác nhau nhưng slug trùng (vd "Bảo hiểm" trong 2 category) → cần `-2`. UX không đẹp nhưng rare và không sai.

**Action if approved:**
- Schema: `slug String? @unique @db.VarChar(255)` (đã viết trong plan)
- Service helper `generateUniqueSlug(name)` — dùng `vietnamese-slugify` + retry với suffix

---

### Q2. Min follows: hard 3 hay soft?

**Quyết định: HARD 3 (chỉ ở onboarding) + UNLIMITED sau đó**

User đã chốt hard 3, nhưng cần làm rõ scope:
- **Onboarding lần đầu:** bắt buộc ≥3 (FE disable CTA + BE 400 nếu <3)
- **Sau onboarding:** user có thể unfollow xuống 0 (xem A5)

**Reasoning chia 2 mode:**
- Onboarding cần data đủ để cá nhân hoá → ép chọn 3 hợp lý
- Sau đó nếu enforce ≥3 forever → user "kẹt" với topic họ không còn quan tâm. Bad UX.
- Pattern này dùng phổ biến: Spotify ép pick ≥3 nghệ sĩ lúc onboard nhưng cho phép unfollow tự do sau

**UI behavior khi user về <3 sau khi đã onboarded:**
- Không block, chỉ warn (tooltip: "Càng nhiều topic → gợi ý càng chính xác")
- Home page fallback: nếu followed=0 → hiện toàn bộ + gợi ý "Khám phá thêm chủ đề"

**Action if approved:**
- DTO `CompleteOnboardingDto`: `@ArrayMinSize(3)`
- DTO follow/unfollow: NO min-count check
- AC-007 cập nhật: "Given user unfollow xuống 0 sau onboarded, then home page hiển thị mode 'discover' với CTA 'Theo dõi thêm chủ đề'"

---

### Q3. Max follows: có giới hạn không?

**Quyết định: KHÔNG giới hạn cứng, nhưng UI warn từ 30+**

**Reasoning:**
- 0 cap technical: bảng `user_topic_follows` indexed by userId → query nhanh kể cả 200 rows
- UX cap soft: từ 30 follows trở lên, recommendation loãng (mỗi topic chỉ ~3% weight) → không còn cá nhân hoá thực sự
- Tránh edge case: user "follow all" như form check-all → spam DB, mất ý nghĩa

**Soft cap UI:**
- Khi follow thứ 31+ → modal: "Bạn đang theo dõi 31 chủ đề. Quá nhiều có thể làm gợi ý kém chính xác. Tiếp tục?"
- Vẫn cho follow nếu user xác nhận

**Action if approved:**
- BE: không validate max
- FE: `<FollowButton>` check current count từ context → show warn modal khi vượt 30

---

### Q4. Topic visibility: tất cả public hay có draft?

**Quyết định: ADD `status: TopicStatus` enum với 3 giá trị**

```prisma
enum TopicStatus {
  ACTIVE   // hiển thị mọi nơi, follow được
  HIDDEN   // không hiện ở explore/onboarding picker, NHƯNG nếu user đã follow trước thì giữ
  ARCHIVED // ẩn hoàn toàn, force-unfollow tất cả followers
  @@map("topic_status")
}

model Topic {
  ...
  status TopicStatus @default(ACTIVE) @map("status")
  ...
}
```

**Reasoning:**
- **Plan ban đầu** nói "public-only" nhưng đó là vì verify với business chưa xong. Sau khi suy nghĩ kỹ:
- **Use case có thật:**
  - Admin tạo topic mới + import questions từ từ → muốn ẩn cho đến khi đủ nội dung (HIDDEN)
  - Topic obsolete (vd "Excel 2003") → muốn retire mà không xoá data (ARCHIVED)
- **Migration safe:** mặc định ACTIVE → tất cả topic hiện có giữ nguyên hành vi
- **Implementation cost:** thấp (~1 column + 3-4 chỗ filter)

**Action if approved:**
- Thêm `status` vào schema migration Phase 1
- Mọi public list filter `WHERE status = ACTIVE`
- Admin CMS có dropdown để chuyển status
- Khi chuyển → ARCHIVED: cron / on-demand job force-unfollow tất cả + decrement followerCount

---

### Q5. Notification khi topic mới có đề mới — out of scope?

**Quyết định: GIỮ OUT-OF-SCOPE cho lần này, NHƯNG ghi nhận event để Phase 6 dễ làm**

**Reasoning:**
- Hệ thống hiện chưa có module notification thống nhất (verify: chỉ có vài chỗ scattered notification logic, chưa có centralised system)
- Build notification + topic-event listener là task riêng, lớn → không nên gộp
- NHƯNG: thêm 1 event publish khi `Exam` published có topic followed → Phase 6 sau dễ subscribe

**Compromise — minimal scaffolding ngay:**
```ts
// trong ExamsService.publish()
this.eventEmitter.emit('exam.published', {
  examId, topicIds: [...], publishedAt
});
```
EventEmitter (NestJS built-in) — 0 cost, future Phase 6 chỉ cần register listener.

**Action if approved:**
- Phase 1 thêm 1 line emit event (nếu chưa có)
- Phase 6 (riêng task sau) — build NotificationsModule + subscriber

---

### Q6. Recommended algorithm — mix tỉ lệ followed/weak ra sao?

**Quyết định cập nhật:**
Vì A1 nói plan ban đầu sai về SM-2, recommend như sau:

**Strategy: 2-stage ranking**

```
Stage 1: candidate set
  - IF user.followedCount > 0:
       candidates = topics user đã làm trong 30d ∩ topics user follow
       IF candidates.length < limit/2:
         candidates ∪= topics user follow (chưa làm) — encourage exploration
  - ELSE:
       candidates = topics user đã làm trong 30d (current behavior — backward compat)

Stage 2: rank within candidates (giữ logic cũ)
  - weak (accuracy < 70% && total ≥ 5) lên đầu
  - sort by total desc

Tie-break (mới): topic followed > topic chưa followed
```

**Reasoning:**
- Không drastic thay đổi → test failure ít
- User mới (chưa làm gì 30d) sẽ thấy topic họ FOLLOW (gợi ý exploration), không phải "Chưa có dữ liệu"
- Weak topic vẫn ưu tiên (đúng spirit "ôn cái yếu")
- Tie-break đảm bảo follow signal có effect

**Tỉ lệ 60/40 plan ban đầu nói** → reject. Tỉ lệ cứng nhắc khó tune. 2-stage filter + tie-break linh hoạt hơn.

**Action if approved:**
- Update `listRecommendedTopics(userId, limit)` theo logic trên
- Test: user follow 0 → behavior cũ; follow ≥1 → topic followed ưu tiên

---

### Q7. Profile vs Onboarding — dùng chung component?

**Quyết định: YES, chung 1 base component, 2 mode**

Component: `<TopicGridPicker>` với props:

```tsx
interface Props {
  mode: 'onboarding' | 'manage';
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  minSelect?: number;       // 3 cho onboarding, 0 cho manage
  showMaxWarning?: boolean; // 30+ warn
}
```

**Reasoning:**
- 80% UX giống nhau: grid topic cards, click toggle, search/filter category
- 20% khác: onboarding có sticky CTA "Tiếp tục (X/3)", manage có inline "Bỏ theo dõi" trên mỗi card
- Chung component → bug fix 1 nơi, design system consistent

**Action if approved:**
- Tạo `<TopicGridPicker>` ở `frontend/website/components/topics/`
- `/onboarding/topics` page wrap với mode="onboarding"
- `/learn/profile` "Chủ đề tôi follow" wrap với mode="manage"

---

## C. Bonus Recommendations (không có trong open questions nhưng đáng cân nhắc)

### C1. Analytics events nên track

```
topic.viewed         — { topicSlug, source: 'home' | 'explore' | 'profile' }
topic.followed       — { topicSlug, source }
topic.unfollowed     — { topicSlug, totalAfter }
onboarding.started   — { isFirstTime: boolean }
onboarding.completed — { topicCount, durationSec }
onboarding.abandoned — { topicCount, lastStep } -- nếu close tab/browser
```

→ giúp đo: tỉ lệ hoàn thành onboarding, topic phổ biến nhất, churn point.

### C2. Empty states cần design rõ

| State | Copy + Action |
|-------|---------------|
| Followed = 0 sau onboarded | "Bạn chưa theo dõi chủ đề nào. [Khám phá]" |
| Topic detail không có exam | "Sắp có đề thi cho chủ đề này. [Khám phá khác]" |
| Search không match | "Không tìm thấy '{q}'. Thử từ khoá khác." |
| Onboarding loading topics | Skeleton 6 ô card (không spinner full screen) |

### C3. Performance: hydrate followed list 1 lần ở app shell

Thay vì mỗi page tự `GET /topics/me/followed`, hydrate vào React context lúc mount app → tất cả `<FollowButton>` đọc state từ context (O(1)) thay vì query lại.

```tsx
<TopicFollowProvider>{children}</TopicFollowProvider>
// FollowButton: const followed = useFollowedTopics();  isFollowed = followed.has(topicId)
```

### C4. Accessibility cho onboarding picker

- Cards keyboard-navigable (`tabIndex={0}`, Enter/Space toggle)
- ARIA: `role="checkbox"` + `aria-checked={selected}` cho mỗi card
- Live region thông báo "{N} chủ đề đã chọn, cần thêm {3-N}"

---

## D. Updated Decision Summary

| # | Question | Decision |
|---|----------|----------|
| Q1 | Slug scope | GLOBAL unique, auto-suffix khi conflict |
| Q2 | Min follows | HARD 3 ở onboarding, UNLIMITED (kể cả 0) sau đó |
| Q3 | Max follows | Không cap cứng, soft warn từ 30+ |
| Q4 | Topic status | ENUM `TopicStatus { ACTIVE, HIDDEN, ARCHIVED }` |
| Q5 | Notification new exam | Out of scope, nhưng emit `exam.published` event ngay để Phase 6 dùng |
| Q6 | Recommended algo | 2-stage filter (candidate ∩ followed → fallback) + tie-break followed-first |
| Q7 | Profile vs onboarding component | Chung 1 component `<TopicGridPicker>` 2 mode |

Plus 5 corrections từ self-critique:
- A1: Recommended không phải SM-2 → fix mô tả + algo
- A2: Onboarding gate chỉ apply role STUDENT
- A3: Department filter giữ nguyên ở mọi public endpoint
- A4: Topic empty (0 question) ẩn khỏi picker
- A5: AC-007 cập nhật cho phép unfollow xuống 0

---

## E. Next Step

Nếu user OK với 7 decisions + 5 corrections + 4 bonus recommendations:
1. Tôi sẽ update `requirements.md` với các thay đổi này (mark commits trong file)
2. Tạo branch `feature/topic-follow-system`
3. Bắt đầu Phase 1: schema migration + TopicsModule skeleton

Nếu có decision nào muốn challenge → comment trực tiếp vào từng Q, tôi sẽ rework.

