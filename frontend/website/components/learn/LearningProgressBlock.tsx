'use client';

import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FireOutlined,
  LineChartOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { Progress, Typography } from 'antd';
import { useMemo } from 'react';

/* ── Types ──────────────────────────────────────────────── */

export type ProgressAttempt = {
  id: string;
  status: string;
  startTime: string;
  endTime: string | null;
  totalScore: string | null;
  exam: { title: string };
};

/* ── Helpers ─────────────────────────────────────────────── */

function scorePercent(score: string | null): number | null {
  if (score == null) return null;
  const n = Number(score);
  if (!Number.isFinite(n)) return null;
  if (n <= 10) return Math.round(n * 10);
  return Math.round(n);
}

function formatDuration(totalMins: number): string {
  if (totalMins < 1) return '0 phút';
  if (totalMins < 60) return `${Math.round(totalMins)} phút`;
  const h = Math.floor(totalMins / 60);
  const m = Math.round(totalMins % 60);
  if (h < 24) return m > 0 ? `${h}g ${m}p` : `${h} giờ`;
  const d = Math.floor(h / 24);
  const hr = h % 24;
  return hr > 0 ? `${d}n ${hr}g` : `${d} ngày`;
}

const VI_DAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WEEKLY_TARGET = 5;

/* ── Component ───────────────────────────────────────────── */

interface Props {
  attempts: ProgressAttempt[];
  totalExams: number;
}

