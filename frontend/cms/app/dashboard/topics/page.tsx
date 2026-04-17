'use client';

import { BookOutlined, DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Empty, Form, Input, Modal, Select, Space, Table, Tooltip } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { CategoryRow, TopicRow } from '@/models';

export default function TopicsPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<TopicRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TopicRow | null>(null);
  const [searchText, setSearchText] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState<string | undefined>();
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [form] = Form.useForm();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['topics:write']);
  const canDelete = hasPerms(['topics:delete']);

  const loadCats = useCallback(async () => {
    const data = await apiFetch<CategoryRow[]>('/categories');
    setCategories(data);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<TopicRow[]>('/topics');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    loadCats().catch(() => undefined);
  }, [loadCats]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterCategoryId && r.categoryId !== filterCategoryId) return false;
      if (q) {
        const inName = r.name.toLowerCase().includes(q);
        const inCode = (r.code || '').toLowerCase().includes(q);
        if (!inName && !inCode) return false;
      }
      return true;
    });
  }, [rows, searchText, filterCategoryId]);

  const hasFilters = !!(filterCategoryId || searchText.trim());

  /** Đồng bộ form sau khi Modal mở — tránh resetFields/setFieldsValue khi <Form> chưa mount. */
  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.resetFields();
      form.setFieldsValue({ name: editing.name, categoryId: editing.categoryId, code: editing.code ?? '' });
    } else {
      form.resetFields();
    }
  }, [open, editing, form]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (r: TopicRow) => {
    setEditing(r);
    setOpen(true);
  };

  const onSubmit = async () => {
    const v = await form.validateFields();
    const codeRaw = typeof v.code === 'string' ? v.code.trim() : '';
    const codeNorm = codeRaw ? codeRaw.toUpperCase().replace(/\s+/g, '') : '';
    const payload = {
      categoryId: v.categoryId,
      name: typeof v.name === 'string' ? v.name.trim() : v.name,
      code: editing ? (codeNorm || null) : codeNorm,
    };
    try {
      if (editing) {
        await apiFetch(`/topics/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/topics', { method: 'POST', body: JSON.stringify(payload) });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const onDelete = (r: TopicRow) => {
    Modal.confirm({
      title: 'Xóa chủ đề?',
      content: r.name,
      okType: 'danger',
      onOk: async () => {
        await apiFetch(`/topics/${r.id}`, { method: 'DELETE' });
        message.success('Đã xóa');
        load();
      },
    });
  };

  return (
    <>
      <DashboardListShell
        icon={<BookOutlined />}
        title="Chủ đề"
        description="Chủ đề thuộc một danh mục; dùng khi soạn câu hỏi và gắn với đề thi."
        headerExtra={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                Thêm chủ đề
              </Button>
            ) : null}
          </>
        }
        filters={
          <Space wrap style={{ width: '100%' }}>
            <Input.Search
              allowClear
              placeholder="Tìm theo tên hoặc mã (code)…"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 280, maxWidth: '100%' }}
            />
            <Select
              allowClear
              placeholder="Lọc danh mục"
              style={{ width: 220 }}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              value={filterCategoryId}
              onChange={setFilterCategoryId}
              showSearch
              optionFilterProp="label"
            />
            {hasFilters ? (
              <Button
                type="link"
                size="small"
                onClick={() => {
                  setSearchText('');
                  setFilterCategoryId(undefined);
                }}
                style={{ padding: 0 }}
              >
                Xóa bộ lọc
              </Button>
            ) : null}
          </Space>
        }
      >
        <Table<TopicRow>
          rowKey="id"
          loading={loading}
          dataSource={filteredRows}
          size="middle"
          scroll={{ x: 820 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} chủ đề`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  hasFilters
                    ? 'Không có chủ đề khớp bộ lọc — thử xóa bộ lọc hoặc đổi từ khóa.'
                    : 'Chưa có chủ đề — nhấn Thêm chủ đề.'
                }
              />
            ),
          }}
          columns={[
            createSttColumn<TopicRow>(tablePg),
            {
              title: 'Mã (code)',
              dataIndex: 'code',
              key: 'code',
              width: 140,
              ellipsis: true,
              render: (c: string | null) => c || '—',
            },
            { title: 'Tên', dataIndex: 'name', key: 'name', ellipsis: true },
            {
              title: 'Danh mục',
              key: 'cat',
              ellipsis: true,
              render: (_, r) => r.category?.name || '—',
            },
            ...(canWrite || canDelete
              ? [
                  {
                    title: 'Thao tác',
                    key: 'actions',
                    width: 120,
                    fixed: 'right' as const,
                    render: (_: unknown, r: TopicRow) => (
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
        title={editing ? 'Sửa chủ đề' : 'Thêm chủ đề'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        destroyOnHidden
        forceRender
        okText={editing ? 'Cập nhật' : 'Tạo mới'}
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item name="categoryId" label="Danh mục" rules={[{ required: true, message: 'Chọn danh mục' }]}>
            <Select options={categories.map((c) => ({ value: c.id, label: c.name }))} placeholder="Chọn danh mục" />
          </Form.Item>
          <Form.Item
            name="code"
            label="Mã chủ đề (TOPIC_CODE)"
            rules={[
              { required: true, message: 'Nhập mã chủ đề' },
              {
                validator(_: unknown, value: unknown) {
                  const s = typeof value === 'string' ? value.trim() : '';
                  if (!s) return Promise.reject(new Error('Nhập mã chủ đề'));

                  const n = s.toUpperCase().replace(/\s+/g, '');
                  if (n.length < 2 || n.length > 32) {
                    return Promise.reject(new Error('Độ dài mã: 2–32 ký tự'));
                  }
                  if (!/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(n)) {
                    return Promise.reject(
                      new Error('Chỉ chữ A–Z, số và gạch nối giữa các cụm (ví dụ ATGT, PCCC-LUAT)'),
                    );
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input placeholder="VD: ATGT, PCCC-LUAT" style={{ textTransform: 'uppercase' }} allowClear />
          </Form.Item>
          <Form.Item name="name" label="Tên chủ đề" rules={[{ required: true, message: 'Nhập tên' }]}>
            <Input placeholder="Tên chủ đề" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
