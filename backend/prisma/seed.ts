import {
  Prisma,
  PrismaClient,
  QuestionDifficulty,
  QuestionType,
  UserRole,
  UserStatus,
  ExamStatus,
  ExamDisplayMode,
  ExamAttemptStatus,
  FeedbackStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';
import {
  buildAutoSourceQuestionIdPrefix,
  nextAutoSourceQuestionIdFromExisting,
} from '../src/questions/source-question-id.util';

const prisma = new PrismaClient();

const SEED_TAG = 'SEED:';

const d = (v: string | number) => new Prisma.Decimal(v);

async function hash(pw: string) {
  return bcrypt.hash(pw, 10);
}

async function resetSeedBankAndExams() {
  // Reset dữ liệu seed theo "ngân hàng câu hỏi + đề thi" để test (an toàn cho data thật).
  // Chỉ xoá những record mang prefix `SEED:` (title/content/name/code).
  const seedExams = await prisma.exam.findMany({
    where: { title: { startsWith: SEED_TAG } },
    select: { id: true },
  });
  const seedExamIds = seedExams.map((x) => x.id);

  await prisma.$transaction(async (tx) => {
    // Attempts liên quan seed exam (cascade xuống attempt_details, exam_attempt_questions, submission_files)
    if (seedExamIds.length) {
      await tx.examAttempt.deleteMany({ where: { examId: { in: seedExamIds } } });
    }

    // Xoá đề thi seed (cascade xuống sections, exam_questions, groups, group_members, exam_departments)
    await tx.exam.deleteMany({ where: { title: { startsWith: SEED_TAG } } });

    // Xoá liên kết tag của câu seed (question_tags cascade theo question, nhưng xoá trước cho gọn)
    const seedQuestions = await tx.question.findMany({
      where: { content: { startsWith: SEED_TAG } },
      select: { id: true },
    });
    const seedQuestionIds = seedQuestions.map((x) => x.id);
    if (seedQuestionIds.length) {
      // Remove dependent records that reference questions to avoid FK restriction errors.
      await tx.attemptDetail.deleteMany({ where: { questionId: { in: seedQuestionIds } } });
      await tx.examAttemptQuestion.deleteMany({ where: { questionId: { in: seedQuestionIds } } });
      await tx.examQuestionGroupMember.deleteMany({ where: { questionId: { in: seedQuestionIds } } });
      await tx.examQuestion.deleteMany({ where: { questionId: { in: seedQuestionIds } } });
      await tx.questionTag.deleteMany({ where: { questionId: { in: seedQuestionIds } } });

      // Các lượt thi có thể tham chiếu câu hỏi seed dù đề thi không còn là đề seed → phải gỡ FK trước khi xoá question
      await tx.submissionFile.deleteMany({ where: { questionId: { in: seedQuestionIds } } });
      await tx.attemptDetail.deleteMany({ where: { questionId: { in: seedQuestionIds } } });
      await tx.examAttemptQuestion.deleteMany({ where: { questionId: { in: seedQuestionIds } } });
      await tx.question.deleteMany({ where: { id: { in: seedQuestionIds } } });
    }

    // Xoá topic/category seed (phải xoá topic trước)
    await tx.topic.deleteMany({
      where: {
        OR: [{ name: { startsWith: SEED_TAG } }, { code: { startsWith: 'SEED-' } }],
      },
    });
    await tx.category.deleteMany({ where: { name: { startsWith: SEED_TAG } } });
  });
}

async function main() {
  // Làm sạch seed cũ để mỗi lần seed ra bộ dữ liệu đầy đủ, đồng nhất cho test.
  await resetSeedBankAndExams();

  const passAdmin = await hash('Admin@123');
  const passTeacher = await hash('Teacher@123');
  const passStudent = await hash('Student@123');

  // Xóa data cũ của các user seed chính (nếu có) để tránh trùng email hoặc dữ liệu không đồng nhất.
  await prisma.user.deleteMany({ where: { email: 'nam.le@domain.com' } });

  let deptTraining = await prisma.department.findFirst({
    where: { name: 'Phòng Đào tạo' },
  });
  if (!deptTraining) {
    deptTraining = await prisma.department.create({ data: { name: 'Phòng Đào tạo' } });
  }

  let deptIt = await prisma.department.findFirst({
    where: { name: 'Khoa Công nghệ thông tin' },
  });
  if (!deptIt) {
    deptIt = await prisma.department.create({ data: { name: 'Khoa Công nghệ thông tin' } });
  }
  let deptEconomics = await prisma.department.findFirst({ 
    where: { name: 'Khoa Kinh tế' } 
  });
  if (!deptEconomics) {
    deptEconomics = await prisma.department.create({ data: { name: 'Khoa Kinh tế' } });
  }

  // --- 2. TẠO ADMIN ---
  // Tạo tài khoản admin thứ hai (Lê Hoàng Nam)
  const adminLeNam = await prisma.user.upsert({
    where: { email: 'le.nam@squiz.local' },
    update: {
      fullName: 'Lê Hoàng Nam',
      role: UserRole.ADMIN,
      departmentId: deptTraining.id,
      status: UserStatus.ACTIVE,
      passwordHash: passAdmin,
    },
    create: {
      email: 'le.nam@squiz.local',
      passwordHash: passAdmin,
      fullName: 'Lê Hoàng Nam',
      role: UserRole.ADMIN,
      departmentId: deptTraining.id,
      status: UserStatus.ACTIVE,
    },
  });

  // --- 3. TẠO TEACHERS ---
  const teachersData = [
    { name: 'Phạm Thanh Thảo', email: 'thao.pham@squiz.local' },
    { name: 'Nguyễn Minh Đức', email: 'duc.nguyen@squiz.local' },
    { name: 'Trần Thị Hồng Hạnh', email: 'hanh.tran@squiz.local' },
    { name: 'Đặng Anh Tuấn', email: 'tuan.dang@squiz.local' },
    { name: 'Ngô Bảo Châu', email: 'chau.ngo@squiz.local' },
  ];

  let teacher;
  const teacherIds: string[] = [];
  for (const data of teachersData) {
    teacher = await prisma.user.upsert({
      where: { email: data.email },
      update: { fullName: data.name },
      create: {
        email: data.email,
        passwordHash: passTeacher,
        fullName: data.name,
        role: UserRole.TEACHER,
        departmentId: deptIt.id,
        status: UserStatus.ACTIVE,
      },
    });
    teacherIds.push(teacher.id);
  }

  // --- 4. TẠO STUDENTS ---
  const studentsData = [
    { name: 'Bùi Minh Quang', email: 'quang.bui@squiz.local' },
    { name: 'Đỗ Thùy Linh', email: 'linh.do@squiz.local' },
    { name: 'Vũ Hoàng Long', email: 'long.vu@squiz.local' },
    { name: 'Phan Tuyết Mai', email: 'mai.phan@squiz.local' },
    { name: 'Trịnh Quốc Anh', email: 'anh.trinh@squiz.local' },
    { name: 'Lý Gia Hân', email: 'han.ly@squiz.local' },
    { name: 'Dương Văn Thái', email: 'thai.duong@squiz.local' },
    { name: 'Hồ Phương Anh', email: 'anh.ho@squiz.local' },
    { name: 'Đinh Tiến Dũng', email: 'dung.dinh@squiz.local' },
    { name: 'Nguyễn Khánh Huyền', email: 'huyen.nguyen@squiz.local' },
  ];

  let student;
  const studentIds: string[] = [];
  for (const data of studentsData) {
    student = await prisma.user.upsert({
      where: { email: data.email },
      update: { fullName: data.name },
      create: {
        email: data.email,
        passwordHash: passStudent,
        fullName: data.name,
        role: UserRole.STUDENT,
        departmentId: deptIt.id,
        status: UserStatus.ACTIVE,
      },
    });
    studentIds.push(student.id);
  }

  // Một số user đặc biệt để test “đủ case”:
  // - học viên thuộc khoa khác (để xem thống kê theo đơn vị đa dạng)
  // - học viên bị khóa (INACTIVE)
  // - giáo viên không thuộc đơn vị (department null)
  const ecoStudent = await prisma.user.upsert({
    where: { email: 'student.econ@squiz.local' },
    update: {
      fullName: 'Học viên Kinh tế',
      role: UserRole.STUDENT,
      departmentId: deptEconomics.id,
      status: UserStatus.ACTIVE,
      passwordHash: passStudent,
    },
    create: {
      email: 'student.econ@squiz.local',
      passwordHash: passStudent,
      fullName: 'Học viên Kinh tế',
      role: UserRole.STUDENT,
      departmentId: deptEconomics.id,
      status: UserStatus.ACTIVE,
    },
  });
  studentIds.push(ecoStudent.id);

  const inactiveStudent = await prisma.user.upsert({
    where: { email: 'student.inactive@squiz.local' },
    update: {
      fullName: 'Học viên bị khóa',
      role: UserRole.STUDENT,
      departmentId: deptIt.id,
      status: UserStatus.INACTIVE,
      passwordHash: passStudent,
    },
    create: {
      email: 'student.inactive@squiz.local',
      passwordHash: passStudent,
      fullName: 'Học viên bị khóa',
      role: UserRole.STUDENT,
      departmentId: deptIt.id,
      status: UserStatus.INACTIVE,
    },
  });
  studentIds.push(inactiveStudent.id);

  const teacherNoDept = await prisma.user.upsert({
    where: { email: 'teacher.nodept@squiz.local' },
    update: {
      fullName: 'Giáo viên (chưa gán đơn vị)',
      role: UserRole.TEACHER,
      departmentId: null,
      status: UserStatus.ACTIVE,
      passwordHash: passTeacher,
    },
    create: {
      email: 'teacher.nodept@squiz.local',
      passwordHash: passTeacher,
      fullName: 'Giáo viên (chưa gán đơn vị)',
      role: UserRole.TEACHER,
      departmentId: null,
      status: UserStatus.ACTIVE,
    },
  });
  teacherIds.push(teacherNoDept.id);

  // Tạo lại các tài khoản mẫu cũ để đảm bảo các seed/test khác vẫn chạy được (nếu có xoá ở trên).
  student = await prisma.user.upsert({
    where: { email: 'student@squiz.local' },
    update: {
      fullName: 'Học viên mẫu',
      role: UserRole.STUDENT,
      departmentId: deptIt.id,
      status: UserStatus.ACTIVE,
      passwordHash: passStudent,
    },
    create: {
      email: 'student@squiz.local',
      passwordHash: passStudent,
      fullName: 'Học viên mẫu',
      role: UserRole.STUDENT,
      departmentId: deptIt.id,
      status: UserStatus.ACTIVE,
    },
  });

  const adminMain = await prisma.user.upsert({
    where: { email: 'admin@squiz.local' },
    update: {
      fullName: 'Quản trị hệ thống',
      role: UserRole.ADMIN,
      departmentId: deptTraining.id,
      status: UserStatus.ACTIVE,
      passwordHash: passAdmin,
    },
    create: {
      email: 'admin@squiz.local',
      passwordHash: passAdmin,
      fullName: 'Quản trị hệ thống',
      role: UserRole.ADMIN,
      departmentId: deptTraining.id,
      status: UserStatus.ACTIVE,
    },
  });

  teacher = await prisma.user.upsert({
    where: { email: 'teacher@squiz.local' },
    update: {
      fullName: 'Giáo viên mẫu',
      role: UserRole.TEACHER,
      departmentId: deptIt.id,
      status: UserStatus.ACTIVE,
      passwordHash: passTeacher,
    },
    create: {
      email: 'teacher@squiz.local',
      passwordHash: passTeacher,
      fullName: 'Giáo viên mẫu',
      role: UserRole.TEACHER,
      departmentId: deptIt.id,
      status: UserStatus.ACTIVE,
    },
  });

  const student2 = await prisma.user.upsert({
    where: { email: 'student2@squiz.local' },
    update: { passwordHash: passStudent, fullName: 'Học viên thứ hai', role: 'STUDENT', status: 'ACTIVE' },
    create: {
      email: 'student2@squiz.local',
      passwordHash: passStudent,
      fullName: 'Học viên thứ hai',
      role: UserRole.STUDENT,
      departmentId: null,
      status: UserStatus.ACTIVE,
    },
  });

  // RBAC: permissions + roles mặc định (có thể CRUD trong CMS).
  const perms = [
    { key: 'rbac:read', name: 'RBAC - xem' },
    { key: 'rbac:write', name: 'RBAC - chỉnh' },
    { key: 'storage:presign', name: 'Storage - presign' },
    { key: 'categories:read', name: 'Danh mục - xem' },
    { key: 'categories:write', name: 'Danh mục - tạo/sửa' },
    { key: 'categories:delete', name: 'Danh mục - xóa' },
    { key: 'topics:read', name: 'Chủ đề - xem' },
    { key: 'topics:write', name: 'Chủ đề - tạo/sửa' },
    { key: 'topics:delete', name: 'Chủ đề - xóa' },
    { key: 'tags:read', name: 'Tag - xem' },
    { key: 'tags:write', name: 'Tag - tạo/sửa' },
    { key: 'tags:delete', name: 'Tag - xóa' },
    { key: 'questions:read', name: 'Câu hỏi - xem' },
    { key: 'questions:write', name: 'Câu hỏi - tạo/sửa' },
    { key: 'questions:delete', name: 'Câu hỏi - xóa' },
    { key: 'media:read', name: 'Media - xem' },
    { key: 'media:write', name: 'Media - quản lý' },
    { key: 'departments:read', name: 'Đơn vị - xem' },
    { key: 'departments:write', name: 'Đơn vị - tạo/sửa' },
    { key: 'departments:delete', name: 'Đơn vị - xóa' },
    { key: 'feedbacks:read', name: 'Phản hồi - xem' },
    { key: 'feedbacks:resolve', name: 'Phản hồi - xử lý' },
    { key: 'users:read', name: 'Người dùng - xem' },
    { key: 'users:write', name: 'Người dùng - quản lý' },
    { key: 'systemLogs:read', name: 'Nhật ký - xem' },
    { key: 'exams:write', name: 'Đề thi - tạo/sửa' },
    { key: 'exams:delete', name: 'Đề thi - xóa' },
    { key: 'exams:publish', name: 'Đề thi - publish' },
    { key: 'grading:read', name: 'Chấm bài - xem' },
    { key: 'grading:write', name: 'Chấm bài - chấm' },
    { key: 'attempts:read', name: 'Lượt thi - xem (CMS)' },
    { key: 'attempts:start', name: 'Lượt thi - start' },
    { key: 'attempts:write', name: 'Lượt thi - lưu bài' },
    { key: 'attempts:submit', name: 'Lượt thi - nộp bài' },
  ] as const;

  for (const p of perms) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { name: p.name },
      create: { key: p.key, name: p.name },
    });
  }

  const allPermIds = await prisma.permission.findMany({ select: { id: true, key: true } });
  const byKey = new Map(allPermIds.map((p) => [p.key, p.id]));

  async function upsertRole(code: string, name: string, permKeys: string[]) {
    const permIds = permKeys.map((k) => byKey.get(k)).filter(Boolean) as string[];
    const role = await prisma.role.upsert({
      where: { code },
      update: { name },
      create: { code, name },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    if (permIds.length) {
      await prisma.role.update({
        where: { id: role.id },
        data: {
          rolePermissions: { create: permIds.map((pid) => ({ permission: { connect: { id: pid } } })) },
        },
      });
    }
    return role;
  }

  const roleAdmin = await upsertRole(
    'ADMIN',
    'Quản trị',
    perms.map((p) => p.key),
  );
  const roleTeacher = await upsertRole(
    'TEACHER',
    'Giáo viên',
    [
      'rbac:read',
      'storage:presign',
      'categories:read',
      'categories:write',
      'topics:read',
      'topics:write',
      'tags:read',
      'tags:write',
      'questions:read',
      'questions:write',
      'media:read',
      'media:write',
      'departments:read',
      'feedbacks:read',
      'feedbacks:resolve',
      'exams:write',
      'exams:publish',
      'grading:read',
      'grading:write',
      'attempts:read',
    ],
  );
  const roleStudent = await upsertRole(
    'STUDENT',
    'Học viên',
    ['storage:presign', 'attempts:start', 'attempts:write', 'attempts:submit'],
  );

  // Gán role mặc định cho các user seed.
  // Xoá các liên kết role cũ (idempotent) cho toàn bộ user seed (để tránh “thiếu quyền” khi xem CMS).
  const seedUserIdsForRbac = [
    adminMain.id,
    adminLeNam.id,
    teacher.id,
    student.id,
    student2.id,
    ...teacherIds,
    ...studentIds,
  ];
  await prisma.userRoleLink.deleteMany({ where: { userId: { in: [...new Set(seedUserIdsForRbac)] } } });

  const rbacLinks: Array<{ userId: string; roleId: string }> = [
    { userId: adminMain.id, roleId: roleAdmin.id },
    { userId: adminLeNam.id, roleId: roleAdmin.id },
    { userId: teacher.id, roleId: roleTeacher.id },
    ...teacherIds.map((uid) => ({ userId: uid, roleId: roleTeacher.id })),
    { userId: student.id, roleId: roleStudent.id },
    { userId: student2.id, roleId: roleStudent.id },
    ...studentIds.map((uid) => ({ userId: uid, roleId: roleStudent.id })),
  ];
  await prisma.userRoleLink.createMany({ data: rbacLinks, skipDuplicates: true });

  // Default CMS roles/permissions (có thể chỉnh trong CMS và lưu vào DB).
  await prisma.appSetting.upsert({
    where: { key: 'cms_role_permissions' },
    create: {
      key: 'cms_role_permissions',
      value: {
        ADMIN: [
          'bank:read',
          'bank:write',
          'exam:read',
          'exam:write',
          'grading:read',
          'grading:write',
          'media:read',
          'media:write',
          'feedback:read',
          'feedback:resolve',
          'users:read',
          'users:write',
          'systemLogs:read',
          'roles:read',
        ],
        TEACHER: [
          'bank:read',
          'bank:write',
          'exam:read',
          'exam:write',
          'grading:read',
          'grading:write',
          'media:read',
          'media:write',
          'feedback:read',
          'feedback:resolve',
          'roles:read',
        ],
        STUDENT: [],
      } as unknown as Prisma.InputJsonValue,
    },
    update: {},
  });

  let catEn = await prisma.category.findFirst({ where: { name: `${SEED_TAG} Tiếng Anh AI HTT` } });
  if (!catEn) {
    catEn = await prisma.category.create({ data: { name: `${SEED_TAG} Tiếng Anh AI HTT` } });
  }

  let catOffice = await prisma.category.findFirst({ where: { name: `${SEED_TAG} Tin học văn phòng` } });
  if (!catOffice) {
    catOffice = await prisma.category.create({ data: { name: `${SEED_TAG} Tin học văn phòng` } });
  }

  let catCert = await prisma.category.findFirst({ where: { name: 'Chứng chỉ mẫu' } });
  if (!catCert) {
    catCert = await prisma.category.create({ data: { name: 'Chứng chỉ mẫu' } });
  }

  let catIt = await prisma.category.findFirst({ where: { name: `${SEED_TAG} Công nghệ thông tin` } });
  if (!catIt) {
    catIt = await prisma.category.create({ data: { name: `${SEED_TAG} Công nghệ thông tin` } });
  }

  const topicsData: { catId: string; name: string; code: string }[] = [
    { catId: catEn.id, name: `${SEED_TAG} Ngữ pháp`, code: 'SEED-GRAMMAR' },
    { catId: catEn.id, name: `${SEED_TAG} Từ vựng`, code: 'SEED-VOCAB' },
    { catId: catEn.id, name: `${SEED_TAG} Đọc hiểu`, code: 'SEED-READING' },
    { catId: catOffice.id, name: `${SEED_TAG} Microsoft Excel`, code: 'SEED-EXCEL' },
    { catId: catOffice.id, name: `${SEED_TAG} Microsoft Word`, code: 'SEED-WORD' },
    { catId: catCert.id, name: 'Kiến thức chung', code: 'SEED-GENERAL' },
    { catId: catIt.id, name: `${SEED_TAG} Mạng máy tính`, code: 'SEED-NETWORK' },
    { catId: catIt.id, name: `${SEED_TAG} An toàn thông tin`, code: 'SEED-SECURITY' },
    { catId: catIt.id, name: `${SEED_TAG} Cơ sở dữ liệu`, code: 'SEED-DATABASE' },
  ];

  const topics: { id: string; name: string; code: string | null; category: { name: string } }[] = [];
  for (const t of topicsData) {
    let tp = await prisma.topic.findFirst({
      where: { categoryId: t.catId, name: t.name },
      include: { category: { select: { name: true } } },
    });
    if (!tp) {
      tp = await prisma.topic.create({
        data: { categoryId: t.catId, name: t.name, code: t.code },
        include: { category: { select: { name: true } } },
      });
    } else if (tp.code !== t.code) {
      tp = await prisma.topic.update({
        where: { id: tp.id },
        data: { code: t.code },
        include: { category: { select: { name: true } } },
      });
    }
    topics.push(tp);
  }

  const topicGrammar = topics.find((x) => x.name.includes('Ngữ pháp'))!;
  const topicVocab = topics.find((x) => x.name.includes('Từ vựng'))!;
  const topicRead = topics.find((x) => x.name.includes('Đọc hiểu'))!;
  const topicExcel = topics.find((x) => x.name.includes('Excel'))!;
  const topicWord = topics.find((x) => x.name.includes('Word'))!;
  const topicGeneral = topics.find((x) => x.name === 'Kiến thức chung')!;
  const topicNetwork = topics.find((x) => x.name.includes('Mạng máy tính'))!;
  const topicSecurity = topics.find((x) => x.name.includes('An toàn thông tin'))!;
  const topicDatabase = topics.find((x) => x.name.includes('Cơ sở dữ liệu'))!;

  /**
   * =========================
   * Kho câu hỏi "Bảo hiểm"
   * - Mô hình hoá "nhiều kho theo môn học/chứng chỉ/chương trình" bằng Category
   * - Nhóm chủ đề kiến thức (sản phẩm, pháp lý, nghiệp vụ, quy trình bán hàng...) bằng Topic
   * =========================
   */
  let catInsAgent = await prisma.category.findFirst({ where: { name: `${SEED_TAG} BH — Chứng chỉ đại lý` } });
  if (!catInsAgent) {
    catInsAgent = await prisma.category.create({ data: { name: `${SEED_TAG} BH — Chứng chỉ đại lý` } });
  }
  let catInsCompliance = await prisma.category.findFirst({ where: { name: `${SEED_TAG} BH — Tuân thủ & pháp lý` } });
  if (!catInsCompliance) {
    catInsCompliance = await prisma.category.create({ data: { name: `${SEED_TAG} BH — Tuân thủ & pháp lý` } });
  }
  let catInsProgram = await prisma.category.findFirst({ where: { name: `${SEED_TAG} BH — Chương trình đào tạo bán hàng` } });
  if (!catInsProgram) {
    catInsProgram = await prisma.category.create({ data: { name: `${SEED_TAG} BH — Chương trình đào tạo bán hàng` } });
  }

  const insTopicsData: { catId: string; name: string; code: string }[] = [
    { catId: catInsAgent.id, name: `${SEED_TAG} BH / Sản phẩm`, code: 'SEED-BH-PRODUCT' },
    { catId: catInsAgent.id, name: `${SEED_TAG} BH / Nghiệp vụ hợp đồng`, code: 'SEED-BH-POLICY' },
    { catId: catInsCompliance.id, name: `${SEED_TAG} BH / Quy định pháp lý`, code: 'SEED-BH-LAW' },
    { catId: catInsCompliance.id, name: `${SEED_TAG} BH / Đạo đức & tuân thủ`, code: 'SEED-BH-COMPLIANCE' },
    { catId: catInsProgram.id, name: `${SEED_TAG} BH / Quy trình bán hàng`, code: 'SEED-BH-SALES' },
    { catId: catInsProgram.id, name: `${SEED_TAG} BH / Tư vấn nhu cầu & chăm sóc`, code: 'SEED-BH-CARE' },
  ];

  const insTopics: { id: string; name: string; code: string | null; category: { name: string } }[] = [];
  for (const t of insTopicsData) {
    let tp = await prisma.topic.findFirst({
      where: { categoryId: t.catId, name: t.name },
      include: { category: { select: { name: true } } },
    });
    if (!tp) {
      tp = await prisma.topic.create({
        data: { categoryId: t.catId, name: t.name, code: t.code },
        include: { category: { select: { name: true } } },
      });
    } else if (tp.code !== t.code) {
      tp = await prisma.topic.update({
        where: { id: tp.id },
        data: { code: t.code },
        include: { category: { select: { name: true } } },
      });
    }
    insTopics.push(tp);
  }

  const insTopicProducts = insTopics.find((x) => x.name.includes('Sản phẩm'))!;
  const insTopicPolicy = insTopics.find((x) => x.name.includes('Nghiệp vụ'))!;
  const insTopicLaw = insTopics.find((x) => x.name.includes('pháp lý'))!;
  const insTopicCompliance = insTopics.find((x) => x.name.includes('tuân thủ'))!;
  const insTopicSales = insTopics.find((x) => x.name.includes('Quy trình bán hàng'))!;
  const insTopicCare = insTopics.find((x) => x.name.includes('chăm sóc'))!;

  const tagNames = [
    'grammar',
    'vocab',
    'reading',
    'excel',
    'word',
    'basic',
    'office',
    'demo',
    'it',
    'network',
    'security',
    'database',
  ];
  const tags: { id: string; name: string }[] = [];
  for (const name of tagNames) {
    const tg = await prisma.tag.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    tags.push(tg);
  }

  // Tag cho bảo hiểm (không phá các tag cũ)
  const insTagNames = [
    'insurance',
    'bh-sanpham',
    'bh-phaply',
    'bh-nghiepvu',
    'bh-quytrinh',
    'bh-tuanthu',
    'bh-tuvan',
  ];
  for (const name of insTagNames) {
    const tg = await prisma.tag.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    if (!tags.some((t) => t.id === tg.id)) tags.push(tg);
  }

  const tagBy = (n: string) => tags.find((t) => t.name === n)!;
  const topicMetaById = new Map(
    [...topics, ...insTopics].map((t) => [
      t.id,
      { code: t.code, topicName: t.name, categoryName: t.category.name },
    ]),
  );

  async function allocateSeedSourceQuestionId(topicId: string, type: QuestionType) {
    const meta = topicMetaById.get(topicId);
    if (!meta?.code) {
      throw new Error(`Seed topic ${topicId} chưa có code để sinh sourceQuestionId`);
    }
    const prefix = buildAutoSourceQuestionIdPrefix(meta.code, type);
    const existing = await prisma.question.findMany({
      where: { sourceQuestionId: { startsWith: prefix } },
      select: { sourceQuestionId: true },
    });
    return nextAutoSourceQuestionIdFromExisting(
      prefix,
      existing.map((row) => row.sourceQuestionId),
    );
  }

  type QSeed = {
    key: string;
    topicId: string;
    type: QuestionType;
    content: string;
    difficulty: QuestionDifficulty;
    options?: Prisma.InputJsonValue;
    correctAnswer?: Prisma.InputJsonValue;
    sampleAnswer?: string;
    explanation?: string;
    tagNames: string[];
  };

  const qDefs: QSeed[] = [
    {
      key: 'SC1',
      topicId: topicGrammar.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}SC1 Chọn đáp án đúng: "I ___ a student."`,
      difficulty: QuestionDifficulty.EASY,
      options: ['am', 'is', 'are', 'be'],
      correctAnswer: 'A',
      explanation: 'Chủ ngữ I đi với am.',
      tagNames: ['grammar', 'basic'],
    },
    {
      key: 'SC3',
      topicId: topicGrammar.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}SC3 Chọn đáp án đúng: "They ___ soccer every weekend."`,
      difficulty: QuestionDifficulty.EASY,
      options: ['play', 'plays', 'playing', 'played'],
      correctAnswer: 'A',
      explanation: 'They (số nhiều) dùng động từ nguyên mẫu: play.',
      tagNames: ['grammar', 'basic'],
    },
    {
      key: 'GR_M1',
      topicId: topicGrammar.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}GR_M1 Chọn đáp án đúng: "She ___ to school every day."`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['go', 'goes', 'going', 'went'],
      correctAnswer: 'B',
      explanation: 'Ngôi 3 số ít hiện tại đơn: goes.',
      tagNames: ['grammar'],
    },
    {
      key: 'GR_H1',
      topicId: topicGrammar.id,
      type: QuestionType.MULTI_CHOICE,
      content: `${SEED_TAG}GR_H1 Chọn các câu đúng (điều kiện loại 2):`,
      difficulty: QuestionDifficulty.HARD,
      options: [
        'If I were you, I would study more.',
        'If I am you, I will study more.',
        'If he had time, he would help you.',
        'If he has time, he would help you.',
      ],
      correctAnswer: ['A', 'C'],
      explanation: 'Type 2: If + past simple, would + V. (were cho I/he/she).',
      tagNames: ['grammar'],
    },
    {
      key: 'SC2',
      topicId: topicVocab.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}SC2 "Happy" nghĩa là gì?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['buồn', 'vui', 'mệt', 'đói'],
      correctAnswer: 'B',
      explanation: 'Happy = vui, hạnh phúc.',
      tagNames: ['vocab', 'basic'],
    },
    {
      key: 'SC4',
      topicId: topicVocab.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}SC4 "Apple" nghĩa là gì?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['quả táo', 'quả cam', 'quả chuối', 'quả nho'],
      correctAnswer: 'A',
      explanation: 'Apple = quả táo.',
      tagNames: ['vocab', 'basic'],
    },
    {
      key: 'VOC_M1',
      topicId: topicVocab.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}VOC_M1 Từ \"benefit\" nghĩa là gì?`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['lợi ích', 'thách thức', 'phần thưởng', 'chi phí'],
      correctAnswer: 'A',
      explanation: 'benefit = lợi ích.',
      tagNames: ['vocab'],
    },
    {
      key: 'VOC_H1',
      topicId: topicVocab.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}VOC_H1 Chọn từ gần nghĩa nhất với \"inevitable\":`,
      difficulty: QuestionDifficulty.HARD,
      options: ['unavoidable', 'optional', 'uncertain', 'rare'],
      correctAnswer: 'A',
      explanation: 'inevitable ≈ unavoidable.',
      tagNames: ['vocab'],
    },
    {
      key: 'MC1',
      topicId: topicRead.id,
      type: QuestionType.MULTI_CHOICE,
      content: `${SEED_TAG} Chọn các đáp án đúng về thì Hiện tại đơn:`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['Dùng cho thói quen', 'Dùng cho hành động tại thời điểm nói', 'Luôn có dấu -ing', 'Không dùng với động từ to be'],
      correctAnswer: ['A', 'B'],
      explanation: 'Present simple: thói quen, sự thật hiển nhiên; không phải mọi câu đều có -ing.',
      tagNames: ['grammar', 'reading'],
    },
    {
      key: 'ESS1',
      topicId: topicRead.id,
      type: QuestionType.ESSAY,
      content: `${SEED_TAG}ESS1 Viết đoạn ngắn (50 từ) về sở thích của bạn.`,
      difficulty: QuestionDifficulty.MEDIUM,
      sampleAnswer: 'My hobby is reading books because it helps me relax...',
      explanation: 'Chấm theo rubric: nội dung, ngữ pháp, từ vựng.',
      tagNames: ['reading', 'demo'],
    },
    {
      key: 'OFF1',
      topicId: topicExcel.id,
      type: QuestionType.OFFICE_TASK,
      content: `${SEED_TAG} Trong Excel, hàm tính tổng cột A1:A10 là gì?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['=SUM(A1:A10)', '=TOTAL(A1:A10)', '=ADD(A1:A10)', '=COUNT(A1:A10)'],
      correctAnswer: 'A',
      explanation: 'SUM là hàm tổng.',
      tagNames: ['excel', 'office'],
    },
    {
      key: 'OFF2',
      topicId: topicExcel.id,
      type: QuestionType.OFFICE_TASK,
      content: `${SEED_TAG}OFF2 Trong Excel, phím tắt để sửa trực tiếp ô đang chọn là gì?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['F2', 'Ctrl+S', 'Alt+F4', 'Shift+F2'],
      correctAnswer: 'A',
      explanation: 'F2 dùng để edit nội dung ô.',
      tagNames: ['excel', 'office', 'basic'],
    },
    {
      key: 'WORD1',
      topicId: topicWord.id,
      type: QuestionType.OFFICE_TASK,
      content: `${SEED_TAG}WORD1 Trong Word, để căn đều hai lề (Justify) thường dùng phím tắt nào?`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['Ctrl+J', 'Ctrl+E', 'Ctrl+L', 'Ctrl+R'],
      correctAnswer: 'A',
      explanation: 'Ctrl+J = Justify.',
      tagNames: ['word', 'office'],
    },
    {
      key: 'NET1',
      topicId: topicNetwork.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}NET1 (Mạng) Giao thức nào hoạt động ở tầng Transport?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['TCP', 'IP', 'ARP', 'HTTP'],
      correctAnswer: 'A',
      explanation: 'TCP/UDP thuộc Transport; IP thuộc Network.',
      tagNames: ['it', 'network', 'basic'],
    },
    {
      key: 'NET2',
      topicId: topicNetwork.id,
      type: QuestionType.MULTI_CHOICE,
      content: `${SEED_TAG}NET2 (Mạng) Chọn các địa chỉ IP private theo RFC1918:`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['10.0.0.1', '172.16.5.10', '192.168.1.1', '8.8.8.8'],
      correctAnswer: ['A', 'B', 'C'],
      explanation: 'Private: 10/8, 172.16/12, 192.168/16.',
      tagNames: ['it', 'network'],
    },
    {
      key: 'SEC1',
      topicId: topicSecurity.id,
      type: QuestionType.ERROR_IDENTIFICATION,
      content: `${SEED_TAG}SEC1 (ATTT) Tìm điểm sai: "Mật khẩu càng ngắn càng an toàn vì dễ nhớ."`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: [
        'Mật khẩu ngắn thường dễ bị brute-force',
        'Nên dùng passphrase dài',
        'Nên bật MFA',
        'Mật khẩu càng ngắn càng an toàn',
      ],
      correctAnswer: 'D',
      explanation: 'Ngắn không đồng nghĩa an toàn; độ dài + độ khó + MFA quan trọng.',
      tagNames: ['it', 'security'],
    },
    {
      key: 'SEC2',
      topicId: topicSecurity.id,
      type: QuestionType.ESSAY,
      content: `${SEED_TAG}SEC2 (ATTT) Nêu 3 biện pháp bảo vệ tài khoản cá nhân khi dùng hệ thống online.`,
      difficulty: QuestionDifficulty.EASY,
      sampleAnswer: 'Bật MFA, dùng mật khẩu dài/duy nhất, cảnh giác phishing và không chia sẻ OTP.',
      explanation: 'Chấm theo: đủ 3 ý, đúng, thực tế.',
      tagNames: ['it', 'security', 'basic'],
    },
    {
      key: 'DB1',
      topicId: topicDatabase.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}DB1 (CSDL) Mệnh đề nào dùng để lọc dữ liệu trong SQL?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['WHERE', 'SELECT', 'FROM', 'ORDER'],
      correctAnswer: 'A',
      explanation: 'WHERE dùng để filter rows.',
      tagNames: ['it', 'database', 'basic'],
    },
    {
      key: 'DB2',
      topicId: topicDatabase.id,
      type: QuestionType.MULTI_CHOICE,
      content: `${SEED_TAG}DB2 (CSDL) Chọn các thuộc tính của khóa chính (primary key):`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['Duy nhất', 'Không null', 'Có thể trùng', 'Ổn định theo thời gian (tốt nhất)'],
      correctAnswer: ['A', 'B', 'D'],
      explanation: 'Primary key unique + not null; nên chọn giá trị ổn định.',
      tagNames: ['it', 'database'],
    },
    {
      key: 'ERR1',
      topicId: topicGrammar.id,
      type: QuestionType.ERROR_IDENTIFICATION,
      content: `${SEED_TAG}ERR1 Tìm lỗi: "She go to school every day."`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['She → Her', 'go → goes', 'to → at', 'every → each'],
      correctAnswer: 'B',
      explanation: 'She (ngôi 3 số ít) + goes.',
      tagNames: ['grammar'],
    },
    {
      key: 'READ1',
      topicId: topicRead.id,
      type: QuestionType.READING_MC,
      content: `${SEED_TAG} Đọc: "The sun rises in the east." Câu đúng?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['Mặt trời mọc ở phía tây', 'Mặt trời mọc ở phía đông', 'Không có thông tin', 'Mặt trời mọc ở nam'],
      correctAnswer: 'B',
      explanation: 'east = phía đông.',
      tagNames: ['reading', 'vocab'],
    },
    {
      key: 'READ2',
      topicId: topicRead.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}READ2 Từ \"east\" nghĩa là gì?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['phía bắc', 'phía nam', 'phía đông', 'phía tây'],
      correctAnswer: 'C',
      explanation: 'east = phía đông.',
      tagNames: ['reading', 'vocab', 'basic'],
    },
    {
      key: 'READ_M1',
      topicId: topicRead.id,
      type: QuestionType.READING_MC,
      content: `${SEED_TAG}READ_M1 Đọc: \"He decided to postpone the meeting.\" Từ \"postpone\" gần nghĩa với:`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['delay', 'finish', 'cancel', 'announce'],
      correctAnswer: 'A',
      explanation: 'postpone = delay (trì hoãn).',
      tagNames: ['reading'],
    },
    {
      key: 'READ_H1',
      topicId: topicRead.id,
      type: QuestionType.READING_MC,
      content: `${SEED_TAG}READ_H1 Đọc: \"Despite the rain, the event proceeded as planned.\" Ý chính là:`,
      difficulty: QuestionDifficulty.HARD,
      options: [
        'Sự kiện bị hủy vì mưa',
        'Sự kiện vẫn diễn ra theo kế hoạch dù trời mưa',
        'Mưa làm thay đổi kế hoạch hoàn toàn',
        'Không có sự kiện nào diễn ra',
      ],
      correctAnswer: 'B',
      explanation: 'Despite = mặc dù; proceeded as planned = vẫn diễn ra theo kế hoạch.',
      tagNames: ['reading'],
    },
    {
      key: 'LIST1',
      topicId: topicVocab.id,
      type: QuestionType.LISTENING_MC,
      content: `${SEED_TAG}LIST1 (Nghe) Bạn nghe từ "apple". Nghĩa đúng là gì?`,
      difficulty: QuestionDifficulty.EASY,
      // Demo: chưa gắn mediaUrls trong seed (có thể bổ sung file audio qua MinIO sau).
      options: ['quả táo', 'quả cam', 'quả chuối', 'quả nho'],
      correctAnswer: 'A',
      explanation: 'apple = quả táo.',
      tagNames: ['vocab', 'demo'],
    },
    {
      key: 'LEGACY1',
      topicId: topicGeneral.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}LEGACY1 Câu hỏi mẫu: 1 + 1 = ?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['1', '2', '3', '4'],
      correctAnswer: 'B',
      explanation: '1 + 1 = 2, đáp án B.',
      tagNames: ['basic'],
    },

    // =========================
    // BẢO HIỂM — bộ câu hỏi mẫu theo nhóm chủ đề + mức độ
    // =========================
    {
      key: 'BH_P01',
      topicId: insTopicProducts.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}BH_P01 (Sản phẩm - Dễ) Bảo hiểm nhân thọ chủ yếu nhằm mục tiêu nào?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['Bảo vệ tài chính trước rủi ro', 'Đầu tư chứng khoán ngắn hạn', 'Mua sắm tiêu dùng', 'Vay tiêu dùng'],
      correctAnswer: 'A',
      explanation: 'Sản phẩm BHNT tập trung vào bảo vệ tài chính, kèm tích luỹ/đầu tư tuỳ sản phẩm.',
      tagNames: ['insurance', 'bh-sanpham'],
    },
    {
      key: 'BH_P02',
      topicId: insTopicProducts.id,
      type: QuestionType.MULTI_CHOICE,
      content: `${SEED_TAG}BH_P02 (Sản phẩm - TB) Chọn các quyền lợi thường gặp trong hợp đồng bảo hiểm:`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['Tử vong', 'Thương tật toàn bộ vĩnh viễn', 'Nằm viện', 'Miễn phí học đại học bắt buộc'],
      correctAnswer: ['A', 'B', 'C'],
      explanation: 'A/B/C là quyền lợi bảo hiểm phổ biến; D không phải quyền lợi bắt buộc theo mọi sản phẩm.',
      tagNames: ['insurance', 'bh-sanpham'],
    },
    {
      key: 'BH_P03',
      topicId: insTopicProducts.id,
      type: QuestionType.ERROR_IDENTIFICATION,
      content: `${SEED_TAG}BH_P03 (Sản phẩm - Khó) Tìm điểm sai trong phát biểu: "Giá trị hoàn lại luôn bằng tổng phí đã đóng."`,
      difficulty: QuestionDifficulty.HARD,
      options: [
        'Giá trị hoàn lại phụ thuộc điều khoản và thời gian',
        'Có thể thấp hơn phí đã đóng trong giai đoạn đầu',
        'Luôn bằng tổng phí đã đóng',
        'Có thể bị ảnh hưởng bởi chi phí và quyền lợi',
      ],
      correctAnswer: 'C',
      explanation: 'Giá trị hoàn lại không mặc định bằng tổng phí; phụ thuộc sản phẩm, thời gian, chi phí, điều khoản.',
      tagNames: ['insurance', 'bh-sanpham'],
    },
    {
      key: 'BH_L01',
      topicId: insTopicLaw.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}BH_L01 (Pháp lý - Dễ) Khi tư vấn bảo hiểm, nguyên tắc nào giúp đảm bảo minh bạch?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['Cung cấp đầy đủ thông tin, giải thích điều khoản chính', 'Chỉ nêu quyền lợi, bỏ qua loại trừ', 'Hứa chắc chắn lãi', 'Không cần tài liệu minh hoạ'],
      correctAnswer: 'A',
      explanation: 'Tư vấn minh bạch: trình bày quyền lợi, loại trừ, phí, nghĩa vụ, minh hoạ.',
      tagNames: ['insurance', 'bh-phaply', 'bh-tuanthu'],
    },
    {
      key: 'BH_L02',
      topicId: insTopicCompliance.id,
      type: QuestionType.MULTI_CHOICE,
      content: `${SEED_TAG}BH_L02 (Tuân thủ - TB) Chọn các hành vi vi phạm tuân thủ trong bán bảo hiểm:`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['Tư vấn sai lệch, che giấu loại trừ', 'Thu phí không xuất biên nhận', 'Giải thích rõ quyền lợi và nghĩa vụ', 'Tự ý ký thay khách hàng'],
      correctAnswer: ['A', 'B', 'D'],
      explanation: 'A/B/D là vi phạm nghiêm trọng; C là hành vi đúng.',
      tagNames: ['insurance', 'bh-tuanthu', 'bh-quytrinh'],
    },
    {
      key: 'BH_L03',
      topicId: insTopicLaw.id,
      type: QuestionType.ESSAY,
      content: `${SEED_TAG}BH_L03 (Pháp lý - Khó) Trình bày ngắn 3 nguyên tắc bạn áp dụng để giảm rủi ro khiếu nại sau bán.`,
      difficulty: QuestionDifficulty.HARD,
      sampleAnswer:
        '1) Tư vấn trung thực, lưu minh chứng tư vấn. 2) Nhắc khách kê khai trung thực, rà soát thông tin. 3) Bàn giao hợp đồng, giải thích điều khoản loại trừ và quy trình yêu cầu giải quyết quyền lợi.',
      explanation: 'Chấm theo: đủ ý, đúng nghiệp vụ, có minh chứng/ghi nhận.',
      tagNames: ['insurance', 'bh-phaply', 'bh-tuanthu'],
    },
    {
      key: 'BH_OP01',
      topicId: insTopicPolicy.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}BH_OP01 (Nghiệp vụ - Dễ) Kê khai thông tin sức khoẻ khi tham gia bảo hiểm nhằm mục đích gì?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['Đánh giá rủi ro, thẩm định', 'Tăng phí tuỳ ý', 'Làm khó khách hàng', 'Không cần thiết'],
      correctAnswer: 'A',
      explanation: 'Kê khai giúp thẩm định rủi ro, xác định điều kiện chấp nhận bảo hiểm.',
      tagNames: ['insurance', 'bh-nghiepvu'],
    },
    {
      key: 'BH_OP02',
      topicId: insTopicPolicy.id,
      type: QuestionType.MULTI_CHOICE,
      content: `${SEED_TAG}BH_OP02 (Nghiệp vụ - TB) Những yếu tố nào có thể ảnh hưởng đến thẩm định/điều khoản bảo hiểm?`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['Tuổi', 'Nghề nghiệp', 'Tiền sử bệnh', 'Màu áo yêu thích'],
      correctAnswer: ['A', 'B', 'C'],
      explanation: 'Tuổi, nghề nghiệp, sức khoẻ là yếu tố thẩm định; D không liên quan.',
      tagNames: ['insurance', 'bh-nghiepvu'],
    },
    {
      key: 'BH_OP03',
      topicId: insTopicPolicy.id,
      type: QuestionType.ERROR_IDENTIFICATION,
      content: `${SEED_TAG}BH_OP03 (Nghiệp vụ - Khó) Tìm phát biểu sai về loại trừ bảo hiểm:`,
      difficulty: QuestionDifficulty.HARD,
      options: [
        'Loại trừ được nêu trong điều khoản hợp đồng',
        'Tư vấn cần giải thích rõ các loại trừ chính',
        'Loại trừ có thể khác nhau theo sản phẩm/quyền lợi',
        'Có thể bỏ qua loại trừ để chốt sale nhanh',
      ],
      correctAnswer: 'D',
      explanation: 'Không được che giấu/ bỏ qua loại trừ; gây tranh chấp và vi phạm tuân thủ.',
      tagNames: ['insurance', 'bh-nghiepvu', 'bh-tuanthu'],
    },
    {
      key: 'BH_S01',
      topicId: insTopicSales.id,
      type: QuestionType.SINGLE_CHOICE,
      content: `${SEED_TAG}BH_S01 (Quy trình - Dễ) Bước nào nên thực hiện trước khi đề xuất giải pháp bảo hiểm?`,
      difficulty: QuestionDifficulty.EASY,
      options: ['Khảo sát nhu cầu & khả năng tài chính', 'Yêu cầu ký hợp đồng ngay', 'Thu tiền trước', 'Hứa chắc chắn quyền lợi'],
      correctAnswer: 'A',
      explanation: 'Quy trình chuẩn: tìm hiểu nhu cầu → tư vấn → minh hoạ → hoàn tất hồ sơ.',
      tagNames: ['insurance', 'bh-quytrinh', 'bh-tuvan'],
    },
    {
      key: 'BH_S02',
      topicId: insTopicSales.id,
      type: QuestionType.MULTI_CHOICE,
      content: `${SEED_TAG}BH_S02 (Quy trình - TB) Chọn các tài liệu/hoạt động cần có để giảm tranh chấp sau bán:`,
      difficulty: QuestionDifficulty.MEDIUM,
      options: ['Bảng minh hoạ/illustration', 'Biên nhận/hoá đơn thu phí', 'Lưu trao đổi tư vấn (email/chat)', 'Bỏ qua xác nhận thông tin khách'],
      correctAnswer: ['A', 'B', 'C'],
      explanation: 'Minh chứng tư vấn/thu phí giúp minh bạch; D là rủi ro.',
      tagNames: ['insurance', 'bh-quytrinh', 'bh-tuanthu'],
    },
    {
      key: 'BH_C01',
      topicId: insTopicCare.id,
      type: QuestionType.ESSAY,
      content: `${SEED_TAG}BH_C01 (Chăm sóc - TB) Viết 4–6 câu: bạn sẽ chăm sóc khách hàng sau khi phát hành hợp đồng như thế nào?`,
      difficulty: QuestionDifficulty.MEDIUM,
      sampleAnswer:
        'Xác nhận khách đã nhận hợp đồng, nhắc mốc đóng phí, hướng dẫn quy trình giải quyết quyền lợi, cập nhật thay đổi thông tin, và chủ động kiểm tra mức độ hiểu điều khoản quan trọng.',
      explanation: 'Chấm theo: có nhắc bàn giao, đóng phí, QL bảo hiểm, cập nhật thông tin, chăm sóc định kỳ.',
      tagNames: ['insurance', 'bh-tuvan'],
    },
  ];

  const questions: { id: string; key: string }[] = [];

  for (const q of qDefs) {
    const topicMeta = topicMetaById.get(q.topicId);
    const poolPath = topicMeta ? `${topicMeta.categoryName} / ${topicMeta.topicName}` : null;
    const existing = await prisma.question.findFirst({
      where: { content: { startsWith: `${SEED_TAG}${q.key}` } },
    });
    const sourceQuestionId = existing?.sourceQuestionId || (await allocateSeedSourceQuestionId(q.topicId, q.type));
    let questionId: string;
    if (existing) {
      await prisma.question.update({
        where: { id: existing.id },
        data: {
          topicId: q.topicId,
          type: q.type,
          content: q.content,
          sourceQuestionId,
          poolPath: existing.poolPath ?? poolPath,
          mediaUrls: [],
          difficulty: q.difficulty,
          options: q.options as Prisma.InputJsonValue | undefined,
          correctAnswer: q.correctAnswer as Prisma.InputJsonValue | undefined,
          sampleAnswer: q.sampleAnswer,
          explanation: q.explanation,
          usageCount: 0,
        },
      });
      questionId = existing.id;
    } else {
      const row = await prisma.question.create({
        data: {
          topicId: q.topicId,
          type: q.type,
          content: q.content,
          sourceQuestionId,
          poolPath,
          mediaUrls: [],
          difficulty: q.difficulty,
          options: q.options as Prisma.InputJsonValue | undefined,
          correctAnswer: q.correctAnswer as Prisma.InputJsonValue | undefined,
          sampleAnswer: q.sampleAnswer,
          explanation: q.explanation,
          usageCount: 0,
        },
      });
      questionId = row.id;
    }

    questions.push({ id: questionId, key: q.key });

    for (const tn of q.tagNames) {
      const tid = tagBy(tn).id;
      await prisma.questionTag.upsert({
        where: { questionId_tagId: { questionId, tagId: tid } },
        update: {},
        create: { questionId, tagId: tid },
      });
    }
  }

  const pickQ = (key: string) => questions.find((x) => x.key === key)?.id;

  const examTitle = `${SEED_TAG} Đề thi thử — AI HTT (15 phút)`;
  let exam = await prisma.exam.findFirst({ where: { title: examTitle } });

  if (!exam) {
    exam = await prisma.exam.create({
      data: {
        title: examTitle,
        instruction: 'Làm bài trung thực. Phần trắc nghiệm chọn một hoặc nhiều đáp án theo hướng dẫn từng câu.',
        timeLimitMins: 15,
        maxAttemptsPerUser: 5,
        isDynamic: false,
        displayMode: ExamDisplayMode.ONE_BY_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: adminLeNam.id,
        examDepartments: {
          create: [{ departmentId: deptIt.id }],
        },
      },
    });

    const sec1 = await prisma.examSection.create({
      data: {
        examId: exam.id,
        orderIndex: 0,
        code: 'TN',
        title: 'Phần I — Trắc nghiệm',
        instruction: 'Chọn đáp án đúng nhất (trừ câu đa chọn có ghi rõ).',
        timeLimitMins: 12,
        maxScore: d(10),
      },
    });

    const qOrder: { key: string; points: string }[] = [
      { key: 'SC1', points: '1' },
      { key: 'SC2', points: '1' },
      { key: 'LIST1', points: '1' },
      { key: 'MC1', points: '2' },
      { key: 'OFF1', points: '1' },
      { key: 'ERR1', points: '1' },
      { key: 'READ1', points: '1' },
    ];

    let oi = 0;
    for (const row of qOrder) {
      const qid = pickQ(row.key);
      if (!qid) continue;
      await prisma.examQuestion.create({
        data: {
          examId: exam.id,
          sectionId: sec1.id,
          questionId: qid,
          orderIndex: oi++,
          points: d(row.points),
        },
      });
    }

    const sec2 = await prisma.examSection.create({
      data: {
        examId: exam.id,
        orderIndex: 1,
        code: 'TL',
        title: 'Phần II — Tự luận ngắn',
        instruction: 'Trả lời trọn vẹn ý (tối thiểu 40 từ).',
        timeLimitMins: null,
        maxScore: d(5),
      },
    });

    const essId = pickQ('ESS1');
    if (essId) {
      await prisma.examQuestion.create({
        data: {
          examId: exam.id,
          sectionId: sec2.id,
          questionId: essId,
          orderIndex: 0,
          points: d(5),
        },
      });
    }
  }

  /** Đồng bộ đơn vị / max lượt cho đề mẫu chính (DB cũ có thể thiếu bảng exam_departments). */
  const mainExamSync = await prisma.exam.findFirst({ where: { title: examTitle } });
  if (mainExamSync) {
    const edCount = await prisma.examDepartment.count({ where: { examId: mainExamSync.id } });
    if (edCount === 0) {
      await prisma.examDepartment.create({
        data: { examId: mainExamSync.id, departmentId: deptIt.id },
      });
    }
    if (mainExamSync.maxAttemptsPerUser == null) {
      await prisma.exam.update({
        where: { id: mainExamSync.id },
        data: { maxAttemptsPerUser: 5 },
      });
    }
  }

  /** Đề động: chỉ ma trận + 1 phần thi — khi Start sẽ random câu theo topic (không có exam_questions cố định). */
  const dynTitle = `${SEED_TAG} Đề động — matrix theo chủ điểm`;
  let dynExam = await prisma.exam.findFirst({ where: { title: dynTitle } });
  if (!dynExam) {
    dynExam = await prisma.exam.create({
      data: {
        title: dynTitle,
        instruction:
          'Mỗi lần bắt đầu làm bài, hệ thống random theo ma trận: Ngữ pháp (Dễ ×1, Trung bình ×1) + Từ vựng (Dễ ×1). Cùng chủ đề có thể tách nhiều dòng theo độ khó/điểm.',
        timeLimitMins: 20,
        isDynamic: true,
        matrixConfig: {
          rows: [
            { topicId: topicGrammar.id, count: 1, points: 1, difficulty: QuestionDifficulty.EASY },
            { topicId: topicGrammar.id, count: 1, points: 1, difficulty: QuestionDifficulty.MEDIUM },
            { topicId: topicVocab.id, count: 1, points: 1, difficulty: QuestionDifficulty.EASY },
          ],
        },
        displayMode: ExamDisplayMode.ALL_IN_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    await prisma.examSection.create({
      data: {
        examId: dynExam.id,
        orderIndex: 0,
        code: 'AUTO',
        title: 'Phần tự động theo ma trận',
        instruction: null,
        timeLimitMins: 20,
        maxScore: d(3),
      },
    });
  }

  /** Đề cố định có pool: random 2 câu trong nhóm 4 câu. */
  const poolTitle = `${SEED_TAG} Đề cố định — pool ngân hàng câu`;
  let poolExam = await prisma.exam.findFirst({ where: { title: poolTitle } });
  if (!poolExam) {
    poolExam = await prisma.exam.create({
      data: {
        title: poolTitle,
        instruction: 'Phần I: hệ thống chọn ngẫu nhiên 2 trong 4 câu trong nhóm POOL_A.',
        timeLimitMins: 10,
        isDynamic: false,
        displayMode: ExamDisplayMode.ONE_BY_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    const poolSec = await prisma.examSection.create({
      data: {
        examId: poolExam.id,
        orderIndex: 0,
        code: 'TN',
        title: 'Trắc nghiệm (pool)',
        maxScore: d(2),
      },
    });
    const grp = await prisma.examQuestionGroup.create({
      data: {
        sectionId: poolSec.id,
        code: 'POOL_A',
        pickCount: 2,
      },
    });
    for (const key of ['SC1', 'SC2', 'READ1', 'OFF1'] as const) {
      const qid = pickQ(key);
      if (qid) {
        await prisma.examQuestionGroupMember.create({
          data: { groupId: grp.id, questionId: qid },
        });
      }
    }
    await prisma.examQuestion.create({
      data: {
        examId: poolExam.id,
        sectionId: poolSec.id,
        questionId: null,
        groupId: grp.id,
        orderIndex: 0,
        points: d(1),
      },
    });
  }

  /**
   * Đề tổng hợp "full nghiệp vụ" để test 1 vòng end-to-end:
   * - Có slot cố định + slot pool (random) + tự luận (chờ chấm)
   * - Có status PUBLISHED để học viên Start được
   * Ghi chú: "Đề động / matrix" vẫn là đề riêng (dynTitle) vì logic Start coi matrix khi isDynamic && examQuestions.length === 0.
   */
  const fullTitle = `${SEED_TAG} Đề tổng hợp — full nghiệp vụ`;
  let fullExam = await prisma.exam.findFirst({ where: { title: fullTitle } });
  if (!fullExam) {
    fullExam = await prisma.exam.create({
      data: {
        title: fullTitle,
        instruction:
          'Đề tổng hợp để test: câu cố định + pool random + tự luận. Làm xong nộp để xem chấm tự động & chấm tay.',
        timeLimitMins: 18,
        isDynamic: false,
        displayMode: ExamDisplayMode.ONE_BY_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });

    const s1 = await prisma.examSection.create({
      data: {
        examId: fullExam.id,
        orderIndex: 0,
        code: 'MIX',
        title: 'Phần I — Trắc nghiệm + pool',
        instruction: 'Có cả câu cố định và slot pool (random).',
        timeLimitMins: 12,
        maxScore: d(8),
      },
    });

    // Slot cố định: trộn vài dạng auto-grade
    const fixedKeys1: { key: string; points: string }[] = [
      { key: 'SC1', points: '1' },
      { key: 'MC1', points: '2' },
      { key: 'LIST1', points: '1' },
      { key: 'ERR1', points: '1' },
    ];
    let oi = 0;
    for (const row of fixedKeys1) {
      const qid = pickQ(row.key);
      if (!qid) continue;
      await prisma.examQuestion.create({
        data: {
          examId: fullExam.id,
          sectionId: s1.id,
          questionId: qid,
          orderIndex: oi++,
          points: d(row.points),
        },
      });
    }

    // Pool group trong cùng section
    const grp = await prisma.examQuestionGroup.create({
      data: {
        sectionId: s1.id,
        code: 'POOL_MIX',
        pickCount: 2,
      },
    });
    for (const key of ['SC2', 'READ1', 'OFF1', 'LEGACY1'] as const) {
      const qid = pickQ(key);
      if (qid) {
        await prisma.examQuestionGroupMember.create({
          data: { groupId: grp.id, questionId: qid },
        });
      }
    }
    // Slot pool: mỗi lượt chọn 2 câu từ POOL_MIX
    await prisma.examQuestion.create({
      data: {
        examId: fullExam.id,
        sectionId: s1.id,
        questionId: null,
        groupId: grp.id,
        orderIndex: oi++,
        points: d(1),
      },
    });

    // Thêm 1 câu cố định sau pool để test orderIndex + render
    const off1 = pickQ('OFF1');
    if (off1) {
      await prisma.examQuestion.create({
        data: {
          examId: fullExam.id,
          sectionId: s1.id,
          questionId: off1,
          orderIndex: oi++,
          points: d(1),
        },
      });
    }

    const s2 = await prisma.examSection.create({
      data: {
        examId: fullExam.id,
        orderIndex: 1,
        code: 'ESS',
        title: 'Phần II — Tự luận (chờ chấm)',
        instruction: 'Viết ngắn 40–80 từ.',
        timeLimitMins: null,
        maxScore: d(5),
      },
    });
    const ess = pickQ('ESS1');
    if (ess) {
      await prisma.examQuestion.create({
        data: {
          examId: fullExam.id,
          sectionId: s2.id,
          questionId: ess,
          orderIndex: 0,
          points: d(5),
        },
      });
    }
  }

  const draftTitle = `${SEED_TAG} [DRAFT] Đề nháp — chỉnh sửa trước khi publish`;
  let draftExam = await prisma.exam.findFirst({ where: { title: draftTitle } });
  if (!draftExam) {
    draftExam = await prisma.exam.create({
      data: {
        title: draftTitle,
        instruction: 'Bản nháp để test CMS (xuất bản / chỉnh sửa).',
        timeLimitMins: 30,
        status: ExamStatus.DRAFT,
        createdById: teacher.id,
      },
    });
    const dSec = await prisma.examSection.create({
      data: {
        examId: draftExam.id,
        orderIndex: 0,
        code: 'A',
        title: 'Phần A (nháp)',
        maxScore: d(10),
      },
    });
    const sc1d = pickQ('SC1');
    if (sc1d) {
      await prisma.examQuestion.create({
        data: {
          examId: draftExam.id,
          sectionId: dSec.id,
          questionId: sc1d,
          orderIndex: 0,
          points: d(1),
        },
      });
    }
  }

  const archTitle = `${SEED_TAG} [ARCHIVE] Đề mẫu đã lưu trữ`;
  const archExam = await prisma.exam.findFirst({ where: { title: archTitle } });
  if (!archExam) {
    await prisma.exam.create({
      data: {
        title: archTitle,
        instruction: 'Đề cũ — chỉ để test bộ lọc trạng thái.',
        timeLimitMins: 15,
        status: ExamStatus.ARCHIVED,
        createdById: adminLeNam.id,
      },
    });
  }

  /**
   * Case lỗi: pool không đủ câu (pickCount > số members)
   * Dùng để test thông báo lỗi khi Start attempt materialize pool.
   */
  const poolErrTitle = `${SEED_TAG} [ERROR] Pool thiếu câu (pickCount > members)`;
  let poolErrExam = await prisma.exam.findFirst({ where: { title: poolErrTitle } });
  if (!poolErrExam) {
    poolErrExam = await prisma.exam.create({
      data: {
        title: poolErrTitle,
        instruction:
          'Đề cố tình cấu hình sai: pool chỉ có 1 câu nhưng pickCount = 3. Khi Start sẽ báo lỗi "không đủ câu trong pool".',
        timeLimitMins: 8,
        isDynamic: false,
        displayMode: ExamDisplayMode.ONE_BY_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    const s = await prisma.examSection.create({
      data: {
        examId: poolErrExam.id,
        orderIndex: 0,
        code: 'ERR',
        title: 'Pool lỗi',
        maxScore: d(3),
      },
    });
    const grp = await prisma.examQuestionGroup.create({
      data: {
        sectionId: s.id,
        code: 'POOL_ERR',
        pickCount: 3,
      },
    });
    // Chỉ add 1 member
    const only = pickQ('SC1');
    if (only) {
      await prisma.examQuestionGroupMember.create({
        data: { groupId: grp.id, questionId: only },
      });
    }
    // Slot pool (sẽ fail khi Start)
    await prisma.examQuestion.create({
      data: {
        examId: poolErrExam.id,
        sectionId: s.id,
        questionId: null,
        groupId: grp.id,
        orderIndex: 0,
        points: d(1),
      },
    });
  }

  /**
   * Case chặn: đề chưa xuất bản (DRAFT) nhưng có cấu hình đầy đủ.
   * Dùng để test thông báo "Đề chưa được xuất bản" khi Start attempt.
   */
  const draftBlockTitle = `${SEED_TAG} [BLOCK] Đề chưa xuất bản (không Start được)`;
  let draftBlock = await prisma.exam.findFirst({ where: { title: draftBlockTitle } });
  if (!draftBlock) {
    draftBlock = await prisma.exam.create({
      data: {
        title: draftBlockTitle,
        instruction: 'Đề ở trạng thái DRAFT để test chặn Start attempt phía học viên.',
        timeLimitMins: 12,
        isDynamic: false,
        displayMode: ExamDisplayMode.ALL_IN_ONE,
        status: ExamStatus.DRAFT,
        createdById: teacher.id,
      },
    });
    const s = await prisma.examSection.create({
      data: {
        examId: draftBlock.id,
        orderIndex: 0,
        code: 'D0',
        title: 'Phần nháp',
        maxScore: d(2),
      },
    });
    const qid = pickQ('SC2');
    if (qid) {
      await prisma.examQuestion.create({
        data: {
          examId: draftBlock.id,
          sectionId: s.id,
          questionId: qid,
          orderIndex: 0,
          points: d(1),
        },
      });
    }
  }

  /**
   * =========================
   * Đề mẫu bảo hiểm (cố định + pool + đề động matrix)
   * =========================
   */
  const insExamTitle = `${SEED_TAG} BH — Đề tổng hợp kiến thức đại lý (20 phút)`;
  let insExam = await prisma.exam.findFirst({ where: { title: insExamTitle } });
  if (!insExam) {
    insExam = await prisma.exam.create({
      data: {
        title: insExamTitle,
        instruction:
          'Đề mẫu bảo hiểm: gồm pháp lý/tuân thủ, sản phẩm, nghiệp vụ, quy trình bán hàng. Có cả câu trắc nghiệm và tự luận.',
        timeLimitMins: 20,
        isDynamic: false,
        displayMode: ExamDisplayMode.ALL_IN_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    const s1 = await prisma.examSection.create({
      data: {
        examId: insExam.id,
        orderIndex: 0,
        code: 'BH1',
        title: 'Phần I — Kiến thức chung',
        instruction: 'Trắc nghiệm (1 hoặc nhiều đáp án).',
        timeLimitMins: 15,
        maxScore: d(10),
      },
    });
    const insOrder: { key: string; points: string }[] = [
      { key: 'BH_P01', points: '1' },
      { key: 'BH_P02', points: '2' },
      { key: 'BH_L01', points: '1' },
      { key: 'BH_L02', points: '2' },
      { key: 'BH_OP01', points: '1' },
      { key: 'BH_OP02', points: '2' },
      { key: 'BH_S01', points: '1' },
    ];
    let oi = 0;
    for (const row of insOrder) {
      const qid = pickQ(row.key);
      if (!qid) continue;
      await prisma.examQuestion.create({
        data: {
          examId: insExam.id,
          sectionId: s1.id,
          questionId: qid,
          orderIndex: oi++,
          points: d(row.points),
        },
      });
    }

    const s2 = await prisma.examSection.create({
      data: {
        examId: insExam.id,
        orderIndex: 1,
        code: 'BH2',
        title: 'Phần II — Tự luận/Case',
        instruction: 'Trả lời ngắn, trọng tâm, đúng nghiệp vụ.',
        timeLimitMins: null,
        maxScore: d(5),
      },
    });
    const essayKeys = ['BH_L03', 'BH_C01'] as const;
    let eoi = 0;
    for (const k of essayKeys) {
      const qid = pickQ(k);
      if (!qid) continue;
      await prisma.examQuestion.create({
        data: {
          examId: insExam.id,
          sectionId: s2.id,
          questionId: qid,
          orderIndex: eoi++,
          points: d(2.5),
        },
      });
    }
  }

  const insPoolTitle = `${SEED_TAG} BH — Đề luyện tập theo pool (random)`;
  let insPoolExam = await prisma.exam.findFirst({ where: { title: insPoolTitle } });
  if (!insPoolExam) {
    insPoolExam = await prisma.exam.create({
      data: {
        title: insPoolTitle,
        instruction: 'Mỗi lượt thi random câu theo pool từng nhóm kiến thức (sản phẩm/pháp lý/quy trình).',
        timeLimitMins: 12,
        isDynamic: false,
        displayMode: ExamDisplayMode.ONE_BY_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    const s = await prisma.examSection.create({
      data: {
        examId: insPoolExam.id,
        orderIndex: 0,
        code: 'POOL',
        title: 'Pool kiến thức bảo hiểm',
        maxScore: d(6),
      },
    });
    const gProducts = await prisma.examQuestionGroup.create({
      data: { sectionId: s.id, code: 'BH_PROD', pickCount: 1 },
    });
    const gLaw = await prisma.examQuestionGroup.create({
      data: { sectionId: s.id, code: 'BH_LAW', pickCount: 1 },
    });
    const gSales = await prisma.examQuestionGroup.create({
      data: { sectionId: s.id, code: 'BH_SALES', pickCount: 1 },
    });

    for (const k of ['BH_P01', 'BH_P02', 'BH_P03'] as const) {
      const qid = pickQ(k);
      if (qid) await prisma.examQuestionGroupMember.create({ data: { groupId: gProducts.id, questionId: qid } });
    }
    for (const k of ['BH_L01', 'BH_L02', 'BH_OP03'] as const) {
      const qid = pickQ(k);
      if (qid) await prisma.examQuestionGroupMember.create({ data: { groupId: gLaw.id, questionId: qid } });
    }
    for (const k of ['BH_S01', 'BH_S02'] as const) {
      const qid = pickQ(k);
      if (qid) await prisma.examQuestionGroupMember.create({ data: { groupId: gSales.id, questionId: qid } });
    }

    // 3 slot pool → mỗi slot pick 1 câu từ từng nhóm
    await prisma.examQuestion.create({
      data: { examId: insPoolExam.id, sectionId: s.id, questionId: null, groupId: gProducts.id, orderIndex: 0, points: d(2) },
    });
    await prisma.examQuestion.create({
      data: { examId: insPoolExam.id, sectionId: s.id, questionId: null, groupId: gLaw.id, orderIndex: 1, points: d(2) },
    });
    await prisma.examQuestion.create({
      data: { examId: insPoolExam.id, sectionId: s.id, questionId: null, groupId: gSales.id, orderIndex: 2, points: d(2) },
    });
  }

  const insDynTitle = `${SEED_TAG} BH — Đề động (matrix theo nhóm kiến thức)`;
  let insDyn = await prisma.exam.findFirst({ where: { title: insDynTitle } });
  if (!insDyn) {
    insDyn = await prisma.exam.create({
      data: {
        title: insDynTitle,
        instruction:
          'Ma trận mẫu: cùng chủ đề "Sản phẩm" — 1 câu Dễ (1 điểm) + 1 câu TB (2 điểm) + 1 câu Khó (2 điểm); thêm Pháp lý ×1 + Quy trình ×1 (mọi độ khó trong topic).',
        timeLimitMins: 15,
        isDynamic: true,
        matrixConfig: {
          rows: [
            { topicId: insTopicProducts.id, count: 1, points: 1, difficulty: QuestionDifficulty.EASY },
            { topicId: insTopicProducts.id, count: 1, points: 2, difficulty: QuestionDifficulty.MEDIUM },
            { topicId: insTopicProducts.id, count: 1, points: 2, difficulty: QuestionDifficulty.HARD },
            { topicId: insTopicLaw.id, count: 1, points: 2 },
            { topicId: insTopicSales.id, count: 1, points: 2 },
          ],
        },
        displayMode: ExamDisplayMode.ALL_IN_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    await prisma.examSection.create({
      data: {
        examId: insDyn.id,
        orderIndex: 0,
        code: 'AUTO',
        title: 'Phần tự động (Bảo hiểm)',
        instruction: null,
        timeLimitMins: 15,
        maxScore: d(9),
      },
    });
  }

  /**
   * Đề mẫu luồng: đơn vị + cửa sời + giới hạn lượt (`exam_departments`, `max_attempts_per_user`, …).
   */
  const deptScopeDemoTitle = `${SEED_TAG} [DEMO] Đề chỉ Phòng Đào tạo (HV Khoa IT không thấy)`;
  let deptScopeExam = await prisma.exam.findFirst({ where: { title: deptScopeDemoTitle } });
  if (!deptScopeExam) {
    deptScopeExam = await prisma.exam.create({
      data: {
        title: deptScopeDemoTitle,
        instruction:
          'Chỉ gắn Phòng Đào tạo. Học viên mẫu (Khoa CNTT) không thấy trong GET /exams. Đăng nhập user thuộc Phòng Đào tạo để kiểm tra.',
        timeLimitMins: 10,
        maxAttemptsPerUser: 3,
        isDynamic: false,
        displayMode: ExamDisplayMode.ONE_BY_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
        examDepartments: {
          create: [{ departmentId: deptTraining.id }],
        },
      },
    });
    const sDemo = await prisma.examSection.create({
      data: {
        examId: deptScopeExam.id,
        orderIndex: 0,
        code: 'DEMO',
        title: 'Phần demo',
        maxScore: d(2),
      },
    });
    const scDemo = pickQ('SC1');
    if (scDemo) {
      await prisma.examQuestion.create({
        data: {
          examId: deptScopeExam.id,
          sectionId: sDemo.id,
          questionId: scDemo,
          orderIndex: 0,
          points: d(1),
        },
      });
    }
  }

  const openWindowAllTitle = `${SEED_TAG} [DEMO] Đề mọi đơn vị — cửa sời + tối đa 2 lượt`;
  let openWindowExam = await prisma.exam.findFirst({ where: { title: openWindowAllTitle } });
  if (!openWindowExam) {
    const winFrom = new Date();
    winFrom.setFullYear(winFrom.getFullYear() - 1);
    const winUntil = new Date();
    winUntil.setFullYear(winUntil.getFullYear() + 1);
    openWindowExam = await prisma.exam.create({
      data: {
        title: openWindowAllTitle,
        instruction:
          'Không có dòng exam_departments → mọi đơn vị. maxAttemptsPerUser = 2; cửa sời mặc định rộng (1 năm trước → 1 năm sau).',
        timeLimitMins: 8,
        maxAttemptsPerUser: 2,
        availableFrom: winFrom,
        availableUntil: winUntil,
        isDynamic: false,
        displayMode: ExamDisplayMode.ALL_IN_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    const sWin = await prisma.examSection.create({
      data: {
        examId: openWindowExam.id,
        orderIndex: 0,
        code: 'WIN',
        title: 'Phần trắc nghiệm',
        maxScore: d(2),
      },
    });
    const scWin = pickQ('SC2');
    if (scWin) {
      await prisma.examQuestion.create({
        data: {
          examId: openWindowExam.id,
          sectionId: sWin.id,
          questionId: scWin,
          orderIndex: 0,
          points: d(1),
        },
      });
    }
  }

  // Demo cửa sổ thời gian: CHƯA MỞ (availableFrom ở tương lai)
  const futureWindowTitle = `${SEED_TAG} [DEMO] Đề chưa mở (cửa sổ tương lai)`;
  let futureExam = await prisma.exam.findFirst({ where: { title: futureWindowTitle } });
  if (!futureExam) {
    const from = new Date();
    from.setDate(from.getDate() + 3);
    const until = new Date();
    until.setDate(until.getDate() + 10);
    futureExam = await prisma.exam.create({
      data: {
        title: futureWindowTitle,
        instruction: 'Đề để test hiển thị: chưa tới thời gian mở đề (availableFrom trong tương lai).',
        timeLimitMins: 6,
        maxAttemptsPerUser: 1,
        availableFrom: from,
        availableUntil: until,
        isDynamic: false,
        displayMode: ExamDisplayMode.ALL_IN_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    const s = await prisma.examSection.create({
      data: { examId: futureExam.id, orderIndex: 0, code: 'FUT', title: 'Phần test cửa sổ', maxScore: d(2) },
    });
    const qid = pickQ('NET1') || pickQ('SC1');
    if (qid) {
      await prisma.examQuestion.create({
        data: { examId: futureExam.id, sectionId: s.id, questionId: qid, orderIndex: 0, points: d(1) },
      });
    }
  }

  // Demo cửa sổ thời gian: ĐÃ ĐÓNG (availableUntil trong quá khứ)
  const pastWindowTitle = `${SEED_TAG} [DEMO] Đề đã đóng (cửa sổ quá khứ)`;
  let pastExam = await prisma.exam.findFirst({ where: { title: pastWindowTitle } });
  if (!pastExam) {
    const from = new Date();
    from.setDate(from.getDate() - 10);
    const until = new Date();
    until.setDate(until.getDate() - 3);
    pastExam = await prisma.exam.create({
      data: {
        title: pastWindowTitle,
        instruction: 'Đề để test hiển thị: đã hết hạn (availableUntil trong quá khứ).',
        timeLimitMins: 6,
        maxAttemptsPerUser: 2,
        availableFrom: from,
        availableUntil: until,
        isDynamic: false,
        displayMode: ExamDisplayMode.ONE_BY_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: teacher.id,
      },
    });
    const s = await prisma.examSection.create({
      data: { examId: pastExam.id, orderIndex: 0, code: 'PAST', title: 'Phần test hết hạn', maxScore: d(2) },
    });
    const qid = pickQ('DB1') || pickQ('SC2');
    if (qid) {
      await prisma.examQuestion.create({
        data: { examId: pastExam.id, sectionId: s.id, questionId: qid, orderIndex: 0, points: d(1) },
      });
    }
  }

  const examPublished = await prisma.exam.findFirst({ where: { title: examTitle } });
  if (examPublished) {
    // Template exam cho “luyện tập cá nhân hoá” (attempts được materialize theo learning-profile, không dựa exam_questions)
    const practiceTitle = `${SEED_TAG} Luyện tập cá nhân hoá (Template)`;
    let practiceExam = await prisma.exam.findFirst({ where: { title: practiceTitle } });
    if (!practiceExam) {
      practiceExam = await prisma.exam.create({
        data: {
          title: practiceTitle,
          instruction:
            'Đề template dùng để tạo lượt luyện tập cá nhân hoá. Mỗi lượt sẽ có bộ câu riêng theo điểm mạnh/yếu.',
          timeLimitMins: 12,
          maxAttemptsPerUser: null,
          isDynamic: false,
          displayMode: ExamDisplayMode.ONE_BY_ONE,
          status: ExamStatus.PUBLISHED,
          createdById: teacher.id,
        },
      });
      await prisma.examSection.create({
        data: {
          examId: practiceExam.id,
          orderIndex: 0,
          code: 'PRACTICE',
          title: 'Luyện tập cá nhân hoá',
          instruction: 'Hệ thống tự chọn câu theo chủ đề ưu tiên và độ khó phù hợp.',
          timeLimitMins: 12,
          maxScore: d(20),
        },
      });
    }

    /**
     * Seed sẵn 1 lượt luyện tập cá nhân hoá IN_PROGRESS cho học viên mẫu:
     * - Để click “Tạo lượt luyện tập cá nhân hoá” / hoặc vào trang profile có thể thấy ngay 1 attempt mẫu
     * - Materialize sẵn exam_attempt_questions để UI không bị “bài rỗng”
     *
     * (Luồng API vẫn tạo attempt mới theo phân tích thật; seed này chỉ để demo có dữ liệu ngay.)
     */
    const practiceSeedLog = await prisma.systemLog.findFirst({
      where: { userId: student.id, action: 'SEED_PERSONALIZED_PRACTICE_IN_PROGRESS_V1' },
    });
    if (!practiceSeedLog) {
      const att = await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: practiceExam.id,
          status: ExamAttemptStatus.IN_PROGRESS,
          departmentIdAtAttempt: student.departmentId,
          startTime: new Date(),
          endTime: null,
          answersState: { note: `${SEED_TAG} personalized practice (seed in-progress)` } as Prisma.InputJsonValue,
        },
      });

      // Ưu tiên chọn nhiều chủ đề + độ khó khác nhau để demo “cá nhân hoá”
      const candidateKeys = [
        // Reading (thường yếu trong seed V2)
        'READ1',
        'READ2',
        'READ_M1',
        'READ_H1',
        // Grammar/Vocab
        'SC1',
        'SC3',
        'GR_M1',
        'SC2',
        'VOC_M1',
        // IT
        'NET1',
        'DB1',
      ];

      let oi = 0;
      const state: Record<string, unknown> = { note: `${SEED_TAG} personalized practice (seed in-progress)` };

      for (const k of candidateKeys) {
        const qid = pickQ(k);
        if (!qid) continue;
        const qrec = await prisma.question.findUnique({
          where: { id: qid },
          select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
        });
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: att.id,
            examQuestionId: null,
            questionId: qid,
            orderIndex: oi++,
            points: d(1),
            snapshot: {
              type: qrec?.type,
              content: qrec?.content,
              options: qrec?.options,
              mediaUrls: qrec?.mediaUrls,
              correctAnswer: qrec?.correctAnswer,
            } as Prisma.InputJsonValue,
          },
        });
        // chưa trả lời → để null
        state[eatq.id] = null;
      }

      await prisma.examAttempt.update({
        where: { id: att.id },
        data: { answersState: state as Prisma.InputJsonValue },
      });

      await prisma.systemLog.create({
        data: { userId: student.id, action: 'SEED_PERSONALIZED_PRACTICE_IN_PROGRESS_V1', endpoint: '/prisma/seed' },
      });
    }

    /**
     * Seed thêm 1 lượt luyện tập cá nhân hoá COMPLETED:
     * - Dùng cùng practiceExam để bạn mở profile thấy “đã hoàn tất” + có điểm + đúng/sai
     * - Có attempt_details để learning-profile đọc được (auto-graded) và UI chi tiết attempt không rỗng
     */
    const practiceDoneLog = await prisma.systemLog.findFirst({
      where: { userId: student.id, action: 'SEED_PERSONALIZED_PRACTICE_COMPLETED_V1' },
    });
    if (!practiceDoneLog) {
      const att = await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: practiceExam.id,
          status: ExamAttemptStatus.COMPLETED,
          departmentIdAtAttempt: student.departmentId,
          startTime: new Date(Date.now() - 45 * 60 * 1000),
          endTime: new Date(),
          answersState: { note: `${SEED_TAG} personalized practice (seed completed)` } as Prisma.InputJsonValue,
        },
      });

      // Pattern: Reading yếu hơn, Grammar/Vocab tốt hơn → minh hoạ đúng “cá nhân hoá”
      const items: Array<{ key: string; ok: boolean; points?: string }> = [
        // Reading (ok thấp)
        { key: 'READ1', ok: false },
        { key: 'READ2', ok: true },
        { key: 'READ_M1', ok: false },
        { key: 'READ_H1', ok: false },
        // Grammar/Vocab (ok cao hơn)
        { key: 'SC1', ok: true },
        { key: 'SC3', ok: true },
        { key: 'GR_M1', ok: true },
        { key: 'SC2', ok: true },
        { key: 'VOC_M1', ok: true },
        // 1 câu IT để đa dạng
        { key: 'NET1', ok: true },
      ];

      let oi = 0;
      const state: Record<string, unknown> = { note: `${SEED_TAG} personalized practice (seed completed)` };
      let total = new Prisma.Decimal(0);

      for (const it of items) {
        const qid = pickQ(it.key);
        if (!qid) continue;
        const qrec = await prisma.question.findUnique({
          where: { id: qid },
          select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
        });
        const pts = it.points ? d(it.points) : d(1);
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: att.id,
            examQuestionId: null,
            questionId: qid,
            orderIndex: oi++,
            points: pts,
            snapshot: {
              type: qrec?.type,
              content: qrec?.content,
              options: qrec?.options,
              mediaUrls: qrec?.mediaUrls,
              correctAnswer: qrec?.correctAnswer,
            } as Prisma.InputJsonValue,
          },
        });

        const ans = it.ok ? 'A' : 'B';
        state[eatq.id] = ans;
        const scoreEarned = it.ok ? pts : d(0);
        total = total.add(scoreEarned);

        await prisma.attemptDetail.create({
          data: {
            attemptId: att.id,
            questionId: qid,
            examAttemptQuestionId: eatq.id,
            studentAnswer: ans as Prisma.InputJsonValue,
            isCorrect: it.ok,
            scoreEarned,
          },
        });
      }

      await prisma.examAttempt.update({
        where: { id: att.id },
        data: {
          answersState: state as Prisma.InputJsonValue,
          totalScore: total,
        },
      });

      await prisma.systemLog.create({
        data: { userId: student.id, action: 'SEED_PERSONALIZED_PRACTICE_COMPLETED_V1', endpoint: '/prisma/seed' },
      });
    }

    const existingAttempt = await prisma.examAttempt.findFirst({
      where: { userId: student.id, examId: examPublished.id, status: ExamAttemptStatus.COMPLETED },
    });
    if (!existingAttempt) {
      const attempt = await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: examPublished.id,
          status: ExamAttemptStatus.COMPLETED,
          departmentIdAtAttempt: student.departmentId,
          answersState: {
            note: `${SEED_TAG} bài nộp mẫu`,
            answers: { SC1: 'A', SC2: 'B' },
          },
          totalScore: d(7.5),
          endTime: new Date(),
        },
      });

      const q1 = questions.find((x) => x.key === 'SC1');
      if (q1) {
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: attempt.id,
            examQuestionId: null,
            questionId: q1.id,
            orderIndex: 0,
            points: d(1),
            snapshot: {
              type: QuestionType.SINGLE_CHOICE,
              content: `${SEED_TAG}SC1 (snapshot demo)`,
              options: ['am', 'is', 'are', 'be'],
              correctAnswer: 'A',
            } as Prisma.InputJsonValue,
          },
        });
        await prisma.attemptDetail.create({
          data: {
            attemptId: attempt.id,
            questionId: q1.id,
            examAttemptQuestionId: eatq.id,
            studentAnswer: 'A',
            isCorrect: true,
            scoreEarned: d(1),
          },
        });
      }
    }

    /**
     * Seed profile phân tích học tập:
     * - Tạo 1 lượt COMPLETED với đủ câu trắc nghiệm theo 3 chủ đề (Grammar/Vocab/Reading) để hiển thị “mạnh/yếu”.
     * - Mỗi chủ đề >= 3 câu auto-graded.
     */
    const lpLog = await prisma.systemLog.findFirst({
      where: { userId: student.id, action: 'SEED_LEARNING_PROFILE_ATTEMPT' },
    });
    if (!lpLog) {
      const att = await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: examPublished.id,
          status: ExamAttemptStatus.COMPLETED,
          departmentIdAtAttempt: student.departmentId,
          endTime: new Date(),
          answersState: { note: `${SEED_TAG} learning-profile` } as Prisma.InputJsonValue,
        },
      });

      const keys: Array<{ key: string; isCorrect: boolean }> = [
        // Grammar (3)
        { key: 'SC1', isCorrect: true },
        { key: 'SC3', isCorrect: true },
        { key: 'ERR1', isCorrect: false },
        // Vocab (3)
        { key: 'SC2', isCorrect: true },
        { key: 'SC4', isCorrect: false },
        { key: 'LIST1', isCorrect: true },
        // Reading (3)
        { key: 'MC1', isCorrect: false },
        { key: 'READ1', isCorrect: true },
        { key: 'READ2', isCorrect: true },
      ];

      let oi = 0;
      const state: Record<string, unknown> = { note: `${SEED_TAG} learning-profile` };
      let total = new Prisma.Decimal(0);

      for (const item of keys) {
        const qid = pickQ(item.key);
        if (!qid) continue;
        const qrec = await prisma.question.findUnique({
          where: { id: qid },
          select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
        });
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: att.id,
            examQuestionId: null,
            questionId: qid,
            orderIndex: oi++,
            points: d(1),
            snapshot: {
              type: qrec?.type,
              content: qrec?.content,
              options: qrec?.options,
              mediaUrls: qrec?.mediaUrls,
              correctAnswer: qrec?.correctAnswer,
            } as Prisma.InputJsonValue,
          },
        });

        // Lưu câu trả lời giả lập để UI attempt detail cũng có dữ liệu
        state[eatq.id] = item.isCorrect ? 'A' : 'B';

        const scoreEarned = item.isCorrect ? d(1) : d(0);
        total = total.add(scoreEarned);

        await prisma.attemptDetail.create({
          data: {
            attemptId: att.id,
            questionId: qid,
            examAttemptQuestionId: eatq.id,
            studentAnswer: state[eatq.id] as Prisma.InputJsonValue,
            isCorrect: item.isCorrect,
            scoreEarned,
          },
        });
      }

      await prisma.examAttempt.update({
        where: { id: att.id },
        data: { answersState: state as Prisma.InputJsonValue, totalScore: total },
      });

      await prisma.systemLog.create({
        data: {
          userId: student.id,
          action: 'SEED_LEARNING_PROFILE_ATTEMPT',
          endpoint: '/prisma/seed',
        },
      });
    }

    /**
     * Seed bổ sung để nhìn “tổng quan” luồng gợi ý theo độ khó:
     * - Grammar: đúng cao → gợi ý HARD
     * - Vocab: đúng trung bình → gợi ý MEDIUM
     * - Reading: đúng thấp → gợi ý EASY
     *
     * Dùng các câu mới (GR_M1/GR_H1, VOC_M1/VOC_H1, READ_M1/READ_H1) để có đủ bucket EASY/MEDIUM/HARD.
     */
    const lpLog2 = await prisma.systemLog.findFirst({
      where: { userId: student.id, action: 'SEED_LEARNING_PROFILE_ATTEMPT_V2' },
    });
    if (!lpLog2) {
      const att = await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: examPublished.id,
          status: ExamAttemptStatus.COMPLETED,
          departmentIdAtAttempt: student.departmentId,
          endTime: new Date(),
          answersState: { note: `${SEED_TAG} learning-profile-v2` } as Prisma.InputJsonValue,
        },
      });

      const keys: Array<{ key: string; isCorrect: boolean }> = [
        // Grammar: 5/6 đúng ~ 83% (HARD)
        { key: 'SC1', isCorrect: true },
        { key: 'SC3', isCorrect: true },
        { key: 'GR_M1', isCorrect: true },
        { key: 'ERR1', isCorrect: true },
        { key: 'GR_H1', isCorrect: true },
        // Vocab: 3/5 đúng = 60% (MEDIUM)
        { key: 'SC2', isCorrect: true },
        { key: 'SC4', isCorrect: false },
        { key: 'LIST1', isCorrect: true },
        { key: 'VOC_M1', isCorrect: true },
        { key: 'VOC_H1', isCorrect: false },

        // Reading: 2/6 đúng ~ 33% (EASY)
        { key: 'READ1', isCorrect: true },
        { key: 'READ2', isCorrect: false },
        { key: 'READ_M1', isCorrect: false },
        { key: 'READ_H1', isCorrect: false },
        { key: 'MC1', isCorrect: false },
        { key: 'MC1', isCorrect: true },
      ];

      let oi = 0;
      const state: Record<string, unknown> = { note: `${SEED_TAG} learning-profile-v2` };
      let total = new Prisma.Decimal(0);

      for (const item of keys) {
        const qid = pickQ(item.key);
        if (!qid) continue;
        const qrec = await prisma.question.findUnique({
          where: { id: qid },
          select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
        });
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: att.id,
            examQuestionId: null,
            questionId: qid,
            orderIndex: oi++,
            points: d(1),
            snapshot: {
              type: qrec?.type,
              content: qrec?.content,
              options: qrec?.options,
              mediaUrls: qrec?.mediaUrls,
              correctAnswer: qrec?.correctAnswer,
            } as Prisma.InputJsonValue,
          },
        });

        state[eatq.id] = item.isCorrect ? 'A' : 'B';
        const scoreEarned = item.isCorrect ? d(1) : d(0);
        total = total.add(scoreEarned);

        await prisma.attemptDetail.create({
          data: {
            attemptId: att.id,
            questionId: qid,
            examAttemptQuestionId: eatq.id,
            studentAnswer: state[eatq.id] as Prisma.InputJsonValue,
            isCorrect: item.isCorrect,
            scoreEarned,
          },
        });
      }

      await prisma.examAttempt.update({
        where: { id: att.id },
        data: { answersState: state as Prisma.InputJsonValue, totalScore: total },
      });

      await prisma.systemLog.create({
        data: {
          userId: student.id,
          action: 'SEED_LEARNING_PROFILE_ATTEMPT_V2',
          endpoint: '/prisma/seed',
        },
      });
    }

    /**
     * Seed “dữ liệu dày” hơn để nhìn trực quan:
     * - Nhiều lượt COMPLETED theo thời gian (giả lập tiến bộ)
     * - 1 lượt có chấm tay (scoreEarned) để thấy “Điểm/max”
     * - 1 học viên khác có pattern ngược lại (để giáo viên/CMS nhìn so sánh)
     */
    const lpLog3 = await prisma.systemLog.findFirst({
      where: { userId: student.id, action: 'SEED_LEARNING_PROFILE_TREND_PACK' },
    });
    if (!lpLog3) {
      const mkPast = (daysAgo: number) => {
        const d0 = new Date();
        d0.setDate(d0.getDate() - daysAgo);
        return d0;
      };

      // 3 lượt COMPLETED: 7 ngày trước (yếu), 3 ngày trước (trung bình), 1 ngày trước (tốt hơn)
      const packs: Array<{ daysAgo: number; note: string; keys: Array<{ key: string; ok: boolean }> }> = [
        {
          daysAgo: 7,
          note: `${SEED_TAG} trend-pack: tuần trước (yếu Reading)`,
          keys: [
            // Grammar khá
            { key: 'SC1', ok: true },
            { key: 'SC3', ok: true },
            { key: 'GR_M1', ok: true },
            // Vocab trung bình
            { key: 'SC2', ok: true },
            { key: 'SC4', ok: false },
            { key: 'VOC_M1', ok: false },
            // Reading yếu
            { key: 'READ1', ok: false },
            { key: 'READ2', ok: false },
            { key: 'READ_M1', ok: false },
          ],
        },
        {
          daysAgo: 3,
          note: `${SEED_TAG} trend-pack: giữa tuần (cải thiện vocab)`,
          keys: [
            // Grammar tốt
            { key: 'SC1', ok: true },
            { key: 'ERR1', ok: true },
            { key: 'GR_H1', ok: true },
            // Vocab cải thiện
            { key: 'SC2', ok: true },
            { key: 'VOC_M1', ok: true },
            { key: 'VOC_H1', ok: false },
            // Reading vẫn yếu
            { key: 'READ1', ok: true },
            { key: 'READ2', ok: false },
            { key: 'READ_H1', ok: false },
          ],
        },
        {
          daysAgo: 1,
          note: `${SEED_TAG} trend-pack: gần đây (tốt hơn)`,
          keys: [
            // Grammar rất tốt
            { key: 'SC1', ok: true },
            { key: 'SC3', ok: true },
            { key: 'GR_H1', ok: true },
            // Vocab tốt
            { key: 'SC2', ok: true },
            { key: 'VOC_M1', ok: true },
            { key: 'VOC_H1', ok: true },
            // Reading cải thiện nhẹ
            { key: 'READ1', ok: true },
            { key: 'READ_M1', ok: true },
            { key: 'READ2', ok: false },
          ],
        },
      ];

      for (const p of packs) {
        const att = await prisma.examAttempt.create({
          data: {
            userId: student.id,
            examId: examPublished.id,
            status: ExamAttemptStatus.COMPLETED,
            departmentIdAtAttempt: student.departmentId,
            endTime: mkPast(p.daysAgo),
            answersState: { note: p.note } as Prisma.InputJsonValue,
          },
        });
        let oi = 0;
        const state: Record<string, unknown> = { note: p.note };
        let total = new Prisma.Decimal(0);

        for (const item of p.keys) {
          const qid = pickQ(item.key);
          if (!qid) continue;
          const qrec = await prisma.question.findUnique({
            where: { id: qid },
            select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
          });
          const eatq = await prisma.examAttemptQuestion.create({
            data: {
              attemptId: att.id,
              examQuestionId: null,
              questionId: qid,
              orderIndex: oi++,
              points: d(1),
              snapshot: {
                type: qrec?.type,
                content: qrec?.content,
                options: qrec?.options,
                mediaUrls: qrec?.mediaUrls,
                correctAnswer: qrec?.correctAnswer,
              } as Prisma.InputJsonValue,
            },
          });

          state[eatq.id] = item.ok ? 'A' : 'B';
          const scoreEarned = item.ok ? d(1) : d(0);
          total = total.add(scoreEarned);

          await prisma.attemptDetail.create({
            data: {
              attemptId: att.id,
              questionId: qid,
              examAttemptQuestionId: eatq.id,
              studentAnswer: state[eatq.id] as Prisma.InputJsonValue,
              isCorrect: item.ok,
              scoreEarned,
            },
          });
        }

        await prisma.examAttempt.update({
          where: { id: att.id },
          data: { answersState: state as Prisma.InputJsonValue, totalScore: total },
        });
      }

      // 1 lượt COMPLETED có chấm tay (ESS1: 3/5) để hiển thị điểm/max
      const attEssay = await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: examPublished.id,
          status: ExamAttemptStatus.COMPLETED,
          departmentIdAtAttempt: student.departmentId,
          endTime: mkPast(2),
          answersState: { note: `${SEED_TAG} manual-graded demo` } as Prisma.InputJsonValue,
          totalScore: d(3),
        },
      });
      const essId = pickQ('ESS1');
      if (essId) {
        const qrec = await prisma.question.findUnique({
          where: { id: essId },
          select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
        });
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: attEssay.id,
            examQuestionId: null,
            questionId: essId,
            orderIndex: 0,
            points: d(5),
            snapshot: {
              type: qrec?.type,
              content: qrec?.content,
              options: qrec?.options,
              mediaUrls: qrec?.mediaUrls,
              correctAnswer: qrec?.correctAnswer,
            } as Prisma.InputJsonValue,
          },
        });
        await prisma.attemptDetail.create({
          data: {
            attemptId: attEssay.id,
            questionId: essId,
            examAttemptQuestionId: eatq.id,
            studentAnswer: 'Seed essay answer for grading demo.',
            isCorrect: null,
            scoreEarned: d(3),
            teacherComment: 'Seed: Bài làm ổn, cần thêm ví dụ cụ thể.',
          },
        });
      }

      // Học viên 2: pattern ngược (Reading mạnh, Grammar yếu) để xem so sánh
      const lpLogOther = await prisma.systemLog.findFirst({
        where: { userId: student2.id, action: 'SEED_LEARNING_PROFILE_OTHER_STUDENT' },
      });
      if (!lpLogOther) {
        const att = await prisma.examAttempt.create({
          data: {
            userId: student2.id,
            examId: examPublished.id,
            status: ExamAttemptStatus.COMPLETED,
            departmentIdAtAttempt: student2.departmentId,
            endTime: mkPast(1),
            answersState: { note: `${SEED_TAG} other-student profile` } as Prisma.InputJsonValue,
          },
        });
        const keys: Array<{ key: string; ok: boolean }> = [
          // Reading mạnh
          { key: 'READ1', ok: true },
          { key: 'READ_M1', ok: true },
          { key: 'READ_H1', ok: true },
          // Grammar yếu
          { key: 'SC1', ok: false },
          { key: 'GR_M1', ok: false },
          { key: 'ERR1', ok: false },
          // Vocab trung bình
          { key: 'SC2', ok: true },
          { key: 'VOC_M1', ok: false },
          { key: 'VOC_H1', ok: true },
        ];
        let oi = 0;
        const state: Record<string, unknown> = { note: `${SEED_TAG} other-student profile` };
        let total = new Prisma.Decimal(0);
        for (const item of keys) {
          const qid = pickQ(item.key);
          if (!qid) continue;
          const qrec = await prisma.question.findUnique({
            where: { id: qid },
            select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
          });
          const eatq = await prisma.examAttemptQuestion.create({
            data: {
              attemptId: att.id,
              examQuestionId: null,
              questionId: qid,
              orderIndex: oi++,
              points: d(1),
              snapshot: {
                type: qrec?.type,
                content: qrec?.content,
                options: qrec?.options,
                mediaUrls: qrec?.mediaUrls,
                correctAnswer: qrec?.correctAnswer,
              } as Prisma.InputJsonValue,
            },
          });
          state[eatq.id] = item.ok ? 'A' : 'B';
          const scoreEarned = item.ok ? d(1) : d(0);
          total = total.add(scoreEarned);
          await prisma.attemptDetail.create({
            data: {
              attemptId: att.id,
              questionId: qid,
              examAttemptQuestionId: eatq.id,
              studentAnswer: state[eatq.id] as Prisma.InputJsonValue,
              isCorrect: item.ok,
              scoreEarned,
            },
          });
        }
        await prisma.examAttempt.update({
          where: { id: att.id },
          data: { answersState: state as Prisma.InputJsonValue, totalScore: total },
        });
        await prisma.systemLog.create({
          data: { userId: student2.id, action: 'SEED_LEARNING_PROFILE_OTHER_STUDENT', endpoint: '/prisma/seed' },
        });
      }

      await prisma.systemLog.create({
        data: { userId: student.id, action: 'SEED_LEARNING_PROFILE_TREND_PACK', endpoint: '/prisma/seed' },
      });
    }

    /**
     * Seed “bulk pack” cho phân tích học tập:
     * - Nhiều lượt COMPLETED đa dạng (Anh văn + IT + Office)
     * - Có cả lượt chấm tay hoàn tất (scoreEarned != null) để UI thấy rõ “Điểm/max”
     *
     * Mục tiêu: vào CMS/Website xem profile sẽ có dữ liệu dày hơn, bảng không còn “thưa”.
     */
    const lpBulk = await prisma.systemLog.findFirst({
      where: { userId: student.id, action: 'SEED_LEARNING_PROFILE_BULK_PACK' },
    });
    if (!lpBulk) {
      const mkPast = (daysAgo: number) => {
        const d0 = new Date();
        d0.setDate(d0.getDate() - daysAgo);
        return d0;
      };

      async function createCompletedAttempt(
        uid: string,
        deptId: string | null,
        daysAgo: number,
        note: string,
        items: Array<{ key: string; ok: boolean; points?: string }>,
      ) {
        const att = await prisma.examAttempt.create({
          data: {
            userId: uid,
            examId: examPublished.id,
            status: ExamAttemptStatus.COMPLETED,
            departmentIdAtAttempt: deptId,
            endTime: mkPast(daysAgo),
            answersState: { note } as Prisma.InputJsonValue,
          },
        });
        let oi = 0;
        const state: Record<string, unknown> = { note };
        let total = new Prisma.Decimal(0);

        for (const it of items) {
          const qid = pickQ(it.key);
          if (!qid) continue;
          const qrec = await prisma.question.findUnique({
            where: { id: qid },
            select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
          });
          const pts = it.points ? d(it.points) : d(1);
          const eatq = await prisma.examAttemptQuestion.create({
            data: {
              attemptId: att.id,
              examQuestionId: null,
              questionId: qid,
              orderIndex: oi++,
              points: pts,
              snapshot: {
                type: qrec?.type,
                content: qrec?.content,
                options: qrec?.options,
                mediaUrls: qrec?.mediaUrls,
                correctAnswer: qrec?.correctAnswer,
              } as Prisma.InputJsonValue,
            },
          });
          state[eatq.id] = it.ok ? 'A' : 'B';
          const scoreEarned = it.ok ? pts : d(0);
          total = total.add(scoreEarned);
          await prisma.attemptDetail.create({
            data: {
              attemptId: att.id,
              questionId: qid,
              examAttemptQuestionId: eatq.id,
              studentAnswer: state[eatq.id] as Prisma.InputJsonValue,
              isCorrect: it.ok,
              scoreEarned,
            },
          });
        }
        await prisma.examAttempt.update({
          where: { id: att.id },
          data: { answersState: state as Prisma.InputJsonValue, totalScore: total },
        });
        return att.id;
      }

      // Student: 4 lượt Anh văn + 2 lượt IT + 1 lượt Office
      await createCompletedAttempt(student.id, student.departmentId, 14, `${SEED_TAG} bulk: English set A`, [
        { key: 'SC1', ok: true },
        { key: 'SC3', ok: true },
        { key: 'SC2', ok: true },
        { key: 'SC4', ok: false },
        { key: 'READ1', ok: true },
        { key: 'READ2', ok: false },
        { key: 'READ_M1', ok: false },
      ]);
      await createCompletedAttempt(student.id, student.departmentId, 10, `${SEED_TAG} bulk: English set B`, [
        { key: 'GR_M1', ok: true },
        { key: 'GR_H1', ok: false },
        { key: 'VOC_M1', ok: true },
        { key: 'VOC_H1', ok: false },
        { key: 'READ_H1', ok: false },
        { key: 'MC1', ok: true },
      ]);
      await createCompletedAttempt(student.id, student.departmentId, 6, `${SEED_TAG} bulk: English set C`, [
        { key: 'SC1', ok: true },
        { key: 'ERR1', ok: true },
        { key: 'VOC_M1', ok: true },
        { key: 'READ1', ok: true },
        { key: 'READ_M1', ok: true },
        { key: 'READ_H1', ok: false },
      ]);
      await createCompletedAttempt(student.id, student.departmentId, 4, `${SEED_TAG} bulk: English set D`, [
        { key: 'GR_H1', ok: true },
        { key: 'VOC_H1', ok: true },
        { key: 'READ_H1', ok: false },
        { key: 'MC1', ok: false },
        { key: 'READ2', ok: true },
      ]);

      await createCompletedAttempt(student.id, student.departmentId, 8, `${SEED_TAG} bulk: IT set A`, [
        { key: 'NET1', ok: true },
        { key: 'NET2', ok: false },
        { key: 'DB1', ok: true },
        { key: 'DB2', ok: false },
        { key: 'SEC1', ok: true },
      ]);
      await createCompletedAttempt(student.id, student.departmentId, 2, `${SEED_TAG} bulk: IT set B`, [
        { key: 'NET2', ok: true },
        { key: 'DB2', ok: true },
        { key: 'SEC1', ok: false },
        { key: 'DB1', ok: true },
      ]);

      await createCompletedAttempt(student.id, student.departmentId, 5, `${SEED_TAG} bulk: Office set`, [
        { key: 'OFF1', ok: true },
        { key: 'OFF2', ok: true },
        { key: 'WORD1', ok: false },
      ]);

      // Student2: thêm 2 lượt để profile “dày” hơn + 1 lượt có scoreEarned (manual complete)
      await createCompletedAttempt(student2.id, student2.departmentId, 9, `${SEED_TAG} bulk: student2 set A`, [
        { key: 'READ1', ok: true },
        { key: 'READ_M1', ok: true },
        { key: 'READ_H1', ok: true },
        { key: 'SC1', ok: false },
        { key: 'GR_M1', ok: false },
      ]);
      await createCompletedAttempt(student2.id, student2.departmentId, 3, `${SEED_TAG} bulk: student2 set B`, [
        { key: 'SC2', ok: true },
        { key: 'VOC_M1', ok: true },
        { key: 'VOC_H1', ok: false },
        { key: 'ERR1', ok: false },
      ]);

      // Manual-graded COMPLETED attempt for student2 (essay points 5, earned 4)
      const attManual = await prisma.examAttempt.create({
        data: {
          userId: student2.id,
          examId: examPublished.id,
          status: ExamAttemptStatus.COMPLETED,
          departmentIdAtAttempt: student2.departmentId,
          endTime: mkPast(1),
          answersState: { note: `${SEED_TAG} bulk: student2 manual-completed` } as Prisma.InputJsonValue,
          totalScore: d(4),
        },
      });
      const essId2 = pickQ('ESS1');
      if (essId2) {
        const qrec = await prisma.question.findUnique({
          where: { id: essId2 },
          select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
        });
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: attManual.id,
            examQuestionId: null,
            questionId: essId2,
            orderIndex: 0,
            points: d(5),
            snapshot: {
              type: qrec?.type,
              content: qrec?.content,
              options: qrec?.options,
              mediaUrls: qrec?.mediaUrls,
              correctAnswer: qrec?.correctAnswer,
            } as Prisma.InputJsonValue,
          },
        });
        await prisma.attemptDetail.create({
          data: {
            attemptId: attManual.id,
            questionId: essId2,
            examAttemptQuestionId: eatq.id,
            studentAnswer: 'Seed manual-completed answer (student2).',
            isCorrect: null,
            scoreEarned: d(4),
            teacherComment: 'Seed: Bài tốt, cần sửa vài lỗi nhỏ.',
          },
        });
      }

      await prisma.systemLog.create({
        data: { userId: student.id, action: 'SEED_LEARNING_PROFILE_BULK_PACK', endpoint: '/prisma/seed' },
      });
    }

    /**
     * Seed thêm nhiều học viên để dữ liệu phân tích “đông” và trực quan hơn.
     * - Tận dụng các học viên đã có trong `studentsData` (10 users)
     * - Mỗi user tạo 2 lượt COMPLETED với pattern năng lực khác nhau (Anh văn / IT / Office)
     */
    const lpMany = await prisma.systemLog.findFirst({
      where: { userId: adminMain.id, action: 'SEED_LEARNING_PROFILE_MANY_STUDENTS' },
    });
    if (!lpMany) {
      const mkPast = (daysAgo: number) => {
        const d0 = new Date();
        d0.setDate(d0.getDate() - daysAgo);
        return d0;
      };

      async function createCompletedAttemptLite(
        uid: string,
        deptId: string | null,
        daysAgo: number,
        note: string,
        items: Array<{ key: string; ok: boolean }>,
      ) {
        const att = await prisma.examAttempt.create({
          data: {
            userId: uid,
            examId: examPublished.id,
            status: ExamAttemptStatus.COMPLETED,
            departmentIdAtAttempt: deptId,
            endTime: mkPast(daysAgo),
            answersState: { note } as Prisma.InputJsonValue,
          },
        });
        let oi = 0;
        const state: Record<string, unknown> = { note };
        let total = new Prisma.Decimal(0);

        for (const it of items) {
          const qid = pickQ(it.key);
          if (!qid) continue;
          const qrec = await prisma.question.findUnique({
            where: { id: qid },
            select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
          });
          const pts = d(1);
          const eatq = await prisma.examAttemptQuestion.create({
            data: {
              attemptId: att.id,
              examQuestionId: null,
              questionId: qid,
              orderIndex: oi++,
              points: pts,
              snapshot: {
                type: qrec?.type,
                content: qrec?.content,
                options: qrec?.options,
                mediaUrls: qrec?.mediaUrls,
                correctAnswer: qrec?.correctAnswer,
              } as Prisma.InputJsonValue,
            },
          });
          state[eatq.id] = it.ok ? 'A' : 'B';
          const scoreEarned = it.ok ? pts : d(0);
          total = total.add(scoreEarned);
          await prisma.attemptDetail.create({
            data: {
              attemptId: att.id,
              questionId: qid,
              examAttemptQuestionId: eatq.id,
              studentAnswer: state[eatq.id] as Prisma.InputJsonValue,
              isCorrect: it.ok,
              scoreEarned,
            },
          });
        }

        await prisma.examAttempt.update({
          where: { id: att.id },
          data: { answersState: state as Prisma.InputJsonValue, totalScore: total },
        });
      }

      const manyEmails = [
        'quang.bui@squiz.local',
        'linh.do@squiz.local',
        'long.vu@squiz.local',
        'mai.phan@squiz.local',
        'anh.trinh@squiz.local',
        'han.ly@squiz.local',
        'thai.duong@squiz.local',
        'anh.ho@squiz.local',
        'dung.dinh@squiz.local',
        'huyen.nguyen@squiz.local',
      ];

      let dayCursor = 21;
      for (const email of manyEmails) {
        const u = await prisma.user.findUnique({ where: { email }, select: { id: true, departmentId: true, fullName: true } });
        if (!u) continue;
        const baseNote = `${SEED_TAG} many-students: ${u.fullName}`;

        // Pattern A: English strong, Reading medium
        await createCompletedAttemptLite(u.id, u.departmentId, dayCursor--, `${baseNote} / English-A`, [
          { key: 'SC1', ok: true },
          { key: 'SC2', ok: true },
          { key: 'SC3', ok: true },
          { key: 'VOC_M1', ok: true },
          { key: 'READ1', ok: true },
          { key: 'READ2', ok: false },
          { key: 'READ_M1', ok: false },
        ]);

        // Pattern B: IT mixed
        await createCompletedAttemptLite(u.id, u.departmentId, dayCursor--, `${baseNote} / IT-B`, [
          { key: 'NET1', ok: true },
          { key: 'NET2', ok: false },
          { key: 'DB1', ok: true },
          { key: 'DB2', ok: false },
          { key: 'SEC1', ok: true },
        ]);

        // Optional extra: Office (some users)
        if (dayCursor % 2 === 0) {
          await createCompletedAttemptLite(u.id, u.departmentId, dayCursor--, `${baseNote} / Office-C`, [
            { key: 'OFF1', ok: true },
            { key: 'OFF2', ok: true },
            { key: 'WORD1', ok: false },
          ]);
        }
      }

      await prisma.systemLog.create({
        data: { userId: adminMain.id, action: 'SEED_LEARNING_PROFILE_MANY_STUDENTS', endpoint: '/prisma/seed' },
      });
    }

    /**
     * Không seed sẵn attempt IN_PROGRESS:
     * - Luồng Start attempt sẽ tự materialize câu (bao gồm pool random).
     * - Nếu tạo IN_PROGRESS thủ công mà không tạo exam_attempt_questions thì UI học viên dễ gặp "bài rỗng".
     */

    /** Lượt chờ chấm tự luận + file đính kèm (CMS chấm điểm / nhật ký). */
    const pendingGrading = await prisma.examAttempt.findFirst({
      where: { userId: student2.id, examId: examPublished.id, status: ExamAttemptStatus.PENDING_GRADING },
    });
    if (!pendingGrading) {
      const essQuestion = await prisma.question.findFirst({
        where: { content: { startsWith: `${SEED_TAG}ESS1` } },
      });
      const essSlot = essQuestion
        ? await prisma.examQuestion.findFirst({
          where: { examId: examPublished.id, questionId: essQuestion.id },
        })
        : null;
      if (essQuestion && essSlot) {
        const snap = {
          type: essQuestion.type,
          content: essQuestion.content,
          mediaUrls: essQuestion.mediaUrls,
          options: essQuestion.options,
          correctAnswer: essQuestion.correctAnswer,
        };
        const attPg = await prisma.examAttempt.create({
          data: {
            userId: student2.id,
            examId: examPublished.id,
            status: ExamAttemptStatus.PENDING_GRADING,
            answersState: { note: `${SEED_TAG} chờ chấm tự luận` },
            endTime: new Date(),
          },
        });
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: attPg.id,
            examQuestionId: essSlot.id,
            questionId: essQuestion.id,
            orderIndex: 0,
            points: essSlot.points,
            snapshot: snap as Prisma.InputJsonValue,
          },
        });
        await prisma.examAttempt.update({
          where: { id: attPg.id },
          data: {
            answersState: {
              note: `${SEED_TAG} chờ chấm tự luận`,
              [eatq.id]: 'I enjoy reading and coding on weekends.',
            } as Prisma.InputJsonValue,
          },
        });
        await prisma.attemptDetail.create({
          data: {
            attemptId: attPg.id,
            questionId: essQuestion.id,
            examAttemptQuestionId: eatq.id,
            studentAnswer: 'I enjoy reading and coding on weekends.',
            isCorrect: null,
            scoreEarned: null,
            teacherComment: null,
          },
        });
        await prisma.submissionFile.create({
          data: {
            attemptId: attPg.id,
            questionId: essQuestion.id,
            storageUrl: `https://example.com/seed-files/${attPg.id}/essay-seed.docx`,
            fileName: 'essay-seed.docx',
            mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            sizeBytes: 2048n,
            uploadedById: student2.id,
          },
        });
      }
    }
  }

  /** Lượt thi mẫu cho "đề tổng hợp" để bạn test chấm tự động + hiển thị kết quả */
  const fullExamRec = await prisma.exam.findFirst({ where: { title: fullTitle } });
  if (fullExamRec) {
    const done = await prisma.examAttempt.findFirst({
      where: { userId: student.id, examId: fullExamRec.id, status: ExamAttemptStatus.COMPLETED },
    });
    if (!done) {
      const att = await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: fullExamRec.id,
          status: ExamAttemptStatus.COMPLETED,
          departmentIdAtAttempt: student.departmentId,
          answersState: { note: `${SEED_TAG} completed full exam` } as Prisma.InputJsonValue,
          totalScore: d(4),
          endTime: new Date(),
        },
      });
      // Tạo 1 câu attempt_detail mẫu (không cần full coverage; UI lịch sử/chấm vẫn có dữ liệu)
      const sc1 = pickQ('SC1');
      if (sc1) {
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: att.id,
            examQuestionId: null,
            questionId: sc1,
            orderIndex: 0,
            points: d(1),
            snapshot: {
              type: QuestionType.SINGLE_CHOICE,
              content: `${SEED_TAG}SC1 (snapshot demo - full exam)`,
              options: ['am', 'is', 'are', 'be'],
              correctAnswer: 'A',
            } as Prisma.InputJsonValue,
          },
        });
        await prisma.examAttempt.update({
          where: { id: att.id },
          data: {
            answersState: {
              note: `${SEED_TAG} completed full exam`,
              [eatq.id]: 'A',
            } as Prisma.InputJsonValue,
          },
        });
        await prisma.attemptDetail.create({
          data: {
            attemptId: att.id,
            questionId: sc1,
            examAttemptQuestionId: eatq.id,
            studentAnswer: 'A',
            isCorrect: true,
            scoreEarned: d(1),
          },
        });
      }
    }

    const pending = await prisma.examAttempt.findFirst({
      where: { userId: student2.id, examId: fullExamRec.id, status: ExamAttemptStatus.PENDING_GRADING },
    });
    if (!pending) {
      const essQuestion = await prisma.question.findFirst({
        where: { content: { startsWith: `${SEED_TAG}ESS1` } },
      });
      const essSlot = essQuestion
        ? await prisma.examQuestion.findFirst({ where: { examId: fullExamRec.id, questionId: essQuestion.id } })
        : null;
      if (essQuestion && essSlot) {
        const snap = {
          type: essQuestion.type,
          content: essQuestion.content,
          mediaUrls: essQuestion.mediaUrls,
          options: essQuestion.options,
          correctAnswer: essQuestion.correctAnswer,
        };
        const attPg = await prisma.examAttempt.create({
          data: {
            userId: student2.id,
            examId: fullExamRec.id,
            status: ExamAttemptStatus.PENDING_GRADING,
            departmentIdAtAttempt: student2.departmentId,
            answersState: { note: `${SEED_TAG} pending grading full exam` } as Prisma.InputJsonValue,
            endTime: new Date(),
          },
        });
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: attPg.id,
            examQuestionId: essSlot.id,
            questionId: essQuestion.id,
            orderIndex: 0,
            points: essSlot.points,
            snapshot: snap as Prisma.InputJsonValue,
          },
        });
        await prisma.examAttempt.update({
          where: { id: attPg.id },
          data: {
            answersState: {
              note: `${SEED_TAG} pending grading full exam`,
              [eatq.id]: 'This is a short essay answer for grading demo.',
            } as Prisma.InputJsonValue,
          },
        });
        await prisma.attemptDetail.create({
          data: {
            attemptId: attPg.id,
            questionId: essQuestion.id,
            examAttemptQuestionId: eatq.id,
            studentAnswer: 'This is a short essay answer for grading demo.',
            isCorrect: null,
            scoreEarned: null,
            teacherComment: null,
          },
        });
      }
    }
  }

  const fb = await prisma.feedback.findFirst({
    where: { content: { startsWith: `${SEED_TAG}feedback1` } },
  });
  if (!fb) {
    await prisma.feedback.create({
      data: {
        userId: student.id,
        content: `${SEED_TAG}feedback1 Giao diện ổn, mong thêm chế độ luyện theo chủ điểm.`,
        status: FeedbackStatus.PENDING,
      },
    });
  }

  const fb2 = await prisma.feedback.findFirst({
    where: { content: { startsWith: `${SEED_TAG}feedback_resolved` } },
  });
  if (!fb2) {
    await prisma.feedback.create({
      data: {
        userId: student2.id,
        content: `${SEED_TAG}feedback_resolved Đã xử lý xong lỗi hiển thị trên mobile.`,
        status: FeedbackStatus.RESOLVED,
        resolvedAt: new Date(),
      },
    });
  }

  // Một số môi trường/branch có thể chưa có bảng ImportJob trong schema.
  // Seed nên chạy được dù thiếu module import-jobs.
  const importJob = (prisma as any).importJob as
    | {
        findFirst: (args: any) => Promise<any>;
        create: (args: any) => Promise<any>;
      }
    | undefined;

  if (importJob) {
    const job = await importJob.findFirst({
      where: { sourceFileUrl: { contains: 'seed-import-demo' } },
    });
    if (!job) {
      await importJob.create({
        data: {
          createdById: adminMain.id,
          status: 'PENDING',
          sourceFileUrl: 'https://example.com/seed-import-demo.xlsx',
          resultSummary: { rows: 0, message: `${SEED_TAG} chờ xử lý` },
        },
      });
    }

    const jobDone = await importJob.findFirst({
      where: { sourceFileUrl: { contains: 'seed-import-done' } },
    });
    if (!jobDone) {
      await importJob.create({
        data: {
          createdById: teacher.id,
          status: 'DONE',
          sourceFileUrl: 'https://example.com/seed-import-done.xlsx',
          resultSummary: {
            rows: 42,
            inserted: 40,
            skipped: 2,
            message: `${SEED_TAG} import hoàn tất`,
          },
        },
      });
    }

    const jobFail = await importJob.findFirst({
      where: { sourceFileUrl: { contains: 'seed-import-fail' } },
    });
    if (!jobFail) {
      await importJob.create({
        data: {
          createdById: teacher.id,
          status: 'FAILED',
          sourceFileUrl: 'https://example.com/seed-import-fail.xlsx',
          resultSummary: { rows: 0 },
          errorReport: {
            code: 'PARSE_ERROR',
            message: 'Cột "Đáp án" thiếu ở dòng 3',
            lines: [3, 7],
          },
        },
      });
    }
  }

  const seedLog = await prisma.systemLog.findFirst({ where: { action: 'SEED_INITIAL' } });
  if (!seedLog) {
    await prisma.systemLog.create({
      data: {
        userId: adminMain.id,
        action: 'SEED_INITIAL',
        endpoint: '/prisma/seed',
      },
    });
  }

  // -----------------------
  // Thêm một số đề mẫu khác để test đa dạng hơn (cấu hình cố định, không thay đổi theo lượt thi như đề động).
  // -----------------------
  const extraExamDefs: { suffix: string; qKeys: string[] }[] = [
    { suffix: 'Đề kiểm tra Tiếng Anh — Ngữ pháp & Đọc hiểu', qKeys: ['SC1', 'MC1', 'ESS1'] },
    { suffix: 'Đề kiểm tra Tiếng Anh — Từ vựng & Viết', qKeys: ['SC2', 'MC1', 'SEC2'] },
    { suffix: 'Đề kiểm tra Mạng máy tính — Kiến thức cơ bản', qKeys: ['NET1', 'NET2', 'ESS1'] },
    { suffix: 'Đề kiểm tra Cơ sở dữ liệu — SQL cơ bản', qKeys: ['DB1', 'DB2', 'ESS1'] },
    { suffix: 'Đề kiểm tra Tin học văn phòng — Excel cơ bản', qKeys: ['OFF1', 'OFF2', 'ESS1'] },
    { suffix: 'Đề kiểm tra Tin học văn phòng — Word & Excel', qKeys: ['WORD1', 'SC1', 'ESS1'] },
    { suffix: 'Đề kiểm tra Bảo hiểm — Sản phẩm & Quy định', qKeys: ['BH_P01', 'BH_P02', 'BH_L03'] },
    { suffix: 'Đề kiểm tra Bảo hiểm — Tuân thủ & Chăm sóc khách', qKeys: ['BH_L01', 'BH_L02', 'BH_C01'] },
    { suffix: 'Đề kiểm tra Tổng hợp — Kiến thức cơ bản', qKeys: ['LEGACY1', 'SC2', 'ESS1'] },
    { suffix: 'Đề kiểm tra Nghe & Từ vựng', qKeys: ['LIST1', 'MC1', 'ESS1'] },
  ];

  const extraExamTitles: string[] = [];

  for (const def of extraExamDefs) {
    const title = `${SEED_TAG} ${def.suffix}`;
    let ex = await prisma.exam.findFirst({ where: { title } });
    if (!ex) {
      ex = await prisma.exam.create({
        data: {
          title,
          instruction: 'Đề thi mẫu gồm câu trắc nghiệm (1 hoặc nhiều đáp án) và câu tự luận.',
          timeLimitMins: 20,
          isDynamic: false,
          displayMode: ExamDisplayMode.ONE_BY_ONE,
          status: ExamStatus.PUBLISHED,
          createdById: teacher.id,
        },
      });

      // Lấy thông tin type của câu hỏi để phân section trắc nghiệm vs tự luận
      const qEntries: { id: string; key: string; type?: QuestionType }[] = [];
      for (const k of def.qKeys) {
        const qid = pickQ(k);
        if (!qid) continue;
        const qrec = await prisma.question.findUnique({ where: { id: qid }, select: { type: true } });
        qEntries.push({ id: qid, key: k, type: qrec?.type });
      }

      const nonEssay = qEntries.filter((e) => e.type !== QuestionType.ESSAY);
      const essays = qEntries.filter((e) => e.type === QuestionType.ESSAY);

      // Tạo section cho trắc nghiệm (nếu có)
      let secIndex = 0;
      if (nonEssay.length) {
        const s1 = await prisma.examSection.create({
          data: {
            examId: ex.id,
            orderIndex: secIndex++,
            code: 'TN',
            title: 'Phần I — Trắc nghiệm',
            instruction: 'Trắc nghiệm (1 hoặc nhiều đáp án).',
            timeLimitMins: 15,
            maxScore: d(nonEssay.length),
          },
        });
        let oi = 0;
        for (const e of nonEssay) {
          await prisma.examQuestion.create({
            data: {
              examId: ex.id,
              sectionId: s1.id,
              questionId: e.id,
              orderIndex: oi++,
              points: d(1),
            },
          });
        }
      }

      // Tạo section cho tự luận (nếu có)
      if (essays.length) {
        const s2 = await prisma.examSection.create({
          data: {
            examId: ex.id,
            orderIndex: secIndex++,
            code: 'TL',
            title: 'Phần II — Tự luận',
            instruction: 'Tự luận ngắn.',
            timeLimitMins: null,
            maxScore: d(essays.length * 5),
          },
        });
        let ei = 0;
        for (const e of essays) {
          await prisma.examQuestion.create({
            data: {
              examId: ex.id,
              sectionId: s2.id,
              questionId: e.id,
              orderIndex: ei++,
              points: d(5),
            },
          });
        }
      }
    }

    extraExamTitles.push(title);
  }

  /**
   * Seed “đủ mọi trường hợp” để test luồng phân tích:
   * - Nhiều đề khác nhau (để filter theo examId)
   * - Dữ liệu theo mốc 7/30/90 ngày
   * - Nhiều trạng thái attempt (COMPLETED/SUBMITTED/EXPIRED/IN_PROGRESS/PENDING_GRADING)
   *
   * Lưu ý: dashboard analytics chỉ tính COMPLETED (theo service), nên các trạng thái khác giúp bạn test “không bị tính vào thống kê”.
   */
  const allCasesLog = await prisma.systemLog.findFirst({ where: { userId: adminMain.id, action: 'SEED_ANALYTICS_ALL_CASES_V1' } });
  if (!allCasesLog) {
    const mkPast = (daysAgo: number) => {
      const d0 = new Date();
      d0.setDate(d0.getDate() - daysAgo);
      return d0;
    };

    const extraExams = await prisma.exam.findMany({
      where: { title: { in: extraExamTitles.slice(0, 5) } },
      select: { id: true, title: true },
      orderBy: { title: 'asc' },
    });
    const exA = extraExams[0];
    const exB = extraExams[1] ?? extraExams[0];
    const exC = extraExams[2] ?? extraExams[0];

    async function createAttemptWithItems(params: {
      userId: string;
      deptId: string | null;
      examId: string;
      status: ExamAttemptStatus;
      daysAgo: number;
      note: string;
      items: Array<{ key: string; ok: boolean | null; points?: string; answer?: Prisma.InputJsonValue }>;
      totalScore?: Prisma.Decimal | null;
    }) {
      const att = await prisma.examAttempt.create({
        data: {
          userId: params.userId,
          examId: params.examId,
          status: params.status,
          departmentIdAtAttempt: params.deptId,
          startTime: mkPast(params.daysAgo),
          endTime: params.status === ExamAttemptStatus.IN_PROGRESS ? null : mkPast(params.daysAgo),
          answersState: { note: params.note } as Prisma.InputJsonValue,
          totalScore: params.totalScore ?? null,
        },
      });

      let oi = 0;
      const state: Record<string, unknown> = { note: params.note };
      let total = new Prisma.Decimal(0);

      for (const it of params.items) {
        const qid = pickQ(it.key);
        if (!qid) continue;
        const qrec = await prisma.question.findUnique({
          where: { id: qid },
          select: { type: true, content: true, options: true, correctAnswer: true, mediaUrls: true },
        });
        const pts = it.points ? d(it.points) : d(1);
        const eatq = await prisma.examAttemptQuestion.create({
          data: {
            attemptId: att.id,
            examQuestionId: null,
            questionId: qid,
            orderIndex: oi++,
            points: pts,
            snapshot: {
              type: qrec?.type,
              content: qrec?.content,
              options: qrec?.options,
              mediaUrls: qrec?.mediaUrls,
              correctAnswer: qrec?.correctAnswer,
            } as Prisma.InputJsonValue,
          },
        });

        const ans = it.answer ?? (it.ok === null ? null : it.ok ? 'A' : 'B');
        state[eatq.id] = ans;

        const scoreEarned = it.ok === null ? null : it.ok ? pts : d(0);
        if (scoreEarned != null) total = total.add(scoreEarned);

        await prisma.attemptDetail.create({
          data: {
            attemptId: att.id,
            questionId: qid,
            examAttemptQuestionId: eatq.id,
            studentAnswer: ans as Prisma.InputJsonValue,
            isCorrect: it.ok === null ? null : it.ok,
            scoreEarned,
          },
        });
      }

      await prisma.examAttempt.update({
        where: { id: att.id },
        data: {
          answersState: state as Prisma.InputJsonValue,
          totalScore: params.totalScore ?? (params.status === ExamAttemptStatus.COMPLETED ? total : null),
        },
      });
      return att.id;
    }

    // Khoa Kinh tế: 2 lượt COMPLETED gần đây trên 2 đề khác nhau → test filter theo examId + days=7
    if (exA?.id) {
      await createAttemptWithItems({
        userId: ecoStudent.id,
        deptId: ecoStudent.departmentId,
        examId: exA.id,
        status: ExamAttemptStatus.COMPLETED,
        daysAgo: 3,
        note: `${SEED_TAG} ALL-CASES: econ/completed/exA`,
        items: [
          { key: 'SC1', ok: true },
          { key: 'SC2', ok: true },
          { key: 'READ1', ok: false },
        ],
      });
    }
    if (exB?.id) {
      await createAttemptWithItems({
        userId: ecoStudent.id,
        deptId: ecoStudent.departmentId,
        examId: exB.id,
        status: ExamAttemptStatus.COMPLETED,
        daysAgo: 6,
        note: `${SEED_TAG} ALL-CASES: econ/completed/exB`,
        items: [
          { key: 'NET1', ok: true },
          { key: 'NET2', ok: false },
          { key: 'ESS1', ok: null, points: '5', answer: 'Bài tự luận (demo) — chấm tay.' },
        ],
      });
    }

    // Khoa CNTT: 1 lượt COMPLETED cũ (>90 ngày) để test lọc days=90 không thấy
    if (exC?.id) {
      await createAttemptWithItems({
        userId: student.id,
        deptId: student.departmentId,
        examId: exC.id,
        status: ExamAttemptStatus.COMPLETED,
        daysAgo: 120,
        note: `${SEED_TAG} ALL-CASES: it/completed/old/exC`,
        items: [
          { key: 'DB1', ok: true },
          { key: 'DB2', ok: false },
          { key: 'SEC1', ok: true },
        ],
      });
    }

    // Các trạng thái khác (để test không tính vào analytics)
    if (exA?.id) {
      await createAttemptWithItems({
        userId: student.id,
        deptId: student.departmentId,
        examId: exA.id,
        status: ExamAttemptStatus.SUBMITTED,
        daysAgo: 2,
        note: `${SEED_TAG} ALL-CASES: submitted (không tính analytics)`,
        items: [
          { key: 'SC1', ok: null },
          { key: 'ESS1', ok: null, points: '5', answer: 'Nộp bài nhưng chưa chấm.' },
        ],
      });
      await createAttemptWithItems({
        userId: student.id,
        deptId: student.departmentId,
        examId: exA.id,
        status: ExamAttemptStatus.EXPIRED,
        daysAgo: 8,
        note: `${SEED_TAG} ALL-CASES: expired (không tính analytics)`,
        items: [{ key: 'SC2', ok: null }],
      });
      await createAttemptWithItems({
        userId: student2.id,
        deptId: student2.departmentId,
        examId: exA.id,
        status: ExamAttemptStatus.IN_PROGRESS,
        daysAgo: 0,
        note: `${SEED_TAG} ALL-CASES: in-progress (có câu để UI không rỗng)`,
        items: [{ key: 'SC3', ok: null }],
      });
    }

    await prisma.systemLog.create({
      data: { userId: adminMain.id, action: 'SEED_ANALYTICS_ALL_CASES_V1', endpoint: '/prisma/seed' },
    });
  }

  const flowLogs: [string, string, string][] = [
    [adminMain.id, 'SEED_FLOW_LOGIN', 'POST /api/auth/login'],
    [teacher.id, 'SEED_FLOW_LIST_EXAMS', 'GET /api/exams'],
    [student.id, 'SEED_FLOW_VIEW_RESULT', 'GET /api/exam-attempts'],
  ];
  for (const [uid, action, endpoint] of flowLogs) {
    const exists = await prisma.systemLog.findFirst({ where: { userId: uid, action } });
    if (!exists) {
      await prisma.systemLog.create({
        data: { userId: uid, action, endpoint },
      });
    }
  }

  // In ra console danh sách tài khoản + mật khẩu tương ứng để bạn tiện test login + phân quyền
  const seededUsers = await prisma.user.findMany({
    where: { email: { contains: '@squiz.local' } },
    select: { email: true, role: true },
    orderBy: { email: 'asc' },
  });
  const roleToPwd: Record<string, string> = {
    [UserRole.ADMIN]: 'Admin@123',
    [UserRole.TEACHER]: 'Teacher@123',
    [UserRole.STUDENT]: 'Student@123',
  };
  const usersOut = seededUsers.map((u) => `${u.email} / ${roleToPwd[u.role] ?? 'N/A'}`);

  console.log('Seed OK:', {
    users: usersOut,
    exams: {
      publishedStatic: examTitle,
      dynamicMatrix: dynTitle,
      poolGroup: poolTitle,
      insuranceStatic: insExamTitle,
      insurancePool: insPoolTitle,
      insuranceDynamic: insDynTitle,
      draft: draftTitle,
      archived: archTitle,
      demoDeptScope: deptScopeDemoTitle,
      demoOpenWindowMax2: openWindowAllTitle,
      extraExams: extraExamTitles,
    },
    docs: 'docs/flows/12-de-theo-don-vi-va-cua-so-thoi-gian.md',
  });
}

let exitCode = 0;
main()
  .catch((e) => {
    exitCode = 1;
    console.error(e);
  })
  .finally(async () => {
    await prisma.$disconnect();
    // Trong Docker/CI đôi khi Node không tự thoát dù đã disconnect Prisma
    process.exit(exitCode);
  });
