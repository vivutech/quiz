# Topic Follow System — Plan & Requirements

**Status:** ✅ APPROVED (2026-04-29) — see [`plan-review-and-decisions.md`](./plan-review-and-decisions.md)
**Owner:** TBD
**Date:** 2026-04-29
**Branch:** `feature/topic-follow-system`

> **Approved decisions** override anything below if conflicting. Key changes:
> - Q4: thêm `TopicStatus { ACTIVE, HIDDEN, ARCHIVED }` enum
> - Q6: recommended algo = 2-stage filter + tie-break (NOT 60/40 mix)
> - A1-A5: 5 corrections in self-critique (recommended ≠ SM-2; gate STUDENT only; dept filter; topic 0-Q hidden; unfollow→0 allowed)
> - +4 bonus items (analytics events, empty states, follow context, a11y)

---

## 1. Problem Summary

Hiện tại hệ thống có model `Topic` tối giản (id, categoryId, code, name) chỉ dùng để gắn cho `Question`. Chưa có:

- Mô tả chi tiết / hình ảnh cho topic
- Khái niệm "user follow topic"
- Cá nhân hoá nội dung theo topic user quan tâm
- Onboarding chọn topic
- Trang chi tiết / thống kê mỗi topic

**Mục tiêu:** Nâng topic từ "tag phân loại câu hỏi" thành **đối tượng người dùng có thể theo dõi**, từ đó cá nhân hoá toàn bộ trải nghiệm học tập (home page, quick test, recommended, suggestions).

**Affected microservices:** N/A — đây là NestJS monolith. Tất cả thay đổi nằm trong một service tree.
**Affected frontend apps:**
- `website` (port 3002): home page, learn, practice/setup, quick-test, profile
- `cms`     (port 3300/3001): topic management — thêm field description + cover image
- `admin`   nếu có — không ảnh hưởng trừ khi cần audit logs

---

## 2. Glossary

| Term | Định nghĩa |
|------|------------|
| **Topic** | Chủ đề học tập (vd: "Bảo hiểm nhân thọ", "Excel cơ bản"). 1 Topic thuộc 1 Category. |
| **Follow** | Quan hệ M-N giữa User và Topic. User có thể follow nhiều topic, topic có nhiều follower. |
| **Onboarding** | Bước chọn topic lần đầu. Bắt buộc tối thiểu 3 topic. |
| **Topic feed** | Tập câu hỏi / đề thi / quick test được lọc theo các topic user follow. |

---

## 3. Current State Audit

### Schema hiện tại (đã verify)

```prisma
model Topic {
  id         String   @id @default(uuid()) @db.Uuid
  categoryId String   @map("category_id") @db.Uuid
  code       String?  @unique @map("code") @db.VarChar(32)
  name       String   @db.VarChar(255)
  category   Category @relation(...)
  questions  Question[]
  @@index([categoryId])
}
```

Thiếu: `description`, `imageUrl`, `followerCount`, `slug`, `createdAt/updatedAt`.

### Endpoints liên quan đang có

- `GET /practice/sessions/topics/recommended?limit=N` — đang trả top yếu/cần ôn (SM-2 based). **Sẽ cần ưu tiên topic user follow.**
- Các endpoint exams/questions hiện chưa filter theo topic user-level.

### CMS

- `frontend/cms/app/dashboard/topics/page.tsx` đã có (list + CRUD cơ bản). **Cần extend** để upload ảnh + nhập description.

---

## 4. User Stories

| ID | Story | Priority | Frontend |
|----|-------|----------|----------|
| **US-1** | Là **user mới**, sau khi đăng ký tôi muốn chọn ≥3 topic quan tâm để hệ thống cá nhân hoá nội dung | High | website |
| **US-2** | Là **user cũ chưa follow topic nào**, lần đăng nhập kế tiếp tôi bị buộc qua bước chọn topic (≥3) | High | website |
| **US-3** | Là user, tôi muốn xem trang chi tiết của 1 topic (mô tả, ảnh, số follower, các đề/câu liên quan) | High | website |
| **US-4** | Là user, tôi muốn follow / unfollow topic từ trang chi tiết | High | website |
| **US-5** | Là user, tôi muốn xem & quản lý danh sách topic đã follow ở trang Profile | High | website |
| **US-6** | Là user, tôi muốn home page ưu tiên hiển thị đề / suggestions theo topic tôi follow | High | website |
| **US-7** | Là user, tôi muốn quick test / practice setup mặc định pick từ topic tôi follow | Medium | website |
| **US-8** | Là **admin**, tôi muốn upload ảnh cover + nhập mô tả cho mỗi topic trong CMS | High | cms |
| **US-9** | Là admin, tôi muốn xem số follower của mỗi topic trong CMS | Medium | cms |
| **US-10** | Là user, lúc onboarding tôi không thể tiếp tục nếu chọn <3 topic (UI disabled, BE 400) | High | website + BE |

