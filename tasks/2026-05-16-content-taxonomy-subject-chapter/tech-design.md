# Tech Design — Content Taxonomy Refactor

**Status:** ✅ Ready for implementation
**Date:** 2026-05-16
**Owner:** Tech Lead
**Implements:** [`requirements.md`](./requirements.md) (AC-001 → AC-034)

---

## 1. Architecture overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                      Frontend Layer                                  │
├─────────────────────────────────────────────────────────────────────┤
│  CMS (port 3001)                  │  Website (port 3002)             │
│  - /dashboard/subjects/[id]        │  - /learn/practice/setup         │
│  - /dashboard/questions            │  - /learn/topics/[slug]          │
│  - /dashboard/import (wizard)      │  - /learn/exams/[id]/review      │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼ HTTP /api
┌─────────────────────────────────────────────────────────────────────┐
│                     Backend Layer (NestJS)                           │
├─────────────────────────────────────────────────────────────────────┤
│  topics/         (renamed module — kept dir name for backward URLs)  │
│  chapters/       (NEW)                                               │
│  questions/      (modified — chapterId required, move-chapter API)   │
│  exams/          (modified — RANDOM_CHAPTER composer)                │
│  practice-sessions/  (modified — chapterIds[] support)               │
│  exam-attempts/  (modified — snapshot 4 fields)                      │
│  auth/permissions/   (NEW decorator: @SubjectPermission)             │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼ Prisma
┌─────────────────────────────────────────────────────────────────────┐
│                     PostgreSQL                                       │
├─────────────────────────────────────────────────────────────────────┤
│  topics (Subject)  → chapters (NEW)  → questions                     │
│  exam_topic_stats (renamed ExamSubjectStat)  + exam_chapter_stats   │
│  attempt_details + 4 snapshot cols                                   │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 2. Prisma schema diff

### 2.1 Rename: Topic → Subject (model only, keep table)

```diff
- model Topic {
+ model Subject {
    id         String  @id @default(uuid()) @db.Uuid
    categoryId String  @map("category_id") @db.Uuid
    code       String? @unique @map("code") @db.VarChar(32)
    name       String  @db.VarChar(255)
    // ... existing fields unchanged ...

-   status        TopicStatus @default(ACTIVE)
+   status        SubjectStatus @default(ACTIVE)

    category  Category          @relation(...)
-   questions Question[]
+   /** @deprecated — Sẽ xoá ở Phase 5. Dùng chapter.questions thay thế. */
+   questions Question[]                                    // Phase 1-4: giữ relation
+   chapters  Chapter[]                                     // NEW
-   followers UserTopicFollow[]
+   followers UserSubjectFollow[]                           // renamed
-   primaryExams   Exam[]          @relation("ExamPrimaryTopic")
+   primaryExams   Exam[]          @relation("ExamPrimarySubject")
-   examTopicStats ExamTopicStat[]
+   examSubjectStats ExamSubjectStat[]
-   randomSections ExamSection[]   @relation("ExamSectionRandomTopic")
+   randomSections ExamSection[]   @relation("ExamSectionRandomSubject")

    @@map("topics")  // KHÔNG đổi
  }

- enum TopicStatus { ACTIVE  HIDDEN  ARCHIVED  @@map("topic_status") }
+ enum SubjectStatus { ACTIVE  HIDDEN  ARCHIVED  @@map("topic_status") }  // table enum giữ nguyên
```

### 2.2 Rename: UserTopicFollow → UserSubjectFollow

```diff
- model UserTopicFollow {
+ model UserSubjectFollow {
    userId    String   @map("user_id") @db.Uuid
-   topicId   String   @map("topic_id") @db.Uuid
+   subjectId String   @map("topic_id") @db.Uuid          // KHÔNG đổi cột DB
    createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)

    user    User    @relation(...)
-   topic   Topic   @relation(...)
+   subject Subject @relation(fields: [subjectId], references: [id], onDelete: Cascade)

-   @@id([userId, topicId])
+   @@id([userId, subjectId])
-   @@index([topicId])
+   @@index([subjectId])
    @@map("user_topic_follows")  // KHÔNG đổi
  }
```

### 2.3 NEW: Chapter model

