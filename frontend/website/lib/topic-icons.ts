/**
 * Catalog icon cho Topic — admin chọn 1 trong các icon dưới đây làm ảnh
 * đại diện inline (không cần upload).
 *
 * Mỗi entry có:
 *   - code: tên export trong @ant-design/icons (lưu DB ở Topic.iconCode)
 *   - label: gợi ý mô tả tiếng Việt (hiển thị tooltip trong picker)
 *   - keywords: từ khoá search trong picker
 *
 * Quy tắc duy trì:
 *   - Thêm icon mới: append vào cuối, chọn icon thật sự có trong @ant-design/icons.
 *   - KHÔNG xoá entry nếu đang có topic dùng (DB lưu code trực tiếp).
 *   - Đổi `label` / `keywords` bất kỳ lúc nào — không ảnh hưởng DB.
 */

export type TopicIconEntry = {
  code: string;
  label: string;
  keywords: string[];
};

export const TOPIC_ICONS: TopicIconEntry[] = [
  // ── Học tập / Sách ─────────────────────────────────────────────────
  { code: 'BookOutlined', label: 'Sách / Học liệu', keywords: ['sach', 'book', 'hoc', 'tai lieu'] },
  { code: 'ReadOutlined', label: 'Đọc hiểu', keywords: ['doc', 'read', 'reading'] },
  { code: 'EditOutlined', label: 'Viết / Bài tập', keywords: ['viet', 'write', 'bai tap'] },
  { code: 'FileTextOutlined', label: 'Văn bản / Tài liệu', keywords: ['van ban', 'document', 'tai lieu'] },
  { code: 'FormOutlined', label: 'Bài kiểm tra', keywords: ['kiem tra', 'form', 'bai thi'] },
  { code: 'AuditOutlined', label: 'Đánh giá', keywords: ['danh gia', 'audit', 'review'] },

  // ── Khoa học ───────────────────────────────────────────────────────
  { code: 'ExperimentOutlined', label: 'Thí nghiệm / Khoa học', keywords: ['khoa hoc', 'experiment', 'thi nghiem', 'hoa hoc'] },
  { code: 'CalculatorOutlined', label: 'Toán học', keywords: ['toan', 'math', 'tinh toan'] },
  { code: 'BulbOutlined', label: 'Ý tưởng / Lý thuyết', keywords: ['y tuong', 'idea', 'ly thuyet'] },
  { code: 'RocketOutlined', label: 'Vật lý / Khám phá', keywords: ['vat ly', 'physics', 'rocket'] },

  // ── Công nghệ ──────────────────────────────────────────────────────
  { code: 'CodeOutlined', label: 'Lập trình', keywords: ['code', 'lap trinh', 'programming'] },
  { code: 'LaptopOutlined', label: 'Tin học', keywords: ['tin hoc', 'computer', 'laptop'] },
  { code: 'CloudOutlined', label: 'Cloud / Dịch vụ', keywords: ['cloud', 'dich vu', 'mang'] },
  { code: 'ApiOutlined', label: 'API / Tích hợp', keywords: ['api', 'tich hop'] },
  { code: 'DatabaseOutlined', label: 'Cơ sở dữ liệu', keywords: ['database', 'csdl', 'data'] },
  { code: 'BugOutlined', label: 'Bảo mật / Lỗi', keywords: ['bao mat', 'security', 'bug'] },
  { code: 'SafetyCertificateOutlined', label: 'An toàn thông tin', keywords: ['an toan', 'security', 'attt'] },
  { code: 'WifiOutlined', label: 'Mạng / Kết nối', keywords: ['mang', 'network', 'wifi'] },

  // ── Kinh tế / Tài chính ────────────────────────────────────────────
  { code: 'BankOutlined', label: 'Ngân hàng / Tài chính', keywords: ['ngan hang', 'bank', 'tai chinh'] },
  { code: 'DollarOutlined', label: 'Tiền tệ', keywords: ['tien', 'money', 'dollar'] },
  { code: 'LineChartOutlined', label: 'Phân tích / Biểu đồ', keywords: ['bieu do', 'chart', 'phan tich'] },
  { code: 'ShoppingCartOutlined', label: 'Thương mại', keywords: ['thuong mai', 'shopping', 'mua ban'] },
  { code: 'GoldOutlined', label: 'Đầu tư', keywords: ['dau tu', 'gold', 'investment'] },

  // ── Bảo hiểm / Pháp lý ─────────────────────────────────────────────
  { code: 'InsuranceOutlined', label: 'Bảo hiểm', keywords: ['bao hiem', 'insurance'] },
  { code: 'FileProtectOutlined', label: 'Hợp đồng / Điều khoản', keywords: ['hop dong', 'contract', 'protect'] },
  { code: 'SolutionOutlined', label: 'Quy trình / Nghiệp vụ', keywords: ['quy trinh', 'solution', 'nghiep vu'] },
  { code: 'IdcardOutlined', label: 'Hồ sơ / Khách hàng', keywords: ['ho so', 'khach hang', 'id'] },

  // ── Y tế / Sức khoẻ ────────────────────────────────────────────────
  { code: 'MedicineBoxOutlined', label: 'Y tế', keywords: ['y te', 'medicine', 'suc khoe'] },
  { code: 'HeartOutlined', label: 'Sức khoẻ', keywords: ['suc khoe', 'health', 'heart'] },

  // ── Ngôn ngữ ───────────────────────────────────────────────────────
  { code: 'GlobalOutlined', label: 'Ngoại ngữ / Toàn cầu', keywords: ['ngoai ngu', 'global', 'tieng anh'] },
  { code: 'TranslationOutlined', label: 'Ngôn ngữ', keywords: ['ngon ngu', 'translation', 'language'] },
  { code: 'SoundOutlined', label: 'Nghe / Phát âm', keywords: ['nghe', 'sound', 'phat am'] },

  // ── Kỹ năng mềm ────────────────────────────────────────────────────
  { code: 'TeamOutlined', label: 'Làm việc nhóm', keywords: ['team', 'nhom', 'lam viec nhom'] },
  { code: 'CrownOutlined', label: 'Lãnh đạo', keywords: ['lanh dao', 'leadership', 'crown'] },
  { code: 'CommentOutlined', label: 'Giao tiếp', keywords: ['giao tiep', 'communication', 'noi'] },
  { code: 'TrophyOutlined', label: 'Thành tích', keywords: ['thanh tich', 'trophy', 'cup'] },

  // ── An toàn / Quân sự ──────────────────────────────────────────────
  { code: 'CarOutlined', label: 'An toàn giao thông', keywords: ['atgt', 'giao thong', 'xe'] },
  { code: 'FireOutlined', label: 'PCCC / Cứu hộ', keywords: ['pccc', 'fire', 'cuu ho'] },
  { code: 'AlertOutlined', label: 'Cảnh báo / An toàn', keywords: ['canh bao', 'alert', 'an toan'] },

  // ── Khác ───────────────────────────────────────────────────────────
  { code: 'AppstoreOutlined', label: 'Tổng hợp / Ứng dụng', keywords: ['tong hop', 'app', 'ung dung'] },
  { code: 'StarOutlined', label: 'Nổi bật', keywords: ['noi bat', 'star', 'featured'] },
  { code: 'TagOutlined', label: 'Phân loại', keywords: ['phan loai', 'tag', 'nhan'] },
];

export const TOPIC_ICONS_BY_CODE: ReadonlyMap<string, TopicIconEntry> = new Map(
  TOPIC_ICONS.map((e) => [e.code, e]),
);
