'use client';

import { CheckOutlined, CommentOutlined, ReloadOutlined } from '@ant-design/icons';
import { App, Button, Empty, Table, Tag } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { feedbackStatusLabel } from '@/lib/dashboard-labels';
import type { FeedbackListRow } from '@/models';

export default function FeedbacksPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<FeedbackListRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const { hasPerms } = useSessionPermissions();
  const canResolve = hasPerms(['feedbacks:resolve']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<FeedbackListRow[]>('/feedbacks');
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

  const resolve = async (id: string) => {
    try {
      await apiFetch(`/feedbacks/${id}/resolve`, { method: 'PATCH' });
      message.success('Đã đánh dấu xử lý');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  return (
    <DashboardListShell
      icon={<CommentOutlined />}
      title="Phản hồi"
      description="Phản hồi từ học viên và người dùng. ADMIN có thể đánh dấu đã xử lý khi phản hồi còn ở trạng thái chờ xử lý."
      headerExtra={
        <Button icon={<ReloadOutlined />} onClick={() => load()}>
          Làm mới
        </Button>
      }
    >
      <Table<FeedbackListRow>
        rowKey="id"
        loading={loading}
        dataSource={rows}
        size="middle"
        scroll={{ x: 900 }}
        pagination={bindAntTablePagination(tablePg, setTablePg, {
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '40'],
          showTotal: (total) => `${total} phản hồi`,
        })}
        locale={{
          emptyText: (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có phản hồi." />
          ),
        }}
        columns={[
          createSttColumn<FeedbackListRow>(tablePg),
          {
            title: 'Người gửi',
            width: 240,
            ellipsis: true,
            render: (_, r) => r.user ? `${r.user.fullName} (${r.user.email})` : '(người dùng đã bị xóa)',
          },
          { title: 'Nội dung', dataIndex: 'content', ellipsis: true },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            width: 120,
            render: (s: string) => (
              <Tag color={s === 'RESOLVED' ? 'green' : 'gold'}>{feedbackStatusLabel(s)}</Tag>
            ),
          },
          { title: 'Gửi lúc', dataIndex: 'createdAt', width: 200 },
          {
            title: 'Thao tác',
            width: 120,
            fixed: 'right',
            render: (_, r) =>
              canResolve && r.status === 'PENDING' ? (
                <DashboardActionBar
                  items={[
                    {
                      key: 'resolve',
                      tooltip: 'Xử lý',
                      icon: <CheckOutlined style={{ fontSize: 15 }} />,
                      onClick: () => resolve(r.id),
                      tone: 'emerald',
                    },
                  ]}
                />
              ) : null,
          },
        ]}
      />
    </DashboardListShell>
  );
}