```prisma
enum ChapterStatus {
  ACTIVE
  HIDDEN
  ARCHIVED

  @@map("chapter_status")
}

model Chapter {
  id          String        @id @default(uuid()) @db.Uuid
  subjectId   String        @map("subject_id") @db.Uuid
  /** Mã chương (CH01, CH02, ...). NOT NULL — auto-gen nếu user blank. */
  code        String        @db.VarChar(32)
  name        String        @db.VarChar(255)
  description String?       @db.Text
  /** Ordering trong UI list. Default 0 = chưa sắp xếp. */
  orderIndex  Int           @default(0) @map("order_index")
  /** True = chapter "Chưa phân loại" auto-tạo cho mỗi Subject. */
  isDefault   Boolean       @default(false) @map("is_default")
  status      ChapterStatus @default(ACTIVE)
  createdAt   DateTime      @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt   DateTime      @default(now()) @updatedAt @map("updated_at") @db.Timestamptz(6)

  subject   Subject    @relation(fields: [subjectId], references: [id], onDelete: Restrict)
  questions Question[]

  /** ExamSection RANDOM_CHAPTER reference */
  randomSections    ExamSection[]     @relation("ExamSectionRandomChapter")
  examChapterStats  ExamChapterStat[]

  @@unique([subjectId, code])      // Code unique trong subject
  @@index([subjectId, status])     // List chapters of a subject
  @@index([subjectId, orderIndex]) // UI sort
  @@map("chapters")
}
```

**Partial unique index** (raw SQL trong migration — Prisma chưa hỗ trợ partial unique trong schema DSL):

```sql
CREATE UNIQUE INDEX one_default_chapter_per_subject
  ON chapters(subject_id) WHERE is_default = true;
```

### 2.4 Question: thêm chapterId (Phase 1 nullable)

```diff
  model Question {
    id               String             @id @default(uuid()) @db.Uuid
    type             QuestionType
-   topicId          String             @map("topic_id") @db.Uuid
+   topicId          String             @map("topic_id") @db.Uuid  // Phase 1-4: giữ. Phase 5: drop.
+   /** FK chapter — nullable trong Phase 1. SET NOT NULL ở Phase 4. */
+   chapterId        String?            @map("chapter_id") @db.Uuid

    // ... existing fields ...

-   topic                    Topic                     @relation(...)
+   subject                  Subject?                  @relation("QuestionLegacySubject", fields: [topicId], references: [id], onDelete: Restrict)  // Phase 1-4
+   chapter                  Chapter?                  @relation(fields: [chapterId], references: [id], onDelete: Restrict)  // Phase 1: optional

    @@index([topicId])      // Phase 1-4: giữ. Phase 5: drop.
+   @@index([chapterId])
    @@map("questions")
  }
```

### 2.5 ExamSection: rename + thêm RANDOM_CHAPTER

```diff
  enum ExamSectionMode {
    STATIC
    RANDOM_CURATED
-   RANDOM_TOPIC
+   RANDOM_SUBJECT      // Renamed via ALTER TYPE RENAME VALUE
+   RANDOM_CHAPTER      // NEW

    @@map("exam_section_mode")
  }

  model ExamSection {
    // ... existing fields ...

    /**
     * RANDOM_SUBJECT (cũ: RANDOM_TOPIC) — random K câu trong 1 môn
     */
-   randomTopicId String?       @map("random_topic_id") @db.Uuid
+   randomSubjectId String?     @map("random_topic_id") @db.Uuid    // Cột DB giữ tên
+   /** RANDOM_CHAPTER — random K câu trong 1 chương */
+   randomChapterId String?     @map("random_chapter_id") @db.Uuid

    randomType    QuestionType? @map("random_type")
    randomCount   Int?          @map("random_count")
-   randomTopic   Topic?        @relation("ExamSectionRandomTopic", ...)
+   randomSubject Subject?      @relation("ExamSectionRandomSubject", fields: [randomSubjectId], references: [id], onDelete: Restrict)
+   randomChapter Chapter?      @relation("ExamSectionRandomChapter", fields: [randomChapterId], references: [id], onDelete: Restrict)

    // ...
-   @@index([randomTopicId])
+   @@index([randomSubjectId])
+   @@index([randomChapterId])
  }
```

### 2.6 ExamTopicStat → ExamSubjectStat + thêm ExamChapterStat

