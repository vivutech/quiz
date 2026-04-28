'use client';

/**
 * Quick Test landing — 1-tap entry.
 *
 * Hiển thị trạng thái Quick Test hôm nay:
 *  - notStarted → CTA "Bắt đầu" sáng vàng
 *  - inProgress → CTA "Tiếp tục" (resume session đang làm dở)
 *  - completed  → khoá cho đến 0h ngày mai, hiện điểm + bonus XP đã nhận
 *
 * KHÔNG có form/setup/topic-select — câu hỏi được hệ thống tự pick (top + weak + fresh).
 */

import {
  ArrowLeftOutlined,
  ClockCircleOutlined,
  CrownOutlined,
  ThunderboltFilled,
  TrophyOutlined,
} from '@ant-design/icons';
import { Alert, Button, Spin, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Title, Paragraph, Text } = Typography;

type TodayStatus =
  | { state: 'notStarted' }
  | { state: 'inProgress'; sessionId: string; startedAt: string }
  | {
      state: 'completed';
      sessionId: string;
      correctCount: number;
      totalQuestions: number;
      scorePercent: string | null;
      bonusXp: number;
      finishedAt: string | null;
    };

/** ms tới mốc 0h ngày mai */
function msUntilMidnight(): number {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);
  return tomorrow.getTime() - now.getTime();
}

