'use client';

import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FileDoneOutlined,
  FireOutlined,
  HistoryOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { Button, Card, Col, Empty, Grid, Input, List, Progress, Row, Segmented, Select, Space, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { attemptStatusLabel } from '@/lib/learn-exam';
import { PageHero, PageShell } from '@/components/learn/shell';

type Row = {
  id: string;
  status: string;
  startTime: string;
  endTime: string | null;
  totalScore: string | null;
  exam: { title: string };
  departmentAtAttempt?: { id: string; name: string } | null;
};

function fmtTime(s: string | null | undefined): string {
  if (!s) return '—';
  // API trả ISO string, hiển thị nhanh theo locale
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s);
  return d.toLocaleString('vi-VN');
}

function durationMins(start: string, end: string | null): string {
  if (!start || !end) return '—';
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return '—';
  const mins = Math.round((b - a) / 60000);
  return `${mins} phút`;
}

function statusColor(s: string): string | undefined {
  if (s === 'COMPLETED') return 'green';
  if (s === 'IN_PROGRESS') return 'blue';
  if (s === 'PENDING_GRADING') return 'gold';
  if (s === 'EXPIRED') return 'default';
  return undefined;
}

function statusDot(s: string): string {
  if (s === 'COMPLETED') return '#10b981';
  if (s === 'IN_PROGRESS') return '#2eabe2';
  if (s === 'PENDING_GRADING') return '#f59e0b';
  if (s === 'EXPIRED') return 'rgba(0,0,0,0.45)';
  return 'rgba(0,0,0,0.35)';
}

function scorePercent(totalScore: string | null): number | null {
  if (totalScore == null) return null;
  const n = Number(totalScore);
  if (!Number.isFinite(n)) return null;
  // Heuristic: nếu API trả theo thang 0..10 thì quy đổi %, nếu đã là % (0..100) thì giữ nguyên.
  if (n <= 10) return Math.max(0, Math.min(100, Math.round(n * 10)));
  return Math.max(0, Math.min(100, Math.round(n)));
}

function statCardStyle(accent: string) {
  return {
    borderRadius: 16,
    boxShadow: '0 12px 34px rgba(0,0,0,0.06)',
    border: `1px solid ${accent}`,
    background: `linear-gradient(135deg, ${accent}, rgba(255,255,255,0.98))`,
    overflow: 'hidden' as const,
  };
}

function statAccentBar(color: string) {
  return {
    position: 'absolute' as const,
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
    background: color,
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    opacity: 0.95,
  };
}

