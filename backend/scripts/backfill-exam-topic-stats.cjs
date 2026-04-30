/**
 * Phase A backfill — populate `exam_topic_stats` cho mọi đề đang có câu hỏi
 * và auto-pick `Exam.primary_topic_id` nếu admin chưa chọn thủ công.
 *
 * Logic mirror chính xác `ExamTopicStatsService.recompute()` trong NestJS:
 *   - Slot trực tiếp     → 1 đơn vị/câu hỏi (theo Question.topicId)
 *   - Slot pool random   → mỗi member góp `pickCount / |members|` đơn vị
 *   - sharePct = weight / totalWeight × 100, lưu Decimal(5,2)
 *   - Top topic ≥ 40%    → primaryTopicId = top topic.id
 *   - Dưới 40%           → primaryTopicId = NULL (đề tổng hợp)
 *   - primaryTopicId admin đã set            → KHÔNG override
 *   - primaryTopicId admin set nhưng topic không còn trong đề → reset NULL
 *
 * Idempotent: chạy nhiều lần đều ra cùng kết quả.
 *
 * Cách chạy (từ thư mục `backend/`):
 *   node scripts/backfill-exam-topic-stats.cjs
 *   node scripts/backfill-exam-topic-stats.cjs --reset-manual   # bỏ qua admin override, auto-pick lại tất cả
 *   node scripts/backfill-exam-topic-stats.cjs --dry-run        # chỉ in kế hoạch, không ghi DB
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

function round2(n) {
  return Math.round(n * 100) / 100;
}

async function recomputeOne(prisma, examId, opts) {
  const slots = await prisma.examQuestion.findMany({
    where: { examId },
    select: {
      id: true,
      questionId: true,
      groupId: true,
      question: { select: { topicId: true } },
      group: {
        select: {
          pickCount: true,
          members: { select: { question: { select: { topicId: true } } } },
        },
      },
    },
  });

  const topicWeights = new Map();
  let totalWeight = 0;

  for (const slot of slots) {
    if (slot.questionId && slot.question?.topicId) {
      const tid = slot.question.topicId;
      topicWeights.set(tid, (topicWeights.get(tid) ?? 0) + 1);
      totalWeight += 1;
    } else if (slot.groupId && slot.group) {
      const members = slot.group.members;
      if (members.length === 0) continue;
      const pick = Math.max(1, slot.group.pickCount);
      const perMember = pick / members.length;
      for (const m of members) {
        const tid = m.question?.topicId;
        if (!tid) continue;
        topicWeights.set(tid, (topicWeights.get(tid) ?? 0) + perMember);
        totalWeight += perMember;
      }
    }
  }

  const topicStats = [];
  if (totalWeight > 0) {
    for (const [topicId, weight] of topicWeights) {
      topicStats.push({
        topicId,
        questionCount: Math.round(weight),
        sharePct: round2((weight / totalWeight) * 100),
      });
    }
  }

  // Determine primaryTopicId target
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
    select: { primaryTopicId: true, status: true, title: true },
  });
  if (!exam) return null;

  let nextPrimary = exam.primaryTopicId;
  let primaryAction = 'kept';

  const shouldAutoPick = !exam.primaryTopicId || opts.resetManual;
  if (shouldAutoPick) {
    const top = [...topicStats].sort((a, b) => b.sharePct - a.sharePct)[0];
    nextPrimary =
      top && top.sharePct >= PRIMARY_AUTO_PICK_THRESHOLD_PCT ? top.topicId : null;
    if (nextPrimary !== exam.primaryTopicId) primaryAction = 'auto-picked';
  } else if (exam.primaryTopicId) {
    const stillPresent = topicStats.some(
      (s) => s.topicId === exam.primaryTopicId,
    );
    if (!stillPresent) {
      nextPrimary = null;
      primaryAction = 'cleared (topic missing)';
    }
  }

  if (DRY_RUN) {
    return {
      examId,
      title: exam.title,
      status: exam.status,
      totalQuestions: Math.round(totalWeight),
      topicCount: topicStats.length,
      topicStats,
      primaryTopicId: nextPrimary,
      primaryAction,
      dryRun: true,
    };
  }

  // Apply atomically
  await prisma.$transaction(async (tx) => {
    await tx.examTopicStat.deleteMany({ where: { examId } });
    if (topicStats.length > 0) {
      await tx.examTopicStat.createMany({
        data: topicStats.map((s) => ({
          examId,
          topicId: s.topicId,
          questionCount: s.questionCount,
          sharePct: s.sharePct,
        })),
      });
    }
    if (nextPrimary !== exam.primaryTopicId) {
      await tx.exam.update({
        where: { id: examId },
        data: { primaryTopicId: nextPrimary },
      });
    }
  });

  return {
    examId,
    title: exam.title,
    status: exam.status,
    totalQuestions: Math.round(totalWeight),
    topicCount: topicStats.length,
    topicStats,
    primaryTopicId: nextPrimary,
    primaryAction,
  };
}

async function main() {
  loadEnv();
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();

  console.log('────────────────────────────────────────────────');
  console.log(' Backfill exam_topic_stats — Phase A');
  console.log('────────────────────────────────────────────────');
  if (RESET_MANUAL) console.log('  Mode: --reset-manual (override admin primary picks)');
  if (DRY_RUN) console.log('  Mode: --dry-run (no writes)');
  console.log('  Ngưỡng auto-pick primary:', PRIMARY_AUTO_PICK_THRESHOLD_PCT + '%');
  console.log('');

  await prisma.$connect();

  // Lấy mọi đề có ít nhất 1 slot — đề trống skip vì không có gì để tính.
  const exams = await prisma.exam.findMany({
    where: { examQuestions: { some: {} } },
    select: { id: true, title: true, status: true },
    orderBy: { createdAt: 'asc' },
  });

  console.log(`Tìm thấy ${exams.length} đề có câu hỏi để backfill.\n`);

  let okCount = 0;
  let mixCount = 0; // primaryTopicId NULL sau khi auto-pick
  let primaryCount = 0;
  let totalTopicLinks = 0;
  const failed = [];

  for (let i = 0; i < exams.length; i++) {
    const exam = exams[i];
    try {
      const result = await recomputeOne(prisma, exam.id, {
        resetManual: RESET_MANUAL,
      });
      if (!result) continue;

      okCount += 1;
      totalTopicLinks += result.topicCount;
      if (result.primaryTopicId) primaryCount += 1;
      else mixCount += 1;

      const flag = result.primaryTopicId ? '★' : '◌';
      const line = `[${i + 1}/${exams.length}] ${flag} ${result.examId.slice(0, 8)} (${result.status})  ${result.totalQuestions}c/${result.topicCount}t  ${result.primaryAction}  ${truncate(result.title, 60)}`;
      console.log(line);
    } catch (err) {
      failed.push({ examId: exam.id, title: exam.title, error: err.message });
      console.error(
        `[${i + 1}/${exams.length}] ✗ ${exam.id.slice(0, 8)}  ${truncate(exam.title, 50)}  → ${err.message}`,
      );
    }
  }

  console.log('');
  console.log('────────────────────────────────────────────────');
  console.log(' Tóm tắt');
  console.log('────────────────────────────────────────────────');
  console.log(`  Tổng đề xử lý:        ${okCount}`);
  console.log(`  Có primary topic:     ${primaryCount} (★)`);
  console.log(`  Đề tổng hợp (NULL):   ${mixCount} (◌)`);
  console.log(`  Tổng topic-links:     ${totalTopicLinks}`);
  if (failed.length > 0) {
    console.log(`  Lỗi:                  ${failed.length}`);
    for (const f of failed) console.log(`    - ${f.examId}: ${f.error}`);
  }
  if (DRY_RUN) {
    console.log('');
    console.log('  ⚠ Dry-run — không có thay đổi nào ghi vào DB.');
  }

  await prisma.$disconnect();
  process.exit(failed.length > 0 ? 1 : 0);
}

function truncate(s, n) {
  if (!s) return '';
  return s.length <= n ? s : s.slice(0, n - 1) + '…';
}

main().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
