/**
 * Production Bootstrap — Khởi tạo DB cho production deploy.
 *
 * Idempotent. Chỉ tạo:
 *   1. Permissions catalog (45 quyền cố định)
 *   2. 3 roles mặc định: ADMIN / TEACHER / STUDENT
 *   3. Role-Permission mapping
 *   4. App settings mặc định
 *   5. 1 admin user khởi tạo (đọc env BOOTSTRAP_ADMIN_EMAIL + BOOTSTRAP_ADMIN_PASSWORD)
 *
 * KHÔNG tạo:
 *   - Demo categories / topics / questions / exams
 *   - Test users (giáo viên/học viên giả)
 *   - Sample contests, daily quests, notifications
 *
 * Cách chạy:
 *   BOOTSTRAP_ADMIN_EMAIL=admin@yourorg.com \
 *   BOOTSTRAP_ADMIN_PASSWORD='YourStrongPwd@2026' \
 *   node scripts/bootstrap-production.cjs
 *
 * Hoặc qua npm script:
 *   npm run bootstrap:prod
 */

const path = require('path');
const fs = require('fs');

// Load .env nếu có (development convenience)
for (const envName of ['.env', '.env.local', '.env.production']) {
  const p = path.join(__dirname, '..', envName);
  if (fs.existsSync(p)) {
    const lines = fs.readFileSync(p, 'utf-8').split('\n');
    for (const line of lines) {
      const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
    }
    break;
  }
}

const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcrypt');

const prisma = new PrismaClient();

// ============================================================================
// PERMISSION CATALOG — full list extracted from production DB.
// Mọi key đều stable, không xoá/đổi sau khi deploy.
// ============================================================================
const PERMISSIONS = [
  ['attempts:preview', 'Lượt thi - thi thử preview (giáo viên)'],
  ['attempts:read', 'Lượt thi - xem (CMS)'],
  ['attempts:start', 'Lượt thi - start'],
  ['attempts:submit', 'Lượt thi - nộp bài'],
  ['attempts:write', 'Lượt thi - lưu bài'],
  ['categories:delete', 'Danh mục - xóa'],
  ['categories:read', 'Danh mục - xem'],
  ['categories:write', 'Danh mục - tạo/sửa'],
  ['contests:create', 'Cuộc thi - tạo'],
  ['contests:delete', 'Cuộc thi - xoá'],
  ['contests:publish', 'Cuộc thi - publish/archive'],
  ['contests:update', 'Cuộc thi - sửa'],
  ['contests:view', 'Cuộc thi - xem'],
  ['departments:delete', 'Đơn vị - xóa'],
  ['departments:read', 'Đơn vị - xem'],
  ['departments:write', 'Đơn vị - tạo/sửa'],
  ['exams:delete', 'Đề thi - xóa'],
  ['exams:publish', 'Đề thi - publish'],
  ['exams:review', 'Đề thi - duyệt'],
  ['exams:write', 'Đề thi - tạo/sửa'],
  ['feedbacks:read', 'Phản hồi - xem'],
  ['feedbacks:resolve', 'Phản hồi - xử lý'],
  ['grading:read', 'Chấm bài - xem'],
  ['grading:write', 'Chấm bài - chấm'],
  ['levels:delete', 'Level - xóa'],
  ['levels:read', 'Level - xem'],
  ['levels:write', 'Level - tạo/sửa'],
  ['media:read', 'Media - xem'],
  ['media:write', 'Media - quản lý'],
  ['questions:delete', 'Câu hỏi - xóa'],
  ['questions:read', 'Câu hỏi - xem'],
  ['questions:review', 'Câu hỏi - duyệt'],
  ['questions:write', 'Câu hỏi - tạo/sửa'],
  ['rbac:read', 'RBAC - xem'],
  ['rbac:write', 'RBAC - chỉnh'],
  ['storage:presign', 'Storage - presign'],
  ['systemLogs:read', 'Nhật ký - xem'],
  ['tags:delete', 'Tag - xóa'],
  ['tags:read', 'Tag - xem'],
  ['tags:write', 'Tag - tạo/sửa'],
  ['topics:delete', 'Chủ đề - xóa'],
  ['topics:read', 'Chủ đề - xem'],
  ['topics:write', 'Chủ đề - tạo/sửa'],
  ['users:read', 'Người dùng - xem'],
  ['users:write', 'Người dùng - quản lý'],
];

