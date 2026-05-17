/**
 * seed-contests.cjs — Tạo 15 cuộc thi mẫu từ ngân hàng câu hỏi
 *
 * Mỗi contest có 1 internal Exam (type=CONTEST, contestId unique) — bypass
 * ContestsService để write thẳng DB (giống pattern của seed-exams.cjs).
 *
 * Mỗi internal exam có 1-3 sections RANDOM_TOPIC (mix topic + difficulty
 * coverage). Tận dụng dữ liệu đã có trong DB từ seed-questions.cjs.
 *
 * Idempotent — bỏ qua contest đã tồn tại theo `code`.
 *
 * Dải thời gian:
 *   3 ENDED   — đã kết thúc 10-60 ngày trước (cho leaderboard demo)
 *   4 ONGOING — đang diễn ra (featured)
 *   6 UPCOMING— sẽ bắt đầu trong 3-30 ngày tới (1 số có pre-register)
 *   2 ARCHIVED— cuộc thi cũ đã archive
 *
 * Chạy:  DATABASE_URL="..." node scripts/seed-contests.cjs
 */

'use strict';

const path = require('path');
const fs = require('fs');

function loadEnv() {
  const root = path.join(__dirname, '..', '..', '.env');
  const local = path.join(__dirname, '..', '.env');
  if (fs.existsSync(root)) require('dotenv').config({ path: root });
  if (fs.existsSync(local)) require('dotenv').config({ path: local });
}

/* ─── ADMIN user ID (le.nam@squiz.local) ─────────────────────────────── */
const ADMIN_ID = '81472a26-399a-4274-b603-bcb68de07a9f';

/* ─── Topic IDs (copy từ seed-exams.cjs để consistent) ─────────────── */
const T = {
  // TCNH
  TCNH_NVNHTM: '8975e37b-a7cc-4bea-9eea-e5be2894554b',
  TCNH_PTBCTC: 'd7ffc0e2-fd9e-4348-bcab-d2087554fcd5',
  TCNH_TTCK: 'b75dbfc1-cc4e-43e1-ace2-ce1f59fb9591',
  TCNH_QTRRTC: 'ffbccb33-f2ee-4e60-b20a-7ceb9f33790b',
  TCNH_TCQT: '071884e1-6a8b-46f1-bbce-b1d86cbe3fe8',
  TCNH_KTQT: 'c705930e-ff02-4874-bc1f-52dc5b9423a6',
  TCNH_DDNNTC: '90253674-4eee-407b-8ad1-36627e1dfb4f',
  // BH
  BH_NLCBCBH: 'bd16bb6b-abea-4a60-b235-7bdff87175b3',
  BH_BHSKTN: '8b9d5dc4-2906-4839-a703-151b958f1281',
  BH_LKDBH: '29f1ae9c-5a4e-4beb-a687-828c7fb628e5',
  // BDS
  BDS_MGBDS: '2c56b0cd-e659-46fd-9589-c42ed51c0e69',
  BDS_KDBDS: 'cddb1ab7-1bd8-4d14-b380-1910dc149bc4',
  BDS_PLDDNO: 'c0385ac1-db71-4c89-9b62-d0bf84ed5dca',
  BDS_DGBDS: 'f2b205cf-79b2-4ac1-b969-9278b59210e6',
  // SHLX
  SHLX_LGTDB: '66c84807-37d6-4e20-9879-fc06b885fa28',
  SHLX_HTBBH: '948af2a6-897e-45b2-a461-bd52976a02dc',
  SHLX_KTLXAT: '94ac8941-d88d-4a70-a0e4-264827b4c244',
  // CNTT
  CNTT_CSDLS: '91a35643-f9c6-4891-b772-81dd0e24ea3c',
  CNTT_CTDLGT: '6551d2d8-461f-41a8-bb51-cbcb2f2aee07',
  CNTT_ATTTBM: '666cfc37-99eb-4e2e-9c44-4f6e6521a8f6',
  // KNMN
  KNMN_KNGTUX: '421cf34e-d5eb-4a1a-a6f1-49d988caf3cb',
  KNMN_KNTT: '897e7ece-0895-4c2d-81e5-acc0929b5907',
  KNMN_QLTG: 'f20ddf13-2cd3-4a9e-a7cf-fb447bf78aac',
  KNMN_KNLVN: '3f9fdf21-bdce-41bd-80f5-e985a6a974dc',
  // GDPT
  GDPT_THKHTN: '501e207d-1748-488d-a941-933985357dc1',
  GDPT_OTV1MT: '18a7ac6a-cb01-40d9-9c46-d2d9bec46b59',
  GDPT_THKHXH: '6ac6e4f5-18a1-42a3-b5e9-d2aa60416b31',
  // PLCC
  PLCC_HPHTCT: '41652b1a-fd1d-4030-b6c9-daaf4099538a',
  PLCC_LBHVBQ: 'c5884ab2-0a41-402e-ac41-39de8f5cea03',
  PLCC_LDSHS: 'cf61c9b4-925a-4e85-8701-13bbede2517c',
  // QTLD
  QTLD_QTCL: '5ea191c6-dae6-47f0-9987-2fae16278c01',
  QTLD_QTNNL: '07cc203e-b2a7-4f8e-8a33-a1c4ac39f877',
  QTLD_QTSTD: '4cf6b1c3-6502-41be-a6b3-a69bd00ae186',
  // NNCC
  NNCC_LTTLR: '0d8b81d0-a607-4836-b794-41189253fec2',
  NNCC_NPTACB: 'bb37d4bf-740d-4a74-a968-5d8448ec637b',
  // KTHT
  KTHT_LHTX: '521bd596-0ffe-4a7d-b411-9eed385b6a92',
  KTHT_HTXKM: 'bafc1963-1c13-4e27-abe0-517a764438b3',
  // YTDP
  YTDP_DLHCB: '693504e4-16ae-439e-9736-f8876f760473',
  YTDP_DLS: 'c15f2fe1-1334-460c-89f6-5c9966ac3eb1',
};

