/**
 * Seed Chapter Questions — Tạo chương + câu hỏi cho 2 môn học:
 *   1. Phân tích Báo cáo Tài chính  (code: TCNH_PTBCTC)
 *   2. Bảo hiểm Sức khoẻ & Tai nạn  (code: BH_BHSKTN)
 *
 * Mỗi môn: 3 chương × 7-10 câu hỏi.
 * Tổng: ~52 câu hỏi mới (SINGLE_CHOICE + MULTI_CHOICE + ESSAY).
 *
 * IDEMPOTENT — sourceQuestionId và chapter.code unique.
 * An toàn chạy nhiều lần.
 *
 * Cách chạy:
 *   node scripts/seed-chapter-questions.cjs
 */

'use strict';

const path = require('path');
const fs   = require('fs');

for (const envName of ['.env', '.env.local', '.env.production']) {
  const p = path.join(__dirname, '..', envName);
  if (fs.existsSync(p)) {
    require('dotenv').config({ path: p });
    console.log(`[env] Loaded ${p}`);
    break;
  }
}

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// ─────────────────────────────────────────────────────────────────────────────
// CHAPTERS
// ─────────────────────────────────────────────────────────────────────────────

const CHAPTERS = [
  // ── Phân tích Báo cáo Tài chính ──────────────────────────────────────────
  {
    subjectCode: 'TCNH_PTBCTC',
    code: 'PTBCTC_CH01',
    name: 'Tổng quan về Báo cáo Tài chính',
    description: 'Khái niệm, mục đích, hệ thống và nguyên tắc lập báo cáo tài chính theo VAS và IFRS.',
    orderIndex: 1,
  },
  {
    subjectCode: 'TCNH_PTBCTC',
    code: 'PTBCTC_CH02',
    name: 'Phân tích Bảng cân đối kế toán',
    description: 'Đọc hiểu và phân tích cấu trúc tài sản, nguồn vốn, các chỉ số thanh khoản và đòn bẩy tài chính.',
    orderIndex: 2,
  },
  {
    subjectCode: 'TCNH_PTBCTC',
    code: 'PTBCTC_CH03',
    name: 'Phân tích Báo cáo Kết quả Kinh doanh',
    description: 'Phân tích doanh thu, chi phí, lợi nhuận và các chỉ số sinh lời (ROE, ROA, ROS, EBITDA).',
    orderIndex: 3,
  },
  // ── Bảo hiểm Sức khoẻ & Tai nạn ─────────────────────────────────────────
  {
    subjectCode: 'BH_BHSKTN',
    code: 'BHSKTN_CH01',
    name: 'Khái niệm và Nguyên tắc Bảo hiểm Sức khoẻ',
    description: 'Khái niệm, đặc điểm, phân loại sản phẩm và các nguyên tắc cơ bản của bảo hiểm sức khoẻ.',
    orderIndex: 1,
  },
  {
    subjectCode: 'BH_BHSKTN',
    code: 'BHSKTN_CH02',
    name: 'Sản phẩm Bảo hiểm Tai nạn Cá nhân',
    description: 'Cấu trúc, quyền lợi, điều khoản loại trừ và cách thiết kế sản phẩm bảo hiểm tai nạn.',
    orderIndex: 2,
  },
  {
    subjectCode: 'BH_BHSKTN',
    code: 'BHSKTN_CH03',
    name: 'Quy trình Bồi thường và Giải quyết Khiếu nại',
    description: 'Quy trình khai báo, giám định, xem xét và chi trả quyền lợi bảo hiểm sức khoẻ & tai nạn.',
    orderIndex: 3,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// QUESTIONS  (chapterCode → câu hỏi)
// ─────────────────────────────────────────────────────────────────────────────

const QUESTIONS = [

  // ══════════════════════════════════════════════════════════════════════════
  // CHƯƠNG 1 — Tổng quan về Báo cáo Tài chính  (9 câu)
  // ══════════════════════════════════════════════════════════════════════════
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-001',
    content: 'Hệ thống báo cáo tài chính doanh nghiệp theo Chuẩn mực kế toán Việt Nam (VAS) bao gồm những báo cáo nào?',
    options: [
      { id: 'A', text: 'Bảng cân đối kế toán, Báo cáo kết quả hoạt động kinh doanh, Báo cáo lưu chuyển tiền tệ, Thuyết minh báo cáo tài chính' },
      { id: 'B', text: 'Bảng cân đối kế toán, Báo cáo thu nhập toàn diện, Báo cáo thay đổi vốn chủ sở hữu' },
      { id: 'C', text: 'Chỉ có Bảng cân đối kế toán và Báo cáo kết quả hoạt động kinh doanh' },
      { id: 'D', text: 'Tùy thuộc quy mô doanh nghiệp, có thể lập 2 hoặc 4 báo cáo' },
    ],
    correctAnswer: 'A',
    explanation: 'Theo VAS (Thông tư 200/2014/TT-BTC), hệ thống BCTC gồm: BCĐKT, BCKQHĐKD, BCLCTT và Thuyết minh BCTC. Doanh nghiệp vừa và nhỏ có thể lập theo TT 133 với bộ báo cáo rút gọn.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-002',
    content: 'Nguyên tắc "Cơ sở dồn tích" (Accrual Basis) trong kế toán có nghĩa là gì?',
    options: [
      { id: 'A', text: 'Ghi nhận doanh thu và chi phí khi tiền được thu/chi thực tế' },
      { id: 'B', text: 'Ghi nhận doanh thu và chi phí khi chúng phát sinh, bất kể dòng tiền thực tế' },
      { id: 'C', text: 'Chỉ ghi nhận các giao dịch có đủ chứng từ hóa đơn' },
      { id: 'D', text: 'Ưu tiên ghi nhận theo phương pháp thận trọng nhất' },
    ],
    correctAnswer: 'B',
    explanation: 'Cơ sở dồn tích ghi nhận ảnh hưởng của giao dịch khi chúng xảy ra (không căn cứ vào thời điểm tiền được thu/chi). Đây là nền tảng của kế toán tài chính hiện đại, khác với cơ sở tiền mặt.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-003',
    content: 'Điểm khác biệt cơ bản nhất giữa IFRS và VAS là gì?',
    options: [
      { id: 'A', text: 'IFRS sử dụng giá trị hợp lý (fair value) rộng hơn; VAS thiên về giá gốc (historical cost)' },
      { id: 'B', text: 'VAS được áp dụng cho mọi loại doanh nghiệp, IFRS chỉ cho công ty niêm yết' },
      { id: 'C', text: 'IFRS không yêu cầu lập Thuyết minh BCTC' },
      { id: 'D', text: 'VAS không cho phép lập BCLCTT theo phương pháp gián tiếp' },
    ],
    correctAnswer: 'A',
    explanation: 'IFRS ưu tiên phản ánh giá trị kinh tế hiện tại (fair value) cho nhiều loại tài sản/nợ phải trả. VAS truyền thống dựa nhiều hơn vào giá gốc (historical cost), thận trọng hơn nhưng có thể kém phản ánh thực trạng hơn.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-004',
    content: 'Báo cáo lưu chuyển tiền tệ phân loại dòng tiền thành mấy nhóm hoạt động?',
    options: [
      { id: 'A', text: '2 nhóm: hoạt động kinh doanh và hoạt động đầu tư' },
      { id: 'B', text: '3 nhóm: hoạt động kinh doanh, đầu tư và tài chính' },
      { id: 'C', text: '4 nhóm: kinh doanh, đầu tư, tài chính và bất thường' },
      { id: 'D', text: 'Tùy doanh nghiệp tự phân loại theo thực tế' },
    ],
    correctAnswer: 'B',
    explanation: 'Theo cả VAS 24 và IAS 7, BCLCTT phân loại dòng tiền thành 3 nhóm: (1) Hoạt động kinh doanh (operating), (2) Hoạt động đầu tư (investing), (3) Hoạt động tài chính (financing).',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'MULTI_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-005',
    content: 'Những đặc điểm chất lượng cơ bản của thông tin tài chính hữu ích theo Khung khái niệm IASB gồm:',
    options: [
      { id: 'A', text: 'Tính thích hợp (Relevance)' },
      { id: 'B', text: 'Trình bày trung thực (Faithful Representation)' },
      { id: 'C', text: 'Tính so sánh được (Comparability)' },
      { id: 'D', text: 'Tính dễ hiểu (Understandability)' },
      { id: 'E', text: 'Tính kịp thời (Timeliness)' },
    ],
    correctAnswer: ['A', 'B'],
    explanation: 'Theo Khung khái niệm IASB (2018), có 2 đặc điểm chất lượng CƠ BẢN: Tính thích hợp và Trình bày trung thực. Còn lại (so sánh, kịp thời, dễ hiểu, xác minh) là đặc điểm TĂNG CƯỜNG (enhancing).',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'HARD',
    sourceQuestionId: 'CH-PTBCTC-006',
    content: 'Giả định "hoạt động liên tục" (going concern) ảnh hưởng đến báo cáo tài chính như thế nào khi bị vi phạm?',
    options: [
      { id: 'A', text: 'Không có ảnh hưởng gì, kế toán vẫn lập báo cáo bình thường' },
      { id: 'B', text: 'Tài sản được đánh giá lại theo giá thanh lý, không còn phân loại dài hạn/ngắn hạn' },
      { id: 'C', text: 'Chỉ cần bổ sung một đoạn chú thích trong Thuyết minh' },
      { id: 'D', text: 'Doanh nghiệp không còn được lập báo cáo tài chính' },
    ],
    correctAnswer: 'B',
    explanation: 'Khi giả định hoạt động liên tục bị vi phạm (doanh nghiệp có khả năng ngừng hoạt động), tài sản phải đánh giá lại theo giá thanh lý (thường thấp hơn giá gốc/giá hợp lý), nợ phải trả được phân loại lại thành ngắn hạn.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'ESSAY', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-007',
    content: 'Trình bày mục đích của Thuyết minh Báo cáo tài chính và nêu ít nhất 5 nội dung thông tin quan trọng thường được trình bày trong Thuyết minh.',
    options: null,
    correctAnswer: null,
    explanation: null,
    sampleAnswer: `**Đáp án mẫu:**
Mục đích: Thuyết minh BCTC cung cấp thông tin bổ sung, giải thích chi tiết các khoản mục không thể trình bày đầy đủ trên mặt các báo cáo chính; giúp người dùng hiểu rõ hơn về tình hình tài chính và kết quả kinh doanh của doanh nghiệp.

5 nội dung quan trọng:
1. Chính sách kế toán áp dụng (phương pháp khấu hao, phương pháp tính giá hàng tồn kho, v.v.)
2. Chi tiết các khoản mục trọng yếu (phân tích cơ cấu nợ vay, chi tiết tài sản cố định)
3. Thông tin về rủi ro tài chính (rủi ro tín dụng, thanh khoản, thị trường)
4. Các cam kết và nợ tiềm tàng (bảo lãnh, kiện tụng đang chờ xử lý)
5. Giao dịch với các bên liên quan (related party transactions)

**Rubric chấm điểm (10 điểm):**
- Trình bày đúng mục đích Thuyết minh (3 điểm)
- Nêu đủ ≥5 nội dung quan trọng với giải thích ngắn gọn (5 điểm)
- Liên hệ thực tiễn hoặc ví dụ cụ thể (2 điểm)`,
  },
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-008',
    content: 'Ai là đối tượng sử dụng chính của báo cáo tài chính doanh nghiệp?',
    options: [
      { id: 'A', text: 'Chỉ ban giám đốc và hội đồng quản trị' },
      { id: 'B', text: 'Nhà đầu tư hiện tại và tiềm năng, người cho vay, chủ nợ' },
      { id: 'C', text: 'Cơ quan thuế và cơ quan thống kê nhà nước' },
      { id: 'D', text: 'Khách hàng và nhà cung cấp của doanh nghiệp' },
    ],
    correctAnswer: 'B',
    explanation: 'Theo Khung khái niệm IASB, đối tượng sử dụng chính của BCTC mục đích chung là nhà đầu tư hiện tại & tiềm năng, người cho vay và chủ nợ. Các đối tượng khác (cơ quan thuế, ban giám đốc) được coi là thứ cấp hoặc có nguồn thông tin riêng.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH01',
    type: 'MULTI_CHOICE', difficulty: 'HARD',
    sourceQuestionId: 'CH-PTBCTC-009',
    content: 'Các trường hợp nào sau đây doanh nghiệp BẮT BUỘC phải lập Báo cáo tài chính hợp nhất (consolidated financial statements)?',
    options: [
      { id: 'A', text: 'Công ty mẹ sở hữu >50% vốn điều lệ của công ty con' },
      { id: 'B', text: 'Hai công ty có cùng một cổ đông lớn sở hữu >20% mỗi công ty' },
      { id: 'C', text: 'Công ty mẹ kiểm soát công ty con thông qua thỏa thuận hợp đồng dù tỷ lệ sở hữu <50%' },
      { id: 'D', text: 'Công ty mẹ niêm yết trên HOSE có công ty liên kết' },
      { id: 'E', text: 'Công ty mẹ sở hữu 100% vốn công ty con TNHH MTV' },
    ],
    correctAnswer: ['A', 'C', 'E'],
    explanation: 'BCTC hợp nhất được lập khi có KIỂM SOÁT: (A) sở hữu >50% = kiểm soát thông thường; (C) kiểm soát theo hợp đồng; (E) sở hữu 100% = kiểm soát tuyệt đối. Trường hợp (B) chỉ là ảnh hưởng đáng kể (associate), không phải kiểm soát. (D) công ty liên kết không cần hợp nhất.',
    sampleAnswer: null,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // CHƯƠNG 2 — Phân tích Bảng cân đối kế toán  (9 câu)
  // ══════════════════════════════════════════════════════════════════════════
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-010',
    content: 'Phương trình kế toán cơ bản là:',
    options: [
      { id: 'A', text: 'Tài sản = Nợ phải trả + Vốn chủ sở hữu' },
      { id: 'B', text: 'Tài sản = Doanh thu - Chi phí' },
      { id: 'C', text: 'Vốn chủ sở hữu = Tài sản - Doanh thu' },
      { id: 'D', text: 'Nợ phải trả = Tài sản + Vốn chủ sở hữu' },
    ],
    correctAnswer: 'A',
    explanation: 'Phương trình kế toán: Tài sản (Assets) = Nợ phải trả (Liabilities) + Vốn chủ sở hữu (Equity). Đây là nền tảng của Bảng CĐKT, luôn cân bằng sau mọi giao dịch.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-011',
    content: 'Hệ số thanh toán hiện hành (Current Ratio) được tính như thế nào?',
    options: [
      { id: 'A', text: 'Tài sản cố định / Nợ dài hạn' },
      { id: 'B', text: 'Tài sản ngắn hạn / Nợ ngắn hạn' },
      { id: 'C', text: '(Tiền + Đầu tư ngắn hạn) / Nợ ngắn hạn' },
      { id: 'D', text: 'Tổng tài sản / Tổng nợ phải trả' },
    ],
    correctAnswer: 'B',
    explanation: 'Current Ratio = Tài sản ngắn hạn / Nợ ngắn hạn. Hệ số này đo lường khả năng thanh toán ngắn hạn. Hệ số >1 cho thấy DN có đủ tài sản ngắn hạn để trả nợ ngắn hạn.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-012',
    content: 'Doanh nghiệp A có Tổng tài sản = 10 tỷ, Vốn CSH = 4 tỷ. Hệ số đòn bẩy tài chính (Debt-to-Equity ratio) là bao nhiêu?',
    options: [
      { id: 'A', text: '0.4' },
      { id: 'B', text: '1.5' },
      { id: 'C', text: '2.5' },
      { id: 'D', text: '0.6' },
    ],
    correctAnswer: 'B',
    explanation: 'Nợ phải trả = 10 - 4 = 6 tỷ. D/E = Nợ / Vốn CSH = 6/4 = 1.5. Hệ số này cho biết mỗi đồng vốn CSH được "đòn bẩy" bởi 1.5 đồng nợ.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-013',
    content: 'Chỉ số nào phản ánh khả năng thanh toán tức thời (không tính hàng tồn kho)?',
    options: [
      { id: 'A', text: 'Current Ratio (hệ số thanh toán hiện hành)' },
      { id: 'B', text: 'Quick Ratio (hệ số thanh toán nhanh)' },
      { id: 'C', text: 'Cash Ratio (hệ số thanh toán tiền mặt)' },
      { id: 'D', text: 'Debt Ratio (hệ số nợ)' },
    ],
    correctAnswer: 'B',
    explanation: 'Quick Ratio = (Tài sản ngắn hạn - Hàng tồn kho) / Nợ ngắn hạn. Loại trừ hàng tồn kho vì khoản mục này kém thanh khoản nhất trong tài sản ngắn hạn.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'MULTI_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-014',
    content: 'Khi phân tích cơ cấu tài sản của doanh nghiệp sản xuất, những dấu hiệu nào dưới đây thường cho thấy khả năng quản lý tài sản HIỆU QUẢ?',
    options: [
      { id: 'A', text: 'Vòng quay hàng tồn kho (Inventory Turnover) cao hơn bình quân ngành' },
      { id: 'B', text: 'Số ngày thu hồi khoản phải thu (DSO) ngắn hơn điều khoản tín dụng' },
      { id: 'C', text: 'Tỷ trọng tài sản cố định/tổng tài sản ngày càng giảm' },
      { id: 'D', text: 'Tỷ lệ tiền mặt/tổng tài sản rất cao (>40%)' },
      { id: 'E', text: 'Vòng quay tổng tài sản (Asset Turnover) cao hơn bình quân ngành' },
    ],
    correctAnswer: ['A', 'B', 'E'],
    explanation: 'Quản lý tài sản hiệu quả: (A) hàng tồn kho luân chuyển nhanh; (B) thu tiền nhanh hơn hạn tín dụng; (E) doanh thu tạo ra trên mỗi đồng tài sản cao. (C) giảm TSCD không nhất thiết là hiệu quả; (D) tiền mặt quá nhiều cho thấy không đầu tư hiệu quả.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'HARD',
    sourceQuestionId: 'CH-PTBCTC-015',
    content: 'Doanh nghiệp B có hệ số thanh toán hiện hành = 2.5 nhưng hệ số thanh toán nhanh = 0.6. Điều này gợi ý điều gì về cấu trúc tài sản ngắn hạn?',
    options: [
      { id: 'A', text: 'Doanh nghiệp có khả năng thanh toán tốt, không cần lo ngại' },
      { id: 'B', text: 'Phần lớn tài sản ngắn hạn là hàng tồn kho, rủi ro thanh khoản tiềm ẩn' },
      { id: 'C', text: 'Doanh nghiệp đang ở giai đoạn tăng trưởng mạnh' },
      { id: 'D', text: 'Vốn CSH âm, doanh nghiệp đang mất khả năng thanh toán' },
    ],
    correctAnswer: 'B',
    explanation: 'Khoảng cách lớn giữa Current (2.5) và Quick (0.6) cho thấy hàng tồn kho chiếm tỷ trọng rất lớn. Nếu hàng tồn kho khó bán/ứ đọng, DN có thể gặp khủng hoảng thanh khoản dù Current Ratio trông rất tốt.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'ESSAY', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-016',
    content: 'Phân tích ý nghĩa và hạn chế của chỉ số Debt-to-Equity (D/E) khi đánh giá rủi ro tài chính của doanh nghiệp. Cho ví dụ về hai ngành có D/E điển hình khác nhau.',
    options: null,
    correctAnswer: null,
    explanation: null,
    sampleAnswer: `**Đáp án mẫu:**
Ý nghĩa D/E: Đo lường tỷ lệ vốn vay so với vốn CSH; phản ánh mức độ đòn bẩy tài chính và rủi ro phá sản. D/E cao → lợi nhuận cổ đông khuếch đại (leverage dương) nhưng rủi ro vỡ nợ tăng.

Hạn chế: (1) Không phản ánh chất lượng tài sản đảm bảo; (2) Khác biệt theo ngành — không thể so sánh chéo ngành; (3) Không tính đến khả năng sinh tiền để trả nợ; (4) Cấu trúc vốn tùy thuộc giai đoạn vòng đời DN.

Ví dụ:
- Ngân hàng thương mại: D/E thường 8-12× (huy động tiền gửi = nợ lớn); chấp nhận được vì có giám sát chặt chẽ
- Công ty công nghệ: D/E thường <1 (tài sản vô hình nhiều, dòng tiền không ổn định)

**Rubric (10 điểm):** Ý nghĩa (3đ), Hạn chế ≥3 điểm (4đ), Ví dụ 2 ngành (3đ)`,
  },
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-017',
    content: 'Khoản phải thu khách hàng được phân loại vào nhóm tài sản nào trên Bảng CĐKT?',
    options: [
      { id: 'A', text: 'Tài sản cố định hữu hình' },
      { id: 'B', text: 'Tài sản ngắn hạn' },
      { id: 'C', text: 'Đầu tư tài chính dài hạn' },
      { id: 'D', text: 'Tài sản vô hình' },
    ],
    correctAnswer: 'B',
    explanation: 'Khoản phải thu khách hàng (accounts receivable) là quyền đòi tiền trong ngắn hạn (<12 tháng) → phân loại là Tài sản ngắn hạn.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH02',
    type: 'MULTI_CHOICE', difficulty: 'HARD',
    sourceQuestionId: 'CH-PTBCTC-018',
    content: 'Những tình huống nào dưới đây có thể làm TĂNG giả tạo tổng tài sản và vốn CSH trên Bảng CĐKT (window dressing)?',
    options: [
      { id: 'A', text: 'Ghi nhận doanh thu trước khi hàng hóa được giao' },
      { id: 'B', text: 'Định giá quá cao tài sản vô hình tự tạo' },
      { id: 'C', text: 'Không trích lập đủ dự phòng nợ khó đòi' },
      { id: 'D', text: 'Phân loại sai khoản thuê tài chính thành thuê hoạt động' },
      { id: 'E', text: 'Trích khấu hao nhanh hơn mức cần thiết' },
    ],
    correctAnswer: ['A', 'B', 'C'],
    explanation: '(A) Ghi nhận DT sớm → tăng khoản phải thu + lợi nhuận → tăng vốn CSH; (B) Overstate TS vô hình → tăng TS; (C) Không trích đủ dự phòng → khoản phải thu cao hơn thực, lợi nhuận cao hơn thực. (D) Thuê hoạt động thực ra làm GIẢM TS/nợ so với thuê TC. (E) Khấu hao nhanh làm GIẢM giá trị TS.',
    sampleAnswer: null,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // CHƯƠNG 3 — Phân tích BCKQKD  (8 câu)
  // ══════════════════════════════════════════════════════════════════════════
  {
    chapterCode: 'PTBCTC_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-019',
    content: 'EBITDA là chỉ số đo lường điều gì?',
    options: [
      { id: 'A', text: 'Lợi nhuận ròng sau thuế' },
      { id: 'B', text: 'Lợi nhuận trước lãi vay, thuế, khấu hao và phân bổ' },
      { id: 'C', text: 'Dòng tiền từ hoạt động kinh doanh' },
      { id: 'D', text: 'Giá trị doanh nghiệp trừ nợ ròng' },
    ],
    correctAnswer: 'B',
    explanation: 'EBITDA = Earnings Before Interest, Taxes, Depreciation & Amortization. Đây là chỉ tiêu phản ánh khả năng sinh lời từ hoạt động cốt lõi, loại trừ ảnh hưởng của cấu trúc vốn, thuế và phương pháp kế toán khấu hao.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-020',
    content: 'Tỷ suất lợi nhuận ròng (Net Profit Margin) được tính như thế nào?',
    options: [
      { id: 'A', text: 'Lợi nhuận gộp / Doanh thu thuần' },
      { id: 'B', text: 'Lợi nhuận trước thuế / Tổng tài sản' },
      { id: 'C', text: 'Lợi nhuận sau thuế / Doanh thu thuần' },
      { id: 'D', text: 'Lợi nhuận sau thuế / Vốn chủ sở hữu' },
    ],
    correctAnswer: 'C',
    explanation: 'Net Profit Margin = Lợi nhuận sau thuế / Doanh thu thuần. Cho biết mỗi đồng doanh thu tạo ra bao nhiêu đồng lợi nhuận ròng sau khi trừ mọi chi phí và thuế.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-021',
    content: 'Doanh nghiệp C có: Lợi nhuận sau thuế = 500 triệu, Vốn CSH bình quân = 2.500 triệu, Doanh thu thuần = 5.000 triệu, Tổng tài sản bình quân = 8.000 triệu. ROE và ROA lần lượt là:',
    options: [
      { id: 'A', text: 'ROE = 20%, ROA = 6.25%' },
      { id: 'B', text: 'ROE = 10%, ROA = 6.25%' },
      { id: 'C', text: 'ROE = 20%, ROA = 10%' },
      { id: 'D', text: 'ROE = 6.25%, ROA = 20%' },
    ],
    correctAnswer: 'A',
    explanation: 'ROE = 500/2.500 = 20%. ROA = 500/8.000 = 6.25%. ROE > ROA cho thấy công ty đang sử dụng đòn bẩy tài chính có lợi.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-022',
    content: 'Trong mô hình phân tích DuPont 3 nhân tố, ROE được phân tích thành các thành phần nào?',
    options: [
      { id: 'A', text: 'Biên lợi nhuận ròng × Vòng quay tài sản × Đòn bẩy tài chính' },
      { id: 'B', text: 'Tỷ suất sinh lời × Tốc độ tăng trưởng × Hệ số chi trả cổ tức' },
      { id: 'C', text: 'ROA × Đòn bẩy tài chính × Hệ số thuế' },
      { id: 'D', text: 'Biên lợi nhuận gộp × Hiệu quả hoạt động × Cấu trúc vốn' },
    ],
    correctAnswer: 'A',
    explanation: 'DuPont 3 nhân tố: ROE = (LNST/DT) × (DT/TS) × (TS/VCSH) = Net Margin × Asset Turnover × Equity Multiplier. Cho phép xác định nguyên nhân thay đổi ROE (do biên lãi, hiệu quả TS hay đòn bẩy).',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH03',
    type: 'MULTI_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-PTBCTC-023',
    content: 'Những yếu tố nào dưới đây có thể làm TĂNG lợi nhuận gộp (Gross Profit) mà KHÔNG cải thiện hiệu quả kinh doanh thực sự?',
    options: [
      { id: 'A', text: 'Thay đổi phương pháp tính giá hàng tồn kho từ FIFO sang bình quân gia quyền' },
      { id: 'B', text: 'Ghi nhận doanh thu từ bán hàng kèm điều kiện hoàn trả (right of return)' },
      { id: 'C', text: 'Giảm chi phí nguyên vật liệu nhờ tối ưu hóa quy trình sản xuất' },
      { id: 'D', text: 'Chuyển một số chi phí sản xuất thành tài sản (capitalize thay vì expense)' },
      { id: 'E', text: 'Tăng giá bán do sản phẩm được cải tiến chất lượng' },
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation: '(A) Đổi phương pháp kế toán HTK → thay đổi giá vốn → lợi nhuận gộp thay đổi không phản ánh thực chất; (B) Ghi nhận DT sớm trước khi có chắc chắn; (D) Capitalize chi phí → giảm giá vốn tức thì, tăng lợi nhuận. (C) và (E) là cải thiện thực sự.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH03',
    type: 'ESSAY', difficulty: 'HARD',
    sourceQuestionId: 'CH-PTBCTC-024',
    content: 'So sánh hai doanh nghiệp cùng ngành có ROE bằng nhau (20%) nhưng cấu trúc DuPont khác nhau: Doanh nghiệp X đạt ROE chủ yếu qua đòn bẩy cao; Doanh nghiệp Y đạt ROE qua biên lợi nhuận cao. Nhà đầu tư nên ưu tiên doanh nghiệp nào và tại sao?',
    options: null,
    correctAnswer: null,
    explanation: null,
    sampleAnswer: `**Đáp án mẫu:**
Đây là bài toán chất lượng ROE. Cả hai đều đạt ROE 20% nhưng khác nhau về nguồn tạo ra:
- DN X (đòn bẩy cao): ROE = Biên thấp × Vòng quay thường × Hệ số vốn cao. Rủi ro: lãi vay lớn, nhạy cảm với lãi suất, nguy cơ vỡ nợ trong suy thoái.
- DN Y (biên cao): ROE = Biên cao × Vòng quay bình thường × Đòn bẩy vừa phải. Dấu hiệu lợi thế cạnh tranh bền vững (pricing power, brand).

Nhà đầu tư nên ưu tiên DN Y vì: (1) ROE chất lượng cao hơn, bền vững hơn; (2) Rủi ro tài chính thấp hơn; (3) Biên lợi nhuận cao phản ánh lợi thế khó sao chép; (4) Dễ duy trì ROE khi chu kỳ kinh tế đảo chiều.

Ngoại lệ: Ngành ngân hàng/tài chính có đòn bẩy tự nhiên cao → DN X có thể chấp nhận được.

**Rubric (10 điểm):** Phân tích DuPont 2 DN (3đ), Rủi ro của DN X (3đ), Lập luận chọn DN Y (3đ), Ngoại lệ ngành (1đ)`,
  },
  {
    chapterCode: 'PTBCTC_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'HARD',
    sourceQuestionId: 'CH-PTBCTC-025',
    content: 'Một doanh nghiệp có doanh thu tăng 30% nhưng lợi nhuận gộp chỉ tăng 5%. Điều này cho thấy:',
    options: [
      { id: 'A', text: 'Doanh nghiệp đang mở rộng thị trường rất hiệu quả' },
      { id: 'B', text: 'Chi phí bán hàng và quản lý tăng mạnh hơn doanh thu' },
      { id: 'C', text: 'Giá vốn hàng bán tăng nhanh hơn doanh thu, biên lợi nhuận gộp suy giảm' },
      { id: 'D', text: 'Doanh nghiệp đang đầu tư nhiều vào R&D' },
    ],
    correctAnswer: 'C',
    explanation: 'Khi DT tăng 30% nhưng lợi nhuận gộp chỉ tăng 5%, tốc độ tăng của giá vốn (COGS) cao hơn tốc độ tăng DT → biên gộp giảm. Nguyên nhân có thể: chi phí nguyên vật liệu tăng, tăng sản lượng không tạo được hiệu quả quy mô, hoặc bán thêm sản phẩm biên thấp.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'PTBCTC_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-PTBCTC-026',
    content: 'Chỉ số Earnings Per Share (EPS) được tính như thế nào?',
    options: [
      { id: 'A', text: 'Lợi nhuận sau thuế / Số cổ phiếu lưu hành bình quân' },
      { id: 'B', text: 'Doanh thu / Tổng số cổ phiếu phát hành' },
      { id: 'C', text: 'Vốn CSH / Số cổ phiếu lưu hành' },
      { id: 'D', text: 'Cổ tức đã trả / Số cổ phiếu lưu hành' },
    ],
    correctAnswer: 'A',
    explanation: 'EPS = (Lợi nhuận sau thuế - Cổ tức cổ phiếu ưu đãi) / Số CPPT lưu hành bình quân. EPS là chỉ tiêu quan trọng nhất để đánh giá lợi nhuận trên mỗi cổ phiếu, là cơ sở tính P/E.',
    sampleAnswer: null,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // CHƯƠNG 4 — Khái niệm và Nguyên tắc Bảo hiểm Sức khoẻ  (8 câu)
  // ══════════════════════════════════════════════════════════════════════════
  {
    chapterCode: 'BHSKTN_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-001',
    content: 'Nguyên tắc "quyền lợi có thể bảo hiểm" (Insurable Interest) trong bảo hiểm sức khoẻ có nghĩa là gì?',
    options: [
      { id: 'A', text: 'Người được bảo hiểm phải có sức khoẻ tốt khi mua bảo hiểm' },
      { id: 'B', text: 'Bên mua bảo hiểm phải có lợi ích tài chính khi người được bảo hiểm còn sống và lành mạnh' },
      { id: 'C', text: 'Công ty bảo hiểm chỉ bồi thường khi người được bảo hiểm nằm viện' },
      { id: 'D', text: 'Người được bảo hiểm phải là chủ hộ gia đình' },
    ],
    correctAnswer: 'B',
    explanation: 'Insurable Interest: Người mua BH phải có lợi ích tài chính đối với sức khoẻ/tính mạng người được BH. Ví dụ: vợ/chồng, con cái, người phụ thuộc. Điều này ngăn chặn mua BH đầu cơ trên tính mạng người khác.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-002',
    content: 'Trong bảo hiểm sức khoẻ nhóm (Group Health Insurance), "thành viên đủ điều kiện" (eligible member) thường là:',
    options: [
      { id: 'A', text: 'Bất kỳ ai đăng ký tham gia nhóm' },
      { id: 'B', text: 'Nhân viên chính thức đã qua thời gian thử việc và làm đủ giờ theo quy định' },
      { id: 'C', text: 'Chỉ nhân viên cấp quản lý trở lên' },
      { id: 'D', text: 'Nhân viên và toàn bộ gia đình của họ' },
    ],
    correctAnswer: 'B',
    explanation: 'Trong BH nhóm doanh nghiệp, thành viên đủ điều kiện thường là: nhân viên chính thức, đã qua thử việc, làm việc ≥ số giờ tối thiểu (thường 30h/tuần). Gia đình thường được thêm vào như riders, không phải mặc định.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-003',
    content: 'Điều khoản "thời gian chờ" (Waiting Period) trong hợp đồng BH sức khoẻ có mục đích chính là:',
    options: [
      { id: 'A', text: 'Giảm phí bảo hiểm cho người được BH' },
      { id: 'B', text: 'Ngăn chặn hành vi lựa chọn ngược — mua BH sau khi đã biết mình bệnh' },
      { id: 'C', text: 'Tạo thời gian để công ty BH xem xét hồ sơ bệnh án' },
      { id: 'D', text: 'Yêu cầu pháp lý bắt buộc theo Luật Kinh doanh Bảo hiểm' },
    ],
    correctAnswer: 'B',
    explanation: 'Thời gian chờ (30 ngày, 90 ngày hoặc dài hơn tùy điều khoản) nhằm chống Adverse Selection: nếu người mua BH phải chờ trước khi được BH, họ không thể "mua BH khẩn" chỉ khi đã biết mình có bệnh.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH01',
    type: 'MULTI_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-004',
    content: 'Các hình thức chi trả quyền lợi bảo hiểm sức khoẻ phổ biến tại Việt Nam bao gồm:',
    options: [
      { id: 'A', text: 'Thanh toán trực tiếp tại bệnh viện (Cashless / Direct Billing)' },
      { id: 'B', text: 'Hoàn phí sau khi người được BH tự thanh toán (Reimbursement)' },
      { id: 'C', text: 'Trả tiền mặt cố định mỗi ngày nằm viện (Hospital Cash)' },
      { id: 'D', text: 'Chuyển khoản tự động hàng tháng theo lịch' },
      { id: 'E', text: 'Thanh toán qua ví điện tử theo hóa đơn điện tử' },
    ],
    correctAnswer: ['A', 'B', 'C'],
    explanation: '3 hình thức phổ biến: (A) Cashless tại bệnh viện liên kết; (B) Reimbursement — nộp hóa đơn để hoàn trả; (C) Hospital Cash — cố định theo ngày điều trị. (D) và (E) không phải phương thức chi trả bảo hiểm y tế thực tế.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-005',
    content: 'Điều khoản "đồng bảo hiểm" (Co-insurance) 20% trong BH sức khoẻ có nghĩa là:',
    options: [
      { id: 'A', text: 'Công ty BH chỉ bồi thường khi tổn thất vượt 20% số tiền BH' },
      { id: 'B', text: 'Người được BH tự chịu 20% chi phí y tế, công ty BH trả 80%' },
      { id: 'C', text: 'Phí BH tăng thêm 20% so với mức tiêu chuẩn' },
      { id: 'D', text: 'Hai công ty BH cùng chia sẻ rủi ro, mỗi bên 50%' },
    ],
    correctAnswer: 'B',
    explanation: 'Co-insurance (đồng bảo hiểm): Người được BH tự chi trả một tỷ lệ phần trăm của chi phí (20%), công ty BH trả phần còn lại (80%). Cơ chế này giảm moral hazard — người được BH có động cơ tiết kiệm chi phí y tế.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH01',
    type: 'ESSAY', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-006',
    content: 'Phân biệt ba cơ chế chia sẻ rủi ro trong bảo hiểm sức khoẻ: khấu trừ (deductible), đồng bảo hiểm (co-insurance) và mức miễn thường (excess). Nêu ưu và nhược điểm của mỗi cơ chế từ góc nhìn người được bảo hiểm.',
    options: null,
    correctAnswer: null,
    explanation: null,
    sampleAnswer: `**Đáp án mẫu:**
Deductible (khấu trừ): Người được BH tự trả X đồng đầu tiên, BH trả phần vượt. Ưu: phí thấp hơn; Nhược: rủi ro tổn thất nhỏ < deductible không được BH.

Co-insurance: Cùng chia tỷ lệ % từ đầu. Ưu: linh hoạt, mọi tổn thất đều có BH đóng góp; Nhược: người được BH luôn phải tự chi 20%, không có tối đa rõ ràng.

Excess (mức miễn thường): Tương tự deductible nhưng thường áp dụng mỗi sự kiện. Ưu: loại bỏ các khiếu nại nhỏ lặt vặt; Nhược: mỗi tai nạn/bệnh mới lại phát sinh excess.

Sự kết hợp: Nhiều hợp đồng dùng deductible + co-insurance + out-of-pocket maximum để cân bằng.

**Rubric (10 điểm):** Định nghĩa và ví dụ 3 cơ chế (6đ), Ưu/nhược điểm mỗi loại (3đ), Ví dụ kết hợp thực tế (1đ)`,
  },
  {
    chapterCode: 'BHSKTN_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'HARD',
    sourceQuestionId: 'CH-BHSKTN-007',
    content: 'Theo Luật Kinh doanh Bảo hiểm 2022 (Việt Nam), thời hạn tối đa để công ty bảo hiểm giải quyết bồi thường sức khoẻ kể từ khi nhận đủ hồ sơ hợp lệ là:',
    options: [
      { id: 'A', text: '15 ngày làm việc' },
      { id: 'B', text: '30 ngày' },
      { id: 'C', text: '45 ngày làm việc' },
      { id: 'D', text: '60 ngày' },
    ],
    correctAnswer: 'B',
    explanation: 'Theo Luật KDBH 2022 (Điều 51), doanh nghiệp BH phải bồi thường hoặc trả tiền BH trong thời hạn 30 ngày kể từ ngày nhận đủ hồ sơ yêu cầu. Quá hạn phải trả lãi chậm trả.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH01',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-008',
    content: 'Bảo hiểm sức khoẻ tư nhân và Bảo hiểm y tế Nhà nước (BHYT) khác nhau ở điểm cơ bản nào?',
    options: [
      { id: 'A', text: 'BHYT không chi trả các bệnh hiểm nghèo; BH tư nhân thì có' },
      { id: 'B', text: 'BHYT là bắt buộc, dựa trên nguyên tắc đoàn kết xã hội; BH tư nhân là tự nguyện, đặt giá theo rủi ro cá nhân' },
      { id: 'C', text: 'BH tư nhân được Nhà nước hỗ trợ phí; BHYT thì không' },
      { id: 'D', text: 'BHYT chỉ áp dụng cho người trên 60 tuổi' },
    ],
    correctAnswer: 'B',
    explanation: 'BHYT Nhà nước: bắt buộc, nguyên tắc đoàn kết (người trẻ/khỏe bù đắp cho người già/bệnh), mức phí theo lương. BH tư nhân: tự nguyện, đặt giá theo rủi ro (người có bệnh nền trả phí cao hơn hoặc bị từ chối).',
    sampleAnswer: null,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // CHƯƠNG 5 — Sản phẩm Bảo hiểm Tai nạn Cá nhân  (9 câu)
  // ══════════════════════════════════════════════════════════════════════════
  {
    chapterCode: 'BHSKTN_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-009',
    content: '"Tai nạn" theo định nghĩa trong hợp đồng bảo hiểm tai nạn cá nhân thường có đặc điểm gì?',
    options: [
      { id: 'A', text: 'Mọi sự kiện gây thương tích cho người được BH' },
      { id: 'B', text: 'Sự kiện bất ngờ, không mong muốn, từ nguyên nhân bên ngoài, gây thương tích thực thể' },
      { id: 'C', text: 'Chỉ các tai nạn xảy ra trong giờ làm việc' },
      { id: 'D', text: 'Bất kỳ nguyên nhân nào dẫn đến nhập viện điều trị' },
    ],
    correctAnswer: 'B',
    explanation: 'Định nghĩa tai nạn trong BH: (1) Bất ngờ — không cố ý; (2) Không mong đợi; (3) Nguyên nhân bên ngoài; (4) Gây thương tích thực thể (bodily injury). Bệnh tật, ốm đau không phải tai nạn theo định nghĩa này.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-010',
    content: 'Quyền lợi nào sau đây KHÔNG thường có trong sản phẩm bảo hiểm tai nạn cá nhân cơ bản?',
    options: [
      { id: 'A', text: 'Trợ cấp tử vong do tai nạn' },
      { id: 'B', text: 'Trợ cấp thương tật toàn bộ vĩnh viễn' },
      { id: 'C', text: 'Bồi thường chi phí phẫu thuật thẩm mỹ tự nguyện' },
      { id: 'D', text: 'Trợ cấp nằm viện do tai nạn' },
    ],
    correctAnswer: 'C',
    explanation: 'Phẫu thuật thẩm mỹ tự nguyện (không do tai nạn) thường bị loại trừ khỏi BH tai nạn cá nhân vì đây là lựa chọn tự nguyện của cá nhân, không phải hậu quả trực tiếp của tai nạn ngoài ý muốn.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-011',
    content: 'Bảng tỷ lệ thương tật (Schedule of Benefits) trong BH tai nạn được dùng để làm gì?',
    options: [
      { id: 'A', text: 'Xác định mức phí bảo hiểm tương ứng với độ tuổi của người được BH' },
      { id: 'B', text: 'Quy định tỷ lệ % số tiền BH chi trả tương ứng với từng loại thương tật' },
      { id: 'C', text: 'Liệt kê các bệnh viện trong mạng lưới được bảo lãnh viện phí' },
      { id: 'D', text: 'Xác định thời hạn tối đa nằm viện được chi trả' },
    ],
    correctAnswer: 'B',
    explanation: 'Schedule of Benefits (Bảng tỷ lệ BH): Ấn định tỷ lệ % bồi thường cho từng loại thương tật cụ thể. Ví dụ: mất ngón cái = 25% STBH; mất tứ chi = 100% STBH. Giúp tính toán nhanh và minh bạch số tiền bồi thường.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH02',
    type: 'MULTI_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-012',
    content: 'Những trường hợp nào dưới đây thường bị LOẠI TRỪ trong hợp đồng BH tai nạn cá nhân?',
    options: [
      { id: 'A', text: 'Tử vong do tai nạn giao thông khi người lái có nồng độ cồn vượt ngưỡng quy định' },
      { id: 'B', text: 'Thương tật do tham gia hoạt động thể thao nguy hiểm không khai báo (leo núi, đua xe)' },
      { id: 'C', text: 'Tai nạn lao động trong giờ làm việc' },
      { id: 'D', text: 'Thương tật do cố ý tự gây ra (tự làm hại bản thân)' },
      { id: 'E', text: 'Tai nạn xảy ra ở nước ngoài trong thời gian đi du lịch' },
    ],
    correctAnswer: ['A', 'B', 'D'],
    explanation: '(A) Cồn vi phạm pháp luật — loại trừ vi phạm pháp luật; (B) Hoạt động nguy hiểm không khai báo — vi phạm nguyên tắc trung thực; (D) Cố ý tự làm hại — loại trừ chuẩn mực. (C) Tai nạn LĐ thường được BH trừ khi có điều khoản loại trừ đặc biệt. (E) Nhiều hợp đồng BH toàn cầu.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-013',
    content: 'Sản phẩm BH tai nạn nhóm (Group Personal Accident) dành cho doanh nghiệp có ưu điểm gì so với BH cá nhân riêng lẻ?',
    options: [
      { id: 'A', text: 'Quyền lợi BH cao hơn nhiều lần so với BH cá nhân' },
      { id: 'B', text: 'Phí BH thấp hơn do chia sẻ rủi ro trong nhóm, không cần khám sức khoẻ cá nhân' },
      { id: 'C', text: 'Không có điều khoản loại trừ nào' },
      { id: 'D', text: 'Doanh nghiệp được hoàn lại phí nếu nhân viên không có khiếu nại trong năm' },
    ],
    correctAnswer: 'B',
    explanation: 'BH nhóm DN: (1) Phí thấp hơn do quy mô và phân tán rủi ro; (2) Thủ tục đơn giản hơn — không cần khai báo sức khoẻ từng cá nhân (áp dụng automatic acceptance limit); (3) Quản lý tập trung qua người sử dụng lao động.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'HARD',
    sourceQuestionId: 'CH-BHSKTN-014',
    content: 'Một người được BH tai nạn mất 2 ngón tay (ngón trỏ và ngón giữa) tay phải do tai nạn lao động. Bảng tỷ lệ thương tật quy định: mất ngón trỏ = 10%, mất ngón giữa = 8%. Nếu STBH = 200 triệu, số tiền bồi thường là:',
    options: [
      { id: 'A', text: '18% × 200 triệu = 36 triệu' },
      { id: 'B', text: '10% × 200 triệu = 20 triệu (chỉ tính ngón có tỷ lệ cao nhất)' },
      { id: 'C', text: '(10% + 8%) × 200 triệu = 36 triệu (tổng các tỷ lệ)' },
      { id: 'D', text: '200 triệu (tổn thất toàn bộ tay phải)' },
    ],
    correctAnswer: 'C',
    explanation: 'Theo nguyên tắc cộng dồn trong Schedule of Benefits: mỗi bộ phận thương tật được tính riêng và cộng lại (miễn tổng ≤ 100%). (10% + 8%) × 200 triệu = 36 triệu. Nếu tổng vượt 100% thì giới hạn ở 100% STBH.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH02',
    type: 'ESSAY', difficulty: 'HARD',
    sourceQuestionId: 'CH-BHSKTN-015',
    content: 'Phân tích cách phân loại nghề nghiệp (occupation classification) ảnh hưởng đến phí và điều kiện bảo hiểm tai nạn cá nhân. Hãy so sánh điều kiện BH giữa một nhân viên văn phòng và một công nhân xây dựng.',
    options: null,
    correctAnswer: null,
    explanation: null,
    sampleAnswer: `**Đáp án mẫu:**
Phân loại nghề nghiệp: Công ty BH xếp nghề nghiệp vào các nhóm rủi ro (Class 1-4 hoặc A-D tùy công ty). Tiêu chí: mức độ tiếp xúc với rủi ro thể chất, công cụ nguy hiểm, độ cao, hóa chất.

So sánh:
- Nhân viên văn phòng (Class 1 - rủi ro thấp): Phí thấp nhất, quyền lợi đầy đủ, ít loại trừ.
- Công nhân xây dựng (Class 3-4 - rủi ro cao): Phí cao hơn 2-4 lần; loại trừ một số hoạt động đặc biệt nguy hiểm; giới hạn số tiền BH thấp hơn hoặc yêu cầu bổ sung điều khoản đặc biệt.

Tác động: (1) Phí bảo hiểm; (2) Điều kiện chấp nhận; (3) Phạm vi bảo vệ; (4) Yêu cầu khai báo nghề nghiệp chính xác — khai sai → bác bồi thường.

**Rubric (10 điểm):** Cơ chế phân loại nghề nghiệp (3đ), So sánh 2 trường hợp cụ thể (4đ), Hệ quả khai báo sai (3đ)`,
  },
  {
    chapterCode: 'BHSKTN_CH02',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-016',
    content: 'Điều khoản "thương tật toàn bộ tạm thời" (Temporary Total Disability - TTD) trong BH tai nạn bồi thường như thế nào?',
    options: [
      { id: 'A', text: 'Trả một lần số tiền bảo hiểm toàn bộ' },
      { id: 'B', text: 'Trả trợ cấp hàng tuần/hàng ngày theo tỷ lệ % STBH trong thời gian người được BH không thể làm việc' },
      { id: 'C', text: 'Chỉ bồi thường chi phí y tế phát sinh do thương tật' },
      { id: 'D', text: 'Không bồi thường — TTD cần mua sản phẩm riêng' },
    ],
    correctAnswer: 'B',
    explanation: 'TTD benefit: Chi trả trợ cấp thu nhập hàng tuần (weekly income benefit) trong thời gian người được BH bị mất khả năng lao động hoàn toàn (nhưng tạm thời). Thường giới hạn 52 hoặc 104 tuần.',
    sampleAnswer: null,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // CHƯƠNG 6 — Quy trình Bồi thường và Giải quyết Khiếu nại  (8 câu)
  // ══════════════════════════════════════════════════════════════════════════
  {
    chapterCode: 'BHSKTN_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-017',
    content: 'Bước đầu tiên trong quy trình yêu cầu bồi thường bảo hiểm sức khoẻ của người được bảo hiểm là:',
    options: [
      { id: 'A', text: 'Nộp hóa đơn bệnh viện cho công ty bảo hiểm' },
      { id: 'B', text: 'Thông báo cho công ty bảo hiểm ngay khi xảy ra sự kiện được BH (tai nạn/nhập viện)' },
      { id: 'C', text: 'Lấy giấy xác nhận từ Sở Y tế địa phương' },
      { id: 'D', text: 'Ký kết phụ lục hợp đồng bổ sung' },
    ],
    correctAnswer: 'B',
    explanation: 'Nguyên tắc: Người được BH PHẢI thông báo cho công ty BH sớm nhất có thể (thường trong 5-15 ngày). Thông báo chậm có thể dẫn đến từ chối bồi thường do vi phạm nghĩa vụ thông báo.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-018',
    content: 'Hồ sơ yêu cầu bồi thường bảo hiểm nằm viện thường KHÔNG bao gồm tài liệu nào?',
    options: [
      { id: 'A', text: 'Giấy ra viện có chẩn đoán và tóm tắt điều trị' },
      { id: 'B', text: 'Hóa đơn thanh toán viện phí có dấu của bệnh viện' },
      { id: 'C', text: 'Giấy khai sinh của người được bảo hiểm' },
      { id: 'D', text: 'Bản sao CMND/CCCD của người được bảo hiểm' },
    ],
    correctAnswer: 'C',
    explanation: 'Hồ sơ nằm viện cần: giấy ra viện, hóa đơn viện phí, CMND, hợp đồng BH, giấy ủy quyền (nếu người khác nhận thay). Giấy khai sinh thường không cần trừ khi bồi thường cho trẻ em và cần xác minh độ tuổi.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-019',
    content: 'Công ty bảo hiểm có quyền từ chối bồi thường trong trường hợp nào sau đây?',
    options: [
      { id: 'A', text: 'Người được BH điều trị tại bệnh viện ngoài mạng lưới của công ty BH' },
      { id: 'B', text: 'Tổn thất phát sinh do bệnh có sẵn (pre-existing condition) không được khai báo trước khi mua BH' },
      { id: 'C', text: 'Người được BH nộp hồ sơ sau 30 ngày xuất viện' },
      { id: 'D', text: 'Bệnh viện không thuộc danh sách bệnh viện A+' },
    ],
    correctAnswer: 'B',
    explanation: 'Bệnh có sẵn không khai báo (undisclosed pre-existing condition) vi phạm nguyên tắc tối cao trung thực (utmost good faith). Công ty BH có quyền từ chối bồi thường và hủy hợp đồng. Trường hợp (A), (C), (D) có thể ảnh hưởng đến thanh toán nhưng không hẳn là từ chối hoàn toàn.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH03',
    type: 'MULTI_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-020',
    content: 'Trong quy trình giám định bồi thường bảo hiểm tai nạn cá nhân, giám định viên cần xác minh những yếu tố nào?',
    options: [
      { id: 'A', text: 'Sự kiện tai nạn có thực sự xảy ra hay không (xác minh nguyên nhân)' },
      { id: 'B', text: 'Hợp đồng BH còn hiệu lực tại thời điểm tai nạn' },
      { id: 'C', text: 'Mức độ thương tật có phù hợp với loại tai nạn được mô tả' },
      { id: 'D', text: 'Người được BH có thu nhập ổn định hay không' },
      { id: 'E', text: 'Tai nạn có thuộc trường hợp loại trừ trong hợp đồng không' },
    ],
    correctAnswer: ['A', 'B', 'C', 'E'],
    explanation: 'Giám định viên xác minh: (A) Tính xác thực của sự kiện; (B) Hiệu lực hợp đồng; (C) Mức độ thương tật; (E) Kiểm tra điều khoản loại trừ. Thu nhập (D) không liên quan đến tai nạn cá nhân (khác với BH nhân thọ hay BH nhân thọ thu nhập).',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'MEDIUM',
    sourceQuestionId: 'CH-BHSKTN-021',
    content: 'Khi khách hàng không đồng ý với quyết định bồi thường của công ty bảo hiểm, bước đầu tiên theo quy định pháp luật là:',
    options: [
      { id: 'A', text: 'Nộp đơn khởi kiện ra Tòa án ngay lập tức' },
      { id: 'B', text: 'Khiếu nại trực tiếp đến công ty bảo hiểm theo quy trình nội bộ' },
      { id: 'C', text: 'Báo cáo ngay cho Cục Quản lý, Giám sát Bảo hiểm (AIC)' },
      { id: 'D', text: 'Yêu cầu hủy hợp đồng và hoàn phí' },
    ],
    correctAnswer: 'B',
    explanation: 'Quy trình giải quyết tranh chấp BH: Bước 1 — Khiếu nại nội bộ đến DN BH; Bước 2 — Nếu không giải quyết được: Hòa giải / Trọng tài / Tòa án. Luật KDBH 2022 yêu cầu DN BH có quy trình khiếu nại nội bộ rõ ràng.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH03',
    type: 'ESSAY', difficulty: 'HARD',
    sourceQuestionId: 'CH-BHSKTN-022',
    content: 'Một khách hàng mua BH sức khoẻ cách đây 2 năm, hiện nằm viện điều trị ung thư giai đoạn 2. Công ty BH từ chối bồi thường với lý do "bệnh có sẵn không khai báo" dù khách hàng khẳng định không biết mình bị bệnh trước khi mua BH. Phân tích quyền và nghĩa vụ của các bên trong tình huống này.',
    options: null,
    correctAnswer: null,
    explanation: null,
    sampleAnswer: `**Đáp án mẫu:**
Phân tích vụ việc:
Công ty BH: Có quyền từ chối nếu chứng minh được bệnh có sẵn và không khai báo vi phạm nghĩa vụ trung thực. Nhưng: Gánh nặng chứng minh thuộc về DN BH, phải có bằng chứng y tế rõ ràng.

Khách hàng: Có quyền khiếu nại nếu: (1) Thực sự không biết bệnh khi mua BH; (2) DN BH không thể chứng minh ngược lại; (3) Có thể yêu cầu giám định y tế độc lập.

Yếu tố quan trọng: "Incontestability period" — Luật nhiều nước quy định sau 2 năm, công ty BH không thể từ chối dựa trên khai báo sai trừ khi có gian lận cố ý.

Cách giải quyết: (1) Khiếu nại nội bộ DN BH kèm hồ sơ y tế xác nhận không biết bệnh; (2) Yêu cầu giám định y tế độc lập; (3) Nếu không giải quyết → AIC → Hòa giải → Tòa án.

**Rubric (10 điểm):** Phân tích quyền DN BH (3đ), Quyền KH và incontestability (3đ), Gánh nặng chứng minh (2đ), Quy trình giải quyết (2đ)`,
  },
  {
    chapterCode: 'BHSKTN_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'HARD',
    sourceQuestionId: 'CH-BHSKTN-023',
    content: 'Trong hệ thống bảo lãnh viện phí (cashless), trách nhiệm của Công ty Quản lý Bảo hiểm Y tế (TPA - Third Party Administrator) là:',
    options: [
      { id: 'A', text: 'Chịu trách nhiệm tài chính bồi thường thay cho công ty BH' },
      { id: 'B', text: 'Thẩm định y tế, phê duyệt bảo lãnh, xử lý hóa đơn và kiểm soát chi phí thay mặt công ty BH' },
      { id: 'C', text: 'Cung cấp dịch vụ y tế trực tiếp tại bệnh viện liên kết' },
      { id: 'D', text: 'Đàm phán phí bảo hiểm giữa DN BH và doanh nghiệp khách hàng' },
    ],
    correctAnswer: 'B',
    explanation: 'TPA là công ty trung gian quản lý BH sức khoẻ thay mặt DN BH: xét duyệt bảo lãnh viện phí, kiểm tra tính hợp lệ của hóa đơn, kiểm soát chi phí y tế, quản lý mạng lưới bệnh viện. Không chịu rủi ro tài chính — đó là trách nhiệm của DN BH.',
    sampleAnswer: null,
  },
  {
    chapterCode: 'BHSKTN_CH03',
    type: 'SINGLE_CHOICE', difficulty: 'EASY',
    sourceQuestionId: 'CH-BHSKTN-024',
    content: 'Khi nào người được bảo hiểm không cần cung cấp hóa đơn gốc để được bồi thường BH sức khoẻ?',
    options: [
      { id: 'A', text: 'Khi điều trị tại bệnh viện công lập' },
      { id: 'B', text: 'Khi sử dụng hình thức bảo lãnh viện phí (cashless) tại bệnh viện liên kết' },
      { id: 'C', text: 'Khi số tiền điều trị dưới 5 triệu đồng' },
      { id: 'D', text: 'Khi đã có bảo hiểm y tế nhà nước thanh toán trước' },
    ],
    correctAnswer: 'B',
    explanation: 'Khi dùng cashless (bảo lãnh viện phí) tại BV liên kết, bệnh viện gửi hóa đơn trực tiếp cho TPA/DN BH. Người được BH không cần giữ hóa đơn gốc hay tự làm hồ sơ hoàn phí.',
    sampleAnswer: null,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// MAIN
// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n=== Seed Chapter Questions bắt đầu ===');

  // 1. Load subjects by code
  const subjectCodes = [...new Set(CHAPTERS.map(c => c.subjectCode))];
  const subjects = await prisma.subject.findMany({
    where: { code: { in: subjectCodes } },
    select: { id: true, code: true, name: true },
  });
  if (subjects.length !== subjectCodes.length) {
    const missing = subjectCodes.filter(c => !subjects.find(s => s.code === c));
    console.error(`[!] Không tìm thấy subject codes: ${missing.join(', ')}`);
    console.error('    Hãy chạy seed:catalog trước.');
    process.exit(1);
  }
  const subjectIdByCode = Object.fromEntries(subjects.map(s => [s.code, s.id]));
  console.log(`[ok] Subjects: ${subjects.map(s => `${s.code} (${s.name})`).join(', ')}`);

  // 2. Upsert chapters
  console.log('\n--- Upsert Chapters ---');
  const chapterIdByCode = {};
  for (const ch of CHAPTERS) {
    const subjectId = subjectIdByCode[ch.subjectCode];
    const existing = await prisma.chapter.findFirst({
      where: { subjectId, code: ch.code },
      select: { id: true },
    });
    if (existing) {
      await prisma.chapter.update({
        where: { id: existing.id },
        data: { name: ch.name, description: ch.description, orderIndex: ch.orderIndex },
      });
      chapterIdByCode[ch.code] = existing.id;
      console.log(`  [update] ${ch.code}: ${ch.name}`);
    } else {
      const created = await prisma.chapter.create({
        data: {
          subjectId,
          code: ch.code,
          name: ch.name,
          description: ch.description,
          orderIndex: ch.orderIndex,
          isDefault: false,
          status: 'ACTIVE',
        },
      });
      chapterIdByCode[ch.code] = created.id;
      console.log(`  [create] ${ch.code}: ${ch.name}`);
    }
  }

  // 3. Upsert questions
  console.log('\n--- Upsert Questions ---');
  let created = 0, updated = 0, skipped = 0;

  for (const q of QUESTIONS) {
    const chapterId = chapterIdByCode[q.chapterCode];
    if (!chapterId) {
      console.warn(`  [!] Không tìm thấy chapter: ${q.chapterCode} (${q.sourceQuestionId}) — bỏ qua`);
      skipped++;
      continue;
    }

    const data = {
      chapterId,
      type:             q.type,
      difficulty:       q.difficulty,
      sourceQuestionId: q.sourceQuestionId,
      content:          q.content,
      options:          q.options ?? undefined,
      correctAnswer:    q.correctAnswer ?? undefined,
      explanation:      q.explanation ?? null,
      sampleAnswer:     q.sampleAnswer ?? null,
      lifecycleState:   'APPROVED',
    };

    const existing = await prisma.question.findUnique({
      where: { sourceQuestionId: q.sourceQuestionId },
    });

    if (existing) {
      await prisma.question.update({ where: { id: existing.id }, data });
      updated++;
    } else {
      await prisma.question.create({ data });
      created++;
    }
  }

  // 4. Summary
  const totalQ = await prisma.question.count();
  console.log('\n=== Kết quả ===');
  console.log(`  Chapters: ${CHAPTERS.length} (created/updated)`);
  console.log(`  Questions tạo mới: ${created}`);
  console.log(`  Questions cập nhật: ${updated}`);
  console.log(`  Questions bỏ qua:  ${skipped}`);
  console.log(`  Tổng questions trong DB: ${totalQ}`);
  console.log('=== Seed hoàn thành ===\n');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
