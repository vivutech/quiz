# 📘 Báo cáo Hệ thống sQUIZ SFB & Hướng dẫn sử dụng chi tiết

> Nền tảng Ôn luyện & Thi trực tuyến. Tài liệu này mô tả toàn bộ hệ thống (kiến
> trúc, nghiệp vụ, tính năng) và hướng dẫn sử dụng chi tiết cho **Quản trị/Giáo
> viên** (CMS) và **Học viên** (Website).
>
> Cập nhật: 2026-06-02 · Phiên bản tài liệu: 1.0

---

## MỤC LỤC

1. [Tổng quan hệ thống](#1-tổng-quan-hệ-thống)
2. [Kiến trúc & công nghệ](#2-kiến-trúc--công-nghệ)
3. [Vai trò người dùng & phân quyền](#3-vai-trò-người-dùng--phân-quyền)
4. [Mô hình nghiệp vụ & khái niệm cốt lõi](#4-mô-hình-nghiệp-vụ--khái-niệm-cốt-lõi)
5. [Hướng dẫn sử dụng — CMS (Quản trị/Giáo viên)](#5-hướng-dẫn-sử-dụng--cms-quản-trịgiáo-viên)
6. [Hướng dẫn sử dụng — Website (Học viên)](#6-hướng-dẫn-sử-dụng--website-học-viên)
7. [Tính năng nổi bật & cập nhật gần đây](#7-tính-năng-nổi-bật--cập-nhật-gần-đây)
8. [Vận hành & triển khai](#8-vận-hành--triển-khai)
9. [Bảo mật: trạng thái & việc cần làm](#9-bảo-mật-trạng-thái--việc-cần-làm)
10. [Phụ lục](#10-phụ-lục)

---

## 1. Tổng quan hệ thống

**sQUIZ SFB** là nền tảng luyện thi & thi trực tuyến gồm 3 ứng dụng:

| Ứng dụng | Người dùng | Mục đích |
|----------|-----------|----------|
| **Website** | Học viên | Ôn luyện, thi thử, thi đấu, xem kết quả, theo lớp học |
| **CMS** | Quản trị viên, Giáo viên | Quản lý ngân hàng câu hỏi, đề thi, chấm điểm, lớp học, cấu hình |
| **API** (backend) | (nội bộ) | Xử lý nghiệp vụ, dữ liệu, chấm điểm, AI |

**Năng lực chính:**
- Ngân hàng câu hỏi đa dạng (trắc nghiệm, tự luận, nghe, đọc, sửa lỗi, thực hành Office).
- Soạn đề linh hoạt: cố định, ngẫu nhiên theo chủ đề, ngẫu nhiên có chọn lọc.
- 4 luồng học: **Ôn luyện**, **Thi thử**, **Cuộc thi**, **Quick Test** (kiểm tra nhanh hằng ngày).
- **AI chấm tự luận** theo rubric (Claude / OpenAI / Gemini / Gemma).
- Soạn thảo văn bản giàu định dạng + **công thức toán** (LaTeX/KaTeX).
- **Chống gian lận** khi làm bài (toàn màn hình, tự nộp, ghi nhận hành vi).
- Quản lý **Khoá học → Lớp học → Lộ trình → Bài giao**.
- Báo cáo bảng điểm (**Excel/Word/PDF**) + **in đề** ra giấy.
- Gamification: điểm XP, cấp độ (Level), nhiệm vụ hằng ngày, bảng xếp hạng.

---

## 2. Kiến trúc & công nghệ

### 2.1 Thành phần

```
                         ┌────────────────────┐
   Học viên  ───────────▶│  Website (Next.js) │──┐
                         └────────────────────┘  │
                         ┌────────────────────┐  │     ┌──────────────────┐
   GV/Admin ────────────▶│   CMS (Next.js)    │──┼────▶│  API (NestJS)    │
                         └────────────────────┘  │     │  + Prisma ORM    │
                                                  │     └────────┬─────────┘
                                                  │              │
                         ┌────────────────────────┴───┐  ┌───────┴────────────────┐
                         │ Realtime (Socket.IO)        │  │ PostgreSQL · Redis ·    │
                         │ autosave bài thi            │  │ RabbitMQ · MinIO/S3 ·   │
                         └─────────────────────────────┘  │ AI providers (HTTP)     │
                                                          └─────────────────────────┘
```

### 2.2 Công nghệ

| Lớp | Công nghệ |
|-----|-----------|
| Backend | NestJS 10, Prisma 6, PostgreSQL 16, Node 20 |
| Frontend | Next.js (App Router) 16, React 19; CMS dùng Ant Design |
| Realtime | Socket.IO (autosave đáp án khi đang làm bài) |
| Lưu trữ file | MinIO / S3 (ảnh, tài liệu) qua presigned URL |
| Hàng đợi / cache | RabbitMQ, Redis |
| Soạn thảo | TipTap + KaTeX + MathLive (công thức toán) |
| AI chấm bài | Anthropic Claude / OpenAI / Google Gemini / Gemma (Ollama) |
| Xuất file | xlsx (Excel), docx (Word), pdfmake (PDF) |
| Triển khai | Docker Compose (api, cms, website, postgres, redis, rabbitmq, minio) |

---

## 3. Vai trò người dùng & phân quyền

### 3.1 Ba vai trò chính (`UserRole`)

| Vai trò | Mô tả |
|---------|-------|
| **ADMIN** | Toàn quyền: cấu hình hệ thống, quản lý người dùng, vai trò, mọi nghiệp vụ |
| **TEACHER** | Giáo viên: tạo câu hỏi/đề, chấm bài, quản lý lớp (theo quyền được gán) |
| **STUDENT** | Học viên: ôn luyện, thi, xem kết quả của chính mình |

### 3.2 Cơ chế phân quyền (RBAC)

Hệ thống dùng **quyền chi tiết theo hành động** (44 quyền), gán vào vai trò. Một
endpoint nhạy cảm yêu cầu quyền cụ thể (vd `grading:write` để chấm bài). Xem bảng
đầy đủ ở [Phụ lục 10.1](#101-bảng-quyền-permissions).

> **Lưu ý quan trọng:** Học viên chỉ truy cập được dữ liệu của **chính mình** —
> hệ thống kiểm tra quyền sở hữu ở backend (không chỉ ẩn trên giao diện).

---

## 4. Mô hình nghiệp vụ & khái niệm cốt lõi

### 4.1 Phân cấp nội dung

```
Danh mục (Category)
   └─ Môn học / Chủ đề (Topic/Subject)
        └─ Chương (Chapter)
             └─ Câu hỏi (Question)  ── gắn Thẻ (Tag)
```

- **Danh mục**: nhóm lớn (vd "Công nghệ thông tin", "Pháp luật").
- **Môn học/Chủ đề**: thuộc một danh mục (vd "Bảo mật mạng").
- **Chương**: phần nhỏ trong môn (vd "Mã hóa đối xứng"). Môn chỉ có 1 chương sẽ hiển thị "Toàn bộ câu hỏi".
- **Câu hỏi**: đơn vị nhỏ nhất; có **vòng đời** DRAFT → IN_REVIEW → APPROVED → RETIRED. Chỉ câu **APPROVED** mới được dùng cho đề mới.

### 4.2 Loại câu hỏi (`QuestionType`)

| Loại | Ý nghĩa | Chấm |
|------|---------|------|
| SINGLE_CHOICE | Trắc nghiệm 1 đáp án | Tự động |
| MULTI_CHOICE | Trắc nghiệm nhiều đáp án | Tự động |
| LISTENING_MC | Nghe + trắc nghiệm | Tự động |
| READING_MC | Đọc hiểu + trắc nghiệm | Tự động |
| ERROR_IDENTIFICATION | Tìm lỗi sai | Tự động |
| ESSAY | Tự luận | AI và/hoặc giáo viên |
| OFFICE_TASK | Thực hành (Word/Excel…) | Giáo viên |

### 4.3 Đề thi (`Exam`)

**Loại đề (`ExamType`):**
| Loại | Ý nghĩa | Chấm tự luận |
|------|---------|--------------|
| **PRACTICE** | Ôn luyện — làm nhiều lần tự do | **AI tự chấm** theo rubric → hoàn tất, không cần giáo viên |
| **USER_CUSTOM** | Đề học viên tự tạo | AI tự chấm (như ôn luyện) |
| **MOCK** | Thi thử — mô phỏng kỳ thi | AI điền **điểm gợi ý**, **giáo viên duyệt** |
| **CONTEST** | Cuộc thi có lịch | AI điền **điểm gợi ý**, **giáo viên duyệt** |

**Trạng thái đề (`ExamStatus`):** DRAFT → PUBLISHED → ARCHIVED.

**Cấu trúc đề:** mỗi đề gồm nhiều **Phần (Section)** với 3 chế độ:
- `STATIC` — chọn câu cố định.
- `RANDOM_TOPIC` — bốc N câu ngẫu nhiên từ một chủ đề.
- `RANDOM_CURATED` — bốc N câu ngẫu nhiên từ một danh sách đã chọn.

### 4.4 Lượt làm bài (`ExamAttempt`)

**Vòng đời trạng thái:**
```
IN_PROGRESS ──nộp──▶ (có tự luận?) ──▶ PENDING_GRADING ──giáo viên/AI──▶ COMPLETED
              │                  └──(chỉ trắc nghiệm)──▶ COMPLETED
              └──hết giờ──▶ EXPIRED
```
| Trạng thái | Ý nghĩa |
|-----------|---------|
| IN_PROGRESS | Đang làm |
| SUBMITTED | Đã nộp (đang xử lý) |
| PENDING_GRADING | Chờ chấm tay (có câu tự luận chưa chấm) |
| COMPLETED | Đã hoàn tất, có điểm |
| EXPIRED | Hết giờ / bỏ dở |

### 4.5 Khoá học → Lớp học

- **Khoá học (Course)**: gói nội dung, gán nhiều đề.
- **Lớp học (Class)**: thuộc khoá; có học viên, **lộ trình tuần**, **bài giao có hạn nộp**.
- Giáo viên theo dõi **tiến độ lớp** (tỉ lệ hoàn thành, điểm TB) và **bảng xếp hạng lớp**.

### 4.6 Các luồng học khác

- **Cuộc thi (Contest)**: có lịch mở/đóng, đăng ký, bảng xếp hạng riêng.
- **Quick Test**: bài kiểm tra nhanh hằng ngày (giới hạn 1 lần/ngày).
- **Phiên ôn luyện (Practice Session)**: học viên tự chọn chủ đề/chương để luyện tập, chấm ngay từng câu.
- **Gamification**: điểm XP, cấp độ (Level), nhiệm vụ hằng ngày (Daily Quest).

---

## 5. Hướng dẫn sử dụng — CMS (Quản trị/Giáo viên)

> Truy cập CMS qua trình duyệt, đăng nhập bằng tài khoản giáo viên/quản trị.
> Menu bên trái chia theo nhóm. Mục hiển thị tùy theo **quyền** của tài khoản.

### 5.1 Đăng nhập & tài khoản
- **Đăng nhập**: nhập email + mật khẩu. (Sai quá 5 lần/phút sẽ bị tạm chặn — chống dò mật khẩu.)
- **Hồ sơ** (`/dashboard/profile`): xem/sửa thông tin cá nhân.
- **Đổi mật khẩu** (`/dashboard/change-password`).

### 5.2 Tổng quan (Dashboard) — `/dashboard`
Bảng điều khiển: tổng số lượt thi theo trạng thái, hoạt động 30 ngày, đề được thi
nhiều nhất, và thẻ **"Bài chờ chấm"** (bấm vào → mở thẳng trang Quản lý lượt thi
đã lọc sẵn các bài cần chú ý).

### 5.3 Nhóm "Ngân hàng câu hỏi"

| Menu | Đường dẫn | Công dụng |
|------|-----------|-----------|
| **Danh mục** | `/dashboard/categories` | Tạo/sửa danh mục lớn |
| **Môn học/Chủ đề** | `/dashboard/topics` | Quản lý môn; trang chi tiết `[id]` quản lý chương |
| **Thẻ** | `/dashboard/tags` | Gắn nhãn câu hỏi để lọc/tìm |
| **Câu hỏi** | `/dashboard/questions` | Ngân hàng câu hỏi: tạo, sửa, duyệt vòng đời, xem "nơi đã dùng" |
| **Nhập câu hỏi** | `/dashboard/import` | Import hàng loạt câu hỏi |

**Tạo một câu hỏi (Câu hỏi → Thêm):**
1. Chọn loại câu hỏi (trắc nghiệm/tự luận…).
2. Nhập nội dung (hỗ trợ **định dạng + công thức toán** — xem mục [7.3](#73-soạn-thảo-rich-text--công-thức-toán)).
3. Với trắc nghiệm: nhập đáp án + đánh dấu đáp án đúng.
4. Với **tự luận**: nhập **đáp án mẫu / rubric** (≥60 ký tự, có tiêu chí/thang điểm) — **bắt buộc** nếu muốn AI chấm tự động.
5. Gắn chủ đề/chương + thẻ.
6. Lưu (mặc định DRAFT) → gửi duyệt → duyệt **APPROVED** để dùng cho đề.

### 5.4 Nhóm "Đề thi & chấm điểm"

| Menu | Đường dẫn | Công dụng |
|------|-----------|-----------|
| **Đề thi** | `/dashboard/exams` | Tạo/sửa đề; trang `[id]`: cấu hình phần, gán câu, publish, **in đề**, xem lượt thi |
| **Cuộc thi** | `/dashboard/contests` | Tạo cuộc thi, gán câu, quản lý đăng ký |
| **Chấm bài (chờ chấm)** | `/dashboard/grading` | Hàng chờ chấm tay — **chỉ bài thi thật (MOCK/CONTEST)**; trang `[attemptId]` để chấm |
| **Bài ôn luyện AI** | `/dashboard/practice-reviews` | Theo dõi bài ôn luyện được AI chấm, lọc theo môn/học viên |
| **Quản lý lượt thi** | `/dashboard/attempts` | **Lưới an toàn**: xem MỌI lượt thi (mọi loại × mọi trạng thái), lọc đa chiều + thao tác |

**Tạo & phát hành đề (Đề thi → Thêm → mở `[id]`):**
1. Nhập tiêu đề, loại đề (PRACTICE/MOCK/CONTEST), thời gian, số lần làm tối đa.
2. Thêm **Phần (Section)**, chọn chế độ (STATIC / RANDOM_TOPIC / RANDOM_CURATED).
3. Gán câu hỏi (chỉ câu APPROVED).
4. (Tự luận) Bật **"AI tự chấm tự luận"** nếu muốn — hệ thống sẽ kiểm tra đề đã đủ rubric chưa.
5. **Publish** để học viên thấy.
6. **In đề**: nút xuất PDF (bản học sinh / giáo viên, A4/A5, đảo câu/đáp án, watermark…).

**Chấm bài (`/dashboard/grading`):**
- Tab **Chờ chấm**: danh sách bài **thi thật** có câu tự luận chờ chấm.
- Bấm vào một bài → trang chấm: xem bài làm, **điểm AI gợi ý** (nhãn `[AI gợi ý]`), nhập điểm + nhận xét → **Lưu & hoàn tất**.
- Tab **Đã chấm**: xem lại/sửa điểm bài đã chấm.

**Quản lý lượt thi (`/dashboard/attempts`) — mới:**
- Bộ lọc: trạng thái, loại đề, môn, học viên, lớp, khoảng ngày, ẩn/hiện preview, tìm kiếm.
- Preset **"Cần chú ý"**: lọc nhanh bài còn dang dở (đã nộp / chờ chấm / hết giờ).
- Thao tác theo hàng:
  - **Hoàn tất**: với bài đã chấm hết câu nhưng kẹt → cộng điểm, chuyển COMPLETED.
  - **Chấm tay**: mở trang chấm cho bài còn câu chưa chấm.
  - **Xóa**: chỉ xóa được lượt **preview** (bài thử của giáo viên).
- Bấm "Chi tiết" → xem từng câu, đáp án học viên, điểm, nhận xét.

### 5.5 Nhóm "Tài khoản & lớp học"

| Menu | Đường dẫn | Công dụng |
|------|-----------|-----------|
| **Người dùng** | `/dashboard/users` | Tạo/sửa tài khoản, gán vai trò, đặt lại mật khẩu |
| **Khoá học** | `/dashboard/courses` | Quản lý khoá; trang `[id]`: gán đề, xem lớp/tiến độ |
| **Lớp học** | `/dashboard/classes` | Quản lý lớp; trang `[id]`: học viên, lộ trình tuần, bài giao, tiến độ, **xuất bảng điểm Excel/Word/PDF** |
| **Phản hồi** | `/dashboard/feedbacks` | Tiếp nhận & xử lý phản hồi học viên |

**Quản lý lớp (`/dashboard/classes/[id]`):**
1. Thêm học viên (theo email).
2. Tạo **lộ trình tuần** + thêm **bài giao có hạn nộp**.
3. Gán đề ôn luyện / đề thi thử.
4. Xem **tiến độ** (tỉ lệ hoàn thành, điểm TB, chủ đề yếu) + **bảng xếp hạng lớp**.
5. **Xuất bảng điểm** ra Excel/Word/PDF.

### 5.6 Nhóm "Hệ thống & cấu hình" (ADMIN)

| Menu | Đường dẫn | Công dụng |
|------|-----------|-----------|
| **Vai trò** | `/dashboard/roles` | Tạo vai trò, gán quyền (RBAC) |
| **Nhật ký hệ thống** | `/dashboard/system-logs` | Xem audit log thao tác |
| **Thư viện media** | `/dashboard/media` | Quản lý ảnh/tài liệu upload |
| Cấu hình chung | `/dashboard/settings/general` | Thông tin site |
| Thương hiệu | `/dashboard/settings/branding` | Logo, màu sắc |
| SEO | `/dashboard/settings/seo` | Meta, JSON-LD, thẻ `<head>` tuỳ chỉnh |
| Header / Footer | `/dashboard/settings/header`, `/footer` | Menu, nội dung chân/đầu trang |
| Đăng nhập | `/dashboard/settings/auth` | Cấu hình trang đăng nhập |
| Menu điều hướng | `/dashboard/settings/menus` | Cấu hình menu website |
| Giao diện đề thi | `/dashboard/settings/exam-themes` | Theme khi làm bài |
| **AI Chấm bài** | `/dashboard/settings/ai-grading` | **Cấu hình AI** (provider, API key, model); xem mục [7.1](#71-ai-chấm-tự-luận) |
| Bảo trì | `/dashboard/settings/maintenance` | Bật/tắt chế độ bảo trì |

---

## 6. Hướng dẫn sử dụng — Website (Học viên)

### 6.1 Đăng nhập & thiết lập ban đầu
- Đăng nhập tại `/login`.
- Lần đầu: màn hình **onboarding** chọn môn quan tâm để cá nhân hoá gợi ý.

### 6.2 Trang chủ — `/learn`
Tổng quan: lớp đang học, bài sắp đến hạn, gợi ý ôn luyện, truy cập nhanh các luồng học.

### 6.3 Ôn luyện — `/learn/practice` (và các trang con)

| Trang | Đường dẫn | Công dụng |
|-------|-----------|-----------|
| Trung tâm ôn luyện | `/learn/practice` | Duyệt đề theo danh mục/môn |
| Theo danh mục | `/learn/practice/c/[slug]` | Đề trong một danh mục |
| Theo môn | `/learn/practice/s/[slug]` | Chi tiết môn: đề, chương, câu sai, lịch sử |
| **Tạo phiên ôn luyện** | `/learn/practice/setup` | Chọn danh mục + môn + chương → luyện tập |
| Phiên ôn luyện | `/learn/practice/session/[id]` | Làm bài luyện tập (chấm ngay từng câu) |
| Ôn câu sai | `/learn/practice/review-wrong` | Luyện lại câu từng làm sai |
| Lịch sử ôn luyện | `/learn/practice/history` | Các phiên đã làm |

**Tạo phiên ôn luyện:** chọn danh mục → chọn môn → (nếu môn nhiều chương) chọn chương → bắt đầu. Hệ thống chấm ngay từng câu, hiển thị đáp án + giải thích.

### 6.4 Thi thử — `/learn/exams`
- Danh sách đề thi thử. Bấm vào đề → bắt đầu làm (có thời gian).
- `/learn/exams/create` + `/learn/my-exams`: học viên **tự tạo đề** từ ngân hàng câu hỏi (đề USER_CUSTOM).

### 6.5 Quick Test — `/learn/quick-test`
Bài kiểm tra nhanh hằng ngày (1 lần/ngày). Làm tại `/run/[id]`, xem kết quả `/result/[id]`.

### 6.6 Cuộc thi — `/learn/contest`
Xem cuộc thi sắp/đang diễn ra, đăng ký, vào thi (`/[id]`), xem bảng xếp hạng.

### 6.7 Khoá học & lớp
- `/learn/courses`: khoá đang theo.
- `/learn/classes/[classId]`: lớp của mình — lộ trình tuần, bài giao, đề.
- `/learn/assignments`: tổng hợp bài giao (sắp đến hạn / quá hạn / đã làm).

### 6.8 Kết quả, lịch sử, bảng xếp hạng
- `/learn/results`: phân tích kết quả học tập (điểm TB, xu hướng, theo chủ đề).
- `/learn/history` + `/learn/history/[attemptId]`: lịch sử mọi lượt thi + chi tiết.
- `/learn/leaderboard`: bảng xếp hạng theo đề/cuộc thi.

### 6.9 Làm bài thi — `/learn/attempt/[attemptId]`
Giao diện làm bài gồm:
- **Soạn thảo tự luận** giàu định dạng + **công thức toán** (xem [7.3](#73-soạn-thảo-rich-text--công-thức-toán)).
- **Chống gian lận**: nút "Vào toàn màn hình"; **thoát fullscreen sẽ tự động nộp bài**; hệ thống ghi nhận hành vi (chuyển tab…).
- Tự động lưu nháp (autosave) khi đang làm.
- Nộp bài → chấm trắc nghiệm ngay; câu tự luận chờ AI/giáo viên.

### 6.10 Khác
- `/learn/daily-quest`: nhiệm vụ hằng ngày (XP).
- `/learn/saved`: đề đã lưu.
- `/learn/notifications`: thông báo (nộp bài, có điểm…).
- `/learn/profile`: hồ sơ, cấp độ, thống kê.
- `/learn/support`: hỗ trợ / phản hồi.

---

## 7. Tính năng nổi bật & cập nhật gần đây

### 7.1 AI chấm tự luận
**Cấu hình** (CMS → Cấu hình → AI Chấm bài):
1. Chọn provider: **Claude (Anthropic) / OpenAI / Google Gemini / Gemma (Ollama nội bộ)**.
2. Nhập API key + chọn model. Bấm **Test** để kiểm tra kết nối.
3. (Tùy chọn) đặt baseUrl cho OpenAI-compatible / Gemma.

**Cơ chế chấm theo loại đề** (đã chốt nghiệp vụ):
- **Ôn luyện (PRACTICE/USER_CUSTOM)**: AI tự chấm theo rubric → bài **COMPLETED**, không cần giáo viên. Theo dõi ở **Bài ôn luyện AI**.
- **Thi thật (MOCK/CONTEST)**: AI điền **điểm gợi ý** (nhãn `[AI gợi ý]`) nhưng **giữ "Chờ chấm"** → giáo viên xem gợi ý rồi duyệt/sửa.
- **Điều kiện AI chấm được**: câu tự luận phải có **đáp án mẫu/rubric đầy đủ** (≥60 ký tự, có thang điểm/tiêu chí). Thiếu rubric → AI bỏ qua, chuyển chấm tay.
- **Giới hạn chi phí**: cap số câu AI chấm / học viên / ngày (mặc định 300, chỉnh qua biến `AI_GRADE_DAILY_CAP`).

### 7.2 Quản lý lượt thi (lưới an toàn)
Trang `/dashboard/attempts` đảm bảo **không lượt thi nào bị "mồ côi"** khỏi CMS:
mọi tổ hợp loại đề × trạng thái đều xem & xử lý được (xem [5.4](#54-nhóm-đề-thi--chấm-điểm)).

### 7.3 Soạn thảo Rich Text & công thức toán
- Trình soạn thảo (TipTap) hỗ trợ in đậm/nghiêng, danh sách, ảnh…
- **Chèn công thức toán**: bấm nút công thức → gõ LaTeX hoặc dùng **bàn phím ảo** → xem trước (KaTeX) → Chèn.
- Áp dụng cho: nội dung câu hỏi (CMS) và bài làm tự luận của học viên (Website).

### 7.4 Chống gian lận
- Khóa **toàn màn hình** khi làm bài; thoát fullscreen → **tự động nộp**.
- Ghi nhận **hành vi** (rời tab, mất focus…) — giáo viên xem ở tab "Hành vi" của lượt thi.

### 7.5 Xuất báo cáo & in đề
- **Bảng điểm lớp**: xuất Excel (.xlsx), Word (.docx), PDF.
- **In đề**: xuất PDF (bản học sinh/giáo viên, A4/A5, đảo câu/đáp án, header/watermark).

### 7.6 Bảo mật (hardening đợt 1 — 2026-06-02)
Đã siết: rate-limit đăng nhập, sanitize chống XSS (công thức/SEO), chặn SSRF cấu
hình AI, fail-closed endpoint chẩn đoán, allowlist upload, chống race khi nộp
bài, bcrypt cost 12, container chạy non-root. Chi tiết ở [Mục 9](#9-bảo-mật-trạng-thái--việc-cần-làm).

---

## 8. Vận hành & triển khai

### 8.1 Dịch vụ (Docker Compose)
`api` (NestJS), `cms`, `website` (Next.js), `postgres`, `redis`, `rabbitmq`,
`minio`. Triển khai: `docker compose build api cms website && docker compose up -d`.

### 8.2 Quy trình khởi động API
Container API khi start sẽ tự chạy **`prisma migrate deploy`** (áp migration).
> ⚠️ Đã **bỏ** `prisma db push --accept-data-loss` (tránh tự xóa cột mất dữ liệu).
> Từ nay **mọi thay đổi schema phải qua migration** (`prisma migrate dev`).

### 8.3 Biến môi trường quan trọng

| Biến | Bắt buộc | Ý nghĩa |
|------|----------|---------|
| `DATABASE_URL` | ✅ | Kết nối PostgreSQL |
| `JWT_SECRET` | ✅ | **Phải đặt chuỗi ngẫu nhiên ≥32 byte** (đừng để mặc định) |
| `CORS_ORIGIN` | ✅ (prod) | Danh sách origin được phép (phân tách dấu phẩy). Thiếu ở prod → **chặn cross-origin** |
| `AI_GRADE_DAILY_CAP` | tùy chọn | Giới hạn câu AI chấm/user/ngày (mặc định 300) |
| `EXPOSE_AUTH_DB_HEALTH` | tùy chọn | `=1` mới bật endpoint chẩn đoán `/health/auth-db` (mặc định tắt) |
| (MinIO/S3, RabbitMQ, Redis) | ✅ | Thông tin kết nối hạ tầng |

### 8.4 Yêu cầu hạ tầng
- Đặt sau reverse proxy (nginx) có truyền `X-Forwarded-For` (API đã bật `trust proxy` để rate-limit hoạt động đúng theo IP thật).

---

## 9. Bảo mật: trạng thái & việc cần làm

### 9.1 Đã xử lý (hardening đợt 1)
| Mã | Nội dung |
|----|----------|
| H1 | Rate-limit đăng nhập (5/phút) + refresh (20/phút) + cap AI/user/ngày |
| H2 | `/health/auth-db` fail-closed + không trả mật khẩu |
| M1/M2 | CORS fail-closed ở prod (HTTP + Socket.IO) |
| M3 | Swagger chỉ bật ngoài production |
| M4 | Sanitize `customHead` (SEO) chống stored XSS |
| M5 | Escape nội dung trong modal CMS chống DOM-XSS |
| M6 | Chặn SSRF qua `baseUrl` AI provider |
| M7 | Bỏ `db push --accept-data-loss` chống mất dữ liệu |
| M9 | Allowlist content-type khi upload |
| L2–L6 | Escape JSON-LD; chống race nộp bài/ôn luyện; câu APPROVED; bcrypt 12; Docker non-root |

### 9.2 Việc cần người vận hành làm (KHÔNG tự động)
1. **Xác minh `JWT_SECRET`** production đã đặt chuỗi ngẫu nhiên thật (không dùng mặc định) — nếu sai là lỗ hổng nghiêm trọng.
2. **Đổi (rotate)** mật khẩu hạ tầng trong `docker-compose.yml` (DB/MinIO/RabbitMQ) — đã lộ trong git history.
3. **Đổi mật khẩu admin mặc định** (`Admin@123`).
4. Đặt `CORS_ORIGIN` đúng domain production.

### 9.3 Đề xuất hardening tiếp (tách change riêng)
- **M8**: chuyển refresh token từ `localStorage` sang cookie `HttpOnly` (refactor luồng auth).
- **L1**: bảng mapping giáo viên↔môn để siết phạm vi (hiện admin global).
- **L7**: thay/pin `xlsx` (SheetJS) có CVE đã biết.

> Báo cáo bảo mật chi tiết (phân tích từng lỗ hổng + cách khai thác + fix):
> `vbsec-reports/scan-2026-06-02-205711.md`.

---

## 10. Phụ lục

### 10.1 Bảng quyền (Permissions)

| Nhóm | Quyền |
|------|-------|
| Câu hỏi | `questions:read/write/delete/review` |
| Danh mục/Chủ đề/Chương | `categories:*`, `topics:*` |
| Thẻ | `tags:read/write/delete` |
| Đề thi | `exams:write/delete/publish/review` |
| Cuộc thi | `contests:view/create/update/delete/publish` |
| Làm bài | `attempts:read/start/write/submit` |
| Chấm điểm | `grading:read/write` |
| Người dùng/RBAC | `users:read/write`, `rbac:read/write` |
| Media/Lưu trữ | `media:read/write`, `storage:presign` |
| Phản hồi | `feedbacks:read/resolve` |
| Cấu hình | `settings:read/write/delete` |
| Nhật ký | `systemLogs:read` |
| Phòng ban | `departments:read/write/delete` |

### 10.2 Sitemap CMS
```
/dashboard (Tổng quan)
├─ Ngân hàng câu hỏi: categories · topics(+[id]) · tags · questions · import
├─ Đề thi & chấm điểm: exams(+[id]) · contests(+[id]/questions,/registrations,/new)
│                       · grading(+[attemptId]) · practice-reviews · attempts
├─ Tài khoản & lớp: users · courses(+[id]) · classes(+[id]) · feedbacks
├─ Hệ thống: roles · system-logs · media
└─ Cấu hình: settings/{general,branding,seo,header,footer,auth,menus,exam-themes,ai-grading,maintenance}
   + profile · change-password
```

### 10.3 Sitemap Website
```
/login · /maintenance
/learn (Trang chủ)
├─ Ôn luyện: practice (+c/[slug], s/[slug], setup, session/[id], review-wrong, history)
├─ Thi thử: exams (+create) · my-exams
├─ Quick Test: quick-test (+run/[id], result/[id])
├─ Cuộc thi: contest (+[id])
├─ Khoá/Lớp: courses · classes/[classId] · assignments
├─ Làm bài: attempt/start · attempt/[attemptId]
├─ Kết quả: results · history(+[attemptId]) · leaderboard
├─ Khám phá: topics(+[slug])
└─ Cá nhân: profile · daily-quest · saved · notifications · support
```

### 10.4 Luồng nghiệp vụ chính (end-to-end)
```
GV: tạo câu hỏi → duyệt APPROVED → tạo đề → (bật AI chấm) → publish
                                              │
GV: tạo khoá → lớp → thêm học viên → gán đề → giao bài có hạn
                                              │
HV: vào lớp → làm bài (fullscreen) → nộp
        ├─ Trắc nghiệm: chấm ngay → COMPLETED
        └─ Tự luận:
            ├─ Ôn luyện → AI chấm → COMPLETED (xem ở "Bài ôn luyện AI")
            └─ Thi thật → AI gợi ý điểm → "Chờ chấm" → GV duyệt → COMPLETED
                                              │
GV: theo dõi tiến độ lớp → xuất bảng điểm (Excel/Word/PDF)
Admin/GV: "Quản lý lượt thi" giám sát mọi lượt, xử lý bài kẹt
```

---

*Tài liệu sinh tự động hỗ trợ. Một số chi tiết thao tác nên kiểm chứng trực tiếp
trên giao diện vì UI có thể cập nhật. Mọi mục bảo mật cần người vận hành thực thi
(rotate secret, đặt env) được liệt kê ở Mục 9.2.*
