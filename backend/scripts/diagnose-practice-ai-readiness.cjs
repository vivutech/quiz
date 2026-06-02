/**
 * Chẩn đoán (READ-ONLY) tính khả thi của việc bật AI auto-grade cho đề ÔN LUYỆN
 * và chấm lại các bài đang kẹt PENDING_GRADING.
 *
 * In ra:
 *   1. Các đề PRACTICE/USER_CUSTOM CÓ câu ESSAY: cờ aiAutoGradeEssay hiện tại +
 *      readiness (mọi essay có rubric đủ để AI chấm không).
 *   2. Các bài PRACTICE/USER_CUSTOM đang PENDING_GRADING: số essay, bài làm có
 *      trống không, đề đã sẵn sàng AI chưa.
 *
 * KHÔNG ghi gì. Chạy từ backend/:  node scripts/diagnose-practice-ai-readiness.cjs
 */

const path = require('path');
const fs = require('fs');

function loadEnv() {
  const root = path.join(__dirname, '..', '..', '.env');
  const local = path.join(__dirname, '..', '.env');
  if (fs.existsSync(root)) require('dotenv').config({ path: root });
  if (fs.existsSync(local)) require('dotenv').config({ path: local });
}

/** Replicate validateRubricForAi (ai-grading.service.ts). null = OK chấm được. */
function validateRubricForAi(sampleAnswer, rubric) {
  if (Array.isArray(rubric) && rubric.length > 0) {
    const ok = rubric.every(
      (r) => typeof r?.criterion === 'string' && r.criterion.trim().length > 0,
    );
    if (ok) return null;
  }
  const text = (sampleAnswer ?? '').trim();
  if (!text) return 'Chưa có đáp án mẫu / rubric';
  if (text.length < 60) return 'Đáp án mẫu quá ngắn (<60 ký tự)';
  const hasKeyword = /(rubric|tiêu chí|trọng số|thang điểm|\d+\s*điểm)/i.test(text);
  const hasList = /^\s*[-*•]/m.test(text);
  if (!hasKeyword && !hasList) return 'Đáp án mẫu thiếu tiêu chí chấm rõ ràng';
  return null;
}

function isBlankAnswer(v) {
  if (v == null) return true;
  if (typeof v === 'string') return v.trim().length === 0;
  if (typeof v === 'object') {
    const o = v;
    const t = (o.text ?? '') + (o.richHtml ? o.richHtml.replace(/<[^>]+>/g, '') : '');
    return t.trim().length === 0;
  }
  return false;
}

async function main() {
  loadEnv();
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  try {
    // ── 1. Đề ôn luyện có ESSAY ───────────────────────────────────────────
    const exams = await prisma.exam.findMany({
      where: { type: { in: ['PRACTICE', 'USER_CUSTOM'] } },
      select: {
        id: true,
        title: true,
        aiAutoGradeEssay: true,
        sections: {
          select: {
            examQuestions: {
              select: {
                question: {
                  select: { id: true, type: true, sampleAnswer: true, gradingRubric: true },
                },
              },
            },
          },
        },
      },
    });

    console.log('=== 1. ĐỀ ÔN LUYỆN CÓ CÂU TỰ LUẬN ===');
    let examsWithEssay = 0;
    const readyExamIds = new Set();
    for (const e of exams) {
      const qs = e.sections
        .flatMap((s) => s.examQuestions.map((eq) => eq.question))
        .filter((q) => q && q.type === 'ESSAY');
      if (qs.length === 0) continue;
      examsWithEssay++;
      const invalid = qs
        .map((q) => validateRubricForAi(q.sampleAnswer, q.gradingRubric))
        .filter(Boolean);
      const ready = invalid.length === 0;
      if (ready) readyExamIds.add(e.id);
      console.log(
        `  • "${e.title}" — autoGrade=${e.aiAutoGradeEssay ? 'ON' : 'OFF'}, ` +
          `${qs.length} essay, ${ready ? 'SẴN SÀNG AI ✓' : `${invalid.length} câu THIẾU rubric ✗`}`,
      );
    }
    console.log(`  → ${examsWithEssay} đề ôn luyện có essay; ${readyExamIds.size} đề đủ rubric để AI chấm.`);

    // ── 2. Bài ôn luyện đang PENDING ──────────────────────────────────────
    const attempts = await prisma.examAttempt.findMany({
      where: {
        status: 'PENDING_GRADING',
        isPreview: false,
        exam: { type: { in: ['PRACTICE', 'USER_CUSTOM'] } },
      },
      select: {
        id: true,
        examId: true,
        exam: { select: { title: true, aiAutoGradeEssay: true } },
        attemptDetails: {
          select: {
            studentAnswer: true,
            scoreEarned: true,
            teacherComment: true,
            examAttemptQuestion: { select: { snapshot: true } },
          },
        },
      },
    });

    console.log(`\n=== 2. ${attempts.length} BÀI ÔN LUYỆN ĐANG PENDING ===`);
    let canFinalize = 0;
    for (const a of attempts) {
      const essays = a.attemptDetails.filter(
        (d) => d.examAttemptQuestion?.snapshot?.type === 'ESSAY',
      );
      const ungraded = essays.filter((d) => d.scoreEarned == null);
      const blank = ungraded.filter((d) => isBlankAnswer(d.studentAnswer));
      const examReady = readyExamIds.has(a.examId);
      // AI chấm được nếu: đề ready + câu chưa chấm có bài làm (không trống)
      const gradable = ungraded.length - blank.length;
      const willFinalize = examReady && blank.length === 0 && ungraded.length > 0;
      if (willFinalize) canFinalize++;
      console.log(
        `  • "${a.exam.title}" — ${essays.length} essay (${ungraded.length} chưa chấm, ` +
          `${blank.length} trống), đề ${examReady ? 'ready' : 'CHƯA ready'} → ` +
          `${willFinalize ? 'AI chấm xong sẽ COMPLETED ✓' : 'KHÓ finalize (rubric/bài trống) ✗'}`,
      );
    }
    console.log(
      `\n=== KẾT LUẬN: ${canFinalize}/${attempts.length} bài có thể AI chấm xong → COMPLETED ===`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
