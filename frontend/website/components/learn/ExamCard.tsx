'use client';

/**
 * ExamCard — học viên xem thẻ đề thi.
 *
 * Dùng ở:
 *   - `/learn/exams` (Thi Thử) — list-mode với filter, sort, search
 *   - `/learn/topics/[slug]` (Phase C) — under sections "Đề chính" / "Đề liên quan"
 *
 * Layout: status pill (top) → tiêu đề + "Mới" badge → user-attempt hint →
 *   meta row (thời lượng / lượt / max) → footer (category badge + CTA).
 *
 * Khi `topicShare` được truyền (mục "Đề liên quan" trên topic page), chip
 * chia sẻ ("Tiếng Anh 60%") xuất hiện cạnh category badge để user hiểu vì
 * sao đề này lọt vào trang topic mặc dù không phải primary.
 *
 * CSS classes (.mxCard*) được định nghĩa trong app/globals.css.
 */

import {
  CheckCircleFilled,
  ClockCircleOutlined,
  FireOutlined,
  HourglassOutlined,
  LockOutlined,
  RightOutlined,
  ThunderboltFilled,
  TrophyOutlined,
  UnlockOutlined,
} from '@ant-design/icons';
import Link from 'next/link';
import { formatExamAvailability } from '@/lib/learn-exam';
import {
  detectExamCategoryKey,
  getExamCategory,
} from '@/lib/exam-category';
import { BookmarkButton } from '@/components/learn/BookmarkButton';

/**
 * Phase E — Top-3 topic phân bổ của đề (từ exam_topic_stats cache, eager-loaded
 * cùng exam list). `sharePct` về dạng string vì Prisma Decimal không
 * tự coerce qua JSON — `parseTopicShare()` ở dưới chuẩn hoá.
 */
export type ExamTopicStatBrief = {
  sharePct: string | number;
  questionCount: number;
  topic: { id: string; name: string; slug: string | null };
};

export type ExamCardData = {
  id: string;
  title: string;
  type: string;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  examDepartments?: { department: { id: string; name: string } }[];
  _count?: { attempts?: number };
  createdAt?: string;
  isBookmarked?: boolean;
  /** Phase A — topic "nhà chính" (null = đề tổng hợp / mix-content). */
  primaryTopicId?: string | null;
  /** Phase E — top-3 topic phân bổ; render chip cho mix exam. */
  topicStats?: ExamTopicStatBrief[];
  /**
   * Pre-computed category key — nếu page đã call detectExamCategoryKey() ở
   * mapping step (vd Thi Thử filter cần category để filter), pass-down để
   * tránh detect lại. Không truyền → component tự detect từ title.
   */
  catKey?: string;
};

export type UserAttemptInfo = {
  completed: number;
  inProgress: boolean;
};

export type TopicShare = {
  questionCount: number;
  sharePct: number;
};

