'use client';

/**
 * Quick Test runner — single-screen condensed UI.
 *
 * Khác với /learn/practice/session/[id] ở các điểm chính:
 *  1. Global 60s countdown cho cả phiên (FE enforce — hết giờ tự finish)
 *  2. Không hiện đáp án sau mỗi câu (revealAnswers=false)
 *  3. Câu hỏi 1-tap: chọn → tự động auto-advance (không cần "Kiểm tra")
 *  4. Không có nút Quay lại — đi 1 chiều (snap-quiz feel)
 *  5. Hết câu hoặc hết giờ → auto-finish + redirect /result
 */

import { ClockCircleFilled, ThunderboltFilled } from '@ant-design/icons';
import { Alert, Button, Spin, Typography } from 'antd';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Text } = Typography;

const QUICK_TEST_DURATION_SEC = 60;

type QuestionSnapshot = {
  id?: string;
  type:
    | 'SINGLE_CHOICE'
    | 'MULTI_CHOICE'
    | 'ESSAY'
    | 'OFFICE_TASK'
    | 'LISTENING_MC'
    | 'READING_MC'
    | 'ERROR_IDENTIFICATION';
  topicId?: string;
  difficulty?: 'EASY' | 'MEDIUM' | 'HARD';
  content: string;
  options?: string[] | { key: string; label: string }[] | null;
};

type SessionQuestion = {
  id: string;
  position: number;
  questionId: string;
  snapshot: QuestionSnapshot;
  userAnswer: unknown;
  isCorrect: boolean | null;
  answeredAt: string | null;
};

type Session = {
  id: string;
  mode: string;
  totalQuestions: number;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
  startedAt: string;
  questions: SessionQuestion[];
};

type AnswerResult = {
  position: number;
  isCorrect: boolean | null;
};

function normalizeOptions(opts: QuestionSnapshot['options']): { key: string; label: string }[] {
  if (!Array.isArray(opts) || opts.length === 0) return [];
  if (typeof opts[0] === 'object' && opts[0] !== null && 'key' in (opts[0] as object)) {
    return opts as { key: string; label: string }[];
  }
  return (opts as string[]).map((label, i) => ({
    key: String.fromCharCode(65 + i),
    label,
  }));
}

