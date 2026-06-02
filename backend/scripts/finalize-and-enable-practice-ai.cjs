/**
 * Dọn dữ liệu ôn luyện (theo quyết định nghiệp vụ chốt với user):
 *
 *   PART A — Finalize các bài ÔN LUYỆN (PRACTICE/USER_CUSTOM) đang kẹt
 *     PENDING_GRADING mà THỰC RA đã chấm xong hết (mọi câu có điểm). Cộng
 *     scoreEarned → totalScore, chuyển status COMPLETED. (Giống logic finalize
 *     sẵn có trong exam-attempts.service.) Bỏ qua bài còn câu chưa chấm.
 *
 *   PART B — Bật aiAutoGradeEssay cho đề ôn luyện CÓ essay + ĐỦ rubric (mọi
 *     essay pass validateRubricForAi) + đang OFF. Đề thiếu rubric KHÔNG bật
 *     (AI sẽ skip → vô nghĩa).
 *
 * Mặc định DRY-RUN (chỉ in). Chạy thật: thêm --apply. Idempotent.
 * Chạy từ backend/:  node scripts/finalize-and-enable-practice-ai.cjs [--apply]
 */

const path = require('path');
const fs = require('fs');

function loadEnv() {
  const root = path.join(__dirname, '..', '..', '.env');
  const local = path.join(__dirname, '..', '.env');
  if (fs.existsSync(root)) require('dotenv').config({ path: root });
  if (fs.existsSync(local)) require('dotenv').config({ path: local });
}

const APPLY = new Set(process.argv.slice(2)).has('--apply');

/** Replicate validateRubricForAi (ai-grading.service.ts). null = OK. */
function validateRubricForAi(sampleAnswer, rubric) {
  if (Array.isArray(rubric) && rubric.length > 0) {
    const ok = rubric.every(
      (r) => typeof r?.criterion === 'string' && r.criterion.trim().length > 0,
    );
    if (ok) return null;
  }
  const text = (sampleAnswer ?? '').trim();
  if (!text) return 'no-rubric';
  if (text.length < 60) return 'too-short';
  const hasKeyword = /(rubric|tiêu chí|trọng số|thang điểm|\d+\s*điểm)/i.test(text);
  const hasList = /^\s*[-*•]/m.test(text);
  if (!hasKeyword && !hasList) return 'no-criteria';
  return null;
}

async function main() {
  loadEnv();
  const { PrismaClient, Prisma } = require('@prisma/client');
  const prisma = new PrismaClient();
  try {
    console.log(`mode = ${APPLY ? 'APPLY (WRITE)' : 'DRY-RUN'}\n`);

    // ── PART A — Finalize bài kẹt ────────────────────────────────────────
    console.log('=== PART A: Finalize bài ôn luyện kẹt PENDING ===');
    const stuck = await prisma.examAttempt.findMany({
      where: {
        status: 'PENDING_GRADING',
        isPreview: false,
        exam: { type: { in: ['PRACTICE', 'USER_CUSTOM'] } },
      },
      select: {
        id: true,
        exam: { select: { title: true } },
        attemptDetails: { select: { id: true, isCorrect: true, scoreEarned: true } },
      },
    });

    let finalizable = 0;
    let skippedStuck = 0;
    for (const a of stuck) {
      const stillPending = a.attemptDetails.some(
        (d) => d.isCorrect == null && d.scoreEarned == null,
      );
      if (stillPending) {
        skippedStuck++;
        console.log(`  ⊘ "${a.exam.title}" — còn câu CHƯA chấm → bỏ qua (vẫn cần chấm)`);
        continue;
      }
      const total = a.attemptDetails.reduce(
        (acc, d) => acc.add(d.scoreEarned ?? new Prisma.Decimal(0)),
        new Prisma.Decimal(0),
      );
      finalizable++;
      console.log(`  ✓ "${a.exam.title}" — finalize, tổng điểm = ${total.toString()}`);
      if (APPLY) {
        await prisma.examAttempt.update({
          where: { id: a.id },
          data: { status: 'COMPLETED', totalScore: total },
        });
      }
    }
    console.log(
      `  → ${finalizable} bài finalize, ${skippedStuck} bài bỏ qua (còn cần chấm).`,
    );

    // ── PART B — Bật aiAutoGradeEssay cho đề ready ───────────────────────
    console.log('\n=== PART B: Bật AI auto-grade cho đề ôn luyện đủ rubric ===');
    const exams = await prisma.exam.findMany({
      where: { type: { in: ['PRACTICE', 'USER_CUSTOM'] }, aiAutoGradeEssay: false },
      select: {
        id: true,
        title: true,
        sections: {
          select: {
            examQuestions: {
              select: {
                question: {
                  select: { type: true, sampleAnswer: true, gradingRubric: true },
                },
              },
            },
          },
        },
      },
    });

    let enabled = 0;
    for (const e of exams) {
      const essays = e.sections
        .flatMap((s) => s.examQuestions.map((eq) => eq.question))
        .filter((q) => q && q.type === 'ESSAY');
      if (essays.length === 0) continue; // không có essay → bỏ qua
      const invalid = essays
        .map((q) => validateRubricForAi(q.sampleAnswer, q.gradingRubric))
        .filter(Boolean);
      if (invalid.length > 0) {
        console.log(`  ⊘ "${e.title}" — ${invalid.length}/${essays.length} essay thiếu rubric → KHÔNG bật`);
        continue;
      }
      enabled++;
      console.log(`  ✓ "${e.title}" — ${essays.length} essay đủ rubric → BẬT aiAutoGradeEssay`);
      if (APPLY) {
        await prisma.exam.update({
          where: { id: e.id },
          data: { aiAutoGradeEssay: true },
        });
      }
    }
    console.log(`  → ${enabled} đề được bật AI auto-grade.`);

    if (!APPLY) {
      console.log('\n[DRY-RUN] Chưa ghi gì. Thêm --apply để thực thi.');
    } else {
      console.log('\n[APPLY] Hoàn tất.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
