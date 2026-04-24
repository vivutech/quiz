'use client';

import {
  ArrowLeftOutlined,
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  TrophyTwoTone,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import {
  DIFFICULTY_LABELS,
  DIFFICULTY_TAG_COLOR,
  QUESTION_TYPE_LABELS,
  TYPE_TAG_COLOR,
} from '@/lib/dashboard/questions-labels';
import type { ContestDetail, ContestQuestionSlot, QuestionRow } from '@/models';

const C = { amber: '#f59e0b', ink: 'rgba(0, 0, 0, 0.88)' };

function stripHtml(html: string): string {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export default function ContestQuestionsPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { message } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canUpdate = hasPerms(['contests:update']);

  const [contest, setContest] = useState<ContestDetail | null>(null);
  const [slots, setSlots] = useState<ContestQuestionSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [reorderPending, setReorderPending] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 20 });

  const [pickerOpen, setPickerOpen] = useState(false);
  const [bank, setBank] = useState<QuestionRow[]>([]);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [bankType, setBankType] = useState<string | undefined>();
  const [bankDifficulty, setBankDifficulty] = useState<string | undefined>();
  const [selectedIds, setSelectedIds] = useState<React.Key[]>([]);
  const [defaultPoints, setDefaultPoints] = useState<number>(1);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [c, q] = await Promise.all([
        apiFetch<ContestDetail>(`/contests/${id}`),
        apiFetch<ContestQuestionSlot[]>(`/contests/${id}/questions`),
      ]);
      setContest(c);
      setSlots(q);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được cuộc thi');
    } finally {
      setLoading(false);
    }
  }, [id, message]);

  useEffect(() => {
    load();
  }, [load]);

  const loadBank = useCallback(async () => {
    setBankLoading(true);
    try {
      const data = await apiFetch<QuestionRow[]>('/questions');
      setBank(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được ngân hàng câu hỏi');
    } finally {
      setBankLoading(false);
    }
  }, [message]);

  const openPicker = () => {
    setSelectedIds([]);
    setBankSearch('');
    setBankType(undefined);
    setBankDifficulty(undefined);
    setPickerOpen(true);
    if (bank.length === 0) loadBank();
  };

  const existingQuestionIds = useMemo(
    () => new Set(slots.map((s) => s.question.id)),
    [slots],
  );

  const filteredBank = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return bank.filter((row) => {
      if (existingQuestionIds.has(row.id)) return false;
      if (bankType && row.type !== bankType) return false;
      if (bankDifficulty && row.difficulty !== bankDifficulty) return false;
      if (q && !stripHtml(row.content).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [bank, bankSearch, bankType, bankDifficulty, existingQuestionIds]);

  const confirmAdd = async () => {
    if (!id || selectedIds.length === 0) {
      message.warning('Chọn ít nhất một câu hỏi');
      return;
    }
    setAdding(true);
    try {
      await apiFetch(`/contests/${id}/questions/bulk`, {
        method: 'POST',
        body: JSON.stringify({
          questionIds: selectedIds.map(String),
          points: defaultPoints,
        }),
      });
      message.success(`Đã thêm ${selectedIds.length} câu hỏi`);
      setPickerOpen(false);
      setSelectedIds([]);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không thêm được câu hỏi');
    } finally {
      setAdding(false);
    }
  };

  const updatePoints = async (slotId: string, next: number | null) => {
    if (!id || next == null || Number.isNaN(next)) return;
    try {
      await apiFetch(`/contests/${id}/questions/${slotId}`, {
        method: 'PATCH',
        body: JSON.stringify({ points: next }),
      });
      setSlots((prev) =>
        prev.map((s) => (s.id === slotId ? { ...s, points: String(next) } : s)),
      );
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không cập nhật được điểm');
    }
  };

  const removeSlot = (slot: ContestQuestionSlot) => {
    Modal.confirm({
      title: 'Gỡ câu hỏi khỏi cuộc thi?',
      content: 'Câu hỏi vẫn còn trong ngân hàng, chỉ bị gỡ khỏi cuộc thi này.',
      okText: 'Gỡ',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await apiFetch(`/contests/${id}/questions/${slot.id}`, { method: 'DELETE' });
          message.success('Đã gỡ câu hỏi');
          load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Không gỡ được câu hỏi');
        }
      },
    });
  };

  const moveSlot = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= slots.length) return;
    const next = slots.slice();
    [next[index], next[target]] = [next[target], next[index]];
    setSlots(next);
    setReorderPending(true);
    try {
      await apiFetch(`/contests/${id}/questions/reorder`, {
        method: 'POST',
        body: JSON.stringify({ slotIds: next.map((s) => s.id) }),
      });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không đổi thứ tự được');
      load();
    } finally {
      setReorderPending(false);
    }
  };

  const totalPoints = useMemo(
    () => slots.reduce((sum, s) => sum + Number(s.points || 0), 0),
    [slots],
  );

  if (loading) {
    return (
      <div style={{ padding: 32, textAlign: 'center' }}>
        <Spin />
      </div>
    );
  }

  return (
    <div style={{ padding: 16 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 16,
          flexWrap: 'wrap',
        }}
      >
        <Space align="center" size={12}>
          <Link href={`/dashboard/contests/${id}`}>
            <Button icon={<ArrowLeftOutlined />} shape="circle" />
          </Link>
          <TrophyTwoTone twoToneColor={C.amber} style={{ fontSize: 22 }} />
          <div>
            <Typography.Title level={4} style={{ margin: 0, color: C.ink }}>
              Câu hỏi: {contest?.title ?? 'Cuộc thi'}
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {slots.length} câu · Tổng điểm {totalPoints}
            </Typography.Text>
          </div>
        </Space>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load}>
            Làm mới
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={openPicker}
            disabled={!canUpdate}
            style={{
              borderRadius: 10,
              fontWeight: 700,
              background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
              border: 'none',
            }}
          >
            Thêm câu hỏi
          </Button>
        </Space>
      </div>

      <Card styles={{ body: { padding: 0 } }}>
        <Table<ContestQuestionSlot>
          rowKey="id"
          dataSource={slots}
          loading={reorderPending}
          size="middle"
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '50'],
            showTotal: (total) => `${total} câu hỏi`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có câu hỏi — bấm Thêm câu hỏi để gắn từ ngân hàng."
              />
            ),
          }}
          columns={[
            createSttColumn<ContestQuestionSlot>(tablePg),
            {
              title: 'Câu hỏi',
              dataIndex: ['question', 'content'],
              render: (_: unknown, r) => (
                <div style={{ maxWidth: 520 }}>
                  <Typography.Paragraph
                    style={{ margin: 0, color: C.ink }}
                    ellipsis={{ rows: 2 }}
                  >
                    {stripHtml(r.question.content)}
                  </Typography.Paragraph>
                  {r.question.topic ? (
                    <Typography.Text
                      type="secondary"
                      style={{ fontSize: 11 }}
                    >
                      {r.question.topic.name}
                    </Typography.Text>
                  ) : null}
                </div>
              ),
            },
            {
              title: 'Loại',
              dataIndex: ['question', 'type'],
              width: 170,
              render: (t: string) => (
                <Tag color={TYPE_TAG_COLOR[t] ?? 'default'} style={{ borderRadius: 8, margin: 0 }}>
                  {QUESTION_TYPE_LABELS[t as keyof typeof QUESTION_TYPE_LABELS] ?? t}
                </Tag>
              ),
            },
            {
              title: 'Độ khó',
              dataIndex: ['question', 'difficulty'],
              width: 110,
              align: 'center',
              render: (d: string | null) =>
                d ? (
                  <Tag
                    color={DIFFICULTY_TAG_COLOR[d] ?? 'default'}
                    style={{ borderRadius: 999, margin: 0, fontWeight: 600 }}
                  >
                    {DIFFICULTY_LABELS[d as keyof typeof DIFFICULTY_LABELS] ?? d}
                  </Tag>
                ) : (
                  <Typography.Text type="secondary">—</Typography.Text>
                ),
            },
            {
              title: 'Điểm',
              dataIndex: 'points',
              width: 110,
              align: 'center',
              render: (p: string, r) => (
                <InputNumber
                  min={0}
                  step={0.5}
                  value={Number(p)}
                  disabled={!canUpdate}
                  onBlur={(e) => {
                    const v = Number((e.target as HTMLInputElement).value);
                    if (!Number.isNaN(v) && v !== Number(p)) updatePoints(r.id, v);
                  }}
                  style={{ width: 92 }}
                />
              ),
            },
            {
              title: 'Thứ tự',
              key: 'order',
              width: 110,
              align: 'center',
              render: (_, r, idx) => {
                const absoluteIdx =
                  (tablePg.current - 1) * tablePg.pageSize + idx;
                return (
                  <Space size={4}>
                    <Tooltip title="Lên">
                      <Button
                        size="small"
                        icon={<ArrowUpOutlined />}
                        disabled={!canUpdate || absoluteIdx === 0}
                        onClick={() => moveSlot(absoluteIdx, -1)}
                      />
                    </Tooltip>
                    <Tooltip title="Xuống">
                      <Button
                        size="small"
                        icon={<ArrowDownOutlined />}
                        disabled={!canUpdate || absoluteIdx === slots.length - 1}
                        onClick={() => moveSlot(absoluteIdx, 1)}
                      />
                    </Tooltip>
                  </Space>
                );
              },
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 90,
              align: 'center',
              render: (_, r) => (
                <Tooltip title="Gỡ khỏi cuộc thi">
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    disabled={!canUpdate}
                    onClick={() => removeSlot(r)}
                  />
                </Tooltip>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title="Thêm câu hỏi vào cuộc thi"
        open={pickerOpen}
        onCancel={() => setPickerOpen(false)}
        onOk={confirmAdd}
        okText={`Thêm ${selectedIds.length ? `(${selectedIds.length})` : ''}`}
        confirmLoading={adding}
        okButtonProps={{ disabled: selectedIds.length === 0 }}
        width={920}
        destroyOnClose
      >
        <Form layout="vertical" style={{ marginBottom: 12 }}>
          <Space wrap size={8} style={{ width: '100%' }}>
            <Input
              prefix={<SearchOutlined />}
              placeholder="Tìm nội dung câu hỏi…"
              value={bankSearch}
              onChange={(e) => setBankSearch(e.target.value)}
              style={{ width: 280 }}
              allowClear
            />
            <Select
              placeholder="Loại câu hỏi"
              style={{ width: 200 }}
              value={bankType}
              onChange={setBankType}
              allowClear
              options={Object.entries(QUESTION_TYPE_LABELS).map(([v, l]) => ({
                value: v,
                label: l,
              }))}
            />
            <Select
              placeholder="Độ khó"
              style={{ width: 140 }}
              value={bankDifficulty}
              onChange={setBankDifficulty}
              allowClear
              options={Object.entries(DIFFICULTY_LABELS).map(([v, l]) => ({
                value: v,
                label: l,
              }))}
            />
            <InputNumber
              min={0}
              step={0.5}
              value={defaultPoints}
              onChange={(v) => setDefaultPoints(Number(v ?? 1))}
              addonBefore="Điểm"
              style={{ width: 150 }}
            />
          </Space>
        </Form>

        <Table<QuestionRow>
          rowKey="id"
          size="small"
          loading={bankLoading}
          dataSource={filteredBank}
          pagination={{ pageSize: 8, showSizeChanger: false }}
          scroll={{ y: 360 }}
          rowSelection={{
            selectedRowKeys: selectedIds,
            onChange: setSelectedIds,
            preserveSelectedRowKeys: true,
          }}
          columns={[
            {
              title: 'Nội dung',
              dataIndex: 'content',
              render: (c: string, r) => (
                <div>
                  <Typography.Paragraph
                    style={{ margin: 0 }}
                    ellipsis={{ rows: 2 }}
                  >
                    {stripHtml(c)}
                  </Typography.Paragraph>
                  {r.topic ? (
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      {r.topic.name}
                    </Typography.Text>
                  ) : null}
                </div>
              ),
            },
            {
              title: 'Loại',
              dataIndex: 'type',
              width: 170,
              render: (t: string) => (
                <Tag color={TYPE_TAG_COLOR[t] ?? 'default'} style={{ borderRadius: 8, margin: 0 }}>
                  {QUESTION_TYPE_LABELS[t as keyof typeof QUESTION_TYPE_LABELS] ?? t}
                </Tag>
              ),
            },
            {
              title: 'Độ khó',
              dataIndex: 'difficulty',
              width: 100,
              align: 'center',
              render: (d: string | null) =>
                d ? (
                  <Tag
                    color={DIFFICULTY_TAG_COLOR[d] ?? 'default'}
                    style={{ borderRadius: 999, margin: 0, fontWeight: 600 }}
                  >
                    {DIFFICULTY_LABELS[d as keyof typeof DIFFICULTY_LABELS] ?? d}
                  </Tag>
                ) : (
                  <Typography.Text type="secondary">—</Typography.Text>
                ),
            },
          ]}
        />
      </Modal>
    </div>
  );
}
