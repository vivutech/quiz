'use client';

import { AppstoreOutlined, DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Empty, Form, Input, Modal, Space, Table, Tooltip, message } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

type Category = { id: string; name: string };

export default function CategoriesPage() {
  const [rows, setRows] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [searchText, setSearchText] = useState('');
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [form] = Form.useForm();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['categories:write']);
  const canDelete = hasPerms(['categories:delete']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Category[]>('/categories');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(q));
  }, [rows, searchText]);

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setOpen(true);
  };

  const openEdit = (r: Category) => {
    setEditing(r);
    form.setFieldsValue(r);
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

  const onDelete = (r: Category) => {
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
        description="Nhóm lớn cho chủ đề và câu hỏi. Tạo danh mục trước khi thêm chủ đề."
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
        <Table<Category>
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
            createSttColumn<Category>(tablePg),
            { title: 'Tên', dataIndex: 'name', key: 'name', ellipsis: true },
            ...(canWrite || canDelete
              ? [
                  {
                    title: 'Thao tác',
                    key: 'actions',
                    width: 120,
                    fixed: 'right' as const,
                    render: (_: unknown, r: Category) => (
                      <Space size={4}>
                        {canWrite ? (
                          <Tooltip title="Sửa">
                            <Button type="text" size="small" icon={<EditOutlined />} onClick={() => openEdit(r)} />
                          </Tooltip>
                        ) : null}
                        {canDelete ? (
                          <Tooltip title="Xóa">
                            <Button type="text" size="small" danger icon={<DeleteOutlined />} onClick={() => onDelete(r)} />
                          </Tooltip>
                        ) : null}
                      </Space>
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
        destroyOnClose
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
