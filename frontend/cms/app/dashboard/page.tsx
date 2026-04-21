'use client';

import { HomeOutlined, LoadingOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Card, Col, Row, Space, Statistic, Tag, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';

type DonutSeg = { key: string; label: string; value: number; color: string };
type DayCountRow = { day: string; count: number };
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
    overall: {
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
    byDifficulty: Record<
      'EASY' | 'MEDIUM' | 'HARD',
      {
        usageCount: number;
        gradedCount: number;
        correctCount: number;
        wrongCount: number;
        pendingCount: number;
        correctRateGraded: number | null;
        correctRateAll: number | null;
        wrongRateAll: number | null;
        pendingRateAll: number | null;
      }
    >;
  };
};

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
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="rgba(0,0,0,0.06)"
            strokeWidth={strokeWidth}
          />
          {parts.map((p) => {
            const dash = `${p.len} ${c - p.len}`;
            const dashOffset = -p.offset;
            return (
              <circle
                key={p.seg.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={p.seg.color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={dash}
                strokeDashoffset={dashOffset}
              />
            );
          })}
        </g>
        {centerLabel ? (
          <g>
            <text
              x="50%"
              y="49%"
              textAnchor="middle"
              dominantBaseline="middle"
              style={{ fontSize: 12, fill: 'rgba(0,0,0,0.55)' }}
            >
              {centerLabel.title}
            </text>
            <text
              x="50%"
              y="60%"
              textAnchor="middle"
              dominantBaseline="middle"
              style={{ fontSize: 18, fontWeight: 800, fill: 'rgba(0,0,0,0.88)' }}
            >
              {centerLabel.value}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}

function LineChart({
  rows,
  height = 140,
}: {
  rows: DayCountRow[];
  height?: number;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [tooltip, setTooltip] = useState<{ left: number; top: number; day: string; count: number } | null>(null);
  const data = rows.slice().sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
  const w = 560;
  const h = height;
  const pad = 14;
  const axisPadLeft = 28;
  const axisPadBottom = 22;
  const plotLeft = axisPadLeft;
  const plotRight = w - pad;
  const plotTop = pad;
  const plotBottom = h - axisPadBottom;
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;
  const max = Math.max(1, ...data.map((x) => x.count));

  const points = data.map((d, i) => {
    const x = plotLeft + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
    const y = plotTop + (1 - d.count / max) * plotH;
    return { x, y, count: d.count, day: d.day };
  });
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');

  const tickVals = [max, Math.round(max * 0.66), Math.round(max * 0.33), 0].filter(
    (v, i, a) => a.indexOf(v) === i,
  );
  const formatDay = (iso: string) => {
    // iso: YYYY-MM-DD
    const mm = iso.slice(5, 7);
    const dd = iso.slice(8, 10);
    return `${dd}/${mm}`;
  };

  return (
    <div
      style={{ overflowX: 'auto', position: 'relative' }}
      onMouseLeave={() => {
        setHoverIdx(null);
        setTooltip(null);
      }}
    >
      {tooltip ? (
        <div
          style={{
            position: 'absolute',
            left: tooltip.left,
            top: tooltip.top,
            transform: 'translate(-50%, -110%)',
            background: 'rgba(255,255,255,0.98)',
            border: '1px solid rgba(0,0,0,0.10)',
            borderRadius: 10,
            padding: '8px 10px',
            boxShadow: '0 10px 28px rgba(0,0,0,0.10)',
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 12, color: 'rgba(0,0,0,0.78)' }}>{formatDay(tooltip.day)}</div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.62)' }}>
            Lượt thi: <strong style={{ color: 'rgba(0,0,0,0.88)' }}>{tooltip.count}</strong>
          </div>
        </div>
      ) : null}
      <svg
        width={Math.max(w, 360)}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        style={{ display: 'block' }}
        onMouseMove={(ev) => {
          if (!points.length) return;
          const svg = ev.currentTarget;
          const r = svg.getBoundingClientRect();
          const x = ((ev.clientX - r.left) / r.width) * w;
          // tìm điểm gần nhất theo trục x
          let best = 0;
          let bestDx = Infinity;
          for (let i = 0; i < points.length; i++) {
            const dx = Math.abs(points[i].x - x);
            if (dx < bestDx) {
              bestDx = dx;
              best = i;
            }
          }
          const p = points[best];
          setHoverIdx(best);
          // vị trí tooltip theo pixel container
          const leftPx = ((p.x / w) * r.width);
          const topPx = ((p.y / h) * r.height);
          setTooltip({ left: leftPx, top: topPx, day: p.day, count: p.count });
        }}
      >
        <defs>
          <linearGradient id="cmsLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(29,143,207,0.95)" />
            <stop offset="100%" stopColor="rgba(46,171,226,0.85)" />
          </linearGradient>
        </defs>
        {/* y-axis ticks + grid */}
        {tickVals.map((v) => {
          const y = plotTop + (1 - v / max) * plotH;
          return (
            <g key={v}>
              <line x1={plotLeft} y1={y} x2={plotRight} y2={y} stroke="rgba(0,0,0,0.06)" />
              <text
                x={plotLeft - 8}
                y={y}
                textAnchor="end"
                dominantBaseline="middle"
                style={{ fontSize: 10, fill: 'rgba(0,0,0,0.45)' }}
              >
                {v}
              </text>
            </g>
          );
        })}
        {/* x-axis */}
        <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} stroke="rgba(0,0,0,0.10)" />
        {points.length >= 2 ? (
          <>
            <text
              x={points[0].x}
              y={h - 6}
              textAnchor="start"
              style={{ fontSize: 10, fill: 'rgba(0,0,0,0.45)' }}
            >
              {formatDay(points[0].day)}
            </text>
            <text
              x={points[Math.floor(points.length / 2)].x}
              y={h - 6}
              textAnchor="middle"
              style={{ fontSize: 10, fill: 'rgba(0,0,0,0.45)' }}
            >
              {formatDay(points[Math.floor(points.length / 2)].day)}
            </text>
            <text
              x={points[points.length - 1].x}
              y={h - 6}
              textAnchor="end"
              style={{ fontSize: 10, fill: 'rgba(0,0,0,0.45)' }}
            >
              {formatDay(points[points.length - 1].day)}
            </text>
          </>
        ) : null}

        <path d={d} fill="none" stroke="url(#cmsLine)" strokeWidth={3} />
        {hoverIdx != null && points[hoverIdx] ? (
          <>
            <line
              x1={points[hoverIdx].x}
              y1={plotTop}
              x2={points[hoverIdx].x}
              y2={plotBottom}
              stroke="rgba(0,0,0,0.12)"
              strokeDasharray="4 4"
            />
            <circle cx={points[hoverIdx].x} cy={points[hoverIdx].y} r={5} fill="rgba(29,143,207,0.95)" />
            <circle cx={points[hoverIdx].x} cy={points[hoverIdx].y} r={10} fill="rgba(29,143,207,0.15)" />
          </>
        ) : null}
        {points.map((p, idx) => (
          <circle
            key={idx}
            cx={p.x}
            cy={p.y}
            r={3.2}
            fill="rgba(29,143,207,0.85)"
            opacity={hoverIdx == null || hoverIdx === idx ? 1 : 0.35}
          />
        ))}
      </svg>
    </div>
  );
}

function BarRows({
  rows,
}: {
  rows: { key: string; label: string; value: number; rightLabel?: string }[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Space direction="vertical" size={10} style={{ width: '100%' }}>
      {rows.map((r) => {
        const pct = Math.round((r.value / max) * 100);
        return (
          <div
            key={r.key}
            style={{ display: 'grid', gridTemplateColumns: '1fr 108px', gap: 12, alignItems: 'center' }}
          >
            <div style={{ minWidth: 0 }}>
              <Typography.Text ellipsis style={{ display: 'block' }}>
                {r.label}
              </Typography.Text>
              <div
                style={{
                  height: 8,
                  borderRadius: 99,
                  background: 'rgba(0,0,0,0.06)',
                  overflow: 'hidden',
                  marginTop: 6,
                }}
              >
                <div
                  style={{
                    width: `${pct}%`,
                    height: '100%',
                    borderRadius: 99,
                    background: 'linear-gradient(90deg, rgba(29,143,207,0.95), rgba(46,171,226,0.85))',
                  }}
                />
              </div>
            </div>
            <Typography.Text style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
              {r.rightLabel ?? r.value}
            </Typography.Text>
          </div>
        );
      })}
    </Space>
  );
}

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
      setErr(e instanceof Error ? e.message : 'Lỗi');
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const examStatusSegments = useMemo<DonutSeg[]>(() => {
    const total = summary?.counts.examsTotal ?? 0;
    const published = summary?.counts.examsPublished ?? 0;
    const draft = summary?.exams.byStatus?.DRAFT ?? 0;
    const other = Math.max(0, total - published - draft);
    return [
      { key: 'PUBLISHED', label: 'PUBLISHED', value: published, color: 'rgba(29,143,207,0.95)' },
      { key: 'DRAFT', label: 'DRAFT', value: draft, color: 'rgba(0,0,0,0.35)' },
      { key: 'OTHER', label: 'KHÁC', value: other, color: 'rgba(250,140,22,0.85)' },
    ].filter((x) => x.value > 0);
  }, [summary]);

  const overallCorrectSegments = useMemo<DonutSeg[]>(() => {
    const usage = summary?.answers.overall.usageCount ?? 0;
    const graded = summary?.answers.overall.gradedCount ?? 0;
    const correct = summary?.answers.overall.correctCount ?? 0;
    const wrong = summary?.answers.overall.wrongCount ?? Math.max(0, graded - correct);
    const pending = summary?.answers.overall.pendingCount ?? Math.max(0, usage - graded);
    return [
      { key: 'CORRECT', label: 'Đúng', value: correct, color: 'rgba(82,196,26,0.92)' },
      { key: 'WRONG', label: 'Sai', value: wrong, color: 'rgba(245,34,45,0.90)' },
      { key: 'PENDING', label: 'Chờ chấm', value: pending, color: 'rgba(250,173,20,0.92)' },
    ].filter((x) => x.value > 0);
  }, [summary]);

  const attemptStatusSegments = useMemo<DonutSeg[]>(() => {
    const by = summary?.attempts.byStatus ?? {};
    const mk = (k: string, label: string, color: string) => ({ key: k, label, value: by[k] ?? 0, color });
    return [
      mk('IN_PROGRESS', 'Đang làm', 'rgba(29,143,207,0.95)'),
      mk('SUBMITTED', 'Đã nộp', 'rgba(0,0,0,0.35)'),
      mk('PENDING_GRADING', 'Chờ chấm', 'rgba(250,173,20,0.92)'),
      mk('COMPLETED', 'Hoàn tất', 'rgba(82,196,26,0.92)'),
      mk('EXPIRED', 'Hết hạn', 'rgba(245,34,45,0.90)'),
    ].filter((x) => x.value > 0);
  }, [summary]);

  return (
    <DashboardListShell
      icon={<HomeOutlined />}
      title="Tổng quan"
      description="Báo cáo tổng quan hệ thống: nội dung, hoạt động thi, chấm điểm và chất lượng câu hỏi."
      headerExtra={
        <Button
          icon={loading ? <LoadingOutlined spin /> : <ReloadOutlined />}
          onClick={() => load()}
          loading={loading}
          disabled={loading}
        >
          Làm mới
        </Button>
      }
      wrapTableCard={false}
    >
      {err && (
        <Card style={{ marginBottom: 16, borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}>
          <Typography.Text type="danger">{err}</Typography.Text>
        </Card>
      )}

      <Row gutter={[16, 16]} style={{ marginBottom: 8 }}>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless" style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}>
            <Statistic title="Danh mục" value={summary?.counts.categories ?? '—'} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless" style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}>
            <Statistic title="Chủ đề" value={summary?.counts.topics ?? '—'} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless" style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}>
            <Statistic title="Câu hỏi" value={summary?.counts.questions ?? '—'} />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card variant="borderless" style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}>
            <Statistic
              title="Bài chờ chấm"
              value={summary?.counts.pendingGradingCount ?? '—'}
              valueStyle={(summary?.counts.pendingGradingCount ?? 0) > 0 ? { color: '#cf1322' } : undefined}
            />
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {(summary?.counts.pendingGradingCount ?? 0) > 0 ? 'Cần xử lý trong mục Chấm bài' : 'Không có bài chờ chấm'}
            </Typography.Text>
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            title="Hoạt động thi (30 ngày)"
            style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}
          >
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              <Space wrap size={8}>
                <Tag color="blue">Lượt thi 30 ngày: {summary?.counts.attempts30dTotal ?? '—'}</Tag>
                <Tag color="default">Tổng lượt thi: {summary?.counts.attemptsTotal ?? '—'}</Tag>
                <Tag color="default">Đề PUBLISHED: {summary?.counts.examsPublished ?? '—'}</Tag>
              </Space>
              <LineChart rows={summary?.attempts.perDay ?? []} />
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Dữ liệu tính theo thời điểm bắt đầu lượt (startTime).
              </Typography.Text>
            </Space>
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            title="Hiệu quả làm bài (tổng)"
            style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}
          >
            {summary ? (
              <Row gutter={[12, 12]} align="middle">
                <Col xs={24} sm={10}>
                  <DonutChart
                    segments={overallCorrectSegments}
                    centerLabel={{
                      title: 'Tổng',
                      value:
                        summary.answers.overall.usageCount ? String(summary.answers.overall.usageCount) : '—',
                    }}
                  />
                </Col>
                <Col xs={24} sm={14}>
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    <Space wrap size={8}>
                      <Tag color="green">
                        Đúng:{' '}
                        {summary.answers.overall.usageCount
                          ? `${Math.round(((summary.answers.overall.correctCount ?? 0) / summary.answers.overall.usageCount) * 100)}% (${summary.answers.overall.correctCount})`
                          : '—'}
                      </Tag>
                      <Tag color="red">
                        Sai:{' '}
                        {summary.answers.overall.usageCount
                          ? `${Math.round(((summary.answers.overall.wrongCount ?? 0) / summary.answers.overall.usageCount) * 100)}% (${summary.answers.overall.wrongCount})`
                          : '—'}
                      </Tag>
                      <Tag color="gold">
                        Chờ chấm:{' '}
                        {summary.answers.overall.usageCount
                          ? `${Math.round(((summary.answers.overall.pendingCount ?? 0) / summary.answers.overall.usageCount) * 100)}% (${summary.answers.overall.pendingCount})`
                          : '—'}
                      </Tag>
                    </Space>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Tỉ lệ tính trên tổng lượt (usageCount). “Chờ chấm” là lượt có isCorrect = null.
                    </Typography.Text>
                  </Space>
                </Col>
              </Row>
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Không đủ quyền hoặc chưa tải được tổng quan.
              </Typography.Text>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            title="Lượt thi theo trạng thái"
            style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}
          >
            {summary ? (
              <Row gutter={[12, 12]} align="middle">
                <Col xs={24} sm={10}>
                  <DonutChart
                    segments={attemptStatusSegments}
                    centerLabel={{ title: 'Tổng', value: String(summary.counts.attemptsTotal ?? 0) }}
                  />
                </Col>
                <Col xs={24} sm={14}>
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    {attemptStatusSegments.map((s) => (
                      <div
                        key={s.key}
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
                      >
                        <Space size={8}>
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 3,
                              background: s.color,
                              display: 'inline-block',
                            }}
                          />
                          <Typography.Text>{s.label}</Typography.Text>
                        </Space>
                        <Typography.Text style={{ fontVariantNumeric: 'tabular-nums' }}>{s.value}</Typography.Text>
                      </div>
                    ))}
                    <Space wrap size={8}>
                      <Tag color="gold">Pending &gt;24h: {summary.grading.pendingGt24h}</Tag>
                      <Tag color="red">Pending &gt;72h: {summary.grading.pendingGt72h}</Tag>
                    </Space>
                  </Space>
                </Col>
              </Row>
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Không đủ quyền hoặc chưa tải được tổng quan.
              </Typography.Text>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={12}>
          <Card
            variant="borderless"
            title="Top đề được thi nhiều"
            style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}
          >
            {summary ? (
              <BarRows
                rows={(summary.attempts.topExams || []).map((x) => ({
                  key: x.examId,
                  label: x.title,
                  value: x.attempts,
                  rightLabel: String(x.attempts),
                }))}
              />
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Không đủ quyền hoặc chưa tải được tổng quan.
              </Typography.Text>
            )}
          </Card>
        </Col>
      </Row>

      <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
        <Col xs={24}>
          <Card
            variant="borderless"
            title="Tỉ lệ đúng/sai/chờ chấm theo độ khó"
            style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}
          >
            {summary ? (
              <Row gutter={[12, 12]}>
                {(['EASY', 'MEDIUM', 'HARD'] as const).map((k) => {
                  const label = k === 'EASY' ? 'Dễ' : k === 'MEDIUM' ? 'Trung bình' : 'Khó';
                  const s = summary.answers.byDifficulty[k];
                  const segs: DonutSeg[] = [
                    { key: `${k}-C`, label: 'Đúng', value: s.correctCount, color: 'rgba(82,196,26,0.92)' },
                    { key: `${k}-W`, label: 'Sai', value: s.wrongCount, color: 'rgba(245,34,45,0.90)' },
                    { key: `${k}-P`, label: 'Chờ chấm', value: s.pendingCount, color: 'rgba(250,173,20,0.92)' },
                  ].filter((x) => x.value > 0);
                  const rate = s.correctRateAll;
                  return (
                    <Col key={k} xs={24} md={8}>
                      <Card
                        size="small"
                        variant="borderless"
                        style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}
                        title={<span>{label}</span>}
                      >
                        <DonutChart
                          segments={segs}
                          size={150}
                          strokeWidth={14}
                          centerLabel={{
                            title: 'Tỉ lệ đúng',
                            value: rate != null ? `${Math.round(rate * 100)}%` : '—',
                          }}
                        />
                        <Space wrap size={8} style={{ justifyContent: 'center', width: '100%' }}>
                          <Tag color="default">Lượt: {s.usageCount}</Tag>
                          <Tag color="green">Đúng: {s.correctCount}</Tag>
                          <Tag color="red">Sai: {s.wrongCount}</Tag>
                          <Tag color="gold">Chờ: {s.pendingCount}</Tag>
                        </Space>
                      </Card>
                    </Col>
                  );
                })}
              </Row>
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Không đủ quyền hoặc chưa tải được tổng quan.
              </Typography.Text>
            )}
          </Card>
        </Col>
      </Row>
    </DashboardListShell>
  );
}
