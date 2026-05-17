'use client';

import {
  DeleteOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  InboxOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Drawer,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

export type ChapterRow = {
  id: string;
  subjectId: string;
  code: string;
  name: string;
  description?: string | null;
  orderIndex: number;
  isDefault: boolean;
  status: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
  questionCount: number;
  createdAt: string;
  updatedAt: string;
};

const STATUS_LABEL: Record<ChapterRow['status'], { label: string; color: string }> = {
  ACTIVE: { label: 'Đang dùng', color: 'green' },
  HIDDEN: { label: 'Đã ẩn', color: 'orange' },
  ARCHIVED: { label: 'Lưu trữ', color: 'red' },
};

interface ChaptersManagerProps {
  open: boolean;
  onClose: () => void;
  subjectId: string;
  subjectName: string;
}

/**
 * Drawer quản lý Chapter của 1 Subject.
 * - List chapters với cột: order, code, name, # questions, status, actions
 * - Create/Edit modal
 * - Delete (RESTRICT — chặn nếu còn questions hoặc là default chapter)
 */
export function ChaptersManager({ open, onClose, subjectId, subjectName }: ChaptersManagerProps) {
  const { message, modal } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['topics:write']);

  const [rows, setRows] = useState<ChapterRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const [editOpen, setEditOpen] = useState(false);
  const [editing, setEditing] = useState<ChapterRow | null>(null);
  const [form] = Form.useForm<{ code?: string; name: string; description?: string; orderIndex?: number; status: ChapterRow['status'] }>();

  const load = useCallback(async () => {
    if (!subjectId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ items: ChapterRow[]; total: number }>(
        `/chapters?subjectId=${subjectId}&status=${statusFilter}`,
      );
      setRows(res.items);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải chương');
    } finally {
      setLoading(false);
    }
  }, [subjectId, statusFilter, message]);

  useEffect(() => {
    if (open) void load();
  }, [open, load]);

  // Sync form values sau khi Modal mở + Form mount (tránh warning useForm not connected)
  useEffect(() => {
    if (!editOpen) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue({
        code: editing.code,
        name: editing.name,
        description: editing.description ?? '',
        orderIndex: editing.orderIndex,
        status: editing.status,
      });
    } else {
      form.setFieldsValue({ status: 'ACTIVE', orderIndex: 0 });
    }
  }, [editOpen, editing, form]);

  const openCreate = () => {
    setEditing(null);
    setEditOpen(true);
  };

  const openEdit = (r: ChapterRow) => {
    setEditing(r);
    setEditOpen(true);
  };


  const onSubmit = async () => {
    try {
      const v = await form.validateFields();
      if (editing) {
        // PATCH — không gửi code (immutable)
        await apiFetch(`/chapters/${editing.id}`, {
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
      setEditOpen(false);
      await load();
    } catch (e) {
      if ((e as { errorFields?: unknown }).errorFields) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    }
  };

  const onDelete = (r: ChapterRow) => {
    if (r.isDefault) {
      message.warning('Không thể xoá chương mặc định');
      return;
    }
    modal.confirm({
      title: `Xoá chương "${r.name}"?`,
      content:
        r.questionCount > 0
          ? `Chương này có ${r.questionCount} câu hỏi. Bạn phải chuyển sang chương khác trước khi xoá.`
          : 'Hành động này không thể hoàn tác.',
      okText: 'Xoá',
      okButtonProps: { danger: true, disabled: r.questionCount > 0 },
      cancelText: 'Huỷ',
      async onOk() {
        try {
          await apiFetch(`/chapters/${r.id}`, { method: 'DELETE' });
          message.success('Đã xoá');
          await load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Xoá thất bại');
        }
      },
    });
  };

  return (
    <>
      <Drawer
        title={
          <Space size={8}>
            <span>Chương của: <strong>{subjectName}</strong></span>
          </Space>
        }
        placement="right"
        width={760}
        open={open}
        onClose={onClose}
        extra={
          canWrite && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              Thêm chương
            </Button>
          )
        }
      >
        <Space style={{ marginBottom: 12 }}>
          <span>Hiển thị:</span>
          <Select
            value={statusFilter}
            onChange={setStatusFilter}
            style={{ width: 160 }}
            options={[
              { value: 'ACTIVE', label: 'Đang dùng' },
              { value: 'ALL', label: 'Tất cả' },
            ]}
          />
        </Space>

        <Table<ChapterRow>
          rowKey="id"
          dataSource={rows}
          loading={loading}
          pagination={false}
          size="small"
          columns={[
            { title: '#', dataIndex: 'orderIndex', width: 50 },
            {
              title: 'Mã',
              dataIndex: 'code',
              width: 90,
              render: (code: string, r) => (
                <Space size={4}>
                  <code>{code}</code>
                  {r.isDefault && <Tag color="blue">Mặc định</Tag>}
                </Space>
              ),
            },
            { title: 'Tên chương', dataIndex: 'name', ellipsis: true },
            {
              title: 'Câu hỏi',
              dataIndex: 'questionCount',
              width: 80,
              align: 'center' as const,
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              width: 110,
              render: (s: ChapterRow['status']) => {
                const { label, color } = STATUS_LABEL[s];
                return <Tag color={color}>{label}</Tag>;
              },
            },
            ...(canWrite
              ? [
                  {
                    title: 'Thao tác',
                    key: 'actions',
                    width: 110,
                    render: (_: unknown, r: ChapterRow) => (
                      <Space size={4}>
                        <Button
                          size="small"
                          icon={<EditOutlined />}
                          onClick={() => openEdit(r)}
                        />
                        <Button
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          onClick={() => onDelete(r)}
                          disabled={r.isDefault}
                        />
                      </Space>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </Drawer>

      <Modal
        title={editing ? 'Sửa chương' : 'Thêm chương mới'}
        open={editOpen}
        onCancel={() => setEditOpen(false)}
        onOk={onSubmit}
        okText={editing ? 'Lưu' : 'Tạo'}
        forceRender
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="code"
            label="Mã chương"
            tooltip="Để trống để hệ thống tự sinh CH01, CH02..."
          >
            <Input placeholder="CH05 (tự động nếu để trống)" disabled={!!editing} />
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
          <Form.Item name="orderIndex" label="Thứ tự hiển thị">
            <Input type="number" min={0} placeholder="0" />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" initialValue="ACTIVE">
            <Select
              options={[
                { value: 'ACTIVE', label: 'Đang dùng' },
                { value: 'HIDDEN', label: 'Đã ẩn' },
                { value: 'ARCHIVED', label: 'Lưu trữ' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
