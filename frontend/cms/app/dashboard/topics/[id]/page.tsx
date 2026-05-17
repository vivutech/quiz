'use client';

/**
 * Trang chi tiết Môn học (Subject) — P-B redesign.
 *
 * 3 tabs:
 *   1. Chương      — CRUD chapter của môn (replaces drawer)
 *   2. Câu hỏi     — list câu hỏi của môn, filter theo chương + nút tạo nhanh
 *   3. Cài đặt     — edit subject (name, code, description, icon, cover)
 *
 * Replace cho UX cũ: trước đây phải mở Drawer side-panel chật chội từ topics list.
 */

import {
  ArrowLeftOutlined,
  BookOutlined,
  DeleteOutlined,
  EditOutlined,
  PartitionOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import {
  App,
  Badge,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

type ChapterStatus = 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';

type ChapterRow = {
  id: string;
  subjectId: string;
  code: string;
  name: string;
  description?: string | null;
  orderIndex: number;
  isDefault: boolean;
  status: ChapterStatus;
  questionCount: number;
  createdAt: string;
  updatedAt: string;
};

type SubjectDetail = {
  id: string;
  categoryId: string;
  code: string | null;
  name: string;
  slug?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  iconCode?: string | null;
  followerCount?: number;
  status?: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
  category?: { id: string; name: string };
  _count?: { followers: number; chapters?: number; questions?: number };
};

type QuestionMini = {
  id: string;
  type: string;
  difficulty: string;
  content: string;
  chapterId?: string | null;
  lifecycleState?: string;
};

const STATUS_LABEL: Record<ChapterStatus, { label: string; color: string }> = {
  ACTIVE: { label: 'Đang dùng', color: 'green' },
  HIDDEN: { label: 'Đã ẩn', color: 'orange' },
  ARCHIVED: { label: 'Lưu trữ', color: 'red' },
};

export default function SubjectDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const subjectId = params?.id;
  const { message, modal } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['topics:write']);

  const [subject, setSubject] = useState<SubjectDetail | null>(null);
  const [loading, setLoading] = useState(true);

  // ── Tab: Chương ────────────────────────────────────────────────────────
  const [chapters, setChapters] = useState<ChapterRow[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [chapterStatusFilter, setChapterStatusFilter] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [chapterModalOpen, setChapterModalOpen] = useState(false);
  const [editingChapter, setEditingChapter] = useState<ChapterRow | null>(null);
  const [chapterForm] = Form.useForm<{
    code?: string;
    name: string;
    description?: string;
    orderIndex?: number;
    status: ChapterStatus;
  }>();

  // ── Tab: Câu hỏi ──────────────────────────────────────────────────────
  const [questions, setQuestions] = useState<QuestionMini[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionChapterFilter, setQuestionChapterFilter] = useState<string | undefined>();

  // ── Loaders ───────────────────────────────────────────────────────────
  const loadSubject = useCallback(async () => {
    if (!subjectId) return;
    setLoading(true);
    try {
      const data = await apiFetch<SubjectDetail>(`/topics/${subjectId}`);
      setSubject(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được môn học');
    } finally {
      setLoading(false);
    }
  }, [subjectId, message]);

  const loadChapters = useCallback(async () => {
    if (!subjectId) return;
    setChaptersLoading(true);
    try {
      const res = await apiFetch<{ items: ChapterRow[]; total: number }>(
        `/chapters?subjectId=${subjectId}&status=${chapterStatusFilter}`,
      );
      setChapters(res.items);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải chương');
    } finally {
      setChaptersLoading(false);
    }
  }, [subjectId, chapterStatusFilter, message]);

  const loadQuestions = useCallback(async () => {
    if (!subjectId) return;
    setQuestionsLoading(true);
    try {
      // Existing endpoint accepts topicId — use it
      const res = await apiFetch<QuestionMini[]>(
        `/questions?topicId=${subjectId}&limit=200`,
      );
      setQuestions(Array.isArray(res) ? res : []);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải câu hỏi');
    } finally {
      setQuestionsLoading(false);
    }
  }, [subjectId, message]);

  useEffect(() => {
    void loadSubject();
  }, [loadSubject]);

  useEffect(() => {
    void loadChapters();
  }, [loadChapters]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  // ── Chapter CRUD ──────────────────────────────────────────────────────
  // Note: setFieldsValue chỉ gọi sau khi Form đã mount (qua useEffect bên dưới)
  // để tránh warning "Instance created by useForm is not connected to any Form element"
  const openCreateChapter = () => {
    setEditingChapter(null);
    setChapterModalOpen(true);
  };

  const openEditChapter = (r: ChapterRow) => {
    setEditingChapter(r);
    setChapterModalOpen(true);
  };

  // Sync form values sau khi Modal mở + Form đã render
  useEffect(() => {
    if (!chapterModalOpen) return;
    chapterForm.resetFields();
    if (editingChapter) {
      chapterForm.setFieldsValue({
        code: editingChapter.code,
        name: editingChapter.name,
        description: editingChapter.description ?? '',
        orderIndex: editingChapter.orderIndex,
        status: editingChapter.status,
      });
    } else {
      chapterForm.setFieldsValue({ status: 'ACTIVE', orderIndex: chapters.length });
    }
  }, [chapterModalOpen, editingChapter, chapterForm, chapters.length]);

  const onSubmitChapter = async () => {
    try {
      const v = await chapterForm.validateFields();
      if (editingChapter) {
        await apiFetch(`/chapters/${editingChapter.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: v.name.trim(),
            description: v.description?.trim() || null,
            orderIndex: v.orderIndex ?? 0,
            status: v.status,
          }),
        });
        message.success('Đã cập nhật chương');
      } else {
        await apiFetch('/chapters', {
          method: 'POST',
          body: JSON.stringify({
            subjectId,
            code: v.code?.trim() || undefined,
            name: v.name.trim(),
            description: v.description?.trim() || null,
            orderIndex: v.orderIndex ?? 0,
            status: v.status,
          }),
        });
        message.success('Đã tạo chương');
      }
      setChapterModalOpen(false);
      await Promise.all([loadChapters(), loadSubject()]);
    } catch (e) {
      if ((e as { errorFields?: unknown }).errorFields) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    }
  };

  const onDeleteChapter = (r: ChapterRow) => {
    if (r.isDefault) {
      message.warning('Không thể xoá chương mặc định');
      return;
    }
    // P2-8: nếu chapter có câu hỏi, gợi ý "Chuyển hết sang Chưa phân loại rồi xoá" — 1 click
    if (r.questionCount > 0) {
      const defaultChapter = chapters.find((c) => c.isDefault);
      modal.confirm({
        title: `Xoá chương "${r.name}"?`,
        content: (
          <div>
            <p>Chương này còn <strong>{r.questionCount} câu hỏi</strong>. Bạn có muốn:</p>
            <ul style={{ paddingLeft: 20, marginBottom: 0 }}>
              <li>
                Chuyển hết câu hỏi sang chương <strong>{defaultChapter?.name ?? 'Chưa phân loại'}</strong> rồi xoá chương này, hoặc
              </li>
              <li>Huỷ để tự sắp xếp lại bằng bulk-move?</li>
            </ul>
          </div>
        ),
        okText: `Chuyển ${r.questionCount} câu + Xoá`,
        cancelText: 'Huỷ',
        okType: 'danger',
        width: 520,
        async onOk() {
          if (!defaultChapter) {
            message.error('Không tìm thấy chương mặc định');
            return;
          }
          try {
            // 1. Fetch question ids in this chapter
            const qres = await apiFetch<QuestionMini[]>(
              `/questions?topicId=${subjectId}&limit=500`,
            );
            const idsToMove = (Array.isArray(qres) ? qres : [])
              .filter((q) => q.chapterId === r.id)
              .map((q) => q.id);
            if (idsToMove.length > 0) {
              // 2. Bulk move to default
              await apiFetch('/questions/bulk-move', {
                method: 'POST',
                body: JSON.stringify({
                  questionIds: idsToMove,
                  targetChapterId: defaultChapter.id,
                }),
              });
            }
            // 3. Delete chapter
            await apiFetch(`/chapters/${r.id}`, { method: 'DELETE' });
            message.success(`Đã chuyển ${idsToMove.length} câu và xoá chương`);
            await Promise.all([loadChapters(), loadQuestions(), loadSubject()]);
          } catch (e) {
            message.error(e instanceof Error ? e.message : 'Thao tác thất bại');
          }
        },
      });
      return;
    }
    modal.confirm({
      title: `Xoá chương "${r.name}"?`,
      content: 'Chương này không có câu hỏi. Xoá sẽ không thể hoàn tác.',
      okText: 'Xoá',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      async onOk() {
        try {
          await apiFetch(`/chapters/${r.id}`, { method: 'DELETE' });
          message.success('Đã xoá');
          await loadChapters();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Xoá thất bại');
        }
      },
    });
  };

  // ── Quick action: tạo câu hỏi vào chương cụ thể ───────────────────────
  const openCreateQuestionInChapter = (chapter: ChapterRow) => {
    // Deep-link tới /dashboard/questions?topicId=X&chapterId=Y với flag mở modal
    router.push(
      `/dashboard/questions?topicId=${subjectId}&chapterId=${chapter.id}&action=create`,
    );
  };

  // ── Derived ───────────────────────────────────────────────────────────
  const filteredQuestions = useMemo(() => {
    if (!questionChapterFilter) return questions;
    return questions.filter((q) => q.chapterId === questionChapterFilter);
  }, [questions, questionChapterFilter]);

  const chapterOptionsForFilter = useMemo(
    () =>
      chapters.map((c) => ({
        value: c.id,
        label: `${c.code} — ${c.name}${c.isDefault ? ' (mặc định)' : ''}`,
      })),
    [chapters],
  );

  // ── Render ────────────────────────────────────────────────────────────
  if (loading || !subject) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
        <Spin size="large" />
      </div>
    );
  }

  return (
    <DashboardListShell
      icon={<BookOutlined />}
      title={subject.name}
      description={
        subject.description ||
        `Môn học thuộc lĩnh vực ${subject.category?.name ?? '—'}. Quản lý chương và câu hỏi trong môn.`
      }
      headerExtra={
        <>
          <Link href="/dashboard/topics">
            <Button icon={<ArrowLeftOutlined />}>Quay lại danh sách</Button>
          </Link>
          <Button icon={<ReloadOutlined />} onClick={() => { void loadChapters(); void loadQuestions(); }}>
            Làm mới
          </Button>
        </>
      }
      wrapTableCard={false}
    >
      <Tabs
        defaultActiveKey="chapters"
        size="large"
        items={[
          {
            key: 'chapters',
            label: (
              <Space size={6}>
                <PartitionOutlined />
                Chương
                <Badge count={subject._count?.chapters ?? chapters.length} color="#1d8fcf" showZero overflowCount={999} />
              </Space>
            ),
            children: (
              <Card variant="borderless" styles={{ body: { padding: '20px 24px' } }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
                  <Space>
                    <Typography.Text strong>Hiển thị:</Typography.Text>
                    <Select
                      value={chapterStatusFilter}
                      onChange={setChapterStatusFilter}
                      style={{ width: 160 }}
                      options={[
                        { value: 'ACTIVE', label: 'Đang dùng' },
                        { value: 'ALL', label: 'Tất cả' },
                      ]}
                    />
                  </Space>
                  {canWrite && (
                    <Button type="primary" icon={<PlusOutlined />} onClick={openCreateChapter}>
                      Thêm chương
                    </Button>
                  )}
                </div>
                <Table<ChapterRow>
                  rowKey="id"
                  dataSource={chapters}
                  loading={chaptersLoading}
                  pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `${t} chương` }}
                  size="middle"
                  columns={[
                    { title: '#', dataIndex: 'orderIndex', width: 60, align: 'center' },
                    {
                      title: 'Mã',
                      dataIndex: 'code',
                      width: 100,
                      render: (code: string, r) => (
                        <Space size={4}>
                          <code style={{ background: '#f5f5f5', padding: '2px 6px', borderRadius: 4 }}>{code}</code>
                          {r.isDefault && <Tag color="blue">Mặc định</Tag>}
                        </Space>
                      ),
                    },
                    { title: 'Tên chương', dataIndex: 'name', ellipsis: true },
                    {
                      title: 'Câu hỏi',
                      dataIndex: 'questionCount',
                      width: 100,
                      align: 'center',
                      render: (n: number) => (
                        <span style={{ fontVariantNumeric: 'tabular-nums' }}>{n.toLocaleString('vi-VN')}</span>
                      ),
                    },
                    {
                      title: 'Trạng thái',
                      dataIndex: 'status',
                      width: 130,
                      render: (s: ChapterStatus) => {
                        const { label, color } = STATUS_LABEL[s];
                        return <Tag color={color}>{label}</Tag>;
                      },
                    },
                    {
                      title: 'Thao tác',
                      key: 'actions',
                      width: 140,
                      fixed: 'right',
                      render: (_, r) => (
                        <Space size={4} wrap={false}>
                          {canWrite && (
                            <Tooltip title="Thêm câu hỏi vào chương này">
                              <Button
                                size="small"
                                type="primary"
                                icon={<PlusOutlined />}
                                onClick={() => openCreateQuestionInChapter(r)}
                                style={{ background: '#10b981', borderColor: '#10b981' }}
                              />
                            </Tooltip>
                          )}
                          {canWrite && (
                            <Tooltip title="Sửa chương">
                              <Button size="small" icon={<EditOutlined />} onClick={() => openEditChapter(r)} />
                            </Tooltip>
                          )}
                          {canWrite && (
                            <Tooltip title={r.isDefault ? 'Không thể xoá chương mặc định' : 'Xoá chương'}>
                              <Button
                                size="small"
                                danger
                                icon={<DeleteOutlined />}
                                onClick={() => onDeleteChapter(r)}
                                disabled={r.isDefault}
                              />
                            </Tooltip>
                          )}
                        </Space>
                      ),
                    },
                  ]}
                  locale={{
                    emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có chương nào" />,
                  }}
                />
              </Card>
            ),
          },
          {
            key: 'questions',
            label: (
              <Space size={6}>
                <QuestionCircleOutlined />
                Câu hỏi
                <Badge count={subject._count?.questions ?? questions.length} color="#7c3aed" showZero overflowCount={999} />
              </Space>
            ),
            children: (
              <Card variant="borderless" styles={{ body: { padding: '20px 24px' } }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
                  <Space>
                    <Typography.Text strong>Lọc theo chương:</Typography.Text>
                    <Select
                      allowClear
                      placeholder="Tất cả chương"
                      style={{ width: 280 }}
                      value={questionChapterFilter}
                      onChange={setQuestionChapterFilter}
                      options={chapterOptionsForFilter}
                      showSearch
                      optionFilterProp="label"
                    />
                  </Space>
                  {canWrite && (
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => router.push(`/dashboard/questions?topicId=${subjectId}&action=create`)}
                    >
                      Thêm câu hỏi (auto-fill môn)
                    </Button>
                  )}
                </div>
                <Table<QuestionMini>
                  rowKey="id"
                  dataSource={filteredQuestions}
                  loading={questionsLoading}
                  pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `${t} câu hỏi` }}
                  size="middle"
                  columns={[
                    { title: 'Loại', dataIndex: 'type', width: 130, render: (t: string) => <Tag>{t}</Tag> },
                    { title: 'Độ khó', dataIndex: 'difficulty', width: 100, render: (d: string) => <Tag>{d}</Tag> },
                    {
                      title: 'Chương',
                      dataIndex: 'chapterId',
                      width: 180,
                      render: (cid?: string | null) => {
                        if (!cid) return <Typography.Text type="secondary">—</Typography.Text>;
                        const ch = chapters.find((c) => c.id === cid);
                        return ch ? (
                          <Tag color={ch.isDefault ? 'default' : 'blue'}>
                            {ch.code}
                          </Tag>
                        ) : (
                          <Typography.Text type="secondary">?</Typography.Text>
                        );
                      },
                    },
                    {
                      title: 'Nội dung',
                      dataIndex: 'content',
                      ellipsis: true,
                      render: (c: string) => (
                        <Typography.Text style={{ fontSize: 13 }} ellipsis={{ tooltip: c }}>
                          {c.replace(/<[^>]*>/g, '').slice(0, 120)}
                        </Typography.Text>
                      ),
                    },
                    {
                      title: 'Lifecycle',
                      dataIndex: 'lifecycleState',
                      width: 120,
                      render: (s?: string) => s ? <Tag>{s}</Tag> : '—',
                    },
                    {
                      title: 'Thao tác',
                      key: 'actions',
                      width: 100,
                      fixed: 'right',
                      render: (_, r) => (
                        <Link href={`/dashboard/questions?openId=${r.id}`}>
                          <Button size="small" icon={<EditOutlined />}>
                            Mở
                          </Button>
                        </Link>
                      ),
                    },
                  ]}
                  locale={{
                    emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={
                      questionChapterFilter ? 'Chương này chưa có câu hỏi nào' : 'Môn học chưa có câu hỏi nào'
                    } />,
                  }}
                />
              </Card>
            ),
          },
          {
            key: 'settings',
            label: (
              <Space size={6}>
                <SettingOutlined />
                Cài đặt
              </Space>
            ),
            children: <SubjectSettingsTab subject={subject} canWrite={canWrite} chapters={chapters} onUpdated={loadSubject} />,
          },
        ]}
      />

      {/* Chapter create/edit modal */}
      <Modal
        title={editingChapter ? 'Sửa chương' : 'Thêm chương mới'}
        open={chapterModalOpen}
        onCancel={() => setChapterModalOpen(false)}
        onOk={onSubmitChapter}
        okText={editingChapter ? 'Lưu' : 'Tạo'}
        forceRender
        width={560}
      >
        <Form form={chapterForm} layout="vertical">
          <Form.Item
            name="code"
            label="Mã chương"
            tooltip="Để trống để hệ thống tự sinh CH01, CH02..."
          >
            <Input placeholder="CH05 (tự động nếu để trống)" disabled={!!editingChapter} />
          </Form.Item>
          <Form.Item
            name="name"
            label="Tên chương"
            rules={[{ required: true, message: 'Bắt buộc' }, { max: 255 }]}
          >
            <Input placeholder="Vd: Chương 5 - Đạo hàm" autoFocus />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} placeholder="Mô tả ngắn về nội dung chương (tuỳ chọn)" />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} md={12}>
              <Form.Item name="orderIndex" label="Thứ tự hiển thị">
                <Input type="number" min={0} placeholder="0" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="status" label="Trạng thái" initialValue="ACTIVE">
                <Select
                  options={[
                    { value: 'ACTIVE', label: 'Đang dùng' },
                    { value: 'HIDDEN', label: 'Đã ẩn' },
                    { value: 'ARCHIVED', label: 'Lưu trữ' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </DashboardListShell>
  );
}

// ─── Subject Settings Tab — Inline edit name/description/status ──────────────
function SubjectSettingsTab({
  subject,
  canWrite,
  chapters,
  onUpdated,
}: {
  subject: SubjectDetail;
  canWrite: boolean;
  chapters: ChapterRow[];
  onUpdated: () => Promise<void> | void;
}) {
  const { message } = App.useApp();
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<{
    name: string;
    description?: string;
    status?: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
  }>();

  const startEdit = () => {
    form.setFieldsValue({
      name: subject.name,
      description: subject.description ?? '',
      status: subject.status ?? 'ACTIVE',
    });
    setEditMode(true);
  };

  const cancelEdit = () => {
    setEditMode(false);
    form.resetFields();
  };

  const onSave = async () => {
    try {
      const v = await form.validateFields();
      setSaving(true);
      await apiFetch(`/topics/${subject.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: v.name.trim(),
          description: v.description?.trim() || null,
          status: v.status,
        }),
      });
      message.success('Đã cập nhật môn học');
      setEditMode(false);
      await onUpdated();
    } catch (e) {
      if ((e as { errorFields?: unknown }).errorFields) {
        setSaving(false);
        return;
      }
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card variant="borderless" styles={{ body: { padding: '20px 24px' } }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <Typography.Title level={5} style={{ margin: 0 }}>
          Thông tin môn học
        </Typography.Title>
        {canWrite && !editMode && (
          <Button type="primary" icon={<EditOutlined />} onClick={startEdit}>
            Sửa
          </Button>
        )}
        {editMode && (
          <Space>
            <Button onClick={cancelEdit}>Huỷ</Button>
            <Button type="primary" loading={saving} onClick={onSave}>
              Lưu thay đổi
            </Button>
          </Space>
        )}
      </div>

      {editMode ? (
        <Form form={form} layout="vertical">
          <Row gutter={[16, 0]}>
            <Col xs={24} md={16}>
              <Form.Item
                name="name"
                label="Tên môn học"
                rules={[{ required: true, message: 'Bắt buộc' }, { max: 255 }]}
              >
                <Input placeholder="Vd: Toán 12" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="status" label="Trạng thái">
                <Select
                  options={[
                    { value: 'ACTIVE', label: 'Đang dùng' },
                    { value: 'HIDDEN', label: 'Đã ẩn' },
                    { value: 'ARCHIVED', label: 'Lưu trữ' },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={4} placeholder="Mô tả ngắn về môn học..." />
          </Form.Item>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Để sửa Mã, Lĩnh vực, Slug, Icon, Ảnh bìa... vui lòng quay lại{' '}
            <Link href="/dashboard/topics">trang danh sách</Link> và bấm Sửa từ đó.
          </Typography.Text>
        </Form>
      ) : (
        <>
          <Row gutter={[16, 12]} style={{ marginTop: 8 }}>
            <Col xs={24} md={12}>
              <Typography.Text type="secondary">Tên:</Typography.Text> <strong>{subject.name}</strong>
            </Col>
            <Col xs={24} md={12}>
              <Typography.Text type="secondary">Mã:</Typography.Text> {subject.code || '—'}
            </Col>
            <Col xs={24} md={12}>
              <Typography.Text type="secondary">Lĩnh vực:</Typography.Text> {subject.category?.name || '—'}
            </Col>
            <Col xs={24} md={12}>
              <Typography.Text type="secondary">Trạng thái:</Typography.Text>{' '}
              <Tag color={subject.status === 'ACTIVE' ? 'green' : subject.status === 'HIDDEN' ? 'orange' : 'red'}>
                {subject.status === 'HIDDEN' ? 'Đã ẩn' : subject.status === 'ARCHIVED' ? 'Lưu trữ' : 'Đang dùng'}
              </Tag>
            </Col>
            <Col xs={24} md={12}>
              <Typography.Text type="secondary">Số chương:</Typography.Text>{' '}
              {subject._count?.chapters ?? chapters.length}
            </Col>
            <Col xs={24} md={12}>
              <Typography.Text type="secondary">Số câu hỏi:</Typography.Text>{' '}
              {subject._count?.questions ?? 0}
            </Col>
            <Col xs={24} md={12}>
              <Typography.Text type="secondary">Số người theo dõi:</Typography.Text>{' '}
              {subject._count?.followers ?? subject.followerCount ?? 0}
            </Col>
          </Row>
          {subject.description && (
            <>
              <Typography.Title level={5} style={{ marginTop: 24 }}>
                Mô tả
              </Typography.Title>
              <Typography.Paragraph>{subject.description}</Typography.Paragraph>
            </>
          )}
        </>
      )}
    </Card>
  );
}
