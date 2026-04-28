/**
 * Generate Word (.docx) user guide for sQUIZ SFB
 * Embeds screenshots alongside feature descriptions
 */
import {
  Document, Packer, Paragraph, TextRun, ImageRun,
  HeadingLevel, AlignmentType, TableOfContents,
  PageBreak, BorderStyle, Table, TableRow,
  TableCell, WidthType, ShadingType, convertInchesToTwip,
  SectionType, Footer, Header,
} from 'docx';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');
const OUTPUT = path.join(__dirname, 'sQUIZ-SFB-UserGuide.docx');

// ── Colours ──────────────────────────────────────────────────────────────────
const BRAND_CYAN   = '1D8FCF';
const HEADING_DARK = '1A2B4A';
const BODY_COLOR   = '2D3748';
const LIGHT_BG     = 'EEF6FB';
const ACCENT_AMBER = 'D97706';

// ── Helpers ───────────────────────────────────────────────────────────────────
function loadImage(filename) {
  const p = path.join(SCREENSHOTS_DIR, filename);
  if (fs.existsSync(p)) return fs.readFileSync(p);
  return null;
}

function img(filename, label = '') {
  const data = loadImage(filename);
  if (!data) {
    return [new Paragraph({
      children: [new TextRun({ text: `[Ảnh: ${label || filename}]`, color: '999999', italics: true, size: 18 })],
      spacing: { before: 100, after: 100 },
    })];
  }
  const items = [];
  if (label) {
    items.push(new Paragraph({
      children: [new TextRun({ text: label, color: '666666', italics: true, size: 18 })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 60, after: 40 },
    }));
  }
  items.push(new Paragraph({
    children: [
      new ImageRun({
        data,
        transformation: { width: 580, height: 370 },
        type: 'png',
      }),
    ],
    alignment: AlignmentType.CENTER,
    spacing: { before: 80, after: 120 },
    border: {
      top:    { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      left:   { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
      right:  { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' },
    },
  }));
  return items;
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    children: [new TextRun({ text, color: HEADING_DARK, bold: true, size: 36 })],
    spacing: { before: 480, after: 240 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: BRAND_CYAN } },
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    children: [new TextRun({ text, color: BRAND_CYAN, bold: true, size: 28 })],
    spacing: { before: 320, after: 160 },
  });
}

function h3(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    children: [new TextRun({ text, color: HEADING_DARK, bold: true, size: 24 })],
    spacing: { before: 240, after: 120 },
  });
}

function p(text, opts = {}) {
  return new Paragraph({
    children: [new TextRun({ text, color: BODY_COLOR, size: 22, ...opts })],
    spacing: { before: 80, after: 120 },
    alignment: AlignmentType.JUSTIFIED,
  });
}

function bullet(text, level = 0) {
  return new Paragraph({
    children: [new TextRun({ text, color: BODY_COLOR, size: 22 })],
    bullet: { level },
    spacing: { before: 40, after: 40 },
  });
}

function note(text, color = BRAND_CYAN) {
  return new Paragraph({
    children: [
      new TextRun({ text: '💡 Lưu ý: ', bold: true, color, size: 20 }),
      new TextRun({ text, color: BODY_COLOR, size: 20 }),
    ],
    spacing: { before: 120, after: 120 },
    indent: { left: convertInchesToTwip(0.3) },
    shading: { type: ShadingType.SOLID, color: LIGHT_BG, fill: LIGHT_BG },
    border: { left: { style: BorderStyle.SINGLE, size: 16, color } },
  });
}

function pageBreak() {
  return new Paragraph({ children: [new PageBreak()] });
}

function spacer(pt = 120) {
  return new Paragraph({ children: [], spacing: { before: pt, after: 0 } });
}

