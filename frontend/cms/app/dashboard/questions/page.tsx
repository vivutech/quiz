'use client';

import {
  Button,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { DIFFICULTIES, QUESTION_TYPES } from '@/lib/constants';

type TopicOption = { id: string; name: string; category?: { name: string } };
type TagRow = { id: string; name: string };
type QuestionRow = {
  id: string;
  topicId: string;
  type: string;
  content: string;
  difficulty: string;
  topic?: TopicOption;
  questionTags?: { tag: TagRow }[];
};

const QUESTION_TYPE_LABELS: Record<(typeof QUESTION_TYPES)[number], string> = {
  SINGLE_CHOICE: 'Trắc nghiệm 1 đáp án',
  MULTI_CHOICE: 'Trắc nghiệm nhiều đáp án',
  ESSAY: 'Tự luận',
  LISTENING_MC: 'Nghe - trắc nghiệm',
  READING_MC: 'Đọc - trắc nghiệm',
  ERROR_IDENTIFICATION: 'Tìm lỗi',
  OFFICE_TASK: 'Bài tập Office',
};

const DIFFICULTY_LABELS: Record<(typeof DIFFICULTIES)[number], string> = {
  EASY: 'Dễ',
  MEDIUM: 'Trung bình',
  HARD: 'Khó',
};

function safeJsonStringify(v: unknown) {
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return '';
  }
}

