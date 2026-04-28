'use client';

/**
 * SVG line chart cho trang Kết quả học tập — hiển thị 30 ngày gần nhất.
 * Hai series: bar xám mờ (số lượt thi/ngày) + line xanh (điểm TB/ngày).
 * Không dùng chart library ngoài để giữ bundle gọn.
 */

type Point = { date: string; attempts: number; avgScore: number | null };

export function TrendChart({ data }: { data: Point[] }) {
  const W = 720;
  const H = 180;
  const PAD = { t: 16, b: 30, l: 36, r: 36 };
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;

  const maxAttempts = Math.max(...data.map((d) => d.attempts), 1);
  const MAX_SCORE = 10; // điểm tối đa quy ước trên thang 0-10

  const step = data.length > 1 ? innerW / (data.length - 1) : innerW;

  const barW = Math.max(2, Math.min(14, step * 0.55));

  const scorePoints = data
    .map((d, i) => ({
      x: PAD.l + i * step,
      y: d.avgScore != null ? PAD.t + innerH - (d.avgScore / MAX_SCORE) * innerH : null,
      value: d.avgScore,
      date: d.date,
    }))
    .filter((p): p is { x: number; y: number; value: number; date: string } => p.y != null);

  const linePath = scorePoints.length
    ? scorePoints.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')
    : '';

  // Hiển thị 5 mốc ngày (đều) trên trục X để tránh chữ chen chúc
  const labelIdx: number[] = [];
  if (data.length > 0) {
    const N = Math.min(5, data.length);
    for (let i = 0; i < N; i++) {
      labelIdx.push(Math.round(((data.length - 1) * i) / (N - 1)));
    }
  }
  const fmtDay = (iso: string) => {
    const d = new Date(iso);
    return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
  };

  return (
    <div style={{ width: '100%', overflow: 'visible' }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        style={{ width: '100%', height: 'auto', display: 'block' }}
      >
        <defs>
          <linearGradient id="trendLineGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Horizontal grid lines (điểm 0 / 5 / 10) */}
        {[0, 5, 10].map((v) => {
          const y = PAD.t + innerH - (v / MAX_SCORE) * innerH;
          return (
            <g key={v}>
              <line
                x1={PAD.l}
                x2={PAD.l + innerW}
                y1={y}
                y2={y}
                stroke="rgba(0,0,0,0.06)"
                strokeDasharray={v === 0 ? '' : '3 3'}
              />
              <text x={PAD.l - 6} y={y + 3} textAnchor="end" fontSize="10" fill="rgba(0,0,0,0.45)">
                {v}
              </text>
            </g>
          );
        })}

        {/* Bars: số lượt / ngày */}
        {data.map((d, i) => {
          const x = PAD.l + i * step - barW / 2;
          const h = (d.attempts / maxAttempts) * innerH * 0.7;
          const y = PAD.t + innerH - h;
          if (d.attempts === 0) return null;
          return (
            <rect
              key={`bar-${i}`}
              x={x}
              y={y}
              width={barW}
              height={h}
              fill="rgba(100,116,139,0.22)"
              rx={2}
            />
          );
        })}

        {/* Area fill under score line */}
        {scorePoints.length > 1 && (
          <path
            d={
              `M${scorePoints[0].x},${PAD.t + innerH} ` +
              scorePoints.map((p) => `L${p.x},${p.y}`).join(' ') +
              ` L${scorePoints[scorePoints.length - 1].x},${PAD.t + innerH} Z`
            }
            fill="url(#trendLineGrad)"
          />
        )}

        {/* Line: điểm TB / ngày */}
        {linePath && (
          <path
            d={linePath}
            fill="none"
            stroke="#2563eb"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Dots */}
        {scorePoints.map((p, i) => (
          <circle key={`dot-${i}`} cx={p.x} cy={p.y} r={3} fill="#2563eb" />
        ))}

        {/* X labels */}
        {labelIdx.map((idx) => {
          const x = PAD.l + idx * step;
          return (
            <text
              key={`xl-${idx}`}
              x={x}
              y={H - 8}
              textAnchor="middle"
              fontSize="10"
              fill="rgba(0,0,0,0.5)"
            >
              {fmtDay(data[idx].date)}
            </text>
          );
        })}

        {/* Right axis: attempts scale (thô) */}
        <text
          x={PAD.l + innerW + 6}
          y={PAD.t + innerH + 3}
          fontSize="10"
          fill="rgba(100,116,139,0.7)"
        >
          0
        </text>
        <text x={PAD.l + innerW + 6} y={PAD.t + 4} fontSize="10" fill="rgba(100,116,139,0.7)">
          {maxAttempts}
        </text>
      </svg>

      {/* Legend */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: 16,
          marginTop: 4,
          fontSize: 12,
          color: 'rgba(0,0,0,0.6)',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              display: 'inline-block',
              width: 12,
              height: 3,
              background: '#2563eb',
              borderRadius: 2,
            }}
          />
          Điểm TB/ngày
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              display: 'inline-block',
              width: 10,
              height: 10,
              background: 'rgba(100,116,139,0.35)',
              borderRadius: 2,
            }}
          />
          Số lượt thi/ngày
        </span>
      </div>
    </div>
  );
}