function coverPage() {
  return [
    spacer(1440),
    new Paragraph({
      children: [new TextRun({
        text: 'sQUIZ SFB',
        color: BRAND_CYAN, bold: true, size: 72,
      })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 240 },
    }),
    new Paragraph({
      children: [new TextRun({
        text: 'Hướng dẫn sử dụng hệ thống thi & ôn luyện trực tuyến',
        color: HEADING_DARK, size: 36,
      })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 480 },
    }),
    new Paragraph({
      children: [new TextRun({
        text: '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
        color: BRAND_CYAN, size: 28,
      })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 480 },
    }),
    new Paragraph({
      children: [new TextRun({ text: 'Dành cho: Học viên & Giáo viên', color: BODY_COLOR, size: 26 })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 120 },
    }),
    new Paragraph({
      children: [new TextRun({ text: `Ngày cập nhật: ${new Date().toLocaleDateString('vi-VN')}`, color: '666666', size: 22 })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 960 },
    }),
    pageBreak(),
  ];
}

// ── Main document sections ────────────────────────────────────────────────────

function sectionIntro() {
  return [
    h1('1. Tổng quan hệ thống'),
    p('sQUIZ SFB là hệ thống thi và ôn luyện trực tuyến, cho phép học viên làm bài trắc nghiệm, tự luận, tham gia cuộc thi và theo dõi tiến độ học tập. Giáo viên có thể soạn đề, tổ chức cuộc thi và chấm bài tự luận.'),

    h2('1.1 Vai trò người dùng'),
    bullet('Học viên (STUDENT): làm bài, tham gia cuộc thi, xem kết quả, theo dõi bảng xếp hạng.'),
    bullet('Giáo viên (TEACHER): soạn đề, thi thử preview, tổ chức cuộc thi, chấm bài.'),
    bullet('Quản trị viên (ADMIN): quản lý người dùng, phòng ban, cấu hình hệ thống.'),

    h2('1.2 Truy cập hệ thống'),
    p('Mở trình duyệt và nhập địa chỉ website do đơn vị cung cấp (ví dụ: http://localhost:3002 khi chạy nội bộ).'),
    note('Khuyến nghị sử dụng trình duyệt Chrome hoặc Firefox phiên bản mới nhất để đảm bảo trải nghiệm tốt nhất.'),
    spacer(240),
  ];
}

function sectionLogin() {
  return [
    pageBreak(),
    h1('2. Đăng nhập & Đăng xuất'),
    p('Để sử dụng hệ thống, học viên và giáo viên cần đăng nhập bằng tài khoản được cấp bởi quản trị viên.'),

    h2('2.1 Đăng nhập'),
    bullet('Bước 1: Mở trang web hệ thống.'),
    bullet('Bước 2: Nhấn nút "Vào ôn luyện" ở góc trên bên phải trang chủ.'),
    bullet('Bước 3: Nhập địa chỉ Email và Mật khẩu.'),
    bullet('Bước 4: Nhấn "Đăng nhập" để vào hệ thống.'),
    spacer(80),
    ...img('01-login.png', 'Màn hình đăng nhập'),
    note('Nếu quên mật khẩu, hãy liên hệ quản trị viên để được hỗ trợ đặt lại. Chức năng tự đặt lại mật khẩu chưa được tích hợp.'),

    h2('2.2 Sau khi đăng nhập'),
    p('Sau khi đăng nhập thành công, góc trên bên phải hiển thị: tên tài khoản, badge vai trò (Học viên / Giảng viên), cấp độ (Lv.) và biểu tượng chuông thông báo.'),
    p('Nhấn vào tên tài khoản để mở menu người dùng, chọn "Đăng xuất" khi muốn thoát.'),
    spacer(240),
  ];
}