/* ─── Helpers ────────────────────────────────────────────────────────── */
const D = (offsetDays, hour = 9) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, 0, 0, 0);
  return d;
};
const sec = (code, title, topicKey, count) => ({ code, title, topicKey, count });

/* ─── 15 contest definitions ─────────────────────────────────────────── */
const CONTESTS = [
  // ═══ ARCHIVED (2) — cuộc thi rất cũ ═══════════════════════════════
  {
    code: 'CT-2025-Q4-01',
    title: 'Cuộc thi Quý IV 2025 — Tài chính & Ngân hàng',
    shortDesc: 'Khởi động kỷ niệm thành lập, tổng kết kiến thức TC-NH.',
    description:
      '## Thể lệ\n\nCuộc thi tổng hợp kiến thức **Tài chính - Ngân hàng** mở rộng cho toàn thể cán bộ. Mọi level đều có thể tham gia.\n\n- Hình thức: 30 câu trắc nghiệm + 1 câu tự luận ngắn\n- Thời gian: 30 phút\n- Giải thưởng: Top 10 nhận voucher học tập 500K-2M',
    startAt: D(-180),
    endAt: D(-150),
    timeLimitMins: 30,
    status: 'ARCHIVED',
    featured: false,
    showOnHome: false,
    aiAutoGradeEssay: false,
    sections: [
      sec('S1', 'Nghiệp vụ Ngân hàng Thương mại', 'TCNH_NVNHTM', 4),
      sec('S2', 'Phân tích Báo cáo Tài chính', 'TCNH_PTBCTC', 4),
      sec('S3', 'Đạo đức Nghề nghiệp', 'TCNH_DDNNTC', 3),
    ],
  },
  {
    code: 'CT-2025-Q4-02',
    title: 'Cuộc thi Quý IV 2025 — Pháp luật cơ bản',
    shortDesc: 'Sân chơi tìm hiểu Hiến pháp & Pháp luật cho cán bộ.',
    description:
      '## Thể lệ\n\nCuộc thi pháp luật mở rộng. Tổng kết quý 4/2025.',
    startAt: D(-160),
    endAt: D(-130),
    timeLimitMins: 25,
    status: 'ARCHIVED',
    featured: false,
    showOnHome: false,
    aiAutoGradeEssay: false,
    sections: [
      sec('S1', 'Hiến pháp & Hệ thống Chính trị', 'PLCC_HPHTCT', 6),
      sec('S2', 'Luật ban hành VBQPPL', 'PLCC_LBHVBQ', 3),
    ],
  },

  // ═══ ENDED (3) — đã kết thúc 10-60 ngày trước, có leaderboard ═══════
  {
    code: 'CT-2026-03',
    title: 'Cuộc thi Tháng 3/2026 — Chuyên đề CNTT',
    shortDesc: 'Kiểm tra kiến thức CNTT chuyên sâu cho lập trình viên.',
    description:
      '## Đối tượng\n\nDành cho cán bộ kỹ thuật phần mềm và quản lý hệ thống.\n\n## Hình thức\n\n- 12 câu hỏi tổng hợp về Cơ sở dữ liệu, Cấu trúc dữ liệu, An toàn thông tin\n- Thời gian: 25 phút\n- Top 5 vào vòng demo dự án',
    startAt: D(-50),
    endAt: D(-40),
    timeLimitMins: 25,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: false,
    aiAutoGradeEssay: false,
    sections: [
      sec('S1', 'Cơ sở dữ liệu', 'CNTT_CSDLS', 4),
      sec('S2', 'Cấu trúc dữ liệu & Giải thuật', 'CNTT_CTDLGT', 5),
      sec('S3', 'An toàn thông tin', 'CNTT_ATTTBM', 3),
    ],
  },
  {
    code: 'CT-2026-04',
    title: 'Cuộc thi Tháng 4/2026 — Y tế Dự phòng',
    shortDesc: 'Cập nhật kiến thức y tế dự phòng & dược lý cơ bản.',
    description:
      '## Cuộc thi nội bộ\n\nDành cho khối y tế và cán bộ chăm sóc sức khỏe doanh nghiệp.',
    startAt: D(-30),
    endAt: D(-22),
    timeLimitMins: 20,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: false,
    aiAutoGradeEssay: false,
    sections: [
      sec('S1', 'Dược lý học Cơ bản', 'YTDP_DLHCB', 6),
      sec('S2', 'Dược lâm sàng', 'YTDP_DLS', 3),
    ],
  },
  {
    code: 'CT-2026-05',
    title: 'Cuộc thi Tháng 4/2026 — Bảo hiểm & Bất động sản',
    shortDesc: 'Sân chơi cho khối kinh doanh BH & BĐS.',
    description: 'Tổng kết hoạt động Q1/2026.',
    startAt: D(-20),
    endAt: D(-12),
    timeLimitMins: 30,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: false,
    aiAutoGradeEssay: false,
    sections: [
      sec('S1', 'Nguyên lý cơ bản Bảo hiểm', 'BH_NLCBCBH', 4),
      sec('S2', 'Môi giới Bất động sản', 'BDS_MGBDS', 3),
      sec('S3', 'Pháp luật Đất đai - Nhà ở', 'BDS_PLDDNO', 4),
    ],
  },

  // ═══ ONGOING (4) — đang diễn ra, FEATURED ════════════════════════════
  {
    code: 'CT-2026-FLAGSHIP',
    title: 'Đại hội Tri thức 2026 — Cuộc thi tổng hợp toàn công ty',
    shortDesc:
      '🏆 Cuộc thi lớn nhất năm — phủ rộng 12 lĩnh vực chuyên môn. Giải thưởng tổng giá trị 100 triệu đồng.',
    description:
      '## 🏆 Cuộc thi tri thức quy mô toàn công ty\n\n### Đối tượng\nMọi cán bộ nhân viên không phân biệt level.\n\n### Hình thức\n\n- **20 câu trắc nghiệm tổng hợp** từ 8 lĩnh vực\n- **Thời gian: 40 phút**\n- **Pre-register required** — phải ghi danh trước\n\n### Cơ cấu giải thưởng\n\n| Hạng | Số lượng | Giải thưởng |\n|------|----------|-------------|\n| 🥇 Nhất | 1 | 30,000,000 VNĐ + Cúp |\n| 🥈 Nhì | 2 | 15,000,000 VNĐ |\n| 🥉 Ba | 3 | 8,000,000 VNĐ |\n| Khuyến khích | 10 | Voucher 1,000,000 VNĐ |\n\n### Tiêu chí xếp hạng\n\nĐiểm số > Thời gian hoàn thành',
    startAt: D(-3),
    endAt: D(7),
    timeLimitMins: 40,
    status: 'PUBLISHED',
    featured: true,
    showOnHome: true,
    showCountdown: true,
    aiAutoGradeEssay: false,
    allowPreRegister: true,
    showRegistrants: true,
    registerDeadline: D(-1, 23),
    rankCriteria: 'SCORE', // valid enum: SCORE | TIME | EARLIEST
    topN: 16,
    sections: [
      sec('S1', 'Tài chính - Ngân hàng', 'TCNH_NVNHTM', 4),
      sec('S2', 'Bảo hiểm', 'BH_NLCBCBH', 3),
      sec('S3', 'Bất động sản', 'BDS_MGBDS', 3),
      sec('S4', 'Pháp luật', 'PLCC_HPHTCT', 4),
      sec('S5', 'Kỹ năng mềm', 'KNMN_KNTT', 3),
      sec('S6', 'Y tế Dự phòng', 'YTDP_DLHCB', 3),
    ],
  },
  {
    code: 'CT-2026-05-01',
    title: 'Cuộc thi Tháng 5/2026 — Kỹ năng mềm cho lãnh đạo',
    shortDesc: 'Dành cho cán bộ quản lý cấp trung và cấp cao.',
    description:
      '## Mục tiêu\n\nĐánh giá và bồi dưỡng kỹ năng mềm trong môi trường lãnh đạo.\n\n- 12 câu hỏi: giao tiếp, làm việc nhóm, quản lý thời gian, thuyết trình\n- Thời gian: 25 phút\n- Bao gồm 1 câu tự luận về tình huống lãnh đạo (AI tự chấm)',
    startAt: D(-2),
    endAt: D(8),
    timeLimitMins: 25,
    status: 'PUBLISHED',
    featured: true,
    showOnHome: true,
    aiAutoGradeEssay: true, // AI sẽ tự chấm câu tự luận nếu có
    minLevel: 5,
    sections: [
      sec('S1', 'Kỹ năng Giao tiếp Ứng xử', 'KNMN_KNGTUX', 3),
      sec('S2', 'Kỹ năng Thuyết trình', 'KNMN_KNTT', 4),
      sec('S3', 'Quản lý Thời gian', 'KNMN_QLTG', 3),
      sec('S4', 'Kỹ năng Làm việc Nhóm', 'KNMN_KNLVN', 3),
    ],
  },
  {
    code: 'CT-2026-05-02',
    title: 'Cuộc thi Tháng 5/2026 — Pháp luật chuyên sâu',
    shortDesc: 'Sân chơi cho cán bộ pháp chế và kiểm toán nội bộ.',
    description:
      'Cuộc thi tập trung vào Hiến pháp, Luật ban hành VBQPPL và Luật Dân sự - Hôn nhân.',
    startAt: D(-1),
    endAt: D(10),
    timeLimitMins: 30,
    status: 'PUBLISHED',
    featured: true,
    showOnHome: true,
    aiAutoGradeEssay: false,
    sections: [
      sec('S1', 'Hiến pháp & Hệ thống Chính trị', 'PLCC_HPHTCT', 6),
      sec('S2', 'Luật ban hành VBQPPL', 'PLCC_LBHVBQ', 3),
      sec('S3', 'Luật Dân sự & Hôn nhân Gia đình', 'PLCC_LDSHS', 3),
    ],
  },
  {
    code: 'CT-2026-05-03',
    title: 'Cuộc thi Tháng 5/2026 — Sát hạch Lái xe & ATGT',
    shortDesc: 'Ôn luyện luật giao thông đường bộ cho lái xe công vụ.',
    description: 'Cuộc thi dành cho đội lái xe công vụ và cán bộ thường xuyên di chuyển.',
    startAt: D(0),
    endAt: D(5),
    timeLimitMins: 15,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: true,
    aiAutoGradeEssay: false,
    sections: [
      sec('S1', 'Luật Giao thông Đường bộ', 'SHLX_LGTDB', 4),
      sec('S2', 'Hệ thống Biển báo', 'SHLX_HTBBH', 4),
      sec('S3', 'Kỹ thuật Lái xe An toàn', 'SHLX_KTLXAT', 3),
    ],
  },

  // ═══ UPCOMING (6) — sẽ bắt đầu ════════════════════════════════════════
  {
    code: 'CT-2026-06-01',
    title: 'Cuộc thi Tháng 6/2026 — Quản trị Nhân lực',
    shortDesc: 'Cuộc thi dành cho cán bộ HR và quản lý đội nhóm.',
    description:
      '## Nội dung\n\nKiểm tra kiến thức về:\n- Quản trị Chất lượng\n- Quản trị Nguồn Nhân lực\n- Quản trị Sản xuất Tác nghiệp',
    startAt: D(5),
    endAt: D(15),
    timeLimitMins: 30,
    status: 'PUBLISHED',
    featured: true,
    showOnHome: true,
    aiAutoGradeEssay: false,
    allowPreRegister: true,
    showRegistrants: false,
    registerDeadline: D(4, 23),
    sections: [
      sec('S1', 'Quản trị Chất lượng', 'QTLD_QTCL', 4),
      sec('S2', 'Quản trị Nguồn Nhân lực', 'QTLD_QTNNL', 4),
      sec('S3', 'Quản trị Sản xuất Tác nghiệp', 'QTLD_QTSTD', 3),
    ],
  },
  {
    code: 'CT-2026-06-02',
    title: 'Cuộc thi Tháng 6/2026 — Tài chính Quốc tế & Đầu tư',
    shortDesc: 'Dành cho khối Treasury và đầu tư.',
    description: 'Cuộc thi chuyên sâu về tài chính quốc tế và quản trị rủi ro.',
    startAt: D(7),
    endAt: D(17),
    timeLimitMins: 30,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: true,
    aiAutoGradeEssay: false,
    allowPreRegister: true,
    sections: [
      sec('S1', 'Tài chính Quốc tế', 'TCNH_TCQT', 3),
      sec('S2', 'Quản trị Rủi ro Tài chính', 'TCNH_QTRRTC', 3),
      sec('S3', 'Thị trường Chứng khoán', 'TCNH_TTCK', 3),
      sec('S4', 'Kế toán Quản trị', 'TCNH_KTQT', 3),
    ],
  },
  {
    code: 'CT-2026-06-03',
    title: 'Cuộc thi Tháng 6/2026 — Tiếng Anh chuyên ngành',
    shortDesc: 'Ngữ pháp & từ vựng tiếng Anh nâng cao.',
    description:
      'Cuộc thi tiếng Anh chuyên ngành dành cho cán bộ thường xuyên giao tiếp với đối tác nước ngoài.',
    startAt: D(10),
    endAt: D(20),
    timeLimitMins: 25,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: true,
    aiAutoGradeEssay: true, // có thể có essay tiếng Anh
    sections: [
      sec('S1', 'Lý thuyết Thì & Loại từ', 'NNCC_LTTLR', 4),
      sec('S2', 'Ngữ pháp & Từ vựng cơ bản', 'NNCC_NPTACB', 5),
    ],
  },
  {
    code: 'CT-2026-07-01',
    title: 'Cuộc thi Tháng 7/2026 — Hợp tác xã & Kinh tế Tập thể',
    shortDesc: 'Sân chơi dành riêng cho cán bộ HTX và KTHT.',
    description: 'Phổ biến chính sách mới về Luật HTX và phát triển kinh tế tập thể.',
    startAt: D(15),
    endAt: D(25),
    timeLimitMins: 20,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: true,
    aiAutoGradeEssay: false,
    allowPreRegister: true,
    sections: [
      sec('S1', 'Luật Hợp tác xã', 'KTHT_LHTX', 5),
      sec('S2', 'HTX Kinh doanh & Mua bán', 'KTHT_HTXKM', 3),
    ],
  },
  {
    code: 'CT-2026-07-02',
    title: 'Cuộc thi Tháng 7/2026 — Giáo dục Phổ thông',
    shortDesc: 'Kiến thức KH Tự nhiên & KH Xã hội cấp THPT.',
    description: 'Sân chơi giúp các bậc phụ huynh ôn lại kiến thức để đồng hành cùng con.',
    startAt: D(20),
    endAt: D(28),
    timeLimitMins: 30,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: true,
    aiAutoGradeEssay: false,
    sections: [
      sec('S1', 'Tổng hợp KH Tự nhiên', 'GDPT_THKHTN', 4),
      sec('S2', 'Ôn tập V.1 - Môn Toán', 'GDPT_OTV1MT', 4),
      sec('S3', 'Tổng hợp KH Xã hội', 'GDPT_THKHXH', 3),
    ],
  },
  {
    code: 'CT-2026-08-01',
    title: 'Cuộc thi Tháng 8/2026 — Bảo hiểm Sức khỏe & An sinh',
    shortDesc: 'Sự kiện sắp ra mắt — chỉ ghi danh trước.',
    description:
      '## 🔜 Đang chuẩn bị\n\nThông tin chi tiết sẽ được cập nhật. Học viên có thể ghi danh trước để nhận thông báo khi cuộc thi bắt đầu.',
    startAt: D(28),
    endAt: D(38),
    timeLimitMins: 25,
    status: 'PUBLISHED',
    featured: false,
    showOnHome: true,
    aiAutoGradeEssay: false,
    allowPreRegister: true,
    showRegistrants: true,
    registerDeadline: D(27, 23),
    sections: [
      sec('S1', 'Bảo hiểm Sức khỏe & Tai nạn', 'BH_BHSKTN', 3),
      sec('S2', 'Nguyên lý cơ bản Bảo hiểm', 'BH_NLCBCBH', 4),
      sec('S3', 'Luật Kinh doanh Bảo hiểm', 'BH_LKDBH', 3),
    ],
  },
];

