# Domain Model — Content Taxonomy

**Status:** 🟢 Active reference
**Last updated:** 2026-05-16
**Owner:** Tech Lead

> Single source of truth cho conceptual model. Khi nghi ngờ "Khi nào dùng Category vs Course vs Subject?" — đọc file này.

---

## 1. Hai trục độc lập

Hệ thống có **hai taxonomy song song**, KHÔNG bao nhau:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                         │
│   PEOPLE & ENROLLMENT axis           CONTENT axis                       │
│   (ai học gì, lớp nào)                (câu hỏi/đề thuộc đâu)              │
│                                                                         │
│   ┌──────────────┐                   ┌──────────────┐                   │
│   │   Course     │                   │  Category    │  Lĩnh vực         │
│   │ "Toán 12     │   ←── reference ──│ "Khoa học    │                   │
│   │  SFB 2026"   │      (M-N qua     │  tự nhiên"   │                   │
│   └──────┬───────┘    CourseSubject) └──────┬───────┘                   │
│          │                                  │                           │
│   ┌──────▼───────┐                   ┌──────▼───────┐                   │
│   │   Class      │                   │  Subject     │  Môn học          │
│   │ "Lớp 12A1"   │                   │ "Toán"       │                   │
│   └──────┬───────┘                   └──────┬───────┘                   │
│          │                                  │                           │
│   ┌──────▼───────┐                   ┌──────▼───────┐                   │
│   │  ClassMember │                   │  Chapter     │  Chương           │
│   │ (User-Class) │                   │ "Hàm số"     │                   │
│   └──────────────┘                   └──────┬───────┘                   │
│                                             │                           │
│                                      ┌──────▼───────┐                   │
│                                      │  Question    │                   │
│                                      └──────────────┘                   │
│                                                                         │
│                                      Tag (cross-cutting, KHÔNG hierarchy)│
│                                      "Khó" "Trắc nghiệm" "Compliance"   │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Định nghĩa từng concept

### People & Enrollment axis

| Concept | Vietnamese | Định nghĩa | Ví dụ EDU | Ví dụ Bảo hiểm |
|---------|-----------|-----------|-----------|-----------------|
| **Course** | Khoá học | 1 chương trình đào tạo có start/end date, gắn với 1 cohort học viên. | "Toán 12 SFB 2026" | "Đào tạo đại lý Q1/2026" |
| **Class** | Lớp học | 1 nhóm học viên trong 1 Course. Mỗi Class có giáo viên phụ trách. | "Lớp 12A1" | "Lớp đại lý Hà Nội" |
| **ClassMember** | Học viên | User ↔ Class (User chỉ thuộc 1 Class chính tại 1 thời điểm). | linh.do@... ↔ 12A1 | agent.001 ↔ HN-Q1 |

### Content axis

| Concept | Vietnamese | Định nghĩa | Ví dụ EDU | Ví dụ Bảo hiểm |
|---------|-----------|-----------|-----------|-----------------|
| **Category** | Lĩnh vực | Phân loại nội dung cấp cao nhất. Stable — hiếm khi thay đổi. | "Khoa học tự nhiên" | "Bảo hiểm nhân thọ" |
| **Subject** | Môn học | 1 môn cụ thể trong Category. User có thể "follow" Subject. | "Toán", "Vật lý" | "Luật bảo hiểm", "Quy trình bán" |
| **Chapter** | Chương | Đơn vị học/ôn tập trong Subject. Câu hỏi thuộc đúng 1 Chapter. | "Hàm số", "Đạo hàm" | "Phân loại sản phẩm" |
| **Question** | Câu hỏi | Nội dung atomic. 1 Question ∈ 1 Chapter (không M-N). | — | — |
| **Tag** | Nhãn chéo | Label cross-cutting, M-N với Question. Không thuộc hierarchy. | "Khó", "Trắc nghiệm" | "Compliance", "GDPR" |

---

## 3. Quan hệ giữa hai trục

**Course ↔ Subject là M-N** (qua bảng `CourseSubject` — sẽ thêm trong sprint này):

- 1 Course "Toán 12 SFB 2026" → gồm các Subject: "Toán", "Lý", "Hoá"
- 1 Subject "Toán" → có thể nằm trong nhiều Course: "Toán 12 SFB 2026", "Luyện thi ĐH Toán 2026"

