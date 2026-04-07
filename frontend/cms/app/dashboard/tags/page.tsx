'use client';

import { Button, Form, Input, Modal, Space, Table, Typography, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Tag = { id: string; name: string };

export default function TagsPage() {
  const [rows, setRows] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Tag | null>(null);
  const [form] = Form.useForm();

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
    <div>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Tags kiến thức
        </Typography.Title>
        <Button type="primary" onClick={openCreate}>
          Thêm tag
        </Button>
      </Space>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        columns={[
          { title: 'Tên', dataIndex: 'name', key: 'name' },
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
        title={editing ? 'Sửa tag' : 'Thêm tag'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        destroyOnClose
      >
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="Tên" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
