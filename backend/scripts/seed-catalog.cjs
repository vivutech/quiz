/**
 * Seed Catalog — Đồng bộ danh mục (Category) và chủ đề (Topic) vào DB.
 *
 * Nguồn dữ liệu: Danh_muc_On_thi_Toan_dien_v2.xlsx
 * Tổng: 12 danh mục, 120 chủ đề
 *
 * IDEMPOTENT — an toàn chạy nhiều lần, không xoá dữ liệu hiện có.
 * Chiến lược upsert:
 *   - Category  → upsert theo name (unique index cần tạo, hoặc find-then-create)
 *   - Topic     → upsert theo code (unique) — nếu code trùng, update name/slug/desc/icon
 *
 * KHÔNG XOÁ: Script chỉ CREATE OR UPDATE, không bao giờ DELETE.
 * "Đây là dữ liệu thật - không được xoá."
 *
 * Cách chạy:
 *   node scripts/seed-catalog.cjs
 *
 * Hoặc qua npm:
 *   npm run seed:catalog
 */

'use strict';

const path = require('path');
const fs   = require('fs');

// ── Load .env ──────────────────────────────────────────────────────────────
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

// ── Slug helper (mirror migration 20260518_category_slug + src/categories/utils/slug.ts) ──

const VN_DIA = [
  [/[àáạảãâầấậẩẫăằắặẳẵ]/g, 'a'],
  [/[èéẹẻẽêềếệểễ]/g, 'e'],
  [/[ìíịỉĩ]/g, 'i'],
  [/[òóọỏõôồốộổỗơờớợởỡ]/g, 'o'],
  [/[ùúụủũưừứựửữ]/g, 'u'],
  [/[ỳýỵỷỹ]/g, 'y'],
  [/đ/g, 'd'],
  [/[ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ]/g, 'A'],
  [/[ÈÉẸẺẼÊỀẾỆỂỄ]/g, 'E'],
  [/[ÌÍỊỈĨ]/g, 'I'],
  [/[ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ]/g, 'O'],
  [/[ÙÚỤỦŨƯỪỨỰỬỮ]/g, 'U'],
  [/[ỲÝỴỶỸ]/g, 'Y'],
  [/Đ/g, 'D'],
];

function slugifyVN(input) {
  let s = String(input);
  for (const [re, rep] of VN_DIA) s = s.replace(re, rep);
  s = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (!s) return '';
  return s.length > 240 ? s.slice(0, 240) : s;
}

