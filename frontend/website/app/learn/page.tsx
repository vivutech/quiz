'use client';

import { BookOutlined, ClockCircleOutlined, PlayCircleOutlined, TeamOutlined } from '@ant-design/icons';
import { Button, Card, Col, Empty, Grid, Input, List, Row, Segmented, Space, Tag, Tooltip, Typography } from 'antd';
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

function fmtTime(s: string | null | undefined): string | null {
  if (!s) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('vi-VN');
}

function chipStyle(bg: string, color?: string) {
  return {
    border: '1px solid rgba(0,0,0,0.06)',
    background: bg,
    color,
    borderRadius: 999,
    paddingInline: 10,
    paddingBlock: 4,
    fontSize: 12,
    lineHeight: '18px',
    whiteSpace: 'nowrap' as const,
  } as const;
}

export default function LearnHomePage() {
  const screens = Grid.useBreakpoint();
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

      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        <Col xs={24} md={16}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              border: '1px solid rgba(29,143,207,0.14)',
              boxShadow: '0 12px 34px rgba(29,143,207,0.08)',
              background: 'linear-gradient(135deg, rgba(29,143,207,0.10), rgba(255,255,255,0.98))',
            }}
            styles={{ body: { padding: screens.md ? 16 : 14 } }}
          >
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Tìm nhanh
            </Typography.Text>
            <Input.Search
              allowClear
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm theo tên đề…"
              style={{ marginTop: 8 }}
            />
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 10, fontSize: 12 }}>
              Đang hiển thị <strong>{filtered.length}</strong> / {exams.length} đề
            </Typography.Text>
          </Card>
        </Col>
        <Col xs={24} md={8}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              border: '1px solid rgba(0,0,0,0.08)',
              boxShadow: '0 12px 34px rgba(0,0,0,0.06)',
              background: 'linear-gradient(135deg, rgba(0,0,0,0.04), rgba(255,255,255,0.98))',
            }}
            styles={{ body: { padding: screens.md ? 16 : 14 } }}
          >
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Bộ lọc
            </Typography.Text>
            <Space direction="vertical" size={10} style={{ width: '100%', marginTop: 8 }}>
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
          </Card>
        </Col>
      </Row>

      <Card
        title={
          <Space>
            <BookOutlined /> <span>Đề có sẵn</span>
          </Space>
        }
        style={{
          borderRadius: 18,
          border: '1px solid rgba(0,0,0,0.06)',
          boxShadow: '0 12px 34px rgba(0,0,0,0.05)',
        }}
        styles={{ body: { padding: screens.md ? 18 : 14 } }}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          {filtered.length === 0 && !loading ? (
            <Empty description="Chưa có đề phù hợp bộ lọc" />
          ) : (
            <List
              loading={loading}
              dataSource={filtered}
              grid={
                screens.md
                  ? { gutter: 12, column: 2 }
                  : { gutter: 12, column: 1 }
              }
              renderItem={(e) => {
                const win = formatExamAvailability(e.availableFrom, e.availableUntil);
                const startDisabled = !win.canStart;
                const deptText = formatExamDepartments(e.examDepartments);
                const maxAttempts = e.maxAttemptsPerUser;
                const isTimed = e.timeLimitMins != null && e.timeLimitMins > 0;
                const modeLabel = DISPLAY_MODE_LABELS[e.displayMode] ?? e.displayMode;
                const availLabel = startDisabled ? win.shortLabel : (win.detail || '');
                const fromText = fmtTime(e.availableFrom);
                const untilText = fmtTime(e.availableUntil);
                const windowRangeText =
                  fromText || untilText
                    ? `${fromText ? `Mở: ${fromText}` : ''}${fromText && untilText ? ' · ' : ''}${untilText ? `Đóng: ${untilText}` : ''}`
                    : null;

                return (
                  <List.Item
                    key={e.id}
                  >
                    <Card
                      hoverable
                      style={{
                        borderRadius: 18,
                        border: '1px solid rgba(0,0,0,0.06)',
                        boxShadow: '0 14px 40px rgba(0,0,0,0.06)',
                        background:
                          startDisabled
                            ? 'linear-gradient(135deg, rgba(244,63,94,0.06), rgba(255,255,255,0.98))'
                            : 'linear-gradient(135deg, rgba(29,143,207,0.08), rgba(255,255,255,0.98))',
                        overflow: 'hidden',
                      }}
                      styles={{ body: { padding: screens.md ? 16 : 14 } }}
                    >
                      <Space direction="vertical" size={12} style={{ width: '100%' }}>
                        <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                          <Space direction="vertical" size={6} style={{ minWidth: 0, flex: 1 }}>
                            <Typography.Text strong style={{ fontSize: 15 }}>
                              {e.title}
                            </Typography.Text>
                            <Space wrap size={8}>
                              <Tag
                                color={startDisabled ? 'red' : 'blue'}
                                style={{ margin: 0, borderRadius: 999, paddingInline: 10 }}
                              >
                                {startDisabled ? availLabel || 'Ngoài giờ' : 'Sẵn sàng'}
                              </Tag>
                              {windowRangeText ? (
                                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                  {windowRangeText}
                                </Typography.Text>
                              ) : availLabel ? (
                                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                  {availLabel}
                                </Typography.Text>
                              ) : (
                                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                  Luôn mở
                                </Typography.Text>
                              )}
                            </Space>
                          </Space>

                          {startDisabled ? (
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
                          )}
                        </Space>

                        <Space wrap size={[8, 8]} style={{ rowGap: 8 }}>
                          <span
                            style={chipStyle(
                              isTimed ? 'rgba(46,171,226,0.10)' : 'rgba(0,0,0,0.03)',
                              isTimed ? '#1d8fcf' : 'rgba(0,0,0,0.72)',
                            )}
                          >
                            <ClockCircleOutlined /> {isTimed ? `${e.timeLimitMins} phút` : 'Không giới hạn thời gian'}
                          </span>
                          <span style={chipStyle('rgba(29,143,207,0.10)', '#1d8fcf')}>{modeLabel}</span>
                          {maxAttempts != null && maxAttempts > 0 ? (
                            <span style={chipStyle('rgba(124,58,237,0.10)', '#7c3aed')}>{`Tối đa ${maxAttempts} lượt`}</span>
                          ) : null}
                        </Space>

                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          <TeamOutlined /> <strong>Đơn vị:</strong> {deptText}
                        </Typography.Text>
                      </Space>
                    </Card>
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
