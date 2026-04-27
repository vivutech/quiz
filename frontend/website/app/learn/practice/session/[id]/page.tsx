'use client';

/**
 * Trang phiên ôn luyện: hiển thị từng câu, chấm ngay, hiện đáp án + giải thích.
 * Khác với trang làm đề thi (/learn/attempt/[attemptId]) ở 2 điểm chính:
 *   1. Mỗi câu có nút "Kiểm tra" — sau đó hiện ngay đúng/sai + giải thích
 *   2. Không có submit bulk — kết thúc phiên là khi user hoàn thành tất cả câu
 *      hoặc bấm "Kết thúc"
 */

import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BulbOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  TrophyOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Progress, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { ExplanationRenderer } from '@/components/learn/practice/ExplanationRenderer';

const { Title, Paragraph, Text } = Typography;
const ACCENT = '#1d8fcf';

// ── Types khớp với backend ──────────────────────────────────────────────────
type QuestionSnapshot = {
  id?: string;
  type: 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'ESSAY' | 'OFFICE_TASK' | 'LISTENING_MC' | 'READING_MC' | 'ERROR_IDENTIFICATION';
  topicId?: string;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
  content: string;
  mediaUrls?: unknown;
  /**
   * Format trong DB: array of strings (legacy) hoặc array of `{ key, label }` (newer).
   * Backend đã chấm theo letter (A/B/C...) — nên ta chuyển string[] → { key: letterAt(i), label: s }.
   */
  options?: string[] | { key: string; label: string }[] | null;
  correctAnswer?: unknown;
  explanation?: string | null;
};

/** Normalize options: convert array of strings → [{ key: 'A', label: '...' }] */
function normalizeOptions(opts: QuestionSnapshot['options']): { key: string; label: string }[] {
  if (!Array.isArray(opts) || opts.length === 0) return [];
  // Already structured?
  if (typeof opts[0] === 'object' && opts[0] !== null && 'key' in (opts[0] as object)) {
    return opts as { key: string; label: string }[];
  }
  // Array of strings → use letters as keys
  return (opts as string[]).map((label, i) => ({
    key: String.fromCharCode(65 + i),
    label,
  }));
}

type SessionQuestion = {
  id: string;
  position: number;
  questionId: string;
  snapshot: QuestionSnapshot;
  userAnswer: unknown;
  isCorrect: boolean | null;
  answeredAt: string | null;
  timeSpentSec: number | null;
};

type Session = {
  id: string;
  mode: string;
  topicIds: string[];
  totalQuestions: number;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
  correctCount: number;
  answeredCount: number;
  scorePercent: string | null;
  revealAnswers: boolean;
  timeLimitMins: number | null;
  startedAt: string;
  finishedAt: string | null;
  questions: SessionQuestion[];
};

type AnswerResult = {
  position: number;
  isCorrect: boolean | null;
  correctAnswer: unknown;
  explanation: string | null;
};

const DIFFICULTY_LABEL: Record<string, { label: string; color: string }> = {
  EASY: { label: 'Dễ', color: 'green' },
  MEDIUM: { label: 'Trung bình', color: 'orange' },
  HARD: { label: 'Khó', color: 'red' },
};