---

## 5. Data Model Changes

### 5.1 Mở rộng `Topic`

```prisma
model Topic {
  id          String   @id @default(uuid()) @db.Uuid
  categoryId  String   @map("category_id") @db.Uuid
  code        String?  @unique @map("code") @db.VarChar(32)
  name        String   @db.VarChar(255)
  // ── new fields ──
  slug        String?  @unique @db.VarChar(255)              // /learn/topics/[slug]
  description String?  @db.Text
  imageUrl    String?  @map("image_url") @db.VarChar(500)    // S3/CDN URL, admin uploads
  /** Cached followerCount để tránh COUNT() mỗi request — update qua trigger/event */
  followerCount Int    @default(0) @map("follower_count")
  createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt   DateTime @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  category   Category @relation(fields: [categoryId], references: [id], onDelete: Cascade)
  questions  Question[]
  followers  UserTopicFollow[]

  @@index([categoryId])
  @@index([followerCount])  // sort trang explore theo độ phổ biến
}
```

### 5.2 New model: `UserTopicFollow`

```prisma
model UserTopicFollow {
  userId    String   @map("user_id") @db.Uuid
  topicId   String   @map("topic_id") @db.Uuid
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

  user  User  @relation(fields: [userId],  references: [id], onDelete: Cascade)
  topic Topic @relation(fields: [topicId], references: [id], onDelete: Cascade)

  @@id([userId, topicId])             // composite PK = no dup follow
  @@index([userId])                    // "topics I follow"
  @@index([topicId])                    // "users following this topic"
  @@map("user_topic_follows")
}
```

### 5.3 User flag

Thêm trên `User`:

```prisma
hasCompletedTopicOnboarding Boolean @default(false) @map("has_completed_topic_onboarding")
```

> **Quyết định:** dùng flag riêng thay vì derive `COUNT(UserTopicFollow) >= 3`. Lý do: cho phép user về sau unfollow xuống dưới 3 mà KHÔNG bị bắt onboarding lại; flag chỉ false ở user cũ trước khi feature bật + user mới chưa qua bước.

### 5.4 Migration cho user cũ

- Migration không set `hasCompletedTopicOnboarding=true` cho ai → tất cả user cũ sẽ bị buộc qua onboarding ở lần login kế tiếp (đúng yêu cầu).
- Migration COUNT-based để khởi tạo `followerCount = 0` cho mọi topic hiện có.

### 5.5 Cách giữ `followerCount` chính xác

3 lựa chọn — recommend **(b)**:

| | Pros | Cons |
|---|---|---|
| (a) Compute mỗi request `COUNT(*)` | đơn giản, luôn đúng | N+1 nếu hiển thị list 100 topic |
| **(b) Cache cột + update trong cùng transaction follow/unfollow** | nhanh, đủ chính xác | cần wrap trong `$transaction` |
| (c) PostgreSQL trigger | tự động, không miss | khó test, ít visible trong code |

```ts
await this.prisma.$transaction([
  this.prisma.userTopicFollow.create({ data: { userId, topicId } }),
  this.prisma.topic.update({
    where: { id: topicId },
    data: { followerCount: { increment: 1 } },
  }),
]);
```

---

## 6. Backend (NestJS) — API surface

### 6.1 New module: `TopicsModule`

Path: `backend/src/topics/`

| Method | Path | Auth | Mô tả |
|--------|------|------|-------|
| GET    | `/topics` | optional | List topics; query `?categoryId=&q=&followedByMe=&sort=popular\|name&page&pageSize` |
| GET    | `/topics/:slug` | optional | Detail (description, image, followerCount, isFollowedByMe) |
| GET    | `/topics/:slug/exams` | STUDENT | Đề thi liên quan topic |
| GET    | `/topics/:slug/questions` | STUDENT | Câu hỏi liên quan (paginated) |
| GET    | `/topics/me/followed` | STUDENT | Danh sách topic mình follow |
| POST   | `/topics/:id/follow` | STUDENT | Follow (idempotent — 200 nếu đã follow) |
| DELETE | `/topics/:id/follow` | STUDENT | Unfollow |
| POST   | `/topics/me/onboarding` | STUDENT | Body: `{ topicIds: string[] }` (≥3). Set `hasCompletedTopicOnboarding=true` + tạo follows. **Atomic transaction**. |
| GET    | `/topics/me/onboarding-status` | STUDENT | `{ completed: boolean, mustOnboard: boolean }` — frontend gọi sau login |