```diff
- model ExamTopicStat {
+ model ExamSubjectStat {
    examId        String   @map("exam_id") @db.Uuid
-   topicId       String   @map("topic_id") @db.Uuid
+   subjectId     String   @map("topic_id") @db.Uuid       // Cột DB giữ
    questionCount Int      @map("question_count")
    sharePct      Decimal  @map("share_pct") @db.Decimal(5, 2)
    computedAt    DateTime @default(now()) @map("computed_at") @db.Timestamptz(6)

    exam    Exam    @relation(...)
-   topic   Topic   @relation(...)
+   subject Subject @relation(fields: [subjectId], references: [id], onDelete: Cascade)

-   @@id([examId, topicId])
+   @@id([examId, subjectId])
    @@map("exam_topic_stats")   // table giữ
  }

+ model ExamChapterStat {
+   examId        String   @map("exam_id") @db.Uuid
+   chapterId     String   @map("chapter_id") @db.Uuid
+   questionCount Int      @map("question_count")
+   sharePct      Decimal  @map("share_pct") @db.Decimal(5, 2)
+   computedAt    DateTime @default(now()) @map("computed_at") @db.Timestamptz(6)
+
+   exam    Exam    @relation(fields: [examId], references: [id], onDelete: Cascade)
+   chapter Chapter @relation(fields: [chapterId], references: [id], onDelete: Cascade)
+
+   @@id([examId, chapterId])
+   @@index([chapterId, sharePct(sort: Desc)])
+   @@index([examId])
+   @@map("exam_chapter_stats")
+ }
```

### 2.7 AttemptDetail: 4 snapshot fields

> Spec gọi là "ExamAttemptDetail" nhưng model thực tế tên `AttemptDetail`. Giữ tên model.

```diff
  model AttemptDetail {
    id                    String   @id @default(uuid()) @db.Uuid
    attemptId             String   @map("attempt_id") @db.Uuid
    questionId            String   @map("question_id") @db.Uuid
    examAttemptQuestionId String?  @map("exam_attempt_question_id") @db.Uuid
    studentAnswer         Json?    @map("student_answer") @db.JsonB
    isCorrect             Boolean? @map("is_correct")
    scoreEarned           Decimal? @map("score_earned") @db.Decimal(10, 4)
    teacherComment        String?  @map("teacher_comment")

+   // ── Snapshot taxonomy at attempt time (DEC-9) ────────────────────────
+   /** Chapter của câu hỏi tại thời điểm student làm bài. NULL = data cũ trước Phase 3 backfill. */
+   chapterIdAtAttempt   String? @map("chapter_id_at_attempt") @db.Uuid
+   chapterNameSnapshot  String? @map("chapter_name_snapshot") @db.VarChar(255)
+   subjectIdAtAttempt   String? @map("subject_id_at_attempt") @db.Uuid
+   subjectNameSnapshot  String? @map("subject_name_snapshot") @db.VarChar(255)

    // ...
    @@map("attempt_details")
  }
```

> KHÔNG thêm FK constraint cho `chapterIdAtAttempt` / `subjectIdAtAttempt` — snapshot, không relation. Nếu chapter bị xoá, snapshot vẫn giữ name. Để là plain UUID column.

### 2.8 PracticeSession: rename + thêm chapterIds

```diff
  model PracticeSession {
    id             String                @id @default(uuid()) @db.Uuid
    userId         String                @map("user_id") @db.Uuid
    mode           PracticeMode

-   topicIds       String[]              @map("topic_ids") @db.Uuid
+   subjectIds     String[]              @map("topic_ids") @db.Uuid          // Cột DB giữ
+   /** NEW — nếu có giá trị thì override subjectIds (DEC-13). */
+   chapterIds     String[]              @default([]) @map("chapter_ids") @db.Uuid

    // ... rest unchanged ...
  }
```

### 2.9 Exam: primaryTopicId → primarySubjectId (relation rename)

```diff
  model Exam {
    // ...
-   primaryTopicId String?   @map("primary_topic_id") @db.Uuid
+   primarySubjectId String? @map("primary_topic_id") @db.Uuid          // Cột giữ
-   primaryTopic   Topic?    @relation("ExamPrimaryTopic", ...)
+   primarySubject Subject?  @relation("ExamPrimarySubject", fields: [primarySubjectId], references: [id], onDelete: SetNull)

-   examTopicStats ExamTopicStat[]
+   examSubjectStats ExamSubjectStat[]
+   examChapterStats ExamChapterStat[]
  }
```

---

## 3. Migration SQL — 5 phases

