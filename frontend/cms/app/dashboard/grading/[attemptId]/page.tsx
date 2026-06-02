'use client';

import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleFilled,
  EditOutlined,
  FileTextOutlined,
  RobotFilled,
  RobotOutlined,
  SaveOutlined,
  ThunderboltFilled,
  UserOutlined,
  WarningFilled,
  WarningOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { apiFetch } from '@/lib/api';

// PA-4: lazy-load editor để KaTeX + TipTap bundle không vào initial load của
// grading detail page (page đã nặng với MC/Essay tabs + AI grading).
const RichTextEditor = dynamic(() => import('@/components/editor/RichTextEditor'), { ssr: false });

// ─── Design tokens ────────────────────────────────────────────────────────────
//
// Calm, disciplined palette: ONE neutral surface, ONE primary accent (slate-blue),
// status colors used ONLY on icons/text — never as full backgrounds.
// Replaces the previous "rainbow" of green/red/indigo/blue/amber backgrounds.

const C = {
  // Surfaces
  bg: '#f8fafc',          // page bg
  surface: '#ffffff',     // card bg
  surfaceMuted: '#f8fafc',// inset boxes
  // Text
  text: '#0f172a',        // primary
  textSecondary: '#475569',
  textMuted: '#94a3b8',
  // Lines
  border: '#e2e8f0',
  borderStrong: '#cbd5e1',
  // Single accent for primary actions / AI brand
  accent: '#4f46e5',      // indigo-600 for AI features
  accentSoft: '#eef2ff',
  // Status (icons + text only — NOT backgrounds)
  success: '#16a34a',
  successSoft: '#f0fdf4',
  danger: '#dc2626',
  dangerSoft: '#fef2f2',
  warning: '#d97706',
  warningSoft: '#fffbeb',
};

// ─── Types ────────────────────────────────────────────────────────────────────

type ProviderKey = 'anthropic' | 'openai' | 'google' | 'gemma';

type RubricCriterion = { criterion: string; weight: number; description?: string };

type RawOption = string | { label?: string; text?: string };

type Snapshot = {
  content?: string;
  type?: string;
  options?: RawOption[];
  correctAnswer?: unknown;
  sampleAnswer?: string;
  gradingRubric?: RubricCriterion[];
};

type Eaq = {
  id: string;
  points: string;
  snapshot?: Snapshot | null;
};

type Detail = {
  id: string;
  scoreEarned: string | null;
  isCorrect: boolean | null;
  teacherComment: string | null;
  studentAnswer: unknown;
  examAttemptQuestionId: string | null;
};

type Attempt = {
  id: string;
  status: string;
  exam: { title: string };
  user?: { fullName: string; email: string };
  examAttemptQuestions: Eaq[];
  attemptDetails: Detail[];
  /** Teacher's overall feedback for this attempt (separate from per-question comments). */
  teacherFeedback?: string | null;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const QUESTION_TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: 'Trắc nghiệm 1 đáp án',
  MULTI_CHOICE: 'Trắc nghiệm nhiều đáp án',
  LISTENING_MC: 'Nghe hiểu',
  READING_MC: 'Đọc hiểu',
  ERROR_IDENTIFICATION: 'Tìm lỗi sai',
  OFFICE_TASK: 'Bài tập tin học',
  ESSAY: 'Tự luận',
};

const AUTO_GRADED_TYPES = new Set([
  'SINGLE_CHOICE',
  'MULTI_CHOICE',
  'LISTENING_MC',
  'READING_MC',
  'ERROR_IDENTIFICATION',
  'OFFICE_TASK',
]);

// ─── Helpers ──────────────────────────────────────────────────────────────────

const getOptionLabel = (opt: RawOption, idx: number): string => {
  if (typeof opt === 'object' && opt?.label) return String(opt.label);
  return String.fromCharCode(65 + idx);
};

const getOptionText = (opt: RawOption): string => {
  if (typeof opt === 'string') return opt;
  if (typeof opt === 'object' && opt?.text) return String(opt.text);
  return '';
};

const toLabelSet = (val: unknown): Set<string> => {
  if (val == null) return new Set();
  if (typeof val === 'string') return new Set([val]);
  if (Array.isArray(val)) return new Set(val.map((x) => String(x)));
  if (typeof val === 'object') {
    const set = new Set<string>();
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v) set.add(k);
    }
    return set;
  }
  return new Set();
};

const parseAiComment = (comment: string | null) => {
  if (!comment) return { isAi: false, provider: '', model: '', body: comment ?? '' };
  const m = comment.match(/^\[AI ([^/\]]+)\/([^\]]+)\]\s*([\s\S]*)$/);
  if (!m) return { isAi: false, provider: '', model: '', body: comment };
  return { isAi: true, provider: m[1], model: m[2], body: m[3] };
};

type QuestionState =
  | 'auto-correct'
  | 'auto-wrong'
  | 'auto-zero-empty' // ESSAY: học viên không trả lời → 0đ, không cần chấm
  | 'ai-graded'
  | 'manual-graded'
  | 'pending-essay'
  | 'unknown';

/** Detect if a student answer is effectively empty (no text, only whitespace, etc.). */
const isStudentAnswerEmpty = (val: unknown): boolean => {
  if (val == null) return true;
  if (typeof val === 'string') return val.trim() === '';
  if (Array.isArray(val)) return val.length === 0;
  if (typeof val === 'object') {
    return Object.keys(val as object).length === 0;
  }
  return false;
};

/**
 * Determine grading state from detail + attempt context.
 *
 * Important: backend initializes `scoreEarned: 0` for new ESSAY attempt details
 * (not null), so checking `scoreEarned == null` was wrong — it incorrectly
 * classified pending essays as "graded with 0 points".
 *
 * Correct signals:
 * - ESSAY graded ⇔ has `teacherComment` set OR attempt status is COMPLETED
 *   (when teacher saves manually without typing a comment, server may store
 *   teacherComment as null but status flips to COMPLETED → still counts as graded)
 * - AI vs manual ⇔ `teacherComment` starts with `[AI provider/model]` prefix
 */
