/**
 * seed-exams.cjs — Tạo 30 đề thi mẫu từ ngân hàng câu hỏi
 *
 * Mỗi đề dùng ExamSection.mode = RANDOM_TOPIC (hệ thống tự chọn câu khi thi thử).
 * Idempotent: bỏ qua đề đã tồn tại (theo title).
 * Sau khi tạo, chạy backfill ExamTopicStat để cập nhật thống kê.
 *
 * Chạy:  DATABASE_URL="..." node scripts/seed-exams.cjs
 */

'use strict';

const path = require('path');
const fs   = require('fs');

function loadEnv() {
  const root  = path.join(__dirname, '..', '..', '.env');
  const local = path.join(__dirname, '..', '.env');
  if (fs.existsSync(root))  require('dotenv').config({ path: root });
  if (fs.existsSync(local)) require('dotenv').config({ path: local });
}

/* ─── ADMIN user ID (le.nam@squiz.local) ─────────────────────────────── */
const ADMIN_ID = '81472a26-399a-4274-b603-bcb68de07a9f';

/* ─── Topic IDs (từ DB — code → uuid) ──────────────────────────────── */
const T = {
  // TCNH
  TCNH_NVNHTM : '8975e37b-a7cc-4bea-9eea-e5be2894554b', // 4 q
  TCNH_PTBCTC : 'd7ffc0e2-fd9e-4348-bcab-d2087554fcd5', // 4 q
  TCNH_TTCK   : 'b75dbfc1-cc4e-43e1-ace2-ce1f59fb9591', // 3 q
  TCNH_QTRRTC : 'ffbccb33-f2ee-4e60-b20a-7ceb9f33790b', // 3 q
  TCNH_TCQT   : '071884e1-6a8b-46f1-bbce-b1d86cbe3fe8', // 3 q
  TCNH_QTTCDN : '6443b969-6037-4e89-8f5f-1e2fb9d270bd', // 2 q
  TCNH_TDDADT : 'c33dd77c-2f65-4f77-bcc1-4808b7206282', // 3 q
  TCNH_TDNCN  : '1a8b36a8-f2f2-45d4-b83c-b605b799b7e8', // 2 q
  TCNH_KTQT   : 'c705930e-ff02-4874-bc1f-52dc5b9423a6', // 3 q
  TCNH_DDNNTC : '90253674-4eee-407b-8ad1-36627e1dfb4f', // 3 q
  // BH
  BH_NLCBCBH  : 'bd16bb6b-abea-4a60-b235-7bdff87175b3', // 4 q
  BH_BHSKTN   : '8b9d5dc4-2906-4839-a703-151b958f1281', // 3 q
  BH_BHXHYTN  : '5d41827a-b082-4eba-a17c-8e7cc87d8485', // 3 q
  BH_BHNT     : '0d174653-bfb3-4235-a9c3-f8eea0be3aed', // 2 q
  BH_BHPNT    : '7af3075c-6cdb-43f4-8b4a-860090ff0bc4', // 3 q
  BH_LKDBH    : '29f1ae9c-5a4e-4beb-a687-828c7fb628e5', // 3 q
  BH_KNDLBH   : 'daf4423e-7ec1-48b0-b333-6c382f4db624', // 3 q
  BH_NVGDBT   : '3a725556-4cec-4330-84ea-c4a53584b4dc', // 3 q
  BH_QTRRTBH  : '19c20106-b4ea-4d79-ae7e-37568636283e', // 3 q
  BH_TBHA     : '0ec022f2-45e8-4acb-ba29-7dbfa5cd7069', // 3 q
  // BDS
  BDS_MGBDS   : '2c56b0cd-e659-46fd-9589-c42ed51c0e69', // 3 q
  BDS_KDBDS   : 'cddb1ab7-1bd8-4d14-b380-1910dc149bc4', // 3 q
  BDS_MBDS    : '568ff1e2-7c75-46d6-938f-64ec522dac2e', // 3 q
  BDS_PLDDNO  : 'c0385ac1-db71-4c89-9b62-d0bf84ed5dca', // 4 q
  BDS_TCTDB   : '31cb3a11-515e-44f3-bd10-d4e866d1aca7', // 3 q
  BDS_QLSGDB  : 'b9f36fb9-264a-41a9-89e9-292e77fe259f', // 3 q
  BDS_QLVHCC  : 'e21e34d3-2efe-4dd6-9baa-f19b009f225b', // 3 q
  BDS_QHHT   : '57fc809a-2e3e-48ad-94df-dc7782bae528', // 3 q
  BDS_DGBDS   : 'f2b205cf-79b2-4ac1-b969-9278b59210e6', // 3 q
  // SHLX
  SHLX_LGTDB  : '66c84807-37d6-4e20-9879-fc06b885fa28', // 4 q
  SHLX_HTBBH  : '948af2a6-897e-45b2-a461-bd52976a02dc', // 4 q
  SHLX_DDNLX  : 'c9192cf8-97e2-4759-b698-a7073269e904', // 3 q
  SHLX_KTLXAT : '94ac8941-d88d-4a70-a0e4-264827b4c244', // 3 q
  SHLX_QDVVT  : 'f6010a13-e8f4-47cb-b78e-516e4a49221a', // 3 q
  SHLX_SCCTN  : 'ce534307-c2bd-4910-9bbc-041a8bd0ad72', // 3 q
  SHLX_CTSCCB : '5d2c49a8-f6f9-4524-a9eb-c195c88ef05c', // 3 q
  SHLX_BTTHTH : '4ead648c-6cc4-4b69-b83d-72879114f7fd', // 3 q
  // CNTT
  CNTT_LTWFB  : '967efc9a-ce47-4f35-b2a3-1dad2469b9d3', // 3 q
  CNTT_CSDLS  : '91a35643-f9c6-4891-b772-81dd0e24ea3c', // 4 q
  CNTT_CTDLGT : '6551d2d8-461f-41a8-bb51-cbcb2f2aee07', // 6 q
  CNTT_ATTTBM : '666cfc37-99eb-4e2e-9c44-4f6e6521a8f6', // 3 q
  CNTT_KTCAA  : '7ca4c794-02e1-440c-af6a-e5db4397769f', // 3 q
  CNTT_TTNTAM : 'e13ba408-e3af-480d-bc62-d84b823462c0', // 3 q
  CNTT_KTPMSD : 'efbe4a55-85ec-4252-87a2-6cf2ca81bd29', // 3 q
  CNTT_QTHTD  : '400289c5-c6aa-45a4-8d84-e6b51308bd86', // 3 q
  // KNMN
  KNMN_KNGTUX : '421cf34e-d5eb-4a1a-a6f1-49d988caf3cb', // 3 q
  KNMN_KNTT   : '897e7ece-0895-4c2d-81e5-acc0929b5907', // 4 q
  KNMN_QLTG   : 'f20ddf13-2cd3-4a9e-a7cf-fb447bf78aac', // 4 q
  KNMN_KNPVXV : '01b47b9c-1db1-473d-a9e2-31857c87403e', // 2 q
  KNMN_TDPBCT : 'b7788dfe-8b13-4be0-8f02-bbcc666e6158', // 3 q
  KNMN_TTCXE  : '4fd3dc92-90fc-41c1-aa91-fa5d0fbbb09d', // 3 q
  KNMN_KNLVN  : '3f9fdf21-bdce-41bd-80f5-e985a6a974dc', // 3 q
  KNMN_KNVC   : 'ac442bf6-af4c-49c4-9df0-8cf94572b21b', // 3 q
  // GDPT
  GDPT_THKHTN : '501e207d-1748-488d-a941-933985357dc1', // 4 q
  GDPT_TNTMT  : '1da22add-bda9-4911-a628-fbfc2afc1d88', // 3 q
  GDPT_OTV1MT : '18a7ac6a-cb01-40d9-9c46-d2d9bec46b59', // 4 q
  GDPT_THKHXH : '6ac6e4f5-18a1-42a3-b5e9-d2aa60416b31', // 3 q
  GDPT_TNTMNV : '5206faae-202a-48a1-9f1c-62c33504e030', // 3 q
  GDPT_OTV1MNV: 'e93d4b8b-eca7-4a16-9a2b-6edec7d9eb57', // 3 q
  GDPT_TNTMTA : '16dd6be3-75bd-4ebd-a841-6ad431daa69d', // 2 q
  GDPT_OTV1MTA: 'a550b23a-5f01-48d5-9afe-8f5dd98cef8d', // 3 q
  GDPT_DGNLHD : '2c82dac3-060c-4309-9aea-14f2aa90b24f', // 3 q
  // PLCC
  PLCC_HPHTCT : '41652b1a-fd1d-4030-b6c9-daaf4099538a', // 6 q
  PLCC_LBHVBQ : 'c5884ab2-0a41-402e-ac41-39de8f5cea03', // 3 q
  PLCC_LCBCC  : 'cc25d745-5df6-4801-9a3a-b6e443f798c4', // 3 q
  PLCC_LDSHS  : 'cf61c9b4-925a-4e85-8701-13bbede2517c', // 3 q
  PLCC_LPCTN  : 'd9d5a3ed-8d05-4420-9fce-49b6f6a964a2', // 3 q
  PLCC_LLCVNNP: '8c0f793a-1c3b-4c44-b92b-2303a42001f8', // 2 q
  PLCC_CCHC   : '340b46fd-cabf-48bb-bba5-2930b13f14d8', // 3 q
  PLCC_THVPMI : 'bffb474f-4ec6-4871-b524-8ef6be3c3d56', // 3 q
  // QTLD
  QTLD_KNLDL  : 'd1c029be-b747-4b22-86c5-3d5a897378cb', // 3 q
  QTLD_QTCL   : '5ea191c6-dae6-47f0-9987-2fae16278c01', // 4 q
  QTLD_TLHQT  : '8d8d1c28-3ba4-4ab6-9246-471214ddcc3a', // 3 q
  QTLD_QLVHO  : '28804a31-99cc-4794-a263-8032d2f7bcad', // 3 q
  QTLD_KNDPTP : '5a9f551b-dd1c-4ad3-ba5a-1412cd30b42d', // 3 q
  QTLD_KNGQVD : '71aaa6d9-b682-432f-b798-089f8263da17', // 3 q
  QTLD_QTNNL  : '07cc203e-b2a7-4f8e-8a33-a1c4ac39f877', // 4 q
  QTLD_QTSTD  : '4cf6b1c3-6502-41be-a6b3-a69bd00ae186', // 3 q
  // NNCC
  NNCC_LTIA   : '61a53a95-9315-4c1b-974a-b29b80ee45e8', // 3 q
  NNCC_LTTLR  : '0d8b81d0-a607-4836-b794-41189253fec2', // 4 q
  NNCC_NPTACB : 'bb37d4bf-740d-4a74-a968-5d8448ec637b', // 5 q
  NNCC_TAGTCS : '7a09a040-a3c2-4641-8aea-0d21421cc62b', // 3 q
  NNCC_PACP   : '90b9a906-fa57-4e6c-90e9-e29b77b80529', // 3 q
  NNCC_TVCNI  : '976605c0-f29e-4dd6-bd13-94f97c85bc71', // 3 q
  // KTHT
  KTHT_LHTX   : '521bd596-0ffe-4a7d-b411-9eed385b6a92', // 5 q
  KTHT_HTXKM  : 'bafc1963-1c13-4e27-abe0-517a764438b3', // 3 q
  KTHT_QTHTX  : '6d74fa3f-a90e-4fbc-957a-816b022be437', // 3 q
  KTHT_CGTNS  : '007fc269-df13-4a90-a9cd-a9c5274043fd', // 3 q
  KTHT_MNS    : '174e9e92-4438-4d26-8181-05550925aed0', // 3 q
  KTHT_CNCLVO : 'db0421ed-1244-44c7-afd1-63daa693f051', // 3 q
  // YTDP
  YTDP_DLHCB  : '693504e4-16ae-439e-9736-f8876f760473', // 6 q
  YTDP_DLS    : 'c15f2fe1-1334-460c-89f6-5c9966ac3eb1', // 3 q
  YTDP_HDKN   : '13ac1cf3-ad75-45b6-99ae-375c9766a7ab', // 3 q
  YTDP_BHNK   : '71477799-8f65-48a4-a878-ede49613a408', // 3 q
  YTDP_DDCB   : 'f6e1182e-cc68-46ee-b07c-fe8b26196782', // 3 q
  YTDP_QLNT   : '37fa8322-bbef-466e-a90b-0fe8e4e227f5', // 3 q
};