### Phase 0: Prep (KHÔNG động vào schema/DB)
- Tạo `@SubjectPermission` decorator
- Thêm i18n labels vào `frontend/{cms,website}/locales/vi.json`
- Update CMS permissions catalog (gộp `chapters:*` vào `subjects:write`)

### Phase 1: Add nullable columns + Chapter table

File: `backend/prisma/migrations/<ts>_phase1_add_chapter_taxonomy/migration.sql`

```sql
-- 1.1: Tạo bảng chapters
CREATE TABLE chapters (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id      uuid NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,
  code            varchar(32) NOT NULL,
  name            varchar(255) NOT NULL,
  description     text,
  order_index     integer NOT NULL DEFAULT 0,
  is_default      boolean NOT NULL DEFAULT false,
  status          varchar(20) NOT NULL DEFAULT 'ACTIVE',  -- ChapterStatus enum
  created_at      timestamptz(6) NOT NULL DEFAULT now(),
  updated_at      timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT chapters_subject_code_unique UNIQUE (subject_id, code)
);

CREATE INDEX chapters_subject_status_idx ON chapters(subject_id, status);
CREATE INDEX chapters_subject_order_idx ON chapters(subject_id, order_index);

-- 1.2: Partial unique index — 1 default chapter per subject
CREATE UNIQUE INDEX one_default_chapter_per_subject
  ON chapters(subject_id) WHERE is_default = true;

-- 1.3: Create ChapterStatus enum (Postgres native)
CREATE TYPE chapter_status AS ENUM ('ACTIVE', 'HIDDEN', 'ARCHIVED');
ALTER TABLE chapters ALTER COLUMN status TYPE chapter_status USING status::chapter_status;

-- 1.4: Thêm chapter_id nullable vào questions
ALTER TABLE questions ADD COLUMN chapter_id uuid;
ALTER TABLE questions ADD CONSTRAINT questions_chapter_id_fkey
  FOREIGN KEY (chapter_id) REFERENCES chapters(id) ON DELETE RESTRICT;
CREATE INDEX questions_chapter_id_idx ON questions(chapter_id);

-- 1.5: Thêm random_chapter_id vào exam_sections
ALTER TABLE exam_sections ADD COLUMN random_chapter_id uuid;
ALTER TABLE exam_sections ADD CONSTRAINT exam_sections_random_chapter_id_fkey
  FOREIGN KEY (random_chapter_id) REFERENCES chapters(id) ON DELETE RESTRICT;
CREATE INDEX exam_sections_random_chapter_id_idx ON exam_sections(random_chapter_id);

-- 1.6: Thêm 4 snapshot fields vào attempt_details
ALTER TABLE attempt_details
  ADD COLUMN chapter_id_at_attempt uuid,
  ADD COLUMN chapter_name_snapshot varchar(255),
  ADD COLUMN subject_id_at_attempt uuid,
  ADD COLUMN subject_name_snapshot varchar(255);
-- KHÔNG có FK — snapshot lưu plain UUID + denormalized name.

-- 1.7: Thêm chapter_ids vào practice_sessions
ALTER TABLE practice_sessions ADD COLUMN chapter_ids uuid[] NOT NULL DEFAULT ARRAY[]::uuid[];

-- 1.8: Tạo bảng exam_chapter_stats
CREATE TABLE exam_chapter_stats (
  exam_id        uuid NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  chapter_id     uuid NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  question_count integer NOT NULL,
  share_pct      decimal(5, 2) NOT NULL,
  computed_at    timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY (exam_id, chapter_id)
);
CREATE INDEX exam_chapter_stats_chapter_share_idx ON exam_chapter_stats(chapter_id, share_pct DESC);
CREATE INDEX exam_chapter_stats_exam_idx ON exam_chapter_stats(exam_id);
```

**Verify Phase 1**:
```sql
SELECT 'chapters' AS table, count(*) FROM chapters;        -- = 0 (chưa backfill)
SELECT 'questions chapter_id null' AS check, count(*) FROM questions WHERE chapter_id IS NULL;  -- = total questions
```

### Phase 2: Backfill default chapters + populate question.chapter_id

File: `backend/prisma/migrations/<ts>_phase2_backfill_chapters/migration.sql`

