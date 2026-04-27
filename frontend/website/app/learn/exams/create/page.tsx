'use client';

/**
 * Wizard tạo đề thi tự custom — 3 bước:
 *  1. Thông tin (tên + mô tả)
 *  2. Chọn câu hỏi từ ngân hàng (filter topic + difficulty + search)
 *  3. Cấu hình (timer, reveal answers)
 *
 * Sau khi finish → POST /exams/user-custom → redirect /learn/my-exams
 */

import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckOutlined,
  PlusOutlined,
  SaveOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Empty,
  Input,
  Pagination,
  Result,
  Select,
  Space,
  Spin,
  Steps,
  Switch,
  Tag,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Title, Paragraph, Text } = Typography;
const ACCENT = '#1d8fcf';

type Topic = { id: string; name: string; questionCount?: number };
type Category = { id: string; name: string; topics: Topic[] };
type Question = {
  id: string;
  type: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  content: string;
  topic: { id: string; name: string; category: { id: string; name: string } };
};

const DIFFICULTY_LABEL: Record<string, { label: string; color: string }> = {
  EASY: { label: 'Dễ', color: 'green' },
  MEDIUM: { label: 'TB', color: 'orange' },
  HARD: { label: 'Khó', color: 'red' },
};

export default function CreateExamPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);

  // Step 1: Info
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  // Step 2: Pick questions
  const [categories, setCategories] = useState<Category[]>([]);
  const [filterTopicIds, setFilterTopicIds] = useState<string[]>([]);
  const [filterDifficulty, setFilterDifficulty] = useState<'EASY' | 'MEDIUM' | 'HARD' | undefined>();
  const [searchInput, setSearchInput] = useState('');
  const [searchActive, setSearchActive] = useState('');
  const [page, setPage] = useState(1);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [questionsTotal, setQuestionsTotal] = useState(0);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [pickedIds, setPickedIds] = useState<Set<string>>(new Set());
  const [pickedQuestions, setPickedQuestions] = useState<Map<string, Question>>(new Map());

  // Step 3: Settings
  const [hasTimer, setHasTimer] = useState(false);
  const [timeLimitMins, setTimeLimitMins] = useState(15);
  const [revealAnswersAfterSubmit, setRevealAnswersAfterSubmit] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Load categories
  useEffect(() => {
    (async () => {
      try {
        const cats = await apiFetch<Category[]>('/practice/sessions/topics');
        setCategories(cats);
      } catch {
        // ignore
      }
    })();
  }, []);

  // Load questions when filters change
  const loadQuestions = useCallback(async () => {
    if (step !== 1) return;
    try {
      setQuestionsLoading(true);
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
      });
      if (filterTopicIds.length) params.set('topicIds', filterTopicIds.join(','));
      if (filterDifficulty) params.set('difficulty', filterDifficulty);
      if (searchActive) params.set('search', searchActive);
      const r = await apiFetch<{ items: Question[]; total: number }>(
        `/practice/sessions/questions/browse?${params}`,
      );
      setQuestions(r.items);
      setQuestionsTotal(r.total);
    } finally {
      setQuestionsLoading(false);
    }
  }, [step, page, filterTopicIds, filterDifficulty, searchActive]);

  useEffect(() => {
    loadQuestions();
  }, [loadQuestions]);

  const togglePick = (q: Question) => {
    setPickedIds((prev) => {
      const next = new Set(prev);
      if (next.has(q.id)) next.delete(q.id);
      else next.add(q.id);
      return next;
    });
    setPickedQuestions((prev) => {
      const next = new Map(prev);
      if (next.has(q.id)) next.delete(q.id);
      else next.set(q.id, q);
      return next;
    });
  };

  const topicOptions = useMemo(() => {
    const opts: { label: string; value: string }[] = [];
    for (const cat of categories) {
      for (const topic of cat.topics) {
        opts.push({ label: `${cat.name} — ${topic.name}`, value: topic.id });
      }
    }
    return opts;
  }, [categories]);

  const handleSubmit = async () => {
    setErr(null);
    if (!title.trim()) {
      setErr('Tên đề không được để trống');
      setStep(0);
      return;
    }
    if (pickedIds.size === 0) {
      setErr('Phải chọn ít nhất 1 câu hỏi');
      setStep(1);
      return;
    }
    try {
      setSubmitting(true);
      await apiFetch<{ id: string }>('/exams/user-custom', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          questionIds: Array.from(pickedIds),
          timeLimitMins: hasTimer ? timeLimitMins : null,
          revealAnswersAfterSubmit,
          visibility: 'PRIVATE',
        }),
      });
      router.push('/learn/my-exams');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tạo được đề');
      setSubmitting(false);
    }
  };

  return (
    <div style={{ width: '100%', maxWidth: 1100, margin: '0 auto', padding: '16px 12px 80px' }}>
      <div style={{ marginBottom: 16 }}>
        <Link href="/learn/my-exams"><Button type="text" icon={<ArrowLeftOutlined />}>Đề của tôi</Button></Link>
      </div>

      <Title level={2} style={{ marginBottom: 8 }}>Tạo đề thi tự custom</Title>
      <Paragraph type="secondary" style={{ fontSize: 15, marginBottom: 24 }}>
        Tự chọn câu hỏi từ ngân hàng — đề được lưu vĩnh viễn, làm đi làm lại tuỳ thích.
      </Paragraph>

      {err && <Alert type="error" showIcon message={err} closable onClose={() => setErr(null)} style={{ marginBottom: 16 }} />}

      <Steps
        current={step}
        items={[
          { title: 'Thông tin', description: title ? '✓' : 'Tên đề' },
          { title: 'Chọn câu', description: `${pickedIds.size} câu đã chọn` },
          { title: 'Cấu hình', description: 'Timer + đáp án' },
        ]}
        style={{ marginBottom: 24 }}
      />

      {/* ── Step 0: Info ─────────────────────────────────────────────────── */}
      {step === 0 && (
        <Card style={{ borderRadius: 16 }}>
          <div style={{ marginBottom: 16 }}>
            <Text strong>Tên đề <span style={{ color: '#ef4444' }}>*</span></Text>
            <Input
              placeholder="VD: Ôn tập Pháp lý bảo hiểm — Tuần 3"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={500}
              size="large"
              style={{ marginTop: 8 }}
            />
          </div>
          <div>
            <Text strong>Mô tả (tuỳ chọn)</Text>
            <Input.TextArea
              placeholder="Mô tả ngắn về đề thi này..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
              style={{ marginTop: 8 }}
            />
          </div>
          <div style={{ marginTop: 24, textAlign: 'right' }}>
            <Button
              type="primary"
              size="large"
              disabled={!title.trim()}
              onClick={() => setStep(1)}
              style={{
                // Khi disabled → để Ant Design áp dụng grey bg để chữ grey không bị lẫn vào nền cyan.
                background: !title.trim() ? undefined : ACCENT,
                borderColor: !title.trim() ? undefined : ACCENT,
                borderRadius: 12,
              }}
              icon={<ArrowRightOutlined />}
              iconPosition="end"
            >
              Tiếp tục
            </Button>
          </div>
        </Card>
      )}

      {/* ── Step 1: Pick questions ──────────────────────────────────────── */}
      {step === 1 && (
        <>
          <Card style={{ borderRadius: 16, marginBottom: 16 }}>
            <Space wrap style={{ width: '100%' }}>
              <Select
                mode="multiple"
                placeholder="Lọc theo chủ đề"
                options={topicOptions}
                value={filterTopicIds}
                onChange={(v) => { setFilterTopicIds(v); setPage(1); }}
                style={{ minWidth: 280 }}
                maxTagCount="responsive"
                allowClear
              />
              <Select
                placeholder="Độ khó"
                allowClear
                value={filterDifficulty}
                onChange={(v) => { setFilterDifficulty(v); setPage(1); }}
                style={{ width: 120 }}
                options={[
                  { value: 'EASY', label: 'Dễ' },
                  { value: 'MEDIUM', label: 'TB' },
                  { value: 'HARD', label: 'Khó' },
                ]}
              />
              <Input
                placeholder="Tìm theo nội dung..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onPressEnter={() => { setSearchActive(searchInput); setPage(1); }}
                prefix={<SearchOutlined />}
                style={{ width: 220 }}
                allowClear
                onClear={() => { setSearchInput(''); setSearchActive(''); setPage(1); }}
              />
              <Button onClick={() => { setSearchActive(searchInput); setPage(1); }}>
                Tìm
              </Button>
            </Space>
          </Card>

          <Card
            style={{ borderRadius: 16 }}
            extra={<Badge count={pickedIds.size} style={{ background: '#22c55e' }} showZero overflowCount={999}>
              <Tag color="green" style={{ padding: '4px 12px', fontSize: 14, marginRight: 8 }}>Đã chọn</Tag>
            </Badge>}
          >
            {questionsLoading ? (
              <div style={{ textAlign: 'center', padding: 40 }}><Spin /></div>
            ) : questions.length === 0 ? (
              <Empty description="Không có câu hỏi phù hợp filter" />
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {questions.map((q) => {
                  const picked = pickedIds.has(q.id);
                  return (
                    <button
                      key={q.id}
                      onClick={() => togglePick(q)}
                      style={{
                        background: picked ? '#f0fdf4' : 'white',
                        border: `2px solid ${picked ? '#22c55e' : '#e2e8f0'}`,
                        borderRadius: 12,
                        padding: 14,
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        gap: 12,
                        alignItems: 'flex-start',
                      }}
                    >
                      <Checkbox checked={picked} style={{ marginTop: 4 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                          <Tag color={DIFFICULTY_LABEL[q.difficulty]?.color}>
                            {DIFFICULTY_LABEL[q.difficulty]?.label}
                          </Tag>
                          <Tag>{q.topic.category.name} / {q.topic.name}</Tag>
                        </div>
                        <div style={{ fontSize: 14, color: '#1f2937', lineHeight: 1.5 }}>
                          {q.content.length > 200 ? q.content.slice(0, 200) + '...' : q.content}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            <div style={{ marginTop: 16, textAlign: 'center' }}>
              <Pagination
                current={page}
                total={questionsTotal}
                pageSize={20}
                onChange={setPage}
                showSizeChanger={false}
                showTotal={(t) => `Tổng ${t} câu`}
              />
            </div>
          </Card>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <Button onClick={() => setStep(0)} icon={<ArrowLeftOutlined />}>Quay lại</Button>
            <Button
              type="primary"
              size="large"
              disabled={pickedIds.size === 0}
              onClick={() => setStep(2)}
              style={{
                background: pickedIds.size === 0 ? undefined : ACCENT,
                borderColor: pickedIds.size === 0 ? undefined : ACCENT,
                borderRadius: 12,
              }}
              icon={<ArrowRightOutlined />}
              iconPosition="end"
            >
              Tiếp tục với {pickedIds.size} câu
            </Button>
          </div>
        </>
      )}

      {/* ── Step 2: Settings ────────────────────────────────────────────── */}
      {step === 2 && (
        <Card style={{ borderRadius: 16 }}>
          <div style={{ marginBottom: 24, padding: 16, background: '#f8fafc', borderRadius: 12 }}>
            <Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>Tóm tắt:</Text>
            <Title level={4} style={{ margin: 0 }}>{title}</Title>
            {description && <Paragraph style={{ marginTop: 4, marginBottom: 8 }}>{description}</Paragraph>}
            <Tag color="blue">{pickedIds.size} câu hỏi</Tag>
          </div>

          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <Text strong>Giới hạn thời gian</Text>
                  <div><Text type="secondary" style={{ fontSize: 13 }}>Đặt timer giống đề thi thật</Text></div>
                </div>
                <Switch checked={hasTimer} onChange={setHasTimer} />
              </div>
              {hasTimer && (
                <div style={{ marginTop: 12 }}>
                  <Input
                    type="number"
                    min={1}
                    max={180}
                    value={timeLimitMins}
                    onChange={(e) => setTimeLimitMins(Number(e.target.value) || 15)}
                    addonAfter="phút"
                    style={{ width: 200 }}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <Text strong>Hiện đáp án sau khi nộp</Text>
                <div><Text type="secondary" style={{ fontSize: 13 }}>Tắt nếu muốn rèn luyện không xem đáp án</Text></div>
              </div>
              <Switch checked={revealAnswersAfterSubmit} onChange={setRevealAnswersAfterSubmit} />
            </div>
          </Space>

          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 32 }}>
            <Button onClick={() => setStep(1)} icon={<ArrowLeftOutlined />}>Quay lại</Button>
            <Button
              type="primary"
              size="large"
              loading={submitting}
              onClick={handleSubmit}
              style={{ background: '#22c55e', borderColor: '#22c55e', borderRadius: 12 }}
              icon={<SaveOutlined />}
            >
              Tạo đề
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
