'use client';

import {
  ArrowLeftOutlined,
  PlusOutlined,
  RocketOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Collapse,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  message,
} from 'antd';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type PoolGroup = {
  id: string;
  code: string;
  pickCount: number;
  members: { question: { id: string; content: string; type: string } }[];
};

type ExamSection = {
  id: string;
  orderIndex: number;
  code: string;
  title: string;
  examQuestionGroups?: PoolGroup[];
};

type ExamDetail = {
  id: string;
  title: string;
  instruction: string | null;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  isDynamic?: boolean;
  matrixConfig?: { rows?: { topicId: string; count: number; points?: number }[] };
  sections: ExamSection[];
  examQuestions: {
    id: string;
    orderIndex: number;
    points: string;
    questionId: string | null;
    groupId: string | null;
    section: { id: string; code: string; title: string };
    question: { id: string; content: string; type: string } | null;
    group: { id: string; code: string; pickCount: number } | null;
  }[];
};

type QOpt = { id: string; content: string; type: string };

const EXAM_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Nháp',
  PUBLISHED: 'Đã xuất bản',
  ARCHIVED: 'Lưu trữ',
};

const ATTEMPT_STATUS_LABELS: Record<string, string> = {
  IN_PROGRESS: 'Đang làm',
  SUBMITTED: 'Đã nộp',
  PENDING_GRADING: 'Chờ chấm',
  COMPLETED: 'Hoàn thành',
  EXPIRED: 'Hết giờ',
};