```sql
-- 2.1: Tạo default chapter "Chưa phân loại" cho mỗi Subject hiện có
INSERT INTO chapters (id, subject_id, code, name, is_default, status, order_index)
SELECT
  gen_random_uuid(),
  t.id AS subject_id,
  'DEFAULT' AS code,
  'Chưa phân loại' AS name,
  true AS is_default,
  'ACTIVE'::chapter_status AS status,
  0 AS order_index
FROM topics t
WHERE NOT EXISTS (
  SELECT 1 FROM chapters c WHERE c.subject_id = t.id AND c.is_default = true
);
-- Idempotent: chạy lại nhiều lần OK.

-- 2.2: Backfill question.chapter_id từ topic_id qua default chapter — batched
-- Chạy batch 5000 rows mỗi lần để không lock table lâu.
-- Script này nên chạy TỪ APPLICATION, không nhúng vào migration file (Prisma migrate sẽ block).
-- File riêng: backend/scripts/backfill-chapter-ids.cjs
```

File: `backend/scripts/backfill-chapter-ids.cjs`

```javascript
// Idempotent batched backfill — chạy được lúc DB đang serve traffic
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const BATCH_SIZE = 5000;
const SLEEP_MS = 100;

async function main() {
  let total = 0;
  while (true) {
    const result = await prisma.$executeRaw`
      WITH batch AS (
        SELECT q.id, c.id AS chapter_id
        FROM questions q
        JOIN chapters c ON c.subject_id = q.topic_id AND c.is_default = true
        WHERE q.chapter_id IS NULL
        LIMIT ${BATCH_SIZE}
      )
      UPDATE questions q SET chapter_id = b.chapter_id
      FROM batch b WHERE q.id = b.id
    `;
    if (result === 0) break;
    total += result;
    console.log(`Backfilled ${total} questions...`);
    await new Promise((r) => setTimeout(r, SLEEP_MS));
  }
  console.log(`✅ Done. Total: ${total}`);
}
main().finally(() => prisma.$disconnect());
```

**Verify Phase 2**:
```sql
SELECT COUNT(*) FROM questions WHERE chapter_id IS NULL;  -- Phải = 0
SELECT subject_id, COUNT(*) FROM chapters WHERE is_default GROUP BY subject_id HAVING COUNT(*) > 1;  -- Phải = 0 rows
```

### Phase 2.5: Backfill snapshot fields cho AttemptDetail cũ

File: `backend/scripts/backfill-attempt-snapshots.cjs`

```javascript
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const BATCH_SIZE = 1000;

async function main() {
  let total = 0;
  while (true) {
    const result = await prisma.$executeRaw`
      WITH batch AS (
        SELECT ad.id, q.chapter_id, c.name AS chapter_name, c.subject_id, t.name AS subject_name
        FROM attempt_details ad
        JOIN questions q ON q.id = ad.question_id
        LEFT JOIN chapters c ON c.id = q.chapter_id
        LEFT JOIN topics t ON t.id = c.subject_id
        WHERE ad.chapter_id_at_attempt IS NULL
        LIMIT ${BATCH_SIZE}
      )
      UPDATE attempt_details ad
      SET chapter_id_at_attempt = b.chapter_id,
          chapter_name_snapshot = b.chapter_name,
          subject_id_at_attempt = b.subject_id,
          subject_name_snapshot = b.subject_name
      FROM batch b WHERE ad.id = b.id
    `;
    if (result === 0) break;
    total += result;
    console.log(`Backfilled ${total} attempt_details...`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
main().finally(() => prisma.$disconnect());
```

### Phase 3: Rename enum + Chapter CRUD APIs deployed

File: `backend/prisma/migrations/<ts>_phase3_rename_random_topic_enum/migration.sql`

```sql
-- 3.1: ALTER TYPE RENAME VALUE — Postgres 13+ hỗ trợ
ALTER TYPE exam_section_mode RENAME VALUE 'RANDOM_TOPIC' TO 'RANDOM_SUBJECT';
ALTER TYPE exam_section_mode ADD VALUE IF NOT EXISTS 'RANDOM_CHAPTER';

-- 3.2: Rename column random_topic_id → random_subject_id (optional — đã chốt giữ tên cột)
-- KHÔNG đổi cột để giảm rủi ro.
```

> Sau Phase 3 deploy: code mới có `chapters` module live. CMS có UI tạo Chapter. Website chấp nhận `chapterIds` trong PracticeSession.

### Phase 4: Enforce NOT NULL

File: `backend/prisma/migrations/<ts>_phase4_chapter_id_required/migration.sql`