function sectionHome() {
  return [
    pageBreak(),
    h1('3. Trang chủ (Dashboard)'),
    p('Sau khi đăng nhập, hệ thống hiển thị trang chủ với banner chào mừng, tiến độ tổng quan và các đề thi gợi ý.'),

    h2('3.1 Các thành phần chính'),
    bullet('Banner chào mừng: hiển thị tên và khẩu hiệu khuyến khích học.'),
    bullet('Tiến độ tổng quan: số đề đã làm, tỷ lệ đúng, thời gian học, và mục tiêu tuần.'),
    bullet('Bộ lọc nhanh: Theo chủ đề / Thi thử / Đề gợi ý / Làm dở.'),
    bullet('Danh sách đề thi nổi bật: gợi ý đề phù hợp với học viên.'),
    spacer(80),
    ...img('02-home.png', 'Trang chủ sau khi đăng nhập'),
    note('Mục tiêu tuần được tính dựa trên số đề hoàn thành. Thanh tiến độ màu xanh hiển thị % hoàn thành mục tiêu.'),
    spacer(240),
  ];
}

function sectionExams() {
  return [
    pageBreak(),
    h1('4. Ôn luyện & Làm bài thi'),

    h2('4.1 Danh sách đề thi'),
    p('Vào mục "Đề thi" trên thanh điều hướng để xem danh sách tất cả đề thi khả dụng. Có thể lọc theo danh mục, chủ đề, hoặc tìm kiếm theo tên.'),
    ...img('03-exams.png', 'Danh sách đề thi'),

    h2('4.2 Bắt đầu làm bài'),
    p('Nhấn nút "Làm bài" trên thẻ đề thi để xem thông tin trước khi bắt đầu. Trang xác nhận hiển thị: tên đề, số câu, thời gian, số phần và lưu ý quan trọng.'),
    ...img('04-attempt-start.png', 'Trang xác nhận trước khi thi'),
    bullet('Sau khi nhấn "Bắt Đầu Thi", đồng hồ đếm ngược sẽ chạy ngay lập tức.'),
    bullet('Nếu hết giờ, hệ thống tự động nộp bài.'),

    h2('4.3 Giao diện làm bài'),
    p('Màn hình làm bài gồm: đếm ngược, tên đề, công cụ Lưu nháp, Mục lục, Toàn màn hình, và nội dung câu hỏi.'),
    ...img('05-in-exam.png', 'Giao diện làm bài (tổng thể)'),
    ...img('05b-in-exam-question.png', 'Câu hỏi với các lựa chọn đáp án'),

    h2('4.4 Các loại câu hỏi'),
    bullet('Trắc nghiệm 1 đáp án (Single choice): chọn 1 ô.'),
    bullet('Trắc nghiệm nhiều đáp án (Multi choice): tích nhiều ô.'),
    bullet('Đúng/Sai (True/False): chọn Đúng hoặc Sai.'),
    bullet('Điền vào chỗ trống (Fill blank): nhập văn bản.'),
    bullet('Ghép đôi (Matching): kéo thả hoặc chọn cặp.'),
    bullet('Sắp xếp thứ tự (Ordering): kéo thả để sắp xếp.'),
    bullet('Tự luận (Essay): nhập văn bản dài, có thể đính kèm file.'),
    bullet('Nộp file (File upload): tải lên tệp theo yêu cầu.'),

    h2('4.5 Nộp bài'),
    bullet('Nhấn nút "Nộp bài" ở góc trên bên phải khi hoàn thành.'),
    bullet('Xác nhận nộp để gửi bài. Không thể sửa lại sau khi đã nộp.'),
    bullet('Hệ thống autosave liên tục (~1 giây sau mỗi thay đổi).'),
    note('Nút "Lưu nháp" dùng khi muốn lưu thủ công. Dấu thời gian lần lưu gần nhất hiển thị bên cạnh.'),
    spacer(240),
  ];
}

