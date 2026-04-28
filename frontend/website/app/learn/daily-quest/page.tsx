'use client';

/**
 * Trang Nhiệm vụ hằng ngày — hiển thị 4 quest của user trong ngày + XP/level/streak.
 * Quest được auto-generate khi user gọi GET /daily-quests/today.
 */

import {
  ArrowLeftOutlined,
  CheckCircleFilled,
  FireOutlined,
  GiftOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { Button, Card, Col, Progress, Row, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Title, Paragraph, Text } = Typography;
const ACCENT = '#1d8fcf';

type Quest = {
  id: string;
  questType: 'QUICK_TEST' | 'PRACTICE_N' | 'NEW_TOPIC' | 'STREAK_KEEP';
  title: string;
  description: string;
  targetValue: number;
  currentValue: number;
  status: 'ACTIVE' | 'COMPLETED' | 'EXPIRED';
  rewardXp: number;
  completedAt: string | null;
  progress: number;
};

type GamificationStats = {
  totalXp: number;
  level: number;
  xpInLevel: number;
  xpToNext: number;
  percentToNext: number;
  streakDays: number;
  lastActiveDate: string | null;
};

const QUEST_META: Record<
  Quest['questType'],
  { icon: string; color: string; cta: string; href: string }
> = {
  QUICK_TEST: {
    icon: '⚡',
    color: '#f59e0b',
    cta: 'Làm Quick Test',
    href: '/learn/quick-test',
  },
  PRACTICE_N: {
    icon: '📚',
    color: '#3b82f6',
    cta: 'Bắt đầu ôn',
    href: '/learn/practice/setup',
  },
  NEW_TOPIC: {
    icon: '🌟',
    color: '#8b5cf6',
    cta: 'Khám phá chủ đề',
    href: '/learn/practice/setup',
  },
  STREAK_KEEP: {
    icon: '🔥',
    color: '#ef4444',
    cta: 'Ôn nhanh',
    href: '/learn/practice/setup',
  },
};

export default function DailyQuestPage() {
  const [quests, setQuests] = useState<Quest[]>([]);
  const [stats, setStats] = useState<GamificationStats | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [q, s] = await Promise.all([
        apiFetch<Quest[]>('/daily-quests/today'),
        apiFetch<GamificationStats>('/gamification/me'),
      ]);
      setQuests(q);
      setStats(s);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}><Spin size="large" /></div>;
  }

  const completedCount = quests.filter((q) => q.status === 'COMPLETED').length;
  const totalReward = quests.reduce((s, q) => s + (q.status === 'COMPLETED' ? q.rewardXp : 0), 0);
  const remainingReward = quests.reduce((s, q) => s + (q.status !== 'COMPLETED' ? q.rewardXp : 0), 0);

  return (
    <div style={{ width: '100%', maxWidth: 1100, margin: '0 auto', padding: '16px 12px 80px' }}>
      <div style={{ marginBottom: 12 }}>
        <Link href="/learn"><Button type="text" icon={<ArrowLeftOutlined />}>Trang chủ</Button></Link>
      </div>

      {/* Hero — XP/Level/Streak */}
      <Card
        style={{
          borderRadius: 20,
          marginBottom: 16,
          background: 'linear-gradient(135deg, #1d8fcf 0%, #0c4a6e 100%)',
          border: 'none',
          color: 'white',
        }}
      >
        <Row gutter={[16, 16]} align="middle">
          <Col xs={24} sm={8} style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 64, lineHeight: 1 }}>🏆</div>
            <div style={{ color: 'white', fontSize: 28, fontWeight: 800, marginTop: 8 }}>
              Lv. {stats?.level ?? 1}
            </div>
            <div style={{ color: 'rgba(255,255,255,0.85)', fontSize: 14 }}>
              {stats?.totalXp ?? 0} XP tích luỹ
            </div>
          </Col>
          <Col xs={24} sm={16}>
            <div style={{ color: 'white', fontSize: 13, marginBottom: 4 }}>
              Tiến độ Lv. {stats?.level ?? 1}{' → '}{(stats?.level ?? 1) + 1}
            </div>
            <Progress
              percent={stats?.percentToNext ?? 0}
              strokeColor="#fbbf24"
              trailColor="rgba(255,255,255,0.2)"
              style={{ marginBottom: 8 }}
            />
            <div style={{ color: 'rgba(255,255,255,0.9)', fontSize: 13 }}>
              {stats?.xpInLevel ?? 0} / {stats?.xpToNext ?? 100} XP — còn {(stats?.xpToNext ?? 100) - (stats?.xpInLevel ?? 0)} XP để lên cấp
            </div>
            <div style={{ display: 'flex', gap: 16, marginTop: 16, flexWrap: 'wrap' }}>
              <div style={{ background: 'rgba(255,255,255,0.15)', padding: '8px 16px', borderRadius: 12 }}>
                <FireOutlined style={{ marginRight: 6, color: '#fb923c' }} />
                <strong style={{ color: 'white' }}>{stats?.streakDays ?? 0}</strong>
                <span style={{ color: 'rgba(255,255,255,0.85)', marginLeft: 4 }}>ngày liên tiếp</span>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.15)', padding: '8px 16px', borderRadius: 12 }}>
                <CheckCircleFilled style={{ marginRight: 6, color: '#22c55e' }} />
                <strong style={{ color: 'white' }}>{completedCount} / {quests.length}</strong>
                <span style={{ color: 'rgba(255,255,255,0.85)', marginLeft: 4 }}>quest hôm nay</span>
              </div>
              <div style={{ background: 'rgba(255,255,255,0.15)', padding: '8px 16px', borderRadius: 12 }}>
                <GiftOutlined style={{ marginRight: 6, color: '#fbbf24' }} />
                <strong style={{ color: 'white' }}>+{totalReward}</strong>
                <span style={{ color: 'rgba(255,255,255,0.85)', marginLeft: 4 }}>XP đã nhận</span>
                {remainingReward > 0 && (
                  <Text style={{ color: 'rgba(255,255,255,0.6)', marginLeft: 8 }}>
                    (+{remainingReward} chờ)
                  </Text>
                )}
              </div>
            </div>
          </Col>
        </Row>
      </Card>

      {/* Quest list */}
      <Title level={3} style={{ marginBottom: 12 }}>
        <ThunderboltOutlined style={{ color: ACCENT, marginRight: 8 }} />
        Nhiệm vụ hôm nay
      </Title>
      <Paragraph type="secondary" style={{ marginBottom: 20 }}>
        Hoàn thành cả 4 nhiệm vụ để nhận tổng <strong style={{ color: '#f59e0b' }}>+{quests.reduce((s, q) => s + q.rewardXp, 0)} XP</strong> · Reset 0h mỗi ngày.
      </Paragraph>

      <Row gutter={[16, 16]}>
        {quests.map((q) => {
          const meta = QUEST_META[q.questType];
          const done = q.status === 'COMPLETED';
          return (
            <Col xs={24} sm={12} key={q.id}>
              <Card
                style={{
                  borderRadius: 16,
                  borderLeft: `4px solid ${done ? '#22c55e' : meta.color}`,
                  background: done ? '#f0fdf4' : 'white',
                  height: '100%',
                  opacity: done ? 0.85 : 1,
                }}
                styles={{ body: { padding: 20 } }}
              >
                <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                  <div
                    style={{
                      fontSize: 36,
                      lineHeight: 1,
                      width: 56,
                      height: 56,
                      borderRadius: 14,
                      background: `${meta.color}1a`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {done ? '✅' : meta.icon}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                      <Text strong style={{ fontSize: 16 }}>{q.title}</Text>
                      <Tag color={done ? 'success' : 'gold'} style={{ margin: 0 }}>
                        +{q.rewardXp} XP
                      </Tag>
                    </div>
                    <Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 8, marginTop: 4 }}>
                      {q.description}
                    </Paragraph>
                    <Progress
                      percent={q.progress}
                      strokeColor={done ? '#22c55e' : meta.color}
                      format={() => `${q.currentValue} / ${q.targetValue}`}
                      style={{ marginBottom: done ? 0 : 12 }}
                    />
                    {!done && (
                      <Link href={meta.href}>
                        <Button
                          type="primary"
                          size="small"
                          style={{ background: meta.color, borderColor: meta.color, borderRadius: 8 }}
                        >
                          {meta.cta}
                        </Button>
                      </Link>
                    )}
                    {done && q.completedAt && (
                      <Text style={{ color: '#22c55e', fontSize: 13 }}>
                        ✓ Hoàn thành {new Date(q.completedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    )}
                  </div>
                </div>
              </Card>
            </Col>
          );
        })}
      </Row>

      {completedCount === quests.length && quests.length > 0 && (
        <Card
          style={{
            marginTop: 24,
            borderRadius: 16,
            textAlign: 'center',
            background: 'linear-gradient(135deg, #fef3c7 0%, #fef9c3 100%)',
            border: '2px solid #f59e0b',
          }}
        >
          <div style={{ fontSize: 48 }}>🎉</div>
          <Title level={3} style={{ color: '#92400e', margin: '8px 0' }}>
            Hoàn thành toàn bộ nhiệm vụ!
          </Title>
          <Paragraph style={{ color: '#78350f', fontSize: 15 }}>
            Bạn đã nhận <strong>+{totalReward} XP</strong>. Hẹn gặp lại ngày mai với 4 nhiệm vụ mới.
          </Paragraph>
        </Card>
      )}
    </div>
  );
}
