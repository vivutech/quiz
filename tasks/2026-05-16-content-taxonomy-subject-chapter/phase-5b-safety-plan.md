# Phase 5b — Safe DROP COLUMN `questions.topic_id`

**Date:** 2026-05-17
**Status:** 🟡 Planning — chờ user duyệt thứ tự execute
**Risk level:** HIGH — DROP COLUMN không reversible nếu không có DB snapshot

---

## 1. Rủi ro cụ thể

| Rủi ro | Khả năng | Ảnh hưởng |
|--------|----------|-----------|
| Code path còn đang ghi vào `topic_id` trực tiếp (không qua service) | LOW | Mất data, foreign key violation |
| Query `where: { topicId: X }` còn ở 5+ file backend | HIGH | Runtime crash sau drop |
| Prisma include `subject: { ... }` qua relation `subject` | HIGH | Prisma validation error |
| API client cũ (mobile/3rd party) gọi với topicId-only | UNKNOWN | 400 errors |
| Dump backup trước drop bị missing | LOW (nếu có process) | Mất data — rollback chỉ qua snapshot |
| Replica lag khi ALTER TABLE | LOW | Outage ngắn ~5s trên prod size |

---

## 2. Quy trình "Expand-Contract" 4 sprint

Đây là pattern chuẩn cho column drop trong production system.

```
   EXPAND        MIGRATE       SOAK         CONTRACT
   ━━━━━━        ━━━━━━━       ━━━━         ━━━━━━━━━
1. Add column → 2. Refactor → 3. Wait & → 4. DROP
   Sync writes    reads to       verify       column
   (done ✅)      chapter        silence

Sprint 0    Sprint 1     Sprint 2-3    Sprint 4
(NOW)      (in progress) (monitor)     (final)
```

### Sprint 0 — EXPAND ✅ ĐÃ XONG
- ✅ Add `chapter_id` column với NOT NULL
- ✅ Backfill 100% rows
- ✅ App layer: cả `topicId` lẫn `chapterId` được ghi đồng bộ (Phase 5a)
- ✅ API mới ưu tiên `chapterId` (Phase 5a)
- ✅ Schema mark `@deprecated` (Phase 5a)

### Sprint 1 — MIGRATE READS (đề xuất làm NGAY)
**Mục tiêu:** 0 dòng code đọc `question.topicId` hoặc `question.subject` trực tiếp.

**Phương án A — Refactor đầy đủ** (~3-4h work):
- Audit 11 file backend đang dùng `q.topicId`, `q.subject`, `where: { topicId }`, `subject: { select: ... }`
- Replace bằng:
  - `q.chapterId` (nếu chỉ cần ID — Question→Chapter relation rất nhanh)
  - `q.chapter.subjectId` (nếu cần subject ID — JOIN qua chapter)
  - `include: { chapter: { include: { subject: ... } } }` (nếu cần subject full data)
- Add **observability hook**: log/metric mỗi khi `Question.subject` relation hoặc `where: { topicId }` được dùng

**Phương án B — Read alias** (~1h):
- Add Prisma computed/virtual field hoặc service wrapper trả `q.chapter.subjectId` thay `q.topicId`
- App code không đổi nhưng có abstraction layer
- DROP column khi nào audit log thấy 0 reads

**Recommend Phương án A** — clean hơn, dài hạn tốt hơn.

### Sprint 2-3 — SOAK & MONITOR
**Mục tiêu:** Verify production thực sự không còn đọc topicId.

**Tooling cần triển khai trước:**
1. **Prisma middleware** log mọi query có field `topicId` hoặc relation `subject` trên Question:
   ```typescript
   prisma.$use(async (params, next) => {
     if (params.model === 'Question') {
       const queryStr = JSON.stringify(params.args);
       if (queryStr.includes('topicId') || queryStr.includes('"subject":')) {
         logger.warn(`[Phase5b-Audit] topicId/subject read: ${params.action}`, { args: params.args });
       }
     }
     return next(params);
   });
   ```
2. **Datadog/CloudWatch alert** nếu count > 0 mỗi giờ
3. **Dashboard** track count theo route/service

**Tiêu chí pass soak:**
- ✅ Zero log entries trong 2 tuần liên tiếp
- ✅ Functional regression: pass full E2E (practice, exam, learning profile, prediction)
- ✅ Performance: p95 latency không tăng (JOIN có chậm hơn read field, cần verify)

### Sprint 4 — CONTRACT (final DROP)

**Migration script `Phase5b_drop_topic_id.sql`:**

