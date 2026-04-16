const { PrismaClient } = require('@prisma/client');

function makeUniqueId(base, n, maxLen = 120) {
  const suffix = `~${n}`;
  const b = String(base || '').trim();
  if (!b) return '';
  const keep = Math.max(1, maxLen - suffix.length);
  return `${b.slice(0, keep)}${suffix}`;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const dups = await prisma.question.groupBy({
      by: ['sourceQuestionId'],
      where: { sourceQuestionId: { not: null } },
      _count: { _all: true },
      having: { sourceQuestionId: { _count: { gt: 1 } } },
    });

    console.log(`Duplicate sourceQuestionId groups: ${dups.length}`);
    for (const g of dups.slice(0, 50)) {
      console.log(`- ${g.sourceQuestionId} (${g._count._all})`);
    }
    if (!dups.length) return;

    let changed = 0;
    for (const g of dups) {
      const id = g.sourceQuestionId;
      if (!id) continue;
      const rows = await prisma.question.findMany({
        where: { sourceQuestionId: id },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true, sourceQuestionId: true },
      });
      if (rows.length <= 1) continue;

      // Giữ bản ghi đầu tiên; đổi các bản ghi phía sau thành ID~2, ID~3...
      for (let i = 1; i < rows.length; i++) {
        const next = makeUniqueId(id, i + 1, 120);
        await prisma.question.update({
          where: { id: rows[i].id },
          data: { sourceQuestionId: next },
        });
        changed += 1;
      }
    }
    console.log(`Updated rows: ${changed}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

