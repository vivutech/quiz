'use client';

import { FileSearchOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Empty, Table, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { SystemLogRow } from '@/models';

export default function SystemLogsPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<SystemLogRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 15 });
  const { hasPerms } = useSessionPermissions();
  const canRead = hasPerms(['systemLogs:read']);

  const load = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const data = await apiFetch<SystemLogRow[]>('/system-logs?limit=80');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }, [canRead, message]);

  useEffect(() => {
    load();
  }, [load]);

  if (!canRead) {
    return <Typography.Text type="danger">Bạn không có quyền xem nhật ký.</Typography.Text>;
  }

  return (
    <DashboardListShell
      icon={<FileSearchOutlined />}
      title="Nhật ký đăng nhập"
      description="system_logs — hành động LOGIN và endpoint (giới hạn 80 bản ghi gần nhất)."
      headerExtra={
        <Button icon={<ReloadOutlined />} onClick={() => load()}>
          Làm mới
        </Button>
      }
    >
      <Table<SystemLogRow>
        rowKey="id"
        loading={loading}
        dataSource={rows}
        size="middle"
        scroll={{ x: 900 }}
        pagination={bindAntTablePagination(tablePg, setTablePg, {
          showSizeChanger: true,
          pageSizeOptions: ['15', '30', '50'],
          showTotal: (total) => `${total} dòng`,
        })}
        locale={{
          emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có nhật ký." />,
        }}
        columns={[
          createSttColumn<SystemLogRow>(tablePg),
          { title: 'Thời gian', dataIndex: 'createdAt', width: 200 },
          {
            title: 'Người dùng',
            ellipsis: true,
            render: (_, r) => r.user ? `${r.user.fullName} (${r.user.email})` : '(người dùng đã bị xóa)',
          },
          { title: 'Hành động', dataIndex: 'action', width: 110 },
          { title: 'Endpoint', dataIndex: 'endpoint', ellipsis: true },
        ]}
      />
    </DashboardListShell>
  );
}
