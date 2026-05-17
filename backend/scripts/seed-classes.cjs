/**
 * Seed Classes & Assignments — dữ liệu mẫu cho hệ thống quản lý lớp học.
 *
 * Tạo:
 *   - 3 khoá học (TOEIC 600+, IELTS 6.5, Tiếng Anh giao tiếp)
 *   - 2 lớp / khoá (6 lớp tổng)
 *   - ~8 học viên / lớp (~48 học viên — tạo mới user nếu thiếu)
 *   - 4 tuần lộ trình / lớp
 *   - Mỗi lớp: 2 ASSIGNMENT (1 còn hạn / 1 đã quá) + 1 MOCK_SET + 3 PRACTICE_POOL + 4 WEEKLY_PLAN
 *   - Vài ExamAttempt COMPLETED để dân trang Tiến độ + Leaderboard
 *
 * IDEMPOTENT: chạy nhiều lần an toàn — upsert theo name/email/composite key.
 *
 * Cách chạy:
 *   cd backend && node scripts/seed-classes.cjs
 */

'use strict';

const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');

for (const envName of ['.env', '.env.local', '.env.production']) {
  const p = path.join(__dirname, '..', envName);
  if (fs.existsSync(p)) {
    require('dotenv').config({ path: p });
    console.log(`[env] Loaded ${p}`);
    break;
  }
}

if (!process.env.DATABASE_URL) {
  const rootEnv = path.join(__dirname, '..', '..', '.env');
  if (fs.existsSync(rootEnv)) {
    require('dotenv').config({ path: rootEnv });
    console.log(`[env] Loaded ${rootEnv}`);
  }
}

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// ── Data ─────────────────────────────────────────────────────────────────
const COURSES = [
  {
    name: 'TOEIC 600+',
    description: 'Lộ trình luyện thi TOEIC mục tiêu 600+ — 8 tuần cấp tốc.',
    classes: [
      { name: 'TOEIC 600+ - Lớp T1 (Sáng)', startMonthsAgo: 1 },
      { name: 'TOEIC 600+ - Lớp T2 (Tối)', startMonthsAgo: 1 },
    ],
  },
  {
    name: 'IELTS 6.5',
    description: 'IELTS 6.5 — band trung cao, 4 kỹ năng đồng đều.',
    classes: [
      { name: 'IELTS 6.5 - Lớp I1 (Foundation)', startMonthsAgo: 1 },
      { name: 'IELTS 6.5 - Lớp I2 (Booster)', startMonthsAgo: 1 },
    ],
  },
  {
    name: 'Tiếng Anh giao tiếp',
    description: 'Giao tiếp công việc & du lịch — tập trung speaking + listening.',
    classes: [
      { name: 'Giao tiếp - Lớp G1 (Cơ bản)', startMonthsAgo: 1 },
      { name: 'Giao tiếp - Lớp G2 (Trung cấp)', startMonthsAgo: 1 },
    ],
  },
];

const STUDENT_FIRST_NAMES = [
  'An', 'Bình', 'Châu', 'Dũng', 'Đạt', 'Giang', 'Hà', 'Khánh',
  'Linh', 'Minh', 'Nam', 'Oanh', 'Phúc', 'Quân', 'Sơn', 'Trang',
  'Uyên', 'Việt', 'Yến', 'Thảo', 'Hương', 'Tú', 'Vinh', 'Lan',
];
const STUDENT_LAST_NAMES = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Vũ', 'Đặng'];

const WEEK_TITLES = [
  'Tuần 1: Khởi động & ôn nền tảng',
  'Tuần 2: Kỹ năng đọc hiểu',
  'Tuần 3: Kỹ năng nghe & nói',
  'Tuần 4: Tổng hợp & thi thử',
];

// ── Helpers ─────────────────────────────────────────────────────────────
function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}

function slugifyEmail(name, idx) {
  const base = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '');
  return `${base}.${pad2(idx)}@squiz.local`;
}

