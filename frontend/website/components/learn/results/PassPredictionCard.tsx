'use client';

/**
 * Card dự đoán xác suất đỗ — hiển thị trên trang /learn/results.
 * Backend Service: GET /predictions/pass-probability
 */

import {
  AimOutlined,
  ArrowUpOutlined,
  CheckCircleFilled,
  ExclamationCircleFilled,
  RiseOutlined,
  WarningFilled,
} from '@ant-design/icons';
import { Alert, Card, Col, Progress, Row, Tag, Tooltip, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Title, Paragraph, Text } = Typography;

type Factor = {
  value: number;
  weight: number;
  contribution: number;
  label: string;
};

type Prediction = {
  passProbability: number;
  level: 'low' | 'mid' | 'good' | 'excellent';
  scoreRaw: number;
  factors: {
    accuracy30d: Factor;
    consistency: Factor;
    topicCoverage: Factor;
    hardAccuracy: Factor;
  };
  strengths: { topicId: string; topicName: string; accuracy: number }[];
  weaknesses: { topicId: string; topicName: string; accuracy: number; suggestion: string }[];
  totalAttempts: number;
  recommendation: string;
};

const LEVEL_META: Record<string, { color: string; bg: string; emoji: string; label: string }> = {
  excellent: { color: '#22c55e', bg: '#f0fdf4', emoji: '🏆', label: 'Rất khả quan' },
  good:      { color: '#3b82f6', bg: '#eff6ff', emoji: '👍', label: 'Khá tốt' },
  mid:       { color: '#f59e0b', bg: '#fef3c7', emoji: '🙂', label: 'Trung bình' },
  low:       { color: '#ef4444', bg: '#fef2f2', emoji: '📚', label: 'Cần ôn thêm' },
};

export function PassPredictionCard() {
  const [data, setData] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const r = await apiFetch<Prediction>('/predictions/pass-probability');
        setData(r);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <Card style={{ borderRadius: 16, marginBottom: 16 }} loading />
    );
  }
  if (!data) return null;

  const meta = LEVEL_META[data.level];

  // Insufficient data — show CTA to practice more
  if (data.passProbability === 0) {
    return (
      <Card
        style={{
          borderRadius: 16,
          marginBottom: 16,
          borderLeft: '4px solid #94a3b8',
          background: '#f8fafc',
        }}
      >
        <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
          <div style={{ fontSize: 40 }}>📊</div>
          <div style={{ flex: 1 }}>
            <Text strong style={{ fontSize: 15 }}>Dự đoán đỗ — chưa đủ dữ liệu</Text>
            <Paragraph style={{ marginBottom: 0, fontSize: 13, color: '#64748b' }}>
              {data.recommendation}
            </Paragraph>
          </div>
        </div>
      </Card>
    );
  }

  const factorsList = [
    data.factors.accuracy30d,
    data.factors.consistency,
    data.factors.topicCoverage,
    data.factors.hardAccuracy,
  ];

  return (
    <Card
      style={{
        borderRadius: 16,
        marginBottom: 16,
        borderLeft: `6px solid ${meta.color}`,
        background: `linear-gradient(135deg, ${meta.bg} 0%, white 70%)`,
      }}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AimOutlined style={{ color: meta.color }} />
          <span>Dự đoán đỗ</span>
          <Tooltip title="Dự đoán dựa trên dữ liệu 30 ngày qua. Chỉ mang tính tham khảo — kết quả thật phụ thuộc nhiều yếu tố.">
            <ExclamationCircleFilled style={{ color: '#94a3b8', fontSize: 14, cursor: 'help' }} />
          </Tooltip>
        </div>
      }
    >
      <Row gutter={[24, 16]}>
        {/* Probability — main metric */}
        <Col xs={24} md={8} style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 56, lineHeight: 1, marginBottom: 4 }}>{meta.emoji}</div>
          <div style={{ fontSize: 56, fontWeight: 800, color: meta.color, lineHeight: 1 }}>
            {data.passProbability}%
          </div>
          <Tag color={data.level === 'low' ? 'red' : data.level === 'mid' ? 'orange' : data.level === 'good' ? 'blue' : 'success'}
               style={{ marginTop: 8, padding: '4px 12px', fontSize: 13 }}>
            {meta.label}
          </Tag>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 8 }}>
            Dữ liệu từ {data.totalAttempts} lượt 30 ngày qua
          </div>
        </Col>

        {/* Breakdown — 4 factors */}
        <Col xs={24} md={16}>
          <Text strong style={{ display: 'block', marginBottom: 12 }}>Đóng góp 4 yếu tố:</Text>
          {factorsList.map((f, i) => {
            const pct = Math.round(f.value * 100);
            return (
              <div key={i} style={{ marginBottom: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 2 }}>
                  <span>{f.label}</span>
                  <span><strong>{pct}%</strong> <Text type="secondary">× {f.weight} = {(f.contribution * 100).toFixed(0)}%</Text></span>
                </div>
                <Progress
                  percent={pct}
                  showInfo={false}
                  strokeColor={pct >= 70 ? '#22c55e' : pct >= 50 ? '#f59e0b' : '#ef4444'}
                  size="small"
                />
              </div>
            );
          })}
        </Col>
      </Row>

      {/* Strengths */}
      {data.strengths.length > 0 && (
        <div style={{ marginTop: 16, padding: 12, background: '#f0fdf4', borderRadius: 12 }}>
          <Text strong style={{ color: '#15803d', display: 'block', marginBottom: 8 }}>
            <RiseOutlined /> Điểm mạnh
          </Text>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {data.strengths.map((s) => (
              <Tag key={s.topicId} color="success" style={{ padding: '4px 10px' }}>
                ✓ {s.topicName} ({s.accuracy}%)
              </Tag>
            ))}
          </div>
        </div>
      )}

      {/* Weaknesses */}
      {data.weaknesses.length > 0 && (
        <div style={{ marginTop: 12, padding: 12, background: '#fef2f2', borderRadius: 12 }}>
          <Text strong style={{ color: '#b91c1c', display: 'block', marginBottom: 8 }}>
            <WarningFilled /> Cần cải thiện
          </Text>
          <div style={{ display: 'grid', gap: 4 }}>
            {data.weaknesses.map((w) => (
              <div key={w.topicId} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <span>⚠ {w.topicName} ({w.accuracy}%)</span>
                <Text type="secondary" style={{ fontSize: 12 }}>{w.suggestion}</Text>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recommendation */}
      <Alert
        type={data.level === 'low' ? 'warning' : data.level === 'mid' ? 'info' : 'success'}
        showIcon
        message={data.recommendation}
        style={{ marginTop: 16, borderRadius: 12 }}
      />
    </Card>
  );
}
