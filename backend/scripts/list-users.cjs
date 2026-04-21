const fs = require('fs');
const path = require('path');

function loadEnv(file) {
  try {
    const content = fs.readFileSync(file, 'utf8');
    for (const line of content.split(/\r?\n/)) {
      const s = line.trim();
      if (!s || s.startsWith('#')) continue;
      const idx = s.indexOf('=');
      if (idx === -1) continue;
      const key = s.slice(0, idx);
      let val = s.slice(idx + 1);
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch (e) {
    // ignore
  }
}

loadEnv(path.join(__dirname, '..', '.env'));

const { PrismaClient } = require('@prisma/client');

(async () => {
  const prisma = new PrismaClient();
  try {
    const users = await prisma.user.findMany({
      select: { email: true, fullName: true, role: true, departmentId: true, status: true },
      orderBy: { email: 'asc' },
    });
    for (const u of users) {
      console.log(`${u.email} | ${u.fullName} | ${u.role} | dept=${u.departmentId} | status=${u.status}`);
    }
  } catch (e) {
    console.error(e);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
})();