const getQuestionState = (
  d: Detail,
  snap?: Snapshot | null,
  attemptStatus?: string,
): QuestionState => {
  const type = snap?.type ?? '';
  if (AUTO_GRADED_TYPES.has(type)) {
    return d.isCorrect ? 'auto-correct' : 'auto-wrong';
  }
  if (type === 'ESSAY') {
    // Special case: học viên bỏ trống bài tự luận → tự động 0đ, không cần chấm.
    // Áp dụng KHI bài chưa được chấm thật bởi GV/AI (tránh ghi đè feedback nếu
    // có); nếu đã có comment hợp lệ → tôn trọng kết quả chấm.
    const hasComment = d.teacherComment != null && d.teacherComment !== '';
    if (!hasComment && isStudentAnswerEmpty(d.studentAnswer)) {
      return 'auto-zero-empty';
    }
    const isCompleted = attemptStatus === 'COMPLETED';
    if (!hasComment && !isCompleted) return 'pending-essay';
    const ai = parseAiComment(d.teacherComment).isAi;
    return ai ? 'ai-graded' : 'manual-graded';
  }
  return 'unknown';
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function GradingDetailPage() {
  const params = useParams();
  const attemptId = params.attemptId as string;
  const router = useRouter();
  const { message } = App.useApp();

  const [att, setAtt] = useState<Attempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiProvider, setAiProvider] = useState<ProviderKey>('anthropic');
  const [gradingDetail, setGradingDetail] = useState<Set<string>>(new Set());
  const [gradingAll, setGradingAll] = useState(false);
  // editingDetail state retired — graded essay form is always inline now.

  /**
   * Chế độ chỉnh sửa.
   * - PENDING_GRADING (lần đầu chấm)  → mặc định bật (editable).
   * - COMPLETED (xem lại / sửa điểm) → mặc định tắt (read-only); user bấm
   *   nút "Chỉnh sửa điểm" để bật.
   * Reset mỗi khi `att` reload từ server.
   */
  const [editMode, setEditMode] = useState(true);

  /** Active tab — persists for the session (URL hash optional, deferred). */
  const [activeTab, setActiveTab] = useState<'mc' | 'essay' | 'feedback'>('mc');
  /** Local draft of overall feedback (synced from server on load, sent on Save). */
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [savingFeedback, setSavingFeedback] = useState(false);

  const [form] = Form.useForm<{
    items: Record<string, { score: number; comment?: string }>;
  }>();

  /**
   * Watch live form values to recompute pendingEssayCount correctly.
   *
   * Bug fix: stats.pending was computed from stale server state (att.attemptDetails),
   * so the save button stayed disabled even after the teacher filled in score+comment.
   * Now we use the live form values as the source of truth for the pending check.
   */
  const watchedItems = Form.useWatch('items', form);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Attempt>(`/attempts/${attemptId}`);
      setAtt(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được lượt thi');
    } finally {
      setLoading(false);
    }
  }, [attemptId, message]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!att) return;
    const items: Record<string, { score: number; comment?: string }> = {};
    for (const d of att.attemptDetails || []) {
      const score = d.scoreEarned != null ? Number(d.scoreEarned) : 0;
      items[d.id] = { score, comment: d.teacherComment || undefined };
    }
    form.setFieldsValue({ items });
    setFeedbackDraft(att.teacherFeedback ?? '');
    // Khi load attempt: COMPLETED → view-only, PENDING_GRADING → edit mode.
    setEditMode(att.status !== 'COMPLETED');
  }, [att, form]);

  const isCompleted = att?.status === 'COMPLETED';
  const isReadOnly = isCompleted && !editMode;

  const save = async () => {
    try {
      const v = await form.validateFields();
      const items = v.items || {};
      // Important: send '' (empty string) instead of undefined for missing comments.
      // The backend uses `?? null` which treats undefined as null → next page load
      // would mistakenly show the question as "pending" because we use teacherComment
      // as the "graded" signal. Empty string is preserved as "graded with no comment".
      const details = Object.entries(items).map(([id, row]) => ({
        id,
        scoreEarned: row.score,
        teacherComment: row.comment ?? '',
      }));
      await apiFetch(`/attempts/${attemptId}/grade`, {
        method: 'PATCH',
        // Include teacherFeedback so finalize-grading also captures any
        // last-minute changes from the Nhận xét chung tab in one request.
        body: JSON.stringify({ details, teacherFeedback: feedbackDraft }),
      });
      if (isCompleted) {
        // Regrade flow: stay on page, reload to refresh gradedAt + view-mode.
        message.success('Đã lưu thay đổi điểm/nhận xét');
        setEditMode(false);
        await load();
      } else {
        // First-time grading: redirect back to list as before.
        message.success('Đã lưu điểm và hoàn tất chấm');
        router.push('/dashboard/grading');
      }
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const aiGradeDetail = async (detailId: string) => {
    setGradingDetail((s) => new Set([...s, detailId]));
    try {
      const res = await apiFetch<{
        ok: boolean;
        result: { score: number; comment: string; model: string; provider: string };
      }>(`/ai-grading/grade-detail/${detailId}`, {
        method: 'POST',
        body: JSON.stringify({ provider: aiProvider }),
      });

      if (res.ok) {
        const cur = form.getFieldValue(['items', detailId]) as
          | { score: number; comment?: string }
          | undefined;
        form.setFieldValue(['items', detailId], {
          ...(cur ?? {}),
          score: res.result.score,
          comment: `[AI ${res.result.provider}/${res.result.model}] ${res.result.comment}`,
        });
        message.success(`AI chấm xong — điểm: ${res.result.score}`);
        load();
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'AI chấm thất bại');
    } finally {
      setGradingDetail((s) => {
        const next = new Set(s);
        next.delete(detailId);
        return next;
      });
    }
  };

  const aiGradeAll = async () => {
    setGradingAll(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        total: number;
        succeeded: number;
        failed: number;
        details: Array<{
          detailId: string;
          result: { score: number; comment: string; model: string; provider: string } | null;
          error?: string;
        }>;
      }>(`/ai-grading/grade-attempt/${attemptId}`, {
        method: 'POST',
        body: JSON.stringify({ provider: aiProvider }),
      });

      for (const item of res.details) {
        if (item.result) {
          const cur = form.getFieldValue(['items', item.detailId]) as
            | { score: number; comment?: string }
            | undefined;
          form.setFieldValue(['items', item.detailId], {
            ...(cur ?? {}),
            score: item.result.score,
            comment: `[AI ${item.result.provider}/${item.result.model}] ${item.result.comment}`,
          });
        }
      }

      if (res.total === 0) {
        message.info('Không có câu tự luận chưa chấm nào');
      } else if (res.succeeded === 0) {
        // Total > 0 but ZERO succeeded → expose the actual underlying errors
        // so user can see why AI rejected the request (auth fail, rubric thiếu, ...).
        const errors = res.details
          .filter((d) => d.error)
          .map((d) => d.error)
          .filter((e, i, arr) => arr.indexOf(e) === i); // dedupe
        const firstError = errors[0] ?? 'Không rõ lý do';
        message.error({
          content: `AI không chấm được câu nào — ${firstError}${
            errors.length > 1 ? ` (+${errors.length - 1} lỗi khác)` : ''
          }`,
          duration: 8,
        });
      } else if (res.failed > 0) {
        const errors = res.details
          .filter((d) => d.error)
          .map((d) => d.error)
          .filter((e, i, arr) => arr.indexOf(e) === i);
        message.warning({
          content: `AI chấm ${res.succeeded}/${res.total} câu — ${res.failed} câu lỗi: ${errors[0] ?? ''}`,
          duration: 6,
        });
      } else {
        message.success(`AI đã chấm xong ${res.succeeded}/${res.total} câu`);
      }
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'AI chấm thất bại');
    } finally {
      setGradingAll(false);
    }
  };

  const eaqMap = useMemo(() => {
    const m = new Map<string, Eaq>();
    for (const e of att?.examAttemptQuestions ?? []) m.set(e.id, e);
    return m;
  }, [att]);

  const stats = useMemo(() => {
    if (!att) return null;
    let autoCorrect = 0;
    let autoWrong = 0;
    let autoZeroEmpty = 0;
    let aiGraded = 0;
    let manualGraded = 0;
    let pending = 0;
    let totalScore = 0;
    let maxScore = 0;
    for (const d of att.attemptDetails) {
      const eaq = eaqMap.get(d.examAttemptQuestionId ?? '');
      const snap = eaq?.snapshot;

      // Compute state from server data first (handles auto-zero-empty, ai-graded, etc.)
      const serverState = getQuestionState(d, snap, att.status);

      // Fix: if server thinks this essay is still pending but the teacher has already
      // typed a comment in the live form, unblock the save button by treating it as
      // manually graded. We only override `pending-essay` — all other states
      // (auto-zero-empty, ai-graded, manual-graded, auto-correct/wrong) come from
      // the server and must not be altered here to avoid rendering oscillation.
      const formComment = watchedItems?.[d.id]?.comment;
      const formHasComment =
        typeof formComment === 'string' && formComment.trim() !== '';
      const state: QuestionState =
        serverState === 'pending-essay' && formHasComment
          ? 'manual-graded'
          : serverState;
      const max = eaq ? Number(eaq.points) : 0;
      maxScore += max;
      totalScore += d.scoreEarned != null ? Number(d.scoreEarned) : 0;
      if (state === 'auto-correct') autoCorrect += 1;
      else if (state === 'auto-wrong') autoWrong += 1;
      else if (state === 'auto-zero-empty') autoZeroEmpty += 1;
      else if (state === 'ai-graded') aiGraded += 1;
      else if (state === 'manual-graded') manualGraded += 1;
      else if (state === 'pending-essay') pending += 1;
    }
    return {
      autoCorrect,
      autoWrong,
      autoZeroEmpty,
      aiGraded,
      manualGraded,
      pending,
      totalScore,
      maxScore,
    };
  }, [att, eaqMap, watchedItems]);

  if (loading || !att) {
    return (
      <Typography.Text>
        {loading ? 'Đang tải…' : 'Không có dữ liệu'}
      </Typography.Text>
    );
  }

  const pendingEssayCount = stats?.pending ?? 0;
  const aiGradedCount = stats?.aiGraded ?? 0;
  // Total essays for tab counter — includes empty-answer ones (still essays, just auto-resolved).
  const totalEssays =
    pendingEssayCount +
    aiGradedCount +
    (stats?.manualGraded ?? 0) +
    (stats?.autoZeroEmpty ?? 0);

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', paddingBottom: 80 }}>
      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={() =>
            router.push(
              isCompleted ? '/dashboard/grading?tab=graded' : '/dashboard/grading',
            )
          }
          style={{ paddingLeft: 0, color: C.textSecondary }}
        >
          {isCompleted ? 'Danh sách đã chấm' : 'Danh sách chờ chấm'}
        </Button>
        {isCompleted && (
          <Tag color={editMode ? 'orange' : 'green'} style={{ margin: 0 }}>
            {editMode ? 'Đang chỉnh sửa' : 'Đã chấm xong — chế độ xem lại'}
          </Tag>
        )}
      </div>

      {/* ── Header card — single neutral surface, no gradient ────────────── */}
      <Card
        style={{
          marginBottom: 16,
          borderRadius: 10,
          border: `1px solid ${C.border}`,
        }}
        styles={{ body: { padding: '16px 20px' } }}
      >
        <Row gutter={[20, 12]} align="middle">
          <Col flex="auto">
            <Typography.Title
              level={4}
              style={{ margin: 0, fontSize: 18, color: C.text, fontWeight: 600 }}
            >
              {att.exam.title}
            </Typography.Title>
            {att.user && (
              <Space size={6} style={{ fontSize: 13, color: C.textSecondary, marginTop: 2 }}>
                <UserOutlined />
                <span>{att.user.fullName}</span>
                <span style={{ color: C.textMuted }}>·</span>
                <span>{att.user.email}</span>
              </Space>
            )}
          </Col>
          {stats && (
            <Col flex="none">
              <Space size={20} align="center">
                <Space size={8}>
                  <StatChip
                    icon={<CheckCircleFilled style={{ color: C.success }} />}
                    value={stats.autoCorrect}
                    label="đúng"
                  />
                  <StatChip
                    icon={<CloseCircleFilled style={{ color: C.danger }} />}
                    value={stats.autoWrong}
                    label="sai"
                  />
                  {stats.aiGraded > 0 && (
                    <StatChip
                      icon={<RobotFilled style={{ color: C.accent }} />}
                      value={stats.aiGraded}
                      label="AI"
                    />
                  )}
                  {stats.manualGraded > 0 && (
                    <StatChip
                      icon={<EditOutlined style={{ color: C.textSecondary }} />}
                      value={stats.manualGraded}
                      label="GV"
                    />
                  )}
                  {stats.pending > 0 && (
                    <StatChip
                      icon={<ClockCircleOutlined style={{ color: C.warning }} />}
                      value={stats.pending}
                      label="chờ"
                      highlight
                    />
                  )}
                </Space>
                <div
                  style={{
                    paddingLeft: 16,
                    borderLeft: `1px solid ${C.border}`,
                    minWidth: 110,
                  }}
                >
                  <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 500 }}>
                    Tổng điểm
                  </div>
                  <div
                    style={{
                      fontSize: 22,
                      fontWeight: 700,
                      color: C.text,
                      lineHeight: 1.1,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {stats.totalScore.toFixed(2)}
                    <span
                      style={{
                        fontSize: 13,
                        color: C.textMuted,
                        fontWeight: 400,
                      }}
                    >
                      {' / '}
                      {stats.maxScore.toFixed(2)}
                    </span>
                  </div>
                </div>
              </Space>
            </Col>
          )}
        </Row>
      </Card>

      {/* ── Tabs: Trắc nghiệm | Tự luận | Nhận xét chung ──────────────────── */}
      <Form form={form} layout="vertical" disabled={isReadOnly}>
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k as typeof activeTab)}
          items={[
            {
              key: 'mc',
              forceRender: true,
              label: (
                <TabLabel
                  icon={<CheckCircleOutlined />}
                  text="Trắc nghiệm"
                  count={(stats?.autoCorrect ?? 0) + (stats?.autoWrong ?? 0)}
                />
              ),
              children: (
                <McTabContent
                  details={att.attemptDetails}
                  eaqMap={eaqMap}
                  attemptStatus={att.status}
                  gradingDetail={gradingDetail}
                  onAiGrade={aiGradeDetail}
                />
              ),
            },
            {
              key: 'essay',
              forceRender: true,
              label: (
                <TabLabel
                  icon={<FileTextOutlined />}
                  text="Tự luận"
                  count={totalEssays}
                  pendingCount={pendingEssayCount}
                />
              ),
              children: (
                <EssayTabContent
                  details={att.attemptDetails}
                  eaqMap={eaqMap}
                  attemptStatus={att.status}
                  gradingDetail={gradingDetail}
                  onAiGrade={aiGradeDetail}
                  // AI bulk toolbar
                  totalEssays={totalEssays}
                  pendingEssayCount={pendingEssayCount}
                  aiProvider={aiProvider}
                  onAiProviderChange={setAiProvider}
                  gradingAll={gradingAll}
                  onAiGradeAll={aiGradeAll}
                />
              ),
            },
            {
              key: 'feedback',
              forceRender: true,
              label: (
                <TabLabel
                  icon={<EditOutlined />}
                  text="Nhận xét chung"
                  badge={feedbackDraft.trim() ? 'dot' : undefined}
                />
              ),
              children: (
                <FeedbackTabContent
                  feedback={feedbackDraft}
                  onChange={setFeedbackDraft}
                  saving={savingFeedback}
                  onSave={async () => {
                    setSavingFeedback(true);
                    try {
                      await apiFetch(`/attempts/${attemptId}/feedback`, {
                        method: 'PATCH',
                        body: JSON.stringify({ teacherFeedback: feedbackDraft }),
                      });
                      message.success('Đã lưu nhận xét chung');
                    } catch (e) {
                      message.error(
                        e instanceof Error ? e.message : 'Không lưu được',
                      );
                    } finally {
                      setSavingFeedback(false);
                    }
                  }}
                />
              ),
            },
            // PB-3: Tab "Hành vi" — timeline anti-cheat events.
            {
              key: 'events',
              forceRender: false,
              label: (
                <TabLabel
                  icon={<WarningOutlined />}
                  text="Hành vi"
                />
              ),
              children: <AntiCheatEventsTab attemptId={attemptId} />,
            },
          ]}
        />

        {/* Save bar — sticky bottom */}
        <div
          style={{
            position: 'sticky',
            bottom: 0,
            background: C.surface,
            borderTop: `1px solid ${C.border}`,
            padding: '12px 20px',
            marginTop: 16,
            marginLeft: -20,
            marginRight: -20,
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 12,
            boxShadow: '0 -4px 16px rgba(15, 23, 42, 0.04)',
            zIndex: 10,
          }}
        >
          {isCompleted && !editMode ? (
            <>
              <Typography.Text style={{ fontSize: 12, color: C.textMuted }}>
                Bài đã chấm xong. Bấm <b>Chỉnh sửa điểm</b> để sửa lại.
              </Typography.Text>
              <Button size="large" onClick={() => setEditMode(true)}>
                Chỉnh sửa điểm
              </Button>
            </>
          ) : (
            <>
              <Typography.Text style={{ fontSize: 12, color: C.textMuted }}>
                {isCompleted
                  ? 'Đang ở chế độ chỉnh sửa — thay đổi sẽ ghi đè điểm/nhận xét hiện tại.'
                  : 'Điểm/nhận xét AI có thể chỉnh sửa trước khi lưu.'}
              </Typography.Text>
              {isCompleted && (
                <Button
                  size="large"
                  onClick={() => {
                    // Huỷ: reset form về giá trị server và tắt edit mode.
                    if (att) {
                      const items: Record<string, { score: number; comment?: string }> = {};
                      for (const d of att.attemptDetails || []) {
                        const score = d.scoreEarned != null ? Number(d.scoreEarned) : 0;
                        items[d.id] = { score, comment: d.teacherComment || undefined };
                      }
                      form.setFieldsValue({ items });
                      setFeedbackDraft(att.teacherFeedback ?? '');
                    }
                    setEditMode(false);
                  }}
                >
                  Huỷ
                </Button>
              )}
              <Button
                type="primary"
                icon={<SaveOutlined />}
                size="large"
                onClick={save}
                disabled={pendingEssayCount > 0}
                style={{
                  background: pendingEssayCount > 0 ? undefined : C.accent,
                  borderColor: pendingEssayCount > 0 ? undefined : C.accent,
                }}
              >
                {isCompleted ? 'Lưu thay đổi' : 'Lưu & hoàn tất chấm'}
              </Button>
            </>
          )}
        </div>
        {!isReadOnly && pendingEssayCount > 0 && (
          <Alert
            type="warning"
            showIcon
            message={`Còn ${pendingEssayCount} câu tự luận chưa được chấm (cần nhập điểm và nhận xét).`}
            style={{ marginTop: 12, borderRadius: 8 }}
          />
        )}
      </Form>
    </div>
  );
}

