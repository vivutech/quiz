'use client';

import { AuditOutlined, EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Empty, Table, Tag, message } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { attemptStatusLabel } from '@/lib/dashboard-labels';

type Row = {
  id: string;
  status: string;
  endTime: string | null;
  exam: { id: string; title: string };
  user: { fullName: string; email: string };
};

export default function GradingListPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const { hasPerms } = useSessionPermissions();
  const canRead = hasPerms(['grading:read']);

  const load = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const data = await apiFetch<Row[]>('/attempts/pending-grading');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, [canRead]);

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
      <Table<Row>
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
          createSttColumn<Row>(tablePg),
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
                <Button type="primary" size="small" icon={<EyeOutlined />}>
                  Mở chấm
                </Button>
              </Link>
            ),
          },
        ]}
      />
    </DashboardListShell>
  );
}