function parseJsonField(raw: string | undefined, label: string): unknown {
  if (raw === undefined || raw.trim() === '') return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${label} không phải JSON hợp lệ`);
  }
}

export default function QuestionsPage() {
  const [rows, setRows] = useState<QuestionRow[]>([]);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionRow | null>(null);
  const [form] = Form.useForm<{
    topicId: string;
    type: string;
    difficulty: string;
    content: string;
    optionsRaw: string;
    correctAnswerRaw: string;
    sampleAnswer?: string;
    explanation?: string;
    tagIds?: string[];
  }>();

  const loadMeta = useCallback(async () => {
    const [t, g] = await Promise.all([
      apiFetch<TopicOption[]>('/topics'),
      apiFetch<TagRow[]>('/tags'),
    ]);
    setTopics(t);
    setTags(g);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<QuestionRow[]>('/questions');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMeta().catch(() => undefined);
  }, [loadMeta]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      optionsRaw: '["A","B","C","D"]',
      correctAnswerRaw: '"B"',
      tagIds: [],
    });
    setOpen(true);
  };

  const openEdit = (r: QuestionRow) => {
    setEditing(r);
    const full = rows.find((x) => x.id === r.id);
    apiFetch<QuestionRow & { options?: unknown; correctAnswer?: unknown; sampleAnswer?: string; explanation?: string }>(
      `/questions/${r.id}`,
    )
      .then((q) => {
        form.setFieldsValue({
          topicId: q.topicId,
          type: q.type,
          difficulty: q.difficulty,
          content: q.content,
          optionsRaw: q.options !== undefined ? safeJsonStringify(q.options) : '',
          correctAnswerRaw: q.correctAnswer !== undefined ? safeJsonStringify(q.correctAnswer) : '',
          sampleAnswer: (q as { sampleAnswer?: string }).sampleAnswer,
          explanation: (q as { explanation?: string }).explanation,
          tagIds: full?.questionTags?.map((qt) => qt.tag.id) || [],
        });
        setOpen(true);
      })
      .catch((e) => message.error(e instanceof Error ? e.message : 'Không tải được câu hỏi'));
  };

  const onSubmit = async () => {
    const v = await form.validateFields();
    try {
      const options = parseJsonField(v.optionsRaw, 'Phương án');
      const correctAnswer = parseJsonField(v.correctAnswerRaw, 'Đáp án đúng');
      const body = {
        topicId: v.topicId,
        type: v.type,
        difficulty: v.difficulty,
        content: v.content,
        options,
        correctAnswer,
        sampleAnswer: v.sampleAnswer,
        explanation: v.explanation,
        tagIds: v.tagIds?.length ? v.tagIds : undefined,
      };
      if (editing) {
        await apiFetch(`/questions/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/questions', { method: 'POST', body: JSON.stringify(body) });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const onDelete = (r: QuestionRow) => {
    Modal.confirm({
      title: 'Xóa câu hỏi?',
      content: r.content.slice(0, 120),
      okType: 'danger',
      width: 520,
      onOk: async () => {
        await apiFetch(`/questions/${r.id}`, { method: 'DELETE' });
        message.success('Đã xóa');
        load();
      },
    });
  };

  return (
    <div>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Ngân hàng câu hỏi
        </Typography.Title>
        <Button type="primary" onClick={openCreate}>
          Thêm câu hỏi
        </Button>
      </Space>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        scroll={{ x: true }}
        columns={[
          {
            title: 'Nội dung',
            dataIndex: 'content',
            key: 'content',
            ellipsis: true,
            width: 360,
          },
          {
            title: 'Loại',
            dataIndex: 'type',
            key: 'type',
            width: 140,
            render: (t: string) => (
              <Tag>{(QUESTION_TYPE_LABELS as Record<string, string>)[t] ?? t}</Tag>
            ),
          },
          {
            title: 'Độ khó',
            dataIndex: 'difficulty',
            key: 'difficulty',
            width: 100,
            render: (d: string) => (DIFFICULTY_LABELS as Record<string, string>)[d] ?? d,
          },
          {
            title: 'Chủ đề',
            key: 'topic',
            render: (_, r) => (r.topic?.category?.name ? `${r.topic.category.name} / ${r.topic.name}` : r.topic?.name) || '—',
          },
          {
            title: '',
            key: 'actions',
            width: 160,
            fixed: 'right',
            render: (_, r) => (
              <Space>
                <Button size="small" onClick={() => openEdit(r)}>
                  Sửa
                </Button>
                <Button size="small" danger onClick={() => onDelete(r)}>
                  Xóa
                </Button>
              </Space>
            ),
          },
        ]}
      />
      <Modal
        title={editing ? 'Sửa câu hỏi' : 'Thêm câu hỏi'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        width={720}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="topicId" label="Chủ đề" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={topics.map((t) => ({
                value: t.id,
                label: t.category ? `${t.category.name} / ${t.name}` : t.name,
              }))}
            />
          </Form.Item>
          <Form.Item name="type" label="Loại câu" rules={[{ required: true }]}>
            <Select
              options={QUESTION_TYPES.map((x) => ({
                value: x,
                label: QUESTION_TYPE_LABELS[x] ?? x,
              }))}
            />
          </Form.Item>
          <Form.Item name="difficulty" label="Độ khó" rules={[{ required: true }]}>
            <Select
              options={DIFFICULTIES.map((x) => ({
                value: x,
                label: DIFFICULTY_LABELS[x] ?? x,
              }))}
            />
          </Form.Item>
          <Form.Item name="content" label="Nội dung" rules={[{ required: true }]}>
            <Input.TextArea rows={4} />
          </Form.Item>
          <Form.Item name="optionsRaw" label="Phương án (JSON) — VD: [&quot;A&quot;,&quot;B&quot;,&quot;C&quot;,&quot;D&quot;]">
            <Input.TextArea rows={4} placeholder='["A","B","C","D"]' />
          </Form.Item>
          <Form.Item name="correctAnswerRaw" label="Đáp án đúng (JSON) — VD: &quot;B&quot; hoặc [&quot;A&quot;,&quot;C&quot;]">
            <Input.TextArea rows={2} placeholder='"B"' />
          </Form.Item>
          <Form.Item name="sampleAnswer" label="Đáp án mẫu / Rubric (tự luận)">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="explanation" label="Lời giải chi tiết">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="tagIds" label="Tags">
            <Select mode="multiple" allowClear options={tags.map((t) => ({ value: t.id, label: t.name }))} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