export function ExamCard({
  exam,
  userAttempt,
  isNew,
  topicShare,
}: {
  exam: ExamCardData;
  /** Lịch sử lượt làm của user (drives "Tiếp tục / Làm lại" CTA + hint). */
  userAttempt: UserAttemptInfo | null;
  /** Đề mới (trong cửa sổ N ngày) — hiển thị badge "Mới" inline với title. */
  isNew: boolean;
  /** Phase C — chip phân bổ "Tiếng Anh 60%" cho mục "Đề liên quan" trên topic page. */
  topicShare?: TopicShare | null;
}) {
  const catKey = exam.catKey ?? detectExamCategoryKey(exam.title);
  const cat = getExamCategory(catKey);
  const avail = formatExamAvailability(exam.availableFrom, exam.availableUntil);
  const mins = exam.timeLimitMins ?? 0;
  const att = exam._count?.attempts ?? 0;
  const locked = !avail.canStart;

  // Strip "SEED: " prefix for display (data từ seed/import — không nên rò rỉ ra UI)
  const displayTitle = exam.title.replace(/^SEED:\s*/i, '');

  // Time-bar color tier — tô màu icon thời gian theo độ dài để scan nhanh
  const timeTier =
    mins === 0 ? null : mins <= 20 ? 'short' : mins <= 30 ? 'mid' : 'long';

  return (
    <div
      className={`mxCard${locked ? ' mxCardLocked' : ''}`}
      style={{ position: 'relative' }}
    >
      <BookmarkButton
        examId={exam.id}
        initialBookmarked={exam.isBookmarked ?? false}
        style={{ position: 'absolute', top: 12, right: 12, zIndex: 2 }}
      />

      {/* status pill — open / locked signal at a glance */}
      <div className="mxCardTop">
        {locked ? (
          <span
            className="mxCardStatus mxCardStatusLocked"
            title={avail.detail || undefined}
          >
            <LockOutlined /> {avail.shortLabel || 'Đóng'}
          </span>
        ) : (
          <span className="mxCardStatus mxCardStatusOpen">
            <UnlockOutlined /> Đang mở
          </span>
        )}
      </div>

      {/* title — optional "Mới" badge inline */}
      <p className="mxCardTitle">
        {isNew && (
          <span className="mxCardNewBadge" aria-label="Đề thi mới">
            <ThunderboltFilled /> Mới
          </span>
        )}
        {displayTitle}
      </p>

      {/* user-attempt hint — in-progress takes priority over completed */}
      {userAttempt && (userAttempt.inProgress || userAttempt.completed > 0) && (
        <div
          className={`mxCardUserHint${userAttempt.inProgress ? ' mxCardUserHint--progress' : ''}`}
        >
          {userAttempt.inProgress ? (
            <>
              <HourglassOutlined /> Bạn có lượt đang làm
            </>
          ) : (
            <>
              <CheckCircleFilled /> Đã hoàn thành {userAttempt.completed} lần
            </>
          )}
        </div>
      )}

      {/* meta — time duration, attempts count, max attempts */}
      <div className="mxCardMeta">
        {mins > 0 && (
          <span
            className={`mxCardMetaItem mxCardMetaTime mxCardMetaTime--${timeTier}`}
          >
            <ClockCircleOutlined />
            {mins} phút
          </span>
        )}
        {att > 0 && (
          <span className="mxCardMetaItem mxCardMetaPopular">
            <FireOutlined />
            {att.toLocaleString('vi-VN')} lượt
          </span>
        )}
        {exam.maxAttemptsPerUser != null && (
          <span className="mxCardMetaItem">
            <TrophyOutlined />
            {exam.maxAttemptsPerUser} lần thi
          </span>
        )}
      </div>

      {/* footer: badge bên trái — phụ thuộc context:
          (a) topicShare có truyền (Phase C — tab "Đề liên quan" trên topic page)
              → category + chip "60% liên quan"
          (b) đề tổng hợp + có topicStats (Phase E — Thi Thử filter "Đề tổng hợp")
              → "Tổng hợp" + top 2 topic chips với %
          (c) mặc định → category chip duy nhất
          CTA luôn ở bên phải. */}
      <div className="mxCardFoot">
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
            minWidth: 0,
            flex: '1 1 auto',
          }}
        >
          {renderFooterBadges({ exam, cat, topicShare })}
        </div>
        <Link
          href={locked ? '#' : `/learn/attempt/start?examId=${exam.id}`}
          className="mxCardCta"
          aria-disabled={locked}
          onClick={(e) => {
            if (locked) e.preventDefault();
          }}
          tabIndex={locked ? -1 : 0}
        >
          <button
            type="button"
            className={`mxCardBtn${locked ? ' mxCardBtnDisabled' : ''}`}
            disabled={locked}
          >
            {locked
              ? 'Chưa mở'
              : userAttempt?.inProgress
                ? 'Tiếp tục'
                : userAttempt && userAttempt.completed > 0
                  ? 'Làm lại'
                  : 'Bắt đầu thi'}
            {!locked && <RightOutlined style={{ fontSize: 10 }} />}
          </button>
        </Link>
      </div>
    </div>
  );
}

// ─── helpers ────────────────────────────────────────────────────────────────────

/**
 * Bộ tone màu cho các badge ở footer — tách 1 chỗ để không scatter rgba(...)
 * literals khắp file. Khi rebrand chỉ cần đổi tại đây.
 */
