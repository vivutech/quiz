# Hướng dẫn sử dụng sQUIZ SFB — Hướng dẫn dành cho người dùng (Tiếng Việt)

> ⚠️ **Tài liệu này là bản tóm tắt cũ.** Bộ tài liệu chi tiết, được cập
> nhật theo mọi module mới (Hồ sơ mạng xã hội, Cuộc thi tab/detail,
> BXH 3 phạm vi, Đề đã lưu, Kết quả học tập, Preview mode cho giáo
> viên…) đã được đưa sang **[docs/user-guide/](user-guide/README.md)**.
>
> Hãy mở [user-guide/README.md](user-guide/README.md) để chọn vai trò
> (Học viên / Giáo viên) và đọc đúng tài liệu phù hợp.

Mục tiêu: tài liệu ngắn gọn cho Học viên (người làm bài) mô tả cách truy cập, làm bài, nộp bài và xem kết quả. Phần hướng dẫn dành cho Giáo viên/Quản trị viên tách riêng trong CMS.

---

## Mục lục

- [Tổng quan](#tổng-quan)
- [Bắt đầu nhanh (Học viên)](#bắt-đầu-nhanh-học-viên)
- [Duyệt & tìm kiếm đề thi](#duyệt--tìm-kiếm-đề-thi)
- [Tham gia làm bài — quy trình chi tiết](#tham-gia-làm-bài---quy-trình-chi-tiết)
- [Các loại câu hỏi & cách trả lời](#các-loại-câu-hỏi--cách-trả-loi)
- [Nộp bài và xem kết quả](#nộp-bài-và-xem-kết-quả)
- [Hồ sơ cá nhân & lịch sử làm bài](#hồ-sơ-cá-nhân--lịch-sử-làm-bài)
- [Câu hỏi thường gặp (FAQ)](#câu-hoi-thường-gặp-faq)
- [Hỗ trợ kỹ thuật / Liên hệ](#hỗ-trợ-kỹ-thuật--liên-hệ)

## Luồng chính (Flow) — mô tả ngắn

Luồng sử dụng chính cho Học viên (tóm tắt):

1. Truy cập & Đăng nhập — Mở website, chọn `Vào ôn luyện` và đăng nhập bằng tài khoản học viên.
2. Duyệt & Tìm đề — Dùng ô tìm nhanh và bộ lọc để chọn đề phù hợp.
3. Bắt đầu làm bài — Nhấn `Làm bài` để tạo lượt thi; hệ thống chuyển thẳng sang màn hình làm bài.
4. Làm bài — Trả lời câu, có thể `Lưu nháp`; hệ thống autosave; tại câu tự luận có thể đính kèm file; dùng `Mục lục` để điều hướng.
5. Nộp bài — Nhấn `Nộp bài` để gửi; nếu hết giờ hệ thống sẽ tự động nộp.
6. Xem kết quả & ôn lại — Xem điểm, đáp án đúng và nhận xét từng câu; dùng `Lịch sử` để ôn luyện các lượt đã làm.

---

## Tổng quan

sQUIZ SFB là hệ thống thi/đề thi trực tuyến: bạn (học viên) sẽ đăng nhập, chọn đề thi mà đơn vị cung cấp, làm bài theo thời gian/điều kiện, rồi xem điểm và phản hồi. Hệ thống hỗ trợ các loại câu hỏi đa dạng (trắc nghiệm, tự luận, nộp file...). Một số đề có giới hạn theo phòng/đơn vị — nếu không thấy đề, liên hệ quản trị.

---

## Bắt đầu nhanh (Học viên)

1. Truy cập hệ thống
   - Mở đường dẫn do nhà trường/đơn vị cung cấp (ví dụ: https://quiz.your-domain.edu). Nếu bạn chạy nội bộ, URL mặc định khi phát triển là `http://localhost:3002`.

2. Đăng nhập
   - Chọn "Đăng nhập" → nhập email và mật khẩu.
   - Nếu không có tài khoản: liên hệ quản trị của đơn vị để được cấp.
   - Nếu quên mật khẩu: dùng chức năng "Quên mật khẩu" (nếu có) hoặc liên hệ quản trị.
   - Nút đăng nhập trên giao diện website có nhãn `Vào ôn luyện` (thay vì "Đăng nhập"), và có nút `Trang chủ` ở góc trên để quay lại landing.
   - Sau khi đăng nhập, góc trên bên phải hiển thị tên tài khoản, vai trò (ví dụ: `Học viên`) và menu người dùng có mục `Đăng xuất`.

3. Tìm đề thi
   - Vào mục "Đề thi" hoặc "Exams" trên thanh điều hướng.
   - Dùng bộ lọc (Danh mục, Chủ đề, Từ khóa) để thu hẹp danh sách.
   - Danh sách đề có ô tìm nhanh (placeholder "Tìm theo tên đề…") và mỗi đề có nút "Làm bài" để bắt đầu.

4. Xem thông tin đề
   - Trước khi bắt đầu, đọc: tên đề, mô tả, thời lượng (ví dụ: 60 phút), số lần làm cho phép, ngày mở/đóng, và các yêu cầu (ví dụ: có phần nộp file).

5. Bắt đầu làm bài
   - Nhấn "Làm bài" trên mục danh sách đề khi bạn sẵn sàng. Lưu ý: khi nhấn "Làm bài" hệ thống sẽ tạo lượt thi ngay lập tức và chuyển thẳng sang màn hình làm bài (không có bước xác nhận thêm).
   - Sau khi bắt đầu, đồng hồ đếm ngược (nếu có) sẽ chạy.

6. Làm bài & nộp
   - Trả lời từng câu theo hướng dẫn bên dưới.
   - Khi hoàn tất, nhấn "Nộp bài" (hoặc "Submit") và xác nhận.
   - Lưu ý: khi đã nộp thường không thể sửa lại (trừ khi đề cho phép làm lại).

---

## Duyệt & tìm kiếm đề thi

- Dùng thanh tìm kiếm để nhập tên hoặc từ khóa.
- Lọc theo: danh mục, chủ đề, trạng thái (Published), thời gian mở/đóng.
- Nếu đề không hiển thị: kiểm tra quyền (đề có thể chỉ mở cho một số đơn vị).

---

## Tham gia làm bài — quy trình chi tiết

1. Xác nhận trước khi bắt đầu
   - Kéo xuống đọc kỹ hướng dẫn, số câu, thời gian, và quy định nộp bài.

2. Trong lúc làm bài
   - Đồng hồ: theo dõi thời gian còn lại trên màn hình. Nếu hết giờ, hệ thống thường tự động nộp bài.
   - Điều hướng: bạn có thể di chuyển giữa các câu bằng nút "Tiếp"/"Quay lại" hoặc bằng bảng điều hướng (nếu có).
   - Lưu câu trả lời: nếu giao diện có nút "Lưu" bạn nên dùng trước khi rời trang. Hệ thống có thể lưu tạm tự động nhưng đừng phụ thuộc hoàn toàn vào điều đó.
   - Mất kết nối: nếu mất mạng, khi kết nối lại, quay về trang làm bài để kiểm tra câu trả lời đã được lưu hay chưa. Nếu có vấn đề, liên hệ hỗ trợ.

   Một vài chi tiết giao diện quan trọng (Website học viên):
   - Nút "Lưu nháp" có sẵn để lưu thủ công; hệ thống cũng autosave tự động (~1s sau thay đổi, và định kỳ ~20s) và hiển thị thời gian lần lưu gần nhất.
   - Thanh công cụ/Drawer "Mục lục" (hoặc nút "Câu hỏi") cho phép điều hướng nhanh tới câu; có chế độ mở "Toàn màn hình".
   - Ở chế độ từng câu (ONE_BY_ONE) giao diện điều hướng hiển thị nút `Back` và `NEXT` để chuyển giữa câu; ở chế độ 1 trang, cuộn và bảng mục lục giúp nhảy câu.
   - Với câu trắc nghiệm, đáp án hiển thị dưới dạng "thẻ/ô chọn" (click để chọn) kèm chữ A/B/C… thay vì chỉ radio truyền thống.
   - Câu tự luận có ô nhập văn bản (`Viết câu trả lời…`) và có thể có nút `Đính kèm file (tuỳ chọn)` để upload tệp nộp bài.
   - Nút nộp trên màn hình có nhãn "Nộp bài"; khi hết giờ hệ thống tự động nộp dù bạn không bấm.

3. Hoàn thành & nộp
   - Kiểm tra lại toàn bộ câu trước khi nộp.
   - Nhấn "Nộp bài" và xác nhận. Sau khi nộp, thường không thể sửa.
   - Hệ thống có thể yêu cầu lý do nộp muộn hoặc cho phép giám thị can thiệp trong trường hợp đặc biệt.

---

## Các loại câu hỏi & cách trả lời

- Trắc nghiệm 1 đáp án (Single choice): chọn 1 đáp án.
- Trắc nghiệm nhiều đáp án (Multiple choice): chọn 1 hoặc nhiều đáp án theo yêu cầu.
- Tự luận (Essay): nhập văn bản vào ô; có thể có yêu cầu ký tự/tối thiểu.
- Nộp file (Practical / Attachment): tải lên tệp theo định dạng/giới hạn kích thước.
- Câu hỏi trộn/pool: đề có thể rút ngẫu nhiên câu từ ngân hàng — nếu đề khác nhau giữa thí sinh, đó là hành vi bình thường.

Mẹo:
- Với câu tự luận/điểm thủ công, ghi câu trả lời rõ ràng, đính kèm tệp (nếu cần).
- Kiểm tra giới hạn kích thước file và định dạng trước khi nộp.

---

## Nộp bài và xem kết quả

- Đi tới trang "Kết quả" hoặc "Lịch sử làm bài" để xem danh sách lượt làm và điểm.
- Điểm tự động: câu trắc nghiệm thường chấm ngay lập tức.
- Chấm tay: câu tự luận có thể phải chờ giáo viên chấm; khi chấm xong, điểm, nhận xét (Teacher Comment) và đáp án đúng/câu trả lời của bạn sẽ hiển thị trong chi tiết lượt làm.
- Khi có khiếu nại: liên hệ giáo viên hoặc bộ phận hỗ trợ theo quy trình của đơn vị.

---

## Hồ sơ cá nhân & lịch sử làm bài

- Cập nhật thông tin: tên, số điện thoại (nếu hệ thống cho phép).
- Đổi mật khẩu: vào trang "Tài khoản" → "Đổi mật khẩu".
- Lịch sử: xem danh sách đề đã làm, ngày giờ, điểm và nhận xét từng lần làm.

---

## Câu hỏi thường gặp (FAQ)

- Tôi không thấy đề thi mà tôi nên được làm → Kiểm tra quyền/đơn vị; liên hệ quản trị.
- Quên mật khẩu → Dùng chức năng "Quên mật khẩu" hoặc liên hệ quản trị.
- Bị mất mạng khi làm bài → Kết nối lại ngay; kiểm tra xem câu trả lời có được lưu không; nếu không, báo cho quản trị.
- Hết giờ nhưng tôi vẫn đang soạn trả lời → Hệ thống có thể tự nộp; luôn để ý đồng hồ và nộp trước khi hết giờ.
- Làm sao biết đề đã được chấm? → Kiểm tra trạng thái trong "Kết quả"; một số câu cần giáo viên chấm thủ công.

---

## Hỗ trợ kỹ thuật / Liên hệ

- Nếu gặp lỗi kỹ thuật (không thể đăng nhập, lỗi upload file, bài thi không lưu, v.v.), liên hệ quản trị hệ thống của đơn vị hoặc email hỗ trợ: `support@your-institution.example`.
- Khi liên hệ, cung cấp: tên, email tài khoản, tên đề/ID đề, mô tả lỗi, ảnh chụp màn hình (nếu có).

---

## Ghi chú cho Giáo viên / Quản trị viên

- Giao diện quản trị (CMS) dành cho quản trị/giáo viên: xem [frontend/cms/README.md](frontend/cms/README.md).
- Tài liệu triển khai/backup: xem [README.md](README.md) và [docs/erd-squiz-sfb.md](docs/erd-squiz-sfb.md).

---


*Phiên bản tài liệu: bản nháp. Muốn tôi mở rộng phần Hướng dẫn Giám thị/Quản trị viên, hoặc dịch sang tiếng Anh không?*
