'use client';

import { BookOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { Button, Card, Empty, Input, List, Segmented, Space, Tag, Tooltip, Typography } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatExamAvailability, formatExamDepartments } from '@/lib/learn-exam';
import { PageHeader } from '@/components/learn/PageHeader';

type ExamBrief = {
  id: string;
  title: string;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  examDepartments?: { department: { id: string; name: string } }[];
};

const DISPLAY_MODE_LABELS: Record<string, string> = {
  ALL_IN_ONE: 'Tất cả 1 trang',
  ONE_BY_ONE: 'Từng câu',
};

export default function LearnHomePage() {
  const [exams, setExams] = useState<ExamBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<'ALL' | 'TIMED' | 'UNTIMED'>('ALL');
  const [view, setView] = useState<'ALL' | 'ONE_BY_ONE' | 'ALL_IN_ONE'>('ALL');
  const [nowTick, setNowTick] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ExamBrief[]>('/exams');
      setExams(data);
    } catch {
      setExams([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Cập nhật theo phút để nút “Làm bài” bật khi đến giờ mở đề (không cần F5). */
  useEffect(() => {
    const id = window.setInterval(() => setNowTick((x) => x + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    void nowTick;
    return exams
      .filter((e) => {
        if (qq && !e.title.toLowerCase().includes(qq)) return false;
        if (mode === 'TIMED' && (e.timeLimitMins == null || e.timeLimitMins <= 0)) return false;
        if (mode === 'UNTIMED' && e.timeLimitMins != null && e.timeLimitMins > 0) return false;
        if (view !== 'ALL' && e.displayMode !== view) return false;
        return true;
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'vi'));
  }, [exams, q, mode, view, nowTick]);

  return (
    <div>
      <PageHeader
        title="Đề luyện tập"
        subtitle="Chỉ hiển thị đề đã xuất bản và phù hợp đơn vị của bạn. Một số đề có khung giờ mở — ngoài khung giờ sẽ không bắt đầu được."
        crumbs={[{ label: 'Ôn luyện', href: '/learn' }, { label: 'Danh sách đề' }]}
      />

      <Card
        title={
          <Space>
            <BookOutlined /> <span>Đề có sẵn</span>
          </Space>
        }
        style={{ borderRadius: 14 }}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Input.Search
              allowClear
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên đề…"
              style={{ minWidth: 260, flex: 1 }}
            />
            <Space wrap>
              <Segmented
                value={mode}
                onChange={(v) => setMode(v as typeof mode)}
                options={[
                  { label: 'Tất cả', value: 'ALL' },
                  { label: 'Có thời gian', value: 'TIMED' },
                  { label: 'Không giới hạn', value: 'UNTIMED' },
                ]}
              />
              <Segmented
                value={view}
                onChange={(v) => setView(v as typeof view)}
                options={[
                  { label: 'Mọi chế độ', value: 'ALL' },
                  { label: 'Từng câu', value: 'ONE_BY_ONE' },
                  { label: '1 trang', value: 'ALL_IN_ONE' },
                ]}
              />
            </Space>
          </Space>

          {filtered.length === 0 && !loading ? (
            <Empty description="Chưa có đề phù hợp bộ lọc" />
          ) : (
            <List
              loading={loading}
              itemLayout="vertical"
              dataSource={filtered}
              renderItem={(e) => {
                const win = formatExamAvailability(e.availableFrom, e.availableUntil);
                const startDisabled = !win.canStart;
                const deptText = formatExamDepartments(e.examDepartments);
                const maxAttempts = e.maxAttemptsPerUser;

                return (
                  <List.Item
                    key={e.id}
                    style={{
                      border: '1px solid rgba(5, 5, 5, 0.06)',
                      borderRadius: 14,
                      padding: 16,
                      marginBottom: 12,
                    }}
                    extra={
                      startDisabled ? (
                        <Tooltip title={win.detail}>
                          <Button type="primary" icon={<PlayCircleOutlined />} disabled>
                            Làm bài
                          </Button>
                        </Tooltip>
                      ) : (
                        <Link href={`/learn/attempt/start?examId=${e.id}`}>
                          <Button type="primary" icon={<PlayCircleOutlined />}>
                            Làm bài
                          </Button>
                        </Link>
                      )
                    }
                  >
                    <List.Item.Meta
                      title={<Typography.Text strong>{e.title}</Typography.Text>}
                      description={
                        <Space direction="vertical" size={6} style={{ marginTop: 6 }}>
                          <Space wrap>
                            {e.timeLimitMins != null && e.timeLimitMins > 0 ? (
                              <Tag>{e.timeLimitMins} phút</Tag>
                            ) : (
                              <Tag color="default">Không giới hạn thời gian làm</Tag>
                            )}
                            <Tag color="blue">{DISPLAY_MODE_LABELS[e.displayMode] ?? e.displayMode}</Tag>
                            {maxAttempts != null && maxAttempts > 0 ? (
                              <Tag color="purple">Tối đa {maxAttempts} lượt / người</Tag>
                            ) : (
                              <Tag color="default">Không giới hạn số lượt</Tag>
                            )}
                            {startDisabled ? (
                              <Tag color="red">{win.shortLabel}</Tag>
                            ) : win.detail ? (
                              <Tag color="cyan">{win.detail}</Tag>
                            ) : null}
                          </Space>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            <strong>Đơn vị:</strong> {deptText}
                          </Typography.Text>
                        </Space>
                      }
                    />
                  </List.Item>
                );
              }}
            />
          )}
        </Space>
      </Card>
    </div>
  );
}
