/**
 * Backfill script — Phase 2 (content taxonomy migration).
 *
 * 1. Tạo 1 default Chapter ("Chưa phân loại") cho mỗi Subject hiện có.
 * 2. Backfill Question.chapter_id từ Question.topic_id qua default chapter của subject đó.
 * 3. Backfill AttemptDetail snapshot fields (chapter_id_at_attempt, chapter_name_snapshot,
 *    subject_id_at_attempt, subject_name_snapshot).
 *
 * Idempotent: chạy lại nhiều lần OK. Mỗi step kiểm tra IS NULL trước khi update.
 *
 * Usage:
 *   DATABASE_URL=postgresql://... node backend/scripts/backfill-chapter-ids.cjs
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const BATCH_SIZE = 5000;
const SLEEP_MS = 100;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function step1_createDefaultChapters() {
  console.log('\n=== Step 1: Tạo default chapter cho mỗi Subject ===');
  // SELECT subjects KHÔNG có default chapter; INSERT default chapter.
  const result = await prisma.$executeRaw`
    INSERT INTO chapters (id, subject_id, code, name, is_default, status, order_index, created_at, updated_at)
    SELECT
      gen_random_uuid(),
      t.id,
      'DEFAULT',
      'Chưa phân loại',
      true,
      'ACTIVE'::chapter_status,
      0,
      now(),
      now()
    FROM topics t
    WHERE NOT EXISTS (
      SELECT 1 FROM chapters c WHERE c.subject_id = t.id AND c.is_default = true
    )
  `;
  console.log(`✅ Tạo ${result} default chapters`);
}

async function step2_backfillQuestionChapterId() {
  console.log('\n=== Step 2: Backfill question.chapter_id ===');

  // First check total to process
  const before = await prisma.question.count({ where: { chapterId: null } });
  console.log(`   Còn ${before} questions chưa có chapter_id`);
  if (before === 0) {
    console.log('   → Skip (đã backfill hết)');
    return;
  }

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
    console.log(`   Backfilled ${total}/${before}...`);
    await sleep(SLEEP_MS);
  }
  console.log(`✅ Backfilled ${total} questions`);

  // Verify
  const after = await prisma.question.count({ where: { chapterId: null } });
  if (after > 0) {
    console.warn(`⚠️  Còn ${after} questions chưa có chapter_id (subject của chúng không có default chapter?)`);
  } else {
    console.log('✅ 100% questions có chapter_id');
  }
}

async function step3_backfillAttemptDetailSnapshots() {
  console.log('\n=== Step 3: Backfill attempt_details snapshots ===');

  const before = await prisma.attemptDetail.count({
    where: { chapterIdAtAttempt: null },
  });
  console.log(`   Còn ${before} attempt_details chưa snapshot`);
  if (before === 0) {
    console.log('   → Skip');
    return;
  }

  let total = 0;
  while (true) {
    const result = await prisma.$executeRaw`
      WITH batch AS (
        SELECT ad.id,
               q.chapter_id,
               c.name AS chapter_name,
               c.subject_id,
               t.name AS subject_name
        FROM attempt_details ad
        JOIN questions q ON q.id = ad.question_id
        LEFT JOIN chapters c ON c.id = q.chapter_id
        LEFT JOIN topics t ON t.id = c.subject_id
        WHERE ad.chapter_id_at_attempt IS NULL
        LIMIT 1000
      )
      UPDATE attempt_details ad
      SET chapter_id_at_attempt = b.chapter_id,
          chapter_name_snapshot = b.chapter_name,
          subject_id_at_attempt = b.subject_id,
          subject_name_snapshot = b.subject_name
      FROM batch b
      WHERE ad.id = b.id
    `;
    if (result === 0) break;
    total += result;
    console.log(`   Backfilled ${total}/${before}...`);
    await sleep(SLEEP_MS);
  }
  console.log(`✅ Backfilled ${total} attempt_details`);
}

async function main() {
  console.log('🚀 Phase 2: Chapter taxonomy backfill\n');
  console.log('   Database:', process.env.DATABASE_URL?.replace(/:[^:@]+@/, ':***@') || 'default');

  try {
    await step1_createDefaultChapters();
    await step2_backfillQuestionChapterId();
    await step3_backfillAttemptDetailSnapshots();
    console.log('\n✅ Done. Có thể chạy lại safely (idempotent).');
  } catch (err) {
    console.error('\n❌ Backfill failed:', err);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main();
