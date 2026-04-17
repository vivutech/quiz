'use client';

import { ImportOutlined, PlayCircleOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Empty, Form, Input, Modal, Table, Tag, Tooltip } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { ImportJobRow } from '@/models';

export default function ImportJobsPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<ImportJobRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ sourceFileUrl: string }>();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['importJobs:write']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ImportJobRow[]>('/import-jobs');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }, [message]);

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
    <>
      <DashboardListShell
        icon={<ImportOutlined />}
        title="Import câu hỏi"
        description="URL trỏ tới file JSON (mảng các object: topicId, type, content, difficulty, options, correctAnswer, …). Bấm «Xử lý» để tải và tạo câu hỏi."
        headerExtra={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
                Tạo job
              </Button>
            ) : null}
          </>
        }
      >
        <Table<ImportJobRow>
          rowKey="id"
          loading={loading}
          dataSource={rows}
          size="middle"
          scroll={{ x: 960 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} job`,
          })}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có job import." />,
          }}
          columns={[
            createSttColumn<ImportJobRow>(tablePg),
            { title: 'File', dataIndex: 'sourceFileUrl', ellipsis: true },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              width: 130,
              render: (s: string) => <Tag>{s}</Tag>,
            },
            {
              title: 'Kết quả',
              width: 120,
              ellipsis: true,
              render: (_, r) =>
                r.resultSummary != null ? JSON.stringify(r.resultSummary).slice(0, 48) : '—',
            },
            { title: 'Người tạo', dataIndex: ['createdBy', 'fullName'], ellipsis: true },
            { title: 'Tạo lúc', dataIndex: 'createdAt', width: 200 },
            {
              title: 'Thao tác',
              width: 110,
              fixed: 'right',
              render: (_, r) => (
                <DashboardActionBar
                  items={[
                    {
                      key: 'process',
                      tooltip: !canWrite ? 'Cần quyền import-jobs:write' : r.status === 'PROCESSING' ? 'Đang xử lý…' : 'Chạy import',
                      icon: <PlayCircleOutlined style={{ fontSize: 15 }} />,
                      onClick: () => processJob(r.id),
                      disabled: !canWrite || r.status === 'PROCESSING',
                      tone: 'primary',
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      </DashboardListShell>

      <Modal
        title="Tạo job import"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onCreate}
        okText="Tạo"
        destroyOnHidden
        forceRender
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item
            name="sourceFileUrl"
            label="URL file nguồn"
            rules={[{ required: true, message: 'Nhập URL' }]}
          >
            <Input placeholder="https://..." />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