```sql
-- Phase 5b: drop deprecated denormalized column
-- PRE-REQUISITES:
--   ✅ Sprint 1 refactor done (no app code reads question.topicId)
--   ✅ Soak test 2 weeks passed (0 audit log hits)
--   ✅ DB snapshot taken: pg_dump --schema-only + data backup
--   ✅ Rollback plan tested on staging

BEGIN;

-- 1. Verify last guard — should return 0
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM questions WHERE chapter_id IS NULL) THEN
    RAISE EXCEPTION 'Found questions with NULL chapter_id — aborting';
  END IF;
END $$;

-- 2. Drop FK constraint first (Postgres requires this before DROP COLUMN with FK)
ALTER TABLE questions DROP CONSTRAINT questions_topic_id_fkey;

-- 3. Drop index
DROP INDEX IF EXISTS questions_topic_id_idx;

-- 4. Drop column
ALTER TABLE questions DROP COLUMN topic_id;

COMMIT;

-- Verify post-migration
SELECT column_name FROM information_schema.columns
WHERE table_name='questions' AND column_name='topic_id';
-- Expected: 0 rows
```

**Sau migration:**
- Update Prisma schema: remove `topicId` field + `subject` relation từ Question model
- Run `prisma generate` (TS sẽ check tất cả refs còn lại — backup if any missed)
- Deploy

**Rollback procedure (nếu issue):**
```sql
-- Trong 24h đầu sau drop:
BEGIN;
ALTER TABLE questions ADD COLUMN topic_id uuid;
UPDATE questions q SET topic_id = (
  SELECT subject_id FROM chapters WHERE id = q.chapter_id
);
ALTER TABLE questions ALTER COLUMN topic_id SET NOT NULL;
ALTER TABLE questions ADD CONSTRAINT questions_topic_id_fkey
  FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE RESTRICT;
CREATE INDEX questions_topic_id_idx ON questions(topic_id);
COMMIT;
-- Sau đó re-deploy bản code có topicId
```

---

## 3. Effort estimate

| Sprint | Việc | Effort |
|--------|------|--------|
| Sprint 1 | Refactor 11 file backend đọc topicId/subject → chapter chain | **3-4h** |
| Sprint 1 | Add Prisma middleware observability log | **30min** |
| Sprint 2-3 | Soak test trên staging + production | 2 tuần monitor |
| Sprint 4 | Execute migration + Prisma schema update + deploy | **2h** |

**Tổng dev effort: ~5-6h** + 2 tuần soak.

---

## 4. 3 lựa chọn cho user

### Option A — Đẩy nhanh Sprint 1 NGAY (recommend)
- Tôi refactor 11 file đọc topicId + add Prisma audit middleware (~4h)
- User vận hành 2 tuần với monitoring
- Sau soak, tôi thực hiện Sprint 4 (drop) — chỉ 30min
- **Phase 5 thực sự hoàn tất sau 2 tuần**

### Option B — Chỉ add observability, refactor sau
- Tôi add Prisma middleware log NGAY (~30min)
- User chạy production thấy log nào dùng topicId
- Refactor từng cái khi có thời gian (incremental, không tập trung)
- **Drop column khi nào sẵn sàng** — không có timeline

### Option C — Defer hoàn toàn
- Không làm gì Phase 5b cho đến khi business yêu cầu schema clean
- `topicId` field vẫn tồn tại trong DB + Prisma schema vĩnh viễn
- Coi như tech debt accepted
- **Trade-off:** 1 column dư + duplication trong code → maintenance overhead nhẹ

---

## 5. Khuyến nghị của tôi

**Option A** — sạch nhất, có timeline rõ.

Lý do:
- Refactor reads CHỈ có rủi ro nhỏ (TS compile check) — không phải migration data
- Soak test 2 tuần cover được edge cases
- DROP cuối cùng 5 phút, rollback có sẵn
- Tech debt accumulated lâu sẽ tăng (mỗi feature mới phải nhớ đừng dùng topicId)

Nếu user chưa muốn tốn 4h refactor giờ, **Option B** là minimum tốt:
- Add observability ngay
- Khi có dữ liệu thực, quyết định có drop hay không

---

## 6. Câu hỏi cần user chốt

1. Chọn **Option A**, **B**, hay **C**?
2. Nếu A: bắt đầu Sprint 1 (refactor) ngay bây giờ?
3. Nếu B: chỉ add Prisma middleware observability, sẵn sàng làm trong ~30min?