### 6.2 Admin endpoints (CMS)

| Method | Path | Auth | Mô tả |
|--------|------|------|-------|
| POST   | `/admin/topics` | ADMIN | Create topic (đã có) — extend body với `description`, `slug` |
| PATCH  | `/admin/topics/:id` | ADMIN | Update — extend với `description`, `imageUrl`, `slug` |
| POST   | `/admin/topics/:id/image` | ADMIN | Multipart upload → S3 → set `imageUrl` |
| GET    | `/admin/topics` | ADMIN | Extend response để include `followerCount` |

### 6.3 Sửa endpoints hiện tại để personalize

| Endpoint | Thay đổi |
|----------|----------|
| `GET /practice/sessions/topics/recommended` | Ưu tiên topic followed; weak-mastery topic FOLLOWED rank cao hơn weak topic chưa followed. |
| `GET /exams?type=PRACTICE` | Thêm query `?followedOnly=true` để website home dùng |
| `POST /quick-test/start` | Default pick câu từ topic followed (fallback nếu followed=0 thì pick toàn bộ) |
| `GET /home/recommendations` (nếu có) | Filter theo followed |

### 6.4 Validation & rules

- DTO `CompleteOnboardingDto`: `@ArrayMinSize(3)`, `@ArrayUnique`, `@IsUUID('all', { each: true })`
- Topic slug: tự generate từ name (vietnamese-slugify), unique
- ImageUrl: chỉ accept S3 path từ presigned upload (không cho user nhập URL bên ngoài → tránh SSRF/abuse)

---

## 7. Frontend Changes

### 7.1 Website (`frontend/website`)

#### New routes
- `/learn/topics` — Explore tất cả topic (grid + filter category, sort popular)
- `/learn/topics/[slug]` — Detail page (cover image, description, follow button, stats, exams list, questions sample)
- `/onboarding/topics` — Onboarding picker (≥3 select required, sticky bottom CTA)

#### Modified
- `/learn` (home) — section "Đề thi nổi bật" filter theo followed; "Chủ đề bạn nên ôn tiếp" có 2 tab: "Tôi follow" / "Tất cả"
- `/learn/practice/setup` — pre-select followed topic làm default
- `/learn/quick-test` — backend default đã handle, FE chỉ hiển thị badge "theo chủ đề bạn quan tâm"
- `/learn/profile` — section "Chủ đề tôi follow" với CRUD (unfollow inline, link đi explore)
- AppShell layout — middleware/wrapper redirect về `/onboarding/topics` nếu `mustOnboard=true` (xem 7.3)

#### New components
- `<TopicCard>` — cover image (16:9 aspect), name, description 2 lines, followerCount, follow button
- `<FollowButton>` — toggle với optimistic update; loading spinner; toast feedback
- `<TopicOnboardingPicker>` — grid pick + counter "Đã chọn N/3+", disabled CTA khi <3
- `<FollowedTopicsList>` — for profile page, có search + unfollow action

### 7.2 CMS (`frontend/cms`)

Path: `app/dashboard/topics/page.tsx` (đã có) — extend:

- Form modal có thêm fields:
  - `Description` (TextArea)
  - `Cover Image` (Upload component → POST /admin/topics/:id/image)
- Table column thêm:
  - `Image` thumbnail
  - `Followers` (number, sortable)

### 7.3 Onboarding gate

Vị trí: `frontend/website/components/learn/AppShell.tsx` (hoặc tương đương)

```tsx
useEffect(() => {
  if (!user) return;
  if (pathname.startsWith('/onboarding')) return; // đang ở rồi
  apiFetch('/topics/me/onboarding-status').then((r) => {
    if (r.mustOnboard) router.replace('/onboarding/topics');
  });
}, [user, pathname]);
```

→ Check 1 lần per session (cache trong context). Đảm bảo:
- Không lock user khỏi `/auth/login`, `/auth/logout`
- Onboarding picker có nút "Bỏ qua tạm thời" → KHÔNG (theo yêu cầu user phải có ≥3, không skip được)

---

## 8. Image Upload (Admin)