/* ─── Helper: section definition ──────────────────────────────────────── */
function sec(code, title, topicKey, count) {
  return { code, title, topicKey, count };
}

/* ─── 30 exam definitions ─────────────────────────────────────────────── */
const EXAMS = [
  // ── TCNH (3) ────────────────────────────────────────────────────────
  {
    title        : '[TCNH-01] Ôn luyện Tài chính Ngân hàng — Nghiệp vụ cơ bản',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập các nghiệp vụ cơ bản của Tài chính — Ngân hàng thương mại và phân tích báo cáo tài chính.',
    sections     : [
      sec('S1', 'Nghiệp vụ Ngân hàng Thương mại', 'TCNH_NVNHTM', 4),
      sec('S2', 'Phân tích Báo cáo Tài chính',    'TCNH_PTBCTC', 3),
      sec('S3', 'Thị trường Chứng khoán',          'TCNH_TTCK',   3),
    ],
  },
  {
    title        : '[TCNH-02] Thi thử Tài chính Tổng hợp — Quản trị rủi ro & Tài chính quốc tế',
    type         : 'MOCK',
    timeLimitMins: 30,
    instruction  : 'Đề thi thử tổng hợp về quản trị rủi ro tài chính, tài chính quốc tế và kế toán quản trị. Thời gian: 30 phút.',
    sections     : [
      sec('S1', 'Quản trị Rủi ro Tài chính',   'TCNH_QTRRTC', 3),
      sec('S2', 'Tài chính Quốc tế',            'TCNH_TCQT',   3),
      sec('S3', 'Kế toán Quản trị',             'TCNH_KTQT',   3),
      sec('S4', 'Đạo đức Nghề nghiệp TC',       'TCNH_DDNNTC', 3),
    ],
  },
  {
    title        : '[TCNH-03] Đề Tài chính Doanh nghiệp & Đầu tư',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập về tài chính doanh nghiệp, thẩm định dự án và thuế doanh nghiệp.',
    sections     : [
      sec('S1', 'Quản trị Tài chính Doanh nghiệp', 'TCNH_QTTCDN', 2),
      sec('S2', 'Thẩm định Dự án Đầu tư',           'TCNH_TDDADT', 3),
      sec('S3', 'Thuế Doanh nghiệp & Cá nhân',      'TCNH_TDNCN',  2),
    ],
  },

  // ── BH (3) ──────────────────────────────────────────────────────────
  {
    title        : '[BH-01] Ôn luyện Bảo hiểm — Nguyên lý & Sức khỏe',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập nguyên lý cơ bản của bảo hiểm, bảo hiểm sức khỏe và bảo hiểm xã hội.',
    sections     : [
      sec('S1', 'Nguyên lý Cơ bản Bảo hiểm',       'BH_NLCBCBH',  4),
      sec('S2', 'Bảo hiểm Sức khỏe & Tai nạn',     'BH_BHSKTN',   3),
      sec('S3', 'Bảo hiểm Xã hội & Y tế Nhà nước', 'BH_BHXHYTN',  3),
    ],
  },
  {
    title        : '[BH-02] Thi thử Bảo hiểm Nhân thọ & Phi nhân thọ',
    type         : 'MOCK',
    timeLimitMins: 25,
    instruction  : 'Đề thi thử bảo hiểm nhân thọ, phi nhân thọ và luật kinh doanh bảo hiểm. Thời gian: 25 phút.',
    sections     : [
      sec('S1', 'Bảo hiểm Nhân thọ',          'BH_BHNT',   2),
      sec('S2', 'Bảo hiểm Phi nhân thọ',       'BH_BHPNT',  3),
      sec('S3', 'Luật Kinh doanh Bảo hiểm',    'BH_LKDBH',  3),
      sec('S4', 'Toán Bảo hiểm (Actuary)',      'BH_TBHA',   3),
    ],
  },
  {
    title        : '[BH-03] Đề Nghiệp vụ Đại lý & Quản trị Rủi ro Bảo hiểm',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập nghiệp vụ đại lý bảo hiểm, giám định bồi thường và quản trị rủi ro tái bảo hiểm.',
    sections     : [
      sec('S1', 'Kỹ năng Đại lý Bảo hiểm',           'BH_KNDLBH',  3),
      sec('S2', 'Nghiệp vụ Giám định & Bồi thường',   'BH_NVGDBT',  3),
      sec('S3', 'Quản trị Rủi ro & Tái bảo hiểm',     'BH_QTRRTBH', 3),
    ],
  },

  // ── BDS (3) ─────────────────────────────────────────────────────────
  {
    title        : '[BDS-01] Ôn luyện Bất động sản — Kinh doanh & Môi giới',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập kinh doanh, môi giới và marketing bất động sản.',
    sections     : [
      sec('S1', 'Môi giới Bất động sản',     'BDS_MGBDS',  3),
      sec('S2', 'Kinh doanh Bất động sản',   'BDS_KDBDS',  3),
      sec('S3', 'Marketing Bất động sản',    'BDS_MBDS',   3),
    ],
  },
  {
    title        : '[BDS-02] Thi thử Pháp lý & Tài chính Bất động sản',
    type         : 'MOCK',
    timeLimitMins: 30,
    instruction  : 'Đề thi thử pháp luật đất đai, tài chính tín dụng và quản lý sàn giao dịch BĐS. Thời gian: 30 phút.',
    sections     : [
      sec('S1', 'Pháp luật Đất đai & Nhà ở',    'BDS_PLDDNO', 3),
      sec('S2', 'Tài chính & Tín dụng BĐS',     'BDS_TCTDB',  3),
      sec('S3', 'Quản lý Sàn giao dịch BĐS',    'BDS_QLSGDB', 3),
    ],
  },
  {
    title        : '[BDS-03] Đề Vận hành, Quy hoạch & Định giá Bất động sản',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập quản lý vận hành chung cư, quy hoạch hạ tầng và định giá bất động sản.',
    sections     : [
      sec('S1', 'Quản lý & Vận hành Chung cư', 'BDS_QLVHCC', 3),
      sec('S2', 'Quy hoạch & Hạ tầng',         'BDS_QHHT',  3),
      sec('S3', 'Định giá Bất động sản',        'BDS_DGBDS',  3),
    ],
  },

  // ── SHLX (3) ────────────────────────────────────────────────────────
  {
    title        : '[SHLX-01] Ôn luyện Lý thuyết Lái xe — Luật & Biển báo',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập luật giao thông đường bộ, hệ thống biển báo và đạo đức người lái xe.',
    sections     : [
      sec('S1', 'Luật Giao thông Đường bộ', 'SHLX_LGTDB',  4),
      sec('S2', 'Hệ thống Biển báo Hiệu',   'SHLX_HTBBH',  4),
      sec('S3', 'Đạo đức Người lái xe',     'SHLX_DDNLX',  3),
    ],
  },
  {
    title        : '[SHLX-02] Thi thử Sát hạch Lái xe Tổng hợp (Hạng B)',
    type         : 'MOCK',
    timeLimitMins: 45,
    instruction  : 'Đề thi thử sát hạch lái xe tổng hợp mô phỏng cấu trúc đề thi thật. Thời gian: 45 phút.',
    sections     : [
      sec('S1', 'Luật Giao thông Đường bộ',  'SHLX_LGTDB',  3),
      sec('S2', 'Hệ thống Biển báo Hiệu',    'SHLX_HTBBH',  3),
      sec('S3', 'Kỹ thuật lái xe an toàn',   'SHLX_KTLXAT', 3),
      sec('S4', 'Quy định về Vận tải',        'SHLX_QDVVT',  3),
    ],
  },
  {
    title        : '[SHLX-03] Đề Kỹ năng Thực hành & An toàn Giao thông',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập sơ cấp cứu tai nạn, cấu tạo xe, sửa chữa cơ bản và bài thi thực hành trong hình.',
    sections     : [
      sec('S1', 'Sơ cấp Cứu tai nạn',         'SHLX_SCCTN',  3),
      sec('S2', 'Cấu tạo & Sửa chữa Cơ bản',  'SHLX_CTSCCB', 3),
      sec('S3', 'Bài thi Thực hành Trong hình','SHLX_BTTHTH', 3),
    ],
  },

  // ── CNTT (2) ────────────────────────────────────────────────────────
  {
    title        : '[CNTT-01] Ôn luyện Lập trình & Cơ sở dữ liệu',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập lập trình web, cơ sở dữ liệu SQL và cấu trúc dữ liệu & giải thuật.',
    sections     : [
      sec('S1', 'Lập trình Web (Frontend/Backend)',      'CNTT_LTWFB',  3),
      sec('S2', 'Cơ sở dữ liệu (SQL)',                   'CNTT_CSDLS',  4),
      sec('S3', 'Cấu trúc dữ liệu & Giải thuật',         'CNTT_CTDLGT', 5),
    ],
  },
  {
    title        : '[CNTT-02] Thi thử CNTT Tổng hợp — Bảo mật, Cloud & AI',
    type         : 'MOCK',
    timeLimitMins: 30,
    instruction  : 'Đề thi thử tổng hợp công nghệ thông tin: an toàn thông tin, cloud và trí tuệ nhân tạo. Thời gian: 30 phút.',
    sections     : [
      sec('S1', 'An toàn thông tin & Bảo mật', 'CNTT_ATTTBM', 3),
      sec('S2', 'Kiến thức Cloud (AWS/Azure)',  'CNTT_KTCAA',  3),
      sec('S3', 'Trí tuệ Nhân tạo (AI/ML)',     'CNTT_TTNTAM', 3),
      sec('S4', 'Kiến trúc Phần mềm',           'CNTT_KTPMSD', 3),
    ],
  },

  // ── KNMN (2) ────────────────────────────────────────────────────────
  {
    title        : '[KNMN-01] Ôn luyện Kỹ năng Mềm Cốt lõi',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập kỹ năng giao tiếp ứng xử, thuyết trình và quản lý thời gian — ba kỹ năng mềm quan trọng nhất.',
    sections     : [
      sec('S1', 'Kỹ năng Giao tiếp Ứng xử',  'KNMN_KNGTUX', 3),
      sec('S2', 'Kỹ năng Thuyết trình',       'KNMN_KNTT',   4),
      sec('S3', 'Quản lý Thời gian',          'KNMN_QLTG',   4),
    ],
  },
  {
    title        : '[KNMN-02] Đề Phát triển Bản thân & Nghề nghiệp',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập kỹ năng phỏng vấn xin việc, tư duy phản biện, trí tuệ cảm xúc và làm việc nhóm.',
    sections     : [
      sec('S1', 'Kỹ năng Phỏng vấn & Xin việc',      'KNMN_KNPVXV', 2),
      sec('S2', 'Tư duy Phản biện (Critical Thinking)','KNMN_TDPBCT', 3),
      sec('S3', 'Trí tuệ Cảm xúc (EQ)',               'KNMN_TTCXE',  3),
      sec('S4', 'Kỹ năng Làm việc Nhóm',              'KNMN_KNLVN',  3),
    ],
  },

  // ── GDPT (3) ────────────────────────────────────────────────────────
  {
    title        : '[GDPT-01] Thi thử THPT Quốc gia — Khoa học Tự nhiên & Toán',
    type         : 'MOCK',
    timeLimitMins: 45,
    instruction  : 'Đề thi thử tốt nghiệp THPT tổng hợp Khoa học Tự nhiên và Toán. Thời gian: 45 phút.',
    sections     : [
      sec('S1', 'Tổ hợp Khoa học Tự nhiên', 'GDPT_THKHTN', 4),
      sec('S2', 'Tốt nghiệp THPT môn Toán', 'GDPT_TNTMT',  3),
      sec('S3', 'Ôn thi vào 10 môn Toán',   'GDPT_OTV1MT', 3),
    ],
  },
  {
    title        : '[GDPT-02] Thi thử THPT Quốc gia — Khoa học Xã hội & Ngữ Văn',
    type         : 'MOCK',
    timeLimitMins: 45,
    instruction  : 'Đề thi thử tốt nghiệp THPT tổng hợp Khoa học Xã hội và Ngữ Văn. Thời gian: 45 phút.',
    sections     : [
      sec('S1', 'Tổ hợp Khoa học Xã hội',     'GDPT_THKHXH',  3),
      sec('S2', 'Tốt nghiệp THPT môn Ngữ Văn', 'GDPT_TNTMNV',  3),
      sec('S3', 'Ôn thi vào 10 môn Ngữ Văn',   'GDPT_OTV1MNV', 3),
    ],
  },
  {
    title        : '[GDPT-03] Ôn luyện Tiếng Anh GDPT & Đánh giá Năng lực',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập tiếng Anh tốt nghiệp THPT, ôn thi vào 10 môn tiếng Anh và luyện đánh giá năng lực HSA.',
    sections     : [
      sec('S1', 'Tốt nghiệp THPT môn Tiếng Anh', 'GDPT_TNTMTA', 2),
      sec('S2', 'Ôn thi vào 10 môn Tiếng Anh',   'GDPT_OTV1MTA', 3),
      sec('S3', 'Đánh giá Năng lực HSA (ĐHQGHN)', 'GDPT_DGNLHD', 3),
    ],
  },

  // ── PLCC (2) ────────────────────────────────────────────────────────
  {
    title        : '[PLCC-01] Ôn luyện Pháp luật Công chức — Hiến pháp & Luật cán bộ',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập hiến pháp, hệ thống chính trị, pháp luật ban hành văn bản và luật cán bộ công chức.',
    sections     : [
      sec('S1', 'Hiến pháp & Hệ thống Chính trị', 'PLCC_HPHTCT', 5),
      sec('S2', 'Luật Ban hành Văn bản QPPL',      'PLCC_LBHVBQ', 3),
      sec('S3', 'Luật Cán bộ, Công chức',          'PLCC_LCBCC',  3),
    ],
  },
  {
    title        : '[PLCC-02] Thi thử Pháp luật Công chức Tổng hợp',
    type         : 'MOCK',
    timeLimitMins: 30,
    instruction  : 'Đề thi thử tổng hợp pháp luật dân sự, hình sự, phòng chống tham nhũng và cải cách hành chính. Thời gian: 30 phút.',
    sections     : [
      sec('S1', 'Luật Dân sự & Hình sự',            'PLCC_LDSHS',   3),
      sec('S2', 'Luật Phòng chống Tham nhũng',       'PLCC_LPCTN',   3),
      sec('S3', 'Cải cách Hành chính',               'PLCC_CCHC',    3),
      sec('S4', 'Tin học Văn phòng (MOS/IC3)',        'PLCC_THVPMI',  3),
    ],
  },

  // ── QTLD (3) ────────────────────────────────────────────────────────
  {
    title        : '[QTLD-01] Ôn luyện Lãnh đạo & Quản trị Chiến lược',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập kỹ năng lãnh đạo, quản trị chiến lược và tâm lý học quản trị.',
    sections     : [
      sec('S1', 'Kỹ năng Lãnh đạo (Leadership)',  'QTLD_KNLDL', 3),
      sec('S2', 'Quản trị Chiến lược',             'QTLD_QTCL',  4),
      sec('S3', 'Tâm lý học Quản trị',             'QTLD_TLHQT', 3),
    ],
  },
  {
    title        : '[QTLD-02] Thi thử Quản trị Vận hành & Đàm phán',
    type         : 'MOCK',
    timeLimitMins: 30,
    instruction  : 'Đề thi thử kỹ năng đàm phán thuyết phục, quản lý vận hành và giải quyết vấn đề. Thời gian: 30 phút.',
    sections     : [
      sec('S1', 'Kỹ năng Đàm phán & Thuyết phục', 'QTLD_KNDPTP', 3),
      sec('S2', 'Quản lý Vận hành (Operations)',   'QTLD_QLVHO',  3),
      sec('S3', 'Kỹ năng Giải quyết Vấn đề',      'QTLD_KNGQVD', 3),
    ],
  },
  {
    title        : '[QTLD-03] Đề Quản trị Nhân lực & Quản trị Sự thay đổi',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập quản trị nguồn nhân lực và quản trị sự thay đổi trong tổ chức.',
    sections     : [
      sec('S1', 'Quản trị Nguồn Nhân lực', 'QTLD_QTNNL', 4),
      sec('S2', 'Quản trị Sự thay đổi',    'QTLD_QTSTD',  3),
    ],
  },

  // ── NNCC (2) ────────────────────────────────────────────────────────
  {
    title        : '[NNCC-01] Ôn luyện IELTS, TOEIC & Ngữ pháp Tiếng Anh',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập luyện thi IELTS Academic, TOEIC Listening/Reading và ngữ pháp tiếng Anh căn bản.',
    sections     : [
      sec('S1', 'Luyện thi IELTS (Academic)',       'NNCC_LTIA',   3),
      sec('S2', 'Luyện thi TOEIC (Listening/Reading)','NNCC_LTTLR', 4),
      sec('S3', 'Ngữ pháp Tiếng Anh Căn bản',       'NNCC_NPTACB', 4),
    ],
  },
  {
    title        : '[NNCC-02] Đề Tiếng Anh Giao tiếp, Phát âm & Từ vựng Chuyên ngành',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập tiếng Anh giao tiếp công sở, phát âm chuẩn và từ vựng chuyên ngành IT.',
    sections     : [
      sec('S1', 'Tiếng Anh Giao tiếp Công sở',     'NNCC_TAGTCS', 3),
      sec('S2', 'Phát âm chuẩn (Pronunciation)',    'NNCC_PACP',   3),
      sec('S3', 'Từ vựng Chuyên ngành IT',          'NNCC_TVCNI',  3),
    ],
  },

  // ── KTHT (2) ────────────────────────────────────────────────────────
  {
    title        : '[KTHT-01] Ôn luyện Hợp tác xã & Kinh tế Nông thôn',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập luật hợp tác xã, mô hình HTX kiểu mới và quản trị HTX.',
    sections     : [
      sec('S1', 'Luật Hợp tác xã',            'KTHT_LHTX',  4),
      sec('S2', 'Hợp tác xã Kiểu mới',         'KTHT_HTXKM', 3),
      sec('S3', 'Quản trị Hợp tác xã',         'KTHT_QTHTX', 3),
    ],
  },
  {
    title        : '[KTHT-02] Đề Chuỗi Giá trị Nông sản & Chứng nhận Chất lượng',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Ôn tập chuỗi giá trị nông sản, marketing nông sản và chứng nhận VietGAP/Organic.',
    sections     : [
      sec('S1', 'Chuỗi Giá trị Nông sản',           'KTHT_CGTNS',  3),
      sec('S2', 'Marketing Nông sản',                'KTHT_MNS',    3),
      sec('S3', 'Chứng nhận Chất lượng (VietGAP)',   'KTHT_CNCLVO', 3),
    ],
  },

  // ── YTDP (2) ────────────────────────────────────────────────────────
  {
    title        : '[YTDP-01] Ôn luyện Dược học — Dược lý & Dược lâm sàng',
    type         : 'PRACTICE',
    timeLimitMins: null,
    instruction  : 'Đề ôn tập dược lý học cơ bản, dược lâm sàng và hóa dược kiểm nghiệm.',
    sections     : [
      sec('S1', 'Dược lý học Cơ bản',        'YTDP_DLHCB', 5),
      sec('S2', 'Dược lâm sàng',             'YTDP_DLS',   3),
      sec('S3', 'Hóa dược & Kiểm nghiệm',    'YTDP_HDKN',  3),
    ],
  },
  {
    title        : '[YTDP-02] Thi thử Y tế & Dược phẩm Tổng hợp',
    type         : 'MOCK',
    timeLimitMins: 30,
    instruction  : 'Đề thi thử tổng hợp y tế và dược phẩm: bệnh học nội khoa, điều dưỡng cơ bản và quản lý nhà thuốc. Thời gian: 30 phút.',
    sections     : [
      sec('S1', 'Bệnh học Nội khoa',   'YTDP_BHNK', 3),
      sec('S2', 'Điều dưỡng Cơ bản',   'YTDP_DDCB', 3),
      sec('S3', 'Quản lý Nhà thuốc',   'YTDP_QLNT', 3),
    ],
  },
];

