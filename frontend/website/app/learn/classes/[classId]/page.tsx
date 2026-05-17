'use client';

/**
 * /learn/classes/[classId] — trang chính học viên trong 1 lớp.
 *
 * Course-centric model: nội dung resolve qua khoá; deadline tính theo
 * Class.startsAt với offset (RELATIVE) hoặc dùng nguyên (ABSOLUTE).
 *
 * Tabs: Lộ trình · Bài giao · Ôn tập · Đề thi thử · Bảng xếp hạng.
 */

import {
  AimOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  FieldTimeOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { Card, Empty, List, Progress, Space, Table, Tabs, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  EmptyState,
  ErrorState,
  LoadingPlaceholder,
  PageHero,
  PageShell,
} from '@/components/learn/shell';
import { apiFetch } from '@/lib/api';

type AssignmentExam = {
  id: string;
  title: string;
  type: string;
  timeLimitMins: number | null;
};

type Assignment = {
  id: string;
  examId: string;
  type: 'ASSIGNMENT' | 'WEEKLY_PLAN' | 'PRACTICE_POOL' | 'MOCK_SET';
  title: string | null;
  isRequired: boolean;
  scheduleMode: 'ABSOLUTE' | 'RELATIVE' | 'NONE';
  resolvedStartsAt: string | null;
  resolvedEndsAt: string | null;
  weekNumber: number | null;
  orderIndex: number;
  note: string | null;
  exam: AssignmentExam;
};

type WeeklyPlan = {
  id: string;
  weekNumber: number;
  title: string;
  description: string | null;
  resolvedStartsAt: string | null;
  resolvedEndsAt: string | null;
  assignments: Assignment[];
};

type ClassFeed = {
  classInfo: { id: string; name: string; startsAt: string | null };
  currentWeek: WeeklyPlan | null;
  upcomingAssignments: Assignment[];
  upcomingMocks: Assignment[];
  poolItems: Assignment[];
  weeks: WeeklyPlan[];
};

type LeaderboardRow = {
  rank: number;
  userId: string;
  fullName: string;
  email: string;
  attemptsCount: number;
  avgScore: number | null;
  completionPct: number | null;
};

type ClassInfo = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  startsAt: string | null;
  course?: { id: string; name: string } | null;
};

function formatDate(v: string | null | undefined) {
  if (!v) return '—';
  return dayjs(v).format('DD/MM/YYYY HH:mm');
}

function deadlineColor(endsAt: string | null): 'orange' | 'red' | 'default' {
  if (!endsAt) return 'default';
  const diff = dayjs(endsAt).diff(dayjs(), 'hour');
  if (diff < 0) return 'red';
  if (diff < 48) return 'orange';
  return 'default';
}

