'use client';

import { PlusOutlined } from '@ant-design/icons';
import { Button, Form, Input, InputNumber, Modal, Select, Space, Table, Tag, Typography, message } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type ExamRow = {
  id: string;
  title: string;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  createdAt: string;
  createdBy: { fullName: string };
  _count: { attempts: number };
};

const EXAM_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Nháp',
  PUBLISHED: 'Đã xuất bản',
  ARCHIVED: 'Lưu trữ',
};

export default function ExamsPage() {
  const [rows, setRows] = useState<ExamRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ title: string; instruction?: string; timeLimitMins?: number; displayMode: string }>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ExamRow[]>('/exams');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải danh sách');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const onCreate = async () => {
    try {
      const v = await form.validateFields();
      await apiFetch('/exams', {
        method: 'POST',
        body: JSON.stringify({
          title: v.title,
          instruction: v.instruction,
          timeLimitMins: v.timeLimitMins,
          displayMode: v.displayMode,
        }),
      });
      message.success('Đã tạo đề');
      setOpen(false);
      form.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Không tạo được');
    }
  };

  return (
    <div>
      <Space style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }} align="start">
        <div>
          <Typography.Title level={4} style={{ marginTop: 0 }}>
            Đề thi
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            Tạo phần thi, gắn câu hỏi hoặc pool, rồi xuất bản. Học viên chỉ thấy đề ở trạng thái PUBLISHED.
          </Typography.Paragraph>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
          Tạo đề
        </Button>
      </Space>

      <Table
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={{ pageSize: 10 }}
        columns={[
          { title: 'Tiêu đề', dataIndex: 'title', render: (t, r) => <Link href={`/dashboard/exams/${r.id}`}>{t}</Link> },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            render: (s: string) => (
              <Tag color={s === 'PUBLISHED' ? 'green' : s === 'DRAFT' ? 'default' : 'orange'}>
                {EXAM_STATUS_LABELS[s] ?? s}
              </Tag>
            ),
          },
          { title: 'Phút', dataIndex: 'timeLimitMins', width: 80 },
          { title: 'Lượt thi', dataIndex: ['_count', 'attempts'], width: 90 },
          { title: 'Người tạo', dataIndex: ['createdBy', 'fullName'] },
        ]}
      />

      <Modal title="Tạo đề mới" open={open} onCancel={() => setOpen(false)} onOk={onCreate} okText="Tạo" destroyOnClose>
        <Form form={form} layout="vertical" initialValues={{ displayMode: 'ONE_BY_ONE' }}>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="instruction" label="Hướng dẫn">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item name="timeLimitMins" label="Giới hạn thời gian (phút)">
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="displayMode" label="Hiển thị">
            <Select
              options={[
                { value: 'ONE_BY_ONE', label: 'Từng câu' },
                { value: 'ALL_IN_ONE', label: 'Tất cả trên một trang' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
