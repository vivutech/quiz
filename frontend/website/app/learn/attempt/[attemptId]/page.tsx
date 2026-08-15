'use client';

import { CheckCircleFilled, ClockCircleOutlined, CloseCircleFilled, ExpandOutlined, FileSearchOutlined, MinusCircleOutlined, SaveOutlined, SendOutlined, TrophyFilled, UnorderedListOutlined, UploadOutlined } from '@ant-design/icons';
import { App, Alert, Button, Card, Checkbox, Col, Drawer, Dropdown, Grid, Progress, Input, Radio, Row, Skeleton, Space, Tag, Typography, Upload } from 'antd';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, getToken, presignUpload, registerSubmission } from '@/lib/api';
import { createAttemptsSocket } from '@/lib/realtime';
import { useAntiCheat, type AntiCheatEventType } from '@/hooks/useAntiCheat';
import type { Socket } from 'socket.io-client';
import { PageHeader } from '@/components/learn/PageHeader';
import Image from 'next/image';
import dynamic from 'next/dynamic';

// PA-3: TipTap RichTextEditor + RichTextRenderer lazy-loaded để tránh
// bundle KaTeX + mathlive trong initial page load. Cả 2 đều client-only
// vì TipTap dùng ProseMirror DOM, mathlive là Web Component.
const RichTextEditor = dynamic(() => import('@/components/editor/RichTextEditor'), { ssr: false });
const RichTextRenderer = dynamic(() => import('@/components/editor/RichTextRenderer'), { ssr: false });

const CLIENT_META = '__client' as const;

type ClientMeta = {
  currentEaqId?: string;
  lastTouchedAt?: string;
  lastSavedAt?: string;
};

type Snap = {
  type?: string;
  content?: string;
  options?: unknown;
  correctAnswer?: unknown;
};

type Section = { id: string; code: string; title: string; orderIndex: number };

type Eaq = {
  id: string;
  questionId: string;
  orderIndex: number;
  snapshot: Snap | null;
  /**
   * Phase 6 — Option shuffle. Permutation của options được tạo khi attempt
   * start; null = không shuffle (giữ thứ tự gốc). FE apply để render shuffled
   * + map answer back trước khi lưu (snapshot.correctAnswer giữ nguyên gốc).
   */
  optionOrder?: number[] | null;
  points: string;
  /**
   * Section relation lưu trực tiếp trên EAQ. Ưu tiên cái này — backend đảm bảo
   * set cho mọi mode (STATIC / RANDOM_CURATED / RANDOM_TOPIC). Fallback về
   * examQuestion.section cho legacy data trước migration `eaq_section_id`.
   */
  section?: Section | null;
  examQuestion?: {
    id: string;
    section: Section | null;
    group?: { id: string; code: string; pickCount: number } | null;
  } | null;
};

/** Phase 4 — kết quả lên/xuống Level, đính kèm khi exam.type = LEVEL_ASSESSMENT. */
type LevelResult = {
  changeType: 'PLACEMENT' | 'PROMOTE' | 'DEMOTE' | 'KEEP' | 'MANUAL' | string;
  fromLevel: { id: string; code: string; name: string } | null;
  toLevel: { id: string; code: string; name: string };
};

type AttemptRes = {
  id: string;
  status: string;
  startTime?: string;
  /** True when this attempt is a teacher/admin "test drive" of the exam. */
  isPreview?: boolean;
  /**
   * True khi đề có `revealAnswersAfterSubmit=false` (hoặc `revealAnswersAt` chưa đến).
   * Backend đã strip correctAnswer + isCorrect + teacherComment trong response.
   * Frontend chỉ cần hiện banner thông báo cho học viên.
   */
  answersHidden?: boolean;
  answersState: Record<string, unknown>;
  exam: {
    title: string;
    type?: string;
    displayMode: string;
    timeLimitMins?: number | null;
    revealAnswersAfterSubmit?: boolean;
    revealAnswersAt?: string | null;
    /** Theme preset key chọn ở CMS (slate / ocean / forest / ...). Null = default. */
    themePreset?: string | null;
  };
  examAttemptQuestions: Eaq[];
  totalScore?: string | null;
  attemptDetails?: {
    id: string;
    questionId: string;
    examAttemptQuestionId?: string | null;
    studentAnswer?: unknown;
    scoreEarned?: string | null;
    isCorrect?: boolean | null;
    teacherComment?: string | null;
  }[];
  submissionFiles?: { id: string; questionId: string; fileName: string; storageUrl: string }[];
  levelResult?: LevelResult | null;
};

/** Phase 4 — nhãn/màu cho từng loại thay đổi Level (khớp history/[attemptId]). */
const LEVEL_CHANGE_META: Record<string, { label: string; emoji: string; color: string; bg: string }> = {
  PLACEMENT: { label: 'Xếp Level lần đầu', emoji: '🎯', color: '#1d8fcf', bg: 'linear-gradient(135deg, rgba(29,143,207,0.10), rgba(255,255,255,0.98))' },
  PROMOTE: { label: 'Lên Level', emoji: '🚀', color: '#16a34a', bg: 'linear-gradient(135deg, rgba(34,197,94,0.10), rgba(255,255,255,0.98))' },
  DEMOTE: { label: 'Xuống Level', emoji: '📉', color: '#dc2626', bg: 'linear-gradient(135deg, rgba(239,68,68,0.08), rgba(255,255,255,0.98))' },
  KEEP: { label: 'Giữ nguyên Level', emoji: '✅', color: '#64748b', bg: 'linear-gradient(135deg, rgba(100,116,139,0.08), rgba(255,255,255,0.98))' },
  MANUAL: { label: 'HR gán Level', emoji: '🛠️', color: '#7c3aed', bg: 'linear-gradient(135deg, rgba(124,58,237,0.08), rgba(255,255,255,0.98))' },
};

function optionLetters(n: number) {
  return Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
}

/**
 * Normalize bất kỳ format options nào về string[] để render.
 * Hỗ trợ: string[], { key, label }[], { id, text }[] (seed format).
 */
function normalizeOptsToLabels(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const first = raw[0];
  if (typeof first === 'string') return raw as string[];
  if (typeof first === 'object' && first !== null) {
    if ('label' in first) return (raw as { label: string }[]).map((o) => o.label);
    if ('text' in first)  return (raw as { text:  string }[]).map((o) => o.text);
  }
  return [];
}

/**
 * Phase 6 — Option shuffle: apply permutation `optionOrder` lên array options
 * gốc để render theo thứ tự đã shuffle. `displayed[i] = options[optionOrder[i]]`.
 */
function applyOptionOrder<T>(options: T[], order: number[] | null | undefined): T[] {
  if (!order || !Array.isArray(order) || order.length !== options.length) {
    return options;
  }
  return order.map((origIdx) => options[origIdx]);
}

/**
 * Map displayed letter (vd "B") về original letter trước khi lưu vào answersState.
 * Backend grading so sánh với snapshot.correctAnswer (giữ nguyên thứ tự gốc) →
 * cần convert để grading đúng.
 *
 * Vd: optionOrder = [2, 0, 3, 1], student chọn "B" (displayed pos 1)
 *  → original index = order[1] = 0 → original letter = "A"
 */
function displayedLetterToOriginal(
  displayedLetter: string,
  order: number[] | null | undefined,
): string {
  if (!order || !Array.isArray(order)) return displayedLetter;
  const displayedIdx = displayedLetter.charCodeAt(0) - 65;
  if (displayedIdx < 0 || displayedIdx >= order.length) return displayedLetter;
  const originalIdx = order[displayedIdx];
  return String.fromCharCode(65 + originalIdx);
}

/**
 * Inverse: original letter → displayed letter. Dùng khi load lại attempt cũ
 * (answer đã lưu ở original space) và cần render checkbox/radio có sẵn pick.
 */
function originalLetterToDisplayed(
  originalLetter: string,
  order: number[] | null | undefined,
): string {
  if (!order || !Array.isArray(order)) return originalLetter;
  const originalIdx = originalLetter.charCodeAt(0) - 65;
  const displayedIdx = order.indexOf(originalIdx);
  if (displayedIdx < 0) return originalLetter;
  return String.fromCharCode(65 + displayedIdx);
}

// Exam theme — resolved from `exam.themePreset` admin-picked key (NOT from title
// prefix anymore). Old prefix-based mapping was unpredictable + unconfigurable.
import { resolveExamTheme, type ThemePreset } from '@/lib/exam-theme-presets';
import { useExamThemes } from '@/lib/public-config';

type ExamTheme = ThemePreset;

/**
 * Lớp ảnh nền render đè lên gradient với opacity admin set ở CMS.
 *
 * Render absolute ngay sau parent (cần parent có `position: relative`); ảnh
 * cover toàn diện tích, không nhận pointer event, để các UI element absolute
 * khác (nav, badge, …) vẫn click được.
 */
