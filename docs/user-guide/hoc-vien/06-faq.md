# Câu hỏi thường gặp (FAQ)

← [05 — Kết quả & lịch sử](05-ket-qua-va-lich-su.md) · [Mục lục](../README.md)

---

## Đăng nhập & tài khoản

**Q: Tôi không nhớ mật khẩu, làm sao reset?**
A: Hệ thống nội bộ chưa có self-reset. Liên hệ quản trị (admin@<đơn-vị>)
để reset thủ công. Bạn nên đổi mật khẩu sau khi nhận lại.

**Q: Đăng nhập báo "Email hoặc mật khẩu không đúng" mà tôi gõ đúng?**
A: Kiểm tra:
- Caps Lock?
- Đúng email đầy đủ (vd `tên.họ@squiz.local` chứ không phải `tên.họ`)?
- Tài khoản có bị `INACTIVE`/`BANNED`? Liên hệ admin.

**Q: Tôi đăng nhập trên 2 trình duyệt cùng lúc được không?**
A: Được, nhưng nếu đang **làm bài** thì chỉ nên dùng 1 tab — autosave có
thể xung đột. Khi bạn đổi mật khẩu, mọi session sẽ tự huỷ sau khi token
hết hạn (~24h).

---

## Hồ sơ

**Q: Avatar / Cover upload báo "Dịch vụ lưu trữ chưa sẵn sàng"?**
A: MinIO/S3 đang sửa. Đợi vài phút thử lại. Nếu kéo dài, liên hệ admin.

**Q: Tôi đổi email thì có ảnh hưởng đăng nhập không?**
A: Có — sau khi đổi, lần đăng nhập sau dùng **email mới**. Token cũ
vẫn còn hạn.

**Q: Làm sao khoá hồ sơ public?**
A: Hiện tại không có toggle public/private. Mọi học viên trong cùng
hệ thống có thể xem tên + avatar bạn ở BXH/cuộc thi. Đừng đăng ảnh
nhạy cảm.

---

## Làm bài

**Q: Tôi mất mạng giữa lúc thi, mất bài không?**
A: Không. Đáp án giữ trong trình duyệt + gửi lại khi có mạng. Khi quay
lại tab, bạn thấy đúng câu đang làm. Chỉ rủi ro nếu bạn **đóng tab**
trong lúc mạng đang gián đoạn — câu đang gõ có thể chưa lưu.

**Q: Đếm ngược về 0 nhưng trang không tự nộp?**
A: Refresh trang. Hệ thống có hook `applyAttemptExpiryIfOverdue` chạy
khi bạn truy cập attempt: nếu `now > startTime + timeLimit`, hệ thống
auto-submit & chấm tự động ngay.

**Q: Câu hỏi của đề có lỗi (đáp án sai, dịch sai)?**
A: Dùng nút **Gửi phản hồi** ở chân trang. Mô tả rõ: đề, câu số, vấn đề.
Giáo viên sẽ xem lại.

**Q: Hệ thống chấm sai một câu trắc nghiệm của tôi?**
A: Hiếm khi xảy ra (chấm dựa trên `correctAnswer` snapshot). Nếu chắc
chắn sai, gửi feedback kèm screenshot — admin có thể chấm lại thủ công.

**Q: Câu tự luận của tôi đã nộp bao lâu rồi mà chưa có điểm?**
A: Tùy giáo viên. Bạn nhận **thông báo (chuông)** khi chấm xong. Không
có SLA cố định — liên hệ giáo viên đề đó nếu lâu quá.

---

## Cuộc thi

**Q: Tôi ghi danh xong nhưng quên giờ thi?**
A: Hệ thống gửi nhắc qua **chuông thông báo** trước cuộc thi
(thường 30 phút). Bạn cũng có thể vào tab **Đã ghi danh** xem countdown.

**Q: Cuộc thi đã `endAt` mà tôi chưa làm bài?**
A: Mất quyền tham gia. Lượt đó không thể tạo. Chờ cuộc thi sau.

**Q: Tôi đã làm bài cuộc thi nhưng không thấy mình trên BXH?**
A: Lý do thường gặp:
- Cuộc thi bật `announceAfterEnd=true` → BXH ẩn cho đến khi `endAt` qua.
- Lượt thi đang `PENDING_GRADING` (nếu đề có tự luận).
- Bạn thi 2 lần → BXH chỉ tính lượt tốt nhất theo `rankCriteria`.

**Q: Có thể huỷ ghi danh sau khi cuộc thi đã bắt đầu?**
A: Không — backend chặn với lỗi *"Cuộc thi đã bắt đầu — không thể
huỷ ghi danh"*. Chỉ huỷ được TRƯỚC `startAt`.

---

## Bảng xếp hạng

**Q: BXH "Toàn hệ thống" của tôi tụt dù tôi vẫn thi?**
A: BXH overall tính theo công thức XP `completedAttempts × 10 + avgScore × 20 + correctRate × 100`.
Nếu bạn thi đề khó và rớt điểm, `avgScore` & `correctRate` giảm → tụt
hạng dù số lượt tăng.

**Q: BXH theo đề thi tôi xem được tất cả người thi đề đó không?**
A: Có (top 50 mặc định). Nếu bạn ngoài top 50, hệ thống vẫn tìm vị trí
của bạn và hiển thị riêng cuối bảng.

**Q: Lượt PREVIEW của giáo viên có ảnh hưởng BXH của tôi không?**
A: Không. Backend filter `isPreview: false` ở mọi query BXH.

---

## Lỗi & sự cố

**Q: Trang trắng / "Forbidden resource"?**
A:
1. Đăng xuất → đăng nhập lại (token hết hạn).
2. Nếu vẫn lỗi → đề/cuộc thi đó không thuộc đơn vị bạn.
3. Vẫn lỗi → liên hệ admin kèm URL.

**Q: Trang load lâu, treo?**
A: Mở Console (F12) xem có lỗi đỏ không. Báo admin kèm screenshot console.

**Q: Tab "Người ghi danh" hiện trống dù đã có người ghi danh?**
A: Cuộc thi đó không bật `showRegistrants=true`. Đó là cấu hình của
giáo viên/admin tạo cuộc thi — không phải lỗi.

---

## Tính năng đang phát triển

Roadmap (có thể thay đổi):

- [ ] Theo dõi học viên khác (follow/unfollow).
- [ ] Like + comment trên hồ sơ.
- [ ] Huy hiệu thành tích (badges).
- [ ] Group study — học viên nhóm/giải bài cùng.
- [ ] Xuất chứng chỉ PDF khi pass cuộc thi.
- [ ] Xếp hạng theo đơn vị.

Có ý kiến? → **Gửi phản hồi** từ chân trang.

---

← [05 — Kết quả & lịch sử](05-ket-qua-va-lich-su.md) · [Mục lục](../README.md)