async function ensureUniqueCategorySlug(name) {
  const base = slugifyVN(name) || `category-${Date.now().toString(36)}`;
  let candidate = base;
  let suffix = 2;
  for (let i = 0; i < 1000; i++) {
    const exists = await prisma.category.findUnique({
      where: { slug: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
    candidate = `${base}-${suffix++}`;
  }
  return `${base}-${Date.now().toString(36)}`;
}

// ── Catalog data ───────────────────────────────────────────────────────────

const CATEGORIES = [
  { name: 'Tài chính & Ngân hàng', abbr: 'TCNH' },
  { name: 'Bảo hiểm', abbr: 'BH' },
  { name: 'Bất động sản', abbr: 'BDS' },
  { name: 'Sát hạch lái xe', abbr: 'SHLX' },
  { name: 'Công nghệ thông tin', abbr: 'CNTT' },
  { name: 'Y tế & Dược phẩm', abbr: 'YTDP' },
  { name: 'Quản trị & Lãnh đạo', abbr: 'QTLD' },
  { name: 'Kinh tế Hợp tác', abbr: 'KTHT' },
  { name: 'Ngoại ngữ & Chứng chỉ Quốc tế', abbr: 'NNCC' },
  { name: 'Pháp luật & Công chức', abbr: 'PLCC' },
  { name: 'Giáo dục Phổ thông (K-12)', abbr: 'GDPT' },
  { name: 'Kỹ năng mềm & Năng khiếu', abbr: 'KNMN' }
];

const TOPICS = [
  { catName: 'Tài chính & Ngân hàng', name: 'Phân tích Báo cáo Tài chính', code: 'TCNH_PTBCTC', slug: 'phan-tich-bao-cao-tai-chinh', iconCode: 'LineChartOutlined', description: 'Kỹ thuật đọc hiểu bảng cân đối kế toán, báo cáo kết quả kinh doanh và lưu chuyển tiền tệ.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Thị trường Chứng khoán', code: 'TCNH_TTCK', slug: 'thi-truong-chung-khoan', iconCode: 'LineChartOutlined', description: 'Kiến thức về cổ phiếu, trái phiếu, các công cụ phái sinh và quy định giao dịch.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Quản trị Tài chính Doanh nghiệp', code: 'TCNH_QTTCDN', slug: 'quan-tri-tai-chinh-doanh-nghiep', iconCode: 'BankOutlined', description: 'Quản lý nguồn vốn, cấu trúc vốn và các quyết định đầu tư dài hạn.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Nghiệp vụ Ngân hàng Thương mại', code: 'TCNH_NVNHTM', slug: 'nghiep-vu-ngan-hang-thuong-mai', iconCode: 'BankOutlined', description: 'Quy trình cấp tín dụng, huy động vốn và các dịch vụ thanh toán ngân hàng.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Quản trị Rủi ro Tài chính', code: 'TCNH_QTRRTC', slug: 'quan-tri-rui-ro-tai-chinh', iconCode: 'AlertOutlined', description: 'Nhận diện và phòng ngừa rủi ro tỷ giá, rủi ro lãi suất và rủi ro thanh khoản.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Tài chính Quốc tế', code: 'TCNH_TCQT', slug: 'tai-chinh-quoc-te', iconCode: 'GlobalOutlined', description: 'Các vấn đề về tỷ giá hối đoái, cán cân thanh toán và thị trường vốn toàn cầu.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Thuế Doanh nghiệp & Cá nhân', code: 'TCNH_TDNCN', slug: 'thue-doanh-nghiep-ca-nhan', iconCode: 'DollarOutlined', description: 'Các quy định về thuế TNDN, TNCN, VAT và lập kế hoạch thuế.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Thẩm định Dự án Đầu tư', code: 'TCNH_TDDADT', slug: 'tham-dinh-du-an-dau-tu', iconCode: 'LineChartOutlined', description: 'Các phương pháp tính toán NPV, IRR, thời gian hoàn vốn và phân tích độ nhạy.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Kế toán Quản trị', code: 'TCNH_KTQT', slug: 'ke-toan-quan-tri', iconCode: 'CalculatorOutlined', description: 'Sử dụng thông tin kế toán để lập kế hoạch, kiểm soát và ra quyết định trong doanh nghiệp.' },
  { catName: 'Tài chính & Ngân hàng', name: 'Đạo đức Nghề nghiệp Tài chính', code: 'TCNH_DDNNTC', slug: 'dao-duc-nghe-nghiep-tai-chinh', iconCode: 'SafetyCertificateOutlined', description: 'Các tiêu chuẩn đạo đức và quy tắc ứng xử dành cho chuyên viên tài chính (CFA standard).' },
  { catName: 'Bảo hiểm', name: 'Nguyên lý cơ bản của Bảo hiểm', code: 'BH_NLCBCBH', slug: 'nguyen-ly-co-ban-cua-bao-hiem', iconCode: 'InsuranceOutlined', description: 'Các nguyên tắc bồi thường, quyền lợi có thể bảo hiểm và đóng góp tổn thất.' },
  { catName: 'Bảo hiểm', name: 'Luật Kinh doanh Bảo hiểm', code: 'BH_LKDBH', slug: 'luat-kinh-doanh-bao-hiem', iconCode: 'FileProtectOutlined', description: 'Hệ thống văn bản pháp luật điều chỉnh hoạt động của doanh nghiệp và đại lý bảo hiểm.' },
  { catName: 'Bảo hiểm', name: 'Bảo hiểm Nhân thọ', code: 'BH_BHNT', slug: 'bao-hiem-nhan-tho', iconCode: 'HeartOutlined', description: 'Các dòng sản phẩm bảo hiểm tử kỳ, sinh kỳ, hỗn hợp và liên kết đầu tư.' },
  { catName: 'Bảo hiểm', name: 'Bảo hiểm Phi nhân thọ', code: 'BH_BHPNT', slug: 'bao-hiem-phi-nhan-tho', iconCode: 'InsuranceOutlined', description: 'Bảo hiểm xe cơ giới, hàng hóa vận chuyển, cháy nổ và tài sản kỹ thuật.' },
  { catName: 'Bảo hiểm', name: 'Bảo hiểm Sức khỏe & Tai nạn', code: 'BH_BHSKTN', slug: 'bao-hiem-suc-khoe-tai-nan', iconCode: 'MedicineBoxOutlined', description: 'Các sản phẩm hỗ trợ chi phí y tế, phẫu thuật và bồi thường tai nạn con người.' },
  { catName: 'Bảo hiểm', name: 'Nghiệp vụ Giám định & Bồi thường', code: 'BH_NVGDBT', slug: 'nghiep-vu-giam-dinh-boi-thuong', iconCode: 'AuditOutlined', description: 'Quy trình xác định nguyên nhân, mức độ tổn thất và thực hiện chi trả quyền lợi.' },
  { catName: 'Bảo hiểm', name: 'Quản trị Rủi ro & Tái bảo hiểm', code: 'BH_QTRRTBH', slug: 'quan-tri-rui-ro-tai-bao-hiem', iconCode: 'AlertOutlined', description: 'Kỹ thuật phân tán rủi ro và các hợp đồng tái bảo hiểm giữa các định chế.' },
  { catName: 'Bảo hiểm', name: 'Kỹ năng Đại lý Bảo hiểm', code: 'BH_KNDLBH', slug: 'ky-nang-dai-ly-bao-hiem', iconCode: 'SolutionOutlined', description: 'Quy trình tư vấn, thiết kế giải pháp tài chính và chăm sóc khách hàng sau bán hàng.' },
  { catName: 'Bảo hiểm', name: 'Toán Bảo hiểm (Actuary)', code: 'BH_TBHA', slug: 'toan-bao-hiem-actuary', iconCode: 'CalculatorOutlined', description: 'Các cơ sở tính toán phí bảo hiểm, dự phòng nghiệp vụ và khả năng thanh toán.' },
  { catName: 'Bảo hiểm', name: 'Bảo hiểm Xã hội & Y tế Nhà nước', code: 'BH_BHXHYTN', slug: 'bao-hiem-xa-hoi-y-te-nha-nuoc', iconCode: 'SafetyCertificateOutlined', description: 'Các chế độ an sinh xã hội bắt buộc theo quy định của pháp luật Việt Nam.' },
  { catName: 'Bất động sản', name: 'Pháp luật Đất đai & Nhà ở', code: 'BDS_PLDDNO', slug: 'phap-luat-dat-dai-nha-o', iconCode: 'FileProtectOutlined', description: 'Các quy định về quyền sử dụng đất, cấp sổ đỏ và sở hữu nhà ở cho người dân.' },
  { catName: 'Bất động sản', name: 'Kinh doanh Bất động sản', code: 'BDS_KDBDS', slug: 'kinh-doanh-bat-dong-san', iconCode: 'GoldOutlined', description: 'Quy trình đầu tư, phát triển dự án và các hình thức kinh doanh nhà ở, công trình.' },
  { catName: 'Bất động sản', name: 'Môi giới Bất động sản', code: 'BDS_MGBDS', slug: 'moi-gioi-bat-dong-san', iconCode: 'IdcardOutlined', description: 'Kỹ năng tìm kiếm khách hàng, đàm phán và quy trình thực hiện giao dịch BĐS.' },
  { catName: 'Bất động sản', name: 'Định giá Bất động sản', code: 'BDS_DGBDS', slug: 'dinh-gia-bat-dong-san', iconCode: 'CalculatorOutlined', description: 'Các phương pháp so sánh, chi phí, thu nhập và thặng dư trong xác định giá trị BĐS.' },
  { catName: 'Bất động sản', name: 'Quản lý Sàn giao dịch BĐS', code: 'BDS_QLSGDB', slug: 'quan-ly-san-giao-dich-bds', iconCode: 'AppstoreOutlined', description: 'Quy trình vận hành, niêm yết thông tin và kiểm soát pháp lý tại sàn giao dịch.' },
  { catName: 'Bất động sản', name: 'Quản lý & Vận hành Chung cư', code: 'BDS_QLVHCC', slug: 'quan-ly-van-hanh-chung-cu', iconCode: 'AppstoreOutlined', description: 'Kỹ thuật vận hành tòa nhà, an ninh, PCCC và quản lý dịch vụ tiện ích.' },
  { catName: 'Bất động sản', name: 'Phong thủy trong Bất động sản', code: 'BDS_PTTBDS', slug: 'phong-thuy-trong-bat-dong-san', iconCode: 'StarOutlined', description: 'Các kiến thức cơ bản về hướng, cung mệnh và bố cục mặt bằng trong xây dựng.' },
  { catName: 'Bất động sản', name: 'Quy hoạch & Hạ tầng', code: 'BDS_QHHT', slug: 'quy-hoach-ha-tang', iconCode: 'GlobalOutlined', description: 'Cách tra cứu bản đồ quy hoạch, phân tích tiềm năng từ hạ tầng giao thông.' },
  { catName: 'Bất động sản', name: 'Tài chính & Tín dụng BĐS', code: 'BDS_TCTDB', slug: 'tai-chinh-tin-dung-bds', iconCode: 'DollarOutlined', description: 'Các gói vay thế chấp, quy trình giải ngân và quản lý nợ vay mua nhà.' },
  { catName: 'Bất động sản', name: 'Marketing Bất động sản', code: 'BDS_MBDS', slug: 'marketing-bat-dong-san', iconCode: 'SoundOutlined', description: 'Chiến lược quảng cáo, xây dựng thương hiệu cá nhân và dự án trên môi trường số.' },
  { catName: 'Sát hạch lái xe', name: 'Luật Giao thông Đường bộ', code: 'SHLX_LGTDB', slug: 'luat-giao-thong-duong-bo', iconCode: 'FileTextOutlined', description: 'Hệ thống quy tắc giao thông, tốc độ, khoảng cách và ưu tiên trên đường.' },
  { catName: 'Sát hạch lái xe', name: 'Hệ thống Biển báo Hiệu', code: 'SHLX_HTBBH', slug: 'he-thong-bien-bao-hieu', iconCode: 'AlertOutlined', description: 'Nhận biết biển báo cấm, biển nguy hiểm, biển chỉ dẫn và vạch kẻ đường.' },
  { catName: 'Sát hạch lái xe', name: 'Cấu tạo & Sửa chữa cơ bản', code: 'SHLX_CTSCCB', slug: 'cau-tao-sua-chua-co-ban', iconCode: 'AppstoreOutlined', description: 'Kiến thức về động cơ, hệ thống phanh, lốp và cách xử lý sự cố dọc đường.' },
  { catName: 'Sát hạch lái xe', name: 'Kỹ thuật lái xe an toàn', code: 'SHLX_KTLXAT', slug: 'ky-thuat-lai-xe-an-toan', iconCode: 'SafetyCertificateOutlined', description: 'Các thao tác điều khiển xe trong điều kiện thời tiết xấu, ban đêm và đèo dốc.' },
  { catName: 'Sát hạch lái xe', name: 'Giải thế sa hình', code: 'SHLX_GTSH', slug: 'giai-the-sa-hinh', iconCode: 'FormOutlined', description: 'Các bài tập xử lý tình huống tại ngã tư, vòng xuyến và đường giao cắt.' },
  { catName: 'Sát hạch lái xe', name: 'Đạo đức người lái xe', code: 'SHLX_DDNLX', slug: 'dao-duc-nguoi-lai-xe', iconCode: 'HeartOutlined', description: 'Văn hóa ứng xử khi tham gia giao thông và trách nhiệm khi xảy ra va chạm.' },
  { catName: 'Sát hạch lái xe', name: 'Mô phỏng tình huống nguy hiểm', code: 'SHLX_MPTHNH', slug: 'mo-phong-tinh-huong-nguy-hiem', iconCode: 'AlertOutlined', description: 'Nhận diện và phản xạ trước các rủi ro bất ngờ thông qua phần mềm mô phỏng.' },
  { catName: 'Sát hạch lái xe', name: 'Quy định về Vận tải', code: 'SHLX_QDVVT', slug: 'quy-dinh-ve-van-tai', iconCode: 'FileTextOutlined', description: 'Luật về kinh doanh vận tải, thời gian lái xe và thiết bị giám sát hành trình.' },
  { catName: 'Sát hạch lái xe', name: 'Sơ cấp cứu tai nạn', code: 'SHLX_SCCTN', slug: 'so-cap-cuu-tai-nan', iconCode: 'MedicineBoxOutlined', description: 'Các bước sơ cứu người bị nạn trước khi có sự hỗ trợ của nhân viên y tế.' },
  { catName: 'Sát hạch lái xe', name: 'Bài thi thực hành trong hình', code: 'SHLX_BTTHTH', slug: 'bai-thi-thuc-hanh-trong-hinh', iconCode: 'TrophyOutlined', description: 'Hướng dẫn chi tiết 11 bài thi sa hình: lùi chuồng, dừng xe ngang dốc, v.v.' },
  { catName: 'Công nghệ thông tin', name: 'Cơ sở dữ liệu (SQL)', code: 'CNTT_CSDLS', slug: 'co-so-du-lieu-sql', iconCode: 'DatabaseOutlined', description: 'Truy vấn, tối ưu hóa và thiết kế hệ quản trị cơ sở dữ liệu quan hệ.' },
  { catName: 'Công nghệ thông tin', name: 'Cấu trúc dữ liệu & Giải thuật', code: 'CNTT_CTDLGT', slug: 'cau-truc-du-lieu-giai-thuat', iconCode: 'CodeOutlined', description: 'Các thuật toán tìm kiếm, sắp xếp và tối ưu hóa hiệu năng chương trình.' },
  { catName: 'Công nghệ thông tin', name: 'Kiến thức Cloud (AWS/Azure)', code: 'CNTT_KTCAA', slug: 'kien-thuc-cloud-awsazure', iconCode: 'CloudOutlined', description: 'Quản lý hạ tầng đám mây, dịch vụ lưu trữ và tính toán phân tán.' },
  { catName: 'Công nghệ thông tin', name: 'An toàn thông tin & Bảo mật', code: 'CNTT_ATTTBM', slug: 'an-toan-thong-tin-bao-mat', iconCode: 'SafetyCertificateOutlined', description: 'Các kỹ thuật mã hóa, phòng chống tấn công mạng và bảo mật ứng dụng.' },
  { catName: 'Công nghệ thông tin', name: 'Quản trị Hệ thống & DevOps', code: 'CNTT_QTHTD', slug: 'quan-tri-he-thong-devops', iconCode: 'ApiOutlined', description: 'CI/CD, Docker, Kubernetes và tự động hóa quy trình triển khai phần mềm.' },
  { catName: 'Công nghệ thông tin', name: 'Kiến trúc Phần mềm (System Design)', code: 'CNTT_KTPMSD', slug: 'kien-truc-phan-mem-system-design', iconCode: 'AppstoreOutlined', description: 'Thiết kế hệ thống chịu tải cao, Microservices và thiết kế API.' },
  { catName: 'Công nghệ thông tin', name: 'Lập trình Web (Frontend/Backend)', code: 'CNTT_LTWFB', slug: 'lap-trinh-web-frontendbackend', iconCode: 'CodeOutlined', description: 'Kiến thức về Framework, tối ưu hóa giao diện và xử lý logic phía máy chủ.' },
  { catName: 'Công nghệ thông tin', name: 'Trí tuệ nhân tạo (AI/ML)', code: 'CNTT_TTNTAM', slug: 'tri-tue-nhan-tao-aiml', iconCode: 'ExperimentOutlined', description: 'Cơ bản về học máy, xử lý ngôn ngữ tự nhiên và ứng dụng mô hình LLM.' },
  { catName: 'Công nghệ thông tin', name: 'Kiểm thử phần mềm (Testing)', code: 'CNTT_KTPMT', slug: 'kiem-thu-phan-mem-testing', iconCode: 'BugOutlined', description: 'Quy trình kiểm thử thủ công và kiểm thử tự động (Automation testing).' },
  { catName: 'Công nghệ thông tin', name: 'Quản lý dự án Công nghệ', code: 'CNTT_QLDACN', slug: 'quan-ly-du-an-cong-nghe', iconCode: 'RocketOutlined', description: 'Phương pháp Agile, Scrum và quản trị vòng đời phát triển phần mềm.' },
  { catName: 'Y tế & Dược phẩm', name: 'Dược lý học cơ bản', code: 'YTDP_DLHCB', slug: 'duoc-ly-hoc-co-ban', iconCode: 'ExperimentOutlined', description: 'Cơ chế tác động, chỉ định và chống chỉ định của các nhóm thuốc chính.' },
  { catName: 'Y tế & Dược phẩm', name: 'Pháp luật ngành Dược', code: 'YTDP_PLND', slug: 'phap-luat-nganh-duoc', iconCode: 'FileProtectOutlined', description: 'Các quy định về quản lý thuốc, chứng chỉ hành nghề và tiêu chuẩn GPP/GDP.' },
  { catName: 'Y tế & Dược phẩm', name: 'Dược lâm sàng', code: 'YTDP_DLS', slug: 'duoc-lam-sang', iconCode: 'MedicineBoxOutlined', description: 'Tối ưu hóa việc sử dụng thuốc cho bệnh nhân và theo dõi phản ứng có hại (ADR).' },
  { catName: 'Y tế & Dược phẩm', name: 'Quản lý Nhà thuốc', code: 'YTDP_QLNT', slug: 'quan-ly-nha-thuoc', iconCode: 'AppstoreOutlined', description: 'Quy trình nhập kho, bảo quản thuốc và kỹ năng tư vấn bán lẻ dược phẩm.' },
  { catName: 'Y tế & Dược phẩm', name: 'Điều dưỡng cơ bản', code: 'YTDP_DDCB', slug: 'dieu-duong-co-ban', iconCode: 'HeartOutlined', description: 'Quy trình chăm sóc bệnh nhân, tiêm truyền và theo dõi dấu hiệu sinh tồn.' },
  { catName: 'Y tế & Dược phẩm', name: 'Giải phẫu sinh lý người', code: 'YTDP_GPSLN', slug: 'giai-phau-sinh-ly-nguoi', iconCode: 'ExperimentOutlined', description: 'Cấu tạo và chức năng của các hệ cơ quan trong cơ thể người.' },
  { catName: 'Y tế & Dược phẩm', name: 'Bệnh học nội khoa', code: 'YTDP_BHNK', slug: 'benh-hoc-noi-khoa', iconCode: 'MedicineBoxOutlined', description: 'Cơ chế bệnh sinh, triệu chứng và hướng điều trị các bệnh phổ biến.' },
  { catName: 'Y tế & Dược phẩm', name: 'Dược liệu & Đông dược', code: 'YTDP_DLDD', slug: 'duoc-lieu-dong-duoc', iconCode: 'ExperimentOutlined', description: 'Nhận biết các vị thuốc cổ truyền và ứng dụng trong điều trị không dùng thuốc.' },
  { catName: 'Y tế & Dược phẩm', name: 'Hóa dược & Kiểm nghiệm', code: 'YTDP_HDKN', slug: 'hoa-duoc-kiem-nghiem', iconCode: 'ExperimentOutlined', description: 'Kỹ thuật phân tích hàm lượng và kiểm tra chất lượng dược phẩm.' },
  { catName: 'Y tế & Dược phẩm', name: 'Tin học Y tế (MedTech)', code: 'YTDP_THYTM', slug: 'tin-hoc-y-te-medtech', iconCode: 'LaptopOutlined', description: 'Ứng dụng phần mềm trong quản lý bệnh viện và hồ sơ sức khỏe điện tử.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Quản trị Chiến lược', code: 'QTLD_QTCL', slug: 'quan-tri-chien-luoc', iconCode: 'RocketOutlined', description: 'Xây dựng tầm nhìn, sứ mệnh và lập kế hoạch chiến lược dài hạn cho tổ chức.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Kỹ năng Lãnh đạo (Leadership)', code: 'QTLD_KNLDL', slug: 'ky-nang-lanh-dao-leadership', iconCode: 'CrownOutlined', description: 'Phong cách lãnh đạo, kỹ năng tạo động lực và dẫn dắt đội ngũ thành công.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Quản trị Nguồn nhân lực', code: 'QTLD_QTNNL', slug: 'quan-tri-nguon-nhan-luc', iconCode: 'TeamOutlined', description: 'Quy trình tuyển dụng, đào tạo, đánh giá KPI và giữ chân nhân tài.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Kỹ năng Giải quyết vấn đề', code: 'QTLD_KNGQVD', slug: 'ky-nang-giai-quyet-van-de', iconCode: 'BulbOutlined', description: 'Phương pháp tư duy hệ thống và ra quyết định trong tình huống khủng hoảng.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Quản trị Sự thay đổi', code: 'QTLD_QTSTD', slug: 'quan-tri-su-thay-doi', iconCode: 'FireOutlined', description: 'Kỹ năng điều phối tổ chức thích nghi với sự biến động của thị trường.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Văn hóa Doanh nghiệp', code: 'QTLD_VHDN', slug: 'van-hoa-doanh-nghiep', iconCode: 'HeartOutlined', description: 'Xây dựng hệ giá trị cốt lõi và môi trường làm việc chuyên nghiệp.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Kỹ năng Đàm phán & Thuyết phục', code: 'QTLD_KNDPTP', slug: 'ky-nang-dam-phan-thuyet-phuc', iconCode: 'SoundOutlined', description: 'Kỹ thuật thương lượng trong kinh doanh và xử lý xung đột nội bộ.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Quản lý vận hành (Operations)', code: 'QTLD_QLVHO', slug: 'quan-ly-van-hanh-operations', iconCode: 'AppstoreOutlined', description: 'Tối ưu hóa quy trình sản xuất, cung ứng và kiểm soát chất lượng.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Quản trị Đổi mới Sáng tạo', code: 'QTLD_QTDMST', slug: 'quan-tri-doi-moi-sang-tao', iconCode: 'BulbOutlined', description: 'Khuyến khích tư duy mới và áp dụng công nghệ vào cải tiến sản phẩm.' },
  { catName: 'Quản trị & Lãnh đạo', name: 'Tâm lý học Quản trị', code: 'QTLD_TLHQT', slug: 'tam-ly-hoc-quan-tri', iconCode: 'CommentOutlined', description: 'Hiểu về hành vi tổ chức và tâm lý con người trong môi trường công việc.' },
  { catName: 'Kinh tế Hợp tác', name: 'Luật Hợp tác xã', code: 'KTHT_LHTX', slug: 'luat-hop-tac-xa', iconCode: 'FileProtectOutlined', description: 'Các quy định pháp lý về thành lập, tổ chức và giải thể hợp tác xã.' },
  { catName: 'Kinh tế Hợp tác', name: 'Quản trị Hợp tác xã', code: 'KTHT_QTHTX', slug: 'quan-tri-hop-tac-xa', iconCode: 'TeamOutlined', description: 'Mô hình quản lý dân chủ và phân phối lợi ích trong kinh tế tập thể.' },
  { catName: 'Kinh tế Hợp tác', name: 'Kế toán Hợp tác xã', code: 'KTHT_KTHTX', slug: 'ke-toan-hop-tac-xa', iconCode: 'CalculatorOutlined', description: 'Chế độ kế toán đặc thù dành cho các mô hình HTX nông nghiệp và dịch vụ.' },
  { catName: 'Kinh tế Hợp tác', name: 'Chuỗi giá trị Nông sản', code: 'KTHT_CGTNS', slug: 'chuoi-gia-tri-nong-san', iconCode: 'GlobalOutlined', description: 'Phát triển liên kết từ sản xuất đến tiêu thụ bền vững cho thành viên HTX.' },
  { catName: 'Kinh tế Hợp tác', name: 'Tín dụng Nội bộ HTX', code: 'KTHT_TDNBH', slug: 'tin-dung-noi-bo-htx', iconCode: 'DollarOutlined', description: 'Quy trình huy động và cho vay tương hỗ trong phạm vi hợp tác xã.' },
  { catName: 'Kinh tế Hợp tác', name: 'Chuyển đổi số trong HTX', code: 'KTHT_CDSTH', slug: 'chuyen-doi-so-trong-htx', iconCode: 'LaptopOutlined', description: 'Ứng dụng công nghệ vào quản lý sản xuất và truy xuất nguồn gốc nông sản.' },
  { catName: 'Kinh tế Hợp tác', name: 'Chứng nhận chất lượng (VietGAP/Organic)', code: 'KTHT_CNCLVO', slug: 'chung-nhan-chat-luong-vietgaporganic', iconCode: 'SafetyCertificateOutlined', description: 'Các tiêu chuẩn sản xuất nông nghiệp sạch để nâng cao giá trị sản phẩm.' },
  { catName: 'Kinh tế Hợp tác', name: 'Marketing Nông sản', code: 'KTHT_MNS', slug: 'marketing-nong-san', iconCode: 'SoundOutlined', description: 'Xây dựng thương hiệu OCOP và tìm kiếm thị trường đầu ra cho HTX.' },
  { catName: 'Kinh tế Hợp tác', name: 'Hợp tác xã Kiểu mới', code: 'KTHT_HTXKM', slug: 'hop-tac-xa-kieu-moi', iconCode: 'RocketOutlined', description: 'Các mô hình HTX thành công trên thế giới và bài học vận dụng tại Việt Nam.' },
  { catName: 'Kinh tế Hợp tác', name: 'Quản trị rủi ro nông nghiệp', code: 'KTHT_QTRRNN', slug: 'quan-tri-rui-ro-nong-nghiep', iconCode: 'AlertOutlined', description: 'Bảo hiểm nông nghiệp và các phương án ứng phó biến đổi khí hậu.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Ngữ pháp Tiếng Anh căn bản', code: 'NNCC_NPTACB', slug: 'ngu-phap-tieng-anh-can-ban', iconCode: 'BookOutlined', description: 'Hệ thống các thì, cấu trúc câu và từ loại trong Tiếng Anh.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Tiếng Anh Giao tiếp Công sở', code: 'NNCC_TAGTCS', slug: 'tieng-anh-giao-tiep-cong-so', iconCode: 'CommentOutlined', description: 'Sử dụng ngoại ngữ trong hội họp, viết email và đàm phán với đối tác.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Luyện thi TOEIC (Listening/Reading)', code: 'NNCC_LTTLR', slug: 'luyen-thi-toeic-listeningreading', iconCode: 'TrophyOutlined', description: 'Kỹ thuật giải đề và từ vựng chuyên ngành kinh tế, thương mại.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Luyện thi IELTS (Academic)', code: 'NNCC_LTIA', slug: 'luyen-thi-ielts-academic', iconCode: 'TrophyOutlined', description: 'Kỹ năng viết luận và phân tích biểu đồ cho mục đích học thuật.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Tiếng Trung giao tiếp (HSK)', code: 'NNCC_TTGTH', slug: 'tieng-trung-giao-tiep-hsk', iconCode: 'TranslationOutlined', description: 'Hệ thống hán tự cơ bản và kỹ năng nghe nói theo cấp độ HSK.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Tiếng Nhật cơ bản (JLPT)', code: 'NNCC_TNCBJ', slug: 'tieng-nhat-co-ban-jlpt', iconCode: 'TranslationOutlined', description: 'Bảng chữ cái, từ vựng và cấu trúc ngữ pháp sơ cấp N5-N4.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Biên - Phiên dịch chuyên ngành', code: 'NNCC_BPDCN', slug: 'bien-phien-dich-chuyen-nganh', iconCode: 'TranslationOutlined', description: 'Kỹ thuật chuyển ngữ văn bản tài chính, pháp luật và kỹ thuật.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Phát âm chuẩn (Pronunciation)', code: 'NNCC_PACP', slug: 'phat-am-chuan-pronunciation', iconCode: 'SoundOutlined', description: 'Quy tắc nhấn trọng âm, nối âm và ngữ điệu trong giao tiếp.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Từ vựng chuyên ngành IT', code: 'NNCC_TVCNI', slug: 'tu-vung-chuyen-nganh-it', iconCode: 'CodeOutlined', description: 'Hệ thống thuật ngữ tiếng Anh dành riêng cho lập trình viên và kỹ sư hệ thống.' },
  { catName: 'Ngoại ngữ & Chứng chỉ Quốc tế', name: 'Tiếng Hàn giao tiếp (TOPIK)', code: 'NNCC_THGTT', slug: 'tieng-han-giao-tiep-topik', iconCode: 'TranslationOutlined', description: 'Cấu trúc câu và từ vựng phục vụ đời sống và làm việc tại Hàn Quốc.' },
  { catName: 'Pháp luật & Công chức', name: 'Hiến pháp & Hệ thống Chính trị', code: 'PLCC_HPHTCT', slug: 'hien-phap-he-thong-chinh-tri', iconCode: 'FileProtectOutlined', description: 'Kiến thức về bộ máy nhà nước, quyền và nghĩa vụ của công dân.' },
  { catName: 'Pháp luật & Công chức', name: 'Luật Cán bộ, Công chức', code: 'PLCC_LCBCC', slug: 'luat-can-bo-cong-chuc', iconCode: 'IdcardOutlined', description: 'Quy định về tuyển dụng, sử dụng, quản lý và kỷ luật công chức.' },
  { catName: 'Pháp luật & Công chức', name: 'Luật Ban hành Văn bản QPPL', code: 'PLCC_LBHVBQ', slug: 'luat-ban-hanh-van-ban-qppl', iconCode: 'FileTextOutlined', description: 'Quy trình soạn thảo và thẩm định các văn bản quy phạm pháp luật.' },
  { catName: 'Pháp luật & Công chức', name: 'Cải cách Hành chính', code: 'PLCC_CCHC', slug: 'cai-cach-hanh-chinh', iconCode: 'RocketOutlined', description: 'Các nội dung về chuyển đổi số chính phủ và hiện đại hóa nền hành chính.' },
  { catName: 'Pháp luật & Công chức', name: 'Luật Phòng chống Tham nhũng', code: 'PLCC_LPCTN', slug: 'luat-phong-chong-tham-nhung', iconCode: 'SafetyCertificateOutlined', description: 'Các biện pháp phòng ngừa và xử lý hành vi vi phạm trong quản lý công.' },
  { catName: 'Pháp luật & Công chức', name: 'Kỹ năng Soạn thảo Văn bản', code: 'PLCC_KNSTVB', slug: 'ky-nang-soan-thao-van-ban', iconCode: 'EditOutlined', description: 'Quy tắc về thể thức và kỹ thuật trình bày văn bản hành chính nhà nước.' },
  { catName: 'Pháp luật & Công chức', name: 'Lý luận chung về Nhà nước & Pháp luật', code: 'PLCC_LLCVNNP', slug: 'ly-luan-chung-ve-nha-nuoc-phap-luat', iconCode: 'BookOutlined', description: 'Nguồn gốc, bản chất và vai trò của pháp luật trong đời sống xã hội.' },
  { catName: 'Pháp luật & Công chức', name: 'Luật Dân sự & Hình sự', code: 'PLCC_LDSHS', slug: 'luat-dan-su-hinh-su', iconCode: 'FileProtectOutlined', description: 'Các quy định cơ bản về hợp đồng, thừa kế và trách nhiệm hình sự.' },
  { catName: 'Pháp luật & Công chức', name: 'Kiến thức chung về Kinh tế - Xã hội', code: 'PLCC_KTCVKTX', slug: 'kien-thuc-chung-ve-kinh-te-xa-hoi', iconCode: 'GlobalOutlined', description: 'Các chủ trương, đường lối phát triển kinh tế của Đảng và Nhà nước.' },
  { catName: 'Pháp luật & Công chức', name: 'Tin học Văn phòng (MOS/IC3)', code: 'PLCC_THVPMI', slug: 'tin-hoc-van-phong-mosic3', iconCode: 'LaptopOutlined', description: 'Kỹ năng sử dụng Word, Excel, PowerPoint theo chuẩn công chức.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Ôn thi vào 10 môn Toán', code: 'GDPT_OTV1MT', slug: 'on-thi-vao-10-mon-toan', iconCode: 'CalculatorOutlined', description: 'Tổng hợp các chuyên đề Đại số và Hình học thi vào lớp 10 THPT.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Ôn thi vào 10 môn Ngữ Văn', code: 'GDPT_OTV1MNV', slug: 'on-thi-vao-10-mon-ngu-van', iconCode: 'ReadOutlined', description: 'Phân tích tác phẩm văn học, nghị luận xã hội và đọc hiểu văn bản.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Ôn thi vào 10 môn Tiếng Anh', code: 'GDPT_OTV1MTA', slug: 'on-thi-vao-10-mon-tieng-anh', iconCode: 'TranslationOutlined', description: 'Hệ thống ngữ pháp, từ vựng và cấu trúc đề thi vào lớp 10 cơ bản và chuyên.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Tốt nghiệp THPT môn Toán', code: 'GDPT_TNTMT', slug: 'tot-nghiep-thpt-mon-toan', iconCode: 'CalculatorOutlined', description: 'Luyện đề trắc nghiệm Toán học lớp 12 theo cấu trúc của Bộ GD&ĐT.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Tốt nghiệp THPT môn Ngữ Văn', code: 'GDPT_TNTMNV', slug: 'tot-nghiep-thpt-mon-ngu-van', iconCode: 'ReadOutlined', description: 'Kỹ năng làm bài thi tự luận, phân tích thơ, truyện ngắn và nghị luận.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Tốt nghiệp THPT môn Tiếng Anh', code: 'GDPT_TNTMTA', slug: 'tot-nghiep-thpt-mon-tieng-anh', iconCode: 'TranslationOutlined', description: 'Luyện giải các dạng bài đọc hiểu, trắc nghiệm ngữ pháp và từ vựng thi THPT.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Tổ hợp Khoa học Tự nhiên', code: 'GDPT_THKHTN', slug: 'to-hop-khoa-hoc-tu-nhien', iconCode: 'ExperimentOutlined', description: 'Bộ đề thi và lý thuyết tổng hợp 3 môn: Vật Lý, Hóa Học, Sinh Học.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Tổ hợp Khoa học Xã hội', code: 'GDPT_THKHXH', slug: 'to-hop-khoa-hoc-xa-hoi', iconCode: 'GlobalOutlined', description: 'Bộ đề thi và lý thuyết tổng hợp 3 môn: Lịch Sử, Địa Lý, GDCD.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Đánh giá năng lực (HSA - ĐHQGHN)', code: 'GDPT_DGNLHD', slug: 'danh-gia-nang-luc-hsa-dhqghn', iconCode: 'TrophyOutlined', description: 'Bộ đề luyện thi ĐGNL của ĐHQG Hà Nội với các phần tư duy định lượng, định tính.' },
  { catName: 'Giáo dục Phổ thông (K-12)', name: 'Đánh giá năng lực (APT - ĐHQG TP.HCM)', code: 'GDPT_DGNLADT', slug: 'danh-gia-nang-luc-apt-dhqg-tphcm', iconCode: 'TrophyOutlined', description: 'Luyện giải cấu trúc đề thi ĐGNL của ĐHQG TP.HCM bao gồm tiếng Việt, Anh, logic.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Kỹ năng Thuyết trình', code: 'KNMN_KNTT', slug: 'ky-nang-thuyet-trinh', iconCode: 'SoundOutlined', description: 'Cách thức chuẩn bị nội dung, kiểm soát ngôn ngữ cơ thể và nói trước đám đông.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Tư duy Phản biện (Critical Thinking)', code: 'KNMN_TDPBCT', slug: 'tu-duy-phan-bien-critical-thinking', iconCode: 'BulbOutlined', description: 'Cách tiếp nhận thông tin đa chiều, phân tích lập luận và tránh bẫy ngụy biện.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Quản lý Thời gian', code: 'KNMN_QLTG', slug: 'quan-ly-thoi-gian', iconCode: 'FormOutlined', description: 'Các ma trận quản lý thời gian (Eisenhower), kỹ thuật Pomodoro và chống trì hoãn.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Kỹ năng Giao tiếp ứng xử', code: 'KNMN_KNGTUX', slug: 'ky-nang-giao-tiep-ung-xu', iconCode: 'CommentOutlined', description: 'Nghệ thuật lắng nghe tích cực, phản hồi và xây dựng mối quan hệ trong công việc.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Trí tuệ Cảm xúc (EQ)', code: 'KNMN_TTCXE', slug: 'tri-tue-cam-xuc-eq', iconCode: 'HeartOutlined', description: 'Nhận thức cảm xúc bản thân, kiểm soát sự tức giận và thấu cảm với người khác.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Kỹ năng Làm việc nhóm', code: 'KNMN_KNLVN', slug: 'ky-nang-lam-viec-nhom', iconCode: 'TeamOutlined', description: 'Cách phân chia công việc, hợp tác và giải quyết mâu thuẫn trong môi trường nhóm.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Thiết kế cơ bản (Canva/PTS)', code: 'KNMN_TKCBCP', slug: 'thiet-ke-co-ban-canvapts', iconCode: 'AppstoreOutlined', description: 'Nguyên lý thiết kế hình ảnh, tư duy màu sắc và bố cục cho người không chuyên.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Kỹ năng Viết (Copywriting)', code: 'KNMN_KNVC', slug: 'ky-nang-viet-copywriting', iconCode: 'EditOutlined', description: 'Cách viết email chuyên nghiệp, viết bài PR và diễn đạt ý tưởng qua câu chữ.' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Sáng tạo & Đổi mới', code: 'KNMN_STDM', slug: 'sang-tao-doi-moi', iconCode: 'FireOutlined', description: 'Phương pháp kích thích tư duy sáng tạo (Mindmap, 6 chiếc nón tư duy).' },
  { catName: 'Kỹ năng mềm & Năng khiếu', name: 'Kỹ năng Phỏng vấn & Xin việc', code: 'KNMN_KNPVXV', slug: 'ky-nang-phong-van-xin-viec', iconCode: 'IdcardOutlined', description: 'Cách viết CV ấn tượng và nghệ thuật trả lời phỏng vấn chinh phục nhà tuyển dụng.' }
];

// ── Main ───────────────────────────────────────────────────────────────────

async function main() {
  console.log('\n=== Seed Catalog bắt đầu ===');
  console.log(`Danh mục: ${CATEGORIES.length}, Chủ đề: ${TOPICS.length}`);

  // ── 1. Upsert Categories ──────────────────────────────────────────────
  const catIdByName = {};
  let catCreated = 0, catUpdated = 0;

  for (const cat of CATEGORIES) {
    const existing = await prisma.category.findFirst({ where: { name: cat.name } });
    if (existing) {
      catIdByName[cat.name] = existing.id;
      catUpdated++;
    } else {
      // Category.slug giờ là NOT NULL → auto-generate từ name (xem migration
      // 20260518_category_slug). Tránh collision bằng -2, -3, …
      const slug = await ensureUniqueCategorySlug(cat.name);
      const created = await prisma.category.create({ data: { name: cat.name, slug } });
      catIdByName[cat.name] = created.id;
      catCreated++;
      console.log(`  [+] Danh mục mới: ${cat.name} (slug=${slug})`);
    }
  }
  console.log(`\nDanh mục: +${catCreated} mới, ${catUpdated} đã tồn tại`);

  // ── 2. Upsert Topics ──────────────────────────────────────────────────
  let topicCreated = 0, topicUpdated = 0;

  for (const topic of TOPICS) {
    const categoryId = catIdByName[topic.catName];
    if (!categoryId) {
      console.error(`  [!] Không tìm thấy danh mục: ${topic.catName}`);
      continue;
    }

    // Resolve slug conflict: nếu slug đã bị topic khác chiếm → thêm suffix
    let slug = topic.slug;
    const slugConflict = await prisma.topic.findFirst({
      where: { slug, NOT: { code: topic.code } }
    });
    if (slugConflict) {
      slug = `${topic.slug}-${topic.code.toLowerCase()}`;
      console.warn(`  [~] Slug conflict "${topic.slug}" → "${slug}"`);
    }

    await prisma.topic.upsert({
      where: { code: topic.code },
      create: {
        categoryId,
        code:        topic.code,
        name:        topic.name,
        slug,
        description: topic.description || null,
        iconCode:    topic.iconCode    || null,
        status:      'ACTIVE',
        followerCount: 0,
      },
      update: {
        categoryId,
        name:        topic.name,
        slug,
        description: topic.description || null,
        iconCode:    topic.iconCode    || null,
        // giữ nguyên: status, followerCount
      },
    });

    // Count created vs updated (check nếu cần)
    topicCreated++;
  }

  // Re-count actual created vs existed
  const totalTopics = await prisma.topic.count();
  console.log(`Chủ đề: ${totalTopics} trong DB (đã upsert ${TOPICS.length})`);

  // ── 3. Summary ────────────────────────────────────────────────────────
  const totalCats = await prisma.category.count();
  console.log('\n=== Kết quả ===');
  console.log(`  Categories: ${totalCats}`);
  console.log(`  Topics:     ${totalTopics}`);
  console.log('=== Seed Catalog hoàn thành ===\n');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