export default function LearnClassDetailPage() {
  const params = useParams();
  const classId = params.classId as string;
  const [info, setInfo] = useState<ClassInfo | null>(null);
  const [feed, setFeed] = useState<ClassFeed | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'weekly' | 'assignments' | 'pool' | 'mock' | 'leaderboard'>(
    'weekly',
  );

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoading(true);
      setError(null);
      try {
        const myClasses = await apiFetch<ClassInfo[]>('/me/classes');
        const cur = myClasses.find((c) => c.id === classId) ?? null;
        if (!cur) {
          throw new Error('Bạn không thuộc lớp này hoặc lớp không tồn tại.');
        }
        const f = await apiFetch<ClassFeed>(`/me/classes/${classId}/feed`);
        if (cancelled) return;
        setInfo(cur);
        setFeed(f);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Không tải được lớp');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [classId]);

  useEffect(() => {
    if (tab !== 'leaderboard') return;
    let cancelled = false;
    void apiFetch<LeaderboardRow[]>(`/classes/${classId}/leaderboard`)
      .then((rows) => {
        if (!cancelled) setLeaderboard(rows);
      })
      .catch(() => {
        if (!cancelled) setLeaderboard([]);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, classId]);

  if (loading) return <LoadingPlaceholder />;
  if (error) return <ErrorState description={error} />;
  if (!info || !feed) return <EmptyState title="Không có dữ liệu" description="Không có dữ liệu lớp." />;

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn/courses', label: 'Khoá học của tôi' }}
        icon={<AimOutlined />}
        eyebrow={info.course?.name ?? undefined}
        title={info.name}
        subtitle={
          info.startsAt
            ? `Khai giảng ${dayjs(info.startsAt).format('DD/MM/YYYY')}`
            : info.description ?? undefined
        }
      />

      {/* Hero strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16, marginBottom: 24 }}>
        <Card size="small">
          <Space direction="vertical" size={4} style={{ width: '100%' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              <CalendarOutlined /> TUẦN HIỆN TẠI
            </Typography.Text>
            {feed.currentWeek ? (
              <>
                <Typography.Text strong>
                  Tuần {feed.currentWeek.weekNumber}: {feed.currentWeek.title}
                </Typography.Text>
                {feed.currentWeek.resolvedStartsAt && feed.currentWeek.resolvedEndsAt && (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {dayjs(feed.currentWeek.resolvedStartsAt).format('DD/MM')} –{' '}
                    {dayjs(feed.currentWeek.resolvedEndsAt).format('DD/MM')}
                  </Typography.Text>
                )}
              </>
            ) : (
              <Typography.Text type="secondary">Không có tuần nào đang chạy.</Typography.Text>
            )}
          </Space>
        </Card>
        <Card size="small">
          <Space direction="vertical" size={4} style={{ width: '100%' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              <ClockCircleOutlined /> SẮP ĐẾN HẠN
            </Typography.Text>
            {feed.upcomingAssignments.length === 0 ? (
              <Typography.Text type="secondary">Không có bài cần nộp.</Typography.Text>
            ) : (
              feed.upcomingAssignments.slice(0, 3).map((a) => (
                <Link key={a.id} href={`/learn/attempt/start?examId=${a.examId}`} style={{ display: 'block' }}>
                  <Space size={6}>
                    <Typography.Text style={{ maxWidth: 200 }} ellipsis>
                      {a.title || a.exam.title}
                    </Typography.Text>
                    {a.resolvedEndsAt && (
                      <Tag color={deadlineColor(a.resolvedEndsAt)}>
                        {dayjs(a.resolvedEndsAt).format('DD/MM HH:mm')}
                      </Tag>
                    )}
                  </Space>
                </Link>
              ))
            )}
          </Space>
        </Card>
        <Card size="small">
          <Space direction="vertical" size={4} style={{ width: '100%' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              <FieldTimeOutlined /> ĐỀ THI THỬ
            </Typography.Text>
            {feed.upcomingMocks.length === 0 ? (
              <Typography.Text type="secondary">Không có đề thi thử nào.</Typography.Text>
            ) : (
              feed.upcomingMocks.slice(0, 3).map((a) => (
                <Link key={a.id} href={`/learn/attempt/start?examId=${a.examId}`} style={{ display: 'block' }}>
                  <Space size={6}>
                    <Typography.Text style={{ maxWidth: 200 }} ellipsis>
                      {a.title || a.exam.title}
                    </Typography.Text>
                    {a.resolvedStartsAt && (
                      <Tag color="blue">{dayjs(a.resolvedStartsAt).format('DD/MM HH:mm')}</Tag>
                    )}
                  </Space>
                </Link>
              ))
            )}
          </Space>
        </Card>
      </div>

      <Tabs
        activeKey={tab}
        onChange={(k) => setTab(k as typeof tab)}
        items={[
          {
            key: 'weekly',
            label: `Lộ trình (${feed.weeks.length})`,
            children:
              feed.weeks.length === 0 ? (
                <EmptyState title="Chưa có lộ trình" description="Lộ trình của khoá đang được chuẩn bị." />
              ) : (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  {feed.weeks.map((w) => (
                    <Card
                      key={w.id}
                      size="small"
                      title={
                        <Space>
                          <Tag color="blue">Tuần {w.weekNumber}</Tag>
                          <Typography.Text strong>{w.title}</Typography.Text>
                        </Space>
                      }
                      extra={
                        w.resolvedStartsAt && w.resolvedEndsAt ? (
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            {dayjs(w.resolvedStartsAt).format('DD/MM')} –{' '}
                            {dayjs(w.resolvedEndsAt).format('DD/MM')}
                          </Typography.Text>
                        ) : null
                      }
                    >
                      {w.description && (
                        <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
                          {w.description}
                        </Typography.Paragraph>
                      )}
                      {w.assignments.length === 0 ? (
                        <Empty description="Tuần này chưa có bài nào." image={Empty.PRESENTED_IMAGE_SIMPLE} />
                      ) : (
                        <List
                          dataSource={w.assignments}
                          renderItem={(a) => (
                            <List.Item
                              actions={[
                                <Link key="start" href={`/learn/attempt/start?examId=${a.examId}`}>
                                  Làm bài
                                </Link>,
                              ]}
                            >
                              <List.Item.Meta
                                title={
                                  <Space>
                                    {a.title || a.exam.title}
                                    {a.resolvedEndsAt && (
                                      <Tag color={deadlineColor(a.resolvedEndsAt)}>
                                        Hạn {formatDate(a.resolvedEndsAt)}
                                      </Tag>
                                    )}
                                  </Space>
                                }
                                description={
                                  a.exam.timeLimitMins
                                    ? `${a.exam.timeLimitMins} phút · ${a.exam.type}`
                                    : a.exam.type
                                }
                              />
                            </List.Item>
                          )}
                        />
                      )}
                    </Card>
                  ))}
                </Space>
              ),
          },
          {
            key: 'assignments',
            label: `Bài giao (${feed.upcomingAssignments.length})`,
            children:
              feed.upcomingAssignments.length === 0 ? (
                <EmptyState title="Chưa có bài giao" description="Giáo viên chưa giao bài hoặc bạn đã làm hết." />
              ) : (
                <List
                  dataSource={feed.upcomingAssignments}
                  renderItem={(a) => (
                    <List.Item
                      actions={[
                        <Link key="start" href={`/learn/attempt/start?examId=${a.examId}`}>
                          Làm bài
                        </Link>,
                      ]}
                    >
                      <List.Item.Meta
                        title={
                          <Space>
                            {a.title || a.exam.title}
                            {a.isRequired && <Tag color="red">Bắt buộc</Tag>}
                            {a.resolvedEndsAt && (
                              <Tag color={deadlineColor(a.resolvedEndsAt)}>
                                Hạn {formatDate(a.resolvedEndsAt)}
                              </Tag>
                            )}
                          </Space>
                        }
                        description={a.note || `${a.exam.type}${a.exam.timeLimitMins ? ` · ${a.exam.timeLimitMins} phút` : ''}`}
                      />
                    </List.Item>
                  )}
                />
              ),
          },
          {
            key: 'pool',
            label: `Ôn tập (${feed.poolItems.length})`,
            children:
              feed.poolItems.length === 0 ? (
                <EmptyState title="Pool ôn tập trống" description="Giáo viên chưa thêm đề ôn tập nào." />
              ) : (
                <List
                  grid={{ gutter: 16, xs: 1, sm: 2, md: 3, lg: 3, xl: 4 }}
                  dataSource={feed.poolItems}
                  renderItem={(a) => (
                    <List.Item>
                      <Card size="small" title={a.title || a.exam.title}>
                        <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 8 }}>
                          {a.exam.type}
                          {a.exam.timeLimitMins ? ` · ${a.exam.timeLimitMins} phút` : ''}
                        </Typography.Text>
                        <Link href={`/learn/attempt/start?examId=${a.examId}`}>
                          <span>Bắt đầu →</span>
                        </Link>
                      </Card>
                    </List.Item>
                  )}
                />
              ),
          },
          {
            key: 'mock',
            label: `Đề thi thử (${feed.upcomingMocks.length})`,
            children:
              feed.upcomingMocks.length === 0 ? (
                <EmptyState title="Chưa có đề thi thử" description="Giáo viên chưa lên lịch đề thi thử nào." />
              ) : (
                <List
                  dataSource={feed.upcomingMocks}
                  renderItem={(a) => (
                    <List.Item
                      actions={[
                        <Link key="start" href={`/learn/attempt/start?examId=${a.examId}`}>
                          Vào thi
                        </Link>,
                      ]}
                    >
                      <List.Item.Meta
                        avatar={<TrophyOutlined style={{ fontSize: 24, color: '#f59e0b' }} />}
                        title={a.title || a.exam.title}
                        description={
                          <Space wrap size={6}>
                            {a.resolvedStartsAt && <Tag color="blue">Mở: {formatDate(a.resolvedStartsAt)}</Tag>}
                            {a.resolvedEndsAt && <Tag color="orange">Đóng: {formatDate(a.resolvedEndsAt)}</Tag>}
                            {a.exam.timeLimitMins && (
                              <Tag>
                                <ClockCircleOutlined /> {a.exam.timeLimitMins} phút
                              </Tag>
                            )}
                          </Space>
                        }
                      />
                    </List.Item>
                  )}
                />
              ),
          },
          {
            key: 'leaderboard',
            label: 'Bảng xếp hạng',
            children: (
              <Table
                rowKey="userId"
                size="middle"
                dataSource={leaderboard}
                pagination={false}
                locale={{ emptyText: 'Chưa có dữ liệu xếp hạng.' }}
                columns={[
                  { title: '#', dataIndex: 'rank', width: 60 },
                  { title: 'Họ tên', dataIndex: 'fullName' },
                  {
                    title: 'Điểm TB',
                    dataIndex: 'avgScore',
                    width: 120,
                    align: 'right',
                    render: (v: number | null) => (v != null ? v.toFixed(2) : '—'),
                  },
                  {
                    title: 'Lượt thi',
                    dataIndex: 'attemptsCount',
                    width: 100,
                    align: 'right',
                  },
                  {
                    title: 'Hoàn thành',
                    dataIndex: 'completionPct',
                    width: 200,
                    render: (v: number | null) =>
                      v != null ? <Progress percent={v} size="small" /> : <span>—</span>,
                  },
                ]}
              />
            ),
          },
        ]}
      />
    </PageShell>
  );
}
