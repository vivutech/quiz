/**
 * Chẩn đoán (READ-ONLY) hàng "Chấm bài (chờ chấm)".
 *
 * In ra mọi ExamAttempt đang PENDING_GRADING, nhóm theo exam.type, để xác minh
 * bài ÔN LUYỆN (PRACTICE/USER_CUSTOM) có đang lọt vào hàng chờ chấm hay không.
 *
 * - Query A (CŨ): mọi PENDING_GRADING → nhóm theo type (cái API cũ trả về).
 * - Query B (MỚI): PENDING + type∈{MOCK,CONTEST} + !isPreview (cái API mới trả về).
 *
 * KHÔNG ghi gì. Cách chạy (từ backend/):
 *   node scripts/diagnose-pending-grading.cjs
 */

const path = require('path');
const fs = require('fs');

function loadEnv() {
  const root = path.join(__dirname, '..', '..', '.env');
  const local = path.join(__dirname, '..', '.env');
  if (fs.existsSync(root)) require('dotenv').config({ path: root });
  if (fs.existsSync(local)) require('dotenv').config({ path: local });
}

async function main() {
  loadEnv();
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const all = await prisma.examAttempt.findMany({
      where: { status: 'PENDING_GRADING' },
      select: {
        id: true,
        isPreview: true,
        user: { select: { fullName: true, email: true } },
        exam: { select: { title: true, type: true, aiAutoGradeEssay: true } },
        attemptDetails: {
          where: { teacherComment: { startsWith: '[AI' } },
          select: { id: true },
        },
      },
      orderBy: { endTime: 'desc' },
    });

    console.log(`\n=== QUERY A (API CŨ) — tất cả PENDING_GRADING: ${all.length} bài ===`);
    const byType = {};
    for (const a of all) {
      byType[a.exam.type] = (byType[a.exam.type] || 0) + 1;
    }
    console.log('  Phân theo loại đề:', JSON.stringify(byType));
    for (const a of all) {
      const who = a.user?.fullName || a.user?.email || '?';
      const flags = [
        a.isPreview ? 'PREVIEW' : null,
        a.exam.aiAutoGradeEssay ? 'autoGrade=ON' : 'autoGrade=OFF',
        a.attemptDetails.length ? `${a.attemptDetails.length} câu AI` : 'chưa AI chấm',
      ]
        .filter(Boolean)
        .join(', ');
      console.log(`  • [${a.exam.type}] "${a.exam.title}" — ${who} (${flags})`);
    }

    const filtered = all.filter(
      (a) => !a.isPreview && (a.exam.type === 'MOCK' || a.exam.type === 'CONTEST'),
    );
    console.log(
      `\n=== QUERY B (API MỚI) — chỉ MOCK/CONTEST, !preview: ${filtered.length} bài ===`,
    );
    for (const a of filtered) {
      const who = a.user?.fullName || a.user?.email || '?';
      console.log(`  • [${a.exam.type}] "${a.exam.title}" — ${who}`);
    }

    const leaked = all.filter(
      (a) => a.exam.type === 'PRACTICE' || a.exam.type === 'USER_CUSTOM',
    );
    console.log(
      `\n=== KẾT LUẬN: ${leaked.length} bài ÔN LUYỆN đang lọt vào hàng chờ chấm (sẽ bị loại sau fix) ===`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