const BADGE_TONES = {
  /** Chip "X% liên quan" trên topic page tab "Đề liên quan". */
  related: {
    bg: 'rgba(29,143,207,0.08)',
    fg: '#1d8fcf',
    border: 'rgba(29,143,207,0.25)',
  },
  /** Chip "Tổng hợp" trên đề mix-content. */
  mix: {
    bg: 'rgba(124,58,237,0.10)',
    fg: '#7c3aed',
    border: 'rgba(124,58,237,0.30)',
  },
  /** Chip topic-share neutral (TopicName 60%) cho mỗi topic của đề mix. */
  neutral: {
    bg: 'rgba(15,23,42,0.04)',
    fg: 'var(--ink-700)',
    border: 'rgba(15,23,42,0.10)',
  },
} as const;

/**
 * Ngưỡng FE — bỏ chip topic có share dưới giá trị này. Phải khớp với
 * `DUST_TOPIC_THRESHOLD_PCT` ở backend (`exams.service.ts`). Backend đã filter
 * khi eager-load `topicStats`, FE chỉ là lớp phòng hờ + safety nếu schema drift.
 */
const MIN_TOPIC_CHIP_SHARE_PCT = 5;

/** Số chip topic tối đa hiển thị trên đề mix (sau "Tổng hợp" badge). */
const MIX_TOPIC_CHIPS = 2;

/** Coerce sharePct về number — Prisma trả về dạng string từ Decimal type. */
function parseSharePct(v: string | number): number {
  return typeof v === 'number' ? v : Number(v) || 0;
}

/**
 * Quy tắc badges ở footer (xem comment chỗ gọi để hiểu 3 case).
 * Trả mảng JSX để render trong row flex bên trái CTA.
 */
function renderFooterBadges({
  exam,
  cat,
  topicShare,
}: {
  exam: ExamCardData;
  cat: ReturnType<typeof getExamCategory>;
  topicShare?: TopicShare | null;
}): React.ReactNode {
  // (a) Topic page "Đề liên quan" — show category + topic-share chip
  if (topicShare) {
    return (
      <>
        <span
          className="mxCardCatBadge"
          style={{
            background: cat.bg,
            color: cat.color,
            borderColor: cat.border,
          }}
        >
          {cat.label}
        </span>
        <span
          className="mxCardCatBadge"
          style={{
            background: BADGE_TONES.related.bg,
            color: BADGE_TONES.related.fg,
            borderColor: BADGE_TONES.related.border,
          }}
          title={`${topicShare.questionCount} câu thuộc chủ đề này`}
        >
          {topicShare.sharePct.toFixed(0)}% liên quan
        </span>
      </>
    );
  }

  // (b) Đề tổng hợp (mix) — replace category với "Tổng hợp" + top topic chips.
  //     Chỉ áp dụng khi:
  //       1. primaryTopicId === null (admin chưa set hoặc auto-pick → null)
  //       2. có ≥ 2 topicStats — đủ data để gọi là "tổng hợp" có ý nghĩa
  const isMix = exam.primaryTopicId == null;
  const stats = (exam.topicStats ?? [])
    .map((s) => ({ ...s, sharePct: parseSharePct(s.sharePct) }))
    .filter((s) => s.sharePct >= MIN_TOPIC_CHIP_SHARE_PCT)
    .slice(0, MIX_TOPIC_CHIPS);

  if (isMix && stats.length >= 2) {
    return (
      <>
        <span
          className="mxCardCatBadge"
          style={{
            background: BADGE_TONES.mix.bg,
            color: BADGE_TONES.mix.fg,
            borderColor: BADGE_TONES.mix.border,
          }}
          title="Đề có nội dung trải đều nhiều chủ đề (không topic nào ≥ 40%)"
        >
          Tổng hợp
        </span>
        {stats.map((s) => (
          <span
            key={s.topic.id}
            className="mxCardCatBadge"
            style={{
              background: BADGE_TONES.neutral.bg,
              color: BADGE_TONES.neutral.fg,
              borderColor: BADGE_TONES.neutral.border,
              fontWeight: 500,
              maxWidth: 140,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={`${s.topic.name} — ${s.questionCount} câu (${s.sharePct.toFixed(1)}%)`}
          >
            {s.topic.name.replace(/^SEED:\s*/i, '')} {s.sharePct.toFixed(0)}%
          </span>
        ))}
      </>
    );
  }

  // (c) Mặc định — category chip duy nhất
  return (
    <span
      className="mxCardCatBadge"
      style={{
        background: cat.bg,
        color: cat.color,
        borderColor: cat.border,
      }}
    >
      {cat.label}
    </span>
  );
}
