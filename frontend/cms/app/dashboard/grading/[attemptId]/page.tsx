'use client';

import { ArrowLeftOutlined, SaveOutlined } from '@ant-design/icons';
import { App, Button, Card, Form, Input, InputNumber, Space, Typography } from 'antd';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Eaq = { id: string; points: string; snapshot?: { content?: string; type?: string } | null };
type Detail = {
  id: string;
  scoreEarned: string | null;
  teacherComment: string | null;
  studentAnswer: unknown;
  examAttemptQuestionId: string | null;
};

type Attempt = {
  id: string;
  status: string;
  exam: { title: string };
  user?: { fullName: string; email: string };
  examAttemptQuestions: Eaq[];
  attemptDetails: Detail[];
};

export default function GradingDetailPage() {
  const params = useParams();
  const attemptId = params.attemptId as string;
  const router = useRouter();
  const { message } = App.useApp();
  const [att, setAtt] = useState<Attempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [form] = Form.useForm<{ items: Record<string, { score: number; comment?: string }> }>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Attempt>(`/attempts/${attemptId}`);
      setAtt(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được lượt thi');
    } finally {
      setLoading(false);
    }
  }, [attemptId, message]);

  useEffect(() => {
    load();
  }, [load]);

  /** Chỉ setFieldsValue sau khi <Form> đã mount (không gọi khi đang loading / chưa có att). */
  useEffect(() => {
    if (!att) return;
    const items: Record<string, { score: number; comment?: string }> = {};
    for (const d of att.attemptDetails || []) {
      const score = d.scoreEarned != null ? Number(d.scoreEarned) : 0;
      items[d.id] = { score, comment: d.teacherComment || undefined };
    }
    form.setFieldsValue({ items });
  }, [att, form]);

  const save = async () => {
    try {
      const v = await form.validateFields();
      const items = v.items || {};
      const details = Object.entries(items).map(([id, row]) => ({
        id,
        scoreEarned: row.score,
        teacherComment: row.comment,
      }));
      await apiFetch(`/attempts/${attemptId}/grade`, {
        method: 'PATCH',
        body: JSON.stringify({ details }),
      });
      message.success('Đã lưu điểm và hoàn tất chấm');
      router.push('/dashboard/grading');
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  if (loading || !att) {
    return <Typography.Text>{loading ? 'Đang tải…' : 'Không có dữ liệu'}</Typography.Text>;
  }

  const maxByDetail = (d: Detail) => {
    const eaq = att.examAttemptQuestions.find((e) => e.id === d.examAttemptQuestionId);
    return eaq ? Number(eaq.points) : 0;
  };

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => router.push('/dashboard/grading')}>
          Danh sách chờ chấm
        </Button>
      </Space>
      <Typography.Title level={4}>{att.exam.title}</Typography.Title>
      {att.user && (
        <Typography.Paragraph type="secondary">
          Học viên: {att.user.fullName} ({att.user.email}) — {att.status}
        </Typography.Paragraph>
      )}

      <Form form={form} layout="vertical">
        {(att.attemptDetails || []).map((d) => {
          const eaq = att.examAttemptQuestions.find((e) => e.id === d.examAttemptQuestionId);
          const content = eaq?.snapshot?.content?.slice(0, 500) || '—';
          const max = maxByDetail(d);
          return (
            <Card key={d.id} size="small" style={{ marginBottom: 12 }} title={eaq?.snapshot?.type || 'Câu hỏi'}>
              <Typography.Paragraph style={{ whiteSpace: 'pre-wrap' }}>{content}</Typography.Paragraph>
              <Typography.Text type="secondary">Đáp án học viên (JSON):</Typography.Text>
              <pre style={{ fontSize: 12, background: '#f5f5f5', padding: 8 }}>{JSON.stringify(d.studentAnswer, null, 2)}</pre>
              <Form.Item label={`Điểm (tối đa ${max})`} name={['items', d.id, 'score']} rules={[{ required: true }]}>
                <InputNumber min={0} max={max} step={0.25} style={{ width: '100%' }} />
              </Form.Item>
              <Form.Item label="Nhận xét" name={['items', d.id, 'comment']}>
                <Input.TextArea rows={2} />
              </Form.Item>
            </Card>
          );
        })}
        <Button type="primary" icon={<SaveOutlined />} size="large" onClick={save}>
          Lưu & hoàn tất chấm
        </Button>
      </Form>
    </div>
  );
}
