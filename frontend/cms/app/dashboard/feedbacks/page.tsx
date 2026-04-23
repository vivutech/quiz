'use client';

import {
  CheckOutlined,
  CommentOutlined,
  MessageOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { App, Button, Empty, Input, Modal, Select, Space, Table, Tag, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import {
  FEEDBACK_STATUS_VI,
  FEEDBACK_TYPE_VI,
  feedbackStatusLabel,
  feedbackTypeLabel,
} from '@/lib/dashboard-labels';
import type { FeedbackListRow } from '@/models';

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'gold',
  REPLIED: 'processing',
  RESOLVED: 'green',
};

function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleString('vi-VN', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  } catch {
    return String(iso);
  }
}

export default function FeedbacksPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<FeedbackListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const { hasPerms } = useSessionPermissions();
  const canResolve = hasPerms(['feedbacks:resolve']);

  // Bộ lọc
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [typeFilter,   setTypeFilter]   = useState<string | undefined>(undefined);
  const [q, setQ] = useState('');

  // Modal trả lời
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<FeedbackListRow | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (typeFilter) params.set('type', typeFilter);
      if (q.trim()) params.set('q', q.trim());
      const qs = params.toString();
      const data = await apiFetch<FeedbackListRow[]>(`/feedbacks${qs ? `?${qs}` : ''}`);
      setRows(data);
      setTablePg(p => ({ ...p, current: 1 }));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }, [message, statusFilter, typeFilter, q]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openReply = (r: FeedbackListRow) => {
    setReplyTarget(r);
    setReplyText(r.reply ?? '');
    setReplyOpen(true);
  };

  const closeReply = () => {
    if (replying) return;
    setReplyOpen(false);
    setReplyTarget(null);
    setReplyText('');
  };

  const submitReply = async () => {
    if (!replyTarget) return;
    const text = replyText.trim();
    if (!text) {
      message.warning('Vui lòng nhập nội dung trả lời');
      return;
    }
    setReplying(true);
    try {
      await apiFetch(`/feedbacks/${replyTarget.id}/reply`, {
        method: 'PATCH',
        body: JSON.stringify({ reply: text }),
      });
      message.success('Đã gửi phản hồi');
      setReplyOpen(false);
      setReplyTarget(null);
      setReplyText('');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi khi gửi phản hồi');
    } finally {
      setReplying(false);
    }
  };

  const resolve = async (id: string) => {
    try {
      await apiFetch(`/feedbacks/${id}/resolve`, { method: 'PATCH' });
      message.success('Đã đánh dấu xử lý');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const statusOptions = useMemo(
    () => Object.entries(FEEDBACK_STATUS_VI).map(([value, label]) => ({ value, label })),
    []
  );
  const typeOptions = useMemo(
    () => Object.entries(FEEDBACK_TYPE_VI).map(([value, label]) => ({ value, label })),
    []
  );

  return (
    <DashboardListShell
      icon={<CommentOutlined />}
      title="Phản hồi"
      description="Phản hồi từ học viên. Quản trị có thể trả lời trực tiếp và đánh dấu đã xử lý."
      headerExtra={
        <Space wrap>
          <Select
            allowClear
            placeholder="Trạng thái"
            options={statusOptions}
            value={statusFilter}
            onChange={(v) => setStatusFilter(v)}
            style={{ minWidth: 160 }}
          />
          <Select
            allowClear
            placeholder="Loại phản hồi"
            options={typeOptions}
            value={typeFilter}
            onChange={(v) => setTypeFilter(v)}
            style={{ minWidth: 180 }}
          />
          <Input.Search
            allowClear
            placeholder="Tìm theo nội dung, tên, email…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onSearch={() => load()}
            style={{ minWidth: 240 }}
          />
          <Button icon={<ReloadOutlined />} onClick={() => load()}>
            Làm mới
          </Button>
        </Space>
      }
    >
      <Table<FeedbackListRow>
        rowKey="id"
        loading={loading}
        dataSource={rows}
        size="middle"
        scroll={{ x: 1100 }}
        pagination={bindAntTablePagination(tablePg, setTablePg, {
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '40'],
          showTotal: (total) => `${total} phản hồi`,
        })}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có phản hồi." />
          ),
        }}
        columns={[
          createSttColumn<FeedbackListRow>(tablePg),
          {
            title: 'Người gửi',
            width: 220,
            ellipsis: true,
            render: (_, r) => r.user ? (
              <Space direction="vertical" size={0}>
                <Typography.Text strong>{r.user.fullName}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>{r.user.email}</Typography.Text>
              </Space>
            ) : <Typography.Text type="secondary">(đã xoá)</Typography.Text>,
          },
          {
            title: 'Loại',
            dataIndex: 'type',
            width: 120,
            render: (t: string) => <Tag color="blue">{feedbackTypeLabel(t)}</Tag>,
          },
          {
            title: 'Nội dung',
            dataIndex: 'content',
            ellipsis: true,
            render: (_, r) => (
              <Space direction="vertical" size={0} style={{ maxWidth: 420 }}>
                {r.subject ? <Typography.Text strong>{r.subject}</Typography.Text> : null}
                <Typography.Paragraph
                  style={{ marginBottom: 0 }}
                  ellipsis={{ rows: 2, tooltip: r.content }}
                >
                  {r.content}
                </Typography.Paragraph>
                {r.reply ? (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    <MessageOutlined /> Đã trả lời: {r.reply.slice(0, 60)}{r.reply.length > 60 ? '…' : ''}
                  </Typography.Text>
                ) : null}
              </Space>
            ),
          },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            width: 130,
            render: (s: string) => (
              <Tag color={STATUS_COLORS[s] ?? 'default'}>{feedbackStatusLabel(s)}</Tag>
            ),
          },
          {
            title: 'Gửi lúc',
            dataIndex: 'createdAt',
            width: 160,
            render: (v: string) => fmtDateTime(v),
          },
          {
            title: 'Trả lời lúc',
            dataIndex: 'repliedAt',
            width: 160,
            render: (v: string | null) => fmtDateTime(v),
          },
          {
            title: 'Thao tác',
            width: 140,
            fixed: 'right',
            render: (_, r) =>
              canResolve ? (
                <DashboardActionBar
                  items={[
                    {
                      key: 'reply',
                      tooltip: r.reply ? 'Cập nhật trả lời' : 'Trả lời',
                      icon: <MessageOutlined style={{ fontSize: 15 }} />,
                      onClick: () => openReply(r),
                      tone: 'primary',
                    },
                    ...(r.status !== 'RESOLVED' ? [{
                      key: 'resolve',
                      tooltip: 'Đánh dấu đã xử lý',
                      icon: <CheckOutlined style={{ fontSize: 15 }} />,
                      onClick: () => resolve(r.id),
                      tone: 'emerald' as const,
                    }] : []),
                  ]}
                />
              ) : null,
          },
        ]}
      />

      <Modal
        open={replyOpen}
        title={replyTarget?.reply ? 'Cập nhật phản hồi' : 'Trả lời phản hồi'}
        onCancel={closeReply}
        onOk={submitReply}
        confirmLoading={replying}
        okText={replyTarget?.reply ? 'Cập nhật' : 'Gửi'}
        cancelText="Huỷ"
        destroyOnHidden
        width={640}
      >
        {replyTarget ? (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <div
              style={{
                padding: 12,
                borderRadius: 10,
                background: '#f7f9fc',
                border: '1px solid #eef1f4',
              }}
            >
              <Space wrap size={6} style={{ marginBottom: 6 }}>
                <Tag color="blue">{feedbackTypeLabel(replyTarget.type)}</Tag>
                <Tag color={STATUS_COLORS[replyTarget.status] ?? 'default'}>
                  {feedbackStatusLabel(replyTarget.status)}
                </Tag>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {fmtDateTime(replyTarget.createdAt)}
                </Typography.Text>
              </Space>
              {replyTarget.user ? (
                <Typography.Text strong style={{ display: 'block' }}>
                  {replyTarget.user.fullName}{' '}
                  <Typography.Text type="secondary">({replyTarget.user.email})</Typography.Text>
                </Typography.Text>
              ) : null}
              {replyTarget.subject ? (
                <Typography.Text strong style={{ display: 'block', marginTop: 4 }}>
                  {replyTarget.subject}
                </Typography.Text>
              ) : null}
              <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap', marginTop: 4 }}>
                {replyTarget.content}
              </Typography.Paragraph>
            </div>

            <div>
              <Typography.Text strong>Nội dung trả lời</Typography.Text>
              <Input.TextArea
                rows={6}
                maxLength={4000}
                showCount
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Nhập câu trả lời gửi tới người dùng…"
                style={{ marginTop: 6 }}
              />
            </div>
          </Space>
        ) : null}
      </Modal>
    </DashboardListShell>
  );
}
