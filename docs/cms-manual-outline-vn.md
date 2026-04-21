# Hướng dẫn CMS (Quản trị) — sQUIZ SFB (Tiếng Việt)

Mục tiêu: tài liệu dành cho Giáo viên / Quản trị viên sử dụng giao diện CMS để quản lý danh mục, chủ đề, tag, câu hỏi, import ngân hàng, tạo đề thi và xuất bản.

---

## Mục lục (tóm tắt)

1. Giới thiệu & quyền truy cập
2. Đăng nhập & phân quyền
3. Bảng điều khiển (Dashboard) — tổng quan
4. Quản lý Danh mục / Chủ đề / Tag
5. Quản lý Câu hỏi (CRUD) + Phiên bản / Snapshot
6. Thư viện Media (upload, folder, link MinIO)
7. Import Jobs (Word/Excel) — quy trình và theo dõi
8. Tạo Đề thi & Cấu hình phần/nhóm câu hỏi
9. Xuất bản đề & phân quyền làm bài theo đơn vị
10. Giám sát lượt làm & chấm thi (manual grading)
11. Cấu hình hệ thống & backup
12. Mẹo vận hành & FAQ

---

## Luồng chính (Flow) — mô tả ngắn

1. Đăng nhập (ADMIN/TEACHER)
2. Chuẩn bị nguồn câu hỏi: tạo thủ công hoặc import
3. Quản lý media (upload file ảnh/đề) nếu cần
4. Tạo đề → thêm phần → rút câu hoặc chọn câu trực tiếp
5. Đặt quyền & thời gian → Xuất bản
6. Học viên truy cập → làm bài → nộp
7. Giáo viên chấm (nếu có câu tự luận) → công bố kết quả

---

## Chi tiết hướng dẫn CMS

### 1. Đăng nhập & Bảng điều khiển

- Truy cập URL CMS (mặc định `http://localhost:3001` hoặc địa chỉ do đơn vị cung cấp).
- Đăng nhập bằng tài khoản quản trị/giáo viên.
- Sau khi đăng nhập, Dashboard hiển thị:
	- Thống kê nhanh: số câu hỏi, số đề đã publish, lượt làm gần nhất.
	- Trạng thái hệ thống: API health, queue jobs, import jobs đang chạy.
	- Các tác vụ nhanh: Tạo câu hỏi mới, Bắt đầu import, Tạo đề nhanh.

### 2. Quản lý Danh mục / Chủ đề / Tag

- Vị trí: `Dashboard` → `Categories` / `Topics` / `Tags`.
- Tạo mới: nhấn `Thêm` hoặc `Create` → nhập tên và mô tả (nếu cần) → Lưu.
- Sửa/Xóa: chọn item → `Edit` hoặc `Delete` (xóa có thể có ràng buộc nếu đã có câu hỏi liên quan).
- Lưu ý: khi xóa một danh mục/chủ đề có câu hỏi liên quan, hệ thống có thể yêu cầu chuyển câu hỏi sang chủ đề khác hoặc từ chối xóa.

### 3. Quản lý Câu hỏi (CRUD) & Phiên bản

- Vị trí: `Dashboard` → `Questions`.
- Tạo câu hỏi mới:
	- Nhấn `Tạo câu hỏi` hoặc `Create Question`.
	- Chọn `Loại câu hỏi` (Trắc nghiệm 1 đáp, Trắc nghiệm nhiều đáp, Tự luận, Nộp file, ...).
	- Nhập `Nội dung câu hỏi`, `Đáp án` (nếu có), `Độ khó`, `Chủ đề` và `Tags`.
	- Thêm `Media` (ảnh, file) nếu cần.
	- Lưu hoặc Lưu nháp.
- Chỉnh sửa câu hỏi:
	- Chọn câu hỏi → `Edit` → sửa các trường → Lưu.
	- Hệ thống lưu lịch sử/snapshot (nếu bật): cho phép xem phiên bản trước.
- Xóa câu hỏi:
	- Chọn `Delete` → xác nhận. Lưu ý: nếu câu đang được sử dụng trong đề đã publish, có thể không cho xóa trực tiếp.

### 4. Thư viện Media

- Vị trí: `Dashboard` → `Media`.
- Upload file:
	- Kéo thả hoặc chọn file để tải lên (hỗ trợ ảnh, PDF, zip... theo cấu hình).
	- Tạo Folder để tổ chức file (tuỳ chọn).
- Liên kết Media trong câu hỏi:
	- Khi soạn câu hỏi, dùng chức năng `Insert media` để chèn URL hoặc chọn file từ Media Library.
	- Hệ thống dùng MinIO/S3 để lưu trữ; quản trị có thể cấu hình private/public access.

### Mẹo