// ============================================================================
// ROLES — 3 vai trò mặc định.
// ============================================================================
const ROLES = [
  {
    code: 'ADMIN',
    name: 'Quản trị',
    description: 'Toàn quyền hệ thống',
    // ALL_PERMISSIONS sentinel
    permissions: '__ALL__',
  },
  {
    code: 'TEACHER',
    name: 'Giáo viên',
    description: 'Soạn đề, chấm bài, xem lượt thi',
    permissions: [
      'attempts:preview', 'attempts:read', 'attempts:start', 'attempts:submit', 'attempts:write',
      'categories:read', 'categories:write',
      'contests:create', 'contests:update', 'contests:view',
      'departments:read',
      'exams:write', 'exams:review', 'exams:publish',
      'feedbacks:read', 'feedbacks:resolve',
      'grading:read', 'grading:write',
      'levels:read', 'levels:write',
      'media:read', 'media:write',
      'questions:read', 'questions:write', 'questions:review',
      'storage:presign',
      'tags:read', 'tags:write',
      'topics:read', 'topics:write',
      'users:read',
    ],
  },
  {
    code: 'STUDENT',
    name: 'Học viên',
    description: 'Làm bài thi, xem kết quả',
    permissions: [
      'attempts:start', 'attempts:submit', 'attempts:write',
      'media:read',
      'topics:read',
    ],
  },
];

async function upsertPermissions() {
  console.log('[bootstrap] Upserting permissions…');
  for (const [key, name] of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key },
      create: { key, name },
      update: { name },
    });
  }
  console.log(`[bootstrap]   ${PERMISSIONS.length} permissions OK`);
}

async function upsertRolesAndMappings() {
  console.log('[bootstrap] Upserting roles + permission mappings…');
  const allKeys = PERMISSIONS.map(([k]) => k);
  const allPerms = await prisma.permission.findMany({ where: { key: { in: allKeys } } });
  const permByKey = new Map(allPerms.map((p) => [p.key, p]));

  for (const role of ROLES) {
    const r = await prisma.role.upsert({
      where: { code: role.code },
      create: { code: role.code, name: role.name, description: role.description },
      update: { name: role.name, description: role.description },
    });
    const targetKeys = role.permissions === '__ALL__' ? allKeys : role.permissions;
    // Wipe + re-create role permissions (idempotent)
    await prisma.rolePermission.deleteMany({ where: { roleId: r.id } });
    await prisma.rolePermission.createMany({
      data: targetKeys
        .map((k) => permByKey.get(k))
        .filter(Boolean)
        .map((p) => ({ roleId: r.id, permissionId: p.id })),
      skipDuplicates: true,
    });
    console.log(`[bootstrap]   ${role.code} (${targetKeys.length} perms)`);
  }
}

async function ensureAppSettings() {
  console.log('[bootstrap] Ensuring app_settings…');
  const existing = await prisma.appSetting.findFirst();
  if (existing) {
    console.log('[bootstrap]   app_settings already exists, skipping');
    return;
  }
  await prisma.appSetting.create({
    data: {
      brandName: 'sQUIZ',
      welcomeText: null,
      logoUrl: null,
      maintenance: false,
    },
  });
  console.log('[bootstrap]   app_settings created');
}

async function ensureBootstrapAdmin() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const pwd = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !pwd) {
    console.log('[bootstrap] Skipping admin creation — BOOTSTRAP_ADMIN_EMAIL + BOOTSTRAP_ADMIN_PASSWORD not set');
    console.log('[bootstrap]   (production: set these env vars to auto-create initial admin)');
    return;
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`[bootstrap] Admin ${email} already exists — skip`);
    return;
  }
  const hashed = await hash(pwd, 10);
  const adminRole = await prisma.role.findUniqueOrThrow({ where: { code: 'ADMIN' } });
  const u = await prisma.user.create({
    data: {
      email,
      passwordHash: hashed,
      fullName: 'Administrator',
      role: 'ADMIN',
      status: 'ACTIVE',
      userRoles: { create: [{ roleId: adminRole.id }] },
    },
  });
  console.log(`[bootstrap] Admin user created: ${u.id} | ${email}`);
}

async function main() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  sQUIZ Production Bootstrap');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  await upsertPermissions();
  await upsertRolesAndMappings();
  await ensureAppSettings();
  await ensureBootstrapAdmin();
  console.log('[bootstrap] DONE.');
}

main()
  .catch((e) => { console.error('[bootstrap] FAILED:', e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