```sql
-- 4.1: Verify trước (script riêng — bằng cách query)
-- SELECT COUNT(*) FROM questions WHERE chapter_id IS NULL;  -- Phải = 0
-- Nếu > 0, ABORT migration.

-- 4.2: ALTER với FK NOT VALID first (instant — không scan table)
ALTER TABLE questions ALTER COLUMN chapter_id SET NOT NULL;
-- Phase 2 đã backfill 100% rows, ALTER này không cần full scan validate.

-- 4.3: FK constraint đã tạo ở Phase 1 với NOT VALID. Validate giờ (async, không lock writes)
-- (Nếu chưa NOT VALID, skip)
```

### Phase 5: Cleanup (DEFERRED 2 sprints)

```sql
-- 5.1: Drop topic_id column
ALTER TABLE questions DROP COLUMN topic_id;
DROP INDEX questions_topic_id_idx;

-- 5.2: Drop primary_topic_id từ exams (nếu chưa dùng nữa)
-- Hoặc rename column primary_topic_id → primary_subject_id (consistency)
```

---

## 4. API Endpoints — Chapter CRUD

### POST /api/chapters

```
Permission: subjects:write + @SubjectPermission('write', body.subjectId)

Request body:
{
  "subjectId": "uuid",
  "code": "CH05",        // Optional — auto-gen "CH<n+1>" nếu blank
  "name": "Chương 5 - Đạo hàm",
  "description": "Mô tả chương",  // Optional
  "orderIndex": 5,                 // Optional, default 0
  "status": "ACTIVE"               // Optional, default ACTIVE
}

Response 201:
{
  "id": "uuid",
  "subjectId": "uuid",
  "code": "CH05",
  "name": "...",
  "description": "...",
  "orderIndex": 5,
  "isDefault": false,
  "status": "ACTIVE",
  "createdAt": "...",
  "updatedAt": "..."
}

Errors:
400 — subjectId không tồn tại / code trùng trong subject / không thể set isDefault=true
403 — thiếu @SubjectPermission scope
```

### GET /api/chapters?subjectId=&status=

```
Permission: subjects:read

Query:
- subjectId: required UUID
- status: optional. Default "ACTIVE". Values: ACTIVE | HIDDEN | ARCHIVED | ALL

Response 200:
{
  "items": [{ /* Chapter */ }, ...],
  "total": 12
}
```

### PATCH /api/chapters/:id

```
Permission: subjects:write + @SubjectPermission('write', chapter.subjectId)

Request body (all optional):
{
  "name": "...",
  "description": "...",
  "orderIndex": 6,
  "status": "HIDDEN"
}

Cannot change: id, subjectId, code, isDefault
```

### DELETE /api/chapters/:id

```
Permission: subjects:write + @SubjectPermission('write', chapter.subjectId)

Errors:
400 — "Còn N câu hỏi thuộc chương này. Hãy chuyển sang chương khác trước."
400 — "Không thể xoá chương mặc định."
```

### PATCH /api/questions/:id/move-chapter

```
Permission: questions:write
Body: { "chapterId": "uuid" }

Side effect: tạo 1 row SystemLog với:
  action = "QUESTION_MOVED"
  metadata: { oldChapterId, newChapterId, questionId }
  userId = current user
```

### POST /api/questions/bulk-move

```
Permission: questions:write
Body: { "questionIds": ["uuid", ...], "targetChapterId": "uuid" }

Atomic transaction. Tạo N SystemLog rows.
```

---

## 5. Subject scope decorator

File: `backend/src/auth/decorators/subject-permission.decorator.ts`

```typescript
import { SetMetadata, applyDecorators, UseGuards } from '@nestjs/common';
import { SubjectScopeGuard } from '../guards/subject-scope.guard';

/**
 * Yêu cầu user có quyền `subjects:<action>` TRÊN Subject cụ thể.
 *
 * @param action read | write | delete
 * @param subjectIdSource Param hoặc body key chứa subjectId
 *   - "body.subjectId" → đọc từ request body
 *   - "params.id"      → đọc từ URL param :id (rồi resolve thành subjectId)
 *
 * @example
 * @SubjectPermission('write', 'body.subjectId')
 * createChapter(@Body() dto) { ... }
 *
 * @SubjectPermission('write', 'params.id', 'chapters')
 * // Đọc chapterId từ params.id → resolve chapter.subjectId
 * updateChapter(@Param('id') id) { ... }
 */
export const SUBJECT_PERM_KEY = 'subjectPermission';

export interface SubjectPermissionConfig {
  action: 'read' | 'write' | 'delete';
  source: string;
  resolver?: 'chapters' | 'questions'; // resolve subjectId via FK
}

export function SubjectPermission(
  action: SubjectPermissionConfig['action'],
  source: string,
  resolver?: SubjectPermissionConfig['resolver'],
) {
  return applyDecorators(
    SetMetadata(SUBJECT_PERM_KEY, { action, source, resolver }),
    UseGuards(SubjectScopeGuard),
  );
}
```

