/**
 * Requeue các bài THI THẬT (MOCK / CONTEST) đã bị AI tự chốt COMPLETED về
 * lại PENDING_GRADING để giáo viên duyệt.
 *
 * Bối cảnh: trước fix AI-2, đề MOCK/CONTEST bật aiAutoGradeEssay → AI chấm hết
 * essay → bài tự finalize COMPLETED → biến mất khỏi "Chờ chấm". Sau fix, bài
 * mới giữ PENDING. Script này xử lý các bài CŨ đã lỡ finalize.
 *
 * Bộ lọc AN TOÀN (chỉ bài AI tự chốt, giáo viên CHƯA từng duyệt):
 *   - isPreview = false
 *   - status = COMPLETED
 *   - exam.type ∈ {MOCK, CONTEST}
 *   - gradedById IS NULL   ← giáo viên chấm tay luôn set field này; AI thì không
 *   - có ≥1 essay (attemptDetail) teacherComment LIKE '[AI%'
 *
 * Hành động khi --apply:
 *   - status: COMPLETED → PENDING_GRADING (bài quay lại "Chờ chấm")
 *   - relabel teacherComment '[AI ...]' → '[AI gợi ý ...]' (đánh dấu là GỢI Ý,
 *     đồng nhất với luồng mới; KHÔNG xoá điểm gợi ý của AI)
 *   - totalScore giữ nguyên (giáo viên finalize qua gradeAttempt sẽ tính lại)
 *
 * Idempotent: chạy lại lần 2 không còn bài nào khớp (đã chuyển PENDING).
 *
 * Cách chạy (từ thư mục backend/):
 *   node scripts/requeue-ai-finalized-real-exams.cjs            # DRY-RUN (chỉ liệt kê)
 *   node scripts/requeue-ai-finalized-real-exams.cjs --apply    # ghi thật
 */

const path = require('path');
const fs = require('fs');

function loadEnv() {
  const root = path.join(__dirname, '..', '..', '.env');
  const local = path.join(__dirname, '..', '.env');
  if (fs.existsSync(root)) require('dotenv').config({ path: root });
  if (fs.existsSync(local)) require('dotenv').config({ path: local });
}

const args = new Set(process.argv.slice(2));
const APPLY = args.has('--apply');

/** Đổi nhãn '[AI ...]' thành '[AI gợi ý ...]'; bỏ qua nếu đã có 'gợi ý'. */
function toSuggestionLabel(comment) {
  if (typeof comment !== 'string') return comment;
  if (comment.includes('[AI gợi ý')) return comment; // đã là gợi ý
  if (comment.startsWith('[AI ')) {
    return '[AI gợi ý ' + comment.slice('[AI '.length);
  }
  return comment;
}

async function main() {
  loadEnv();
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  try {
    console.log(`[requeue] mode=${APPLY ? 'APPLY (WRITE)' : 'DRY-RUN'}`);

    const attempts = await prisma.examAttempt.findMany({
      where: {
        isPreview: false,
        status: 'COMPLETED',
        gradedById: null,
        exam: { type: { in: ['MOCK', 'CONTEST'] } },
        attemptDetails: { some: { teacherComment: { startsWith: '[AI' } } },
      },
      select: {
        id: true,
        userId: true,
        totalScore: true,
        user: { select: { fullName: true, email: true } },
        exam: { select: { title: true, type: true } },
        attemptDetails: {
          where: { teacherComment: { startsWith: '[AI' } },
          select: { id: true, teacherComment: true },
        },
      },
      orderBy: { endTime: 'desc' },
    });

    console.log(`[requeue] tìm thấy ${attempts.length} bài thi thật bị AI tự chốt:\n`);

    for (const a of attempts) {
      const who = a.user?.fullName || a.user?.email || a.userId.slice(0, 8);
      console.log(
        `  • ${a.exam.type.padEnd(7)} "${a.exam.title}" — ${who} ` +
          `(điểm AI=${a.totalScore ?? '—'}, ${a.attemptDetails.length} câu AI)`,
      );
    }

    if (!APPLY) {
      console.log(
        `\n[requeue] DRY-RUN — chưa ghi gì. Chạy lại với --apply để chuyển ${attempts.length} bài về PENDING_GRADING.`,
      );
      return;
    }

    if (attempts.length === 0) {
      console.log('\n[requeue] Không có bài nào cần xử lý.');
      return;
    }

    let ok = 0;
    for (const a of attempts) {
      try {
        await prisma.$transaction(async (tx) => {
          // Relabel từng essay AI → '[AI gợi ý ...]'
          for (const d of a.attemptDetails) {
            const next = toSuggestionLabel(d.teacherComment);
            if (next !== d.teacherComment) {
              await tx.attemptDetail.update({
                where: { id: d.id },
                data: { teacherComment: next },
              });
            }
          }
          // Đưa bài về hàng chờ chấm
          await tx.examAttempt.update({
            where: { id: a.id },
            data: { status: 'PENDING_GRADING' },
          });
        });
        ok++;
      } catch (err) {
        console.error(`[requeue] FAIL attempt=${a.id}:`, err.message);
      }
    }

    console.log(`\n[requeue] XONG — ${ok}/${attempts.length} bài đã chuyển về PENDING_GRADING.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
