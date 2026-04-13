'use client';

import { PlusOutlined, ReloadOutlined, TeamOutlined } from '@ant-design/icons';
import { Button, Empty, Form, Input, Modal, Table, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

type Row = { id: string; name: string; _count: { users: number } };

export default function DepartmentsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm<{ name: string }>();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['departments:write']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Row[]>('/departments');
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

  const onCreate = async () => {
    try {
      const v = await form.validateFields();
      await apiFetch('/departments', { method: 'POST', body: JSON.stringify(v) });
      message.success('Đã tạo');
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
        icon={<TeamOutlined />}
        title="Đơn vị / khoa"
        description="Nhóm người dùng theo đơn vị. Số user hiển thị số tài khoản đang gắn với đơn vị."
        headerExtra={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setOpen(true)}>
                Thêm đơn vị
              </Button>
            ) : null}
          </>
        }
      >
        <Table<Row>
          rowKey="id"
          loading={loading}
          dataSource={rows}
          size="middle"
          scroll={{ x: 480 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} đơn vị`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có đơn vị — nhấn Thêm đơn vị."
              />
            ),
          }}
          columns={[
            createSttColumn<Row>(tablePg),
            { title: 'Tên', dataIndex: 'name', ellipsis: true },
            { title: 'Số user', dataIndex: ['_count', 'users'], width: 100 },
          ]}
        />
      </DashboardListShell>

      <Modal
        title="Đơn vị mới"
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onCreate}
        okText="Lưu"
        destroyOnClose
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item name="name" label="Tên" rules={[{ required: true, message: 'Nhập tên' }]}>
            <Input placeholder="Tên đơn vị" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