File: `backend/src/auth/guards/subject-scope.guard.ts` (skeleton)

```typescript
@Injectable()
export class SubjectScopeGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const config = this.reflector.get<SubjectPermissionConfig>(SUBJECT_PERM_KEY, context.getHandler());
    if (!config) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user; // JwtAuthGuard đã set
    if (!user) throw new UnauthorizedException();

    // ADMIN bypass
    if (user.roles?.includes('ADMIN')) return true;

    // 1. Check global permission first
    const permKey = `subjects:${config.action}`;
    if (!user.permissions?.includes(permKey)) {
      throw new ForbiddenException(`Thiếu quyền ${permKey}`);
    }

    // 2. Resolve subjectId từ request
    let subjectId = this.extract(req, config.source);
    if (config.resolver === 'chapters') {
      const chapter = await this.prisma.chapter.findUnique({
        where: { id: subjectId },
        select: { subjectId: true },
      });
      subjectId = chapter?.subjectId;
    }
    // ... resolver === 'questions' similar

    if (!subjectId) throw new BadRequestException('Không xác định được subject scope');

    // 3. Scope check — teacher chỉ được CRUD subject họ phụ trách
    // (Logic này phụ thuộc business — Phase 0 implement với "ai có subjects:write thì OK"
    //  Phase sau thêm bảng TeacherSubject để map cụ thể)
    return true;
  }

  private extract(req: any, source: string): string | undefined {
    const [obj, key] = source.split('.');
    return req[obj]?.[key];
  }
}
```

> Phase 0 implement decorator framework + global permission check. **Bảng `TeacherSubject` (teacher↔subject scope mapping) defer ra sprint sau** — hiện tại mọi teacher có `subjects:write` đều CRUD được mọi subject (giống pattern admin-global hiện hành).

---

## 6. i18n labels — vi.json

File: `frontend/cms/locales/vi.json` (mới tạo nếu chưa có)
File: `frontend/website/locales/vi.json`

```json
{
  "taxonomy": {
    "category": "Lĩnh vực",
    "subject": "Môn học",
    "subjects": "Các môn học",
    "chapter": "Chương",
    "chapters": "Các chương",
    "question": "Câu hỏi",
    "questions": "Câu hỏi",
    "tag": "Nhãn",
    "course": "Khoá học",
    "class": "Lớp học",
    "default_chapter_name": "Chưa phân loại"
  },
  "chapter": {
    "create": "Tạo chương mới",
    "edit": "Sửa chương",
    "delete": "Xoá chương",
    "delete_blocked_has_questions": "Còn {{count}} câu hỏi thuộc chương này. Hãy chuyển sang chương khác trước khi xoá.",
    "delete_blocked_default": "Không thể xoá chương mặc định của môn học.",
    "code_placeholder": "Để trống để tự sinh CH01, CH02...",
    "status": {
      "ACTIVE": "Đang dùng",
      "HIDDEN": "Đã ẩn",
      "ARCHIVED": "Lưu trữ"
    },
    "moved_audit": "Đã chuyển câu hỏi sang chương khác"
  }
}
```

---

## 7. Sprint breakdown

| Sprint | Phase | Effort | Output |
|--------|-------|--------|--------|
| **S1** (current) | Phase 0 + Phase 1 + Phase 2 | 3-4 days | Schema migrated, default chapters created, backfill done, code chưa đụng vào |
| **S2** | Phase 3 backend (Chapter CRUD APIs) | 3-4 days | API endpoints live + tests AC-007 → AC-019 |
| **S2** | Phase 3 frontend CMS | 3-4 days | UI quản lý chapter trên CMS |
| **S3** | Phase 3 frontend Website | 2-3 days | Practice setup support chapter selector |
| **S3** | Phase 4 enforce + monitoring | 1 day | NOT NULL + soak test |
| **S5** (defer) | Phase 5 cleanup | 1 day | Drop topicId, code refactor |