**Không có** Course↔Chapter trực tiếp — Course chỉ chỉ định "học những Subject nào", Chapter là chi tiết bên trong Subject.

---

## 4. Rule of thumb — Khi nào dùng cái nào?

```
Câu hỏi: "Cần phân loại theo cái gì?"
│
├─ Liên quan ai học, lớp nào?
│  → Course / Class / ClassMember
│
├─ Liên quan nội dung thuộc đâu?
│  → Category > Subject > Chapter > Question
│
└─ Cross-cutting label (gắn nhiều nơi không theo cây)?
   → Tag
```

**Quy tắc cứng**:

1. **1 Question = 1 Chapter** (không M-N). Cần gắn nhiều Chapter → dùng Tag.
2. **Question.chapterId là source of truth**. KHÔNG denormalize `subjectId` trên Question — query qua JOIN.
3. **Subject.followable = true** — user follow ở mức Subject, không follow Chapter (tránh follow quá nhiều).
4. **Course ↔ Subject là M-N**, không phải Course ⊃ Subject (1 Subject dùng được nhiều Course).
5. **ClassMember snapshot tại exam-attempt** — student rời lớp giữa khoá, attempts cũ giữ classId tại thời điểm thi (không lost).

---

## 5. Anti-patterns (KHÔNG được làm)

| Anti-pattern | Tại sao sai |
|--------------|-----------|
| Để `Question` có cả `topicId` lẫn `chapterId` (denormalize) | Inconsistency ghost bugs. Query JOIN ~5ms là acceptable. |
| Dùng `Course` để gom câu hỏi (Course ⊃ Question trực tiếp) | Course là organizational concept, không phải content concept. Question thuộc Chapter. |
| Cho phép M-N Question↔Chapter | Phá break stats/analytics. Cross-Chapter dùng Tag. |
| User follow Chapter (thay vì Subject) | UX nặng: 1 môn có 10+ chương, follow từng cái phiền. |
| Configurable label "Category" ↔ "Lĩnh vực" runtime | Premature flexibility. Hard-code i18n trong `vi.json`/`en.json`. |
| DB trigger sync `Question.subjectId` ← `Chapter.subjectId` | Trigger ẩn ngoài Prisma schema, biến mất khi `db push`, fail silently với bulk COPY. |

---

## 6. Migration mapping từ schema cũ → mới

| Schema cũ (trước 2026-05) | Schema mới (từ 2026-05) | Ghi chú |
|---------------------------|--------------------------|--------|
| `Topic` model + `topics` table | `Subject` model + `topics` table (giữ tên table) | Chỉ rename Prisma model, không migrate data. |
| `Question.topicId` | `Question.chapterId` | Bỏ `topicId`. Migration 4-phase: dual-write → backfill → enforce NOT NULL. |
| `ExamSection.mode = RANDOM_TOPIC` + `randomTopicId` | `ExamSection.mode = RANDOM_SUBJECT` + `randomSubjectId` (rename) — thêm mới `RANDOM_CHAPTER` + `randomChapterId` | Rename enum value qua `ALTER TYPE`. |
| `PracticeSession.topicIds[]` | `PracticeSession.subjectIds[]` + (new) `chapterIds[]` | Rule: chapterIds override subjectIds khi cả 2 ≠ NULL. |
| `UserTopicFollow` | `UserSubjectFollow` (rename model, giữ table) | User follow ở mức Subject. |
| (chưa có) | `Chapter` model + `chapters` table | Mỗi Subject tự động có 1 chapter mặc định "Chưa phân loại" (`is_default=true`). |

---

## 7. Glossary trans table (UI labels)

Hard-code trong `frontend/*/locales/vi.json`. KHÔNG đọc từ DB.

```json
{
  "taxonomy": {
    "category": "Lĩnh vực",
    "subject": "Môn học",
    "chapter": "Chương",
    "question": "Câu hỏi",
    "tag": "Nhãn",
    "course": "Khoá học",
    "class": "Lớp học"
  }
}
```

Đổi domain (insurance) → fork i18n file. KHÔNG configurable runtime.

---

## See also

- `tasks/2026-05-16-content-taxonomy-subject-chapter/requirements.md` — Spec implementation
- `docs/exam-topic-architecture.md` — Architecture trước refactor (legacy reference)
- `docs/erd-squiz-sfb.md` — ERD đầy đủ