async function ensureSeederUser() {
  // Tìm 1 admin/teacher để dùng làm assignedBy + creator.
  const seeder = await prisma.user.findFirst({
    where: { role: { in: ['ADMIN', 'TEACHER'] } },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!seeder) {
    throw new Error('Không có ADMIN/TEACHER nào trong DB. Chạy seed user trước.');
  }
  return seeder.id;
}

async function ensureSampleExams(seederId) {
  // Tìm cả PRACTICE + MOCK riêng để đảm bảo có đủ mỗi loại.
  const [practice, mock] = await Promise.all([
    prisma.exam.findMany({
      where: { status: 'PUBLISHED', reviewState: 'APPROVED', type: 'PRACTICE' },
      take: 10,
      select: { id: true, title: true, type: true },
    }),
    prisma.exam.findMany({
      where: { status: 'PUBLISHED', reviewState: 'APPROVED', type: 'MOCK' },
      take: 4,
      select: { id: true, title: true, type: true },
    }),
  ]);
  const existing = [...practice, ...mock];
  if (practice.length >= 5 && mock.length >= 1) return existing;

  // Tạo thêm đề mẫu để có đủ data.
  const samples = [
    { title: 'Đề ôn tập Reading - Cơ bản', type: 'PRACTICE', timeLimitMins: 30 },
    { title: 'Đề ôn tập Listening - Trung cấp', type: 'PRACTICE', timeLimitMins: 25 },
    { title: 'Đề ôn tập Grammar - Tổng hợp', type: 'PRACTICE', timeLimitMins: 20 },
    { title: 'Đề ôn tập Vocabulary - Chủ đề công việc', type: 'PRACTICE', timeLimitMins: 15 },
    { title: 'Bài tập tuần - Reading skim & scan', type: 'PRACTICE', timeLimitMins: 25 },
    { title: 'Bài tập tuần - Listening note-taking', type: 'PRACTICE', timeLimitMins: 20 },
    { title: 'Đề thi thử mô phỏng - Lần 1', type: 'MOCK', timeLimitMins: 120 },
    { title: 'Đề thi thử mô phỏng - Lần 2', type: 'MOCK', timeLimitMins: 120 },
  ];
  const created = [];
  for (const s of samples) {
    const exists = await prisma.exam.findFirst({ where: { title: s.title } });
    if (exists) {
      created.push(exists);
      continue;
    }
    const ex = await prisma.exam.create({
      data: {
        title: s.title,
        instruction: `Đề mẫu được seed tự động — ${s.title}.`,
        type: s.type,
        status: 'PUBLISHED',
        reviewState: 'APPROVED',
        displayMode: 'ONE_BY_ONE',
        timeLimitMins: s.timeLimitMins,
        createdById: seederId,
      },
    });
    created.push(ex);
  }
  return [...existing, ...created.filter((c) => !existing.find((e) => e.id === c.id))];
}

async function upsertCourse(courseData) {
  const found = await prisma.course.findFirst({ where: { name: courseData.name } });
  if (found) {
    return prisma.course.update({
      where: { id: found.id },
      data: { description: courseData.description },
    });
  }
  return prisma.course.create({
    data: { name: courseData.name, description: courseData.description },
  });
}

async function upsertClass(courseId, def) {
  const found = await prisma.class.findFirst({
    where: { courseId, name: def.name },
  });
  const startsAt = new Date();
  startsAt.setMonth(startsAt.getMonth() - def.startMonthsAgo);
  const endsAt = new Date(startsAt);
  endsAt.setMonth(endsAt.getMonth() + 3);
  if (found) {
    return prisma.class.update({
      where: { id: found.id },
      data: { startsAt, endsAt, status: 'ACTIVE' },
    });
  }
  return prisma.class.create({
    data: {
      courseId,
      name: def.name,
      description: `Lớp ${def.name} thuộc khoá.`,
      startsAt,
      endsAt,
      status: 'ACTIVE',
    },
  });
}

async function upsertStudents(classData, count, courseId, classId) {
  // Đặt tên + email reproducible theo class slug + index để idempotent.
  const classSlug = classData.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '')
    .slice(0, 30);
  const password = await bcrypt.hash('Student@123', 10);

  const students = [];
  for (let i = 1; i <= count; i++) {
    const firstName = STUDENT_FIRST_NAMES[(i * 7) % STUDENT_FIRST_NAMES.length];
    const lastName = STUDENT_LAST_NAMES[i % STUDENT_LAST_NAMES.length];
    const fullName = `${lastName} ${firstName}`;
    const email = `${classSlug}.${pad2(i)}@squiz.local`;

    const existing = await prisma.user.findUnique({ where: { email } });
    let user;
    if (existing) {
      user = await prisma.user.update({
        where: { id: existing.id },
        data: { courseId, classId, status: 'ACTIVE' },
      });
    } else {
      user = await prisma.user.create({
        data: {
          email,
          fullName,
          passwordHash: password,
          role: 'STUDENT',
          status: 'ACTIVE',
          courseId,
          classId,
        },
      });
    }
    // Đảm bảo có ClassMember pivot.
    await prisma.classMember.upsert({
      where: { classId_userId: { classId, userId: user.id } },
      create: { classId, userId: user.id },
      update: {},
    });
    students.push(user);
  }
  return students;
}