- Reuse existing presigned-upload flow (đã có ở submission-files / exam media).
- Path convention: `topics/{topicId}/cover-{timestamp}.{ext}`
- Validation BE: `mimeType ∈ {image/jpeg, image/png, image/webp}`, max 2MB
- FE: `<Upload>` AntD với customRequest gọi presigned API
- Thumbnail: lưu raw, render với Next.js `<Image>` (auto resize). Không cần process backend.

---

## 9. Migration Strategy

### 9.1 Database migration sequence

```bash
# 1. Add new columns to topics + new flag on users
prisma migrate dev --name topic_follow_system_part1
# (description, image_url, follower_count, slug, timestamps trên topics; has_completed_topic_onboarding trên users)

# 2. Create user_topic_follows table
prisma migrate dev --name topic_follow_system_part2

# 3. Backfill slugs từ name (script trong migrate hoặc seeder)
```

### 9.2 Rollout với user cũ

- Day 0: deploy migration → `hasCompletedTopicOnboarding=false` cho all users
- Day 0+1: deploy backend + frontend cùng lúc
- User cũ login kế tiếp → bị redirect /onboarding/topics → buộc chọn ≥3 → flag=true → vào app bình thường
- KHÔNG có data loss (chưa từng có UserTopicFollow trước đó)

### 9.3 Rollback plan

- Nếu phát sinh bug nghiêm trọng → set feature flag `TOPIC_FOLLOW_ENABLED=false` (env var) → onboarding gate vô hiệu, các endpoint personalize bypass filter
- Không drop column trong migration đầu — giữ data nguyên

---

## 10. Phased Implementation

### Phase 1 — Data + Admin foundation (1-2 days)
- DB migration (Topic extension + UserTopicFollow + user flag)
- TopicsModule với full CRUD endpoints
- CMS: extend topics page (description, image upload, follower count column)
- **No frontend website changes yet**

### Phase 2 — Onboarding flow (1 day)
- `/onboarding/topics` page + AppShell gate
- POST `/topics/me/onboarding` endpoint với DTO validation
- E2E test: register → onboarding → home

### Phase 3 — Topic detail + Follow UX (1-2 days)
- `/learn/topics` (explore) + `/learn/topics/[slug]` (detail)
- `<FollowButton>` với optimistic update
- Profile page section "Chủ đề tôi follow"

### Phase 4 — Personalization (1-2 days)
- Update `recommended` endpoint để ưu tiên followed
- Home page filter theo followed (có toggle "All / Followed only")
- Quick test default pick từ followed

### Phase 5 — Polish (0.5 day)
- Empty states, loading skeletons
- Responsive check
- Analytics events (follow / unfollow / topic detail view)

**Total estimate: 5-7 effective days**

---

## 11. Acceptance Criteria

