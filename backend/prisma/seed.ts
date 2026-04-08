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
  ImportJobStatus,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const SEED_TAG = 'SEED:';

const d = (v: string | number) => new Prisma.Decimal(v);

async function hash(pw: string) {
  return bcrypt.hash(pw, 10);
}

async function main() {
  const passAdmin = await hash('Admin@123');
  const passTeacher = await hash('Teacher@123');
  const passStudent = await hash('Student@123');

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

  const admin = await prisma.user.upsert({
    where: { email: 'admin@squiz.local' },
    update: { passwordHash: passAdmin, fullName: 'Quản trị hệ thống', role: 'ADMIN', departmentId: deptTraining.id, status: 'ACTIVE' },
    create: {
      email: 'admin@squiz.local',
      passwordHash: passAdmin,
      fullName: 'Quản trị hệ thống',
      role: UserRole.ADMIN,
      departmentId: deptTraining.id,
      status: UserStatus.ACTIVE,
    },
  });

  const teacher = await prisma.user.upsert({
    where: { email: 'teacher@squiz.local' },
    update: { passwordHash: passTeacher, fullName: 'Giáo viên mẫu', role: 'TEACHER', departmentId: deptIt.id, status: 'ACTIVE' },
    create: {
      email: 'teacher@squiz.local',
      passwordHash: passTeacher,
      fullName: 'Giáo viên mẫu',
      role: UserRole.TEACHER,
      departmentId: deptIt.id,
      status: UserStatus.ACTIVE,
    },
  });

  const student = await prisma.user.upsert({
    where: { email: 'student@squiz.local' },
    update: { passwordHash: passStudent, fullName: 'Học viên mẫu', role: 'STUDENT', departmentId: deptIt.id, status: 'ACTIVE' },
    create: {
      email: 'student@squiz.local',
      passwordHash: passStudent,
      fullName: 'Học viên mẫu',
      role: UserRole.STUDENT,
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

  const topicsData: { catId: string; name: string }[] = [
    { catId: catEn.id, name: `${SEED_TAG} Ngữ pháp` },
    { catId: catEn.id, name: `${SEED_TAG} Từ vựng` },
    { catId: catEn.id, name: `${SEED_TAG} Đọc hiểu` },
    { catId: catOffice.id, name: `${SEED_TAG} Microsoft Excel` },
    { catId: catOffice.id, name: `${SEED_TAG} Microsoft Word` },
    { catId: catCert.id, name: 'Kiến thức chung' },
  ];

  const topics: { id: string; name: string }[] = [];
  for (const t of topicsData) {
    let tp = await prisma.topic.findFirst({ where: { categoryId: t.catId, name: t.name } });
    if (!tp) {
      tp = await prisma.topic.create({ data: { categoryId: t.catId, name: t.name } });
    }
    topics.push(tp);
  }

  const topicGrammar = topics.find((x) => x.name.includes('Ngữ pháp'))!;
  const topicVocab = topics.find((x) => x.name.includes('Từ vựng'))!;
  const topicRead = topics.find((x) => x.name.includes('Đọc hiểu'))!;
  const topicExcel = topics.find((x) => x.name.includes('Excel'))!;
  const topicGeneral = topics.find((x) => x.name === 'Kiến thức chung')!;

  const tagNames = ['grammar', 'vocab', 'reading', 'excel', 'word', 'basic', 'office', 'demo'];
  const tags: { id: string; name: string }[] = [];
  for (const name of tagNames) {
    const tg = await prisma.tag.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    tags.push(tg);
  }

  const tagBy = (n: string) => tags.find((t) => t.name === n)!;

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
  ];

  const questions: { id: string; key: string }[] = [];

  for (const q of qDefs) {
    const existing = await prisma.question.findFirst({
      where: { content: { startsWith: `${SEED_TAG}${q.key}` } },
    });
    if (existing) {
      questions.push({ id: existing.id, key: q.key });
      continue;
    }

    const row = await prisma.question.create({
      data: {
        topicId: q.topicId,
        type: q.type,
        content: q.content,
        mediaUrls: [],
        difficulty: q.difficulty,
        options: q.options as Prisma.InputJsonValue | undefined,
        correctAnswer: q.correctAnswer as Prisma.InputJsonValue | undefined,
        sampleAnswer: q.sampleAnswer,
        explanation: q.explanation,
        usageCount: 0,
      },
    });
    questions.push({ id: row.id, key: q.key });

    for (const tn of q.tagNames) {
      const tid = tagBy(tn).id;
      await prisma.questionTag.upsert({
        where: { questionId_tagId: { questionId: row.id, tagId: tid } },
        update: {},
        create: { questionId: row.id, tagId: tid },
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
        isDynamic: false,
        displayMode: ExamDisplayMode.ONE_BY_ONE,
        status: ExamStatus.PUBLISHED,
        createdById: admin.id,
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

  /** Đề động: chỉ ma trận + 1 phần thi — khi Start sẽ random câu theo topic (không có exam_questions cố định). */
  const dynTitle = `${SEED_TAG} Đề động — matrix theo chủ điểm`;
  let dynExam = await prisma.exam.findFirst({ where: { title: dynTitle } });
  if (!dynExam) {
    dynExam = await prisma.exam.create({
      data: {
        title: dynTitle,
        instruction:
          'Mỗi lần bắt đầu làm bài, hệ thống chọn ngẫu nhiên câu theo ma trận (Ngữ pháp ×2, Từ vựng ×1).',
        timeLimitMins: 20,
        isDynamic: true,
        matrixConfig: {
          rows: [
            { topicId: topicGrammar.id, count: 2, points: 1 },
            { topicId: topicVocab.id, count: 1, points: 1 },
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
        createdById: admin.id,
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

  const examPublished = await prisma.exam.findFirst({ where: { title: examTitle } });
  if (examPublished) {
    const existingAttempt = await prisma.examAttempt.findFirst({
      where: { userId: student.id, examId: examPublished.id, status: ExamAttemptStatus.COMPLETED },
    });
    if (!existingAttempt) {
      const attempt = await prisma.examAttempt.create({
        data: {
          userId: student.id,
          examId: examPublished.id,
          status: ExamAttemptStatus.COMPLETED,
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

  const job = await prisma.importJob.findFirst({
    where: { sourceFileUrl: { contains: 'seed-import-demo' } },
  });
  if (!job) {
    await prisma.importJob.create({
      data: {
        createdById: admin.id,
        status: ImportJobStatus.PENDING,
        sourceFileUrl: 'https://example.com/seed-import-demo.xlsx',
        resultSummary: { rows: 0, message: `${SEED_TAG} chờ xử lý` },
      },
    });
  }

  const jobDone = await prisma.importJob.findFirst({
    where: { sourceFileUrl: { contains: 'seed-import-done' } },
  });
  if (!jobDone) {
    await prisma.importJob.create({
      data: {
        createdById: teacher.id,
        status: ImportJobStatus.DONE,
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

  const jobFail = await prisma.importJob.findFirst({
    where: { sourceFileUrl: { contains: 'seed-import-fail' } },
  });
  if (!jobFail) {
    await prisma.importJob.create({
      data: {
        createdById: teacher.id,
        status: ImportJobStatus.FAILED,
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

  const seedLog = await prisma.systemLog.findFirst({ where: { action: 'SEED_INITIAL' } });
  if (!seedLog) {
    await prisma.systemLog.create({
      data: {
        userId: admin.id,
        action: 'SEED_INITIAL',
        endpoint: '/prisma/seed',
      },
    });
  }

  const flowLogs: [string, string, string][] = [
    [admin.id, 'SEED_FLOW_LOGIN', 'POST /api/auth/login'],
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

  console.log('Seed OK:', {
    users: ['admin@squiz.local / Admin@123', 'teacher@squiz.local / Teacher@123', 'student@squiz.local / Student@123', 'student2@squiz.local / Student@123'],
    exams: {
      publishedStatic: examTitle,
      dynamicMatrix: dynTitle,
      poolGroup: poolTitle,
      draft: draftTitle,
      archived: archTitle,
    },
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