function sectionContest() {
  return [
    pageBreak(),
    h1('5. Cuộc thi'),
    p('Cuộc thi là kỳ thi có giới hạn thời gian, cạnh tranh với bảng xếp hạng. Học viên có thể ghi danh trước và tham gia khi cuộc thi bắt đầu.'),

    h2('5.1 Danh sách cuộc thi'),
    p('Trang cuộc thi chia thành 4 tab để dễ theo dõi:'),
    bullet('Đang diễn ra: cuộc thi đang mở, có thể vào thi ngay.'),
    bullet('Sắp diễn ra: cuộc thi chưa bắt đầu, có thể ghi danh trước.'),
    bullet('Đã ghi danh: tổng hợp tất cả cuộc thi bạn đã ghi danh.'),
    bullet('Đã kết thúc: xem lại kết quả và bảng xếp hạng.'),
    spacer(80),
    ...img('06-contest-list.png', 'Danh sách cuộc thi với 4 tab'),
    ...img('06b-contest-list-scroll.png', 'Card cuộc thi với thông tin chi tiết'),

    h2('5.2 Chi tiết cuộc thi'),
    p('Nhấn "Xem chi tiết" để vào trang chi tiết cuộc thi, gồm: banner, thời gian, thông tin cuộc thi, và tab Người ghi danh.'),
    ...img('07-contest-detail.png', 'Trang chi tiết cuộc thi'),
    ...img('07b-contest-registrants.png', 'Danh sách người ghi danh'),

    h2('5.3 Ghi danh & Tham gia'),
    bullet('Ghi danh: nhấn "Ghi danh" trên card hoặc trang chi tiết (khi cuộc thi chưa bắt đầu và cho phép pre-register).'),
    bullet('Tham gia thi: nhấn "Vào thi ngay" khi cuộc thi đang diễn ra.'),
    bullet('Huỷ ghi danh: chỉ được trước khi cuộc thi bắt đầu.'),
    note('Khi cuộc thi bật "Ẩn BXH" (announceAfterEnd=true), bảng xếp hạng chỉ hiển thị sau khi cuộc thi kết thúc.'),
    spacer(240),
  ];
}

function sectionLeaderboard() {
  return [
    pageBreak(),
    h1('6. Bảng xếp hạng'),
    p('Bảng xếp hạng (BXH) hiển thị thứ hạng học viên theo 3 phạm vi: toàn hệ thống, theo đề thi, và theo cuộc thi.'),

    h2('6.1 Các phạm vi BXH'),
    bullet('Toàn hệ thống: xếp hạng tổng thể dựa trên điểm XP (lượt hoàn thành × 10 + điểm trung bình × 20 + tỷ lệ đúng × 100).'),
    bullet('Theo đề thi: xếp hạng trong 1 đề cụ thể, top 50 mặc định.'),
    bullet('Theo cuộc thi: xếp hạng người tham dự cuộc thi, theo tiêu chí (điểm / thời gian / nộp sớm nhất).'),
    spacer(80),
    ...img('08-leaderboard.png', 'Bảng xếp hạng — Podium Top 3'),
    ...img('08b-leaderboard-full.png', 'Bảng xếp hạng đầy đủ'),

    h2('6.2 Vị trí của bạn'),
    p('Nếu bạn không thuộc top 50, hệ thống tự động tìm và hiển thị vị trí của bạn ở cuối bảng với highlight riêng.'),
    note('Lượt thi thử preview của giáo viên không ảnh hưởng đến BXH của học viên.'),
    spacer(240),
  ];
}

function sectionProfile() {
  return [
    pageBreak(),
    h1('7. Hồ sơ cá nhân'),
    p('Trang hồ sơ hiển thị thông tin cá nhân, thống kê học tập, và cho phép chỉnh sửa thông tin, ảnh đại diện, ảnh bìa.'),

    h2('7.1 Xem hồ sơ'),
    p('Nhấn vào tên tài khoản góc trên bên phải → chọn "Hồ sơ" để vào trang hồ sơ cá nhân.'),
    ...img('09-profile.png', 'Trang hồ sơ cá nhân'),

    h2('7.2 Chỉnh sửa thông tin'),
    p('Nhấn nút "Chỉnh sửa" để mở drawer chỉnh sửa với các trường:'),
    bullet('Họ và tên đầy đủ'),
    bullet('Số điện thoại'),
    bullet('Tiểu sử (bio)'),
    bullet('Link Facebook / GitHub / LinkedIn / Website'),
    ...img('09b-profile-edit.png', 'Drawer chỉnh sửa hồ sơ'),

    h2('7.3 Thay avatar & ảnh bìa'),
    p('Nhấn nút camera (✎) trên ảnh đại diện hoặc ảnh bìa để tải lên ảnh mới. Hệ thống hỗ trợ định dạng JPG, PNG, WebP (tối đa 5MB).'),
    note('Upload ảnh yêu cầu dịch vụ lưu trữ (MinIO/S3) đang hoạt động. Nếu gặp lỗi 503, liên hệ quản trị viên.'),
    spacer(240),
  ];
}

