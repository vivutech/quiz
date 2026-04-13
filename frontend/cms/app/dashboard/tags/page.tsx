'use client';

import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, TagsOutlined } from '@ant-design/icons';
import { Button, Empty, Form, Input, Modal, Space, Table, Tooltip, message } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

type Tag = { id: string; name: string };

export default function TagsPage() {
  const [rows, setRows] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Tag | null>(null);
  const [searchText, setSearchText] = useState('');
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [form] = Form.useForm();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['tags:write']);
  const canDelete = hasPerms(['tags:delete']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Tag[]>('/tags');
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

  const openEdit = (r: Tag) => {
    setEditing(r);
    form.setFieldsValue(r);
    setOpen(true);
  };

  const onSubmit = async () => {
    const v = await form.validateFields();
    try {
      if (editing) {
        await apiFetch(`/tags/${editing.id}`, { method: 'PATCH', body: JSON.stringify(v) });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/tags', { method: 'POST', body: JSON.stringify(v) });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const onDelete = (r: Tag) => {
    Modal.confirm({
      title: 'Xóa tag?',
      content: r.name,
      okType: 'danger',
      onOk: async () => {
        await apiFetch(`/tags/${r.id}`, { method: 'DELETE' });
        message.success('Đã xóa');
        load();
      },
    });
  };

  return (
    <>
      <DashboardListShell
        icon={<TagsOutlined />}
        title="Tags kiến thức"
        description="Nhãn gắn câu để lọc và báo cáo. Một câu có thể có nhiều tag."
        headerExtra={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                Thêm tag
              </Button>
            ) : null}
          </>
        }
        filters={
          <Input.Search
            allowClear
            placeholder="Tìm theo tên tag…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ maxWidth: 320 }}
          />
        }
      >
        <Table<Tag>
          rowKey="id"
          loading={loading}
          dataSource={filteredRows}
          size="middle"
          scroll={{ x: 560 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} tag`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  searchText.trim()
                    ? 'Không có tag khớp tìm kiếm.'
                    : 'Chưa có tag — nhấn Thêm tag.'
                }
              />
            ),
          }}
          columns={[
            createSttColumn<Tag>(tablePg),
            { title: 'Tên', dataIndex: 'name', key: 'name', ellipsis: true },
            ...(canWrite || canDelete
              ? [
                  {
                    title: 'Thao tác',
                    key: 'actions',
                    width: 120,
                    fixed: 'right' as const,
                    render: (_: unknown, r: Tag) => (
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
        title={editing ? 'Sửa tag' : 'Thêm tag'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        destroyOnClose
        okText={editing ? 'Cập nhật' : 'Tạo mới'}
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item name="name" label="Tên" rules={[{ required: true, message: 'Nhập tên tag' }]}>
            <Input placeholder="Tên tag" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
