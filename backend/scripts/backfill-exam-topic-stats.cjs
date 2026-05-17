/**
 * Backfill / refresh `exam_topic_stats` cho mọi đề.
 *
 * Phase X — Section + Mode aware:
 *   - STATIC          → mỗi slot 1 đơn vị câu (theo Question.topicId)
 *   - RANDOM_TOPIC    → section.randomCount đơn vị vào section.randomTopicId
 *   - RANDOM_CURATED  → mỗi candidate góp `pickCount / |pool|` đơn vị
 *
 * sharePct = weight / total × 100 (Decimal(5,2))
 * primaryTopicId auto-pick nếu top topic ≥ 40% (admin override giữ nguyên
 * trừ khi gọi --reset-manual).
 *
 * Cách chạy (từ thư mục `backend/`):
 *   node scripts/backfill-exam-topic-stats.cjs
 *   node scripts/backfill-exam-topic-stats.cjs --reset-manual
 *   node scripts/backfill-exam-topic-stats.cjs --dry-run
 */

const path = require('path');
const fs = require('fs');

function loadEnv() {
  const root = path.join(__dirname, '..', '..', '.env');
  const local = path.join(__dirname, '..', '.env');
  if (fs.existsSync(root)) require('dotenv').config({ path: root });
  if (fs.existsSync(local)) require('dotenv').config({ path: local });
}

const PRIMARY_AUTO_PICK_THRESHOLD_PCT = 40;

const args = new Set(process.argv.slice(2));
const RESET_MANUAL = args.has('--reset-manual');
const DRY_RUN = args.has('--dry-run');

function round2(n) { return Math.round(n * 100) / 100; }

async function recomputeOne(prisma, examId, opts) {
  const sections = await prisma.examSection.findMany({
    where: { examId },
    select: {
      id: true,
      mode: true,
      randomTopicId: true,
      randomCount: true,
      pickCount: true,
      examQuestions: {
        where: { questionId: { not: null } },
        select: { question: { select: { topicId: true } } },
      },
    },
  });

  const topicWeights = new Map();
  let total = 0;
  const add = (tid, w) => {
    if (!tid || w <= 0) return;
    topicWeights.set(tid, (topicWeights.get(tid) ?? 0) + w);
    total += w;
  };

  for (const sec of sections) {
    if (sec.mode === 'STATIC') {
      for (const eq of sec.examQuestions) add(eq.question?.topicId, 1);
    } else if (sec.mode === 'RANDOM_TOPIC') {
      add(sec.randomTopicId, sec.randomCount ?? 0);
    } else if (sec.mode === 'RANDOM_CURATED') {
      const pool = sec.examQuestions;
      const pick = sec.pickCount ?? 0;
      if (!pool.length || pick <= 0) continue;
      const per = pick / pool.length;
      for (const eq of pool) add(eq.question?.topicId, per);
    }
  }

  const stats = [];
  if (total > 0) {
    for (const [tid, w] of topicWeights) {
      stats.push({
        topicId: tid,
        questionCount: Math.round(w),
        sharePct: round2((w / total) * 100),
      });
    }
  }

  if (DRY_RUN) {
    console.log(`  [DRY] exam ${examId.slice(0, 8)} → total=${Math.round(total)}, topics=${stats.length}`);
    return { examId, total: Math.round(total), stats };
  }

  await prisma.$transaction(async (tx) => {
    await tx.examTopicStat.deleteMany({ where: { examId } });
    if (stats.length) {
      await tx.examTopicStat.createMany({
        data: stats.map((s) => ({
          examId,
          topicId: s.topicId,
          questionCount: s.questionCount,
          sharePct: s.sharePct.toFixed(2),
        })),
      });
    }

    const exam = await tx.exam.findUnique({
      where: { id: examId },
      select: { primaryTopicId: true },
    });
    if (!exam) return;
    if (RESET_MANUAL || !exam.primaryTopicId) {
      const top = [...stats].sort((a, b) => b.sharePct - a.sharePct)[0];
      const newPrimary = top && top.sharePct >= PRIMARY_AUTO_PICK_THRESHOLD_PCT
        ? top.topicId
        : null;
      if (newPrimary !== exam.primaryTopicId) {
        await tx.exam.update({
          where: { id: examId },
          data: { primaryTopicId: newPrimary },
        });
      }
    } else {
      // Admin override: chỉ reset nếu topic admin set không còn trong đề.
      const stillExists = stats.some((s) => s.topicId === exam.primaryTopicId);
      if (!stillExists) {
        await tx.exam.update({
          where: { id: examId },
          data: { primaryTopicId: null },
        });
      }
    }
  });

  return { examId, total: Math.round(total), stats };
}

async function main() {
  loadEnv();
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  try {
    console.log(`[backfill] mode=${DRY_RUN ? 'DRY-RUN' : 'WRITE'}, resetManual=${RESET_MANUAL}`);
    const exams = await prisma.exam.findMany({ select: { id: true, title: true } });
    console.log(`[backfill] processing ${exams.length} exams…`);
    let processed = 0;
    for (const e of exams) {
      try {
        await recomputeOne(prisma, e.id);
        processed++;
      } catch (err) {
        console.error(`[backfill] FAIL exam=${e.id} title="${e.title}":`, err.message);
      }
    }
    console.log(`[backfill] done — ${processed}/${exams.length} OK`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