function sectionHistory() {
  return [
    pageBreak(),
    h1('8. Lịch sử & Kết quả học tập'),

    h2('8.1 Lịch sử làm bài'),
    p('Trang lịch sử hiển thị tất cả các lượt thi đã hoàn thành, sắp xếp theo thời gian mới nhất. Mỗi lượt hiển thị: tên đề, điểm, thời gian làm, ngày thi.'),
    ...img('10-history.png', 'Trang lịch sử làm bài'),
    bullet('Nhấn vào lượt thi để xem chi tiết: từng câu, đáp án đúng, nhận xét của giáo viên.'),
    bullet('Lượt thi thử (preview của giáo viên) có nhãn [PREVIEW] riêng.'),

    h2('8.2 Kết quả học tập (Results Summary)'),
    p('Trang kết quả học tập tổng hợp thống kê theo chủ đề: số câu đúng/sai, điểm trung bình, và tiến độ cải thiện.'),
    ...img('11-results-summary.png', 'Trang kết quả học tập theo chủ đề'),

    h2('8.3 Đề đã lưu'),
    p('Học viên có thể lưu đề yêu thích để ôn tập sau. Trang "Đề đã lưu" hiển thị danh sách các đề đã bookmark.'),
    ...img('12-saved-exams.png', 'Danh sách đề đã lưu'),
    spacer(240),
  ];
}

function sectionTeacherPreview() {
  return [
    pageBreak(),
    h1('9. Chế độ thi thử Preview (Dành cho Giáo viên)'),
    p('Giáo viên và Admin có thể thi thử (preview) bất kỳ đề nào mà không ảnh hưởng đến bảng xếp hạng và thống kê của học viên.'),

    h2('9.1 Khi nào dùng Preview?'),
    bullet('Sau khi soạn đề trên CMS, trước khi publish cho học viên.'),
    bullet('Khi học viên báo lỗi — giáo viên vào reproduce để kiểm tra.'),
    bullet('Khi sửa đáp án/nội dung câu hỏi — chạy lại để xác nhận.'),
    bullet('Khi tạo đề cho cuộc thi — đây là cách duy nhất test trước khi cuộc thi bắt đầu.'),

    h2('9.2 Giao diện thi thử Preview'),
    p('Khi giáo viên vào trang bắt đầu thi, hệ thống TỰ ĐỘNG nhận diện vai trò và hiển thị banner cảnh báo màu vàng:'),
    ...img('16-teacher-preview-start.png', 'Trang xác nhận — chế độ Preview cho giáo viên'),
    p('Trong màn hình làm bài, banner vàng cố định nhắc nhở đây là lượt preview, không tính vào BXH:'),
    ...img('17-teacher-preview-exam.png', 'Màn hình làm bài với banner PREVIEW'),

    h2('9.3 Điểm khác biệt so với lượt thi thật'),
    bullet('Không bị giới hạn cửa sổ thời gian (availableFrom/Until).'),
    bullet('Không bị giới hạn theo phòng ban.'),
    bullet('Không bị giới hạn số lượt (maxAttemptsPerUser).'),
    bullet('Không tính vào BXH, không cộng vào thống kê học tập.'),
    bullet('Hiển thị trong Lịch sử (kèm tag [PREVIEW]) để giáo viên xem lại.'),
    note('Đếm ngược vẫn chạy thật để giáo viên đánh giá độ dài hợp lý của đề. Giáo viên có thể chạy lại bao nhiêu lần tuỳ ý.'),
    spacer(240),
  ];
}