function ExamThemeBgOverlay({ theme }: { theme: ExamTheme }) {
  if (!theme.bgImageUrl) return null;
  const opacity = typeof theme.bgImageOpacity === 'number' ? theme.bgImageOpacity : 0.3;
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `url("${theme.bgImageUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        opacity,
        pointerEvents: 'none',
        zIndex: 0,
        borderRadius: 'inherit',
      }}
    />
  );
}

function formatCountdown(totalSec: number) {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getClientMeta(v: Record<string, unknown>): ClientMeta {
  const raw = v[CLIENT_META];
  if (raw && typeof raw === 'object') return raw as ClientMeta;
  return {};
}

function fmtAnswer(v: unknown): string {
  if (v === undefined || v === null) return '—';
  if (Array.isArray(v)) return v.map(String).join(', ');
  if (typeof v === 'string') return v;
  // PA-3: ESSAY answer giờ là { richHtml, text } object. Format theo plain text
  // (text field) cho review mode TextInline; nếu cần render rich → component
  // riêng tự đọc richHtml.
  if (typeof v === 'object') {
    const o = v as { text?: unknown; richHtml?: unknown };
    if (typeof o.text === 'string' && o.text.trim()) return o.text;
    if (typeof o.richHtml === 'string') {
      // Strip HTML tags cho display fallback — KHÔNG bypass sanitize, chỉ
      // tránh hiển thị `<p>...</p>` literal.
      return o.richHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }
  }
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

/** Extract richHtml từ answer value cho rendering trong review mode. */
function extractRichHtml(v: unknown): string | null {
  if (v && typeof v === 'object' && 'richHtml' in (v as Record<string, unknown>)) {
    const r = (v as { richHtml?: unknown }).richHtml;
    return typeof r === 'string' && r.trim() ? r : null;
  }
  return null;
}

/**
 * Stat tile in the post-submission summary panel.
 *
 * All tiles are flex:1 in a CSS grid → equal width regardless of digit count.
 * Status color is applied ONLY to the icon + number (not background) to keep
 * the panel calm while still communicating state at a glance.
 */
function StatTile({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: number;
  icon?: React.ReactNode;
  color: string;
}) {
  return (
    <div
      style={{
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: 12,
        padding: '12px 8px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 78,
        gap: 4,
      }}
    >
      {icon && (
        <span style={{ color, fontSize: 16, lineHeight: 1 }}>{icon}</span>
      )}
      <span
        style={{
          color,
          fontSize: 24,
          fontWeight: 800,
          lineHeight: 1,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </span>
      <span
        style={{
          color: '#64748b',
          fontSize: 11,
          fontWeight: 500,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
        }}
      >
        {label}
      </span>
    </div>
  );
}

/**
 * Status badge for question card header — single source of truth so all variants
 * (đã làm / chưa làm / đúng / sai / chờ chấm) share the same shape, padding,
 * font size. Replaces the previous mix of antd Tag with `color="success|error|gold"`
 * which produced different visual weights.
 */
function QuestionStatusBadge({
  done,
  isCorrect,
  answered,
  alignRight,
}: {
  done: boolean;
  isCorrect: boolean | null;
  answered: boolean;
  alignRight: boolean;
}) {
  let bg = '#f1f5f9';
  let border = '#e2e8f0';
  let color = '#475569';
  let icon: React.ReactNode = null;
  let label = '';

  if (done) {
    if (isCorrect === true) {
      bg = '#f0fdf4';
      border = '#bbf7d0';
      color = '#15803d';
      icon = <CheckCircleFilled />;
      label = 'Đúng';
    } else if (isCorrect === false) {
      bg = '#fef2f2';
      border = '#fecaca';
      color = '#b91c1c';
      icon = <CloseCircleFilled />;
      label = 'Sai';
    } else {
      bg = '#fffbeb';
      border = '#fde68a';
      color = '#b45309';
      icon = <MinusCircleOutlined />;
      label = 'Chờ chấm';
    }
  } else {
    if (answered) {
      bg = '#f0fdf4';
      border = '#bbf7d0';
      color = '#15803d';
      label = 'Đã làm';
    } else {
      label = 'Chưa làm';
    }
  }

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        padding: '2px 10px',
        background: bg,
        border: `1px solid ${border}`,
        color,
        borderRadius: 999,
        fontSize: 11,
        fontWeight: 600,
        marginLeft: alignRight ? 'auto' : undefined,
      }}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}

/**
 * Inline result block shown beneath a question after submission.
 *
 * Replaces previous double-bordered colored boxes with a single light card
 * + left accent stripe (status communicated via stripe color, not full bg).
 * Uses definition-list pattern for label/value pairs — consistent typography,
 * proper alignment, no random fontWeight overrides.
 */
function ResultInlineBlock({
  isCorrect,
  studentAnswer,
  studentAnswerHtml,
  correctAnswer,
  scoreEarned,
  teacherComment,
  teacherCommentHtml,
  isEssay,
}: {
  isCorrect: boolean | null;
  studentAnswer: string;
  /** PA-3: HTML đã render KaTeX cho essay answer. Khi có + isEssay → render rich. */
  studentAnswerHtml?: string | null;
  correctAnswer: string;
  scoreEarned: string | null;
  teacherComment: string | null;
  /** PA-3: teacherComment cũng có thể là rich HTML (gv gõ math trong feedback). */
  teacherCommentHtml?: string | null;
  isEssay: boolean;
}) {
  const stripeColor =
    isCorrect === true ? '#16a34a' : isCorrect === false ? '#dc2626' : '#d97706';
  const headerLabel =
    isCorrect === true ? 'Trả lời đúng' : isCorrect === false ? 'Trả lời sai' : 'Chờ chấm điểm';
  const showScore = scoreEarned != null && Number(scoreEarned) > 0;

  return (
    <div
      className="attemptResultBlock"
      style={{
        marginTop: 12,
        borderRadius: 10,
        background: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderLeft: `3px solid ${stripeColor}`,
        padding: '10px 12px',
      }}
    >
      {/* Header — status label + optional score */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          marginBottom: 8,
        }}
      >
        {isCorrect === true && (
          <CheckCircleFilled style={{ color: stripeColor, fontSize: 14 }} />
        )}
        {isCorrect === false && (
          <CloseCircleFilled style={{ color: stripeColor, fontSize: 14 }} />
        )}
        {isCorrect == null && (
          <MinusCircleOutlined style={{ color: stripeColor, fontSize: 14 }} />
        )}
        <span style={{ fontSize: 13, fontWeight: 600, color: stripeColor }}>
          {headerLabel}
        </span>
        {showScore && (
          <span
            style={{
              marginLeft: 'auto',
              fontSize: 12,
              fontWeight: 700,
              color: '#475569',
              background: '#fff',
              border: '1px solid #e2e8f0',
              padding: '1px 8px',
              borderRadius: 999,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            +{scoreEarned} điểm
          </span>
        )}
      </div>

      {/* Body — definition list (label/value rows). Skip "Đáp án đúng" for essays
          since they don't have a single correct answer (rubric grading). */}
      <dl
        style={{
          margin: 0,
          display: 'grid',
          gridTemplateColumns: 'auto 1fr',
          gap: '4px 10px',
          fontSize: 13,
          lineHeight: 1.5,
        }}
      >
        <dt style={{ color: '#64748b', fontWeight: 500 }}>{isEssay ? 'Bài làm:' : 'Bạn chọn:'}</dt>
        <dd
          style={{
            margin: 0,
            color: isCorrect === false ? '#dc2626' : '#0f172a',
            fontWeight: isEssay ? 400 : 500,
            wordBreak: 'break-word',
          }}
        >
          {/* PA-3: Essay với rich HTML → render qua RichTextRenderer (KaTeX-safe).
              Plain text fallback cho legacy data hoặc MCQ. */}
          {isEssay && studentAnswerHtml ? (
            <RichTextRenderer html={studentAnswerHtml} />
          ) : (
            studentAnswer
          )}
        </dd>
        {!isEssay && (
          <>
            <dt style={{ color: '#64748b', fontWeight: 500 }}>Đáp án đúng:</dt>
            <dd
              style={{
                margin: 0,
                color: '#16a34a',
                fontWeight: 600,
                wordBreak: 'break-word',
              }}
            >
              {correctAnswer}
            </dd>
          </>
        )}
      </dl>

      {/* Teacher / AI comment — separate visually with a divider.
          PA-3: comment có thể chứa rich HTML (gv gõ math) — dùng Renderer. */}
      {(teacherCommentHtml?.trim() || teacherComment?.trim()) && (
        <div
          style={{
            marginTop: 8,
            paddingTop: 8,
            borderTop: '1px dashed #e2e8f0',
            fontSize: 12,
            color: '#475569',
            lineHeight: 1.5,
          }}
        >
          {teacherCommentHtml?.trim() ? (
            <RichTextRenderer html={teacherCommentHtml} />
          ) : (
            <span style={{ fontStyle: 'italic' }}>{teacherComment}</span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * PB-2: Banner gợi ý học viên bấm vào fullscreen mode. Vì browser yêu cầu
 * fullscreen request trong user-gesture, ta KHÔNG thể auto-trigger — banner
 * này hiển thị nút "Vào toàn màn hình" mà học viên click thủ công.
 *
 * Banner tự ẩn khi document.fullscreenElement đã set.
 */
function FullscreenEntryBanner({ onEnter }: { onEnter: () => void }) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    onChange();
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  if (isFullscreen) return null;
  return (
    <Alert
      type="info"
      showIcon
      banner
      style={{ marginBottom: 16 }}
      message={
        <Space>
          <span>
            <strong>Chế độ chống gian lận:</strong> Đề nghị bấm vào{' '}
            <em>Vào toàn màn hình</em> để tập trung làm bài. Thoát fullscreen sẽ
            tự động nộp bài.
          </span>
          <Button size="small" type="primary" onClick={onEnter}>
            Vào toàn màn hình
          </Button>
        </Space>
      }
    />
  );
}

export default function AttemptPage() {
  const { message, modal } = App.useApp();
  const screens = Grid.useBreakpoint();
  const params = useParams();
  const attemptId = (params?.attemptId as string | undefined) ?? '';
  const [data, setData] = useState<AttemptRes | null>(null);
  const [loading, setLoading] = useState(true);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [tick, setTick] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSaveOk, setLastSaveOk] = useState<Date | null>(null);
  const [wsState, setWsState] = useState<'idle' | 'connected' | 'disconnected'>('idle');
  const [tocOpen, setTocOpen] = useState(false);
  const [tocFullscreen, setTocFullscreen] = useState(false);
  const [tocSelectedId, setTocSelectedId] = useState<string | null>(null);
  const [activeEaqId, setActiveEaqId] = useState<string | null>(null);
  const [navAnim, setNavAnim] = useState<'next' | 'prev' | 'jump'>('jump');

  const valuesRef = useRef(values);
  valuesRef.current = values;
  const doneRef = useRef(false);

  const socketRef = useRef<Socket | null>(null);
  const scrolledRef = useRef(false);
  const autoSubmitFiredRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const att = await apiFetch<AttemptRes>(`/attempts/${attemptId}`);
      setData(att);
      const st = { ...(att.answersState || {}) } as Record<string, unknown>;
      setValues(st);
      const q = sessionStorage.getItem(`attempt_queue_${attemptId}`);
      if (q && att.status === 'IN_PROGRESS') {
        try {
          const parsed = JSON.parse(q) as Record<string, unknown>;
          await apiFetch(`/attempts/${attemptId}/answers`, {
            method: 'PATCH',
            body: JSON.stringify({ answersState: parsed }),
          });
          sessionStorage.removeItem(`attempt_queue_${attemptId}`);
          message.info('Đã đồng bộ bài làm từ bộ nhớ tạm (mất mạng trước đó).');
          const again = await apiFetch<AttemptRes>(`/attempts/${attemptId}`);
          setData(again);
          setValues({ ...(again.answersState || {}) });
        } catch {
          /* giữ queue */
        }
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải bài');
    } finally {
      setLoading(false);
    }
  }, [attemptId, message]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    scrolledRef.current = false;
    autoSubmitFiredRef.current = false;
  }, [attemptId]);

  const flushSave = useCallback(
    async (state: Record<string, unknown>, opts?: { silent?: boolean }) => {
      if (data?.status !== 'IN_PROGRESS' || !data?.id) return;
      setSaving(true);
      const merged = {
        ...state,
        [CLIENT_META]: {
          ...getClientMeta(state),
          lastSavedAt: new Date().toISOString(),
        },
      };
      try {
        await apiFetch(`/attempts/${attemptId}/answers`, {
          method: 'PATCH',
          body: JSON.stringify({ answersState: merged }),
        });
        sessionStorage.removeItem(`attempt_queue_${attemptId}`);
        setLastSaveOk(new Date());
        const sock = socketRef.current;
        if (sock?.connected) {
          sock.emit(
            'attempt:autosave',
            { attemptId, answersState: merged, token: getToken() },
            (ack: { ok?: boolean; error?: string }) => {
              if (ack && !ack.ok && process.env.NODE_ENV === 'development') {
                console.debug('[ws autosave ack]', ack);
              }
            },
          );
        }
      } catch {
        try {
          sessionStorage.setItem(`attempt_queue_${attemptId}`, JSON.stringify(merged));
        } catch {
          /* ignore */
        }
        if (!opts?.silent) {
          message.warning('Không lưu được — đang giữ bản nháp trên máy; thử lại khi có mạng.');
        }
      } finally {
        setSaving(false);
      }
    },
    [attemptId, data?.id, data?.status, message],
  );

  /** Debounce ~1s sau mỗi lần đổi đáp án */
  useEffect(() => {
    if (data?.status !== 'IN_PROGRESS' || !data?.id) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      void flushSave(valuesRef.current, { silent: true });
    }, 1000);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [values, data?.id, data?.status, flushSave]);

  /** Định kỳ 20s */
  useEffect(() => {
    if (data?.status !== 'IN_PROGRESS' || !data?.id) return;
    const id = window.setInterval(() => {
      void flushSave(valuesRef.current, { silent: true });
    }, 20_000);
    return () => clearInterval(id);
  }, [data?.id, data?.status, flushSave]);

  /** Socket.IO — song song với REST */
  useEffect(() => {
    if (data?.status !== 'IN_PROGRESS' || !data?.id) {
      socketRef.current?.close();
      socketRef.current = null;
      setWsState('idle');
      return;
    }
    const socket = createAttemptsSocket();
    socketRef.current = socket;
    socket.on('connect', () => {
      setWsState('connected');
      const t = getToken();
      if (t) socket.auth = { token: t };
    });
    socket.on('disconnect', () => setWsState('disconnected'));
    socket.on('connect_error', () => setWsState('disconnected'));
    return () => {
      socket.close();
      socketRef.current = null;
      setWsState('idle');
    };
  }, [data?.id, data?.status]);

  useEffect(() => {
    const onOnline = () => {
      const q = sessionStorage.getItem(`attempt_queue_${attemptId}`);
      if (q) {
        try {
          const st = JSON.parse(q) as Record<string, unknown>;
          void flushSave(st, { silent: true });
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [attemptId, flushSave]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void load();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [load]);

  useEffect(() => {
    if (data?.status !== 'IN_PROGRESS' || !data?.id) return;
    const id = window.setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [data?.id, data?.status]);

  const rows = useMemo(() => [...(data?.examAttemptQuestions || [])].sort((a, b) => a.orderIndex - b.orderIndex), [data]);

  const groupedBySection = useMemo(() => {
    type Sec = Section | null;
    // Fallback chỉ dùng cho legacy data trước migration `eaq_section_id` —
    // mọi attempt mới đều có section trực tiếp trên EAQ.
    const fallback: Sec = { id: '__AUTO__', code: '?', title: 'Phần khác', orderIndex: 999 };
    const m = new Map<string, { section: Sec; items: Eaq[] }>();
    for (const r of rows) {
      // Ưu tiên section trực tiếp (mới); fall back về examQuestion.section (legacy).
      const sec = r.section ?? r.examQuestion?.section ?? fallback;
      const key = sec ? `${sec.orderIndex}:${sec.id}` : '999:__AUTO__';
      const cur = m.get(key);
      if (cur) cur.items.push(r);
      else m.set(key, { section: sec, items: [r] });
    }
    return [...m.entries()]
      .sort((a, b) => {
        const ao = a[1].section?.orderIndex ?? 999;
        const bo = b[1].section?.orderIndex ?? 999;
        return ao - bo;
      })
      .map(([, v]) => v);
  }, [rows]);

  const groupedBySectionAndPool = useMemo(() => {
    return groupedBySection.map((sec) => {
      const pm = new Map<
        string,
        { key: string; title: string; items: Eaq[]; meta?: { pickCount?: number } }
      >();
      for (const r of sec.items) {
        const g = r.examQuestion?.group;
        const k = g?.code ? `POOL:${g.code}` : 'DIRECT';
        const title = g?.code ? `Pool ${g.code} (lấy ${g.pickCount})` : 'Câu trong phần';
        const cur = pm.get(k);
        if (cur) cur.items.push(r);
        else pm.set(k, { key: k, title, items: [r], meta: g ? { pickCount: g.pickCount } : undefined });
      }
      return { section: sec.section, pools: [...pm.values()] };
    });
  }, [groupedBySection]);

  /** Helper: 1 đáp án có "không rỗng" không. Áp dụng cho tất cả câu hỏi loại. */
  const isAnswered = useCallback((v: unknown): boolean => {
    if (v === undefined || v === null) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'string') return v.trim() !== '';
    return true;
  }, []);

  const answerProgress = useMemo(() => {
    const total = rows.length || 0;
    let answered = 0;
    for (const r of rows) {
      if (isAnswered(values[r.id])) answered += 1;
    }
    return { total, answered, percent: total > 0 ? Math.round((answered / total) * 100) : 0 };
  }, [rows, values, isAnswered]);

  /**
   * Section navigation list for the top-left dropdown.
   *
   * Each entry pairs a section with the first answerable EAQ id inside it
   * — clicking jumps the cursor there. Built from `groupedBySectionAndPool`
   * which already preserves section orderIndex (so dropdown order matches
   * the exam structure as displayed in CMS).
   */
  const sectionNavItems = useMemo(() => {
    return groupedBySectionAndPool
      .map((g) => {
        const firstEaq = g.pools[0]?.items[0];
        const sec = g.section;
        return {
          sectionId: sec?.id ?? '__AUTO__',
          code: sec?.code ?? '?',
          title: sec?.title ?? 'Phần khác',
          firstEaqId: firstEaq?.id ?? null,
          count: g.pools.reduce((s, p) => s + p.items.length, 0),
        };
      })
      .filter((s) => s.firstEaqId != null);
  }, [groupedBySectionAndPool]);

  /** Section that contains the currently-active EAQ (drives badge label). */
  const activeSectionInfo = useMemo(() => {
    if (!activeEaqId) return sectionNavItems[0];
    for (const sec of sectionNavItems) {
      const grp = groupedBySectionAndPool.find((g) => g.section?.id === sec.sectionId);
      if (grp?.pools.some((p) => p.items.some((eaq) => eaq.id === activeEaqId))) {
        return sec;
      }
    }
    return sectionNavItems[0];
  }, [activeEaqId, sectionNavItems, groupedBySectionAndPool]);

  /**
   * TOC grouped by section — same shape as `tocItems` but bucketed under each
   * section's real label. Drives both compact drawer + fullscreen left rail.
   */
  const tocItemsBySection = useMemo(() => {
    return groupedBySectionAndPool.map((g) => {
      const sec = g.section;
      const items = g.pools.flatMap((p) =>
        p.items.map((eaq, idx) => {
          // Question preview for TOC: prefer text content, fall back to type label.
          // Strip line breaks and excess whitespace so the preview stays one tidy line.
          const rawContent = (eaq.snapshot?.content ?? '').replace(/\s+/g, ' ').trim();
          const preview =
            rawContent.length > 0
              ? rawContent
              : eaq.snapshot?.type === 'ESSAY'
                ? '(Câu tự luận)'
                : '(Câu hỏi)';
          return {
            key: eaq.id,
            poolLabel: p.title,
            idx: idx + 1,
            points: eaq.points,
            answered: isAnswered(values[eaq.id]),
            type: eaq.snapshot?.type ?? '',
            preview,
          };
        }),
      );
      return {
        sectionId: sec?.id ?? '__AUTO__',
        code: sec?.code ?? '?',
        title: sec?.title ?? 'Phần khác',
        items,
      };
    });
  }, [groupedBySectionAndPool, values, isAnswered]);

  const tocItems = useMemo(() => {
    return groupedBySectionAndPool.flatMap((sec) => {
      const secLabel = `${sec.section?.code ?? '?'} — ${sec.section?.title ?? 'Phần khác'}`;
      return sec.pools.flatMap((p) => {
        return p.items.map((eaq, idx) => ({
          key: eaq.id,
          secLabel,
          poolLabel: p.title,
          idx: idx + 1,
          points: eaq.points,
          answered: isAnswered(values[eaq.id]),
        }));
      });
    });
  }, [groupedBySectionAndPool, values, isAnswered]);

  const setCurrentEaq = useCallback((id: string, cause?: 'next' | 'prev' | 'jump') => {
    setNavAnim(cause ?? 'jump');
    setActiveEaqId(id);
    // Khi đang làm bài: lưu meta để lần sau cuộn đúng câu.
    // Khi đã nộp/xem lịch sử: chỉ điều hướng UI, không ghi vào answersState.
    if (!doneRef.current) {
      setValues((prev) => ({
        ...prev,
        [CLIENT_META]: {
          ...getClientMeta(prev),
          currentEaqId: id,
          lastTouchedAt: new Date().toISOString(),
        },
      }));
    }
    requestAnimationFrame(() => {
      document.getElementById(`attempt-q-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  // tick: nhịp 1 giây để đồng hồ đếm ngược cập nhật (tick chỉ dùng để kích hoạt re-render)
  const remainingSec = (() => {
    if (!data?.startTime || data.exam?.timeLimitMins == null || data.exam.timeLimitMins <= 0) return null;
    const deadline = new Date(data.startTime).getTime() + data.exam.timeLimitMins * 60_000;
    return Math.max(0, Math.floor((deadline - Date.now()) / 1000));
  })();
  void tick;

  const detailsByEaqId = useMemo(() => {
    const m = new Map<string, NonNullable<AttemptRes['attemptDetails']>[number]>();
    for (const d of data?.attemptDetails || []) {
      if (d.examAttemptQuestionId) m.set(d.examAttemptQuestionId, d);
    }
    return m;
  }, [data?.attemptDetails]);

  /** Thống kê kết quả sau khi nộp bài */
  const scoreStats = useMemo(() => {
    const isDone = data?.status ? data.status !== 'IN_PROGRESS' : true;
    if (!isDone) return null;
    const details = data?.attemptDetails || [];
    const correct = details.filter((d) => d.isCorrect === true).length;
    const wrong = details.filter((d) => d.isCorrect === false).length;
    const pending = details.filter((d) => d.isCorrect == null).length;
    const total = rows.length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { correct, wrong, pending, total, pct };
  }, [data?.status, data?.attemptDetails, rows.length]);

  const patchAnswer = useCallback((eaq: Eaq, answer: unknown) => {
    setValues((prev) => ({
      ...prev,
      [eaq.id]: answer,
      [CLIENT_META]: {
        ...getClientMeta(prev),
        currentEaqId: eaq.id,
        lastTouchedAt: new Date().toISOString(),
      },
    }));
  }, []);

  /** Cuộn tới câu đang làm (lần đầu sau khi tải) */
  useEffect(() => {
    if (loading || data?.status !== 'IN_PROGRESS' || !data?.id || rows.length === 0) return;
    if (scrolledRef.current) return;
    scrolledRef.current = true;
    const meta = getClientMeta(valuesRef.current);
    let target = meta.currentEaqId;
    if (!target) {
      const firstEmpty = rows.find((r) => {
        const v = valuesRef.current[r.id];
        if (v === undefined || v === null) return true;
        if (Array.isArray(v)) return v.length === 0;
        if (typeof v === 'string') return v.trim() === '';
        return false;
      });
      target = firstEmpty?.id || rows[0].id;
    }
    setActiveEaqId(target || rows[0].id);
    requestAnimationFrame(() => {
      document.getElementById(`attempt-q-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [loading, data?.id, data?.status, rows]);

  // Đồng bộ activeEaqId nếu user đã làm bài (patchAnswer set currentEaqId)
  useEffect(() => {
    // Khi xem lịch sử/đã nộp: không auto-sync theo __client, để nút Trước/Sau hoạt động.
    if (doneRef.current) return;
    const meta = getClientMeta(values);
    if (meta.currentEaqId && meta.currentEaqId !== activeEaqId) {
      setActiveEaqId(meta.currentEaqId);
    }
  }, [values, activeEaqId]);

  const save = async () => {
    await flushSave(values, { silent: false });
    message.success('Đã lưu nháp');
  };

  /** Gọi API submit thật + reload. Tách helper để cả happy-path và confirm-path
   *  cùng dùng (sau khi user click "Vẫn nộp bài" trong dialog). */
  const doSubmit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await flushSave(valuesRef.current, { silent: true });
      await apiFetch(`/attempts/${attemptId}/submit`, { method: 'POST' });
      message.success('Đã nộp bài');
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi nộp');
    } finally {
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitting, attemptId]);

  // ── PB-2: Anti-cheat tracking ────────────────────────────────────────────
  // Active khi attempt đang IN_PROGRESS và KHÔNG phải preview (teacher mode).
  const antiCheatActive =
    data?.status === 'IN_PROGRESS' && !data?.isPreview;
  const [violationWarning, setViolationWarning] = useState<{
    type: AntiCheatEventType;
    at: string;
  } | null>(null);
  const antiCheat = useAntiCheat({
    attemptId: data?.id ?? null,
    active: !!antiCheatActive,
    getToken,
    onAutoSubmit: (reason) => {
      // Force auto-submit khi học viên thoát fullscreen / tab hidden > threshold.
      // KHÔNG modal confirm — chính sách strictest đã chốt với user (Q3).
      message.warning(
        reason === 'FULLSCREEN_EXIT'
          ? 'Bạn đã thoát chế độ toàn màn hình — bài thi tự động nộp.'
          : 'Bạn rời màn hình quá lâu — bài thi tự động nộp.',
        4,
      );
      void doSubmit();
    },
    onEvent: (evt) => {
      // Show transient warning cho các event soft (copy/paste/right-click).
      // FULLSCREEN/TAB_HIDDEN đã có message.warning ở onAutoSubmit.
      if (['COPY', 'PASTE', 'RIGHT_CLICK', 'PRINT_ATTEMPT'].includes(evt.type)) {
        setViolationWarning({ type: evt.type, at: evt.occurredAt });
      }
    },
  });

  // `submit` được khai báo SAU `flat` (xem bên dưới) vì cần predicate trên flat.

  useEffect(() => {
    if (remainingSec !== 0 || !data || data.status !== 'IN_PROGRESS' || autoSubmitFiredRef.current) return;
    autoSubmitFiredRef.current = true;
    void (async () => {
      message.warning('Hết giờ — đang nộp bài…');
      try {
        await flushSave(valuesRef.current, { silent: true });
        await apiFetch(`/attempts/${attemptId}/submit`, { method: 'POST' });
        await load();
      } catch (e) {
        message.error(e instanceof Error ? e.message : 'Không nộp được — tải lại trang.');
        await load();
      }
    })();
  }, [remainingSec, data, attemptId, flushSave, load, message]);

  const renderQ = (eaq: Eaq) => {
    const snap = eaq.snapshot || {};
    const t = snap.type || '';
    const origOpts = normalizeOptsToLabels(snap.options);
    // Phase 6 — apply optionOrder để render shuffled. Letters luôn theo
    // displayed position (A=1st, B=2nd, ...). Khi student chọn 'B', convert
    // back về original letter trước khi lưu vào answersState.
    const opts = applyOptionOrder(origOpts, eaq.optionOrder);
    const letters = optionLetters(opts.length);
    const v = values[eaq.id];

    if (t === 'SINGLE_CHOICE' || t === 'LISTENING_MC' || t === 'READING_MC' || t === 'ERROR_IDENTIFICATION' || t === 'OFFICE_TASK') {
      // value `v` đã là original letter; convert sang displayed để pre-select đúng radio
      const displayedSelected =
        typeof v === 'string'
          ? originalLetterToDisplayed(v, eaq.optionOrder)
          : undefined;
      return (
        <Radio.Group
          value={displayedSelected}
          onChange={(e) =>
            patchAnswer(
              eaq,
              displayedLetterToOriginal(e.target.value as string, eaq.optionOrder),
            )
          }
        >
          <Space direction="vertical">
            {opts.map((opt, i) => (
              <Radio key={letters[i]} value={letters[i]}>
                <strong>{letters[i]}.</strong> {opt}
              </Radio>
            ))}
          </Space>
        </Radio.Group>
      );
    }

    if (t === 'MULTI_CHOICE') {
      const arr = Array.isArray(v) ? (v as string[]) : [];
      // Original letters → displayed letters cho checkbox value
      const displayedArr = arr.map((l) =>
        originalLetterToDisplayed(l, eaq.optionOrder),
      );
      return (
        <Checkbox.Group
          value={displayedArr}
          onChange={(checked) => {
            // checked is displayed letters → map back to original
            const originals = (checked as string[]).map((l) =>
              displayedLetterToOriginal(l, eaq.optionOrder),
            );
            patchAnswer(eaq, originals);
          }}
        >
          <Space direction="vertical">
            {opts.map((opt, i) => (
              <Checkbox key={letters[i]} value={letters[i]}>
                <strong>{letters[i]}.</strong> {opt}
              </Checkbox>
            ))}
          </Space>
        </Checkbox.Group>
      );
    }

    if (t === 'ESSAY') {
      const files = (data?.submissionFiles || []).filter((f) => f.questionId === eaq.questionId);
      // PA-3: Rich text editor cho ESSAY. Backward compat: `v` có thể là
      // string (legacy plain text) hoặc object {richHtml, text}. Wrap string
      // thành HTML <p> để editor display đúng.
      const currentHtml = (() => {
        if (typeof v === 'string') {
          const escaped = v
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          return escaped ? `<p>${escaped.replace(/\n/g, '<br/>')}</p>` : '';
        }
        if (v && typeof v === 'object' && 'richHtml' in (v as Record<string, unknown>)) {
          const r = (v as { richHtml?: unknown }).richHtml;
          return typeof r === 'string' ? r : '';
        }
        return '';
      })();
      return (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <RichTextEditor
            value={currentHtml}
            placeholder="Viết câu trả lời (bấm nút Toán để chèn công thức)…"
            minHeight={160}
            onChange={({ html, text }) => patchAnswer(eaq, { richHtml: html, text })}
          />
          {files.length > 0 && (
            <Typography.Text type="secondary">
              Đã đính kèm:{' '}
              {files.map((f) => (
                <a key={f.id} href={f.storageUrl} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>
                  {f.fileName}
                </a>
              ))}
            </Typography.Text>
          )}
          <Upload
            maxCount={5}
            showUploadList
            customRequest={async (opt) => {
              const file = opt.file as File;
              try {
                const safe = file.name.replace(/[^\w.-]/g, '_');
                const key = `attempts/${attemptId}/${eaq.questionId}/${Date.now()}-${safe}`;
                const pres = await presignUpload(key, file.type || 'application/octet-stream');
                const put = await fetch(pres.uploadUrl, {
                  method: 'PUT',
                  body: file,
                  headers: { 'Content-Type': file.type || 'application/octet-stream' },
                });
                if (!put.ok) {
                  throw new Error(`Upload ${put.status}`);
                }
                const storageUrl = pres.publicUrl || pres.key;
                await registerSubmission(attemptId, {
                  questionId: eaq.questionId,
                  storageUrl,
                  fileName: file.name,
                  mimeType: file.type || undefined,
                  sizeBytes: String(file.size),
                });
                opt.onSuccess?.({}, file);
                message.success('Đã tải file lên');
                await load();
              } catch (e) {
                message.error(e instanceof Error ? e.message : 'Upload thất bại');
                opt.onError?.(e as Error);
              }
            }}
          >
            <Button icon={<UploadOutlined />}>Đính kèm file (tuỳ chọn)</Button>
          </Upload>
        </Space>
      );
    }

    return <Typography.Text type="secondary">Dạng câu {t || 'không xác định'} — nhập JSON tại chỗ (dev).</Typography.Text>;
  };

  const renderQOneByOne = (eaq: Eaq) => {
    const snap = eaq.snapshot || {};
    const t = snap.type || '';
    const origOpts = normalizeOptsToLabels(snap.options);
    // Phase 6 — apply optionOrder. Letters luôn theo displayed position;
    // student picks "B" (displayed) → convert về original letter trước patchAnswer.
    const opts = applyOptionOrder(origOpts, eaq.optionOrder);
    const letters = optionLetters(opts.length);
    const v = values[eaq.id];

    const onPickSingle = (displayedKey: string) =>
      patchAnswer(eaq, displayedLetterToOriginal(displayedKey, eaq.optionOrder));
    const onToggleMulti = (displayedKey: string) => {
      const original = displayedLetterToOriginal(displayedKey, eaq.optionOrder);
      const arr = Array.isArray(v) ? (v as string[]) : [];
      const next = arr.includes(original)
        ? arr.filter((x) => x !== original)
        : [...arr, original];
      patchAnswer(eaq, next);
    };

    if (t === 'SINGLE_CHOICE' || t === 'LISTENING_MC' || t === 'READING_MC' || t === 'ERROR_IDENTIFICATION' || t === 'OFFICE_TASK') {
      const curOriginal = typeof v === 'string' ? v : '';
      const curDisplayed = curOriginal
        ? originalLetterToDisplayed(curOriginal, eaq.optionOrder)
        : '';
      return (
        <Row gutter={[12, 12]}>
          {opts.map((opt, i) => {
            const key = letters[i];
            const selected = curDisplayed === key;
            return (
              <Col key={key} xs={24} sm={12}>
                <Button
                  block
                  size="large"
                  type={selected ? 'primary' : 'default'}
                  onClick={() => onPickSingle(key)}
                  className="attemptAnswerBtn"
                  style={{
                    minHeight: 54,
                    height: 'auto',
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    gap: 10,
                    whiteSpace: 'normal',
                    wordBreak: 'break-word',
                    overflowWrap: 'anywhere',
                    textAlign: 'left',
                    padding: '12px 14px',
                    lineHeight: 1.45,
                    boxShadow: selected ? '0 10px 26px rgba(29,143,207,0.25)' : '0 6px 18px rgba(0,0,0,0.06)',
                    borderColor: selected ? 'transparent' : 'rgba(0,0,0,0.10)',
                    background: selected ? 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)' : '#fff',
                  }}
                >
                  <span
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 10,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      background: selected ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.04)',
                      color: selected ? '#fff' : 'rgba(0,0,0,0.82)',
                      flex: '0 0 auto',
                    }}
                  >
                    {key}
                  </span>
                  <span
                    style={{
                      fontWeight: 600,
                      color: selected ? '#fff' : 'rgba(0,0,0,0.85)',
                      flex: 1,
                      minWidth: 0,
                      display: 'block',
                      whiteSpace: 'normal',
                      wordBreak: 'break-word',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {opt}
                  </span>
                </Button>
              </Col>
            );
          })}
        </Row>
      );
    }

    if (t === 'MULTI_CHOICE') {
      const arrOriginal = Array.isArray(v) ? (v as string[]) : [];
      // Original → displayed for "selected" check
      const arrDisplayed = arrOriginal.map((l) =>
        originalLetterToDisplayed(l, eaq.optionOrder),
      );
      return (
        <Row gutter={[12, 12]}>
          {opts.map((opt, i) => {
            const key = letters[i];
            const selected = arrDisplayed.includes(key);
            return (
              <Col key={key} xs={24} sm={12}>
                <Button
                  block
                  size="large"
                  type={selected ? 'primary' : 'default'}
                  onClick={() => onToggleMulti(key)}
                  className="attemptAnswerBtn"
                  style={{
                    minHeight: 54,
                    height: 'auto',
                    borderRadius: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    gap: 10,
                    whiteSpace: 'normal',
                    wordBreak: 'break-word',
                    overflowWrap: 'anywhere',
                    textAlign: 'left',
                    padding: '12px 14px',
                    lineHeight: 1.45,
                    boxShadow: selected ? '0 10px 26px rgba(124,58,237,0.22)' : '0 6px 18px rgba(0,0,0,0.06)',
                    borderColor: selected ? 'transparent' : 'rgba(0,0,0,0.10)',
                    background: selected ? 'linear-gradient(135deg, #7c3aed 0%, #a78bfa 100%)' : '#fff',
                  }}
                >
                  <span
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: 10,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      background: selected ? 'rgba(255,255,255,0.22)' : 'rgba(0,0,0,0.04)',
                      color: selected ? '#fff' : 'rgba(0,0,0,0.82)',
                      flex: '0 0 auto',
                    }}
                  >
                    {key}
                  </span>
                  <span
                    style={{
                      fontWeight: 600,
                      color: selected ? '#fff' : 'rgba(0,0,0,0.85)',
                      flex: 1,
                      minWidth: 0,
                      display: 'block',
                      whiteSpace: 'normal',
                      wordBreak: 'break-word',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {opt}
                  </span>
                </Button>
              </Col>
            );
          })}
        </Row>
      );
    }

    if (t === 'ESSAY') {
      const files = (data?.submissionFiles || []).filter((f) => f.questionId === eaq.questionId);
      // PA-3: Rich text editor cho ESSAY. Backward compat: `v` có thể là
      // string (legacy plain text) hoặc object {richHtml, text}. Wrap string
      // thành HTML <p> để editor display đúng.
      const currentHtml = (() => {
        if (typeof v === 'string') {
          const escaped = v
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          return escaped ? `<p>${escaped.replace(/\n/g, '<br/>')}</p>` : '';
        }
        if (v && typeof v === 'object' && 'richHtml' in (v as Record<string, unknown>)) {
          const r = (v as { richHtml?: unknown }).richHtml;
          return typeof r === 'string' ? r : '';
        }
        return '';
      })();
      return (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <RichTextEditor
            value={currentHtml}
            placeholder="Viết câu trả lời (bấm nút Toán để chèn công thức)…"
            minHeight={160}
            onChange={({ html, text }) => patchAnswer(eaq, { richHtml: html, text })}
          />
          {files.length > 0 && (
            <Typography.Text type="secondary">
              Đã đính kèm:{' '}
              {files.map((f) => (
                <a key={f.id} href={f.storageUrl} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>
                  {f.fileName}
                </a>
              ))}
            </Typography.Text>
          )}
        </Space>
      );
    }

    return <Typography.Text type="secondary">Dạng câu {t || 'không xác định'}.</Typography.Text>;
  };

  const done = data?.status ? data.status !== 'IN_PROGRESS' : true;
  // Sau khi nộp bài luôn hiển thị toàn bộ câu hỏi + kết quả trên 1 trang,
  // bất kể displayMode cài đặt trong đề.
  const isOneByOne = !done && data?.exam?.displayMode === 'ONE_BY_ONE';

  const flat = useMemo(() => {
    // flatten theo thứ tự hiển thị: section -> pool -> items
    return groupedBySectionAndPool.flatMap((sec) =>
      sec.pools.flatMap((p) =>
        p.items.map((eaq, idx) => ({
          eaq,
          secLabel: `${sec.section?.code ?? '?'} — ${sec.section?.title ?? 'Phần khác'}`,
          poolLabel: p.title,
          withinPoolIdx: idx + 1,
        })),
      ),
    );
  }, [groupedBySectionAndPool]);

  /** Map eaqId → global index (0-based) để dùng trong ALL_IN_ONE renderer */
  const globalIdxMap = useMemo(
    () => new Map(flat.map((x, i) => [x.eaq.id, i])),
    [flat],
  );

  /**
   * Click nút "Nộp bài". Quy tắc:
   *   - Có ≥1 câu chưa làm → nhảy về câu chưa làm đầu tiên + scroll vào view
   *     + bật dialog xác nhận. User chọn:
   *       • "Tiếp tục hoàn thành" → đóng dialog, cursor đã đứng ở câu cần làm.
   *       • "Vẫn nộp bài"          → submit thẳng (chấp nhận bỏ trống).
   *   - Tất cả đã làm → submit luôn (không hỏi lại để không cản học viên đã
   *     làm chỉn chu).
   */
  const submit = useCallback(() => {
    if (submitting) return;
    const unanswered = flat.filter((it) => !isAnswered(values[it.eaq.id]));
    if (unanswered.length === 0) {
      void doSubmit();
      return;
    }
    const first = unanswered[0];
    // Đưa cursor về câu chưa làm đầu tiên (cả ONE_BY_ONE + ALL_IN_ONE).
    setCurrentEaq(first.eaq.id, 'jump');
    // ALL_IN_ONE: scroll vào view (id="attempt-q-{eaq.id}" được set ở renderer).
    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        document
          .getElementById(`attempt-q-${first.eaq.id}`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
    modal.confirm({
      title: 'Bạn chưa hoàn thành bài thi',
      content: (
        <div>
          <Typography.Paragraph style={{ marginBottom: 8 }}>
            Còn <strong>{unanswered.length}</strong>/{flat.length} câu chưa trả lời.
            Xác nhận nộp bài?
          </Typography.Paragraph>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            Câu chưa làm gần nhất đã được mở: <strong>{first.secLabel}</strong> — câu {first.withinPoolIdx}.
          </Typography.Text>
        </div>
      ),
      okText: 'Vẫn nộp bài',
      okType: 'danger',
      cancelText: 'Tiếp tục hoàn thành',
      onOk: () => doSubmit(),
    });
  }, [submitting, flat, values, isAnswered, doSubmit, modal, setCurrentEaq]);

  /**
   * Kiểm tra câu thiếu — cuộn tới câu chưa trả lời đầu tiên mà KHÔNG submit.
   * Giúp học viên soát bài trước khi bấm Nộp bài.
   */
  const checkMissing = useCallback(() => {
    const unanswered = flat.filter((it) => !isAnswered(values[it.eaq.id]));
    if (unanswered.length === 0) {
      void message.success('Tất cả câu đã được trả lời!');
      return;
    }
    const first = unanswered[0];
    setCurrentEaq(first.eaq.id, 'jump');
    requestAnimationFrame(() => {
      document
        .getElementById(`attempt-q-${first.eaq.id}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    void message.warning(`Còn ${unanswered.length} câu chưa trả lời — đã chuyển tới câu thiếu đầu tiên.`);
  }, [flat, values, isAnswered, setCurrentEaq, message]);

  const activeIndex = useMemo(() => {
    if (!flat.length) return 0;
    const id = activeEaqId || getClientMeta(values).currentEaqId;
    const i = id ? flat.findIndex((x) => x.eaq.id === id) : -1;
    return i >= 0 ? i : 0;
  }, [flat, activeEaqId, values]);

  const active = flat[activeIndex];

  useEffect(() => {
    if (!tocOpen) return;
    // Khi mở TOC, mặc định bám theo câu hiện tại (hoặc câu đầu tiên)
    const cur = active?.eaq?.id ?? flat[0]?.eaq?.id ?? null;
    setTocSelectedId((prev) => prev ?? cur);
  }, [tocOpen, active?.eaq?.id, flat]);

  // Themes có thể là custom do admin tạo trên CMS — fetch từ /public/config.
  // Trong lúc loading dùng hardcoded fallback (8 built-ins) → không bị chớp.
  // IMPORTANT: hook phải nằm trước mọi early return để tuân thủ Rules of Hooks.
  const { themes: dbThemes } = useExamThemes();
  // data?.exam?.themePreset dùng optional-chaining → trả default theme khi data=null.
  const examTheme = resolveExamTheme(data?.exam?.themePreset, dbThemes);

  if (loading || !data) {
    return (
      <div>
        {/* Header skeleton */}
        <Card style={{ marginBottom: 16, borderRadius: 14 }}>
          <Skeleton active paragraph={{ rows: 1 }} title={{ width: '40%' }} />
        </Card>
        {/* Progress bar skeleton */}
        <Card style={{ marginBottom: 16, borderRadius: 14 }}>
          <Skeleton active paragraph={{ rows: 0 }} title={{ width: '60%' }} />
        </Card>
        {/* Main container skeleton */}
        <div
          style={{
            minHeight: 'calc(100vh - 210px)',
            background: examTheme.gradient,
            borderRadius: 18,
            padding: '60px 24px 24px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <div style={{ width: 72, height: 72, borderRadius: 20, background: 'rgba(255,255,255,0.10)', animation: 'pulse 1.5s ease-in-out infinite' }} />
          <div style={{ width: '100%', maxWidth: 860, borderRadius: 18, background: 'rgba(255,255,255,0.88)', padding: 24 }}>
            <Skeleton active paragraph={{ rows: 6 }} />
          </div>
        </div>
      </div>
    );
  }

  doneRef.current = data.status !== 'IN_PROGRESS';

  return (
    <div>
      <PageHeader
        title={
          data.isPreview
            ? `[PREVIEW] ${data.exam.title}`
            : data.exam.title
        }
        subtitle={
          data.isPreview
            ? 'Lượt thi thử nghiệm dành cho giáo viên — không tính vào BXH/thống kê.'
            : 'Làm bài và nộp kết quả. Hệ thống tự lưu đáp án.'
        }
        crumbs={[{ label: 'Ôn luyện', href: '/learn' }, { label: 'Làm bài' }]}
        extra={
          <Space wrap>
            {!done && (
              <>
                <Button icon={<SaveOutlined />} onClick={save} loading={saving}>
                  Lưu nháp
                </Button>
              </>
            )}
            {!screens.lg ? (
              <Space>
                <Button
                  onClick={() => {
                    setTocFullscreen(false);
                    setTocOpen(true);
                  }}
                >
                  Mục lục
                </Button>
                <Button
                  icon={<ExpandOutlined />}
                  onClick={() => {
                    setTocFullscreen(true);
                    setTocOpen(true);
                  }}
                >
                  Toàn màn hình
                </Button>
              </Space>
            ) : null}
          </Space>
        }
      />

      {data.isPreview && (
        <Alert
          style={{ marginBottom: 16 }}
          type="warning"
          showIcon
          banner
          message={
            <span>
              <strong>Chế độ thi thử (Preview)</strong> — bạn đang chạy đề ở chế
              độ kiểm tra dành cho giáo viên/admin. Lượt thi này{' '}
              <strong>không tính vào bảng xếp hạng</strong>, không cộng vào
              thống kê học tập, và không bị giới hạn số lượt / cửa sổ thời gian.
              Bạn có thể nộp bài để xem kết quả như học viên thật.
            </span>
          }
        />
      )}

      {/* PB-2: Anti-cheat banners — chỉ hiện trong IN_PROGRESS + không phải preview */}
      {antiCheatActive && (
        <FullscreenEntryBanner
          onEnter={async () => {
            const ok = await antiCheat.requestFullscreen();
            if (!ok) {
              message.error('Trình duyệt từ chối fullscreen — vui lòng bấm thử lại hoặc dùng phím F11.');
            }
          }}
        />
      )}
      {violationWarning && (
        <Alert
          type="warning"
          showIcon
          banner
          closable
          onClose={() => setViolationWarning(null)}
          style={{ marginBottom: 16 }}
          message={(() => {
            const labels: Record<string, string> = {
              COPY: 'Hệ thống đã ghi nhận thao tác copy nội dung.',
              PASTE: 'Hệ thống đã ghi nhận thao tác paste — có thể bị giáo viên trừ điểm.',
              RIGHT_CLICK: 'Chuột phải bị chặn trong khi thi.',
              PRINT_ATTUMPT: 'Hệ thống đã ghi nhận thao tác in màn hình.',
              PRINT_ATTEMPT: 'Hệ thống đã ghi nhận thao tác in màn hình.',
            };
            return labels[violationWarning.type] || `Hành vi đáng chú ý đã được ghi nhận: ${violationWarning.type}`;
          })()}
        />
      )}

      {!done && remainingSec != null && (
        <Alert
          style={{ marginBottom: 16 }}
          type={remainingSec < 300 ? 'warning' : 'info'}
          showIcon
          message={
            <Space wrap>
              <strong>Thời gian còn lại:</strong>
              <Typography.Text strong style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>
                {formatCountdown(remainingSec)}
              </Typography.Text>
              {saving && <Typography.Text type="secondary">Đang lưu…</Typography.Text>}
              {lastSaveOk && !saving && (
                <Typography.Text type="secondary">
                  Đã lưu {lastSaveOk.toLocaleTimeString()}
                </Typography.Text>
              )}
              <Typography.Text type="secondary">
                {wsState === 'connected' ? '● Realtime' : wsState === 'disconnected' ? '○ Mất kết nối realtime (vẫn lưu qua API)' : ''}
              </Typography.Text>
            </Space>
          }
          description="Đáp án được lưu tự động khi chọn; thêm lưu mỗi ~20s. Mất mạng: bài nháp trong trình duyệt được gửi lại khi có mạng."
        />
      )}

      {!done && remainingSec == null && (
        <Alert
          style={{ marginBottom: 16 }}
          type="info"
          showIcon
          message={
            <Space>
              <span>Đề không giới hạn thời gian (hoặc chưa cấu hình).</span>
              {saving && <Typography.Text type="secondary">Đang lưu…</Typography.Text>}
            </Space>
          }
        />
      )}

      {done && (
        <Alert
          style={{ marginBottom: 16 }}
          type={data.status === 'COMPLETED' ? 'success' : data.status === 'EXPIRED' ? 'warning' : 'info'}
          message={
            data.status === 'COMPLETED'
              ? `Hoàn thành — tổng điểm: ${data.totalScore ?? '—'}`
              : data.status === 'EXPIRED'
                ? 'Hết giờ làm bài — lượt thi đã đóng.'
                : `Trạng thái: ${data.status} (có phần cần chấm tay)`
          }
          showIcon
        />
      )}

      {/* Phase 1 — Banner khi đề ẩn đáp án sau nộp */}
      {done && data.answersHidden && (
        <Alert
          style={{ marginBottom: 16, borderLeft: '4px solid #f59e0b' }}
          type="warning"
          showIcon
          message="Đáp án bị ẩn cho đề thi này"
          description={
            data.exam?.revealAnswersAt
              ? `Đáp án sẽ được công bố sau ${new Date(data.exam.revealAnswersAt).toLocaleString('vi-VN')}. Bạn có thể quay lại sau thời điểm này để xem.`
              : 'Đề này được cấu hình để KHÔNG hiển thị đáp án sau khi nộp. Vui lòng liên hệ giáo viên/quản trị nếu bạn cần xem đáp án.'
          }
        />
      )}

      <Card style={{ marginBottom: 16, borderRadius: 14 }}>
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Progress
              percent={answerProgress.percent}
              size="small"
              style={{ width: 200 }}
            />
            <Typography.Text type="secondary">
              Đã trả lời <strong>{answerProgress.answered}</strong>/{answerProgress.total}
            </Typography.Text>
          </Space>
          <Space wrap>
            <Link href="/learn/history">Lịch sử</Link>
            <Link href="/learn">Danh sách đề</Link>
          </Space>
        </Space>
      </Card>

      <Drawer
        title="Mục lục câu hỏi"
        placement="right"
        open={tocOpen}
        onClose={() => setTocOpen(false)}
        width={tocFullscreen ? '100vw' : 360}
        extra={
          <Space>
            <Button
              icon={<ExpandOutlined />}
              onClick={() => setTocFullscreen((v) => !v)}
              style={{ borderRadius: 12 }}
            >
              {tocFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
            </Button>
          </Space>
        }
      >
        {!tocFullscreen ? (
          // Grouped TOC: section header + list of detailed question rows.
          // Each row shows: index pill, type tag, content preview, points, status.
          // Layout strikes balance — compact enough for 50+ questions to scan,
          // detailed enough for student to recognize WHICH question they're picking.
          <Space direction="vertical" style={{ width: '100%' }} size={16}>
            {tocItemsBySection.map((sec) => (
              <div key={sec.sectionId}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    marginBottom: 10,
                    paddingBottom: 8,
                    borderBottom: '1px solid #e2e8f0',
                  }}
                >
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#475569',
                      background: '#f1f5f9',
                      padding: '2px 8px',
                      borderRadius: 6,
                    }}
                  >
                    {sec.code}
                  </span>
                  <Typography.Text strong style={{ fontSize: 13, flex: 1 }}>
                    {sec.title}
                  </Typography.Text>
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {sec.items.filter((i) => i.answered).length}/{sec.items.length}
                  </Typography.Text>
                </div>
                <Space direction="vertical" size={6} style={{ width: '100%' }}>
                  {sec.items.map((it, localIdx) => {
                    const isActive = it.key === activeEaqId;
                    return (
                      <button
                        key={it.key}
                        type="button"
                        onClick={() => {
                          setTocOpen(false);
                          setCurrentEaq(it.key, 'jump');
                        }}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: 10,
                          border: isActive
                            ? '2px solid #1d8fcf'
                            : it.answered
                              ? '1px solid #bbf7d0'
                              : '1px solid #e2e8f0',
                          background: isActive
                            ? '#eff6ff'
                            : it.answered
                              ? '#f0fdf4'
                              : '#ffffff',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: 10,
                          font: 'inherit',
                          color: '#0f172a',
                          boxShadow: isActive
                            ? '0 4px 12px rgba(29,143,207,0.18)'
                            : '0 1px 2px rgba(15,23,42,0.04)',
                          transition: 'border-color 140ms ease, background 140ms ease',
                        }}
                      >
                        {/* Index pill — fixed width for vertical alignment */}
                        <span
                          style={{
                            minWidth: 28,
                            height: 24,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: isActive
                              ? '#1d8fcf'
                              : it.answered
                                ? '#16a34a'
                                : '#f1f5f9',
                            color: isActive || it.answered ? '#ffffff' : '#475569',
                            borderRadius: 6,
                            fontSize: 12,
                            fontWeight: 700,
                            flexShrink: 0,
                            fontVariantNumeric: 'tabular-nums',
                            marginTop: 1,
                          }}
                        >
                          {localIdx + 1}
                        </span>
                        {/* Question preview block */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              lineHeight: 1.5,
                              color: '#0f172a',
                              fontWeight: 500,
                              overflow: 'hidden',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              wordBreak: 'break-word',
                            }}
                          >
                            {it.preview}
                          </div>
                          {/* Meta row — type + points + status (only if not in default state) */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              marginTop: 4,
                              fontSize: 11,
                              color: '#64748b',
                              flexWrap: 'wrap',
                            }}
                          >
                            {it.type === 'ESSAY' && (
                              <span
                                style={{
                                  background: '#f5f3ff',
                                  border: '1px solid #ddd6fe',
                                  color: '#6d28d9',
                                  padding: '0 6px',
                                  borderRadius: 4,
                                  fontWeight: 500,
                                }}
                              >
                                Tự luận
                              </span>
                            )}
                            {it.type === 'MULTI_CHOICE' && (
                              <span
                                style={{
                                  background: '#fef3c7',
                                  border: '1px solid #fde68a',
                                  color: '#92400e',
                                  padding: '0 6px',
                                  borderRadius: 4,
                                  fontWeight: 500,
                                }}
                              >
                                Nhiều đáp án
                              </span>
                            )}
                            <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                              {it.points} điểm
                            </span>
                            {it.answered ? (
                              <span
                                style={{
                                  marginLeft: 'auto',
                                  color: '#15803d',
                                  fontWeight: 600,
                                }}
                              >
                                ✓ Đã làm
                              </span>
                            ) : (
                              <span
                                style={{
                                  marginLeft: 'auto',
                                  color: '#94a3b8',
                                }}
                              >
                                Chưa làm
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </Space>
              </div>
            ))}
          </Space>
        ) : (
          (() => {
            const selected = tocSelectedId ? flat.find((x) => x.eaq.id === tocSelectedId) : null;
            const selEaq = selected?.eaq ?? active?.eaq ?? null;
            const selSecLabel = selected?.secLabel ?? active?.secLabel ?? '';
            const selPoolLabel = selected?.poolLabel ?? active?.poolLabel ?? '';
            const selIdx = selected ? flat.findIndex((x) => x.eaq.id === selected.eaq.id) + 1 : activeIndex + 1;
            const selAnswered = selEaq
              ? (() => {
                  const v = values[selEaq.id];
                  return v != null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== '');
                })()
              : false;

            return (
              /* Flex layout. Left rail = 340px question list, right = detail.
                 Phase X — fix ordering: cùng thứ tự ở mọi viewport (rail
                 trước, detail sau). Trước đây ≤md dùng column-reverse khiến
                 list xuống dưới, ngược với CMS + start overview. */
              <div
                style={{
                  display: 'flex',
                  gap: 14,
                  height: 'calc(100vh - 160px)',
                  flexDirection: screens.md ? 'row' : 'column',
                  width: '100%',
                  overflow: 'hidden',
                  boxSizing: 'border-box',
                }}
              >
                {/* ── LEFT RAIL: question list ── */}
                <div
                  style={{
                    flex: screens.md ? '0 0 340px' : '1 1 auto',
                    minWidth: 0,
                    height: screens.md ? '100%' : 'auto',
                  }}
                >
                  <Card
                    size="small"
                    title="Danh sách câu hỏi"
                    style={{ height: '100%', borderRadius: 14 }}
                    styles={{ body: { padding: 12, height: 'calc(100% - 46px)', overflow: 'auto' } }}
                  >
                    {/* Same grouped layout as compact drawer — but click sets
                        `tocSelectedId` (preview in right panel) instead of
                        jumping immediately. User confirms via "Đi tới câu này"
                        button in the detail panel. */}
                    <Space direction="vertical" style={{ width: '100%' }} size={14}>
                      {tocItemsBySection.map((sec) => (
                        <div key={sec.sectionId}>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              marginBottom: 8,
                              paddingBottom: 6,
                              borderBottom: '1px solid #e2e8f0',
                            }}
                          >
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: '#475569',
                                background: '#f1f5f9',
                                padding: '2px 8px',
                                borderRadius: 6,
                              }}
                            >
                              {sec.code}
                            </span>
                            <Typography.Text strong style={{ fontSize: 13, flex: 1 }}>
                              {sec.title}
                            </Typography.Text>
                            <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                              {sec.items.filter((i) => i.answered).length}/
                              {sec.items.length}
                            </Typography.Text>
                          </div>
                          <Space direction="vertical" size={6} style={{ width: '100%' }}>
                            {sec.items.map((it, localIdx) => {
                              const selectedItem = it.key === tocSelectedId;
                              const isCurrent = it.key === activeEaqId;
                              return (
                                <button
                                  key={it.key}
                                  type="button"
                                  onClick={() => setTocSelectedId(it.key)}
                                  style={{
                                    width: '100%',
                                    boxSizing: 'border-box',
                                    margin: 0,
                                    padding: '10px 12px',
                                    textAlign: 'left',
                                    font: 'inherit',
                                    color: '#0f172a',
                                    borderRadius: 10,
                                    border: selectedItem
                                      ? '2px solid #1d8fcf'
                                      : isCurrent
                                        ? '1px solid #1d8fcf66'
                                        : it.answered
                                          ? '1px solid #bbf7d0'
                                          : '1px solid #e2e8f0',
                                    background: selectedItem
                                      ? '#eff6ff'
                                      : it.answered
                                        ? '#f0fdf4'
                                        : '#ffffff',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    gap: 10,
                                    boxShadow: selectedItem
                                      ? '0 4px 12px rgba(29,143,207,0.18)'
                                      : '0 1px 2px rgba(15,23,42,0.04)',
                                    transition:
                                      'border-color 140ms ease, background 140ms ease',
                                  }}
                                >
                                  {/* Index pill */}
                                  <span
                                    style={{
                                      minWidth: 28,
                                      height: 24,
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      background: selectedItem
                                        ? '#1d8fcf'
                                        : it.answered
                                          ? '#16a34a'
                                          : '#f1f5f9',
                                      color:
                                        selectedItem || it.answered
                                          ? '#ffffff'
                                          : '#475569',
                                      borderRadius: 6,
                                      fontSize: 12,
                                      fontWeight: 700,
                                      flexShrink: 0,
                                      fontVariantNumeric: 'tabular-nums',
                                      marginTop: 1,
                                    }}
                                  >
                                    {localIdx + 1}
                                  </span>
                                  {/* Preview + meta */}
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div
                                      style={{
                                        fontSize: 13,
                                        lineHeight: 1.5,
                                        color: '#0f172a',
                                        fontWeight: 500,
                                        overflow: 'hidden',
                                        display: '-webkit-box',
                                        WebkitLineClamp: 2,
                                        WebkitBoxOrient: 'vertical',
                                        wordBreak: 'break-word',
                                      }}
                                    >
                                      {it.preview}
                                    </div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        marginTop: 4,
                                        fontSize: 11,
                                        color: '#64748b',
                                        flexWrap: 'wrap',
                                      }}
                                    >
                                      {it.type === 'ESSAY' && (
                                        <span
                                          style={{
                                            background: '#f5f3ff',
                                            border: '1px solid #ddd6fe',
                                            color: '#6d28d9',
                                            padding: '0 6px',
                                            borderRadius: 4,
                                            fontWeight: 500,
                                          }}
                                        >
                                          Tự luận
                                        </span>
                                      )}
                                      {it.type === 'MULTI_CHOICE' && (
                                        <span
                                          style={{
                                            background: '#fef3c7',
                                            border: '1px solid #fde68a',
                                            color: '#92400e',
                                            padding: '0 6px',
                                            borderRadius: 4,
                                            fontWeight: 500,
                                          }}
                                        >
                                          Nhiều đáp án
                                        </span>
                                      )}
                                      <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                                        {it.points} điểm
                                      </span>
                                      {isCurrent && (
                                        <span
                                          style={{
                                            color: '#1d8fcf',
                                            fontWeight: 600,
                                          }}
                                        >
                                          • Đang xem
                                        </span>
                                      )}
                                      {it.answered ? (
                                        <span
                                          style={{
                                            marginLeft: 'auto',
                                            color: '#15803d',
                                            fontWeight: 600,
                                          }}
                                        >
                                          ✓ Đã làm
                                        </span>
                                      ) : (
                                        <span
                                          style={{
                                            marginLeft: 'auto',
                                            color: '#94a3b8',
                                          }}
                                        >
                                          Chưa làm
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </Space>
                        </div>
                      ))}
                    </Space>
                  </Card>
                </div>

                {/* ── RIGHT: question detail (flex-grow) ── */}
                <div style={{ flex: '1 1 auto', minWidth: 0, height: screens.md ? '100%' : 'auto' }}>
                  <Card
                    size="small"
                    title="Chi tiết câu hỏi"
                    style={{ height: '100%', borderRadius: 14 }}
                    styles={{ body: { padding: 16, height: 'calc(100% - 46px)', overflow: 'auto' } }}
                    extra={
                      selEaq ? (
                        <Button
                          type="primary"
                          onClick={() => {
                            setTocOpen(false);
                            setCurrentEaq(selEaq.id, 'jump');
                          }}
                          style={{ borderRadius: 10 }}
                        >
                          Đi tới câu này
                        </Button>
                      ) : null
                    }
                  >
                    {selEaq ? (
                      <Space direction="vertical" style={{ width: '100%' }} size="middle">
                        {/* Header row: tags grouped left, section/pool meta on its
                            own subline below — avoids the awkward push-to-edges
                            that happened when the row used space-between. */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                          <Space wrap size={6}>
                            <Tag color="blue" bordered={false}>{`Câu ${selIdx}/${flat.length}`}</Tag>
                            <Tag bordered={false}>{selEaq.points} điểm</Tag>
                            <Tag color={selAnswered ? 'green' : 'default'} bordered={false}>
                              {selAnswered ? 'Đã làm' : 'Chưa làm'}
                            </Tag>
                            {done &&
                              (() => {
                                const d = detailsByEaqId.get(selEaq.id);
                                if (!d) return <Tag bordered={false}>Chưa có kết quả</Tag>;
                                if (d.isCorrect === true) return <Tag color="green" bordered={false}>Đúng</Tag>;
                                if (d.isCorrect === false) return <Tag color="red" bordered={false}>Sai</Tag>;
                                return <Tag color="gold" bordered={false}>Chờ chấm</Tag>;
                              })()}
                          </Space>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {selSecLabel} · {selPoolLabel}
                          </Typography.Text>
                        </div>

                        <div className="learnQuizQuestionBox">
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            Câu hỏi
                          </Typography.Text>
                          <Typography.Title level={5} style={{ margin: '6px 0 0 0', whiteSpace: 'pre-wrap' }}>
                            {selEaq.snapshot?.content || ''}
                          </Typography.Title>
                        </div>

                        {!done ? (selEaq.snapshot?.type === 'ESSAY' ? renderQ(selEaq) : renderQOneByOne(selEaq)) : null}

                        {done ? (
                          <Card type="inner" size="small" title="Kết quả câu này">
                            <Space direction="vertical" style={{ width: '100%' }} size="small">
                              <Typography.Text type="secondary">
                                <strong>Bạn chọn:</strong> {fmtAnswer(values[selEaq.id])}
                              </Typography.Text>
                              <Typography.Text type="secondary">
                                <strong>Đáp án đúng:</strong> {fmtAnswer(selEaq.snapshot?.correctAnswer)}
                              </Typography.Text>
                              {(() => {
                                const d = detailsByEaqId.get(selEaq.id);
                                if (!d) return null;
                                return (
                                  <>
                                    {d.scoreEarned != null && (
                                      <Typography.Text type="secondary">
                                        <strong>Điểm câu này:</strong> {d.scoreEarned}
                                      </Typography.Text>
                                    )}
                                    {d.teacherComment && d.teacherComment.trim() !== '' && (
                                      <Typography.Paragraph style={{ marginBottom: 0 }}>
                                        <strong>Nhận xét:</strong> {d.teacherComment}
                                      </Typography.Paragraph>
                                    )}
                                  </>
                                );
                              })()}
                            </Space>
                          </Card>
                        ) : null}
                      </Space>
                    ) : (
                      <Typography.Text type="secondary">Chọn 1 câu ở danh sách bên trái.</Typography.Text>
                    )}
                  </Card>
                </div>
              </div>
            );
          })()
        )}
      </Drawer>

      {isOneByOne && active && (
        <div
          style={{
            minHeight: 'calc(100vh - 210px)',
            padding: screens.md ? '18px 0 24px' : '12px 0 18px',
            background: examTheme.gradient,
            borderRadius: 18,
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <ExamThemeBgOverlay theme={examTheme} />
          {/* ── Top-left: dropdown điều hướng phần thi ─────────────────────────
              Nhấn để mở list các phần — chọn phần sẽ jump tới câu đầu của phần đó.
              Hiển thị tên đúng theo CMS (sectionCode — sectionTitle).
              Disabled-feel khi chỉ có 1 phần (vẫn render dropdown nhưng không có
              chevron để khỏi mời gọi click vô ích).
          */}
          <Dropdown
            trigger={['click']}
            disabled={sectionNavItems.length <= 1}
            menu={{
              items: sectionNavItems.map((s) => ({
                key: s.sectionId,
                label: (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      minWidth: 240,
                      maxWidth: 360,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#475569',
                        background: '#f1f5f9',
                        padding: '2px 8px',
                        borderRadius: 6,
                        flexShrink: 0,
                      }}
                    >
                      {s.code}
                    </span>
                    <span
                      style={{
                        flex: 1,
                        fontSize: 13,
                        fontWeight: 500,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {s.title}
                    </span>
                    <span
                      style={{
                        fontSize: 11,
                        color: '#94a3b8',
                        flexShrink: 0,
                      }}
                    >
                      {s.count} câu
                    </span>
                  </div>
                ),
                onClick: () => {
                  if (s.firstEaqId) setCurrentEaq(s.firstEaqId, 'jump');
                },
              })),
              selectedKeys: activeSectionInfo
                ? [activeSectionInfo.sectionId]
                : undefined,
              style: { maxHeight: 400, overflowY: 'auto' },
            }}
          >
            <button
              type="button"
              style={{
                position: 'absolute',
                top: 16,
                left: 16,
                zIndex: 5,
                borderRadius: 10,
                padding: '6px 12px',
                background: 'rgba(0,0,0,0.30)',
                backdropFilter: 'blur(10px)',
                border: '1px solid rgba(255,255,255,0.22)',
                color: '#fff',
                cursor: sectionNavItems.length > 1 ? 'pointer' : 'default',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                maxWidth: 'calc(50% - 16px)',
              }}
              aria-label="Chọn phần thi"
            >
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  color: 'rgba(255,255,255,0.65)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                Phần thi
              </span>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  letterSpacing: 0.2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {activeSectionInfo
                  ? `${activeSectionInfo.code} — ${activeSectionInfo.title}`
                  : active.secLabel}
              </span>
              {sectionNavItems.length > 1 && (
                <span
                  style={{
                    fontSize: 9,
                    opacity: 0.7,
                    transition: 'transform 180ms ease',
                  }}
                  aria-hidden
                >
                  ▼
                </span>
              )}
            </button>
          </Dropdown>

          {/* ── Top-right: nav buttons + countdown ── */}
          {!done && (
            <div
              style={{
                position: 'absolute',
                top: 16,
                right: 16,
                zIndex: 5,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                maxWidth: 'calc(100% - 180px)',
              }}
            >
              <Button
                icon={<UnorderedListOutlined />}
                onClick={() => { setTocFullscreen(false); setTocOpen(true); }}
                style={{
                  borderRadius: 999,
                  background: 'rgba(0,0,0,0.32)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(255,255,255,0.30)',
                  color: '#fff',
                  fontWeight: 600,
                }}
              >
                Câu hỏi
              </Button>
              <Button
                icon={<ExpandOutlined />}
                onClick={() => { setTocFullscreen(true); setTocOpen(true); }}
                style={{
                  borderRadius: 999,
                  background: 'rgba(0,0,0,0.32)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(255,255,255,0.30)',
                  color: '#fff',
                  fontWeight: 600,
                }}
              >
                Toàn màn hình
              </Button>
              {remainingSec != null && (
                <div
                  style={{
                    // Match button height (~32px ant-btn-default) by collapsing to
                    // single-line pill instead of stacked label+value.
                    // Visual weight: turns red when ≤5 min (urgency); pulse-shadow
                    // when ≤1 min (last-minute hint).
                    height: 32,
                    borderRadius: 999,
                    padding: '0 14px',
                    border: `1px solid ${
                      remainingSec < 300
                        ? 'rgba(248,113,113,0.85)'
                        : 'rgba(255,255,255,0.40)'
                    }`,
                    background:
                      remainingSec < 300
                        ? 'rgba(220,38,38,0.45)'
                        : 'rgba(0,0,0,0.32)',
                    backdropFilter: 'blur(10px)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: 14,
                    fontVariantNumeric: 'tabular-nums',
                    letterSpacing: 0.3,
                    boxShadow:
                      remainingSec < 60
                        ? '0 0 0 2px rgba(248,113,113,0.35)'
                        : 'none',
                    transition: 'background 200ms ease, border-color 200ms ease',
                  }}
                  aria-label={`Thời gian còn lại ${formatCountdown(remainingSec)}`}
                >
                  <ClockCircleOutlined style={{ fontSize: 13, opacity: 0.95 }} />
                  <span>{formatCountdown(remainingSec)}</span>
                </div>
              )}
            </div>
          )}

          <div style={{ width: '100%', display: 'flex', justifyContent: 'center', paddingInline: 12 }}>
            <div style={{ width: '100%', maxWidth: 860 }}>
              <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 14px' }}>
                <Image src="/landing/logo.jpeg" alt="sQuiz" width={72} height={72} style={{ borderRadius: 20 }} priority />
              </div>

              {/* Animation wrapper: key re-mounts on question change → triggers slide animation */}
              <div
                key={activeEaqId ?? activeIndex}
                className={`learnQuestionSlide ${
                  navAnim === 'next' ? 'learnSlideNext' :
                  navAnim === 'prev' ? 'learnSlidePrev' :
                  'learnSlideJump'
                }`}
              >
                <Card
                  variant="borderless"
                  style={{
                    borderRadius: 18,
                    boxShadow: '0 22px 70px rgba(0,0,0,0.16)',
                    border: '1px solid rgba(0,0,0,0.06)',
                    backdropFilter: 'blur(8px)',
                    background: 'rgba(255,255,255,0.88)',
                  }}
                  styles={{ body: { padding: screens.md ? 18 : 14 } }}
                >
                  <Space direction="vertical" size={14} style={{ width: '100%' }}>
                    <Space direction="vertical" size={6} style={{ width: '100%' }}>
                      <Space align="center" style={{ width: '100%', justifyContent: 'space-between' }}>
                        <Tag
                          style={{
                            margin: 0,
                            borderRadius: 999,
                            paddingInline: 12,
                            height: 26,
                            display: 'inline-flex',
                            alignItems: 'center',
                            background: 'rgba(0,0,0,0.04)',
                            borderColor: 'rgba(0,0,0,0.10)',
                            color: 'rgba(0,0,0,0.80)',
                            fontWeight: 700,
                            fontSize: 13,
                          }}
                        >
                          Câu {activeIndex + 1}/{flat.length}
                        </Tag>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {answerProgress.answered} câu đã làm
                        </Typography.Text>
                      </Space>
                      <Typography.Text style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.6, display: 'block', whiteSpace: 'pre-wrap' }}>
                        {active.eaq.snapshot?.content || ''}
                      </Typography.Text>
                    </Space>

                    {!done ? renderQOneByOne(active.eaq) : null}

                    {/* Kết quả sau nộp bài */}
                    {done && (() => {
                      const d = detailsByEaqId.get(active.eaq.id);
                      const ic = d?.isCorrect;
                      const v = values[active.eaq.id];
                      return (
                        <div
                          style={{
                            borderRadius: 14,
                            overflow: 'hidden',
                            border: `1.5px solid ${ic === true ? 'rgba(34,197,94,0.35)' : ic === false ? 'rgba(239,68,68,0.30)' : 'rgba(245,158,11,0.35)'}`,
                          }}
                        >
                          {/* Result header */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                              padding: '10px 14px',
                              background: ic === true ? 'rgba(34,197,94,0.10)' : ic === false ? 'rgba(239,68,68,0.08)' : 'rgba(245,158,11,0.10)',
                            }}
                          >
                            {ic === true ? (
                              <CheckCircleFilled style={{ color: '#22c55e', fontSize: 18 }} />
                            ) : ic === false ? (
                              <CloseCircleFilled style={{ color: '#ef4444', fontSize: 18 }} />
                            ) : (
                              <MinusCircleOutlined style={{ color: '#f59e0b', fontSize: 18 }} />
                            )}
                            <Typography.Text strong style={{ fontSize: 14, color: ic === true ? '#15803d' : ic === false ? '#b91c1c' : '#b45309' }}>
                              {ic === true ? 'Trả lời đúng' : ic === false ? 'Trả lời sai' : 'Chờ chấm điểm'}
                            </Typography.Text>
                            {d?.scoreEarned != null && (
                              <Tag style={{ marginLeft: 'auto', fontWeight: 700, margin: 0 }}>
                                {d.scoreEarned} điểm
                              </Tag>
                            )}
                          </div>
                          {/* Result body */}
                          <div style={{ padding: '12px 14px' }}>
                            <Space direction="vertical" size={6} style={{ width: '100%' }}>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                                <Typography.Text type="secondary" style={{ fontSize: 13, flexShrink: 0 }}>Bạn chọn:</Typography.Text>
                                <Typography.Text style={{ fontSize: 13, fontWeight: 600, color: ic === false ? '#ef4444' : 'rgba(0,0,0,0.85)' }}>
                                  {fmtAnswer(v) || '—'}
                                </Typography.Text>
                              </div>
                              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                                <Typography.Text type="secondary" style={{ fontSize: 13, flexShrink: 0 }}>Đáp án đúng:</Typography.Text>
                                <Typography.Text style={{ fontSize: 13, fontWeight: 700, color: '#16a34a' }}>
                                  {fmtAnswer(active.eaq.snapshot?.correctAnswer)}
                                </Typography.Text>
                              </div>
                              {d?.teacherComment?.trim() && (
                                <div style={{ borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: 8, marginTop: 4 }}>
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    <em>{d.teacherComment}</em>
                                  </Typography.Text>
                                </div>
                              )}
                            </Space>
                          </div>
                        </div>
                      );
                    })()}

                    <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                      <Button
                        size="large"
                        disabled={activeIndex <= 0}
                        onClick={() => {
                          const prev = flat[activeIndex - 1];
                          if (prev) setCurrentEaq(prev.eaq.id, 'prev');
                        }}
                        style={{ borderRadius: 999, height: 42, paddingInline: 20 }}
                      >
                        ← Trước
                      </Button>
                      <Button
                        type="primary"
                        size="large"
                        disabled={activeIndex >= flat.length - 1}
                        onClick={() => {
                          const next = flat[activeIndex + 1];
                          if (next) setCurrentEaq(next.eaq.id, 'next');
                        }}
                        style={{
                          minWidth: 160,
                          borderRadius: 999,
                          height: 42,
                          fontWeight: 800,
                          background: activeIndex >= flat.length - 1 ? undefined : 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)',
                          border: 'none',
                          boxShadow: activeIndex >= flat.length - 1 ? undefined : '0 10px 26px rgba(29,143,207,0.30)',
                        }}
                      >
                        Tiếp theo →
                      </Button>
                    </Space>
                  </Space>
                </Card>
              </div>

              {/* ── Action bar: sticky bottom, ngoài Card, trong container ── */}
              {!done && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    padding: '14px 4px',
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 10,
                  }}
                >
                  <Button
                    size="large"
                    icon={<FileSearchOutlined />}
                    onClick={checkMissing}
                    style={{
                      borderRadius: 999,
                      height: 44,
                      paddingInline: 20,
                      fontWeight: 600,
                      background: 'rgba(255,255,255,0.15)',
                      border: '1px solid rgba(255,255,255,0.30)',
                      color: '#fff',
                    }}
                  >
                    {(() => {
                      const n = flat.filter((it) => !isAnswered(values[it.eaq.id])).length;
                      return n > 0 ? `Kiểm tra câu thiếu (còn ${n}/${flat.length})` : 'Tất cả đã trả lời ✓';
                    })()}
                  </Button>
                  <Button
                    size="large"
                    icon={<SendOutlined />}
                    loading={submitting}
                    disabled={submitting}
                    onClick={submit}
                    style={{
                      borderRadius: 999,
                      height: 44,
                      paddingInline: 28,
                      minWidth: 160,
                      background: submitting ? undefined : 'linear-gradient(135deg,#ea580c 0%,#f97316 100%)',
                      border: 'none',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: 15,
                      boxShadow: submitting ? undefined : '0 10px 28px rgba(234,88,12,0.35)',
                    }}
                  >
                    Nộp bài
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!isOneByOne && (
        <div
          style={{
            minHeight: 'calc(100vh - 210px)',
            padding: screens.md ? '18px 0 24px' : '12px 0 18px',
            // Review mode (post-submission) is for reading, NOT focus-mode.
            // Use a calm light surface instead of the dark gradient (which was
            // too heavy for long-form reading + made stat tiles need glass effect).
            // Only IN_PROGRESS keeps the gradient (immersive test-taking).
            background: done
              ? 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)'
              : examTheme.gradient,
            borderRadius: 18,
            position: 'relative',
            overflow: 'hidden',
            border: done ? '1px solid #e2e8f0' : undefined,
          }}
        >
          {!done && <ExamThemeBgOverlay theme={examTheme} />}
          {/* ── Top-left: nhãn đề thi ── */}
          <div
            style={{
              position: 'absolute',
              top: 16,
              left: 16,
              zIndex: 5,
              borderRadius: 10,
              padding: '6px 14px',
              // Top-left badge: calm style for review, glassy for in-progress
              background: done ? '#ffffff' : 'rgba(0,0,0,0.30)',
              backdropFilter: done ? undefined : 'blur(10px)',
              border: done ? '1px solid #e2e8f0' : '1px solid rgba(255,255,255,0.22)',
              maxWidth: 'calc(50% - 16px)',
              boxShadow: done ? '0 1px 2px rgba(15,23,42,0.04)' : undefined,
            }}
          >
            <Typography.Text
              style={{
                color: done ? '#0f172a' : '#fff',
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: 0.2,
              }}
              ellipsis={{ tooltip: data.exam.title }}
            >
              {data.exam.title}
            </Typography.Text>
          </div>

          {/* ── Top-right: nav buttons + countdown ── */}
          {!done && (
            <div
              style={{
                position: 'absolute',
                top: 16,
                right: 16,
                zIndex: 5,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                maxWidth: 'calc(50% - 16px)',
              }}
            >
              <Button
                icon={<UnorderedListOutlined />}
                onClick={() => { setTocFullscreen(false); setTocOpen(true); }}
                style={{
                  borderRadius: 999,
                  background: 'rgba(0,0,0,0.32)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(255,255,255,0.30)',
                  color: '#fff',
                  fontWeight: 600,
                }}
              >
                Câu hỏi
              </Button>
              <Button
                icon={<ExpandOutlined />}
                onClick={() => { setTocFullscreen(true); setTocOpen(true); }}
                style={{
                  borderRadius: 999,
                  background: 'rgba(0,0,0,0.32)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgba(255,255,255,0.30)',
                  color: '#fff',
                  fontWeight: 600,
                }}
              >
                Toàn màn hình
              </Button>
              {remainingSec != null && (
                <div
                  style={{
                    // Match button height (~32px ant-btn-default) by collapsing to
                    // single-line pill instead of stacked label+value.
                    // Visual weight: turns red when ≤5 min (urgency); pulse-shadow
                    // when ≤1 min (last-minute hint).
                    height: 32,
                    borderRadius: 999,
                    padding: '0 14px',
                    border: `1px solid ${
                      remainingSec < 300
                        ? 'rgba(248,113,113,0.85)'
                        : 'rgba(255,255,255,0.40)'
                    }`,
                    background:
                      remainingSec < 300
                        ? 'rgba(220,38,38,0.45)'
                        : 'rgba(0,0,0,0.32)',
                    backdropFilter: 'blur(10px)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    color: '#fff',
                    fontWeight: 700,
                    fontSize: 14,
                    fontVariantNumeric: 'tabular-nums',
                    letterSpacing: 0.3,
                    boxShadow:
                      remainingSec < 60
                        ? '0 0 0 2px rgba(248,113,113,0.35)'
                        : 'none',
                    transition: 'background 200ms ease, border-color 200ms ease',
                  }}
                  aria-label={`Thời gian còn lại ${formatCountdown(remainingSec)}`}
                >
                  <ClockCircleOutlined style={{ fontSize: 13, opacity: 0.95 }} />
                  <span>{formatCountdown(remainingSec)}</span>
                </div>
              )}
            </div>
          )}

          <div style={{ width: '100%', display: 'flex', justifyContent: 'center', paddingInline: 12 }}>
            <div style={{ width: '100%', maxWidth: 980 }}>
              <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 14px' }}>
                <Image src="/landing/logo.jpeg" alt="sQuiz" width={72} height={72} style={{ borderRadius: 20 }} priority />
              </div>

              {/* ── Score summary (chỉ hiện sau khi nộp bài) ── */}
              {/*
                Light theme score panel — replaces previous "glass on dark" tiles.
                Layout split into 2 zones:
                  LEFT  : score block (trophy + big number + label)
                  RIGHT : equal-width 4-tile grid (Đúng / Sai / Chờ / Tổng)
                All 4 tiles share same height/padding via `flex: 1` so labels
                align horizontally regardless of digit count.
              */}
              {/* Phase 4 — kết quả Level (chỉ hiện khi đề Kiểm tra Level đã áp dụng xong) */}
              {done && data.levelResult && (() => {
                const meta = LEVEL_CHANGE_META[data.levelResult.changeType] ?? LEVEL_CHANGE_META.KEEP;
                const { fromLevel, toLevel } = data.levelResult;
                return (
                  <div
                    style={{
                      marginBottom: 16,
                      borderRadius: 16,
                      padding: screens.md ? '24px' : '16px',
                      background: meta.bg,
                      border: `1px solid ${meta.color}33`,
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: 40, lineHeight: 1, marginBottom: 6 }}>{meta.emoji}</div>
                    <Typography.Text style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: meta.color }}>
                      {meta.label}
                    </Typography.Text>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 8 }}>
                      {fromLevel && (
                        <>
                          <Tag style={{ borderRadius: 999, fontSize: 14, padding: '4px 12px' }}>{fromLevel.code}</Tag>
                          <span style={{ color: '#94a3b8' }}>→</span>
                        </>
                      )}
                      <Tag color="blue" style={{ borderRadius: 999, fontSize: 16, fontWeight: 700, padding: '6px 16px' }}>
                        {toLevel.code} — {toLevel.name}
                      </Tag>
                    </div>
                  </div>
                );
              })()}

              {done && scoreStats && (
                <div
                  className="attemptScoreSummary"
                  style={{
                    marginBottom: 16,
                    borderRadius: 16,
                    padding: screens.md ? '20px 24px' : '16px 16px',
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 1px 3px rgba(15,23,42,0.04)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'stretch',
                      gap: screens.md ? 24 : 12,
                      flexWrap: screens.md ? 'nowrap' : 'wrap',
                    }}
                  >
                    {/* ── Score block — trophy + big number ── */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 14,
                        flex: screens.md ? '0 0 auto' : '1 1 100%',
                        paddingRight: screens.md ? 24 : 0,
                        borderRight: screens.md ? '1px solid #e2e8f0' : 'none',
                        borderBottom: screens.md ? 'none' : '1px solid #e2e8f0',
                        paddingBottom: screens.md ? 0 : 12,
                        minWidth: 160,
                      }}
                    >
                      <div
                        style={{
                          width: 52,
                          height: 52,
                          borderRadius: 14,
                          background: '#fef3c7',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <TrophyFilled style={{ fontSize: 26, color: '#d97706' }} />
                      </div>
                      <div>
                        <Typography.Text
                          style={{
                            color: '#0f172a',
                            fontSize: screens.md ? 30 : 26,
                            fontWeight: 800,
                            lineHeight: 1,
                            display: 'block',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {data.totalScore != null ? data.totalScore : `${scoreStats.pct}%`}
                        </Typography.Text>
                        <Typography.Text
                          style={{
                            color: '#64748b',
                            fontSize: 11,
                            fontWeight: 500,
                            display: 'block',
                            marginTop: 4,
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                          }}
                        >
                          {data.totalScore != null ? 'Tổng điểm' : 'Tỉ lệ đúng'}
                        </Typography.Text>
                      </div>
                    </div>

                    {/* ── Stat tiles — equal flex:1 → equal width ── */}
                    <div
                      style={{
                        flex: 1,
                        display: 'grid',
                        gridTemplateColumns: `repeat(${scoreStats.pending > 0 ? 4 : 3}, 1fr)`,
                        gap: 8,
                      }}
                    >
                      <StatTile
                        label="Đúng"
                        value={scoreStats.correct}
                        icon={<CheckCircleFilled />}
                        color="#16a34a"
                      />
                      <StatTile
                        label="Sai"
                        value={scoreStats.wrong}
                        icon={<CloseCircleFilled />}
                        color="#dc2626"
                      />
                      {scoreStats.pending > 0 && (
                        <StatTile
                          label="Chờ chấm"
                          value={scoreStats.pending}
                          icon={<MinusCircleOutlined />}
                          color="#d97706"
                        />
                      )}
                      <StatTile
                        label="Tổng câu"
                        value={scoreStats.total}
                        color="#475569"
                      />
                    </div>
                  </div>
                </div>
              )}

              <Card
                variant="borderless"
                style={{
                  borderRadius: 18,
                  boxShadow: '0 22px 70px rgba(0,0,0,0.16)',
                  border: '1px solid rgba(0,0,0,0.06)',
                  backdropFilter: 'blur(8px)',
                  background: 'rgba(255,255,255,0.88)',
                }}
                styles={{ body: { padding: screens.md ? 18 : 14 } }}
              >
                <Space direction="vertical" size={14} style={{ width: '100%' }}>
                  {/* ── Danh sách câu hỏi: flat 2 lớp (section divider → question card) ── */}
                  <div style={{ paddingRight: 4 }}>
                    {groupedBySectionAndPool.map((g) => {
                      const sectionLabel = `${g.section?.code ?? '?'} — ${g.section?.title ?? 'Phần khác'}`;
                      const sectionTotal = g.pools.reduce((s, p) => s + p.items.length, 0);

                      return (
                        <div key={g.section?.id ?? '__AUTO__'} style={{ marginBottom: 28 }}>
                          {/* Section divider — không dùng Card, chỉ là row gọn */}
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 10,
                              marginBottom: 12,
                              paddingBottom: 10,
                              borderBottom: '1.5px solid rgba(0,0,0,0.07)',
                            }}
                          >
                            <div
                              style={{
                                width: 4,
                                height: 20,
                                borderRadius: 2,
                                background: examTheme.accentColor,
                                flexShrink: 0,
                              }}
                            />
                            <Typography.Text strong style={{ fontSize: 14, flex: 1 }}>
                              {sectionLabel}
                            </Typography.Text>
                            <Typography.Text type="secondary" style={{ fontSize: 12, flexShrink: 0 }}>
                              {sectionTotal} câu
                            </Typography.Text>
                          </div>

                          {/* Questions — một card phẳng cho mỗi câu */}
                          <Space direction="vertical" style={{ width: '100%' }} size={10}>
                            {g.pools.flatMap((p) =>
                              p.items.map((eaq) => {
                                const globalIdx = globalIdxMap.get(eaq.id) ?? 0;
                                const v = values[eaq.id];
                                const answered = v != null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== '');
                                const d = detailsByEaqId.get(eaq.id);
                                const qType = eaq.snapshot?.type || '';
                                const isCorrect = d?.isCorrect;

                                return (
                                  <div
                                    key={eaq.id}
                                    id={`attempt-q-${eaq.id}`}
                                    style={{ scrollMarginTop: 80 }}
                                  >
                                    <Card
                                      style={{
                                        borderRadius: 12,
                                        // Restrained borders — only colored when reviewing a wrong answer.
                                        // Pre-submit / pending / correct all use neutral borders to avoid
                                        // making "correct" cards look busy alongside dozens of others.
                                        border: done && isCorrect === false
                                          ? '1px solid #fecaca'
                                          : '1px solid #e2e8f0',
                                      }}
                                      styles={{ body: { padding: screens.md ? 16 : 12 } }}
                                    >
                                      {/* ── Header: number + meta + status, single row, consistent gaps ── */}
                                      <div
                                        style={{
                                          display: 'flex',
                                          alignItems: 'center',
                                          gap: 10,
                                          marginBottom: 10,
                                          flexWrap: 'wrap',
                                        }}
                                      >
                                        {/* Question index — visual anchor (not a tag, just a number badge) */}
                                        <span
                                          style={{
                                            fontSize: 12,
                                            fontWeight: 700,
                                            color: '#475569',
                                            background: '#f1f5f9',
                                            padding: '2px 8px',
                                            borderRadius: 6,
                                            fontVariantNumeric: 'tabular-nums',
                                          }}
                                        >
                                          Câu {globalIdx + 1}/{flat.length}
                                        </span>
                                        {/* Score chip — minimal */}
                                        <span
                                          style={{
                                            fontSize: 12,
                                            color: '#64748b',
                                          }}
                                        >
                                          {eaq.points} điểm
                                        </span>
                                        {qType === 'MULTI_CHOICE' && (
                                          <span
                                            style={{
                                              fontSize: 11,
                                              color: '#7c3aed',
                                              background: '#f5f3ff',
                                              border: '1px solid #ddd6fe',
                                              padding: '2px 8px',
                                              borderRadius: 6,
                                              fontWeight: 500,
                                            }}
                                          >
                                            Nhiều đáp án
                                          </span>
                                        )}
                                        {/* Pool label — secondary info, push to right */}
                                        {p.key !== 'DIRECT' && (
                                          <span
                                            style={{
                                              fontSize: 11,
                                              color: '#0369a1',
                                              background: '#f0f9ff',
                                              border: '1px solid #bae6fd',
                                              padding: '2px 8px',
                                              borderRadius: 6,
                                              fontWeight: 500,
                                              marginLeft: 'auto',
                                            }}
                                          >
                                            {p.title}
                                          </span>
                                        )}
                                        {/* Status badge — always RIGHT, with consistent shape */}
                                        <QuestionStatusBadge
                                          done={done}
                                          isCorrect={isCorrect ?? null}
                                          answered={answered}
                                          alignRight={p.key === 'DIRECT'}
                                        />
                                      </div>

                                      {/* ── Nội dung câu hỏi ── */}
                                      <Typography.Text
                                        style={{
                                          fontSize: 15,
                                          fontWeight: 700,
                                          display: 'block',
                                          marginBottom: 14,
                                          whiteSpace: 'pre-wrap',
                                          lineHeight: 1.6,
                                        }}
                                      >
                                        {eaq.snapshot?.content || ''}
                                      </Typography.Text>

                                      {/* ── Phần trả lời (khi đang làm bài) ── */}
                                      {!done && (qType === 'ESSAY' ? renderQ(eaq) : renderQOneByOne(eaq))}

                                      {/* ── Kết quả inline (sau khi nộp) ── */}
                                      {/*
                                        Cleaner result block — reduces visual noise:
                                        - No double-border (status badge in card header already shows state)
                                        - Single light surface; left-accent stripe communicates state
                                        - Definition-list pattern (label/value) with consistent typography
                                        - Score shown ONLY when meaningful (not "+0" for pending)
                                      */}
                                      {done && (
                                        <ResultInlineBlock
                                          isCorrect={isCorrect ?? null}
                                          studentAnswer={fmtAnswer(v) || '—'}
                                          studentAnswerHtml={extractRichHtml(v)}
                                          correctAnswer={fmtAnswer(eaq.snapshot?.correctAnswer)}
                                          scoreEarned={d?.scoreEarned ?? null}
                                          teacherComment={d?.teacherComment ?? null}
                                          teacherCommentHtml={
                                            d?.teacherComment && d.teacherComment.includes('<')
                                              ? d.teacherComment
                                              : null
                                          }
                                          isEssay={qType === 'ESSAY'}
                                        />
                                      )}
                                    </Card>
                                  </div>
                                );
                              })
                            )}
                          </Space>
                        </div>
                      );
                    })}
                  </div>

                </Space>
              </Card>

              {/* ── Action bar: sticky bottom, ngoài Card, trong container ── */}
              {!done && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    padding: '14px 4px',
                    position: 'sticky',
                    bottom: 0,
                    zIndex: 10,
                  }}
                >
                  <Button
                    size="large"
                    icon={<FileSearchOutlined />}
                    onClick={checkMissing}
                    style={{
                      borderRadius: 999,
                      height: 44,
                      paddingInline: 20,
                      fontWeight: 600,
                      background: 'rgba(255,255,255,0.15)',
                      border: '1px solid rgba(255,255,255,0.30)',
                      color: '#fff',
                    }}
                  >
                    {(() => {
                      const n = flat.filter((it) => !isAnswered(values[it.eaq.id])).length;
                      return n > 0 ? `Kiểm tra câu thiếu (còn ${n}/${flat.length})` : 'Tất cả đã trả lời ✓';
                    })()}
                  </Button>
                  <Button
                    size="large"
                    icon={<SendOutlined />}
                    loading={submitting}
                    disabled={submitting}
                    onClick={submit}
                    style={{
                      borderRadius: 999,
                      height: 44,
                      paddingInline: 28,
                      minWidth: 160,
                      background: submitting ? undefined : 'linear-gradient(135deg,#ea580c 0%,#f97316 100%)',
                      border: 'none',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: 15,
                      boxShadow: submitting ? undefined : '0 10px 28px rgba(234,88,12,0.35)',
                    }}
                  >
                    Nộp bài
                  </Button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
