'use client';

/**
 * Quick Test result page — compact summary với bonus XP.
 *
 * Khác practice session result:
 *  - Highlight bonus XP earned (+10 × correct)
 *  - Show 5 câu hỏi với đáp án đúng + đáp án user (review tail-end)
 *  - CTA quay lại /learn (không có "Làm lại" — 1 lần/ngày)
 */

import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
  RightOutlined,
  ThunderboltFilled,
  TrophyOutlined,
} from '@ant-design/icons';
import { Alert, Button, Spin, Typography } from 'antd';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Text } = Typography;

type QuestionSnapshot = {
  type: string;
  content: string;
  options?: string[] | { key: string; label: string }[] | null;
  correctAnswer?: unknown;
  explanation?: string | null;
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
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
  totalQuestions: number;
  correctCount: number;
  scorePercent: string | null;
  startedAt: string;
  finishedAt: string | null;
  questions: SessionQuestion[];
};

type FinishSummary = {
  sessionId: string;
  totalQuestions: number;
  correctCount: number;
  scorePercent: string | null;
  bonusXp: number;
  bonusPerCorrect: number;
  questsCompleted?: { type: string; rewardXp: number; title: string }[];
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

function answerToKey(ans: unknown): string | null {
  if (typeof ans === 'string') return ans;
  if (Array.isArray(ans) && ans.length > 0 && typeof ans[0] === 'string') return ans[0];
  return null;
}

export default function QuickTestResultPage() {
  const params = useParams();
  const sessionId = String(params?.id ?? '');

  const [session, setSession] = useState<Session | null>(null);
  const [summary, setSummary] = useState<FinishSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    (async () => {
      try {
        setLoading(true);
        // 1. Try to finish (idempotent — BE chỉ award XP lần đầu)
        try {
          const fin = await apiFetch<FinishSummary>(`/quick-test/${sessionId}/finish`, {
            method: 'POST',
          });
          setSummary(fin);
        } catch {
          // Có thể session đã được finish trước đó — không sao, fall through
        }

        // 2. Load session detail (đã có correctAnswer + explanation sau khi finish)
        const data = await apiFetch<Session>(`/practice/sessions/${sessionId}`);
        setSession(data);
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Không tải được kết quả');
      } finally {
        setLoading(false);
      }
    })();
  }, [sessionId]);

  const correctCount = summary?.correctCount ?? session?.correctCount ?? 0;
  const totalQuestions = summary?.totalQuestions ?? session?.totalQuestions ?? 5;
  const bonusXp = summary?.bonusXp ?? correctCount * 10;
  const scorePercent = useMemo(() => {
    const raw = summary?.scorePercent ?? session?.scorePercent ?? null;
    if (raw == null) return null;
    return Math.round(Number(raw));
  }, [summary, session]);

  const tier = useMemo(() => {
    const ratio = correctCount / Math.max(1, totalQuestions);
    if (ratio === 1) return { emoji: '🏆', label: 'Hoàn hảo', color: '#f59e0b', bg: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)' };
    if (ratio >= 0.8) return { emoji: '🔥', label: 'Xuất sắc', color: '#dc2626', bg: 'linear-gradient(135deg, #fee2e2 0%, #fecaca 100%)' };
    if (ratio >= 0.6) return { emoji: '✨', label: 'Tốt', color: '#1d8fcf', bg: 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 100%)' };
    if (ratio >= 0.4) return { emoji: '💪', label: 'Cố gắng nữa', color: '#f59e0b', bg: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)' };
    return { emoji: '📚', label: 'Cần luyện thêm', color: '#64748b', bg: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)' };
  }, [correctCount, totalQuestions]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  if (err) {
    return (
      <div style={{ maxWidth: 600, margin: '40px auto', padding: 16 }}>
        <Alert type="error" showIcon message={err} style={{ borderRadius: 12 }} />
        <Link href="/learn/quick-test">
          <Button style={{ marginTop: 12 }}>Quay lại</Button>
        </Link>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: 720, margin: '0 auto', padding: '16px 12px 80px' }}>
      <div style={{ marginBottom: 16 }}>
        <Link href="/learn/quick-test">
          <Button type="text" icon={<ArrowLeftOutlined />}>Quick Test</Button>
        </Link>
      </div>

      {/* Hero result card */}
      <div
        style={{
          borderRadius: 24,
          padding: 28,
          background: tier.bg,
          border: `2px solid ${tier.color}33`,
          textAlign: 'center',
          marginBottom: 20,
        }}
      >
        <div style={{ fontSize: 64, lineHeight: 1, marginBottom: 8 }}>{tier.emoji}</div>
        <Text style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: tier.color }}>
          {tier.label}
        </Text>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'center', gap: 8, marginTop: 8 }}>
          <span style={{ fontSize: 56, fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
            {correctCount}
          </span>
          <span style={{ fontSize: 24, color: '#64748b', fontWeight: 600 }}>
            / {totalQuestions}
          </span>
        </div>
        <Text style={{ display: 'block', color: '#64748b', fontSize: 14, marginTop: 4 }}>
          câu trả lời đúng {scorePercent != null ? `· ${scorePercent}%` : ''}
        </Text>

        {/* Bonus XP highlight */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            background: '#fff',
            padding: '12px 24px',
            borderRadius: 999,
            marginTop: 20,
            boxShadow: '0 4px 16px rgba(245, 158, 11, 0.2)',
            border: '2px solid #fbbf24',
          }}
        >
          <ThunderboltFilled style={{ fontSize: 20, color: '#f59e0b' }} />
          <span style={{ fontSize: 22, fontWeight: 800, color: '#92400e' }}>
            +{bonusXp} XP
          </span>
          <span style={{ fontSize: 13, color: '#a16207' }}>bonus</span>
        </div>

        {summary?.questsCompleted && summary.questsCompleted.length > 0 && (
          <div style={{ marginTop: 12 }}>
            {summary.questsCompleted.map((q, i) => (
              <div
                key={i}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  background: '#fff',
                  border: '1px solid #22c55e',
                  borderRadius: 999,
                  padding: '6px 12px',
                  fontSize: 12,
                  color: '#15803d',
                  margin: 4,
                }}
              >
                <TrophyOutlined /> {q.title} (+{q.rewardXp} XP)
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Question review — show each Q with user answer + correct */}
      {session && (
        <div>
          <Text strong style={{ fontSize: 16, marginBottom: 12, display: 'block' }}>
            Xem lại từng câu
          </Text>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {session.questions
              .slice()
              .sort((a, b) => a.position - b.position)
              .map((q) => {
                const options = normalizeOptions(q.snapshot.options);
                const userKey = answerToKey(q.userAnswer);
                const correctKey = answerToKey(q.snapshot.correctAnswer);
                const correct = q.isCorrect === true;
                return (
                  <div
                    key={q.id}
                    style={{
                      borderRadius: 14,
                      padding: 16,
                      background: '#fff',
                      border: `1px solid ${correct ? '#bbf7d0' : '#fecaca'}`,
                      borderLeft: `4px solid ${correct ? '#22c55e' : '#ef4444'}`,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 8 }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: correct ? '#dcfce7' : '#fee2e2',
                          color: correct ? '#15803d' : '#b91c1c',
                          padding: '2px 8px',
                          borderRadius: 6,
                          fontSize: 11,
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {correct ? <CheckCircleFilled /> : <CloseCircleFilled />}
                        Câu {q.position + 1}
                      </span>
                      <div style={{ fontSize: 14, color: '#0f172a', lineHeight: 1.5, fontWeight: 500 }}>
                        {q.snapshot.content}
                      </div>
                    </div>

                    {/* Options inline */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
                      {options.map((opt) => {
                        const isUser = opt.key === userKey;
                        const isCorrect = opt.key === correctKey;
                        let bg = '#f8fafc';
                        let border = '#e2e8f0';
                        let textColor = '#475569';
                        if (isCorrect) {
                          bg = '#f0fdf4';
                          border = '#22c55e';
                          textColor = '#15803d';
                        }
                        if (isUser && !isCorrect) {
                          bg = '#fef2f2';
                          border = '#ef4444';
                          textColor = '#b91c1c';
                        }
                        return (
                          <div
                            key={opt.key}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: 10,
                              padding: '8px 10px',
                              borderRadius: 8,
                              background: bg,
                              border: `1px solid ${border}`,
                              fontSize: 13,
                              color: textColor,
                            }}
                          >
                            <span style={{ fontWeight: 700, flexShrink: 0 }}>{opt.key}.</span>
                            <span style={{ flex: 1 }}>{opt.label}</span>
                            {isCorrect && (
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#15803d' }}>
                                ĐÚNG
                              </span>
                            )}
                            {isUser && !isCorrect && (
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c' }}>
                                BẠN CHỌN
                              </span>
                            )}
                            {isUser && isCorrect && (
                              <span style={{ fontSize: 11, fontWeight: 700, color: '#15803d' }}>
                                ✓ BẠN
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {q.snapshot.explanation && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: 10,
                          background: '#f1f5f9',
                          borderRadius: 8,
                          fontSize: 13,
                          color: '#334155',
                          lineHeight: 1.5,
                        }}
                      >
                        <strong style={{ color: '#0f172a' }}>💡 Giải thích: </strong>
                        {q.snapshot.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* CTAs */}
      <div style={{ display: 'flex', gap: 8, marginTop: 24, flexWrap: 'wrap' }}>
        <Link href="/learn" style={{ flex: 1, minWidth: 180 }}>
          <Button block size="large" style={{ borderRadius: 12 }}>
            Về trang chủ
          </Button>
        </Link>
        <Link href="/learn/practice" style={{ flex: 1, minWidth: 180 }}>
          <Button
            block
            size="large"
            type="primary"
            icon={<RightOutlined />}
            iconPosition="end"
            style={{ background: '#1d8fcf', borderColor: '#1d8fcf', borderRadius: 12 }}
          >
            Tiếp tục Ôn luyện
          </Button>
        </Link>
      </div>

      <Text type="secondary" style={{ display: 'block', textAlign: 'center', marginTop: 16, fontSize: 12 }}>
        Quick Test mới sẽ mở lúc 0h ngày mai 🌙
      </Text>
    </div>
  );
}
