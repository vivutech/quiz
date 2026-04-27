'use client';

/**
 * Widget gọn cho trang chủ — tóm tắt 4 quest hôm nay + XP/level/streak.
 * Click vào → /learn/daily-quest cho chi tiết.
 */

import {
  ArrowRightOutlined,
  CheckCircleFilled,
  FireOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import { Progress, Skeleton } from 'antd';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Quest = {
  id: string;
  questType: string;
  status: 'ACTIVE' | 'COMPLETED' | 'EXPIRED';
  rewardXp: number;
  progress: number;
};

type Stats = {
  level: number;
  totalXp: number;
  xpInLevel: number;
  xpToNext: number;
  percentToNext: number;
  streakDays: number;
};

const ACCENT = '#1d8fcf';

const QUEST_ICON: Record<string, string> = {
  QUICK_TEST: '⚡',
  PRACTICE_N: '📚',
  NEW_TOPIC: '🌟',
  STREAK_KEEP: '🔥',
};

export function DailyQuestWidget() {
  const [quests, setQuests] = useState<Quest[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [q, s] = await Promise.all([
          apiFetch<Quest[]>('/daily-quests/today').catch(() => [] as Quest[]),
          apiFetch<Stats>('/gamification/me').catch(() => null),
        ]);
        if (!cancelled) {
          setQuests(q);
          setStats(s);
        }
      } catch { /* ignore */ }
    })();
    return () => { cancelled = true; };
  }, []);

  if (quests === null) {
    return (
      <div className="dqWidget">
        <Skeleton active paragraph={{ rows: 2 }} />
      </div>
    );
  }

  const completed = quests.filter((q) => q.status === 'COMPLETED').length;
  const totalReward = quests.reduce((s, q) => s + q.rewardXp, 0);
  const earnedReward = quests.reduce((s, q) => s + (q.status === 'COMPLETED' ? q.rewardXp : 0), 0);

  return (
    <Link href="/learn/daily-quest" style={{ textDecoration: 'none', color: 'inherit' }}>
      <div className="dqWidget">
        {/* Header */}
        <div className="dqWidgetHead">
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <ThunderboltOutlined style={{ color: '#f59e0b', fontSize: 18 }} />
            <span style={{ fontWeight: 700, fontSize: 15 }}>Nhiệm vụ hôm nay</span>
            {completed === quests.length && quests.length > 0 && (
              <CheckCircleFilled style={{ color: '#22c55e', fontSize: 14 }} />
            )}
          </div>
          <ArrowRightOutlined style={{ color: '#94a3b8' }} />
        </div>

        {/* Quest icons row */}
        <div className="dqWidgetIcons">
          {quests.map((q) => (
            <div
              key={q.id}
              className={q.status === 'COMPLETED' ? 'dqWidgetIcon dqDone' : 'dqWidgetIcon'}
              title={q.questType}
            >
              <span style={{ fontSize: 20 }}>{QUEST_ICON[q.questType] ?? '⭐'}</span>
              {q.status === 'COMPLETED' && <span className="dqCheck">✓</span>}
            </div>
          ))}
        </div>

        {/* Progress + reward */}
        <div className="dqWidgetProgress">
          <Progress
            percent={quests.length > 0 ? (completed / quests.length) * 100 : 0}
            strokeColor={ACCENT}
            size="small"
            showInfo={false}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#64748b', marginTop: 4 }}>
            <span>{completed} / {quests.length} hoàn thành</span>
            <span>
              <strong style={{ color: '#f59e0b' }}>+{earnedReward}</strong>
              <span style={{ color: '#94a3b8' }}> / {totalReward} XP</span>
            </span>
          </div>
        </div>

        {/* Footer — level + streak */}
        {stats && (
          <div className="dqWidgetFoot">
            <div className="dqWidgetStat">
              <span className="dqStatBadge dqLevel">Lv.{stats.level}</span>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                {stats.xpInLevel}/{stats.xpToNext} XP
              </span>
            </div>
            <div className="dqWidgetStat">
              <FireOutlined style={{ color: '#fb923c' }} />
              <strong style={{ fontSize: 14 }}>{stats.streakDays}</strong>
              <span style={{ fontSize: 12, color: '#64748b' }}>ngày</span>
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        .dqWidget {
          background: linear-gradient(135deg, #fef9c3 0%, #fff 70%);
          border: 1px solid #fef08a;
          border-radius: 16px;
          padding: 16px;
          transition: all .2s ease;
        }
        .dqWidget:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 20px rgba(245, 158, 11, 0.15);
          border-color: #facc15;
        }
        .dqWidgetHead {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }
        .dqWidgetIcons {
          display: flex;
          gap: 8px;
          margin-bottom: 12px;
        }
        .dqWidgetIcon {
          width: 40px;
          height: 40px;
          border-radius: 10px;
          background: white;
          border: 2px solid #f1f5f9;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          flex: 1;
        }
        .dqWidgetIcon.dqDone {
          background: #f0fdf4;
          border-color: #22c55e;
        }
        .dqCheck {
          position: absolute;
          bottom: -4px;
          right: -4px;
          background: #22c55e;
          color: white;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          font-size: 10px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: bold;
        }
        .dqWidgetProgress {
          margin-bottom: 12px;
        }
        .dqWidgetFoot {
          display: flex;
          justify-content: space-between;
          padding-top: 8px;
          border-top: 1px solid #fef08a;
        }
        .dqWidgetStat {
          display: flex;
          gap: 6px;
          align-items: center;
        }
        .dqStatBadge {
          background: ${ACCENT};
          color: white;
          padding: 2px 8px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 700;
        }
      `}</style>
    </Link>
  );
}