if (CONTESTS.length !== 15) {
  throw new Error(`CONTESTS phải có đúng 15 mục, hiện có ${CONTESTS.length}`);
}

/* ─── Main ────────────────────────────────────────────────────────────── */
async function main() {
  loadEnv();
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();

  let created = 0;
  let skipped = 0;
  let failed = 0;

  try {
    console.log(`\n[seed-contests] Bắt đầu tạo ${CONTESTS.length} cuộc thi mẫu…\n`);

    for (const [idx, def] of CONTESTS.entries()) {
      const num = String(idx + 1).padStart(2, '0');
      try {
        // Idempotent — bỏ qua nếu code đã tồn tại
        const existing = await prisma.contest.findUnique({ where: { code: def.code } });
        if (existing) {
          console.log(`  [${num}] ⏭  BỎ QUA  ${def.code} — ${def.title.slice(0, 50)}`);
          skipped++;
          continue;
        }

        // Validate: mỗi section's topicKey phải có trong T
        for (const s of def.sections) {
          if (!T[s.topicKey]) {
            throw new Error(`topicKey "${s.topicKey}" không tìm thấy trong map T`);
          }
        }

        await prisma.$transaction(async (tx) => {
          // 1. Tạo Contest
          const contest = await tx.contest.create({
            data: {
              code: def.code,
              title: def.title,
              shortDesc: def.shortDesc ?? null,
              description: def.description ?? null,
              bannerUrl: def.bannerUrl ?? null,
              startAt: def.startAt,
              endAt: def.endAt,
              minLevel: def.minLevel ?? null,
              maxLevel: def.maxLevel ?? null,
              departmentIds: [],
              maxAttemptsPerUser: def.maxAttemptsPerUser ?? 1,
              pickMode: 'FIXED',
              leaderboardEnabled: true,
              rankCriteria: def.rankCriteria ?? 'SCORE',
              topN: def.topN ?? 10,
              announceAfterEnd: false,
              timeLimitMins: def.timeLimitMins ?? null,
              displayMode: 'ONE_BY_ONE',
              showOnHome: def.showOnHome ?? true,
              showCountdown: def.showCountdown ?? true,
              featured: def.featured ?? false,
              allowPreRegister: def.allowPreRegister ?? false,
              showRegistrants: def.showRegistrants ?? false,
              registerDeadline: def.registerDeadline ?? null,
              status: def.status ?? 'PUBLISHED',
              createdById: ADMIN_ID,
            },
          });

          // 2. Tạo internal Exam (type=CONTEST, contestId unique)
          // Status PUBLISHED + reviewState APPROVED để học viên có thể start attempt.
          const exam = await tx.exam.create({
            data: {
              title: `[CONTEST] ${def.title}`,
              type: 'CONTEST',
              status: 'PUBLISHED',
              reviewState: 'APPROVED',
              visibility: 'PRIVATE', // ẩn khỏi danh sách "Đề thi" công khai
              displayMode: 'ONE_BY_ONE',
              timeLimitMins: def.timeLimitMins ?? null,
              maxAttemptsPerUser: def.maxAttemptsPerUser ?? 1,
              revealAnswersAfterSubmit: false, // không lộ đáp án để chống gian lận
              aiAutoGradeEssay: def.aiAutoGradeEssay ?? false,
              contestId: contest.id,
              createdById: ADMIN_ID,
            },
          });

          // 3. Tạo các sections RANDOM_TOPIC
          for (const [si, s] of def.sections.entries()) {
            await tx.examSection.create({
              data: {
                examId: exam.id,
                orderIndex: si + 1,
                code: s.code,
                title: s.title,
                mode: 'RANDOM_TOPIC',
                randomTopicId: T[s.topicKey],
                randomCount: s.count,
                shuffleOrder: true,
              },
            });
          }
        });

        const total = def.sections.reduce((sum, s) => sum + s.count, 0);
        const tag =
          def.status === 'ARCHIVED'
            ? '🗄  ARCHIVED'
            : def.endAt < new Date()
              ? '✅ ENDED   '
              : def.startAt <= new Date()
                ? '🔥 ONGOING '
                : '⏳ UPCOMING';
        console.log(
          `  [${num}] ✅ ${tag}  ${def.code} — ${def.title.slice(0, 50)}  (${def.sections.length} sec, ~${total} câu${def.aiAutoGradeEssay ? ', AI auto-grade' : ''})`,
        );
        created++;
      } catch (err) {
        console.error(
          `  [${num}] ❌ LỖI     ${def.code}: ${err.message}`,
        );
        failed++;
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(`\n[seed-contests] Hoàn thành:`);
  console.log(`  ✅ Tạo mới: ${created}`);
  console.log(`  ⏭  Bỏ qua : ${skipped}`);
  console.log(`  ❌ Lỗi    : ${failed}`);
  console.log(`  🏆 Tổng   : ${CONTESTS.length}\n`);

  if (failed > 0) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
