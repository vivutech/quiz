'use client';

import { BarChartOutlined, DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Empty, Form, Input, InputNumber, Modal, Switch, Table } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { LevelRow } from '@/models';

/**
 * Level (Phase 1) — trục năng lực (1..N), độc lập với Độ khó câu hỏi.
 * Dùng để: (1) phân loại câu hỏi, (2) lọc bốc câu random trong đề thi,
 * (3) sau này gán Course→Level thay Lớp cho khối cần tiến trình theo Level.
 * @see docs/plan-nang-cap-level-placement-ai.md — Phase 1
 */
export default function LevelsPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<LevelRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<LevelRow | null>(null);
  const [searchText, setSearchText] = useState('');
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [form] = Form.useForm();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['levels:write']);
  const canDelete = hasPerms(['levels:delete']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<LevelRow[]>('/levels');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q),
    );
  }, [rows, searchText]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.resetFields();
      form.setFieldsValue(editing);
    } else {
      form.resetFields();
      const nextOrder = rows.length ? Math.max(...rows.map((r) => r.orderIndex)) + 1 : 1;
      form.setFieldsValue({ orderIndex: nextOrder, isActive: true });
    }
  }, [open, editing, form, rows]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (r: LevelRow) => {
    setEditing(r);
    setOpen(true);
  };

  const onSubmit = async () => {
    const v = await form.validateFields();
    try {
      if (editing) {
        await apiFetch(`/levels/${editing.id}`, { method: 'PATCH', body: JSON.stringify(v) });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/levels', { method: 'POST', body: JSON.stringify(v) });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const onDelete = (r: LevelRow) => {
    Modal.confirm({
      title: 'Xóa Level?',
      content: `${r.code} — ${r.name}`,
      okType: 'danger',
      onOk: async () => {
        try {
          await apiFetch(`/levels/${r.id}`, { method: 'DELETE' });
          message.success('Đã xóa');
          load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Lỗi xóa');
        }
      },
    });
  };

  return (
    <>
      <DashboardListShell
        icon={<BarChartOutlined />}
        title="Level"
        description="Trục năng lực (1..N) — độc lập với Độ khó câu hỏi. Dùng để phân loại câu hỏi và lọc bốc câu random trong đề thi."
        headerExtra={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                Thêm Level
              </Button>
            ) : null}
          </>
        }
        filters={
          <Input.Search
            allowClear
            placeholder="Tìm theo mã hoặc tên Level…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ maxWidth: 320 }}
          />
        }
      >
        <Table<LevelRow>
          rowKey="id"
          loading={loading}
          dataSource={[...filteredRows].sort((a, b) => a.orderIndex - b.orderIndex)}
          size="middle"
          scroll={{ x: 720 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} mục`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  searchText.trim()
                    ? 'Không có Level khớp tìm kiếm.'
                    : 'Chưa có Level — nhấn Thêm Level.'
                }
              />
            ),
          }}
          columns={[
            createSttColumn<LevelRow>(tablePg),
            { title: 'Thứ tự', dataIndex: 'orderIndex', key: 'orderIndex', width: 90 },
            { title: 'Mã', dataIndex: 'code', key: 'code', width: 100 },
            { title: 'Tên', dataIndex: 'name', key: 'name', ellipsis: true },
            {
              title: 'Mô tả',
              dataIndex: 'description',
              key: 'description',
              ellipsis: true,
              render: (v: string | null) => v || '—',
            },
            {
              title: 'Số câu hỏi',
              key: 'questionCount',
              width: 110,
              render: (_: unknown, r: LevelRow) => r._count?.questions ?? 0,
            },
            {
              title: 'Trạng thái',
              dataIndex: 'isActive',
              key: 'isActive',
              width: 110,
              render: (v: boolean) => (v ? 'Hoạt động' : 'Tắt'),
            },
            ...(canWrite || canDelete
              ? [
                  {
                    title: 'Thao tác',
                    key: 'actions',
                    width: 120,
                    fixed: 'right' as const,
                    render: (_: unknown, r: LevelRow) => (
                      <DashboardActionBar
                        items={[
                          ...(canWrite
                            ? [
                                {
                                  key: 'edit',
                                  tooltip: 'Sửa',
                                  icon: <EditOutlined style={{ fontSize: 15 }} />,
                                  onClick: () => openEdit(r),
                                  tone: 'violet' as const,
                                },
                              ]
                            : []),
                          ...(canDelete
                            ? [
                                {
                                  key: 'delete',
                                  tooltip: 'Xóa',
                                  icon: <DeleteOutlined style={{ fontSize: 15 }} />,
                                  onClick: () => onDelete(r),
                                  danger: true,
                                  tone: 'danger' as const,
                                },
                              ]
                            : []),
                        ]}
                      />
                    ),
                  },
                ]
              : []),
          ]}
        />
      </DashboardListShell>

      <Modal
        title={editing ? 'Sửa Level' : 'Thêm Level'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        destroyOnHidden
        forceRender
        okText={editing ? 'Cập nhật' : 'Tạo mới'}
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item
            name="code"
            label="Mã Level"
            tooltip="Chỉ chữ HOA, số, gạch dưới. Ví dụ: L1"
            rules={[
              { required: true, message: 'Nhập mã Level' },
              { pattern: /^[A-Z0-9_]+$/, message: 'Chỉ chữ HOA, số và gạch dưới' },
            ]}
          >
            <Input placeholder="L1" style={{ textTransform: 'uppercase' }} />
          </Form.Item>
          <Form.Item name="name" label="Tên" rules={[{ required: true, message: 'Nhập tên' }]}>
            <Input placeholder="Beginner" />
          </Form.Item>
          <Form.Item
            name="orderIndex"
            label="Thứ tự"
            tooltip="Quyết định lên/xuống Level (Đề kiểm tra Level ở Phase 3). Phải duy nhất."
            rules={[{ required: true, message: 'Nhập thứ tự' }]}
          >
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={2} placeholder="Mô tả ngắn (tuỳ chọn)" />
          </Form.Item>
          <Form.Item name="isActive" label="Hoạt động" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
