'use client';

import { AppstoreOutlined, DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Empty, Form, Input, Modal, Space, Table, Tooltip } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { CategoryRow } from '@/models';

export default function CategoriesPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryRow | null>(null);
  const [searchText, setSearchText] = useState('');
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [form] = Form.useForm();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['categories:write']);
  const canDelete = hasPerms(['categories:delete']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<CategoryRow[]>('/categories');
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
    return rows.filter((r) => r.name.toLowerCase().includes(q));
  }, [rows, searchText]);

  /** Đồng bộ form sau khi Modal mở — tránh resetFields/setFieldsValue khi <Form> chưa mount. */
  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.resetFields();
      form.setFieldsValue(editing);
    } else {
      form.resetFields();
    }
  }, [open, editing, form]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (r: CategoryRow) => {
    setEditing(r);
    setOpen(true);
  };

  const onSubmit = async () => {
    const v = await form.validateFields();
    try {
      if (editing) {
        await apiFetch(`/categories/${editing.id}`, { method: 'PATCH', body: JSON.stringify(v) });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/categories', { method: 'POST', body: JSON.stringify(v) });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const onDelete = (r: CategoryRow) => {
    Modal.confirm({
      title: 'Xóa danh mục?',
      content: r.name,
      okType: 'danger',
      onOk: async () => {
        await apiFetch(`/categories/${r.id}`, { method: 'DELETE' });
        message.success('Đã xóa');
        load();
      },
    });
  };

  return (
    <>
      <DashboardListShell
        icon={<AppstoreOutlined />}
        title="Danh mục đào tạo"
        description="Nhóm lớn cho môn học và câu hỏi. Tạo danh mục trước khi thêm môn học."
        headerExtra={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                Thêm danh mục
              </Button>
            ) : null}
          </>
        }
        filters={
          <Input.Search
            allowClear
            placeholder="Tìm theo tên danh mục…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ maxWidth: 320 }}
          />
        }
      >
        <Table<CategoryRow>
          rowKey="id"
          loading={loading}
          dataSource={filteredRows}
          size="middle"
          scroll={{ x: 560 }}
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
                    ? 'Không có danh mục khớp tìm kiếm.'
                    : 'Chưa có danh mục — nhấn Thêm danh mục.'
                }
              />
            ),
          }}
          columns={[
            createSttColumn<CategoryRow>(tablePg),
            { title: 'Tên', dataIndex: 'name', key: 'name', ellipsis: true },
            ...(canWrite || canDelete
              ? [
                  {
                    title: 'Thao tác',
                    key: 'actions',
                    width: 120,
                    fixed: 'right' as const,
                    render: (_: unknown, r: CategoryRow) => (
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
        title={editing ? 'Sửa danh mục' : 'Thêm danh mục'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        destroyOnHidden
        forceRender
        okText={editing ? 'Cập nhật' : 'Tạo mới'}
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item name="name" label="Tên" rules={[{ required: true, message: 'Nhập tên' }]}>
            <Input placeholder="Tên danh mục" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
