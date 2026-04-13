'use client';

import { FileTextOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Empty, Form, Input, InputNumber, Modal, Select, Table, Tag, message } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { examStatusLabel } from '@/lib/dashboard-labels';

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

export default function ExamsPage() {
  const [rows, setRows] = useState<ExamRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ title: string; instruction?: string; timeLimitMins?: number; displayMode: string }>();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['exams:write']);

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
    <>
      <DashboardListShell
        icon={<FileTextOutlined />}
        title="Đề thi"
        description="Tạo phần thi, gắn câu hỏi hoặc pool, rồi xuất bản. Học viên chỉ thấy đề ở trạng thái PUBLISHED."
        headerExtra={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
                Tạo đề
              </Button>
            ) : null}
          </>
        }
      >
        <Table<ExamRow>
          rowKey="id"
          loading={loading}
          dataSource={rows}
          size="middle"
          scroll={{ x: 920 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '40'],
            showTotal: (total) => `${total} đề`,
          })}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có đề thi." />,
          }}
          columns={[
            createSttColumn<ExamRow>(tablePg),
            {
              title: 'Tiêu đề',
              dataIndex: 'title',
              ellipsis: true,
              render: (t, r) => <Link href={`/dashboard/exams/${r.id}`}>{t}</Link>,
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              width: 150,
              render: (s: string) => (
                <Tag color={s === 'PUBLISHED' ? 'green' : s === 'DRAFT' ? 'default' : 'orange'}>
                  {examStatusLabel(s)}
                </Tag>
              ),
            },
            { title: 'Phút', dataIndex: 'timeLimitMins', width: 80 },
            { title: 'Lượt thi', dataIndex: ['_count', 'attempts'], width: 100 },
            { title: 'Người tạo', dataIndex: ['createdBy', 'fullName'], ellipsis: true },
          ]}
        />
      </DashboardListShell>

      <Modal
        title="Tạo đề mới"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onCreate}
        okText="Tạo"
        destroyOnClose
        width={560}
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={form} layout="vertical" requiredMark="optional" initialValues={{ displayMode: 'ONE_BY_ONE' }}>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true, message: 'Nhập tiêu đề' }]}>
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
    </>
  );
}