function sectionTeacherExams() {
  return [
    pageBreak(),
    h1('10. Soạn đề & Quản lý cuộc thi (Giáo viên)'),

    h2('10.1 Quy trình tạo đề thi'),
    p('Giáo viên thực hiện trên CMS (trang quản trị riêng):'),
    bullet('Bước 1: CMS → Question Bank → Tạo câu hỏi cần thiết.'),
    bullet('Bước 2: CMS → Exams → "Tạo đề mới".'),
    bullet('Bước 3: Cấu hình đề: loại, chế độ hiển thị, thời gian, số lượt, phòng ban...'),
    bullet('Bước 4: Thêm câu vào đề (sections > examQuestions).'),
    bullet('Bước 5: Lưu (status: DRAFT).'),
    bullet('Bước 6 ⭐: Thi thử Preview (xem Chương 9) để kiểm tra đề.'),
    bullet('Bước 7: Sửa lỗi nếu có → preview lại.'),
    bullet('Bước 8: PUBLISH → học viên thấy đề.'),

    h2('10.2 Quy trình tạo cuộc thi'),
    bullet('CMS → Contests → "Tạo cuộc thi mới".'),
    bullet('Cấu hình: tên, code, thời gian, ghi danh, BXH...'),
    bullet('Hệ thống tự tạo đề nội bộ (type=CONTEST) gắn với cuộc thi.'),
    bullet('Thêm câu hỏi vào đề nội bộ.'),
    bullet('Preview cuộc thi → PUBLISH.'),

    h2('10.3 Chấm bài tự luận'),
    p('Sau khi học viên nộp bài có câu tự luận/nộp file, giáo viên vào CMS → Attempts → filter PENDING_GRADING, mở từng lượt để chấm điểm và nhận xét.'),
    note('Học viên nhận thông báo (chuông) khi bài được chấm xong. BXH tự cập nhật sau khi chấm.'),

    h2('10.4 Tiêu chí bảng xếp hạng cuộc thi'),
    bullet('SCORE (mặc định): Điểm cao → Thời gian ngắn (tie-break).'),
    bullet('TIME: Thời gian ngắn → Điểm cao (tie-break).'),
    bullet('EARLIEST: Người nộp bài sớm nhất xếp trên.'),
    spacer(240),
  ];
}

function sectionFAQ() {
  return [
    pageBreak(),
    h1('11. Câu hỏi thường gặp (FAQ)'),

    h2('Đăng nhập & Tài khoản'),
    bullet('Q: Tôi không nhớ mật khẩu? → Liên hệ quản trị viên để reset thủ công.'),
    bullet('Q: Đăng nhập báo sai dù gõ đúng? → Kiểm tra Caps Lock, email đầy đủ, tài khoản có bị INACTIVE không.'),
    bullet('Q: Dùng 2 tab cùng lúc được không? → Được, nhưng không nên khi đang làm bài để tránh xung đột autosave.'),

    h2('Làm bài'),
    bullet('Q: Mất mạng giữa chừng, mất bài không? → Không. Đáp án lưu trên trình duyệt và gửi lại khi có mạng.'),
    bullet('Q: Đếm ngược về 0 nhưng chưa tự nộp? → Refresh trang — hook applyAttemptExpiryIfOverdue sẽ auto-submit.'),
    bullet('Q: Câu hỏi bị lỗi (đáp án sai, typo)? → Dùng "Gửi phản hồi" ở chân trang.'),
    bullet('Q: Câu tự luận chưa có điểm? → Chờ giáo viên chấm, nhận thông báo khi xong.'),

    h2('Cuộc thi'),
    bullet('Q: Ghi danh xong quên giờ thi? → Xem tab "Đã ghi danh" hoặc nhận thông báo nhắc trước 30 phút.'),
    bullet('Q: Không thấy tên mình trên BXH? → Kiểm tra announceAfterEnd (BXH ẩn đến khi kết thúc), hoặc lượt đang PENDING_GRADING.'),
    bullet('Q: Huỷ ghi danh sau khi thi bắt đầu? → Không được. Chỉ huỷ trước startAt.'),

    h2('Bảng xếp hạng'),
    bullet('Q: BXH của tôi tụt dù vẫn thi? → Thi đề khó làm avgScore và correctRate giảm.'),
    bullet('Q: Lượt PREVIEW của giáo viên ảnh hưởng BXH không? → Không. Backend filter isPreview=false toàn bộ.'),

    h2('Lỗi kỹ thuật'),
    bullet('Q: Trang trắng / "Forbidden resource"? → Đăng xuất → đăng nhập lại (token hết hạn).'),
    bullet('Q: Upload avatar lỗi 503? → Dịch vụ lưu trữ tạm thời gián đoạn, thử lại sau vài phút.'),
    spacer(240),
  ];
}

