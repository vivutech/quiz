'use client';

/**
 * Setup phiên ôn luyện theo chủ đề.
 * Học viên chọn:
 *   - 1–5 chủ đề
 *   - Số câu (5–100, slider/select)
 *   - Phân bổ độ khó (slider EASY/MEDIUM/HARD, sum=100%)
 *   - Timer optional
 *   - Hiện đáp án ngay sau mỗi câu (mặc định BẬT cho ôn luyện)
 *
 * Sau khi tạo, redirect tới /learn/practice/session/[id]
 */

import {
  ArrowLeftOutlined,
  PlayCircleOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Input,
  InputNumber,
  Row,
  Select,
  Slider,
  Space,
  Spin,
  Switch,
  Tag,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Title, Paragraph, Text } = Typography;
const ACCENT = '#1d8fcf';

type Topic = {
  id: string;
  name: string;
  questionCount?: number;
};

type Category = {
  id: string;
  name: string;
  topics: Topic[];
};

export default function PracticeSetupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Preset từ query — cho phép home shortcut deep-link với số câu định sẵn.
  // VD: /learn/practice/setup?totalQuestions=10 → user chỉ cần chọn topic.
  const presetTotal = (() => {
    const raw = searchParams.get('totalQuestions');
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    return Math.min(100, Math.max(5, Math.round(n)));
  })();

  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(presetTotal ?? 10);
  const [difficultyMix, setDifficultyMix] = useState({ EASY: 30, MEDIUM: 50, HARD: 20 });
  const [hasTimer, setHasTimer] = useState(false);
  const [timeLimitMins, setTimeLimitMins] = useState(15);
  const [revealAnswers, setRevealAnswers] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Load categories + topics
  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const cats = await apiFetch<Category[]>('/practice/sessions/topics');
        setCategories(cats);
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Không tải được danh mục');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const topicOptions = useMemo(() => {
    const opts: { label: string; value: string }[] = [];
    for (const cat of categories) {
      for (const topic of cat.topics ?? []) {
        const cnt = topic.questionCount ?? 0;
        opts.push({
          label: `${cat.name} — ${topic.name}${cnt ? ` (${cnt} câu)` : ''}`,
          value: topic.id,
        });
      }
    }
    return opts;
  }, [categories]);

  const sumPct = difficultyMix.EASY + difficultyMix.MEDIUM + difficultyMix.HARD;
  const valid = selectedTopics.length >= 1 && sumPct === 100 && totalQuestions >= 5;

  const handleStart = async () => {
    if (!valid) return;
    try {
      setSubmitting(true);
      const session = await apiFetch<{ id: string }>('/practice/sessions/by-topic', {
        method: 'POST',
        body: JSON.stringify({
          topicIds: selectedTopics,
          totalQuestions,
          difficultyMix,
          timeLimitMins: hasTimer ? timeLimitMins : undefined,
          revealAnswers,
        }),
      });
      router.push(`/learn/practice/session/${session.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tạo được phiên');
      setSubmitting(false);
    }
  };

  // Auto-balance slider — keep sum = 100
  const adjustDifficulty = (key: 'EASY' | 'MEDIUM' | 'HARD', val: number) => {
    const others = (Object.keys(difficultyMix) as Array<'EASY' | 'MEDIUM' | 'HARD'>).filter((k) => k !== key);
    const remaining = 100 - val;
    const otherSum = others.reduce((s, k) => s + difficultyMix[k], 0);
    const ratio = otherSum > 0 ? remaining / otherSum : 0.5;
    const next = { ...difficultyMix, [key]: val };
    others.forEach((k) => {
      next[k] = Math.max(0, Math.round(difficultyMix[k] * ratio));
    });
    // Patch rounding
    const sum = next.EASY + next.MEDIUM + next.HARD;
    if (sum !== 100) {
      const diff = 100 - sum;
      const target = others[0];
      next[target] = Math.max(0, next[target] + diff);
    }
    setDifficultyMix(next);
  };

  if (loading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}><Spin size="large" /></div>;
  }

  return (
    <div style={{ width: '100%', maxWidth: 800, margin: '0 auto', padding: '16px 12px 80px' }}>
      <div style={{ marginBottom: 16 }}>
        <Link href="/learn/practice"><Button type="text" icon={<ArrowLeftOutlined />}>Ôn luyện</Button></Link>
      </div>

      <Title level={2} style={{ marginBottom: 8 }}>Tạo phiên ôn luyện</Title>
      <Paragraph type="secondary" style={{ fontSize: 15, marginBottom: 24 }}>
        Chọn chủ đề và cấu hình phiên. Hệ thống sẽ chấm ngay từng câu và hiện giải thích.
      </Paragraph>

      {err && <Alert type="error" showIcon message={err} closable onClose={() => setErr(null)} style={{ marginBottom: 16 }} />}

      {/* Step 1: Chủ đề */}
      <Card title="1. Chọn chủ đề (1–5)" style={{ borderRadius: 16, marginBottom: 16 }}>
        <Select
          mode="multiple"
          placeholder="Tìm và chọn chủ đề..."
          value={selectedTopics}
          onChange={(v) => setSelectedTopics(v.slice(0, 5))}
          options={topicOptions}
          style={{ width: '100%' }}
          maxTagCount="responsive"
          showSearch
          filterOption={(input, option) =>
            (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())
          }
        />
        <Text type="secondary" style={{ fontSize: 13, marginTop: 8, display: 'block' }}>
          Đã chọn: {selectedTopics.length} / 5
        </Text>
      </Card>

      {/* Step 2: Số câu */}
      <Card title="2. Số câu trong phiên" style={{ borderRadius: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          {[5, 10, 20, 30, 50].map((n) => (
            <Button
              key={n}
              type={totalQuestions === n ? 'primary' : 'default'}
              onClick={() => setTotalQuestions(n)}
              style={totalQuestions === n ? { background: ACCENT, borderColor: ACCENT } : {}}
            >
              {n} câu
            </Button>
          ))}
          <Space.Compact>
            <InputNumber
              min={5}
              max={100}
              value={totalQuestions}
              onChange={(v) => setTotalQuestions(Number(v) || 10)}
              style={{ width: 96 }}
            />
            <Input readOnly value="câu" style={{ width: 46 }} tabIndex={-1} />
          </Space.Compact>
        </div>
      </Card>

      {/* Step 3: Độ khó */}
      <Card title="3. Phân bổ độ khó" style={{ borderRadius: 16, marginBottom: 16 }}>
        <Row gutter={16}>
          {(['EASY', 'MEDIUM', 'HARD'] as const).map((d) => {
            const meta = {
              EASY: { label: 'Dễ', color: '#22c55e' },
              MEDIUM: { label: 'Trung bình', color: '#f59e0b' },
              HARD: { label: 'Khó', color: '#ef4444' },
            }[d];
            return (
              <Col key={d} xs={24} sm={8}>
                <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
                  <Text strong style={{ color: meta.color }}>{meta.label}</Text>
                  <Tag color={meta.color}>{difficultyMix[d]}%</Tag>
                </div>
                <Slider
                  value={difficultyMix[d]}
                  onChange={(v) => adjustDifficulty(d, v as number)}
                  min={0}
                  max={100}
                  step={5}
                  trackStyle={{ background: meta.color }}
                  handleStyle={{ borderColor: meta.color }}
                />
              </Col>
            );
          })}
        </Row>
        <div style={{ marginTop: 12, padding: 12, background: '#f8fafc', borderRadius: 8, textAlign: 'center' }}>
          <Text type={sumPct === 100 ? 'success' : 'danger'}>
            Tổng: <strong>{sumPct}%</strong> {sumPct === 100 ? '✓' : '— phải bằng 100%'}
          </Text>
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 30, MEDIUM: 50, HARD: 20 })}>
            Mặc định (30/50/20)
          </Button>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 60, MEDIUM: 30, HARD: 10 })}>
            Người mới (60/30/10)
          </Button>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 10, MEDIUM: 30, HARD: 60 })}>
            Nâng cao (10/30/60)
          </Button>
        </div>
      </Card>

      {/* Step 4: Timer + reveal */}
      <Card title="4. Tuỳ chọn nâng cao" style={{ borderRadius: 16, marginBottom: 24 }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div><Text strong>Giới hạn thời gian</Text></div>
              <Text type="secondary" style={{ fontSize: 13 }}>Bật nếu muốn rèn luyện áp lực thời gian như thi thật</Text>
            </div>
            <Space>
              <Switch checked={hasTimer} onChange={setHasTimer} />
              {hasTimer && (
                <Space.Compact>
                  <InputNumber
                    min={1}
                    max={180}
                    value={timeLimitMins}
                    onChange={(v) => setTimeLimitMins(Number(v) || 15)}
                    style={{ width: 80 }}
                  />
                  <Input readOnly value="phút" style={{ width: 50 }} tabIndex={-1} />
                </Space.Compact>
              )}
            </Space>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div><Text strong>Hiện đáp án sau mỗi câu</Text></div>
              <Text type="secondary" style={{ fontSize: 13 }}>Tắt nếu muốn làm như đề thi thật (chỉ thấy điểm cuối)</Text>
            </div>
            <Switch checked={revealAnswers} onChange={setRevealAnswers} />
          </div>
        </Space>
      </Card>

      {/* CTA */}
      <Button
        type="primary"
        size="large"
        block
        icon={<PlayCircleOutlined />}
        loading={submitting}
        disabled={!valid}
        onClick={handleStart}
        style={{
          // Disabled → để Ant áp dụng grey bg, tránh chữ grey lẫn vào nền cyan.
          background: !valid ? undefined : ACCENT,
          borderColor: !valid ? undefined : ACCENT,
          height: 56, fontSize: 17, borderRadius: 16,
        }}
      >
        Bắt đầu phiên ôn luyện
      </Button>
      {!valid && (
        <Alert
          type="info"
          showIcon
          icon={<ThunderboltOutlined />}
          message={
            selectedTopics.length === 0 ? 'Hãy chọn ít nhất 1 chủ đề' :
            sumPct !== 100 ? `Phân bổ độ khó hiện đang ${sumPct}% — phải bằng 100%` :
            'Cần ít nhất 5 câu'
          }
          style={{ marginTop: 12, borderRadius: 12 }}
        />
      )}
    </div>
  );
}