export default function PracticeSessionPage() {
  const params = useParams();
  const router = useRouter();
  const sessionId = String(params?.id ?? '');

  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // Câu hiện tại + state local
  const [currentPos, setCurrentPos] = useState(0);
  const [draftAnswer, setDraftAnswer] = useState<unknown>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<AnswerResult | null>(null);

  // Summary cuối phiên
  const [summary, setSummary] = useState<{
    correctCount: number;
    answeredCount: number;
    scorePercent: string | null;
    byTopic: { topicId: string; topicName: string; total: number; correct: number; accuracy: number }[];
    durationMins: number | null;
  } | null>(null);

  // Load session
  const loadSession = useCallback(async () => {
    if (!sessionId) return;
    try {
      setLoading(true);
      const data = await apiFetch<Session>(`/practice/sessions/${sessionId}`);
      setSession(data);

      // Find first unanswered question to focus
      const firstUnanswered = data.questions.find((q) => q.answeredAt === null);
      const startPos = firstUnanswered ? firstUnanswered.position : 0;
      setCurrentPos(startPos);

      // If a previous answer exists for this position, restore it
      const cur = data.questions.find((q) => q.position === startPos);
      if (cur?.userAnswer != null) {
        setDraftAnswer(cur.userAnswer);
      }
      setErr(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tải được phiên');
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  // Khi chuyển câu, reset draft + lastResult
  useEffect(() => {
    setLastResult(null);
    if (!session) return;
    const cur = session.questions.find((q) => q.position === currentPos);
    setDraftAnswer(cur?.userAnswer ?? null);
  }, [currentPos, session]);

  const currentQ = useMemo(
    () => session?.questions.find((q) => q.position === currentPos),
    [session, currentPos],
  );

  const isAnswered = currentQ?.answeredAt != null || lastResult !== null;

  // ── Actions ────────────────────────────────────────────────────────────────

  const submitCurrentAnswer = async () => {
    if (!session || !currentQ || draftAnswer == null) return;
    try {
      setSubmitting(true);
      const result = await apiFetch<AnswerResult>(`/practice/sessions/${session.id}/answer`, {
        method: 'POST',
        body: JSON.stringify({ position: currentPos, userAnswer: draftAnswer }),
      });
      setLastResult(result);

      // Update session in-place (optimistic)
      setSession((prev) => {
        if (!prev) return prev;
        const newQuestions = prev.questions.map((q) =>
          q.position === currentPos
            ? {
                ...q,
                userAnswer: draftAnswer,
                isCorrect: result.isCorrect,
                answeredAt: new Date().toISOString(),
                snapshot: {
                  ...q.snapshot,
                  correctAnswer: result.correctAnswer ?? q.snapshot.correctAnswer,
                  explanation: result.explanation ?? q.snapshot.explanation,
                },
              }
            : q,
        );
        return {
          ...prev,
          questions: newQuestions,
          answeredCount: prev.answeredCount + 1,
          correctCount: result.isCorrect === true ? prev.correctCount + 1 : prev.correctCount,
        };
      });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không nộp được câu trả lời');
    } finally {
      setSubmitting(false);
    }
  };

  const goPrev = () => setCurrentPos((p) => Math.max(0, p - 1));
  const goNext = () => {
    if (!session) return;
    setCurrentPos((p) => Math.min(session.totalQuestions - 1, p + 1));
  };

  const finishSession = async () => {
    if (!session) return;
    try {
      setSubmitting(true);
      const sum = await apiFetch<{
        correctCount: number;
        answeredCount: number;
        scorePercent: string | null;
        byTopic: { topicId: string; topicName: string; total: number; correct: number; accuracy: number }[];
        durationMins: number | null;
      }>(`/practice/sessions/${session.id}/finish`, { method: 'POST' });
      setSummary(sum);
      setSession((prev) => (prev ? { ...prev, status: 'COMPLETED' } : prev));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không kết thúc được phiên');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (err) {
    return (
      <div style={{ padding: 24 }}>
        <Alert type="error" showIcon message="Có lỗi" description={err} />
        <Link href="/learn/practice"><Button style={{ marginTop: 16 }}>← Về Ôn luyện</Button></Link>
      </div>
    );
  }

  if (!session) return null;

  // Đã kết thúc → hiện summary
  if (session.status === 'COMPLETED' && summary) {
    return <SummaryView summary={summary} sessionId={session.id} />;
  }

  if (session.status === 'COMPLETED' && !summary) {
    // User reload trang sau khi kết thúc — fetch summary
    return (
      <div style={{ padding: 24 }}>
        <Alert
          type="info"
          showIcon
          message="Phiên đã kết thúc"
          description="Bạn đã hoàn thành phiên này."
          action={
            <Link href="/learn/practice"><Button type="primary">Về Ôn luyện</Button></Link>
          }
        />
      </div>
    );
  }

  // ── Phiên đang chạy ────────────────────────────────────────────────────────
  if (!currentQ) return null;
  const snap = currentQ.snapshot;
  const progress = Math.round((session.answeredCount / session.totalQuestions) * 100);
  const showFeedback = session.revealAnswers && (lastResult !== null || currentQ.answeredAt != null);

  return (
    <div className="practice-session" style={{ width: '100%', maxWidth: 900, margin: '0 auto', padding: '16px 12px 80px' }}>
      {/* Header */}
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <Link href="/learn/practice">
          <Button type="text" icon={<ArrowLeftOutlined />}>Ôn luyện</Button>
        </Link>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Text type="secondary">Câu {currentPos + 1} / {session.totalQuestions}</Text>
          <Tag color={ACCENT} style={{ margin: 0 }}>
            ✓ {session.correctCount} / {session.answeredCount}
          </Tag>
        </div>
      </div>

      <Progress percent={progress} strokeColor={ACCENT} showInfo={false} style={{ marginBottom: 24 }} />

      {/* Câu hỏi */}
      <Card style={{ borderRadius: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          {snap.difficulty && (
            <Tag color={DIFFICULTY_LABEL[snap.difficulty]?.color}>
              {DIFFICULTY_LABEL[snap.difficulty]?.label}
            </Tag>
          )}
          <Tag>{questionTypeLabel(snap.type)}</Tag>
        </div>

        <Paragraph style={{ fontSize: 17, lineHeight: 1.6, marginBottom: 24, whiteSpace: 'pre-wrap' }}>
          <strong>Câu {currentPos + 1}:</strong> {snap.content}
        </Paragraph>

        {/* Đáp án — hiển thị tuỳ loại */}
        <AnswerInput
          snapshot={snap}
          value={draftAnswer}
          onChange={setDraftAnswer}
          disabled={isAnswered}
          correctAnswer={showFeedback ? (lastResult?.correctAnswer ?? snap.correctAnswer) : undefined}
          userAnswer={isAnswered ? (currentQ.userAnswer ?? draftAnswer) : undefined}
        />
      </Card>

      {/* Kết quả + giải thích — hiện sau khi kiểm tra */}
      {showFeedback && (
        <FeedbackBox
          isCorrect={lastResult?.isCorrect ?? currentQ.isCorrect}
          explanation={lastResult?.explanation ?? snap.explanation}
        />
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, marginTop: 16, flexWrap: 'wrap' }}>
        <Button
          icon={<ArrowLeftOutlined />}
          disabled={currentPos === 0}
          onClick={goPrev}
        >
          Câu trước
        </Button>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!isAnswered && (
            <Button
              type="primary"
              loading={submitting}
              disabled={draftAnswer == null}
              onClick={submitCurrentAnswer}
              style={{
                // Disabled → để Ant áp dụng grey bg + grey text, tránh contrast tệ.
                background: draftAnswer == null ? undefined : ACCENT,
                borderColor: draftAnswer == null ? undefined : ACCENT,
              }}
            >
              Kiểm tra
            </Button>
          )}
          {isAnswered && currentPos < session.totalQuestions - 1 && (
            <Button
              type="primary"
              icon={<ArrowRightOutlined />}
              iconPosition="end"
              onClick={goNext}
              style={{ background: ACCENT, borderColor: ACCENT }}
            >
              Câu tiếp theo
            </Button>
          )}
          {isAnswered && currentPos === session.totalQuestions - 1 && (
            <Button
              type="primary"
              icon={<TrophyOutlined />}
              loading={submitting}
              onClick={finishSession}
              style={{ background: '#22c55e', borderColor: '#22c55e' }}
            >
              Kết thúc phiên
            </Button>
          )}
        </div>

        <Button
          icon={<ArrowRightOutlined />}
          iconPosition="end"
          disabled={currentPos === session.totalQuestions - 1}
          onClick={goNext}
        >
          Bỏ qua
        </Button>
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function FeedbackBox({
  isCorrect,
  explanation,
}: {
  isCorrect: boolean | null;
  explanation: string | null | undefined;
}) {
  if (isCorrect === null) {
    return (
      <Alert
        type="info"
        showIcon
        message="Câu này cần chấm tay"
        description="Câu tự luận / Office task — sẽ được chấm sau bởi giáo viên."
        style={{ marginBottom: 16, borderRadius: 12 }}
      />
    );
  }
  return (
    <Card
      style={{
        borderRadius: 16,
        borderLeft: `4px solid ${isCorrect ? '#22c55e' : '#ef4444'}`,
        background: isCorrect ? '#f0fdf4' : '#fef2f2',
        marginBottom: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        {isCorrect ? (
          <>
            <CheckCircleFilled style={{ color: '#22c55e', fontSize: 22 }} />
            <Text strong style={{ color: '#15803d', fontSize: 16 }}>Chính xác!</Text>
          </>
        ) : (
          <>
            <CloseCircleFilled style={{ color: '#ef4444', fontSize: 22 }} />
            <Text strong style={{ color: '#b91c1c', fontSize: 16 }}>Chưa đúng</Text>
          </>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <BulbOutlined style={{ color: ACCENT, fontSize: 18, marginTop: 4 }} />
        <div style={{ flex: 1 }}>
          <Text strong style={{ display: 'block', marginBottom: 8 }}>Giải thích:</Text>
          <ExplanationRenderer text={explanation} />
        </div>
      </div>
    </Card>
  );
}

function AnswerInput({
  snapshot,
  value,
  onChange,
  disabled,
  correctAnswer,
  userAnswer,
}: {
  snapshot: QuestionSnapshot;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled: boolean;
  correctAnswer?: unknown;
  userAnswer?: unknown;
}) {
  const opts = normalizeOptions(snapshot.options);

  if (snapshot.type === 'SINGLE_CHOICE' || snapshot.type === 'LISTENING_MC' || snapshot.type === 'READING_MC' || snapshot.type === 'ERROR_IDENTIFICATION') {
    const selected = String(value ?? '');
    return (
      <div style={{ display: 'grid', gap: 8 }}>
        {opts.map((opt) => {
          const isThisSelected = selected === opt.key;
          const isCorrect = correctAnswer != null && String(correctAnswer) === opt.key;
          const isUserChoice = userAnswer != null && String(userAnswer) === opt.key;
          let bg = 'white';
          let border = '#e2e8f0';
          if (correctAnswer !== undefined) {
            if (isCorrect) { bg = '#f0fdf4'; border = '#22c55e'; }
            else if (isUserChoice && !isCorrect) { bg = '#fef2f2'; border = '#ef4444'; }
          } else if (isThisSelected) {
            bg = '#eff6ff'; border = ACCENT;
          }
          return (
            <button
              key={opt.key}
              disabled={disabled}
              onClick={() => onChange(opt.key)}
              style={{
                background: bg,
                border: `2px solid ${border}`,
                borderRadius: 12,
                padding: '12px 16px',
                textAlign: 'left',
                cursor: disabled ? 'default' : 'pointer',
                display: 'flex',
                gap: 12,
                alignItems: 'center',
                fontSize: 15,
                lineHeight: 1.5,
              }}
            >
              <span
                style={{
                  background: ACCENT,
                  color: 'white',
                  borderRadius: 8,
                  width: 32,
                  height: 32,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 600,
                  flexShrink: 0,
                }}
              >
                {opt.key}
              </span>
              <span style={{ flex: 1 }}>{opt.label}</span>
              {correctAnswer !== undefined && isCorrect && (
                <CheckCircleFilled style={{ color: '#22c55e', fontSize: 20 }} />
              )}
              {correctAnswer !== undefined && isUserChoice && !isCorrect && (
                <CloseCircleFilled style={{ color: '#ef4444', fontSize: 20 }} />
              )}
            </button>
          );
        })}
      </div>
    );
  }

  if (snapshot.type === 'MULTI_CHOICE') {
    const arr = Array.isArray(value) ? (value as string[]) : [];
    const correctArr = Array.isArray(correctAnswer) ? (correctAnswer as string[]) : [];
    const userArr = Array.isArray(userAnswer) ? (userAnswer as string[]) : [];
    return (
      <div style={{ display: 'grid', gap: 8 }}>
        {opts.map((opt) => {
          const checked = arr.includes(opt.key);
          const isCorrect = correctArr.includes(opt.key);
          const isUserChoice = userArr.includes(opt.key);
          let bg = 'white';
          let border = '#e2e8f0';
          if (correctAnswer !== undefined) {
            if (isCorrect && isUserChoice) { bg = '#f0fdf4'; border = '#22c55e'; }
            else if (isCorrect && !isUserChoice) { bg = '#fefce8'; border = '#eab308'; }
            else if (!isCorrect && isUserChoice) { bg = '#fef2f2'; border = '#ef4444'; }
          } else if (checked) {
            bg = '#eff6ff'; border = ACCENT;
          }
          return (
            <label
              key={opt.key}
              style={{
                background: bg,
                border: `2px solid ${border}`,
                borderRadius: 12,
                padding: '12px 16px',
                cursor: disabled ? 'default' : 'pointer',
                display: 'flex',
                gap: 12,
                alignItems: 'center',
              }}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                onChange={(e) => {
                  if (e.target.checked) onChange([...arr, opt.key]);
                  else onChange(arr.filter((k) => k !== opt.key));
                }}
                style={{ width: 18, height: 18 }}
              />
              <span style={{ fontWeight: 600, color: ACCENT, minWidth: 24 }}>{opt.key}.</span>
              <span style={{ flex: 1 }}>{opt.label}</span>
            </label>
          );
        })}
      </div>
    );
  }

  if (snapshot.type === 'ESSAY' || snapshot.type === 'OFFICE_TASK') {
    return (
      <textarea
        disabled={disabled}
        value={typeof value === 'string' ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Viết câu trả lời của bạn..."
        rows={6}
        style={{
          width: '100%',
          padding: 12,
          border: '1px solid #cbd5e1',
          borderRadius: 12,
          fontSize: 15,
          fontFamily: 'inherit',
          resize: 'vertical',
        }}
      />
    );
  }

  return <Alert type="warning" message={`Loại câu chưa hỗ trợ: ${snapshot.type}`} />;
}

function questionTypeLabel(t: string): string {
  switch (t) {
    case 'SINGLE_CHOICE': return 'Trắc nghiệm 1 đáp án';
    case 'MULTI_CHOICE': return 'Trắc nghiệm nhiều đáp án';
    case 'ESSAY': return 'Tự luận';
    case 'LISTENING_MC': return 'Nghe — chọn đáp án';
    case 'READING_MC': return 'Đọc — chọn đáp án';
    case 'ERROR_IDENTIFICATION': return 'Tìm lỗi';
    case 'OFFICE_TASK': return 'Bài thực hành';
    default: return t;
  }
}

// ── Summary view ──────────────────────────────────────────────────────────────
function SummaryView({
  summary,
  sessionId,
}: {
  summary: {
    correctCount: number;
    answeredCount: number;
    scorePercent: string | null;
    byTopic: { topicId: string; topicName: string; total: number; correct: number; accuracy: number }[];
    durationMins: number | null;
  };
  sessionId: string;
}) {
  const score = summary.scorePercent ? Number(summary.scorePercent) : 0;
  const grade =
    score >= 90 ? { label: 'Xuất sắc', emoji: '🏆', color: '#22c55e' } :
    score >= 75 ? { label: 'Khá', emoji: '👍', color: '#3b82f6' } :
    score >= 60 ? { label: 'Trung bình', emoji: '🙂', color: '#f59e0b' } :
    { label: 'Cần ôn thêm', emoji: '📚', color: '#ef4444' };

  return (
    <div style={{ width: '100%', maxWidth: 900, margin: '0 auto', padding: '24px 12px 80px' }}>
      <Card
        style={{
          borderRadius: 20,
          background: `linear-gradient(135deg, ${grade.color}15 0%, ${grade.color}05 100%)`,
          borderLeft: `6px solid ${grade.color}`,
          marginBottom: 24,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 80 }}>{grade.emoji}</div>
          <div style={{ flex: 1, minWidth: 200 }}>
            <Title level={2} style={{ marginBottom: 4 }}>Hoàn thành phiên!</Title>
            <Paragraph style={{ marginBottom: 12, fontSize: 16, color: '#475569' }}>
              Đánh giá: <strong style={{ color: grade.color }}>{grade.label}</strong>
            </Paragraph>
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', fontSize: 15 }}>
              <span>
                <strong style={{ color: grade.color, fontSize: 24 }}>{score.toFixed(0)}%</strong>
                <Text type="secondary" style={{ marginLeft: 4 }}>điểm</Text>
              </span>
              <span>
                <strong>{summary.correctCount}/{summary.answeredCount}</strong>
                <Text type="secondary" style={{ marginLeft: 4 }}>câu đúng</Text>
              </span>
              {summary.durationMins != null && (
                <span>
                  <strong>{summary.durationMins}</strong>
                  <Text type="secondary" style={{ marginLeft: 4 }}>phút</Text>
                </span>
              )}
            </div>
          </div>
        </div>
      </Card>

      {summary.byTopic.length > 0 && (
        <Card title="Phân tích theo chủ đề" style={{ borderRadius: 16, marginBottom: 16 }}>
          {summary.byTopic.map((t) => (
            <div key={t.topicId} style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <Text strong>{t.topicName}</Text>
                <Text type="secondary">{t.correct}/{t.total} • {t.accuracy}%</Text>
              </div>
              <Progress
                percent={t.accuracy}
                strokeColor={t.accuracy >= 70 ? '#22c55e' : t.accuracy >= 50 ? '#f59e0b' : '#ef4444'}
                showInfo={false}
              />
            </div>
          ))}
        </Card>
      )}

      <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', marginTop: 24 }}>
        <Link href="/learn/practice">
          <Button size="large">Về Ôn luyện</Button>
        </Link>
        <Link href={`/learn/practice/session/${sessionId}`}>
          <Button size="large" type="default">Xem lại phiên</Button>
        </Link>
        <Link href="/learn/practice/setup">
          <Button size="large" type="primary" style={{ background: ACCENT, borderColor: ACCENT }}>
            Phiên mới
          </Button>
        </Link>
      </div>
    </div>
  );
}