// ─── Subcomponents ────────────────────────────────────────────────────────────

function StatChip({
  icon,
  value,
  label,
  highlight,
}: {
  icon: React.ReactNode;
  value: number;
  label: string;
  highlight?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 5,
        fontSize: 13,
        color: highlight ? C.warning : C.text,
        fontWeight: highlight ? 600 : 500,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {icon}
      <span>{value}</span>
      <span style={{ color: C.textMuted, fontWeight: 400, fontSize: 12 }}>
        {label}
      </span>
    </div>
  );
}

/**
 * Single question card. 2-column on lg+ (≥992px), stacked on smaller.
 *
 * Layout:
 *   ┌─────────────────────────────────────────────────────────┐
 *   │ Header row: #idx · Type tag · State badge (right)       │
 *   ├──────────────────────────────┬──────────────────────────┤
 *   │ LEFT (lg=14): Question +     │ RIGHT (lg=10):           │
 *   │   student answer             │   - MC: answer comparison│
 *   │                              │   - Essay: criteria +    │
 *   │                              │     grading area         │
 *   └──────────────────────────────┴──────────────────────────┘
 */
function QuestionCard({
  index,
  detail,
  snapshot,
  maxScore,
  state,
  isGrading,
  onAiGrade,
}: {
  index: number;
  detail: Detail;
  snapshot?: Snapshot | null;
  maxScore: number;
  state: QuestionState;
  isGrading: boolean;
  onAiGrade: () => void;
}) {
  const typeLabel = QUESTION_TYPE_LABELS[snapshot?.type ?? ''] ?? snapshot?.type ?? '—';
  const isMC = AUTO_GRADED_TYPES.has(snapshot?.type ?? '');
  const isEssay = snapshot?.type === 'ESSAY';

  return (
    <Card
      style={{
        borderRadius: 10,
        border: `1px solid ${C.border}`,
        background: C.surface,
      }}
      styles={{ body: { padding: 0 } }}
    >
      {/* Header — single row, no color noise */}
      <div
        style={{
          padding: '12px 18px',
          borderBottom: `1px solid ${C.border}`,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: C.surfaceMuted,
        }}
      >
        <span
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: C.textSecondary,
            fontVariantNumeric: 'tabular-nums',
            minWidth: 26,
          }}
        >
          #{index}
        </span>
        <Tag
          style={{
            margin: 0,
            fontSize: 11,
            fontWeight: 500,
            background: C.surface,
            border: `1px solid ${C.border}`,
            color: C.textSecondary,
          }}
        >
          {typeLabel}
        </Tag>
        <div style={{ flex: 1 }} />
        <StateBadge state={state} score={detail.scoreEarned} max={maxScore} />
      </div>

      {/* Body — 2 columns on lg+, stacked otherwise */}
      <Row gutter={0} wrap>
        {/* LEFT: Question + student answer */}
        <Col
          xs={24}
          lg={14}
          style={{
            padding: '16px 18px',
            borderRight: `1px solid ${C.border}`,
            // On stacked layout, border-right becomes border-bottom via media query
            // We can't do that inline; rely on the implicit visual separator from gap.
          }}
        >
          {/* Question content */}
          <SectionLabel icon={<FileTextOutlined />}>Đề bài</SectionLabel>
          <Typography.Paragraph
            style={{
              margin: '0 0 16px',
              fontSize: 14,
              lineHeight: 1.6,
              color: C.text,
              whiteSpace: 'pre-wrap',
            }}
            ellipsis={{ rows: 4, expandable: true, symbol: 'Xem thêm' }}
          >
            {snapshot?.content ?? '—'}
          </Typography.Paragraph>

          {/* Student answer */}
          {isEssay && (
            <>
              <SectionLabel icon={<UserOutlined />}>Bài làm học viên</SectionLabel>
              <EssayStudentAnswer studentAnswer={detail.studentAnswer} />
            </>
          )}
          {isMC && (
            <>
              <SectionLabel icon={<UserOutlined />}>Bài làm học viên</SectionLabel>
              <McAnswerComparison
                options={snapshot?.options ?? []}
                studentAnswer={detail.studentAnswer}
                correctAnswer={snapshot?.correctAnswer}
              />
            </>
          )}
        </Col>

        {/* RIGHT: Grading actions / MC summary / criteria */}
        <Col
          xs={24}
          lg={10}
          style={{
            padding: '16px 18px',
            background: C.surfaceMuted,
            borderTop: `1px solid ${C.border}`,
            // Suppress top-border on lg (where it sits beside, not below)
          }}
          className="grading-right-col"
        >
          {isMC ? (
            <McResultSummary state={state} score={detail.scoreEarned} max={maxScore} />
          ) : (
            <EssayGradingArea
              detail={detail}
              snapshot={snapshot}
              state={state}
              maxScore={maxScore}
              isGrading={isGrading}
              onAiGrade={onAiGrade}
            />
          )}
        </Col>
      </Row>

      {/* Inline CSS to flip border on stacked layout (xs/sm/md) */}
      <style>{`
        @media (min-width: 992px) {
          .grading-right-col { border-top: none !important; }
        }
      `}</style>
    </Card>
  );
}