/* ─── Backfill ExamTopicStat (inline from backfill script) ─────────── */
function round2(n) { return Math.round(n * 100) / 100; }

async function recomputeTopicStats(prisma, examId) {
  const sections = await prisma.examSection.findMany({
    where  : { examId },
    select : {
      mode          : true,
      randomTopicId : true,
      randomCount   : true,
      pickCount     : true,
      examQuestions : {
        where  : { questionId: { not: null } },
        select : { question: { select: { topicId: true } } },
      },
    },
  });

  const weights = new Map();
  let total = 0;
  const add = (tid, w) => {
    if (!tid || w <= 0) return;
    weights.set(tid, (weights.get(tid) ?? 0) + w);
    total += w;
  };

  for (const s of sections) {
    if (s.mode === 'STATIC') {
      for (const eq of s.examQuestions) add(eq.question?.topicId, 1);
    } else if (s.mode === 'RANDOM_TOPIC') {
      add(s.randomTopicId, s.randomCount ?? 0);
    } else if (s.mode === 'RANDOM_CURATED') {
      const pool = s.examQuestions;
      const pick = s.pickCount ?? 0;
      if (pool.length && pick > 0) {
        const per = pick / pool.length;
        for (const eq of pool) add(eq.question?.topicId, per);
      }
    }
  }

  const stats = [];
  if (total > 0) {
    for (const [tid, w] of weights) {
      stats.push({
        topicId      : tid,
        questionCount: Math.round(w),
        sharePct     : round2((w / total) * 100),
      });
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.examTopicStat.deleteMany({ where: { examId } });
    if (stats.length) {
      await tx.examTopicStat.createMany({
        data: stats.map((s) => ({
          examId,
          topicId      : s.topicId,
          questionCount: s.questionCount,
          sharePct     : s.sharePct.toFixed(2),
        })),
      });
    }
    // Auto-set primaryTopicId (top topic ≥ 40%)
    const top = [...stats].sort((a, b) => b.sharePct - a.sharePct)[0];
    const newPrimary = (top && top.sharePct >= 40) ? top.topicId : null;
    await tx.exam.update({
      where: { id: examId },
      data : { primaryTopicId: newPrimary },
    });
  });
}

