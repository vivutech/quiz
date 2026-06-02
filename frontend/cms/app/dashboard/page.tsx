'use client';

import Link from 'next/link';
import {
  AlertOutlined,
  BookOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  HomeOutlined,
  LoadingOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  TeamOutlined,
  TrophyOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { App, Badge, Button, Card, Col, Progress, Row, Space, Statistic, Tag, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

type DonutSeg = { key: string; label: string; value: number; color: string };
type DayCountRow = { day: string; count: number };

type AnswerStats = {
  usageCount: number;
  gradedCount: number;
  correctCount: number;
  wrongCount: number;
  pendingCount: number;
  correctRateGraded: number | null;
  correctRateAll: number | null;
  wrongRateAll: number | null;
  pendingRateAll: number | null;
};

type DashboardSummary = {
  generatedAt: string;
  windowDays: number;
  counts: {
    categories: number;
    topics: number;
    questions: number;
    examsTotal: number;
    examsPublished: number;
    attemptsTotal: number;
    attempts30dTotal: number;
    pendingGradingCount: number;
  };
  exams: { byStatus: Record<string, number> };
  attempts: {
    byStatus: Record<string, number>;
    perDay: DayCountRow[];
    topExams: { examId: string; title: string; status: string | null; attempts: number }[];
  };
  students: {
    total: number;
    attempted: number;
    notAttempted: number;
    attemptedRate: number | null;
  };
  grading: {
    pendingCount: number;
    pendingGt24h: number;
    pendingGt72h: number;
  };
  answers: {
    overall: AnswerStats;
    byDifficulty: Record<'EASY' | 'MEDIUM' | 'HARD', AnswerStats>;
  };
};

// ─── Colour palette ───────────────────────────────────────────────────────────

const C = {
  blue: 'rgba(29,143,207,0.95)',
  blueSoft: 'rgba(46,171,226,0.85)',
  green: 'rgba(82,196,26,0.92)',
  red: 'rgba(245,34,45,0.90)',
  orange: 'rgba(250,140,22,0.85)',
  gold: 'rgba(250,173,20,0.92)',
  muted: 'rgba(0,0,0,0.35)',
  border: 'rgba(0,0,0,0.06)',
};

// ─── DonutChart ───────────────────────────────────────────────────────────────

function DonutChart({
  segments,
  size = 180,
  strokeWidth = 16,
  centerLabel,
}: {
  segments: DonutSeg[];
  size?: number;
  strokeWidth?: number;
  centerLabel?: { title: string; value: string };
}) {
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const total = Math.max(0, segments.reduce((s, x) => s + Math.max(0, x.value), 0));
  const parts = segments.reduce<{ seg: DonutSeg; len: number; offset: number }[]>((acc, seg) => {
    const v = Math.max(0, seg.value);
    const len = total ? (v / total) * c : 0;
    const prevOffset = acc.length ? acc[acc.length - 1].offset + acc[acc.length - 1].len : 0;
    return [...acc, { seg, len, offset: prevOffset }];
  }, []);

  return (
    <div style={{ display: 'grid', placeItems: 'center' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ display: 'block' }}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(0,0,0,0.06)" strokeWidth={strokeWidth} />
          {parts.map((p) => (
            <circle
              key={p.seg.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={p.seg.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${p.len} ${c - p.len}`}
              strokeDashoffset={-p.offset}
            />
          ))}
        </g>
        {centerLabel && (
          <g>
            <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle" style={{ fontSize: 11, fill: 'rgba(0,0,0,0.45)' }}>
              {centerLabel.title}
            </text>
            <text x="50%" y="59%" textAnchor="middle" dominantBaseline="middle" style={{ fontSize: 20, fontWeight: 800, fill: 'rgba(0,0,0,0.88)' }}>
              {centerLabel.value}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

// ─── LineChart ────────────────────────────────────────────────────────────────

function LineChart({ rows, height = 140 }: { rows: DayCountRow[]; height?: number }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState<{ left: number; top: number; day: string; count: number } | null>(null);

  const data = rows.slice().sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const w = 560; const h = height; const pad = 14;
  const axisPadLeft = 28; const axisPadBottom = 22;
  const plotLeft = axisPadLeft; const plotRight = w - pad;
  const plotTop = pad; const plotBottom = h - axisPadBottom;
  const plotW = plotRight - plotLeft; const plotH = plotBottom - plotTop;
  const max = Math.max(1, ...data.map((x) => x.count));

  const points = data.map((d, i) => ({
    x: plotLeft + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW),
    y: plotTop + (1 - d.count / max) * plotH,
    count: d.count,
    day: d.day,
  }));

  const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
  const areaD = points.length
    ? `${pathD} L ${points[points.length - 1].x.toFixed(2)} ${plotBottom} L ${points[0].x.toFixed(2)} ${plotBottom} Z`
    : '';

  const tickVals = [max, Math.round(max * 0.5), 0].filter((v, i, a) => a.indexOf(v) === i);
  const fmt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

  return (
    <div style={{ overflowX: 'auto', position: 'relative' }} onMouseLeave={() => { setHoverIdx(null); setTooltip(null); }}>
      {tooltip && (
        <div style={{
          position: 'absolute', left: tooltip.left, top: tooltip.top,
          transform: 'translate(-50%, -120%)',
          background: '#fff', border: '1px solid rgba(0,0,0,0.10)',
          borderRadius: 8, padding: '6px 10px',
          boxShadow: '0 8px 24px rgba(0,0,0,0.10)', pointerEvents: 'none', whiteSpace: 'nowrap',
        }}>
          <div style={{ fontWeight: 700, fontSize: 12 }}>{fmt(tooltip.day)}</div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.55)' }}>
            Lượt thi: <strong style={{ color: C.blue }}>{tooltip.count}</strong>
          </div>
        </div>
      )}
      <svg
        width={Math.max(w, 360)} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}
        onMouseMove={(ev) => {
          if (!points.length) return;
          const r = ev.currentTarget.getBoundingClientRect();
          const x = ((ev.clientX - r.left) / r.width) * w;
          let best = 0; let bestDx = Infinity;
          for (let i = 0; i < points.length; i++) {
            const dx = Math.abs(points[i].x - x);
            if (dx < bestDx) { bestDx = dx; best = i; }
          }
          const p = points[best];
          setHoverIdx(best);
          setTooltip({ left: (p.x / w) * r.width, top: (p.y / h) * r.height, day: p.day, count: p.count });
        }}
      >
        <defs>
          <linearGradient id="cmsLineGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={C.blue} />
            <stop offset="100%" stopColor={C.blueSoft} />
          </linearGradient>
          <linearGradient id="cmsAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(29,143,207,0.18)" />
            <stop offset="100%" stopColor="rgba(29,143,207,0.01)" />
          </linearGradient>
        </defs>

        {tickVals.map((v) => {
          const y = plotTop + (1 - v / max) * plotH;
          return (
            <g key={v}>
              <line x1={plotLeft} y1={y} x2={plotRight} y2={y} stroke="rgba(0,0,0,0.05)" />
              <text x={plotLeft - 6} y={y} textAnchor="end" dominantBaseline="middle" style={{ fontSize: 10, fill: 'rgba(0,0,0,0.40)' }}>{v}</text>
            </g>
          );
        })}
        <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} stroke="rgba(0,0,0,0.08)" />

        {points.length >= 2 && (
          <>
            <text x={points[0].x} y={h - 5} textAnchor="start" style={{ fontSize: 10, fill: 'rgba(0,0,0,0.40)' }}>{fmt(points[0].day)}</text>
            <text x={points[Math.floor(points.length / 2)].x} y={h - 5} textAnchor="middle" style={{ fontSize: 10, fill: 'rgba(0,0,0,0.40)' }}>{fmt(points[Math.floor(points.length / 2)].day)}</text>
            <text x={points[points.length - 1].x} y={h - 5} textAnchor="end" style={{ fontSize: 10, fill: 'rgba(0,0,0,0.40)' }}>{fmt(points[points.length - 1].day)}</text>
          </>
        )}

        {areaD && <path d={areaD} fill="url(#cmsAreaGrad)" />}
        <path d={pathD} fill="none" stroke="url(#cmsLineGrad)" strokeWidth={2.5} />

        {hoverIdx != null && points[hoverIdx] && (
          <>
            <line x1={points[hoverIdx].x} y1={plotTop} x2={points[hoverIdx].x} y2={plotBottom} stroke="rgba(0,0,0,0.10)" strokeDasharray="4 3" />
            <circle cx={points[hoverIdx].x} cy={points[hoverIdx].y} r={10} fill="rgba(29,143,207,0.12)" />
            <circle cx={points[hoverIdx].x} cy={points[hoverIdx].y} r={5} fill={C.blue} />
          </>
        )}
        {points.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r={3} fill={C.blue} opacity={hoverIdx == null || hoverIdx === i ? 1 : 0.3} />
        ))}
      </svg>
    </div>
  );
}

// ─── BarRows ──────────────────────────────────────────────────────────────────

function BarRows({ rows }: { rows: { key: string; label: string; value: number; sub?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Space direction="vertical" size={10} style={{ width: '100%' }}>
      {rows.map((r, i) => (
        <div key={r.key}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{
                width: 20, height: 20, borderRadius: 4, flexShrink: 0,
                background: i === 0 ? C.blue : i === 1 ? C.blueSoft : 'rgba(0,0,0,0.12)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: i < 2 ? '#fff' : 'rgba(0,0,0,0.45)', fontSize: 10, fontWeight: 700,
              }}>
                {i + 1}
              </span>
              <Typography.Text ellipsis style={{ flex: 1 }}>{r.label}</Typography.Text>
            </div>
            <Typography.Text strong style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums', color: C.blue }}>
              {r.value} {r.sub}
            </Typography.Text>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: 'rgba(0,0,0,0.06)' }}>
            <div style={{
              width: `${Math.round((r.value / max) * 100)}%`, height: '100%', borderRadius: 99,
              background: `linear-gradient(90deg, ${C.blue}, ${C.blueSoft})`,
              transition: 'width 0.4s ease',
            }} />
          </div>
        </div>
      ))}
    </Space>
  );
}

// ─── DonutLegend ──────────────────────────────────────────────────────────────

function DonutLegend({ segments }: { segments: DonutSeg[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  return (
    <Space direction="vertical" size={8} style={{ width: '100%' }}>
      {segments.map((s) => (
        <div key={s.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <Space size={8}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color, display: 'inline-block', flexShrink: 0 }} />
            <Typography.Text style={{ fontSize: 13 }}>{s.label}</Typography.Text>
          </Space>
          <Space size={6}>
            <Typography.Text strong style={{ fontVariantNumeric: 'tabular-nums', fontSize: 13 }}>{s.value}</Typography.Text>
            {total > 0 && (
              <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                {Math.round((s.value / total) * 100)}%
              </Typography.Text>
            )}
          </Space>
        </div>
      ))}
    </Space>
  );
}

// ─── KpiCard ──────────────────────────────────────────────────────────────────

function KpiCard({
  title,
  value,
  sub,
  icon,
  accent,
  alert,
  loaded,
}: {
  title: string;
  value: number | string;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: string;
  alert?: boolean;
  loaded?: boolean;
}) {
  if (!loaded) {
    return <div className="cms-skeleton-kpi" />;
  }
  return (
    <Card
      variant="borderless"
      className={`cms-kpi-card${alert ? ' cms-alert-card' : ''}`}
      style={{
        borderRadius: 12,
        border: `1px solid ${alert ? 'rgba(245,34,45,0.20)' : C.border}`,
        background: alert ? 'rgba(255,241,240,0.5)' : '#fff',
        height: '100%',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        {icon && (
          <div style={{
            width: 44, height: 44, borderRadius: 10, flexShrink: 0,
            background: alert
              ? 'rgba(245,34,45,0.08)'
              : (accent ?? 'rgba(29,143,207,0.09)'),
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 20, color: alert ? C.red : (accent ? '#fff' : C.blue),
            transition: 'background 0.2s',
          }}>
            {icon}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', fontWeight: 500 }}>
            {title}
          </Typography.Text>
          <div
            className="cms-stat-value"
            style={{
              fontSize: 28, fontWeight: 800, lineHeight: 1.15, marginTop: 3,
              color: alert ? '#cf1322' : 'rgba(0,0,0,0.88)',
              fontVariantNumeric: 'tabular-nums',
              letterSpacing: '-0.02em',
            }}
          >
            {value ?? '—'}
          </div>
          {sub && <div style={{ marginTop: 6 }}>{sub}</div>}
        </div>
      </div>
    </Card>
  );
}

// ─── SectionTitle ─────────────────────────────────────────────────────────────

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div className="cms-section-title" style={{ marginBottom: 12, marginTop: 6 }}>
      <Typography.Text strong style={{ fontSize: 11, color: 'rgba(0,0,0,0.50)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
        {children}
      </Typography.Text>
    </div>
  );
}

// ─── SkeletonChart ────────────────────────────────────────────────────────────

function SkeletonChart({ height = 280 }: { height?: number }) {
  return (
    <div className="cms-skeleton-chart" style={{ height, borderRadius: 12 }} />
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { message } = App.useApp();
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setErr(null);
    try {
      const s = await apiFetch<DashboardSummary>('/dashboard/summary');
      setSummary(s);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Lỗi tải dữ liệu';
      setErr(msg);
      message.error(msg);
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => { load(); }, [load]);

  // Segments
  const examStatusSegments = useMemo<DonutSeg[]>(() => {
    const by = summary?.exams.byStatus ?? {};
    return [
      { key: 'PUBLISHED', label: 'Đã phát hành', value: by['PUBLISHED'] ?? 0, color: C.blue },
      { key: 'DRAFT', label: 'Bản nháp', value: by['DRAFT'] ?? 0, color: C.muted },
      { key: 'ARCHIVED', label: 'Lưu trữ', value: by['ARCHIVED'] ?? 0, color: C.orange },
    ].filter((x) => x.value > 0);
  }, [summary]);

  const attemptStatusSegments = useMemo<DonutSeg[]>(() => {
    const by = summary?.attempts.byStatus ?? {};
    return [
      { key: 'IN_PROGRESS', label: 'Đang làm', value: by['IN_PROGRESS'] ?? 0, color: C.blue },
      { key: 'SUBMITTED', label: 'Đã nộp', value: by['SUBMITTED'] ?? 0, color: C.muted },
      { key: 'PENDING_GRADING', label: 'Chờ chấm', value: by['PENDING_GRADING'] ?? 0, color: C.gold },
      { key: 'COMPLETED', label: 'Hoàn tất', value: by['COMPLETED'] ?? 0, color: C.green },
      { key: 'EXPIRED', label: 'Hết hạn', value: by['EXPIRED'] ?? 0, color: C.red },
    ].filter((x) => x.value > 0);
  }, [summary]);

  const overallAnswerSegments = useMemo<DonutSeg[]>(() => {
    const o = summary?.answers.overall;
    if (!o) return [];
    return [
      { key: 'CORRECT', label: 'Đúng', value: o.correctCount, color: C.green },
      { key: 'WRONG', label: 'Sai', value: o.wrongCount, color: C.red },
      { key: 'PENDING', label: 'Chờ chấm', value: o.pendingCount, color: C.gold },
    ].filter((x) => x.value > 0);
  }, [summary]);

  const s = summary;
  const pendingAlert = (s?.counts.pendingGradingCount ?? 0) > 0;
  const gt72hAlert = (s?.grading.pendingGt72h ?? 0) > 0;

  const generatedAt = s?.generatedAt
    ? new Date(s.generatedAt).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })
    : null;

  return (
    <DashboardListShell
      icon={<HomeOutlined />}
      title="Tổng quan"
      description="Báo cáo tổng quan hệ thống: nội dung, hoạt động thi, chấm điểm và chất lượng câu hỏi."
      headerExtra={
        <Space size={8}>
          {generatedAt && (
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Cập nhật: {generatedAt}
            </Typography.Text>
          )}
          <Button
            icon={loading ? <LoadingOutlined spin /> : <ReloadOutlined />}
            onClick={() => load()}
            loading={loading}
            disabled={loading}
          >
            Làm mới
          </Button>
        </Space>
      }
      wrapTableCard={false}
    >
      {err && (
        <Card style={{ marginBottom: 16, borderRadius: 12, border: '1px solid rgba(245,34,45,0.20)', background: 'rgba(255,241,240,0.6)' }}>
          <Space><WarningOutlined style={{ color: '#cf1322' }} /><Typography.Text type="danger">{err}</Typography.Text></Space>
        </Card>
      )}

      {/* ── Nội dung ngân hàng ── */}
      <SectionTitle>Nội dung ngân hàng</SectionTitle>
      <Row gutter={[14, 14]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={12} lg={6}>
          <KpiCard
            loaded={!!s}
            icon={<BookOutlined />}
            title="Danh mục"
            value={s?.counts.categories ?? '—'}
            sub={<Typography.Text type="secondary" style={{ fontSize: 12 }}>Phân loại môn học</Typography.Text>}
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <KpiCard
            loaded={!!s}
            icon={<BookOutlined />}
            title="Môn học"
            value={s?.counts.topics ?? '—'}
            sub={<Typography.Text type="secondary" style={{ fontSize: 12 }}>Nhóm câu hỏi</Typography.Text>}
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <KpiCard
            loaded={!!s}
            icon={<QuestionCircleOutlined />}
            title="Câu hỏi"
            value={s?.counts.questions ?? '—'}
            sub={<Typography.Text type="secondary" style={{ fontSize: 12 }}>Trong ngân hàng</Typography.Text>}
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <KpiCard
            loaded={!!s}
            icon={<TrophyOutlined />}
            title="Đề thi"
            value={s?.counts.examsTotal ?? '—'}
            sub={
              s ? (
                <Space size={4} wrap>
                  <Tag color="blue" style={{ marginRight: 0 }}>{s.counts.examsPublished} Published</Tag>
                  <Tag color="default" style={{ marginRight: 0 }}>{(s.exams.byStatus?.['DRAFT'] ?? 0)} Draft</Tag>
                  {(s.exams.byStatus?.['ARCHIVED'] ?? 0) > 0 && (
                    <Tag color="orange" style={{ marginRight: 0 }}>{s.exams.byStatus['ARCHIVED']} Archived</Tag>
                  )}
                </Space>
              ) : undefined
            }
          />
        </Col>
      </Row>

      {/* ── Hoạt động & vận hành ── */}
      <SectionTitle>Hoạt động &amp; vận hành</SectionTitle>
      <Row gutter={[14, 14]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={12} lg={6}>
          <KpiCard
            loaded={!!s}
            icon={<CheckCircleOutlined />}
            title="Tổng lượt thi"
            value={s?.counts.attemptsTotal ?? '—'}
            sub={<Typography.Text type="secondary" style={{ fontSize: 12 }}>Toàn thời gian</Typography.Text>}
            accent="rgba(82,196,26,0.15)"
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <KpiCard
            loaded={!!s}
            icon={<ClockCircleOutlined />}
            title="Lượt thi 30 ngày"
            value={s?.counts.attempts30dTotal ?? '—'}
            sub={<Typography.Text type="secondary" style={{ fontSize: 12 }}>Tháng gần nhất</Typography.Text>}
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <KpiCard
            loaded={!!s}
            icon={<TeamOutlined />}
            title="Học sinh"
            value={s?.students.total ?? '—'}
            sub={
              s ? (
                <div>
                  <Progress
                    percent={s.students.attemptedRate != null ? Math.round(s.students.attemptedRate * 100) : 0}
                    size="small"
                    strokeColor={C.blue}
                    style={{ marginBottom: 2 }}
                    format={(p) => <span style={{ fontSize: 11 }}>{p}%</span>}
                  />
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    {s.students.attempted} đã tham gia / {s.students.notAttempted} chưa thi
                  </Typography.Text>
                </div>
              ) : undefined
            }
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Link
            href="/dashboard/attempts?status=PENDING_GRADING"
            style={{ color: 'inherit', display: 'block', height: '100%' }}
            title="Xem mọi lượt chờ chấm trong Quản lý lượt thi"
          >
            <KpiCard
              loaded={!!s}
              icon={<AlertOutlined />}
              title="Bài chờ chấm"
              value={s?.counts.pendingGradingCount ?? '—'}
              alert={pendingAlert}
              sub={
                s ? (
                  <Space size={4} wrap>
                    {s.grading.pendingGt72h > 0 && (
                      <Tag color="red" style={{ marginRight: 0 }}>
                        <WarningOutlined /> &gt;72h: {s.grading.pendingGt72h}
                      </Tag>
                    )}
                    {s.grading.pendingGt24h > 0 && (
                      <Tag color="orange" style={{ marginRight: 0 }}>&gt;24h: {s.grading.pendingGt24h}</Tag>
                    )}
                    {s.grading.pendingCount === 0 && (
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>Không có bài chờ</Typography.Text>
                    )}
                  </Space>
                ) : undefined
              }
            />
          </Link>
        </Col>
      </Row>

      {/* ── Biểu đồ hoạt động + Trạng thái đề thi ── */}
      <Row gutter={[14, 14]} style={{ marginBottom: 14 }}>
        <Col xs={24} xl={16}>
          {!s ? <SkeletonChart height={240} /> : (
            <Card
              variant="borderless"
              className="cms-chart-card"
              title="Hoạt động thi (30 ngày gần nhất)"
              style={{ borderRadius: 12, border: `1px solid ${C.border}`, height: '100%' }}
            >
              <LineChart rows={s.attempts.perDay ?? []} height={155} />
              <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Badge color={C.blue} text={<Typography.Text type="secondary" style={{ fontSize: 12 }}>Tổng: {s.counts.attemptsTotal} lượt</Typography.Text>} />
                <Badge color={C.green} text={<Typography.Text type="secondary" style={{ fontSize: 12 }}>30 ngày: {s.counts.attempts30dTotal} lượt</Typography.Text>} />
              </div>
            </Card>
          )}
        </Col>
        <Col xs={24} xl={8}>
          {!s ? <SkeletonChart height={240} /> : (
            <Card
              variant="borderless"
              className="cms-chart-card"
              title="Trạng thái đề thi"
              style={{ borderRadius: 12, border: `1px solid ${C.border}`, height: '100%' }}
            >
              <Row gutter={[8, 8]} align="middle">
                <Col xs={24} sm={10} xl={24}>
                  <DonutChart
                    segments={examStatusSegments}
                    size={150}
                    strokeWidth={14}
                    centerLabel={{ title: 'Tổng', value: String(s.counts.examsTotal) }}
                  />
                </Col>
                <Col xs={24} sm={14} xl={24}>
                  <DonutLegend segments={examStatusSegments} />
                </Col>
              </Row>
            </Card>
          )}
        </Col>
      </Row>

      {/* ── Trạng thái lượt thi + Top đề ── */}
      <Row gutter={[14, 14]} style={{ marginBottom: 14 }}>
        <Col xs={24} lg={12}>
          {!s ? <SkeletonChart height={280} /> : (
            <Card
              variant="borderless"
              className="cms-chart-card"
              title="Lượt thi theo trạng thái"
              style={{ borderRadius: 12, border: `1px solid ${C.border}`, height: '100%' }}
            >
              <Row gutter={[12, 12]} align="middle">
                <Col xs={24} sm={10}>
                  <DonutChart
                    segments={attemptStatusSegments}
                    centerLabel={{ title: 'Tổng', value: String(s.counts.attemptsTotal) }}
                  />
                </Col>
                <Col xs={24} sm={14}>
                  <DonutLegend segments={attemptStatusSegments} />
                </Col>
              </Row>
            </Card>
          )}
        </Col>
        <Col xs={24} lg={12}>
          {!s ? <SkeletonChart height={280} /> : (
            <Card
              variant="borderless"
              className="cms-chart-card"
              title="Top đề được thi nhiều nhất"
              style={{ borderRadius: 12, border: `1px solid ${C.border}`, height: '100%' }}
            >
              {s.attempts.topExams?.length ? (
                <BarRows
                  rows={s.attempts.topExams.map((x) => ({
                    key: x.examId,
                    label: x.title,
                    value: x.attempts,
                    sub: 'lượt',
                  }))}
                />
              ) : (
                <div style={{ textAlign: 'center', padding: '32px 0', color: 'rgba(0,0,0,0.35)' }}>
                  <TrophyOutlined style={{ fontSize: 32, marginBottom: 8, display: 'block' }} />
                  <Typography.Text type="secondary">Chưa có dữ liệu lượt thi</Typography.Text>
                </div>
              )}
            </Card>
          )}
        </Col>
      </Row>

      {/* ── Tình hình chấm điểm ── */}
      <SectionTitle>Tình hình chấm điểm</SectionTitle>
      <Row gutter={[14, 14]} style={{ marginBottom: 20 }}>
        <Col xs={24} sm={8}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 12,
              border: `1px solid ${C.border}`,
              textAlign: 'center',
            }}
          >
            <Statistic
              title="Tổng chờ chấm"
              value={s?.grading.pendingCount ?? '—'}
              valueStyle={{ color: pendingAlert ? '#cf1322' : 'rgba(0,0,0,0.88)' }}
              prefix={pendingAlert ? <AlertOutlined /> : undefined}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 12,
              border: `1px solid ${(s?.grading.pendingGt24h ?? 0) > 0 ? 'rgba(250,140,22,0.30)' : C.border}`,
              background: (s?.grading.pendingGt24h ?? 0) > 0 ? 'rgba(255,247,230,0.6)' : undefined,
              textAlign: 'center',
            }}
          >
            <Statistic
              title="Chờ chấm > 24 giờ"
              value={s?.grading.pendingGt24h ?? '—'}
              valueStyle={{ color: (s?.grading.pendingGt24h ?? 0) > 0 ? '#d46b08' : 'rgba(0,0,0,0.88)' }}
              prefix={(s?.grading.pendingGt24h ?? 0) > 0 ? <ClockCircleOutlined /> : undefined}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 12,
              border: `1px solid ${gt72hAlert ? 'rgba(245,34,45,0.25)' : C.border}`,
              background: gt72hAlert ? 'rgba(255,241,240,0.6)' : undefined,
              textAlign: 'center',
            }}
          >
            <Statistic
              title="Chờ chấm > 72 giờ"
              value={s?.grading.pendingGt72h ?? '—'}
              valueStyle={{ color: gt72hAlert ? '#cf1322' : 'rgba(0,0,0,0.88)' }}
              prefix={gt72hAlert ? <WarningOutlined /> : undefined}
            />
          </Card>
        </Col>
      </Row>

      {/* ── Chất lượng câu hỏi ── */}
      <SectionTitle>Chất lượng &amp; hiệu quả làm bài</SectionTitle>
      <Row gutter={[14, 14]} style={{ marginBottom: 14 }}>
        {/* Overall */}
        <Col xs={24} lg={10}>
          <Card
            variant="borderless"
            title="Tổng quan hiệu quả làm bài"
            style={{ borderRadius: 12, border: `1px solid ${C.border}`, height: '100%' }}
          >
            {s ? (
              <Row gutter={[12, 12]} align="middle">
                <Col xs={24} sm={10}>
                  <DonutChart
                    segments={overallAnswerSegments}
                    centerLabel={{
                      title: 'Tổng lượt',
                      value: s.answers.overall.usageCount ? String(s.answers.overall.usageCount) : '—',
                    }}
                  />
                </Col>
                <Col xs={24} sm={14}>
                  <Space direction="vertical" size={6} style={{ width: '100%' }}>
                    <DonutLegend segments={overallAnswerSegments} />
                    <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 8, marginTop: 4 }}>
                      <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block' }}>
                        Tỉ lệ đúng (trong đã chấm):&nbsp;
                        <strong style={{ color: C.green }}>
                          {s.answers.overall.correctRateGraded != null
                            ? `${Math.round(s.answers.overall.correctRateGraded * 100)}%`
                            : '—'}
                        </strong>
                      </Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
                        Tỉ lệ đúng (tổng lượt):&nbsp;
                        <strong style={{ color: C.blue }}>
                          {s.answers.overall.correctRateAll != null
                            ? `${Math.round(s.answers.overall.correctRateAll * 100)}%`
                            : '—'}
                        </strong>
                      </Typography.Text>
                      <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 2 }}>
                        Đã chấm: {s.answers.overall.gradedCount} / {s.answers.overall.usageCount}
                      </Typography.Text>
                    </div>
                  </Space>
                </Col>
              </Row>
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>Chưa tải được dữ liệu.</Typography.Text>
            )}
          </Card>
        </Col>

        {/* Student participation */}
        <Col xs={24} lg={14}>
          <Card
            variant="borderless"
            title="Tham gia của học sinh"
            style={{ borderRadius: 12, border: `1px solid ${C.border}`, height: '100%' }}
          >
            {s ? (
              <Space direction="vertical" size={16} style={{ width: '100%' }}>
                <Row gutter={[12, 12]}>
                  <Col xs={8} style={{ textAlign: 'center' }}>
                    <Statistic
                      title={<span style={{ fontSize: 12 }}>Tổng học sinh</span>}
                      value={s.students.total}
                      valueStyle={{ fontSize: 22, fontWeight: 800 }}
                    />
                  </Col>
                  <Col xs={8} style={{ textAlign: 'center' }}>
                    <Statistic
                      title={<span style={{ fontSize: 12, color: C.blue }}>Đã tham gia</span>}
                      value={s.students.attempted}
                      valueStyle={{ fontSize: 22, fontWeight: 800, color: C.blue }}
                    />
                  </Col>
                  <Col xs={8} style={{ textAlign: 'center' }}>
                    <Statistic
                      title={<span style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>Chưa thi</span>}
                      value={s.students.notAttempted}
                      valueStyle={{ fontSize: 22, fontWeight: 800, color: 'rgba(0,0,0,0.45)' }}
                    />
                  </Col>
                </Row>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Typography.Text style={{ fontSize: 13 }}>Tỉ lệ học sinh đã thi ít nhất 1 lần</Typography.Text>
                    <Typography.Text strong style={{ color: C.blue }}>
                      {s.students.attemptedRate != null ? `${Math.round(s.students.attemptedRate * 100)}%` : '—'}
                    </Typography.Text>
                  </div>
                  <Progress
                    percent={s.students.attemptedRate != null ? Math.round(s.students.attemptedRate * 100) : 0}
                    strokeColor={{ '0%': C.blue, '100%': C.blueSoft }}
                    trailColor="rgba(0,0,0,0.06)"
                    size={{ height: 10 }}
                    showInfo={false}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>0%</Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>100%</Typography.Text>
                  </div>
                </div>
              </Space>
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>Chưa tải được dữ liệu.</Typography.Text>
            )}
          </Card>
        </Col>
      </Row>

      {/* ── Theo độ khó ── */}
      <Row gutter={[14, 14]}>
        <Col xs={24}>
          <Card
            variant="borderless"
            title="Tỉ lệ đúng / sai / chờ chấm theo độ khó"
            style={{ borderRadius: 12, border: `1px solid ${C.border}` }}
          >
            {s ? (
              <Row gutter={[14, 14]}>
                {(['EASY', 'MEDIUM', 'HARD'] as const).map((k) => {
                  const label = k === 'EASY' ? 'Dễ' : k === 'MEDIUM' ? 'Trung bình' : 'Khó';
                  const accent = k === 'EASY' ? C.green : k === 'MEDIUM' ? C.gold : C.red;
                  const d = s.answers.byDifficulty[k];
                  const segs: DonutSeg[] = [
                    { key: `${k}-C`, label: 'Đúng', value: d.correctCount, color: C.green },
                    { key: `${k}-W`, label: 'Sai', value: d.wrongCount, color: C.red },
                    { key: `${k}-P`, label: 'Chờ chấm', value: d.pendingCount, color: C.gold },
                  ].filter((x) => x.value > 0);
                  return (
                    <Col key={k} xs={24} md={8}>
                      <Card
                        size="small"
                        variant="borderless"
                        style={{ borderRadius: 10, border: `1px solid ${C.border}` }}
                        title={
                          <Space size={6}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: accent, display: 'inline-block' }} />
                            <span>{label}</span>
                          </Space>
                        }
                      >
                        <DonutChart
                          segments={segs}
                          size={150}
                          strokeWidth={13}
                          centerLabel={{
                            title: 'Tỉ lệ đúng',
                            value: d.correctRateAll != null ? `${Math.round(d.correctRateAll * 100)}%` : '—',
                          }}
                        />
                        <Space direction="vertical" size={4} style={{ width: '100%', marginTop: 8 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>Tổng lượt:</Typography.Text>
                            <Typography.Text strong style={{ fontSize: 12 }}>{d.usageCount}</Typography.Text>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography.Text style={{ fontSize: 12, color: C.green }}>Đúng:</Typography.Text>
                            <Typography.Text strong style={{ fontSize: 12, color: C.green }}>{d.correctCount}</Typography.Text>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography.Text style={{ fontSize: 12, color: '#cf1322' }}>Sai:</Typography.Text>
                            <Typography.Text strong style={{ fontSize: 12, color: '#cf1322' }}>{d.wrongCount}</Typography.Text>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography.Text style={{ fontSize: 12, color: '#d46b08' }}>Chờ chấm:</Typography.Text>
                            <Typography.Text strong style={{ fontSize: 12, color: '#d46b08' }}>{d.pendingCount}</Typography.Text>
                          </div>
                          {d.correctRateGraded != null && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: `1px solid ${C.border}`, paddingTop: 4, marginTop: 2 }}>
                              <Typography.Text type="secondary" style={{ fontSize: 11 }}>Đúng/đã chấm:</Typography.Text>
                              <Typography.Text style={{ fontSize: 11, color: C.green }}>{Math.round(d.correctRateGraded * 100)}%</Typography.Text>
                            </div>
                          )}
                        </Space>
                      </Card>
                    </Col>
                  );
                })}
              </Row>
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>Chưa tải được dữ liệu.</Typography.Text>
            )}
          </Card>
        </Col>
      </Row>
    </DashboardListShell>
  );
}