export function LearningProgressBlock({ attempts, totalExams }: Props) {
  const data = useMemo(() => {
    const completed = attempts.filter((a) => a.status === 'COMPLETED');
    const inProgress = attempts.filter((a) => a.status === 'IN_PROGRESS');

    /* Avg correct rate */
    const scores = completed
      .filter((a) => a.totalScore != null)
      .map((a) => scorePercent(a.totalScore))
      .filter((s): s is number => s !== null);
    const avgScore =
      scores.length > 0
        ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length)
        : null;

    /* Total study time from attempts with both start & end */
    const totalMins = attempts.reduce((sum, a) => {
      if (!a.endTime) return sum;
      const diff = (new Date(a.endTime).getTime() - new Date(a.startTime).getTime()) / 60_000;
      return sum + Math.max(0, diff);
    }, 0);

    /* Weekly goal — Monday → today */
    const now = new Date();
    const monday = new Date(now);
    const wd = monday.getDay();
    monday.setDate(monday.getDate() - (wd === 0 ? 6 : wd - 1));
    monday.setHours(0, 0, 0, 0);
    const thisWeekCompleted = completed.filter(
      (a) => new Date(a.startTime) >= monday,
    ).length;

    /* Last 7 days activity */
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(now);
      day.setDate(day.getDate() - (6 - i));
      day.setHours(0, 0, 0, 0);
      const nextDay = new Date(day);
      nextDay.setDate(nextDay.getDate() + 1);
      const count = attempts.filter((a) => {
        const t = new Date(a.startTime);
        return t >= day && t < nextDay;
      }).length;
      return { label: VI_DAY[day.getDay()], count, isToday: i === 6 };
    });

    /* Streak — consecutive days with at least 1 attempt (going back from today) */
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const activeDays = new Set(
      attempts.map((a) => {
        const d = new Date(a.startTime);
        d.setHours(0, 0, 0, 0);
        return d.toDateString();
      }),
    );
    let streak = 0;
    for (let i = 0; i < 365; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      if (activeDays.has(d.toDateString())) {
        streak++;
      } else if (i > 0) {
        break;
      }
    }

    /* Personal progress — completion rate vs total available */
    const completionRate =
      totalExams > 0 ? Math.min(100, Math.round((completed.length / totalExams) * 100)) : 0;

    /* Recent 3 results for mini list */
    const recent = [...attempts]
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime())
      .slice(0, 3);

    return {
      completedCount: completed.length,
      inProgressCount: inProgress.length,
      avgScore,
      totalMins,
      thisWeekCompleted,
      last7,
      streak,
      completionRate,
      recent,
    };
  }, [attempts, totalExams]);

  const weeklyPct = Math.min(100, Math.round((data.thisWeekCompleted / WEEKLY_TARGET) * 100));
  const maxActivity = Math.max(...data.last7.map((d) => d.count), 1);

  function statusDot(s: string) {
    if (s === 'COMPLETED') return '#10b981';
    if (s === 'IN_PROGRESS') return '#1d8fcf';
    if (s === 'PENDING_GRADING') return '#f59e0b';
    return 'rgba(0,0,0,0.3)';
  }
  function statusLbl(s: string) {
    if (s === 'COMPLETED') return 'Hoàn thành';
    if (s === 'IN_PROGRESS') return 'Đang làm';
    if (s === 'PENDING_GRADING') return 'Chờ chấm';
    if (s === 'EXPIRED') return 'Hết hạn';
    return s;
  }

  return (
    <div className="lpBlock">
      {/* ── Header ── */}
      <div className="lpBlockHeader">
        <span className="lpBlockTitle">
          <LineChartOutlined style={{ color: '#1d8fcf' }} />
          Tiến độ học tập tổng quan
        </span>
        {data.streak > 0 && (
          <span className="lpStreakBadge">
            🔥 {data.streak} ngày liên tiếp
          </span>
        )}
      </div>

      {/* ── 4 stat cards ── */}
      <div className="lpStats4">
        {([
          {
            icon: <TrophyOutlined />,
            iconBg: 'rgba(16,185,129,0.12)',
            iconColor: '#10b981',
            value: data.completedCount,
            label: 'Số đề đã làm',
          },
          {
            icon: <ClockCircleOutlined />,
            iconBg: 'rgba(245,158,11,0.12)',
            iconColor: '#f59e0b',
            value: data.inProgressCount,
            label: 'Đang làm dở',
          },
          {
            icon: <CheckCircleOutlined />,
            iconBg: 'rgba(29,143,207,0.12)',
            iconColor: '#1d8fcf',
            value: data.avgScore !== null ? `${data.avgScore}%` : '—',
            label: 'Tỷ lệ đúng TB',
          },
          {
            icon: <FireOutlined />,
            iconBg: 'rgba(124,58,237,0.12)',
            iconColor: '#7c3aed',
            value: formatDuration(data.totalMins),
            label: 'Tổng thời gian học',
          },
        ] as const).map((item) => (
          <div key={item.label} className="lpStatItem">
            <div
              className="lpStatIcon"
              style={{ background: item.iconBg, color: item.iconColor }}
            >
              {item.icon}
            </div>
            <div className="lpStatContent">
              <div className="lpStatValue">{item.value}</div>
              <div className="lpStatLabel">{item.label}</div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Middle: weekly goal + activity chart ── */}
      <div className="lpMiddle">
        {/* Weekly goal */}
        <div className="lpGoal">
          <div className="lpGoalHeader">
            <span className="lpSectionLabel">🎯 Mục tiêu tuần</span>
            <span className="lpGoalCount">
              {data.thisWeekCompleted}/{WEEKLY_TARGET} bài
            </span>
          </div>
          <Progress
            percent={weeklyPct}
            strokeColor={{ '0%': '#1d8fcf', '100%': '#10b981' }}
            trailColor="rgba(0,0,0,0.06)"
            size={['100%', 10]}
            showInfo={false}
            style={{ margin: '8px 0 6px' }}
          />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {weeklyPct >= 100
              ? '🎉 Đã hoàn thành mục tiêu tuần này!'
              : weeklyPct >= 60
              ? `Còn ${WEEKLY_TARGET - data.thisWeekCompleted} bài nữa là xong mục tiêu`
              : `Mục tiêu ${WEEKLY_TARGET} bài/tuần — hãy cố lên!`}
          </Typography.Text>
        </div>

        {/* 7-day activity chart */}
        <div className="lpActivity">
          <div className="lpSectionLabel">📅 Hoạt động 7 ngày qua</div>
          <div className="lpActivityChart">
            {data.last7.map((d, i) => (
              <div key={i} className="lpActivityCol">
                {d.count > 0 && (
                  <span className="lpActivityCount">{d.count}</span>
                )}
                <div className="lpActivityBarWrap">
                  <div
                    className={`lpActivityBar${d.isToday ? ' lpActivityBarToday' : d.count > 0 ? ' lpActivityBarDone' : ''}`}
                    style={{
                      height: d.count > 0
                        ? `${Math.max(20, Math.round((d.count / maxActivity) * 64))}px`
                        : '4px',
                    }}
                    title={`${d.count} bài`}
                  />
                </div>
                <div className={`lpActivityLabel${d.isToday ? ' lpActivityLabelToday' : ''}`}>
                  {d.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Bottom: personal progress + recent results ── */}
      <div className="lpBottom">
        {/* Personal progress */}
        <div className="lpPersonal">
          <div className="lpSectionLabel" style={{ marginBottom: 10 }}>
            📈 Tiến độ học tập cá nhân
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
            <Progress
              type="circle"
              percent={data.completionRate}
              size={[64, 8]}
              strokeColor={{ '0%': '#1d8fcf', '100%': '#10b981' }}
              format={(p) => (
                <span style={{ fontSize: 14, fontWeight: 800, color: '#0f172a' }}>{p}%</span>
              )}
            />
            <div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a', lineHeight: 1.3 }}>
                {data.completedCount}/{totalExams} đề đã hoàn thành
              </div>
              <div style={{ fontSize: 12, color: 'rgba(15,23,42,0.5)', marginTop: 4 }}>
                {totalExams - data.completedCount > 0
                  ? `Còn ${totalExams - data.completedCount} đề chưa thử`
                  : '🎉 Đã thử tất cả đề!'}
              </div>
              {data.avgScore !== null && (
                <div style={{ marginTop: 6 }}>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 600,
                      background:
                        data.avgScore >= 70
                          ? 'rgba(16,185,129,0.1)'
                          : data.avgScore >= 50
                          ? 'rgba(245,158,11,0.1)'
                          : 'rgba(220,38,38,0.1)',
                      color:
                        data.avgScore >= 70
                          ? '#10b981'
                          : data.avgScore >= 50
                          ? '#f59e0b'
                          : '#dc2626',
                    }}
                  >
                    {data.avgScore >= 70
                      ? '✨ Xuất sắc'
                      : data.avgScore >= 50
                      ? '📚 Cần ôn thêm'
                      : '⚡ Cần cải thiện'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Recent results mini list */}
        <div className="lpRecent">
          <div className="lpSectionLabel" style={{ marginBottom: 8 }}>
            🕐 Kết quả gần đây
          </div>
          {data.recent.length === 0 ? (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Chưa có kết quả nào
            </Typography.Text>
          ) : (
            data.recent.map((a) => {
              const pct = scorePercent(a.totalScore);
              return (
                <div key={a.id} className="lpRecentRow">
                  <div
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: statusDot(a.status),
                      flexShrink: 0,
                      marginTop: 4,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="lpRecentTitle">{a.exam.title}</div>
                    <div className="lpRecentMeta">{statusLbl(a.status)}</div>
                  </div>
                  {pct !== null && (
                    <span
                      style={{
                        fontSize: 13,
                        fontWeight: 700,
                        color:
                          pct >= 70
                            ? '#10b981'
                            : pct >= 50
                            ? '#f59e0b'
                            : '#dc2626',
                        flexShrink: 0,
                      }}
                    >
                      {pct}%
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
