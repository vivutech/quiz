'use client';

/**
 * /learn/assignments — tổng hợp bài giao của tôi (xuyên các lớp).
 *
 * Tabs: Sắp đến hạn / Quá hạn / Đã làm xong.
 */

import { CheckCircleOutlined, ClockCircleOutlined, ExclamationCircleOutlined, FormOutlined } from '@ant-design/icons';
import { Empty, List, Space, Tabs, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ErrorState,
  LoadingPlaceholder,
  PageHero,
  PageShell,
} from '@/components/learn/shell';
import { apiFetch } from '@/lib/api';

type AssignmentRow = {
  id: string;
  courseId: string;
  examId: string;
  type: 'ASSIGNMENT' | 'MOCK_SET';
  title: string | null;
  isRequired: boolean;
  scheduleMode: 'ABSOLUTE' | 'RELATIVE' | 'NONE';
  startsAt: string | null;
  endsAt: string | null;
  resolvedStartsAt: string | null;
  resolvedEndsAt: string | null;
  statusForMe: 'upcoming' | 'overdue' | 'done';
  exam: { id: string; title: string; type: string; timeLimitMins: number | null };
  course: { id: string; name: string };
  class: { id: string; name: string; courseId: string };
  myAttempt: {
    id: string;
    endTime: string | null;
    totalScore: number | string | null;
    status: string;
  } | null;
};

type StatusKey = 'upcoming' | 'overdue' | 'done';

function formatDate(v: string | null | undefined) {
  if (!v) return '—';
  return dayjs(v).format('DD/MM/YYYY HH:mm');
}

export default function LearnAssignmentsPage() {
  const [tab, setTab] = useState<StatusKey>('upcoming');
  const [data, setData] = useState<Record<StatusKey, AssignmentRow[]>>({
    upcoming: [],
    overdue: [],
    done: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setLoading(true);
      setError(null);
      try {
        const [u, o, d] = await Promise.all([
          apiFetch<AssignmentRow[]>('/me/assignments?status=upcoming'),
          apiFetch<AssignmentRow[]>('/me/assignments?status=overdue'),
          apiFetch<AssignmentRow[]>('/me/assignments?status=done'),
        ]);
        if (cancelled) return;
        setData({ upcoming: u, overdue: o, done: d });
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Không tải được');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingPlaceholder />;
  if (error) return <ErrorState description={error} />;

  function renderList(rows: AssignmentRow[], status: StatusKey) {
    if (rows.length === 0) {
      return <Empty description="Không có mục nào." image={Empty.PRESENTED_IMAGE_SIMPLE} />;
    }
    return (
      <List
        dataSource={rows}
        renderItem={(a) => (
          <List.Item
            actions={[
              status === 'done' && a.myAttempt ? (
                <Link key="results" href={`/learn/attempt/${a.myAttempt.id}/results`}>
                  Xem kết quả
                </Link>
              ) : (
                <Link key="start" href={`/learn/attempt/start?examId=${a.examId}`}>
                  {status === 'overdue' ? 'Làm trễ' : 'Làm bài'}
                </Link>
              ),
            ]}
          >
            <List.Item.Meta
              title={
                <Space wrap>
                  <Typography.Text strong>{a.title || a.exam.title}</Typography.Text>
                  {a.isRequired && status !== 'done' && <Tag color="red">Bắt buộc</Tag>}
                  {a.type === 'MOCK_SET' && <Tag color="purple">Đề thi thử</Tag>}
                </Space>
              }
              description={
                <Space wrap size={6}>
                  <Tag>{a.class.name}</Tag>
                  <Tag color="blue">{a.course.name}</Tag>
                  {a.resolvedEndsAt && (
                    <Tag color={status === 'overdue' ? 'red' : status === 'done' ? 'green' : 'orange'}>
                      Hạn: {formatDate(a.resolvedEndsAt)}
                    </Tag>
                  )}
                  {a.myAttempt && a.myAttempt.totalScore != null && (
                    <Tag color="blue">Điểm: {Number(a.myAttempt.totalScore).toFixed(2)}</Tag>
                  )}
                  {a.exam.timeLimitMins && <Tag>{a.exam.timeLimitMins} phút</Tag>}
                </Space>
              }
            />
          </List.Item>
        )}
      />
    );
  }

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn', label: 'Trang chủ' }}
        icon={<FormOutlined />}
        eyebrow="LỊCH BÀI GIAO"
        title="Bài giao của tôi"
        subtitle="Tổng hợp các bài tập / đề thi thử giáo viên đã giao cho lớp."
      />

      <Tabs
        activeKey={tab}
        onChange={(k) => setTab(k as StatusKey)}
        items={[
          {
            key: 'upcoming',
            label: (
              <Space size={6}>
                <ClockCircleOutlined />
                Sắp đến hạn ({data.upcoming.length})
              </Space>
            ),
            children: renderList(data.upcoming, 'upcoming'),
          },
          {
            key: 'overdue',
            label: (
              <Space size={6}>
                <ExclamationCircleOutlined />
                Quá hạn ({data.overdue.length})
              </Space>
            ),
            children: renderList(data.overdue, 'overdue'),
          },
          {
            key: 'done',
            label: (
              <Space size={6}>
                <CheckCircleOutlined />
                Đã làm xong ({data.done.length})
              </Space>
            ),
            children: renderList(data.done, 'done'),
          },
        ]}
      />
    </PageShell>
  );
}