async function seedWeeklyPlans(classId, classStartsAt) {
  const out = [];
  for (let i = 0; i < WEEK_TITLES.length; i++) {
    const weekNumber = i + 1;
    const startsAt = new Date(classStartsAt);
    startsAt.setDate(startsAt.getDate() + i * 7);
    const endsAt = new Date(startsAt);
    endsAt.setDate(endsAt.getDate() + 7);
    const existing = await prisma.classWeeklyPlan.findUnique({
      where: { classId_weekNumber: { classId, weekNumber } },
    });
    if (existing) {
      out.push(
        await prisma.classWeeklyPlan.update({
          where: { id: existing.id },
          data: {
            title: WEEK_TITLES[i],
            description: `Nội dung trọng tâm cho ${WEEK_TITLES[i].toLowerCase()}.`,
            startsAt,
            endsAt,
          },
        }),
      );
    } else {
      out.push(
        await prisma.classWeeklyPlan.create({
          data: {
            classId,
            weekNumber,
            title: WEEK_TITLES[i],
            description: `Nội dung trọng tâm cho ${WEEK_TITLES[i].toLowerCase()}.`,
            startsAt,
            endsAt,
          },
        }),
      );
    }
  }
  return out;
}

async function seedAssignments(classId, classStartsAt, exams, seederId) {
  // Chia exam thành nhóm theo type để gán phù hợp.
  const practiceExams = exams.filter((e) => e.type === 'PRACTICE');
  const mockExams = exams.filter((e) => e.type === 'MOCK');
  if (practiceExams.length < 5 || mockExams.length < 1) {
    console.warn(
      `  ⚠ Chỉ có ${practiceExams.length} practice + ${mockExams.length} mock — bỏ qua các slot thiếu`,
    );
  }

  const now = new Date();

  // Để tránh re-add khi đã có, xoá các assignment kiểu seed cũ trước
  // (chỉ những cái có note bắt đầu "[seed]")
  await prisma.examClassAssignment.deleteMany({
    where: { classId, note: { startsWith: '[seed]' } },
  });

  const out = [];

  // 2 ASSIGNMENT: 1 còn hạn (5 ngày tới), 1 đã quá (3 ngày trước)
  if (practiceExams[0]) {
    const upcomingDeadline = new Date(now);
    upcomingDeadline.setDate(upcomingDeadline.getDate() + 5);
    out.push(
      await prisma.examClassAssignment.create({
        data: {
          classId,
          examId: practiceExams[0].id,
          type: 'ASSIGNMENT',
          title: 'Bài tập tuần này',
          isRequired: true,
          startsAt: now,
          endsAt: upcomingDeadline,
          orderIndex: 0,
          note: '[seed] sample upcoming assignment',
          assignedBy: seederId,
        },
      }),
    );
  }
  if (practiceExams[1]) {
    const overdueDeadline = new Date(now);
    overdueDeadline.setDate(overdueDeadline.getDate() - 3);
    const overdueStart = new Date(overdueDeadline);
    overdueStart.setDate(overdueStart.getDate() - 7);
    out.push(
      await prisma.examClassAssignment.create({
        data: {
          classId,
          examId: practiceExams[1].id,
          type: 'ASSIGNMENT',
          title: 'Bài tập tuần trước',
          isRequired: true,
          startsAt: overdueStart,
          endsAt: overdueDeadline,
          orderIndex: 1,
          note: '[seed] sample overdue assignment',
          assignedBy: seederId,
        },
      }),
    );
  }

  // 1 MOCK_SET — mở trong 7 ngày tới, đóng sau 14 ngày
  if (mockExams[0]) {
    const startsAt = new Date(now);
    startsAt.setDate(startsAt.getDate() + 7);
    const endsAt = new Date(now);
    endsAt.setDate(endsAt.getDate() + 14);
    out.push(
      await prisma.examClassAssignment.create({
        data: {
          classId,
          examId: mockExams[0].id,
          type: 'MOCK_SET',
          title: 'Đề thi thử cuối khoá',
          isRequired: false,
          startsAt,
          endsAt,
          orderIndex: 0,
          note: '[seed] sample mock set',
          assignedBy: seederId,
        },
      }),
    );
  }

  // 3 PRACTICE_POOL
  for (let i = 0; i < 3 && i + 2 < practiceExams.length; i++) {
    const ex = practiceExams[i + 2];
    out.push(
      await prisma.examClassAssignment.create({
        data: {
          classId,
          examId: ex.id,
          type: 'PRACTICE_POOL',
          title: null,
          isRequired: false,
          orderIndex: i,
          note: '[seed] practice pool item',
          assignedBy: seederId,
        },
      }),
    );
  }

  // 4 WEEKLY_PLAN — mỗi tuần 1 đề
  for (let i = 0; i < 4 && i < practiceExams.length; i++) {
    const weekNumber = i + 1;
    out.push(
      await prisma.examClassAssignment.create({
        data: {
          classId,
          examId: practiceExams[i].id,
          type: 'WEEKLY_PLAN',
          title: `Tài liệu tuần ${weekNumber}`,
          isRequired: false,
          weekNumber,
          orderIndex: 0,
          note: '[seed] weekly plan item',
          assignedBy: seederId,
        },
      }),
    );
  }

  return out;
}