function SectionLabel({
  icon,
  children,
}: {
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: C.textMuted,
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        marginBottom: 6,
        display: 'flex',
        alignItems: 'center',
        gap: 4,
      }}
    >
      {icon}
      <span>{children}</span>
    </div>
  );
}

function StateBadge({
  state,
  score,
  max,
}: {
  state: QuestionState;
  score: string | null;
  max: number;
}) {
  const scoreText =
    score != null && max > 0 ? `${Number(score).toFixed(2)} / ${max.toFixed(2)}` : null;

  const config: Record<
    QuestionState,
    { icon: React.ReactNode; color: string; label: string }
  > = {
    'auto-correct': {
      icon: <CheckCircleFilled style={{ color: C.success }} />,
      color: C.success,
      label: scoreText ? `Đúng · ${scoreText}` : 'Đúng',
    },
    'auto-wrong': {
      icon: <CloseCircleFilled style={{ color: C.danger }} />,
      color: C.danger,
      label: scoreText ? `Sai · ${scoreText}` : 'Sai',
    },
    'ai-graded': {
      icon: <RobotFilled style={{ color: C.accent }} />,
      color: C.accent,
      label: scoreText ? `AI chấm · ${scoreText}` : 'AI chấm',
    },
    'manual-graded': {
      icon: <EditOutlined style={{ color: C.textSecondary }} />,
      color: C.textSecondary,
      label: scoreText ? `GV chấm · ${scoreText}` : 'GV chấm',
    },
    'pending-essay': {
      icon: <ClockCircleOutlined style={{ color: C.warning }} />,
      color: C.warning,
      label: 'Chờ chấm',
    },
    'auto-zero-empty': {
      icon: <CloseCircleFilled style={{ color: C.danger }} />,
      color: C.danger,
      label: scoreText ? `Bỏ trống · ${scoreText}` : 'Bỏ trống',
    },
    unknown: { icon: null, color: C.textMuted, label: '—' },
  };

  const { icon, color, label } = config[state];

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '3px 10px',
        borderRadius: 12,
        fontSize: 12,
        fontWeight: 500,
        color,
        background: C.surface,
        border: `1px solid ${color}33`,
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}

/**
 * MC answer list — clean, only colored borders/text on relevant options.
 * No background fills on whole card — keeps the page calm.
 */
