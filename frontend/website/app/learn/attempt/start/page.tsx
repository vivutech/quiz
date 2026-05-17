'use client';

import {
  ArrowLeftOutlined,
  BookOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  ExclamationCircleOutlined,
  FileTextOutlined,
  InfoCircleOutlined,
  PlayCircleOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Alert, Button, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { apiFetch, getSessionUser } from '@/lib/api';
import { isAttemptStillActive } from '@/lib/learn-exam';
import {
  ErrorState,
  LoadingPlaceholder,
  PageShell,
} from '@/components/learn/shell';

// ─── types ────────────────────────────────────────────────────────────────────

type ExamSection = {
  id: string;
  code: string;
  title: string;
  instruction: string | null;
  timeLimitMins: number | null;
  /**
   * Phase X — section composition mode quyết định "câu hỏi đến từ đâu":
   *   STATIC          → count = số ExamQuestion(questionId) trong section
   *   RANDOM_TOPIC    → count = randomCount (sample tại runtime, không có slot)
   *   RANDOM_CURATED  → count = pickCount (lấy K từ pool, không phải toàn pool)
   */
  mode: 'STATIC' | 'RANDOM_TOPIC' | 'RANDOM_CURATED';
  pickCount: number | null;
  randomCount: number | null;
};

type ExamQuestion = {
  id: string;
  questionId: string | null;
  section?: { id: string; code: string; title: string } | null;
};

type ExamInfo = {
  id: string;
  title: string;
  type: string;
  status: string;
  timeLimitMins: number | null;
  maxAttemptsPerUser: number | null;
  displayMode: string;
  instruction: string | null;
  contestId: string | null;
  sections: ExamSection[];
  examQuestions: ExamQuestion[];
  /**
   * Phase X — backend trả về expected count (section-aware). Source-of-truth
   * cho hiển thị tổng số câu, không tính từ examQuestions.length.
   */
  questionCount: number;
};

type AttemptItem = {
  id: string;
  examId: string;
  status: string;
  startTime: string;
  exam: { id: string; title: string; timeLimitMins?: number | null };
};

// ─── helpers ──────────────────────────────────────────────────────────────────

function examTypeLabel(type: string): string {
  switch (type) {
    case 'MOCK': return 'Thi thử';
    case 'PRACTICE': return 'Ôn luyện';
    case 'CONTEST': return 'Cuộc thi';
    default: return type;
  }
}

function examTypeColor(type: string): string {
  switch (type) {
    case 'MOCK': return 'blue';
    case 'PRACTICE': return 'green';
    case 'CONTEST': return 'orange';
    default: return 'default';
  }
}

function displayModeLabel(mode: string): string {
  switch (mode) {
    case 'ONE_BY_ONE': return 'Từng câu một';
    case 'ALL_IN_ONE': return 'Toàn bộ bài';
    default: return mode;
  }
}

/**
 * Phase X — Đếm số câu mà thí sinh sẽ THẤY trong section (= "câu kỳ vọng"):
 *   STATIC          → count slot có questionId (đề cố định)
 *   RANDOM_TOPIC    → randomCount (sample từ topic tại runtime)
 *   RANDOM_CURATED  → pickCount (lấy K từ pool M, K ≤ M)
 *
 * KHÔNG đếm theo `examQuestions.length` của section vì:
 *   - RANDOM_TOPIC không có examQuestion rows → sai = 0
 *   - RANDOM_CURATED count toàn pool (M) → over-count, đáng ra chỉ K mỗi lượt
 */
function countQuestionsForSection(
  section: ExamSection,
  allQuestions: ExamQuestion[],
): number {
  if (section.mode === 'STATIC') {
    return allQuestions.filter(
      (q) => q.section?.id === section.id && q.questionId,
    ).length;
  }
  if (section.mode === 'RANDOM_TOPIC') {
    return section.randomCount ?? 0;
  }
  if (section.mode === 'RANDOM_CURATED') {
    return section.pickCount ?? 0;
  }
  return 0;
}

function totalQuestions(exam: ExamInfo): number {
  // Backend là source-of-truth; fallback tính client-side phòng khi field thiếu.
  if (typeof exam.questionCount === 'number') return exam.questionCount;
  return exam.sections.reduce(
    (acc, sec) => acc + countQuestionsForSection(sec, exam.examQuestions),
    0,
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────

type PageState = 'loading' | 'ready' | 'starting' | 'error';

function StartInner() {
  const sp = useSearchParams();
  const examId = sp?.get('examId') ?? null;
  const router = useRouter();

  const [pageState, setPageState]       = useState<PageState>('loading');
  const [examInfo, setExamInfo]         = useState<ExamInfo | null>(null);
  const [resumeId, setResumeId]         = useState<string | null>(null);   // IN_PROGRESS on THIS exam
  const [activeOther, setActiveOther]   = useState<AttemptItem | null>(null); // IN_PROGRESS on DIFFERENT exam
  const [loadError, setLoadError]       = useState<string | null>(null);
  const [startError, setStartError]     = useState<string | null>(null);

  // Teacher/Admin landing on this page is implicitly in PREVIEW mode —
  // the backend automatically marks any non-STUDENT attempt as isPreview.
  const isPreviewMode = useMemo(() => {
    const u = getSessionUser();
    return !!u && u.role !== 'STUDENT';
  }, []);

  useEffect(() => {
    if (!examId) {
      setLoadError('Thiếu mã đề (examId).');
      setPageState('error');
      return;
    }
    let cancelled = false;
    (async () => {
      setPageState('loading');
      try {
        const [exam, attempts] = await Promise.all([
          apiFetch<ExamInfo>(`/exams/${examId}`),
          apiFetch<AttemptItem[]>('/attempts/me'),
        ]);
        if (cancelled) return;

        setExamInfo(exam);

        const inProgress = attempts.filter((a) => a.status === 'IN_PROGRESS');
        const same  = inProgress.find((a) => a.examId === examId);
        // Bài thi cũ chỉ block nếu nó còn thời gian. Nếu đã quá time-limit
        // thì BE sẽ auto-submit khi user bấm Bắt đầu — không cần cảnh báo.
        const other = inProgress.find(
          (a) =>
            a.examId !== examId &&
            isAttemptStillActive({ startTime: a.startTime, timeLimitMins: a.exam?.timeLimitMins }),
        );

        if (same)  setResumeId(same.id);
        if (other) setActiveOther(other);

        setPageState('ready');
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : 'Không tải được thông tin đề thi');
          setPageState('error');
        }
      }
    })();
    return () => { cancelled = true; };
  }, [examId]);

  const handleStart = async () => {
    if (!examId) return;
    setPageState('starting');
    setStartError(null);
    try {
      const att = await apiFetch<{ id: string }>(`/exams/${examId}/attempts/start`, { method: 'POST' });
      router.replace(`/learn/attempt/${att.id}`);
    } catch (e) {
      setPageState('ready');
      setStartError(e instanceof Error ? e.message : 'Không thể bắt đầu bài thi');
    }
  };

  // ── contest exam guard ──
  // Đề thuộc cuộc thi là internal exam — không cho học viên start trực
  // tiếp, mà điều hướng sang trang Cuộc thi để gộp rule thời gian + BXH.
  // Giáo viên/admin (preview mode) được phép start trực tiếp để test đề.
  if (
    !isPreviewMode &&
    examInfo &&
    (examInfo.contestId || examInfo.type === 'CONTEST')
  ) {
    return (
      <div className="examWelcomeWrap">
        <Link href="/learn" className="examWelcomeBack">
          <ArrowLeftOutlined />
          <span>Danh sách đề thi</span>
        </Link>
        <div className="examWelcomeCard">
          <Alert
            type="info"
            showIcon
            message="Đề này thuộc một cuộc thi"
            description={
              <>
                Để tham gia, vui lòng mở trang{' '}
                <strong>Cuộc thi</strong> — nơi hiển thị đầy đủ thời gian,
                thể lệ và bảng xếp hạng.
              </>
            }
            style={{ borderRadius: 10 }}
          />
          <div className="examWelcomeActions">
            <Link href="/learn">
              <Button size="large" icon={<ArrowLeftOutlined />} className="examWelcomeBackBtn">
                Quay lại
              </Button>
            </Link>
            <Link href="/learn/contest">
              <Button
                type="primary"
                size="large"
                icon={<PlayCircleOutlined />}
                className="examWelcomeStartBtn"
              >
                Vào trang Cuộc thi
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ── error state ──
  if (pageState === 'error') {
    return (
      <PageShell>
        <ErrorState
          title="Không tải được thông tin đề thi"
          description={loadError ?? undefined}
          action={
            <Link href="/learn">
              <Button icon={<ArrowLeftOutlined />}>Về danh sách đề</Button>
            </Link>
          }
        />
      </PageShell>
    );
  }

  // ── loading state ──
  if (pageState === 'loading' || !examInfo) {
    return (
      <PageShell>
        <LoadingPlaceholder size="lg" message="Đang tải thông tin bài thi…" />
      </PageShell>
    );
  }

  // ── ready / starting ──
  const qCount      = totalQuestions(examInfo);
  const hasSections = examInfo.sections.length > 1;
  const isStarting  = pageState === 'starting';
  const blocked     = !!activeOther;

  return (
    <div className="examWelcomeWrap">

      {/* ── back ── */}
      <Link href="/learn" className="examWelcomeBack">
        <ArrowLeftOutlined />
        <span>Danh sách đề thi</span>
      </Link>

      <div className="examWelcomeCard">

        {/* ── header ──
            INTENTIONALLY NOT migrated to PageHero. This is a pre-flight
            cockpit for an exam attempt — badges + title + instruction +
            stats in one tight visual unit. The shared PageHero gives
            (icon, eyebrow, title, subtitle, actions) which doesn't cover
            "stats-row inside the hero". Keep the bespoke examWelcome*
            classes scoped to this single page. */}
        <div className="examWelcomeHeader">
          <div className="examWelcomeBadges">
            <Tag color={examTypeColor(examInfo.type)} style={{ borderRadius: 6, fontWeight: 600 }}>
              {examTypeLabel(examInfo.type)}
            </Tag>
            <Tag color="default" style={{ borderRadius: 6 }}>
              {displayModeLabel(examInfo.displayMode)}
            </Tag>
          </div>

          <Typography.Title level={2} className="examWelcomeTitle">
            {examInfo.title}
          </Typography.Title>

          {examInfo.instruction && (
            <Typography.Paragraph className="examWelcomeInstruction">
              {examInfo.instruction}
            </Typography.Paragraph>
          )}
        </div>

        {/* ── stats ── */}
        <div className="examWelcomeStats">
          <div className="examWelcomeStat examWelcomeStatQuestions">
            <FileTextOutlined className="examWelcomeStatIcon" />
            <div className="examWelcomeStatBody">
              <span className="examWelcomeStatValue">{qCount}</span>
              <span className="examWelcomeStatLabel">câu hỏi</span>
            </div>
          </div>

          {examInfo.timeLimitMins ? (
            <div className="examWelcomeStat examWelcomeStatTime">
              <ClockCircleOutlined className="examWelcomeStatIcon" />
              <div className="examWelcomeStatBody">
                <span className="examWelcomeStatValue">{examInfo.timeLimitMins}</span>
                <span className="examWelcomeStatLabel">phút</span>
              </div>
            </div>
          ) : null}

          {hasSections && (
            <div className="examWelcomeStat examWelcomeStatSections">
              <BookOutlined className="examWelcomeStatIcon" />
              <div className="examWelcomeStatBody">
                <span className="examWelcomeStatValue">{examInfo.sections.length}</span>
                <span className="examWelcomeStatLabel">phần thi</span>
              </div>
            </div>
          )}

          {examInfo.maxAttemptsPerUser ? (
            <div className="examWelcomeStat examWelcomeStatAttempts">
              <CheckCircleOutlined className="examWelcomeStatIcon" />
              <div className="examWelcomeStatBody">
                <span className="examWelcomeStatValue">{examInfo.maxAttemptsPerUser}</span>
                <span className="examWelcomeStatLabel">lượt thi</span>
              </div>
            </div>
          ) : null}
        </div>

        {/* ── section breakdown ── */}
        {hasSections && (
          <div className="examWelcomeSections">
            <div className="examWelcomeSectionsLabel">
              <InfoCircleOutlined /> Cấu trúc bài thi
            </div>
            <div className="examWelcomeSectionList">
              {examInfo.sections.map((sec, idx) => {
                const n = countQuestionsForSection(sec, examInfo.examQuestions);
                const modeHint =
                  sec.mode === 'RANDOM_TOPIC'
                    ? 'Random theo môn học'
                    : sec.mode === 'RANDOM_CURATED'
                      ? `Bốc ngẫu nhiên ${sec.pickCount ?? '?'} câu trong pool`
                      : null;
                return (
                  <div key={sec.id} className="examWelcomeSectionRow">
                    <span className="examWelcomeSectionIdx">{idx + 1}</span>
                    <div className="examWelcomeSectionBody">
                      <span className="examWelcomeSectionName">{sec.title}</span>
                      {modeHint && (
                        <span className="examWelcomeSectionDesc" style={{ color: 'var(--ink-500)', fontStyle: 'italic' }}>
                          {modeHint}
                        </span>
                      )}
                      {sec.instruction && (
                        <span className="examWelcomeSectionDesc">{sec.instruction}</span>
                      )}
                    </div>
                    <div className="examWelcomeSectionMeta">
                      {n > 0 && <span className="examWelcomeSectionQ">{n} câu</span>}
                      {sec.timeLimitMins && (
                        <span className="examWelcomeSectionTime">{sec.timeLimitMins} phút</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── important notes ── */}
        <div className="examWelcomeNotes">
          <div className="examWelcomeNotesLabel">
            <ExclamationCircleOutlined /> Lưu ý quan trọng
          </div>
          <ul className="examWelcomeNoteList">
            <li>
              Đồng hồ đếm ngược bắt đầu <strong>ngay khi bạn nhấn Bắt Đầu</strong>.
            </li>
            {examInfo.timeLimitMins && (
              <li>
                Hết <strong>{examInfo.timeLimitMins} phút</strong>, hệ thống tự động nộp bài.
              </li>
            )}
            <li>Không mở thêm bài thi khác khi đang làm bài — hệ thống sẽ từ chối.</li>
            <li>Câu trả lời được lưu tự động liên tục — không cần nhấn lưu thủ công.</li>
            {examInfo.displayMode === 'ONE_BY_ONE' && (
              <li>
                Bài thi hiển thị <strong>từng câu</strong> — dùng thanh điều hướng để chuyển câu.
              </li>
            )}
          </ul>
        </div>

        {/* ── preview-mode banner for teacher/admin ── */}
        {isPreviewMode && (
          <Alert
            type="warning"
            showIcon
            message="Chế độ thi thử (Preview) — dành cho giáo viên/admin"
            description={
              <span>
                Bạn đang chuẩn bị chạy đề ở chế độ <strong>kiểm tra</strong>.
                Lượt thi này <strong>không tính vào BXH/thống kê</strong>,
                không bị giới hạn cửa sổ thời gian, phòng ban, hay số lượt
                tối đa. Có thể chạy đi chạy lại để kiểm tra đề trước khi mở
                cho học viên.
              </span>
            }
            style={{ borderRadius: 10 }}
          />
        )}

        {/* ── alerts ── */}
        {activeOther && (
          <Alert
            type="warning"
            showIcon
            icon={<WarningOutlined />}
            message="Bạn đang có bài thi khác chưa hoàn thành"
            description={
              <span>
                Bài <strong>"{activeOther.exam?.title ?? 'đang diễn ra'}"</strong> vẫn chưa nộp.{' '}
                Vui lòng nộp bài đó trước khi bắt đầu bài mới.{' '}
                <Button
                  type="link"
                  style={{ padding: 0, height: 'auto' }}
                  onClick={() => router.push(`/learn/attempt/${activeOther.id}`)}
                >
                  Quay lại nộp bài →
                </Button>
              </span>
            }
            style={{ borderRadius: 10 }}
          />
        )}

        {resumeId && (
          <Alert
            type="info"
            showIcon
            message="Bài thi đang tiếp tục"
            description="Bạn đã mở bài thi này trước đó. Nhấn Tiếp Tục để quay lại làm bài."
            style={{ borderRadius: 10 }}
          />
        )}

        {startError && (
          <Alert
            type="error"
            showIcon
            closable
            message="Không thể bắt đầu bài thi"
            description={startError}
            onClose={() => setStartError(null)}
            style={{ borderRadius: 10 }}
          />
        )}

        {/* ── actions ── */}
        <div className="examWelcomeActions">
          <Link href="/learn">
            <Button size="large" icon={<ArrowLeftOutlined />} className="examWelcomeBackBtn">
              Quay lại
            </Button>
          </Link>

          {resumeId ? (
            <Button
              type="primary"
              size="large"
              icon={<PlayCircleOutlined />}
              className="examWelcomeStartBtn"
              onClick={() => router.push(`/learn/attempt/${resumeId}`)}
            >
              Tiếp Tục Bài Thi
            </Button>
          ) : (
            <Button
              type="primary"
              size="large"
              icon={<PlayCircleOutlined />}
              className="examWelcomeStartBtn"
              loading={isStarting}
              disabled={blocked}
              onClick={handleStart}
            >
              {isStarting
                ? 'Đang khởi tạo…'
                : isPreviewMode
                  ? 'Bắt Đầu Thi Thử (Preview)'
                  : 'Bắt Đầu Thi'}
            </Button>
          )}
        </div>

      </div>
    </div>
  );
}

export default function StartAttemptPage() {
  return (
    <Suspense
      fallback={
        <PageShell>
          <LoadingPlaceholder size="lg" message="Đang tải…" />
        </PageShell>
      }
    >
      <StartInner />
    </Suspense>
  );
}