- Dùng `Lưu nháp` khi soạn câu dài.
- Chuẩn hóa tags và topic để dễ lọc khi tạo đề.

### 5. Import Jobs (Nhập ngân hàng câu hỏi)

- Vị trí: `Dashboard` → `Import Jobs` hoặc `Tools` → `Import`.
- Hỗ trợ: Word/Excel (docx/xlsx/csv) theo mẫu do hệ thống cung cấp.

Quy trình nhập:
1. Tải tệp mẫu (nếu có) hoặc dùng template do hệ thống cung cấp.
2. Vào `Import` → chọn file → chọn `Chủ đề/Category` đích và `Tag` mặc định (tuỳ chọn).
3. Nhấn `Upload` → job sẽ được đưa vào hàng đợi (background job).
4. Theo dõi trạng thái job trong `Import Jobs` (Pending → Processing → Completed/Failed).

Theo dõi & xử lý lỗi:
- Mỗi job có `Result` hiển thị số bản ghi thành công, số bản ghi bị lỗi, và báo cáo lỗi (vị trí hàng, thông báo lỗi như thiếu trường, định dạng sai).
- Nếu có lỗi: sửa file theo báo cáo và upload lại, hoặc chỉnh tay những câu lỗi trong `Questions` sau import một phần.

Lưu ý vận hành:
- File lớn có thể mất thời gian; theo dõi logs/queue nếu job bị treo.
- Import tạo các bản ghi `SEED:` nếu dùng seed idempotent; import không nên lặp lại cùng file nhiều lần nếu không muốn tạo duplicate.

### 6. Tạo Đề thi & Xuất bản

- Vị trí: `Dashboard` → `Exams` → `Create Exam`.
- Các bước chính:
 1. Tạo đề mới: nhập `Tiêu đề`, `Mô tả`, `Thời lượng`, `Số lần làm cho phép`.
 2. Thêm `Section` (Phần): mỗi đề có một hoặc nhiều phần; phần có thể có `time limit` riêng và `max score`.
 3. Thêm câu hỏi vào phần:
	 - Chọn câu cụ thể từ ngân hàng (`Add existing question`).
	 - Hoặc tạo `Slot` từ `Question Group` (pool): tạo nhóm câu và cấu hình `pick_count` (số câu rút ngẫu nhiên cho slot đó).
 4. Cấu hình điểm cho từng câu/slot, có thể sử dụng `snapshot` (ghi lại nội dung câu tại thời điểm gắn đề).
 5. Cấu hình quyền/đối tượng được phép làm: chọn `Departments` (nếu muốn giới hạn theo đơn vị).
 6. Thiết lập `Available from` / `Available until` (ngày mở/đóng đề).
 7. Lưu nháp hoặc `Publish` để mở cho học viên.

Gợi ý ma trận đề (Matrix):
- Nếu muốn tạo đề dựa trên ma trận (ví dụ: 5 câu dễ, 3 trung bình, 2 khó), dùng `matrix_config` hoặc tạo nhiều `Question Groups` theo độ khó và set `pick_count` tương ứng.

Kiểm tra trước khi publish:
- Sử dụng `Preview` để xem bố cục đề (số câu ở từng phần, tổng điểm, thời gian).
- Kiểm tra quyền truy cập bằng 1 tài khoản test thuộc `Department` được cấp quyền.

### 7. Giám sát lượt làm & Chấm thi

- Vị trí: `Dashboard` → `Exam Attempts` / `Submissions`.
- Màn hình giám sát:
	- Danh sách lượt làm: trạng thái (In Progress, Submitted, Graded), điểm hiện tại, thời gian bắt đầu/kết thúc.
	- Bộ lọc: theo đề, người làm, phòng ban, trạng thái.

Quy trình chấm tay:
1. Chọn lượt làm cần chấm (có câu tự luận hoặc flagged).
2. Mở `Attempt Details`: xem câu trả lời, file nộp, snapshot nội dung câu.
3. Nhập điểm cho từng câu tự luận và ghi `Teacher Comment` (nếu cần).
4. Lưu điểm cho lượt làm; hệ thống cập nhật tổng điểm và đổi trạng thái thành `Graded`.

Xuất báo cáo & thống kê:
- Export CSV/Excel cho đề hoặc phạm vi ngày: bao gồm user, total_score, status, thời gian.
- Thống kê theo phòng ban / chủ đề: số lượt làm, điểm trung bình, tỉ lệ đạt.

Gợi ý vận hành:
- Khi có nhiều lượt cần chấm tay, phân nhiệm vụ (assign) cho từng giám khảo để tránh chồng chéo.
- Dùng filter `Need review` hoặc `Submitted` để tìm các lượt cần ưu tiên chấm.