**Tổng: ~3 sprints (6 tuần)** đến Phase 4. Phase 5 defer.

---

## 8. AC traceability — mapping requirements → test files

| AC | File test (đề xuất) |
|----|---------------------|
| AC-001 | `backend/src/auth/__tests__/jwt.spec.ts` — verify Subject model exports |
| AC-002, 003 | `backend/src/chapters/__tests__/chapters.service.spec.ts` |
| AC-004, 005, 006 | `backend/scripts/__tests__/backfill.spec.ts` |
| AC-007 → AC-011 | `backend/src/chapters/__tests__/chapters.controller.e2e.spec.ts` |
| AC-012 | `frontend/website/e2e/practice-setup.spec.ts` |
| AC-013 → AC-017 | `backend/src/questions/__tests__/questions.service.spec.ts` |
| AC-018 → AC-019 | `backend/src/exams/__tests__/exam-composer.spec.ts` |
| AC-020 → AC-021 | `backend/src/practice-sessions/__tests__/practice-sessions.service.spec.ts` |
| AC-022 → AC-023 | `backend/src/exam-attempts/__tests__/attempt-snapshot.spec.ts` |
| AC-024 → AC-026 | `frontend/cms/e2e/chapter-management.spec.ts` |
| AC-027 → AC-028 | `frontend/website/e2e/chapter-features.spec.ts` |
| AC-029 → AC-031 | `backend/test/performance/migration-load.spec.ts` |
| AC-032 → AC-034 | `frontend/__tests__/i18n-lint.spec.ts` |

---

## 9. Risks & mitigations (technical)

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| ALTER TYPE RENAME VALUE fails với Prisma migrate state diff | Medium | High | Test trên staging với production-size DB. Có rollback SQL viết sẵn. |
| Backfill scripts treo trên DB lớn | Low | Medium | Batch 5000 + sleep 100ms = ~30 phút cho 1M rows. Monitor qua pg_stat_activity. |
| Snapshot backfill tạo orphan rows (chapter_id_at_attempt trỏ vào chapter đã bị xoá) | Very Low | Low | snapshot không có FK — không lỗi. UI handle null gracefully. |
| Code path cũ vẫn gọi `prisma.topic.findMany()` sau rename | High | Build error (compile) | TS sẽ fail build → caught ngay khi `prisma generate`. |
| ExamSection RANDOM_TOPIC trong data cũ break sau enum rename | Medium | Critical | `ALTER TYPE RENAME VALUE` Postgres-native, mọi row tự auto map. Verify post-migration query. |

---

## 10. Implementation order

```
✅ Phase 0: Prep                          (1 day)
   ├─ @SubjectPermission decorator + guard
   ├─ i18n labels in vi.json
   └─ CMS permission catalog update

✅ Phase 1: Schema changes                (1 day)
   ├─ prisma schema diff applied
   ├─ migration SQL phase 1 (no data backfill yet)
   └─ prisma generate + verify TS build

✅ Phase 2: Backfill                      (1 day)
   ├─ Run backfill-chapter-ids.cjs
   ├─ Run backfill-attempt-snapshots.cjs
   └─ Verify counts

⏭️  Phase 3: Backend + Frontend           (1 sprint)
   ├─ Chapter CRUD module + tests
   ├─ Questions module: chapterId required (Phase 1-3 deprecation OK)
   ├─ Exam composer: RANDOM_CHAPTER support
   ├─ PracticeSession DTO: chapterIds
   ├─ ExamAttempt creation hook: snapshot 4 fields
   ├─ CMS UI: chapter management
   └─ Website UI: practice setup chapter selector

⏭️  Phase 4: Enforce                      (1 day)
   ├─ Verify counts (chapter_id IS NULL = 0)
   └─ ALTER chapter_id SET NOT NULL

⏭️  Phase 5: Cleanup                      (DEFER 2 sprints)
   └─ Drop topic_id, refactor queries
```

---

## See also

- [`requirements.md`](./requirements.md) — Business spec (34 AC items)
- [`../../docs/domain-model.md`](../../docs/domain-model.md) — Conceptual model
- [`../../backend/prisma/schema.prisma`](../../backend/prisma/schema.prisma) — Current schema (sẽ update Phase 1)