function sectionSupport() {
  return [
    pageBreak(),
    h1('12. Hỗ trợ kỹ thuật'),
    p('Khi gặp sự cố kỹ thuật, liên hệ quản trị hệ thống của đơn vị hoặc gửi phản hồi qua nút "Phản hồi" ở chân trang website.'),
    p('Thông tin cần cung cấp khi liên hệ:'),
    bullet('Tên đầy đủ và địa chỉ email tài khoản.'),
    bullet('Tên đề thi hoặc ID đề (nếu liên quan đến bài thi).'),
    bullet('Mô tả chi tiết sự cố đã xảy ra.'),
    bullet('Ảnh chụp màn hình lỗi (nếu có).'),
    bullet('Thời điểm xảy ra lỗi (ngày, giờ).'),

    spacer(240),
    new Paragraph({
      children: [new TextRun({
        text: '─────────────────────────────────────────────────────────────────',
        color: 'CCCCCC', size: 18,
      })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 480, after: 120 },
    }),
    new Paragraph({
      children: [new TextRun({ text: 'sQUIZ SFB © 2025 – 2026', color: '999999', size: 18 })],
      alignment: AlignmentType.CENTER,
    }),
    new Paragraph({
      children: [new TextRun({
        text: 'Tài liệu này được tạo tự động. Để có tài liệu mới nhất, liên hệ quản trị viên.',
        color: '999999', size: 18, italics: true,
      })],
      alignment: AlignmentType.CENTER,
      spacing: { before: 80, after: 0 },
    }),
  ];
}

// ── Build & save ──────────────────────────────────────────────────────────────
async function main() {
  console.log('📄 Building Word document...');

  const children = [
    ...coverPage(),
    ...sectionIntro(),
    ...sectionLogin(),
    ...sectionHome(),
    ...sectionExams(),
    ...sectionContest(),
    ...sectionLeaderboard(),
    ...sectionProfile(),
    ...sectionHistory(),
    ...sectionTeacherPreview(),
    ...sectionTeacherExams(),
    ...sectionFAQ(),
    ...sectionSupport(),
  ];

  const doc = new Document({
    creator: 'sQUIZ SFB',
    title: 'Hướng dẫn sử dụng sQUIZ SFB',
    description: 'Tài liệu hướng dẫn sử dụng hệ thống thi và ôn luyện trực tuyến sQUIZ SFB',
    styles: {
      default: {
        document: {
          run: { font: 'Times New Roman', size: 22, color: BODY_COLOR },
          paragraph: { spacing: { line: 360, lineRule: 'auto' } },
        },
      },
    },
    sections: [{
      properties: {
        page: {
          margin: {
            top:    convertInchesToTwip(1),
            right:  convertInchesToTwip(1),
            bottom: convertInchesToTwip(1),
            left:   convertInchesToTwip(1.2),
          },
        },
      },
      children,
    }],
  });

  const buffer = await Packer.toBuffer(doc);
  fs.writeFileSync(OUTPUT, buffer);
  const size = (buffer.length / 1024).toFixed(0);
  console.log(`✅ Saved: ${OUTPUT} (${size} KB)`);
}

main().catch(e => { console.error('Fatal:', e.message); process.exit(1); });
