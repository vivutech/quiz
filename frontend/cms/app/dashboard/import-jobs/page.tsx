'use client';

import { PlayCircleOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Space, Table, Tag, Typography, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Row = {
  id: string;
  status: string;
  sourceFileUrl: string;
  createdAt: string;
  createdBy: { fullName: string };
  resultSummary?: unknown;
};

export default function ImportJobsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ sourceFileUrl: string }>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Row[]>('/import-jobs');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const processJob = async (jobId: string) => {
    try {
      await apiFetch(`/import-jobs/${jobId}/process`, { method: 'POST' });
      message.success('Đã xử lý job');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi xử lý');
    }
  };

  const onCreate = async () => {
    try {
      const v = await form.validateFields();
      await apiFetch('/import-jobs', { method: 'POST', body: JSON.stringify(v) });
      message.success('Đã tạo job');
      setOpen(false);
      form.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  return (
    <div>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }} align="start">
        <div>
          <Typography.Title level={4} style={{ marginTop: 0 }}>
            Import câu hỏi
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            URL trỏ tới file JSON (mảng các object: topicId, type, content, difficulty, options, correctAnswer, …). Bấm «Xử lý» để
            tải và tạo câu hỏi.
          </Typography.Paragraph>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
          Tạo job
        </Button>
      </Space>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        columns={[
          { title: 'File', dataIndex: 'sourceFileUrl', ellipsis: true },
          { title: 'Trạng thái', dataIndex: 'status', width: 120, render: (s: string) => <Tag>{s}</Tag> },
          { title: 'Kết quả', width: 100, render: (_, r) => (r.resultSummary != null ? JSON.stringify(r.resultSummary).slice(0, 40) : '—') },
          { title: 'Người tạo', dataIndex: ['createdBy', 'fullName'] },
          { title: 'Tạo lúc', dataIndex: 'createdAt', width: 200 },
          {
            title: '',
            width: 110,
            render: (_, r) => (
              <Button
                size="small"
                type="primary"
                icon={<PlayCircleOutlined />}
                disabled={r.status === 'PROCESSING'}
                onClick={() => processJob(r.id)}
              >
                Xử lý
              </Button>
            ),
          },
        ]}
      />

      <Modal title="Tạo job import" open={open} onCancel={() => setOpen(false)} onOk={onCreate} okText="Tạo" destroyOnClose>
        <Form form={form} layout="vertical">
          <Form.Item name="sourceFileUrl" label="URL file nguồn" rules={[{ required: true }]}>
            <Input placeholder="https://..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