/* ─── Main ────────────────────────────────────────────────────────────── */
async function main() {
  loadEnv();
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();

  let created = 0;
  let skipped = 0;
  let failed  = 0;

  try {
    console.log(`\n[seed-exams] Bắt đầu tạo ${EXAMS.length} đề thi mẫu…\n`);

    for (const [idx, def] of EXAMS.entries()) {
      const num = String(idx + 1).padStart(2, '0');
      try {
        // Idempotent — bỏ qua nếu đã tồn tại
        const existing = await prisma.exam.findFirst({ where: { title: def.title } });
        if (existing) {
          console.log(`  [${num}] ⏭  BỎ QUA  "${def.title.slice(0, 60)}"`);
          skipped++;
          continue;
        }

        // Validate: mỗi section's topicKey phải có trong T
        for (const s of def.sections) {
          if (!T[s.topicKey]) throw new Error(`topicKey "${s.topicKey}" không tìm thấy trong map T`);
        }

        // Tạo exam + sections trong transaction
        const exam = await prisma.$transaction(async (tx) => {
          const e = await tx.exam.create({
            data: {
              title                  : def.title,
              instruction            : def.instruction ?? null,
              type                   : def.type,
              timeLimitMins          : def.timeLimitMins ?? null,
              status                 : 'PUBLISHED',
              reviewState            : 'APPROVED',
              visibility             : 'PUBLIC',
              displayMode            : 'ONE_BY_ONE',
              revealAnswersAfterSubmit: true,
              maxAttemptsPerUser     : null,
              createdById            : ADMIN_ID,
            },
          });

          for (const [si, sec] of def.sections.entries()) {
            await tx.examSection.create({
              data: {
                examId       : e.id,
                orderIndex   : si + 1,
                code         : sec.code,
                title        : sec.title,
                mode         : 'RANDOM_TOPIC',
                randomTopicId: T[sec.topicKey],
                randomCount  : sec.count,
                shuffleOrder : true,
              },
            });
          }
          return e;
        });

        // Cập nhật ExamTopicStat
        await recomputeTopicStats(prisma, exam.id);

        const total = def.sections.reduce((s, x) => s + x.count, 0);
        console.log(`  [${num}] ✅ TẠO MỚI  "${def.title.slice(0, 60)}"  (${def.sections.length} sections, ~${total} câu)`);
        created++;
      } catch (err) {
        console.error(`  [${num}] ❌ LỖI     "${def.title.slice(0, 60)}": ${err.message}`);
        failed++;
      }
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(`\n[seed-exams] Hoàn thành:`);
  console.log(`  ✅ Tạo mới : ${created}`);
  console.log(`  ⏭  Bỏ qua : ${skipped}`);
  console.log(`  ❌ Lỗi    : ${failed}`);
  console.log(`  📚 Tổng   : ${EXAMS.length}\n`);

  if (failed > 0) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