export default function ExamDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [questions, setQuestions] = useState<QOpt[]>([]);
  const [attempts, setAttempts] = useState<{ id: string; status: string; user: { fullName: string }; startTime: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [secOpen, setSecOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);
  const [secForm] = Form.useForm<{ orderIndex: number; code: string; title: string; instruction?: string }>();
  const [slotForm] = Form.useForm<{ sectionId: string; orderIndex: number; points: number; questionId: string }>();
  const [groupForm] = Form.useForm<{ code: string; pickCount: number }>();
  const [memberForm] = Form.useForm<{ questionId: string }>();
  const [poolSlotForm] = Form.useForm<{ sectionId: string; orderIndex: number; points: number; groupId: string }>();
  const [groupOpen, setGroupOpen] = useState(false);
  const [poolSectionId, setPoolSectionId] = useState<string | null>(null);
  const [memberOpen, setMemberOpen] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [poolSlotOpen, setPoolSlotOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [e, q, att] = await Promise.all([
        apiFetch<ExamDetail>(`/exams/${id}`),
        apiFetch<QOpt[]>('/questions'),
        apiFetch<{ id: string; status: string; user: { fullName: string }; startTime: string }[]>(`/exams/${id}/attempts`),
      ]);
      setExam(e);
      setQuestions(q);
      setAttempts(att);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được đề');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const publish = async () => {
    try {
      await apiFetch(`/exams/${id}/publish`, { method: 'POST' });
      message.success('Đã xuất bản');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không xuất bản được');
    }
  };

  const addSection = async () => {
    try {
      const v = await secForm.validateFields();
      await apiFetch(`/exams/${id}/sections`, {
        method: 'POST',
        body: JSON.stringify(v),
      });
      message.success('Đã thêm phần');
      setSecOpen(false);
      secForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const addSlot = async () => {
    try {
      const v = await slotForm.validateFields();
      await apiFetch(`/exams/${id}/exam-questions`, {
        method: 'POST',
        body: JSON.stringify({
          sectionId: v.sectionId,
          orderIndex: v.orderIndex,
          points: v.points,
          questionId: v.questionId,
        }),
      });
      message.success('Đã thêm câu vào đề');
      setSlotOpen(false);
      slotForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const removeSlot = async (slotId: string) => {
    try {
      await apiFetch(`/exams/exam-questions/${slotId}`, { method: 'DELETE' });
      message.success('Đã xóa slot');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const addPoolGroup = async () => {
    if (!poolSectionId) return;
    try {
      const v = await groupForm.validateFields();
      await apiFetch(`/exams/sections/${poolSectionId}/groups`, {
        method: 'POST',
        body: JSON.stringify(v),
      });
      message.success('Đã tạo pool');
      setGroupOpen(false);
      setPoolSectionId(null);
      groupForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const addPoolMember = async () => {
    if (!activeGroupId) return;
    try {
      const v = await memberForm.validateFields();
      await apiFetch(`/exams/groups/${activeGroupId}/members`, {
        method: 'POST',
        body: JSON.stringify(v),
      });
      message.success('Đã thêm câu vào pool');
      setMemberOpen(false);
      setActiveGroupId(null);
      memberForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const removePoolMember = async (groupId: string, questionId: string) => {
    try {
      await apiFetch(`/exams/groups/${groupId}/members/${questionId}`, { method: 'DELETE' });
      message.success('Đã gỡ câu khỏi pool');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const addPoolSlot = async () => {
    try {
      const v = await poolSlotForm.validateFields();
      await apiFetch(`/exams/${id}/exam-questions`, {
        method: 'POST',
        body: JSON.stringify({
          sectionId: v.sectionId,
          orderIndex: v.orderIndex,
          points: v.points,
          groupId: v.groupId,
        }),
      });
      message.success('Đã thêm slot lấy ngẫu nhiên từ pool');
      setPoolSlotOpen(false);
      poolSlotForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  if (!exam && !loading) {
    return (
      <Typography.Text type="danger">Không tìm thấy đề — <Link href="/dashboard/exams">Quay lại</Link></Typography.Text>
    );
  }

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => router.push('/dashboard/exams')}>
          Danh sách
        </Button>
        {exam && (
          <>
            <Tag color={exam.status === 'PUBLISHED' ? 'green' : exam.status === 'DRAFT' ? 'default' : 'orange'}>
              {EXAM_STATUS_LABELS[exam.status] ?? exam.status}
            </Tag>
            <Typography.Title level={4} style={{ margin: 0 }}>
              {exam.title}
            </Typography.Title>
          </>
        )}
      </Space>

      {exam && (
        <Typography.Paragraph type="secondary">{exam.instruction}</Typography.Paragraph>
      )}

      <Space wrap style={{ marginBottom: 16 }}>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setSecOpen(true)}>
          Thêm phần thi
        </Button>
        <Button icon={<PlusOutlined />} onClick={() => setSlotOpen(true)} disabled={!exam?.sections.length}>
          Gắn câu hỏi vào đề
        </Button>
        <Button icon={<PlusOutlined />} onClick={() => setPoolSlotOpen(true)} disabled={!exam?.sections.length}>
          Slot pool (random)
        </Button>
        <Button icon={<RocketOutlined />} onClick={publish} disabled={exam?.status === 'PUBLISHED'}>
          Xuất bản
        </Button>
      </Space>

      {exam?.isDynamic && (
        <Typography.Paragraph type="secondary">
          <strong>Đề động:</strong> cấu hình <code>matrix_config</code> trên đề (JSON) dạng{' '}
          <code>{`{ "rows": [ { "topicId": "uuid", "count": 3, "points": 1 } ] }`}</code> — khi Start sẽ random câu theo
          topic. Cần ít nhất một phần thi.
        </Typography.Paragraph>
      )}

      {exam && (
        <Collapse
          style={{ marginBottom: 24 }}
          items={[
            {
              key: 'sections',
              label: (
                <>
                  <UnorderedListOutlined /> Phần thi ({exam.sections.length})
                </>
              ),
              children: (
                <Table
                  size="small"
                  rowKey="id"
                  pagination={false}
                  dataSource={[...exam.sections].sort((a, b) => a.orderIndex - b.orderIndex)}
                  columns={[
                    { title: 'TT', dataIndex: 'orderIndex', width: 60 },
                    { title: 'Mã', dataIndex: 'code' },
                    { title: 'Tên', dataIndex: 'title' },
                  ]}
                />
              ),
            },
          ]}
        />
      )}

      {exam && (
        <Card title="Pool câu theo phần" style={{ marginBottom: 24 }} size="small">
          <Typography.Paragraph type="secondary">
            Tạo nhóm pool trong từng phần, thêm câu vào nhóm, rồi thêm «slot pool» vào đề để mỗi lượt thi random đúng số
            câu.
          </Typography.Paragraph>
          {(exam.sections || []).map((sec) => (
            <div key={sec.id} style={{ marginBottom: 16 }}>
              <Space wrap style={{ marginBottom: 8 }}>
                <Typography.Text strong>
                  {sec.code} — {sec.title}
                </Typography.Text>
                <Button
                  size="small"
                  type="primary"
                  onClick={() => {
                    setPoolSectionId(sec.id);
                    setGroupOpen(true);
                  }}
                >
                  Tạo pool mới
                </Button>
              </Space>
              <Table
                size="small"
                rowKey="id"
                pagination={false}
                dataSource={sec.examQuestionGroups || []}
                columns={[
                  { title: 'Mã pool', dataIndex: 'code' },
                  { title: 'Lấy', dataIndex: 'pickCount', width: 70 },
                  {
                    title: 'Câu trong pool',
                    render: (_, g: PoolGroup) => (
                      <ul style={{ margin: 0, paddingLeft: 16 }}>
                        {(g.members || []).map((m) => (
                          <li key={m.question.id}>
                            {m.question.type}: {m.question.content.slice(0, 50)}…{' '}
                            <Button type="link" size="small" danger onClick={() => removePoolMember(g.id, m.question.id)}>
                              Gỡ
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                  {
                    title: '',
                    width: 140,
                    render: (_, g: PoolGroup) => (
                      <Button
                        size="small"
                        onClick={() => {
                          setActiveGroupId(g.id);
                          setMemberOpen(true);
                        }}
                      >
                        Thêm câu
                      </Button>
                    ),
                  },
                ]}
              />
            </div>
          ))}
        </Card>
      )}

      <Card title="Slot câu trong đề" loading={loading}>
        <Table
          rowKey="id"
          loading={loading}
          dataSource={exam?.examQuestions || []}
          pagination={{ pageSize: 15 }}
          columns={[
            { title: 'Phần', render: (_, r) => r.section?.code },
            { title: 'TT', dataIndex: 'orderIndex', width: 60 },
            {
              title: 'Câu / Pool',
              render: (_, r) =>
                r.question ? (
                  <span>{r.question.content.slice(0, 80)}…</span>
                ) : r.group ? (
                  <Tag>Pool {r.group.code} (lấy {r.group.pickCount})</Tag>
                ) : (
                  '—'
                ),
            },
            { title: 'Điểm', dataIndex: 'points', width: 80 },
            {
              title: '',
              width: 90,
              render: (_, r) => (
                <Button size="small" danger onClick={() => removeSlot(r.id)}>
                  Xóa
                </Button>
              ),
            },
          ]}
        />
      </Card>

      <Card title="Lượt thi gần đây" style={{ marginTop: 24 }} loading={loading}>
        <Table
          rowKey="id"
          size="small"
          dataSource={attempts}
          pagination={{ pageSize: 8 }}
          columns={[
            { title: 'Học viên', dataIndex: ['user', 'fullName'] },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              render: (s: string) => <Tag>{ATTEMPT_STATUS_LABELS[s] ?? s}</Tag>,
            },
            { title: 'Bắt đầu', dataIndex: 'startTime' },
          ]}
        />
      </Card>

      <Modal title="Thêm phần thi" open={secOpen} onCancel={() => setSecOpen(false)} onOk={addSection} okText="Thêm" destroyOnClose>
        <Form form={secForm} layout="vertical" initialValues={{ orderIndex: 0 }}>
          <Form.Item name="orderIndex" label="Thứ tự" rules={[{ required: true }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="code" label="Mã phần" rules={[{ required: true }]}>
            <Input placeholder="VD: TN" />
          </Form.Item>
          <Form.Item name="title" label="Tên phần" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="instruction" label="Hướng dẫn">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="Tạo pool trong phần" open={groupOpen} onCancel={() => setGroupOpen(false)} onOk={addPoolGroup} okText="Tạo" destroyOnClose>
        <Form form={groupForm} layout="vertical" initialValues={{ pickCount: 1 }}>
          <Form.Item name="code" label="Mã pool" rules={[{ required: true }]}>
            <Input placeholder="VD: P01" />
          </Form.Item>
          <Form.Item name="pickCount" label="Số câu lấy random mỗi lượt" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="Thêm câu vào pool" open={memberOpen} onCancel={() => setMemberOpen(false)} onOk={addPoolMember} okText="Thêm" destroyOnClose>
        <Form form={memberForm} layout="vertical">
          <Form.Item name="questionId" label="Câu hỏi" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={questions.map((q) => ({
                value: q.id,
                label: `${q.type} — ${q.content.slice(0, 60)}…`,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="Slot pool (random từ nhóm)" open={poolSlotOpen} onCancel={() => setPoolSlotOpen(false)} onOk={addPoolSlot} okText="Thêm" destroyOnClose>
        <Form form={poolSlotForm} layout="vertical" initialValues={{ orderIndex: 0, points: 1 }}>
          <Form.Item name="sectionId" label="Phần thi" rules={[{ required: true }]}>
            <Select
              options={(exam?.sections || []).map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.title}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="groupId" label="Pool" rules={[{ required: true }]}>
            <Select
              options={(exam?.sections || [])
                .flatMap((s) => (s.examQuestionGroups || []).map((g) => ({ ...g, sec: s.code })))
                .map((g) => ({
                  value: g.id,
                  label: `${g.sec} / ${g.code} (lấy ${g.pickCount})`,
                }))}
            />
          </Form.Item>
          <Form.Item name="orderIndex" label="Thứ tự trong phần" rules={[{ required: true }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="points" label="Điểm mỗi câu được chọn" rules={[{ required: true }]}>
            <InputNumber min={0} step={0.25} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal title="Gắn câu cố định vào đề" open={slotOpen} onCancel={() => setSlotOpen(false)} onOk={addSlot} okText="Thêm" destroyOnClose>
        <Form form={slotForm} layout="vertical" initialValues={{ orderIndex: 0, points: 1 }}>
          <Form.Item name="sectionId" label="Phần thi" rules={[{ required: true }]}>
            <Select
              options={(exam?.sections || []).map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.title}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="orderIndex" label="Thứ tự trong phần" rules={[{ required: true }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="points" label="Điểm" rules={[{ required: true }]}>
            <InputNumber min={0} step={0.25} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="questionId" label="Câu hỏi" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={questions.map((q) => ({
                value: q.id,
                label: `${q.type} — ${q.content.slice(0, 60)}…`,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