export default function QuickTestRunnerPage() {
  const params = useParams();
  const router = useRouter();
  const sessionId = String(params?.id ?? '');

  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [pos, setPos] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(QUICK_TEST_DURATION_SEC);
  const finishRef = useRef(false); // guard chống double-finish

  // Load session
  useEffect(() => {
    if (!sessionId) return;
    (async () => {
      try {
        setLoading(true);
        const data = await apiFetch<Session>(`/practice/sessions/${sessionId}`);
        setSession(data);

        if (data.status !== 'IN_PROGRESS') {
          // Đã xong → đi thẳng tới result
          router.replace(`/learn/quick-test/result/${sessionId}`);
          return;
        }

        // Tính số giây còn lại từ startedAt
        const elapsed = Math.floor((Date.now() - new Date(data.startedAt).getTime()) / 1000);
        const remaining = Math.max(0, QUICK_TEST_DURATION_SEC - elapsed);
        setSecondsLeft(remaining);

        // Focus câu đầu chưa trả lời
        const firstUnanswered = data.questions.find((q) => q.answeredAt === null);
        setPos(firstUnanswered ? firstUnanswered.position : 0);
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Không tải được phiên');
      } finally {
        setLoading(false);
      }
    })();
  }, [sessionId, router]);

  const finishAndRedirect = useCallback(async () => {
    if (finishRef.current || !session) return;
    finishRef.current = true;
    try {
      setFinishing(true);
      await apiFetch(`/quick-test/${session.id}/finish`, { method: 'POST' });
    } catch {
      // ignore — vẫn redirect tới result, BE đã có idempotency
    }
    router.replace(`/learn/quick-test/result/${session.id}`);
  }, [session, router]);

  // Tick countdown
  useEffect(() => {
    if (!session || loading) return;
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          clearInterval(id);
          // Hết giờ → auto-finish
          void finishAndRedirect();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [session, loading, finishAndRedirect]);

  const currentQ = useMemo(
    () => session?.questions.find((q) => q.position === pos),
    [session, pos],
  );

  const totalQuestions = session?.totalQuestions ?? 0;
  const allAnswered = useMemo(() => {
    if (!session) return false;
    return session.questions.every((q) => q.answeredAt !== null);
  }, [session]);

  // Auto-finish khi đã trả lời hết câu
  useEffect(() => {
    if (allAnswered && session?.status === 'IN_PROGRESS' && !finishRef.current) {
      void finishAndRedirect();
    }
  }, [allAnswered, session?.status, finishAndRedirect]);

  // Submit + auto-advance
  const pickAnswer = async (key: string) => {
    if (!session || !currentQ || submitting) return;
    const isMulti = currentQ.snapshot.type === 'MULTI_CHOICE';

    // For MULTI_CHOICE in quick-test, simplify to single-select equivalent — chỉ hỗ trợ
    // SINGLE_CHOICE/READING_MC/LISTENING_MC trong quick test (BE picker đã ưu tiên các loại có
    // correctAnswer, hầu hết là single-choice). Multi-choice fallback: gửi mảng 1 phần tử.
    const userAnswer: unknown = isMulti ? [key] : key;

    try {
      setSubmitting(true);
      await apiFetch<AnswerResult>(`/practice/sessions/${session.id}/answer`, {
        method: 'POST',
        body: JSON.stringify({ position: pos, userAnswer }),
      });

      // Update local state — không hiện đáp án (revealAnswers=false ở BE)
      setSession((prev) => {
        if (!prev) return prev;
        const newQuestions = prev.questions.map((q) =>
          q.position === pos
            ? {
                ...q,
                userAnswer,
                answeredAt: new Date().toISOString(),
              }
            : q,
        );
        return { ...prev, questions: newQuestions };
      });

      // Auto-advance — nếu chưa phải câu cuối
      if (pos < totalQuestions - 1) {
        // tiny delay để user thấy state update
        setTimeout(() => setPos((p) => p + 1), 180);
      }
      // Câu cuối → useEffect allAnswered sẽ trigger finishAndRedirect
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không nộp được câu trả lời');
    } finally {
      setSubmitting(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (err || !session || !currentQ) {
    return (
      <div style={{ maxWidth: 600, margin: '40px auto', padding: 16 }}>
        <Alert
          type="error"
          showIcon
          message={err || 'Không tải được phiên'}
          style={{ borderRadius: 12 }}
        />
        <Button
          style={{ marginTop: 12 }}
          onClick={() => router.push('/learn/quick-test')}
        >
          Quay lại
        </Button>
      </div>
    );
  }

  const options = normalizeOptions(currentQ.snapshot.options);
  const progressPct = Math.round((secondsLeft / QUICK_TEST_DURATION_SEC) * 100);
  const isUrgent = secondsLeft <= 15;
  const isCritical = secondsLeft <= 5;
  const answeredSoFar = session.questions.filter((q) => q.answeredAt !== null).length;

  if (finishing) {
    return (
      <div
        style={{
          minHeight: '60vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 16,
        }}
      >
        <Spin size="large" />
        <Text style={{ fontSize: 16, color: '#64748b' }}>Đang chấm bài...</Text>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background:
          isCritical
            ? 'linear-gradient(180deg, #fee2e2 0%, #fff 100%)'
            : isUrgent
            ? 'linear-gradient(180deg, #fef3c7 0%, #fff 100%)'
            : '#fff',
        transition: 'background 300ms ease',
      }}
    >
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '16px 12px 80px' }}>
        {/* Top bar — countdown + progress */}
        <div
          style={{
            position: 'sticky',
            top: 8,
            zIndex: 10,
            background: '#fff',
            borderRadius: 16,
            padding: 14,
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
            marginBottom: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ThunderboltFilled style={{ color: '#f59e0b', fontSize: 18 }} />
              <Text strong style={{ fontSize: 14 }}>Quick Test</Text>
              <Text type="secondary" style={{ fontSize: 13 }}>
                · Câu {pos + 1}/{totalQuestions}
              </Text>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                background: isCritical ? '#dc2626' : isUrgent ? '#f59e0b' : '#1d8fcf',
                color: '#fff',
                padding: '6px 14px',
                borderRadius: 999,
                fontWeight: 700,
                fontSize: 16,
                fontVariantNumeric: 'tabular-nums',
                animation: isCritical ? 'pulse 1s ease-in-out infinite' : undefined,
              }}
            >
              <ClockCircleFilled style={{ fontSize: 14 }} />
              {String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:
              {String(secondsLeft % 60).padStart(2, '0')}
            </div>
          </div>
          {/* Progress bar — countdown */}
          <div
            style={{
              marginTop: 10,
              height: 6,
              borderRadius: 999,
              background: '#e2e8f0',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: isCritical ? '#dc2626' : isUrgent ? '#f59e0b' : '#1d8fcf',
                transition: 'width 1s linear, background 300ms',
              }}
            />
          </div>
          {/* Question dots */}
          <div style={{ display: 'flex', gap: 5, marginTop: 10, justifyContent: 'center' }}>
            {Array.from({ length: totalQuestions }).map((_, i) => {
              const q = session.questions.find((x) => x.position === i);
              const answered = q?.answeredAt != null;
              const isCurrent = i === pos;
              return (
                <div
                  key={i}
                  style={{
                    width: isCurrent ? 24 : 8,
                    height: 8,
                    borderRadius: 999,
                    background: answered ? '#22c55e' : isCurrent ? '#f59e0b' : '#cbd5e1',
                    transition: 'all 200ms',
                  }}
                />
              );
            })}
          </div>
        </div>

        {/* Question content */}
        <div
          key={pos /* re-mount per question để CSS animation chạy lại */}
          style={{
            background: '#fff',
            borderRadius: 20,
            padding: 24,
            border: '1px solid #e2e8f0',
            animation: 'qtSlideIn 320ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 600, letterSpacing: 1, textTransform: 'uppercase' }}>
            Câu hỏi {pos + 1}
          </Text>
          <div
            style={{
              fontSize: 18,
              fontWeight: 600,
              color: '#0f172a',
              lineHeight: 1.5,
              margin: '8px 0 24px',
            }}
          >
            {currentQ.snapshot.content}
          </div>

          {/* Options — large tap targets */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {options.map((opt) => {
              const isPicked =
                currentQ.userAnswer === opt.key ||
                (Array.isArray(currentQ.userAnswer) && currentQ.userAnswer.includes(opt.key));
              const disabled = currentQ.answeredAt !== null || submitting;
              return (
                <button
                  key={opt.key}
                  type="button"
                  disabled={disabled}
                  onClick={() => pickAnswer(opt.key)}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 14,
                    padding: '16px 18px',
                    borderRadius: 14,
                    border: `2px solid ${isPicked ? '#f59e0b' : '#e2e8f0'}`,
                    background: isPicked ? '#fffbeb' : '#fff',
                    color: '#0f172a',
                    fontSize: 15,
                    textAlign: 'left',
                    cursor: disabled ? 'default' : 'pointer',
                    width: '100%',
                    transition: 'border-color 160ms, background 160ms, transform 160ms',
                    fontWeight: 500,
                    outline: 'none',
                  }}
                  onMouseEnter={(e) => {
                    if (!disabled) {
                      (e.currentTarget as HTMLButtonElement).style.borderColor = '#f59e0b';
                      (e.currentTarget as HTMLButtonElement).style.background = '#fffbeb';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!disabled && !isPicked) {
                      (e.currentTarget as HTMLButtonElement).style.borderColor = '#e2e8f0';
                      (e.currentTarget as HTMLButtonElement).style.background = '#fff';
                    }
                  }}
                >
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 32,
                      height: 32,
                      borderRadius: 10,
                      background: isPicked ? '#f59e0b' : '#f1f5f9',
                      color: isPicked ? '#fff' : '#64748b',
                      fontWeight: 700,
                      fontSize: 14,
                      flexShrink: 0,
                    }}
                  >
                    {opt.key}
                  </span>
                  <span style={{ flex: 1, lineHeight: 1.5 }}>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {currentQ.snapshot.type !== 'SINGLE_CHOICE' &&
            currentQ.snapshot.type !== 'MULTI_CHOICE' &&
            currentQ.snapshot.type !== 'READING_MC' &&
            currentQ.snapshot.type !== 'LISTENING_MC' &&
            currentQ.snapshot.type !== 'ERROR_IDENTIFICATION' && (
              <Alert
                type="info"
                showIcon
                style={{ marginTop: 12, borderRadius: 12 }}
                message="Loại câu hỏi này không hỗ trợ trong Quick Test — sẽ bỏ qua."
              />
            )}
        </div>

        {/* Footer — manual finish (in case ALL answered nhưng auto-finish chưa kích hoạt) */}
        {allAnswered && (
          <Button
            type="primary"
            size="large"
            block
            loading={finishing}
            onClick={finishAndRedirect}
            style={{
              marginTop: 16,
              height: 56,
              fontSize: 16,
              fontWeight: 700,
              borderRadius: 14,
              background: '#22c55e',
              borderColor: '#22c55e',
            }}
          >
            Hoàn thành — Xem kết quả
          </Button>
        )}

        <Text
          type="secondary"
          style={{ display: 'block', textAlign: 'center', fontSize: 12, marginTop: 16 }}
        >
          Đáp án sẽ hiện sau khi nộp toàn bộ phiên ·{' '}
          <strong>{answeredSoFar}/{totalQuestions}</strong> đã chọn
        </Text>
      </div>

      {/* Inline keyframes — không động vào globals.css */}
      <style jsx>{`
        @keyframes qtSlideIn {
          from {
            opacity: 0;
            transform: translateY(8px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        @keyframes pulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }
      `}</style>
    </div>
  );
}
