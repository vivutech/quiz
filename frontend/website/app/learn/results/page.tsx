'use client';

import {
  AimOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  FireOutlined,
  LineChartOutlined,
  RightOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { App, Button, Card, Empty, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { AccuracyBars } from '@/components/learn/results/AccuracyBars';
import { TrendChart } from '@/components/learn/results/TrendChart';
import { PassPredictionCard } from '@/components/learn/results/PassPredictionCard';
import {
  EmptyState,
  LoadingPlaceholder,
  PageHero,
  PageShell,
} from '@/components/learn/shell';

// ── Types (khớp với response backend) ─────────────────────────

type ResultsSummary = {
  overview: {
    totalAttempts: number;
    completedAttempts: number;
    pendingGradingAttempts: number;
    inProgressAttempts: number;
    avgScore: number;
    highestScore: number;
    totalTimeSpentMins: number;
    currentStreakDays: number;
  };
  trend: {
    daily: { date: string; attempts: number; avgScore: number | null }[];
  };
  byCategory: {
    categoryId: string;
    categoryName: string;
    totalQuestions: number;
    correctCount: number;
    accuracy: number;
  }[];
  byTopic: {
    topicId: string;
    topicName: string;
    categoryName: string;
    totalQuestions: number;
    correctCount: number;
    accuracy: number;
  }[];
  byDifficulty: {
    EASY: { total: number; correct: number; accuracy: number };
    MEDIUM: { total: number; correct: number; accuracy: number };
    HARD: { total: number; correct: number; accuracy: number };
  };
  recentExams: {
    attemptId: string;
    examId: string;
    examTitle: string;
    totalScore: number;
    maxScore: number;
    status: string;
    completedAt: string | null;
  }[];
};

const WEAK_THRESHOLD = 60;

// ── Page ──────────────────────────────────────────────────────

export default function LearningResultsPage() {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ResultsSummary | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch<ResultsSummary>('/attempts/me/results-summary');
        if (!cancelled) setData(res);
      } catch (e) {
        if (!cancelled) message.error(e instanceof Error ? e.message : 'Không tải được dữ liệu');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const weakTopics = useMemo(
    () =>
      data ? data.byTopic.filter((t) => t.accuracy < WEAK_THRESHOLD).slice(0, 5) : [],
    [data],
  );

  if (loading) {
    return (
      <PageShell>
        <LoadingPlaceholder size="lg" />
      </PageShell>
    );
  }

  if (!data) {
    return (
      <PageShell>
        <PageHero
          icon={<LineChartOutlined />}
          eyebrow="KẾT QUẢ"
          title="Kết quả học tập"
          subtitle="Tổng hợp tiến độ, điểm số và phần kiến thức cần ôn thêm."
        />
        <EmptyState
          title="Chưa có dữ liệu"
          description="Không tải được kết quả học tập. Vui lòng thử lại sau."
        />
      </PageShell>
    );
  }

  const hasCompleted = data.overview.completedAttempts > 0;

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn', label: 'Trang chủ' }}
        icon={<LineChartOutlined />}
        eyebrow="KẾT QUẢ"
        title="Kết quả học tập"
        subtitle="Tổng hợp tiến độ, điểm số và phần kiến thức cần ôn thêm."
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>

      {/* Empty state nếu chưa có COMPLETED */}
      {!hasCompleted ? (
        <Card style={{ borderRadius: 12 }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <div>
                <p style={{ margin: 0, fontWeight: 600, marginBottom: 8 }}>
                  Chưa có lượt thi hoàn thành nào.
                </p>
                <Typography.Text type="secondary">
                  Hoàn thành ít nhất 1 đề để xem phân tích chi tiết.
                </Typography.Text>
              </div>
            }
          >
            <Link href="/learn/practice">
              <Button type="primary" icon={<ThunderboltOutlined />}>
                Vào Ôn luyện ngay
              </Button>
            </Link>
          </Empty>
        </Card>
      ) : (
        <>
          {/* Phase 3 — Pass prediction card (top of analytics) */}
          <PassPredictionCard />

          {/* Section 1: Overview stats */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: 12,
            }}
          >
            <ResultsStatCard
              icon={<CheckCircleOutlined />}
              iconColor="#10b981"
              label="Đã hoàn thành"
              value={data.overview.completedAttempts}
              suffix="lượt"
              hint={
                data.overview.totalAttempts !== data.overview.completedAttempts
                  ? `${data.overview.totalAttempts} tổng lượt thi`
                  : undefined
              }
            />
            <ResultsStatCard
              icon={<AimOutlined />}
              iconColor="#2563eb"
              label="Điểm trung bình"
              value={data.overview.avgScore.toFixed(2)}
              hint={`Cao nhất: ${data.overview.highestScore.toFixed(2)}`}
            />
            <ResultsStatCard
              icon={<ClockCircleOutlined />}
              iconColor="#8b5cf6"
              label="Tổng thời gian học"
              value={formatMins(data.overview.totalTimeSpentMins)}
            />
            <ResultsStatCard
              icon={<FireOutlined />}
              iconColor="#ef4444"
              label="Chuỗi ngày học"
              value={data.overview.currentStreakDays}
              suffix="ngày"
            />
          </div>

          {/* Section 2: Trend */}
          <Card
            title={
              <span style={{ fontSize: 14, fontWeight: 600 }}>
                <BarChartOutlined /> Xu hướng 30 ngày gần đây
              </span>
            }
            style={{ borderRadius: 12 }}
            styles={{ body: { padding: 16 } }}
          >
            <TrendChart data={data.trend.daily} />
          </Card>

          {/* Section 3: Category + Difficulty (2 cột) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 12,
            }}
          >
            <Card
              title={<span style={{ fontSize: 14, fontWeight: 600 }}>Độ chính xác theo danh mục</span>}
              style={{ borderRadius: 12 }}
              styles={{ body: { padding: 16 } }}
            >
              <AccuracyBars
                rows={data.byCategory.map((c) => ({
                  id: c.categoryId,
                  label: c.categoryName.replace(/^SEED:\s*/i, ''),
                  accuracy: c.accuracy,
                  total: c.totalQuestions,
                  correct: c.correctCount,
                }))}
                weakThreshold={WEAK_THRESHOLD}
                emptyText="Chưa có câu được chấm."
              />
            </Card>

            <Card
              title={<span style={{ fontSize: 14, fontWeight: 600 }}>Theo mức độ khó</span>}
              style={{ borderRadius: 12 }}
              styles={{ body: { padding: 16 } }}
            >
              <AccuracyBars
                rows={[
                  {
                    id: 'EASY',
                    label: 'Dễ',
                    accuracy: data.byDifficulty.EASY.accuracy,
                    total: data.byDifficulty.EASY.total,
                    correct: data.byDifficulty.EASY.correct,
                  },
                  {
                    id: 'MEDIUM',
                    label: 'Trung bình',
                    accuracy: data.byDifficulty.MEDIUM.accuracy,
                    total: data.byDifficulty.MEDIUM.total,
                    correct: data.byDifficulty.MEDIUM.correct,
                  },
                  {
                    id: 'HARD',
                    label: 'Khó',
                    accuracy: data.byDifficulty.HARD.accuracy,
                    total: data.byDifficulty.HARD.total,
                    correct: data.byDifficulty.HARD.correct,
                  },
                ].filter((r) => r.total > 0)}
                weakThreshold={WEAK_THRESHOLD}
                emptyText="Chưa có dữ liệu theo độ khó."
              />
            </Card>
          </div>

          {/* Section 4: Weak topics */}
          <Card
            title={
              <span style={{ fontSize: 14, fontWeight: 600 }}>
                <AimOutlined style={{ color: '#ef4444' }} /> Môn học cần ôn thêm
              </span>
            }
            extra={
              weakTopics.length > 0 ? (
                <Tag color="red" style={{ margin: 0 }}>
                  {weakTopics.length} môn học &lt; {WEAK_THRESHOLD}%
                </Tag>
              ) : null
            }
            style={{ borderRadius: 12 }}
            styles={{ body: { padding: 16 } }}
          >
            {weakTopics.length === 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  color: 'rgba(0,0,0,0.55)',
                  padding: '24px 0',
                  fontSize: 13,
                }}
              >
                Tốt lắm! Không có môn học nào dưới {WEAK_THRESHOLD}% độ chính xác.
              </div>
            ) : (
              <AccuracyBars
                rows={weakTopics.map((t) => ({
                  id: t.topicId,
                  label: t.topicName.replace(/^SEED:\s*/i, ''),
                  subLabel: t.categoryName.replace(/^SEED:\s*/i, ''),
                  accuracy: t.accuracy,
                  total: t.totalQuestions,
                  correct: t.correctCount,
                }))}
                weakThreshold={WEAK_THRESHOLD}
                renderRight={() => (
                  <Link href="/learn/practice">
                    <Button size="small" type="link">
                      Ôn ngay <RightOutlined />
                    </Button>
                  </Link>
                )}
              />
            )}
          </Card>

          {/* Section 5: Recent exams */}
          <Card
            title={<span style={{ fontSize: 14, fontWeight: 600 }}>Đề gần nhất</span>}
            extra={<Link href="/learn/history">Xem lịch sử đầy đủ →</Link>}
            style={{ borderRadius: 12 }}
            styles={{ body: { padding: 16 } }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {data.recentExams.map((e) => {
                const pct = e.maxScore > 0 ? (e.totalScore / e.maxScore) * 100 : 0;
                const color = pct >= 80 ? '#10b981' : pct >= 60 ? '#2563eb' : '#ef4444';
                return (
                  <Link
                    key={e.attemptId}
                    href={`/learn/history/${e.attemptId}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: 12,
                      border: '1px solid var(--learn-border, #e5e7eb)',
                      borderRadius: 10,
                      background: '#fff',
                      color: 'inherit',
                      textDecoration: 'none',
                    }}
                  >
                    <TrophyOutlined style={{ color, fontSize: 18 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 14,
                          fontWeight: 600,
                          color: 'var(--ink-800, #1e293b)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {e.examTitle.replace(/^SEED:\s*/i, '')}
                      </div>
                      <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.5)' }}>
                        {e.completedAt
                          ? new Date(e.completedAt).toLocaleString('vi-VN')
                          : 'Chưa hoàn thành'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: 16, fontWeight: 700, color }}>
                        {e.totalScore.toFixed(2)}
                        <span style={{ fontWeight: 400, color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
                          {' '}
                          / {e.maxScore.toFixed(0)}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.45)' }}>{pct.toFixed(0)}%</div>
                    </div>
                    <RightOutlined style={{ color: 'rgba(0,0,0,0.3)' }} />
                  </Link>
                );
              })}
            </div>
          </Card>
        </>
      )}
      </div>
    </PageShell>
  );
}

// ── Helpers & sub-components ─────────────────────────────────

/** Local results-page stat card — kept distinct from the shared
 *  `StatCard` in @/components/learn/shell because this one accepts
 *  iconColor / suffix / hint while the shared one uses tone / meta /
 *  trend. Not yet migrated; would lose the per-stat color theming. */
function ResultsStatCard({
  icon,
  iconColor,
  label,
  value,
  suffix,
  hint,
}: {
  icon: React.ReactNode;
  iconColor: string;
  label: string;
  value: string | number;
  suffix?: string;
  hint?: string;
}) {
  return (
    <Card
      style={{ borderRadius: 12, border: '1px solid var(--learn-border, #e5e7eb)' }}
      styles={{ body: { padding: 14 } }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: `${iconColor}1a`,
            color: iconColor,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 18,
            flexShrink: 0,
          }}
        >
          {icon}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.55)', marginBottom: 2 }}>{label}</div>
          <div
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: 'var(--ink-800, #1e293b)',
              lineHeight: 1.2,
            }}
          >
            {value}
            {suffix ? (
              <span style={{ fontSize: 13, fontWeight: 400, color: 'rgba(0,0,0,0.55)' }}>
                {' '}
                {suffix}
              </span>
            ) : null}
          </div>
          {hint ? (
            <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.45)', marginTop: 2 }}>{hint}</div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

function formatMins(mins: number): string {
  if (mins < 60) return `${mins} phút`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    const hr = h % 24;
    return `${d}d ${hr}h`;
  }
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