| ID | Criteria | Priority |
|----|----------|----------|
| AC-001 | Given user mới đăng ký, when login lần đầu, then được redirect tới `/onboarding/topics` | Must |
| AC-002 | Given user cũ với `hasCompletedTopicOnboarding=false`, when login, then được redirect tới `/onboarding/topics` | Must |
| AC-003 | Given onboarding page, when user chọn <3 topic, then nút "Tiếp tục" disabled | Must |
| AC-004 | Given onboarding với 3+ topic, when click "Tiếp tục", then API tạo 3+ rows UserTopicFollow + set flag=true trong cùng transaction | Must |
| AC-005 | Given user đã onboarded, when click follow button trên topic detail, then UI update optimistic + API call success → followerCount tăng 1 | Must |
| AC-006 | Given user follow ≥1 topic, when xem home page, then "Đề thi nổi bật" hiển thị topic followed lên trước | Must |
| AC-007 | Given user follow 0 topic (sau khi unfollow tất cả), when xem home, then fallback về toàn bộ topic (không empty state) | Should |
| AC-008 | Given admin upload ảnh cho topic trong CMS, when xem topic detail trang website, then ảnh hiển thị qua next/image với lazy load | Must |
| AC-009 | Given topic page, when load, then followerCount hiển thị từ cột cached (không phải COUNT runtime) | Must |
| AC-010 | Given user follow + unfollow nhanh 5 lần, when transaction race, then followerCount cuối cùng vẫn đúng (atomic increment/decrement) | Must |
| AC-011 | Given admin xoá topic đang có followers, when DELETE /admin/topics/:id, then UserTopicFollow rows cũng bị cascade delete | Must |
| AC-012 | Given user logout giữa onboarding, when login lại, then bị buộc onboarding lại (flag chưa set) | Must |
| AC-013 | Given topic không có ảnh, when render TopicCard, then hiển thị placeholder image (svg/emoji theo categoryId) | Should |
| AC-014 | Given admin set ảnh sai mime type (không phải image/*), when upload, then BE reject 400 | Must |
| AC-015 | Given user follow topic mà admin sau đó disable/xoá, when xem profile, then topic đó disappear khỏi list | Must |

---

## 12. Security Considerations

| | |
|---|---|
| **PII**: list topic followed | non-sensitive, có thể public profile sau này |
| **Authorization**: follow/unfollow API yêu cầu STUDENT role + own userId từ JWT (không truyền userId qua body) |
| **Image upload**: S3 presigned URL với MIME whitelist + max-size; reject SSRF (không accept external URL) |
| **Onboarding bypass**: middleware không check API endpoints khác trong onboarding state — user vẫn có thể call /exams nhưng app shell sẽ redirect. **Kiểm tra**: BE endpoint không cần block; chỉ FE gate. |
| **Slug enumeration**: slug có thể public ⇒ topic detail không dùng auth — OK; chỉ "isFollowedByMe" + recommended mới cần auth |

---

## 13. Performance Considerations

| | |
|---|---|
| **followerCount** dùng cột cached → O(1) read; update qua atomic increment trong transaction |
| **List topics** với `followedByMe=true` → JOIN `user_topic_follows` filtered userId — index `(user_id)` có sẵn |
| **Personalized exam list** → query `Exam JOIN ExamQuestion JOIN Question JOIN Topic JOIN UserTopicFollow` — cần test N+1; có thể cache theo userId+ngày |
| **Onboarding picker** load 100 topic 1 lần — dùng pagination (cursor) hoặc preload theo category |
| **Cover image** dùng Next/Image với `priority={false}` + `loading="lazy"` cho list view |

---

## 14. Open Questions / Decisions Needed

1. **Slug uniqueness scope**: global hay theo category? → đề xuất **global** (đơn giản, URL ngắn)
2. **Min follows validation**: hard 3 hay soft (warn but allow 1-2)? → user đã chốt **hard 3**
3. **Max follows**: có giới hạn không? → đề xuất **không giới hạn** trừ khi >50 thì warn UX
4. **Topic visibility**: tất cả topic public hay có trạng thái draft? → khả năng cao là **public-only** vì topic gắn question, đã được dùng. Cần verify với business.
5. **Notification khi topic mới có đề mới**: scope feature này KHÔNG có. Có thể là Phase 6.
6. **Recommended algorithm thay đổi**: hiện SM-2 dựa weak mastery. Sau khi follow → mix weight 60% followed × 40% weak chưa follow? cần data team confirm.
7. **Profile "Chủ đề tôi follow"** vs trang riêng `/onboarding/topics`: dùng **chung component** `<TopicGridPicker>` được không? → recommend YES.

---

## 15. Out of Scope (cho lần này)

- Topic recommendation engine dựa collaborative filtering ("user khác follow X cũng follow Y")
- Notification email khi topic mới có đề mới
- Public profile / leaderboard theo topic
- Topic-specific badge / achievement
- Topic moderation (user-suggested topic)
- Multi-language topic name (chỉ tiếng Việt)

---

## 16. Risks

| Risk | Likelihood | Mitigation |
|------|------------|------------|
| User cũ phản ứng tiêu cực với onboarding bắt buộc | Medium | Copy thân thiện ("Để gợi ý phù hợp với bạn"); UI tốc độ <3s; các topic có ảnh đẹp |
| Migration khoá user cũ ngoài app | Low | Test staging với clone DB; rollback plan ready |
| `followerCount` drift do bug | Low | Thêm cron job tuần re-sync `followerCount = COUNT(*)` |
| Image abuse (porn / branded logo) | Medium | Admin-only upload, no user upload; reuse moderation từ exam media (nếu có) |
| Slug collision khi admin tạo topic mới | Low | Auto-append `-2` `-3` khi conflict (ví dụ: `excel`, `excel-2`) |

---

## 17. Dependencies

- S3 presigned-upload module (đã có ở exam media submission)
- AntD Upload component
- `vietnamese-slugify` hoặc tương đương — npm package nhỏ, ~3kB
- Prisma `$transaction` (đã dùng nhiều nơi)

---

## Next Step

User review plan này → quyết định:
1. Approve plan → tôi tạo task issue + bắt đầu Phase 1
2. Edit/clarify open questions ở §14
3. Re-prioritize phases nếu muốn ship dần