function fmtCountdown(ms: number): string {
  if (ms <= 0) return '00:00:00';
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function QuickTestLandingPage() {
  const router = useRouter();
  const [status, setStatus] = useState<TodayStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [starting, setStarting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiFetch<TodayStatus>('/quick-test/today');
      setStatus(data);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tải được trạng thái');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Tick countdown khi đã làm xong
  useEffect(() => {
    if (status?.state !== 'completed') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [status?.state]);

  const handleStart = async () => {
    setErr(null);
    try {
      setStarting(true);
      const session = await apiFetch<{ id: string }>('/quick-test/start', {
        method: 'POST',
      });
      router.push(`/learn/quick-test/run/${session.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không khởi tạo được phiên');
      setStarting(false);
    }
  };

  const handleResume = () => {
    if (status?.state !== 'inProgress') return;
    router.push(`/learn/quick-test/run/${status.sessionId}`);
  };

  const accuracyLabel = useMemo(() => {
    if (status?.state !== 'completed') return null;
    const pct = status.scorePercent ? Math.round(Number(status.scorePercent)) : 0;
    return pct;
  }, [status]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <div style={{ width: '100%', maxWidth: 720, margin: '0 auto', padding: '16px 12px 80px' }}>
      <div style={{ marginBottom: 16 }}>
        <Link href="/learn"><Button type="text" icon={<ArrowLeftOutlined />}>Trang chủ</Button></Link>
      </div>

      {err && (
        <Alert
          type="error"
          showIcon
          message={err}
          closable
          onClose={() => setErr(null)}
          style={{ marginBottom: 16, borderRadius: 12 }}
        />
      )}

      {/* Hero — fixed, distinct from practice setup */}
      <div
        style={{
          background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 60%, #dc2626 100%)',
          borderRadius: 24,
          padding: '32px 24px',
          color: '#fff',
          position: 'relative',
          overflow: 'hidden',
          marginBottom: 20,
        }}
      >
        {/* decorative bolts */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: -20,
            right: -10,
            fontSize: 200,
            opacity: 0.08,
            transform: 'rotate(-15deg)',
            lineHeight: 1,
            pointerEvents: 'none',
          }}
        >
          ⚡
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <ThunderboltFilled style={{ fontSize: 22, color: '#fef3c7' }} />
          <Text style={{ color: '#fef3c7', fontSize: 13, fontWeight: 600, letterSpacing: 1.2, textTransform: 'uppercase' }}>
            Quick Test · Hằng ngày
          </Text>
        </div>
        <Title level={1} style={{ color: '#fff', margin: 0, fontSize: 36, fontWeight: 800, lineHeight: 1.1 }}>
          5 câu · 60 giây
        </Title>
        <Paragraph style={{ color: 'rgba(255,255,255,0.92)', fontSize: 15, marginTop: 8, marginBottom: 0, maxWidth: 460 }}>
          Test phản xạ hằng ngày — câu hỏi do hệ thống tự chọn dựa trên lĩnh vực bạn quan tâm.
          <strong> +10 XP</strong> mỗi câu trả lời đúng.
        </Paragraph>

        {/* Mini stats row */}
        <div style={{ display: 'flex', gap: 12, marginTop: 24, flexWrap: 'wrap' }}>
          <div
            style={{
              background: 'rgba(255,255,255,0.16)',
              padding: '10px 14px',
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              backdropFilter: 'blur(8px)',
            }}
          >
            <ClockCircleOutlined style={{ color: '#fef3c7', fontSize: 16 }} />
            <Text style={{ color: '#fff', fontSize: 13 }}>
              <strong>60s</strong> tổng phiên
            </Text>
          </div>
          <div
            style={{
              background: 'rgba(255,255,255,0.16)',
              padding: '10px 14px',
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              backdropFilter: 'blur(8px)',
            }}
          >
            <CrownOutlined style={{ color: '#fef3c7', fontSize: 16 }} />
            <Text style={{ color: '#fff', fontSize: 13 }}>
              Tối đa <strong>+50 XP</strong>
            </Text>
          </div>
          <div
            style={{
              background: 'rgba(255,255,255,0.16)',
              padding: '10px 14px',
              borderRadius: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              backdropFilter: 'blur(8px)',
            }}
          >
            <Text style={{ color: '#fff', fontSize: 13 }}>
              🔄 1 lần / ngày
            </Text>
          </div>
        </div>
      </div>

      {/* CTA section — depends on status */}
      {status?.state === 'notStarted' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Button
            type="primary"
            size="large"
            block
            loading={starting}
            onClick={handleStart}
            icon={<ThunderboltFilled />}
            style={{
              height: 64,
              fontSize: 18,
              fontWeight: 700,
              borderRadius: 16,
              background: '#f59e0b',
              borderColor: '#f59e0b',
              boxShadow: '0 8px 24px rgba(245, 158, 11, 0.35)',
            }}
          >
            Bắt đầu ngay
          </Button>
          <Text type="secondary" style={{ textAlign: 'center', fontSize: 13 }}>
            Chạm để khởi động — đồng hồ chạy ngay khi câu đầu hiện ra.
          </Text>
        </div>
      )}

      {status?.state === 'inProgress' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Alert
            type="warning"
            showIcon
            message="Bạn đang có một Quick Test chưa kết thúc"
            description="Phiên này sẽ tiếp tục từ chỗ bạn dừng — đồng hồ vẫn chạy theo thời gian bắt đầu."
            style={{ borderRadius: 12 }}
          />
          <Button
            type="primary"
            size="large"
            block
            onClick={handleResume}
            icon={<ThunderboltFilled />}
            style={{
              height: 60,
              fontSize: 17,
              fontWeight: 700,
              borderRadius: 16,
              background: '#f59e0b',
              borderColor: '#f59e0b',
            }}
          >
            Tiếp tục phiên
          </Button>
        </div>
      )}

      {status?.state === 'completed' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Today's result card */}
          <div
            style={{
              borderRadius: 20,
              padding: 24,
              background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)',
              border: '2px solid #fbbf24',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <Text style={{ color: '#78350f', fontSize: 13, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 1 }}>
                  Hôm nay đã hoàn thành
                </Text>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                  <span style={{ fontSize: 48, fontWeight: 800, color: '#92400e', lineHeight: 1 }}>
                    {status.correctCount}
                  </span>
                  <span style={{ fontSize: 22, color: '#a16207', fontWeight: 600 }}>
                    / {status.totalQuestions} đúng
                  </span>
                </div>
                {accuracyLabel != null && (
                  <Text style={{ color: '#a16207', fontSize: 14 }}>
                    Tỉ lệ chính xác: <strong>{accuracyLabel}%</strong>
                  </Text>
                )}
              </div>
              <div
                style={{
                  background: '#fff',
                  borderRadius: 16,
                  padding: '12px 20px',
                  textAlign: 'center',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
                }}
              >
                <TrophyOutlined style={{ color: '#f59e0b', fontSize: 18 }} />
                <div style={{ fontSize: 24, fontWeight: 800, color: '#92400e', lineHeight: 1, marginTop: 4 }}>
                  +{status.bonusXp}
                </div>
                <Text style={{ fontSize: 11, color: '#a16207', fontWeight: 600 }}>BONUS XP</Text>
              </div>
            </div>
          </div>

          {/* Cooldown */}
          <div
            style={{
              borderRadius: 16,
              padding: '16px 20px',
              background: '#f1f5f9',
              border: '1px solid #cbd5e1',
              textAlign: 'center',
            }}
          >
            <Text style={{ fontSize: 13, color: '#64748b' }}>
              ⏰ Quick Test tiếp theo sau{' '}
              <strong style={{ color: '#0f172a', fontFamily: 'monospace', fontSize: 15 }} key={now}>
                {fmtCountdown(msUntilMidnight())}
              </strong>
            </Text>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <Link href={`/learn/quick-test/result/${status.sessionId}`} style={{ flex: 1 }}>
              <Button block size="large" style={{ borderRadius: 12 }}>
                Xem chi tiết
              </Button>
            </Link>
            <Link href="/learn/practice" style={{ flex: 1 }}>
              <Button block size="large" type="primary" style={{ background: '#1d8fcf', borderColor: '#1d8fcf', borderRadius: 12 }}>
                Sang Ôn luyện
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Footer hint — different from practice */}
      <div
        style={{
          marginTop: 32,
          padding: 16,
          borderRadius: 12,
          background: '#f8fafc',
          fontSize: 13,
          color: '#64748b',
          lineHeight: 1.6,
        }}
      >
        <strong style={{ color: '#0f172a' }}>💡 Cách hoạt động:</strong>
        <ul style={{ margin: '8px 0 0 18px', padding: 0 }}>
          <li>Hệ thống tự chọn 5 câu từ chủ đề bạn quan tâm + 1 chủ đề mới để khám phá</li>
          <li>Trả lời nhanh trong 60 giây — sai không bị trừ điểm</li>
          <li>Mỗi câu đúng được +10 XP cộng vào tài khoản</li>
          <li>Reset lúc 0h mỗi ngày</li>
        </ul>
      </div>
    </div>
  );
}