export default function HistoryPage() {
  const router = useRouter();
  const screens = Grid.useBreakpoint();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'ALL' | Row['status']>('ALL');

  useEffect(() => {
    apiFetch<Row[]>('/attempts/me')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return [...rows]
      .filter((r) => {
        if (status !== 'ALL' && r.status !== status) return false;
        if (qq && !r.exam.title.toLowerCase().includes(qq) && !r.id.toLowerCase().includes(qq)) return false;
        return true;
      })
      .sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
  }, [rows, q, status]);

  const stats = useMemo(() => {
    const total = rows.length;
    const inProgress = rows.filter((r) => r.status === 'IN_PROGRESS').length;
    const completed = rows.filter((r) => r.status === 'COMPLETED').length;
    const pending = rows.filter((r) => r.status === 'PENDING_GRADING').length;
    const expired = rows.filter((r) => r.status === 'EXPIRED').length;
    return { total, inProgress, completed, pending, expired };
  }, [rows]);

  const hasFilters = Boolean(q.trim()) || status !== 'ALL';

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn', label: 'Trang chủ' }}
        icon={<HistoryOutlined />}
        eyebrow="LỊCH SỬ"
        title="Lịch sử luyện tập"
        subtitle="Các lượt thi đã tạo. Mở xem để xem đáp án đã nộp / điểm / nhận xét."
      />

      <Space direction="vertical" style={{ width: '100%' }} size={14}>
        <Row gutter={[12, 12]}>
          <Col xs={12} sm={8} md={4}>
            <Card
              variant="borderless"
              style={{
                position: 'relative',
                ...statCardStyle('rgba(29,143,207,0.16)'),
              }}
              styles={{ body: { padding: 14 } }}
            >
              <div style={statAccentBar('#1d8fcf')} />
              <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                <Space direction="vertical" size={2}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Tổng lượt
                  </Typography.Text>
                  <Typography.Title level={3} style={{ margin: '4px 0 0 0' }}>
                    {stats.total}
                  </Typography.Title>
                </Space>
                <HistoryOutlined style={{ fontSize: 22, color: '#1d8fcf', opacity: 0.9 }} />
              </Space>
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              variant="borderless"
              style={{
                position: 'relative',
                ...statCardStyle('rgba(46,171,226,0.14)'),
              }}
              styles={{ body: { padding: 14 } }}
            >
              <div style={statAccentBar('#2eabe2')} />
              <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                <Space direction="vertical" size={2}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Đang làm
                  </Typography.Text>
                  <Typography.Title level={3} style={{ margin: '4px 0 0 0' }}>
                    {stats.inProgress}
                  </Typography.Title>
                </Space>
                <FireOutlined style={{ fontSize: 22, color: '#2eabe2', opacity: 0.9 }} />
              </Space>
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              variant="borderless"
              style={{
                position: 'relative',
                ...statCardStyle('rgba(16,185,129,0.14)'),
              }}
              styles={{ body: { padding: 14 } }}
            >
              <div style={statAccentBar('#10b981')} />
              <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                <Space direction="vertical" size={2}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Hoàn thành
                  </Typography.Text>
                  <Typography.Title level={3} style={{ margin: '4px 0 0 0' }}>
                    {stats.completed}
                  </Typography.Title>
                </Space>
                <CheckCircleOutlined style={{ fontSize: 22, color: '#10b981', opacity: 0.9 }} />
              </Space>
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              variant="borderless"
              style={{
                position: 'relative',
                ...statCardStyle('rgba(245,158,11,0.14)'),
              }}
              styles={{ body: { padding: 14 } }}
            >
              <div style={statAccentBar('#f59e0b')} />
              <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                <Space direction="vertical" size={2}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Chờ chấm
                  </Typography.Text>
                  <Typography.Title level={3} style={{ margin: '4px 0 0 0' }}>
                    {stats.pending}
                  </Typography.Title>
                </Space>
                <FileDoneOutlined style={{ fontSize: 22, color: '#f59e0b', opacity: 0.9 }} />
              </Space>
            </Card>
          </Col>
          <Col xs={12} sm={8} md={4}>
            <Card
              variant="borderless"
              style={{
                position: 'relative',
                ...statCardStyle('rgba(0,0,0,0.08)'),
              }}
              styles={{ body: { padding: 14 } }}
            >
              <div style={statAccentBar('rgba(0,0,0,0.35)')} />
              <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                <Space direction="vertical" size={2}>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Hết giờ
                  </Typography.Text>
                  <Typography.Title level={3} style={{ margin: '4px 0 0 0' }}>
                    {stats.expired}
                  </Typography.Title>
                </Space>
                <ClockCircleOutlined style={{ fontSize: 22, color: 'rgba(0,0,0,0.6)', opacity: 0.9 }} />
              </Space>
            </Card>
          </Col>
        </Row>

        <Card style={{ borderRadius: 18 }} styles={{ body: { padding: screens.md ? 18 : 14 } }}>
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Space
            wrap
            size={10}
            style={{
              width: '100%',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
            }}
          >
            <Space wrap size={10} style={{ flex: 1, minWidth: screens.md ? 520 : 260 }}>
              <Input.Search
                allowClear
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Tìm theo tên đề hoặc mã lượt…"
                style={{ minWidth: screens.md ? 360 : 220, flex: 1 }}
              />

              {hasFilters ? (
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => {
                    setQ('');
                    setStatus('ALL');
                  }}
                >
                  Reset lọc
                </Button>
              ) : null}
            </Space>

            {screens.md ? (
              <Segmented
                value={status}
                onChange={(v) => setStatus(v as typeof status)}
                options={[
                  { label: 'Tất cả', value: 'ALL' },
                  { label: 'Đang làm', value: 'IN_PROGRESS' },
                  { label: 'Hoàn thành', value: 'COMPLETED' },
                  { label: 'Chờ chấm', value: 'PENDING_GRADING' },
                  { label: 'Hết giờ', value: 'EXPIRED' },
                ]}
              />
            ) : (
              <Select
                value={status}
                onChange={(v) => setStatus(v as typeof status)}
                style={{ width: 160 }}
                options={[
                  { label: 'Tất cả', value: 'ALL' },
                  { label: 'Đang làm', value: 'IN_PROGRESS' },
                  { label: 'Hoàn thành', value: 'COMPLETED' },
                  { label: 'Chờ chấm', value: 'PENDING_GRADING' },
                  { label: 'Hết giờ', value: 'EXPIRED' },
                ]}
              />
            )}
          </Space>

          <Space
            wrap
            size={8}
            style={{
              width: '100%',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: -6,
            }}
          >
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Đang hiển thị <strong>{filtered.length}</strong> / {rows.length} lượt
            </Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Mẹo: bấm vào card để xem chi tiết
            </Typography.Text>
          </Space>

          {!loading && filtered.length === 0 ? (
            <Empty
              description="Chưa có lượt thi phù hợp bộ lọc"
              styles={{ image: { height: 70 } }}
            />
          ) : (
            <List<Row>
              loading={loading}
              dataSource={filtered}
              pagination={{ pageSize: 10, showSizeChanger: false }}
              grid={
                screens.lg
                  ? { gutter: 12, column: 2 }
                  : screens.md
                    ? { gutter: 12, column: 2 }
                    : { gutter: 12, column: 1 }
              }
              renderItem={(r) => (
                <List.Item style={{ paddingInline: 0 }}>
                  <Card
                    hoverable
                    style={{
                      position: 'relative',
                      width: '100%',
                      borderRadius: 16,
                      border: '1px solid rgba(0,0,0,0.06)',
                      boxShadow: '0 10px 28px rgba(0,0,0,0.06)',
                      background: 'linear-gradient(180deg, rgba(255,255,255,0.92), rgba(255,255,255,1))',
                    }}
                    styles={{ body: { padding: screens.md ? 16 : 14 } }}
                    onClick={() => {
                      router.push(`/learn/history/${r.id}`);
                    }}
                  >
                    <Space direction="vertical" size={10} style={{ width: '100%' }}>
                      <Space align="start" style={{ width: '100%', justifyContent: 'space-between' }}>
                        <Space direction="vertical" size={2} style={{ minWidth: 0, flex: 1 }}>
                          <Typography.Text strong style={{ fontSize: 15 }}>
                            {r.exam.title}
                          </Typography.Text>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            Mã lượt: {r.id}
                          </Typography.Text>
                        </Space>

                        <Space size={8} wrap style={{ justifyContent: 'flex-end' }}>
                          <Tag color={statusColor(r.status)} style={{ marginInlineEnd: 0, borderRadius: 999 }}>
                            <span
                              style={{
                                display: 'inline-block',
                                width: 8,
                                height: 8,
                                borderRadius: 99,
                                background: statusDot(r.status),
                                marginRight: 6,
                                boxShadow: '0 0 0 3px rgba(255,255,255,0.6)',
                              }}
                            />
                            {attemptStatusLabel(r.status)}
                          </Tag>
                          {r.totalScore != null ? (
                            <Tag color="green" style={{ marginInlineEnd: 0, borderRadius: 999 }}>
                              Điểm: {r.totalScore}
                            </Tag>
                          ) : (
                            <Tag style={{ marginInlineEnd: 0, borderRadius: 999 }}>Chưa có điểm</Tag>
                          )}
                        </Space>
                      </Space>

                      {(() => {
                        const p = scorePercent(r.totalScore);
                        if (p == null) return null;
                        return (
                          <Progress
                            percent={p}
                            size="small"
                            showInfo={false}
                            strokeColor={p >= 80 ? '#10b981' : p >= 50 ? '#2eabe2' : '#f59e0b'}
                            style={{ margin: '2px 0 0 0' }}
                          />
                        );
                      })()}

                      <Space
                        wrap
                        size={[14, 6]}
                        style={{ width: '100%', color: 'rgba(0,0,0,0.65)' }}
                      >
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Bắt đầu: {fmtTime(r.startTime)}
                        </Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Kết thúc: {fmtTime(r.endTime)}
                        </Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Thời lượng: {durationMins(r.startTime, r.endTime)}
                        </Typography.Text>
                        {r.departmentAtAttempt?.name ? (
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            Đơn vị: {r.departmentAtAttempt.name}
                          </Typography.Text>
                        ) : null}
                      </Space>

                      <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
                        <Link href={`/learn/history/${r.id}`}>
                          <Button type="primary">Xem chi tiết</Button>
                        </Link>
                      </Space>
                    </Space>
                  </Card>
                </List.Item>
              )}
            />
          )}
        </Space>
      </Card>
      </Space>
    </PageShell>
  );
}
