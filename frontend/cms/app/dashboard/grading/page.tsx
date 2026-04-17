'use client';

import { AuditOutlined, EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Empty, Table, Tag } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { attemptStatusLabel } from '@/lib/dashboard-labels';
import type { PendingGradingListRow } from '@/models';

export default function GradingListPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<PendingGradingListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const { hasPerms } = useSessionPermissions();
  const canRead = hasPerms(['grading:read']);

  const load = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const data = await apiFetch<PendingGradingListRow[]>('/attempts/pending-grading');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, [canRead, message]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <DashboardListShell
      icon={<AuditOutlined />}
      title="Chấm bài"
      description="Các lượt thi đang chờ chấm (tự luận / bài cần chấm tay). Mở chi tiết để nhập điểm và hoàn tất."
      headerExtra={
        <Button icon={<ReloadOutlined />} onClick={() => load()}>
          Làm mới
        </Button>
      }
    >
      <Table<PendingGradingListRow>
        rowKey="id"
        loading={loading}
        dataSource={rows}
        size="middle"
        scroll={{ x: 880 }}
        pagination={bindAntTablePagination(tablePg, setTablePg, {
          showSizeChanger: true,
          pageSizeOptions: ['12', '24', '48'],
          showTotal: (total) => `${total} lượt`,
        })}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có bài chờ chấm." />
          ),
        }}
        columns={[
          createSttColumn<PendingGradingListRow>(tablePg),
          { title: 'Đề thi', dataIndex: ['exam', 'title'], ellipsis: true },
          {
            title: 'Học viên',
            ellipsis: true,
            render: (_, r) => `${r.user.fullName} (${r.user.email})`,
          },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            width: 160,
            render: (s: string) => <Tag color="orange">{attemptStatusLabel(s)}</Tag>,
          },
          { title: 'Nộp lúc', dataIndex: 'endTime', width: 200 },
          {
            title: 'Thao tác',
            width: 130,
            fixed: 'right',
            render: (_, r) => (
              <Link href={`/dashboard/grading/${r.id}`}>
                <DashboardActionBar
                  items={[
                    {
                      key: 'open',
                      tooltip: 'Mở chấm',
                      icon: <EyeOutlined style={{ fontSize: 15 }} />,
                      tone: 'primary',
                    },
                  ]}
                />
              </Link>
            ),
          },
        ]}
      />
    </DashboardListShell>
  );
}
