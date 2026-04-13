'use client';

import { CheckOutlined, CommentOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Empty, Table, Tag, message } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { feedbackStatusLabel } from '@/lib/dashboard-labels';

type Row = {
  id: string;
  content: string;
  status: string;
  createdAt: string;
  resolvedAt: string | null;
  user: { fullName: string; email: string };
};

export default function FeedbacksPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const { hasPerms } = useSessionPermissions();
  const canResolve = hasPerms(['feedbacks:resolve']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<Row[]>('/feedbacks');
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
      <Table<Row>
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
          createSttColumn<Row>(tablePg),
          {
            title: 'Người gửi',
            width: 240,
            ellipsis: true,
            render: (_, r) => `${r.user.fullName} (${r.user.email})`,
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
                <Button size="small" type="primary" icon={<CheckOutlined />} onClick={() => resolve(r.id)}>
                  Xử lý
                </Button>
              ) : null,
          },
        ]}
      />
    </DashboardListShell>
  );
}