function McAnswerComparison({
  options,
  studentAnswer,
  correctAnswer,
}: {
  options: RawOption[];
  studentAnswer: unknown;
  correctAnswer: unknown;
}) {
  const studentSet = toLabelSet(studentAnswer);
  const correctSet = toLabelSet(correctAnswer);

  if (!Array.isArray(options) || options.length === 0) {
    return (
      <div
        style={{
          padding: '8px 12px',
          background: C.surfaceMuted,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          fontSize: 12,
          color: C.textSecondary,
        }}
      >
        <div>HS chọn: {Array.from(studentSet).join(', ') || '—'}</div>
        <div>Đáp án đúng: {Array.from(correctSet).join(', ') || '—'}</div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {options.map((opt, idx) => {
        const label = getOptionLabel(opt, idx);
        const text = getOptionText(opt);
        const isCorrect = correctSet.has(label) || correctSet.has(text);
        const isStudent = studentSet.has(label) || studentSet.has(text);

        // State decides label-circle color (option letter) — minimal color only there.
        let circleColor = C.textMuted;
        let circleBg = C.surface;
        let circleBorder = C.border;
        let rowBorder = C.border;
        let rightSlot: React.ReactNode = null;

        if (isStudent && isCorrect) {
          circleColor = '#fff';
          circleBg = C.success;
          circleBorder = C.success;
          rowBorder = C.success + '66';
          rightSlot = (
            <CheckCircleFilled style={{ color: C.success, fontSize: 16 }} />
          );
        } else if (isStudent && !isCorrect) {
          circleColor = '#fff';
          circleBg = C.danger;
          circleBorder = C.danger;
          rowBorder = C.danger + '66';
          rightSlot = (
            <CloseCircleFilled style={{ color: C.danger, fontSize: 16 }} />
          );
        } else if (!isStudent && isCorrect) {
          circleColor = C.success;
          circleBg = C.surface;
          circleBorder = C.success;
          rowBorder = C.success + '44';
          rightSlot = (
            <span
              style={{
                fontSize: 11,
                fontWeight: 500,
                color: C.success,
                padding: '2px 8px',
                border: `1px solid ${C.success}66`,
                borderRadius: 10,
              }}
            >
              Đáp án đúng
            </span>
          );
        }

        return (
          <div
            key={idx}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              padding: '8px 12px',
              background: C.surface,
              border: `1px solid ${rowBorder}`,
              borderRadius: 8,
            }}
          >
            <div
              style={{
                minWidth: 24,
                height: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: circleBg,
                color: circleColor,
                border: `1px solid ${circleBorder}`,
                borderRadius: '50%',
                fontSize: 11,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {label}
            </div>
            <div style={{ flex: 1, fontSize: 13, lineHeight: 1.5, color: C.text }}>
              {text || <span style={{ color: C.textMuted }}>(trống)</span>}
            </div>
            {rightSlot}
          </div>
        );
      })}
    </div>
  );
}

function McResultSummary({
  state,
  score,
  max,
}: {
  state: QuestionState;
  score: string | null;
  max: number;
}) {
  const correct = state === 'auto-correct';
  return (
    <div>
      <SectionLabel
        icon={correct ? <CheckCircleFilled /> : <CloseCircleFilled />}
      >
        Kết quả tự động
      </SectionLabel>
      <div
        style={{
          padding: '14px 16px',
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: correct ? C.success : C.danger,
            marginBottom: 6,
          }}
        >
          {correct ? 'Học viên trả lời đúng' : 'Học viên trả lời sai'}
        </div>
        <div
          style={{
            fontSize: 24,
            fontWeight: 700,
            color: C.text,
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {score != null ? Number(score).toFixed(2) : '0.00'}
          <span
            style={{ fontSize: 14, color: C.textMuted, fontWeight: 400 }}
          >
            {' / '}
            {max.toFixed(2)}
          </span>
        </div>
        <div style={{ fontSize: 11, color: C.textMuted, marginTop: 4 }}>
          Hệ thống chấm tự động · không cần can thiệp
        </div>
      </div>
    </div>
  );
}

function EssayStudentAnswer({ studentAnswer }: { studentAnswer: unknown }) {
  const text =
    typeof studentAnswer === 'string'
      ? studentAnswer
      : studentAnswer != null
        ? JSON.stringify(studentAnswer)
        : '';
  return (
    <div
      style={{
        background: C.surfaceMuted,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        padding: '12px 14px',
        whiteSpace: 'pre-wrap',
        fontSize: 13,
        lineHeight: 1.6,
        color: C.text,
        minHeight: 64,
      }}
    >
      {text || (
        <span style={{ color: C.textMuted, fontStyle: 'italic' }}>
          (Học viên không trả lời)
        </span>
      )}
    </div>
  );
}

/**
 * Right column for ESSAY questions — always shows criteria first,
 * then state-specific grading content (pending action / AI verdict / GV verdict).
 */
function EssayGradingArea({
  detail,
  snapshot,
  state,
  maxScore,
  isGrading,
  onAiGrade,
}: {
  detail: Detail;
  snapshot?: Snapshot | null;
  state: QuestionState;
  maxScore: number;
  isGrading: boolean;
  onAiGrade: () => void;
}) {
  const aiInfo = parseAiComment(detail.teacherComment);
  const score = detail.scoreEarned != null ? Number(detail.scoreEarned) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <CriteriaPanel
        sampleAnswer={snapshot?.sampleAnswer}
        gradingRubric={snapshot?.gradingRubric}
      />

      {state === 'pending-essay' && (
        <PendingActions
          detailId={detail.id}
          isGrading={isGrading}
          maxScore={maxScore}
          onAiGrade={onAiGrade}
        />
      )}

      {state === 'auto-zero-empty' && (
        <AutoZeroEmptyNotice maxScore={maxScore} detailId={detail.id} />
      )}

      {(state === 'ai-graded' || state === 'manual-graded') && (
        <GradedSummary
          isAi={state === 'ai-graded'}
          aiInfo={aiInfo}
          score={score}
          maxScore={maxScore}
          detailId={detail.id}
          isGrading={isGrading}
          onAiGrade={onAiGrade}
        />
      )}
    </div>
  );
}

/**
 * Shown for ESSAY questions where student left the answer empty.
 * Per UX rule: don't burden teacher / AI with these — auto 0đ, no grading UI.
 *
 * The hidden form fields ensure score=0, comment="(Học viên không trả lời)" gets
 * persisted on Save → finalizes this question alongside the rest.
 */
function AutoZeroEmptyNotice({
  maxScore,
  detailId,
}: {
  maxScore: number;
  detailId: string;
}) {
  return (
    <>
      <div
        style={{
          padding: '14px 16px',
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontSize: 13,
            fontWeight: 500,
            color: C.danger,
            marginBottom: 6,
          }}
        >
          Học viên không trả lời
        </div>
        <div
          style={{
            fontSize: 24,
            fontWeight: 700,
            color: C.text,
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          0.00
          <span style={{ fontSize: 14, color: C.textMuted, fontWeight: 400 }}>
            {' / '}
            {maxScore.toFixed(2)}
          </span>
        </div>
        <div style={{ fontSize: 11, color: C.textMuted, marginTop: 4 }}>
          Bài bỏ trống — hệ thống tự cho 0 điểm, không cần chấm tay
        </div>
      </div>
      {/* Hidden form fields — persist 0/marker comment on Save */}
      <Form.Item
        name={['items', detailId, 'score']}
        initialValue={0}
        hidden
      >
        <InputNumber />
      </Form.Item>
      <Form.Item
        name={['items', detailId, 'comment']}
        initialValue="(Học viên không trả lời)"
        hidden
      >
        <Input />
      </Form.Item>
    </>
  );
}

function CriteriaPanel({
  sampleAnswer,
  gradingRubric,
}: {
  sampleAnswer?: string;
  gradingRubric?: RubricCriterion[];
}) {
  const hasSample = !!sampleAnswer?.trim();
  const hasRubric = !!gradingRubric && gradingRubric.length > 0;

  if (!hasSample && !hasRubric) {
    return (
      <div
        style={{
          padding: '10px 12px',
          background: C.warningSoft,
          border: `1px solid ${C.warning}55`,
          borderRadius: 8,
          fontSize: 12,
          color: C.warning,
          display: 'flex',
          gap: 8,
          alignItems: 'flex-start',
        }}
      >
        <WarningFilled style={{ marginTop: 2 }} />
        <div>
          <strong>Không có Đáp án mẫu / Rubric</strong>
          <div style={{ color: C.textSecondary, marginTop: 2 }}>
            AI không thể chấm tự động — phải chấm tay hoặc bổ sung rubric ở câu hỏi.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <SectionLabel>Tiêu chí chấm</SectionLabel>
      <div
        style={{
          padding: '10px 12px',
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
        }}
      >
        {hasSample && (
          <Typography.Paragraph
            style={{
              margin: 0,
              whiteSpace: 'pre-wrap',
              fontSize: 13,
              lineHeight: 1.55,
              color: C.text,
            }}
            ellipsis={{ rows: 5, expandable: true, symbol: 'Xem đầy đủ' }}
          >
            {sampleAnswer}
          </Typography.Paragraph>
        )}
        {hasRubric && (
          <div
            style={{
              marginTop: hasSample ? 8 : 0,
              paddingTop: hasSample ? 8 : 0,
              borderTop: hasSample ? `1px dashed ${C.border}` : undefined,
            }}
          >
            {gradingRubric!.map((r, i) => (
              <div
                key={i}
                style={{
                  fontSize: 12,
                  color: C.textSecondary,
                  marginBottom: 2,
                  lineHeight: 1.5,
                }}
              >
                <span
                  style={{
                    display: 'inline-block',
                    minWidth: 36,
                    fontWeight: 600,
                    color: C.text,
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {(r.weight * 100).toFixed(0)}%
                </span>
                <span>{r.criterion}</span>
                {r.description && (
                  <span style={{ color: C.textMuted }}> — {r.description}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PendingActions({
  detailId,
  isGrading,
  maxScore,
  onAiGrade,
}: {
  detailId: string;
  isGrading: boolean;
  maxScore: number;
  onAiGrade: () => void;
}) {
  return (
    <div>
      <SectionLabel>Chấm điểm</SectionLabel>
      <Button
        type="primary"
        icon={<RobotOutlined />}
        loading={isGrading}
        onClick={onAiGrade}
        block
        size="large"
        style={{
          background: C.accent,
          borderColor: C.accent,
          marginBottom: 10,
          fontWeight: 500,
        }}
      >
        AI chấm câu này
      </Button>
      <Typography.Text
        style={{
          fontSize: 11,
          color: C.textMuted,
          display: 'block',
          textAlign: 'center',
          marginBottom: 12,
        }}
      >
        — hoặc chấm tay —
      </Typography.Text>
      <Form.Item
        label={
          <span style={{ fontSize: 12, fontWeight: 500, color: C.textSecondary }}>
            Điểm (tối đa {maxScore})
          </span>
        }
        name={['items', detailId, 'score']}
        rules={[{ required: true, message: 'Nhập điểm' }]}
        style={{ marginBottom: 8 }}
      >
        <InputNumber
          min={0}
          max={maxScore}
          step={0.25}
          style={{ width: '100%' }}
        />
      </Form.Item>
      <Form.Item
        label={
          <span style={{ fontSize: 12, fontWeight: 500, color: C.textSecondary }}>
            Nhận xét
          </span>
        }
        name={['items', detailId, 'comment']}
        style={{ marginBottom: 0 }}
      >
        <Input.TextArea
          rows={3}
          placeholder="Nhận xét cho học viên (tuỳ chọn)"
        />
      </Form.Item>
    </div>
  );
}

function GradedSummary({
  isAi,
  aiInfo,
  score,
  maxScore,
  detailId,
  isGrading,
  onAiGrade,
}: {
  isAi: boolean;
  aiInfo: ReturnType<typeof parseAiComment>;
  score: number;
  maxScore: number;
  detailId: string;
  isGrading: boolean;
  onAiGrade: () => void;
}) {
  const ratio = maxScore > 0 ? score / maxScore : 0;
  const scoreColor =
    ratio >= 0.8 ? C.success : ratio >= 0.5 ? C.warning : C.danger;

  return (
    <div>
      <SectionLabel icon={isAi ? <RobotFilled /> : <EditOutlined />}>
        {isAi ? 'AI đã chấm' : 'Giáo viên đã chấm'}
      </SectionLabel>

      {/* Verdict — score + comment from AI/teacher */}
      <div
        style={{
          padding: '12px 14px',
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
          marginBottom: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: 8,
            marginBottom: 8,
            paddingBottom: 8,
            borderBottom: `1px solid ${C.border}`,
          }}
        >
          <span
            style={{
              fontSize: 26,
              fontWeight: 700,
              color: scoreColor,
              lineHeight: 1,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {score.toFixed(2)}
          </span>
          <span
            style={{
              fontSize: 13,
              color: C.textMuted,
              fontWeight: 400,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            / {maxScore.toFixed(2)}
          </span>
          <div style={{ flex: 1 }} />
          {isAi && aiInfo.provider && (
            <Typography.Text style={{ fontSize: 11, color: C.textMuted }}>
              {aiInfo.provider} · {aiInfo.model}
            </Typography.Text>
          )}
          {isAi && (
            <Button
              size="small"
              icon={<RobotOutlined />}
              loading={isGrading}
              onClick={onAiGrade}
              style={{ marginLeft: 8 }}
            >
              Chấm lại
            </Button>
          )}
        </div>
        {aiInfo.body ? (
          <Typography.Paragraph
            style={{
              margin: 0,
              fontSize: 13,
              lineHeight: 1.55,
              color: C.text,
              whiteSpace: 'pre-wrap',
            }}
          >
            {aiInfo.body}
          </Typography.Paragraph>
        ) : (
          <Typography.Text
            style={{ fontSize: 12, color: C.textMuted, fontStyle: 'italic' }}
          >
            (Không có nhận xét)
          </Typography.Text>
        )}
      </div>

      {/* Notice + always-visible inline form (per UX request: no Sửa toggle) */}
      <div
        style={{
          padding: '8px 12px',
          background: isAi ? C.accentSoft : C.surfaceMuted,
          border: `1px solid ${isAi ? C.accent + '33' : C.border}`,
          borderRadius: 8,
          marginBottom: 10,
          fontSize: 12,
          color: C.textSecondary,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <CheckCircleFilled
          style={{ color: isAi ? C.accent : C.textSecondary, fontSize: 13 }}
        />
        <span>
          <strong style={{ color: C.text }}>
            Câu này đã được chấm
          </strong>
          {' — '}
          chỉnh sửa điểm/nhận xét bên dưới nếu cần.
        </span>
      </div>
      <div
        style={{
          padding: '12px 14px',
          background: C.surface,
          border: `1px solid ${C.border}`,
          borderRadius: 8,
        }}
      >
          <Form.Item
            label={
              <span style={{ fontSize: 12, fontWeight: 500, color: C.textSecondary }}>
                Điểm (tối đa {maxScore})
              </span>
            }
            name={['items', detailId, 'score']}
            rules={[{ required: true }]}
            style={{ marginBottom: 8 }}
          >
            <InputNumber
              min={0}
              max={maxScore}
              step={0.25}
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Form.Item
            label={
              <span style={{ fontSize: 12, fontWeight: 500, color: C.textSecondary }}>
                Nhận xét
              </span>
            }
            name={['items', detailId, 'comment']}
            style={{ marginBottom: 0 }}
          >
            <Input.TextArea rows={3} />
          </Form.Item>
      </div>
    </div>
  );
}

// ─── Tab labels & contents ────────────────────────────────────────────────────

/** Tab header — icon + text + optional count badge / pending dot. */
function TabLabel({
  icon,
  text,
  count,
  pendingCount,
  badge,
}: {
  icon: React.ReactNode;
  text: string;
  count?: number;
  pendingCount?: number;
  badge?: 'dot';
}) {
  return (
    <Space size={6}>
      {icon}
      <span>{text}</span>
      {count != null && count > 0 && (
        <Tag
          style={{
            margin: 0,
            fontSize: 10,
            background: C.surfaceMuted,
            border: `1px solid ${C.border}`,
            color: C.textSecondary,
          }}
        >
          {count}
        </Tag>
      )}
      {pendingCount != null && pendingCount > 0 && (
        <Tag
          style={{
            margin: 0,
            fontSize: 10,
            background: C.warningSoft,
            border: `1px solid ${C.warning}55`,
            color: C.warning,
            fontWeight: 600,
          }}
        >
          {pendingCount} chờ
        </Tag>
      )}
      {badge === 'dot' && <Badge status="processing" />}
    </Space>
  );
}

/**
 * Multiple-choice tab — read-only list of system-graded questions.
 * No bulk actions, no AI toolbar; user can only review.
 */
function McTabContent({
  details,
  eaqMap,
  attemptStatus,
  gradingDetail,
  onAiGrade,
}: {
  details: Detail[];
  eaqMap: Map<string, Eaq>;
  attemptStatus: string;
  gradingDetail: Set<string>;
  onAiGrade: (id: string) => void;
}) {
  const mcDetails = details.filter((d) => {
    const eaq = eaqMap.get(d.examAttemptQuestionId ?? '');
    return AUTO_GRADED_TYPES.has(eaq?.snapshot?.type ?? '');
  });

  if (mcDetails.length === 0) {
    return (
      <EmptyState
        icon={<CheckCircleOutlined />}
        title="Đề thi không có câu trắc nghiệm"
        hint="Tất cả câu hỏi trong đề là tự luận — chuyển sang tab Tự luận."
      />
    );
  }

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <SummaryHint
        text={`${mcDetails.length} câu trắc nghiệm — hệ thống chấm tự động dựa trên đáp án, không cần can thiệp.`}
      />
      {mcDetails.map((d, idx) => {
        const eaq = eaqMap.get(d.examAttemptQuestionId ?? '');
        const snap = eaq?.snapshot;
        const max = eaq ? Number(eaq.points) : 0;
        const state = getQuestionState(d, snap, attemptStatus);
        const isGrading = gradingDetail.has(d.id);
        return (
          <QuestionCard
            key={d.id}
            index={idx + 1}
            detail={d}
            snapshot={snap}
            maxScore={max}
            state={state}
            isGrading={isGrading}
            onAiGrade={() => onAiGrade(d.id)}
          />
        );
      })}
    </Space>
  );
}

/**
 * Essay tab — pending essays + AI bulk toolbar.
 * The AI toolbar lives here (per UX request) instead of at the page top —
 * since AI grading only applies to essays, this is its natural home.
 */
function EssayTabContent({
  details,
  eaqMap,
  attemptStatus,
  gradingDetail,
  onAiGrade,
  totalEssays,
  pendingEssayCount,
  aiProvider,
  onAiProviderChange,
  gradingAll,
  onAiGradeAll,
}: {
  details: Detail[];
  eaqMap: Map<string, Eaq>;
  attemptStatus: string;
  gradingDetail: Set<string>;
  onAiGrade: (id: string) => void;
  totalEssays: number;
  pendingEssayCount: number;
  aiProvider: ProviderKey;
  onAiProviderChange: (p: ProviderKey) => void;
  gradingAll: boolean;
  onAiGradeAll: () => void;
}) {
  const essayDetails = details.filter((d) => {
    const eaq = eaqMap.get(d.examAttemptQuestionId ?? '');
    return eaq?.snapshot?.type === 'ESSAY';
  });

  if (essayDetails.length === 0) {
    return (
      <EmptyState
        icon={<FileTextOutlined />}
        title="Đề thi không có câu tự luận"
        hint="Tất cả câu hỏi đã được hệ thống chấm tự động ở tab Trắc nghiệm."
      />
    );
  }

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      {/* AI bulk toolbar — only meaningful inside Essay tab */}
      {totalEssays > 0 && (
        <Card
          style={{
            borderRadius: 10,
            border: `1px solid ${pendingEssayCount > 0 ? C.warning + '55' : C.border}`,
            background: pendingEssayCount > 0 ? C.warningSoft : C.accentSoft,
          }}
          styles={{ body: { padding: '12px 16px' } }}
        >
          <Row gutter={[12, 8]} align="middle">
            <Col flex="none">
              {pendingEssayCount > 0 ? (
                <WarningFilled style={{ fontSize: 18, color: C.warning }} />
              ) : (
                <RobotFilled style={{ fontSize: 18, color: C.accent }} />
              )}
            </Col>
            <Col flex="auto">
              <Typography.Text
                strong
                style={{ fontSize: 13, color: C.text, display: 'block' }}
              >
                {pendingEssayCount > 0
                  ? `${pendingEssayCount} câu tự luận chờ chấm`
                  : `${totalEssays} câu tự luận đã chấm xong`}
              </Typography.Text>
              <Typography.Text style={{ fontSize: 12, color: C.textSecondary }}>
                {pendingEssayCount > 0
                  ? 'AI dùng Đáp án mẫu / Rubric của câu để chấm.'
                  : 'Có thể chấm lại bằng provider khác.'}
              </Typography.Text>
            </Col>
            <Col flex="none">
              <Space size={8}>
                <Select<ProviderKey>
                  value={aiProvider}
                  onChange={onAiProviderChange}
                  size="middle"
                  style={{ width: 180 }}
                  options={[
                    { label: 'Claude (Anthropic)', value: 'anthropic' },
                    { label: 'ChatGPT (OpenAI)', value: 'openai' },
                    { label: 'Gemini (Google)', value: 'google' },
                    { label: 'Gemma / Ollama', value: 'gemma' },
                  ]}
                />
                <Button
                  type="primary"
                  icon={<ThunderboltFilled />}
                  loading={gradingAll}
                  onClick={onAiGradeAll}
                  style={{ background: C.accent, borderColor: C.accent }}
                >
                  {pendingEssayCount > 0 ? 'AI chấm tất cả' : 'Chấm lại'}
                </Button>
              </Space>
            </Col>
          </Row>
        </Card>
      )}

      {essayDetails.map((d, idx) => {
        const eaq = eaqMap.get(d.examAttemptQuestionId ?? '');
        const snap = eaq?.snapshot;
        const max = eaq ? Number(eaq.points) : 0;
        const state = getQuestionState(d, snap, attemptStatus);
        const isGrading = gradingDetail.has(d.id);
        return (
          <QuestionCard
            key={d.id}
            index={idx + 1}
            detail={d}
            snapshot={snap}
            maxScore={max}
            state={state}
            isGrading={isGrading}
            onAiGrade={() => onAiGrade(d.id)}
          />
        );
      })}
    </Space>
  );
}

/**
 * Feedback tab — overall comment for the entire attempt.
 * Saves independently of per-question grading via PATCH /attempts/:id/feedback.
 */
function FeedbackTabContent({
  feedback,
  onChange,
  saving,
  onSave,
}: {
  feedback: string;
  onChange: (v: string) => void;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <Card
      style={{
        borderRadius: 10,
        border: `1px solid ${C.border}`,
        maxWidth: 900,
      }}
      styles={{ body: { padding: 20 } }}
    >
      <div style={{ marginBottom: 14 }}>
        <Typography.Title level={5} style={{ margin: 0, fontSize: 15 }}>
          Nhận xét chung về bài thi
        </Typography.Title>
        <Typography.Text style={{ fontSize: 13, color: C.textSecondary }}>
          Học viên sẽ thấy nhận xét này ở trang kết quả. Bạn có thể tổng hợp ưu/nhược điểm,
          gợi ý cải thiện, lời khen, ...
        </Typography.Text>
      </div>

      {/* PA-4: RichTextEditor cho teacher feedback. Backward compat: nếu
          feedback hiện tại là plain string (không có HTML tag), wrap thành <p>. */}
      <Form.Item
        label={
          <span style={{ fontSize: 12, fontWeight: 500, color: C.textSecondary }}>
            Nhận xét (hỗ trợ định dạng + công thức toán)
          </span>
        }
        style={{ marginBottom: 12 }}
      >
        <RichTextEditor
          value={
            feedback && !feedback.includes('<')
              ? `<p>${feedback
                  .replace(/&/g, '&amp;')
                  .replace(/</g, '&lt;')
                  .replace(/>/g, '&gt;')
                  .replace(/\n/g, '<br/>')}</p>`
              : feedback
          }
          minHeight={200}
          placeholder="Ví dụ: Em làm bài tốt phần lý thuyết nhưng cần cải thiện phần ứng dụng. Bấm nút Toán để chèn công thức (vd: x^2 + 2x + 1)..."
          onChange={({ html }) => onChange(html)}
        />
      </Form.Item>

      <Space>
        <Button
          type="primary"
          icon={<SaveOutlined />}
          loading={saving}
          onClick={onSave}
          style={{ background: C.accent, borderColor: C.accent }}
        >
          Lưu nhận xét
        </Button>
        <Typography.Text style={{ fontSize: 11, color: C.textMuted }}>
          Bạn có thể lưu riêng nhận xét này độc lập với việc chấm điểm.
        </Typography.Text>
      </Space>
    </Card>
  );
}

function EmptyState({
  icon,
  title,
  hint,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <div
      style={{
        textAlign: 'center',
        padding: '48px 24px',
        background: C.surface,
        border: `1px dashed ${C.border}`,
        borderRadius: 10,
      }}
    >
      <div style={{ fontSize: 32, color: C.textMuted, marginBottom: 12 }}>
        {icon}
      </div>
      <Typography.Title level={5} style={{ margin: 0, fontSize: 15 }}>
        {title}
      </Typography.Title>
      <Typography.Text style={{ fontSize: 13, color: C.textSecondary }}>
        {hint}
      </Typography.Text>
    </div>
  );
}

function SummaryHint({ text }: { text: string }) {
  return (
    <div
      style={{
        padding: '8px 14px',
        background: C.surfaceMuted,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
        fontSize: 12,
        color: C.textSecondary,
      }}
    >
      {text}
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// PB-3: AntiCheatEventsTab — timeline events trong attempt detail
// ────────────────────────────────────────────────────────────────────────────

interface AntiCheatEvent {
  id: string;
  type:
    | 'TAB_HIDDEN'
    | 'WINDOW_BLUR'
    | 'FULLSCREEN_EXIT'
    | 'COPY'
    | 'PASTE'
    | 'RIGHT_CLICK'
    | 'PRINT_ATTEMPT'
    | 'DEVTOOLS_OPEN'
    | 'AUTO_SUBMITTED';
  occurredAt: string;
  durationMs: number | null;
  metadata: Record<string, unknown> | null;
}

const EVENT_LABELS: Record<AntiCheatEvent['type'], { label: string; severity: 'high' | 'medium' | 'low'; icon: string }> = {
  TAB_HIDDEN: { label: 'Chuyển tab / ẩn cửa sổ', severity: 'high', icon: '👁️‍🗨️' },
  WINDOW_BLUR: { label: 'Click ra ngoài cửa sổ', severity: 'medium', icon: '🪟' },
  FULLSCREEN_EXIT: { label: 'Thoát toàn màn hình', severity: 'high', icon: '🔓' },
  COPY: { label: 'Copy nội dung (Ctrl+C)', severity: 'low', icon: '📋' },
  PASTE: { label: 'Paste nội dung (Ctrl+V)', severity: 'high', icon: '📝' },
  RIGHT_CLICK: { label: 'Chuột phải', severity: 'low', icon: '🖱️' },
  PRINT_ATTEMPT: { label: 'In màn hình (Ctrl+P)', severity: 'medium', icon: '🖨️' },
  DEVTOOLS_OPEN: { label: 'Mở DevTools (nghi vấn)', severity: 'medium', icon: '🔧' },
  AUTO_SUBMITTED: { label: 'Tự động nộp bài', severity: 'high', icon: '⚠️' },
};

const SEVERITY_COLOR: Record<'high' | 'medium' | 'low', string> = {
  high: '#dc2626',
  medium: '#f59e0b',
  low: '#94a3b8',
};

function AntiCheatEventsTab({ attemptId }: { attemptId: string }) {
  const [events, setEvents] = useState<AntiCheatEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filterSeverity, setFilterSeverity] = useState<'all' | 'medium-plus'>('all');

  useEffect(() => {
    let cancelled = false;
    apiFetch<AntiCheatEvent[]>(`/attempts/${attemptId}/events`)
      .then((rows) => {
        if (!cancelled) setEvents(rows);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Không tải được dữ liệu');
      });
    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  const summary = useMemo(() => {
    if (!events) return null;
    const byType = new Map<string, number>();
    let highCount = 0;
    let mediumCount = 0;
    for (const e of events) {
      byType.set(e.type, (byType.get(e.type) ?? 0) + 1);
      const sev = EVENT_LABELS[e.type]?.severity;
      if (sev === 'high') highCount++;
      else if (sev === 'medium') mediumCount++;
    }
    return { total: events.length, highCount, mediumCount, byType };
  }, [events]);

  const filteredEvents = useMemo(() => {
    if (!events) return [];
    if (filterSeverity === 'all') return events;
    return events.filter((e) => {
      const sev = EVENT_LABELS[e.type]?.severity;
      return sev === 'high' || sev === 'medium';
    });
  }, [events, filterSeverity]);

  if (error) {
    return <Alert type="error" showIcon message={error} style={{ borderRadius: 8 }} />;
  }
  if (!events) {
    return <Spin />;
  }
  if (events.length === 0) {
    return (
      <Alert
        type="success"
        showIcon
        message="Không có hành vi đáng chú ý"
        description="Học viên không có vi phạm anti-cheat nào được ghi nhận trong lượt thi này."
        style={{ borderRadius: 8 }}
      />
    );
  }

  return (
    <div style={{ padding: 12 }}>
      {/* Summary card */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <SummaryTile label="Tổng sự kiện" value={summary?.total ?? 0} color={C.text} />
        <SummaryTile label="Nghiêm trọng" value={summary?.highCount ?? 0} color={SEVERITY_COLOR.high} />
        <SummaryTile label="Cảnh báo" value={summary?.mediumCount ?? 0} color={SEVERITY_COLOR.medium} />
      </div>

      {/* Filter */}
      <div style={{ marginBottom: 12 }}>
        <Space>
          <Typography.Text style={{ fontSize: 13, color: C.textSecondary }}>Hiển thị:</Typography.Text>
          <Button
            size="small"
            type={filterSeverity === 'all' ? 'primary' : 'default'}
            onClick={() => setFilterSeverity('all')}
          >
            Tất cả ({events.length})
          </Button>
          <Button
            size="small"
            type={filterSeverity === 'medium-plus' ? 'primary' : 'default'}
            onClick={() => setFilterSeverity('medium-plus')}
          >
            Quan trọng ({(summary?.highCount ?? 0) + (summary?.mediumCount ?? 0)})
          </Button>
        </Space>
      </div>

      {/* Timeline */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {filteredEvents.map((evt) => {
          const meta = EVENT_LABELS[evt.type] ?? {
            label: evt.type,
            severity: 'low' as const,
            icon: '•',
          };
          const color = SEVERITY_COLOR[meta.severity];
          const time = new Date(evt.occurredAt).toLocaleString('vi-VN', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          });
          return (
            <div
              key={evt.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '8px 12px',
                borderRadius: 8,
                background: C.surface,
                border: `1px solid ${C.border}`,
                borderLeft: `3px solid ${color}`,
              }}
            >
              <span style={{ fontSize: 16 }}>{meta.icon}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: C.text }}>{meta.label}</div>
                <div style={{ fontSize: 11, color: C.textSecondary }}>
                  {time}
                  {evt.durationMs ? ` · kéo dài ${(evt.durationMs / 1000).toFixed(1)}s` : ''}
                </div>
              </div>
              <span
                style={{
                  fontSize: 10,
                  padding: '2px 8px',
                  borderRadius: 999,
                  background: color + '22',
                  color,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  flexShrink: 0,
                }}
              >
                {meta.severity === 'high' ? 'Cao' : meta.severity === 'medium' ? 'TB' : 'Thấp'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SummaryTile({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div
      style={{
        padding: 12,
        background: C.surfaceMuted,
        border: `1px solid ${C.border}`,
        borderRadius: 8,
      }}
    >
      <div style={{ fontSize: 11, color: C.textSecondary, marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}
