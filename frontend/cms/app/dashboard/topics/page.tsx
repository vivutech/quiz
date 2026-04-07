'use client';

import { Button, Form, Input, Modal, Select, Space, Table, Typography, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Category = { id: string; name: string };
type Topic = {
  id: string;
  name: string;
  categoryId: string;
  category?: { id: string; name: string };
};

export default function TopicsPage() {
  const [rows, setRows] = useState<Topic[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Topic | null>(null);
  const [form] = Form.useForm();

  const loadCats = useCallback(async () => {
    const data = await apiFetch<Category[]>('/categories');
    setCategories(data);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Topic[]>('/topics');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCats().catch(() => undefined);
  }, [loadCats]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    setOpen(true);
  };

  const openEdit = (r: Topic) => {
    setEditing(r);
    form.setFieldsValue({ name: r.name, categoryId: r.categoryId });
    setOpen(true);
  };

  const onSubmit = async () => {
    const v = await form.validateFields();
    try {
      if (editing) {
        await apiFetch(`/topics/${editing.id}`, { method: 'PATCH', body: JSON.stringify(v) });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/topics', { method: 'POST', body: JSON.stringify(v) });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const onDelete = (r: Topic) => {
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
    <div>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Chủ đề
        </Typography.Title>
        <Button type="primary" onClick={openCreate}>
          Thêm chủ đề
        </Button>
      </Space>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        columns={[
          { title: 'Tên', dataIndex: 'name', key: 'name' },
          {
            title: 'Danh mục',
            key: 'cat',
            render: (_, r) => r.category?.name || '—',
          },
          {
            title: '',
            key: 'actions',
            width: 160,
            render: (_, r) => (
              <Space>
                <Button size="small" onClick={() => openEdit(r)}>
                  Sửa
                </Button>
                <Button size="small" danger onClick={() => onDelete(r)}>
                  Xóa
                </Button>
              </Space>
            ),
          },
        ]}
      />
      <Modal
        title={editing ? 'Sửa chủ đề' : 'Thêm chủ đề'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="categoryId" label="Danh mục" rules={[{ required: true }]}>
            <Select
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              placeholder="Chọn danh mục"
            />
          </Form.Item>
          <Form.Item name="name" label="Tên chủ đề" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