async function seedFakeAttempts(students, classId, courseId, exams) {
  // Tạo lượt thi giả COMPLETED cho ~70% học viên với score random.
  // Idempotent: chỉ tạo nếu chưa có attempt nào cho exam+user.
  const practiceExams = exams.filter((e) => e.type === 'PRACTICE').slice(0, 3);
  if (practiceExams.length === 0) return 0;

  let created = 0;
  for (const student of students) {
    // Skip 30% học viên ngẫu nhiên (deterministic theo email)
    const skipHash = student.email.charCodeAt(0) + student.email.charCodeAt(1);
    if (skipHash % 10 < 3) continue;

    for (const exam of practiceExams) {
      const existing = await prisma.examAttempt.findFirst({
        where: { userId: student.id, examId: exam.id, classIdAtAttempt: classId },
      });
      if (existing) continue;

      // Score deterministic dựa trên hash của email + examId
      const seed = (student.email + exam.id)
        .split('')
        .reduce((a, c) => a + c.charCodeAt(0), 0);
      const baseScore = 4 + (seed % 60) / 10; // 4.0 - 10.0
      const totalScore = Math.round(baseScore * 100) / 100;

      const startTime = new Date();
      startTime.setDate(startTime.getDate() - (seed % 14));
      const endTime = new Date(startTime);
      endTime.setMinutes(endTime.getMinutes() + 20 + (seed % 30));

      await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: exam.id,
          status: 'COMPLETED',
          totalScore,
          startTime,
          endTime,
          courseIdAtAttempt: courseId,
          classIdAtAttempt: classId,
          isPreview: false,
        },
      });
      created++;
    }
  }
  return created;
}

// ── Main ────────────────────────────────────────────────────────────────
async function main() {
  console.log('▶ Seed Classes & Assignments — bắt đầu');
  const seederId = await ensureSeederUser();
  const exams = await ensureSampleExams(seederId);
  console.log(`  • ${exams.length} đề có sẵn`);

  let totalStudents = 0;
  let totalAssignments = 0;
  let totalAttempts = 0;

  for (const courseDef of COURSES) {
    const course = await upsertCourse(courseDef);
    console.log(`\n📚 Khoá: ${course.name}`);

    for (const classDef of courseDef.classes) {
      const cls = await upsertClass(course.id, classDef);
      console.log(`  ├─ Lớp: ${cls.name}`);

      const students = await upsertStudents(classDef, 8, course.id, cls.id);
      totalStudents += students.length;
      console.log(`  │  • ${students.length} học viên`);

      const weeks = await seedWeeklyPlans(cls.id, cls.startsAt);
      console.log(`  │  • ${weeks.length} tuần lộ trình`);

      const assignments = await seedAssignments(cls.id, cls.startsAt, exams, seederId);
      totalAssignments += assignments.length;
      console.log(`  │  • ${assignments.length} assignments`);

      const attempts = await seedFakeAttempts(students, cls.id, course.id, exams);
      totalAttempts += attempts;
      console.log(`  │  • ${attempts} lượt thi giả`);
    }
  }

  console.log(
    `\n✅ Hoàn tất — ${totalStudents} học viên, ${totalAssignments} assignments, ${totalAttempts} lượt thi`,
  );
  console.log('\nĐăng nhập học viên: <email>@squiz.local / Student@123');
}

main()
  .catch((e) => {
    console.error('❌ Seed thất bại:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
