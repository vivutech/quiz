'use client';

import {
  CalendarTwoTone,
  CheckSquareOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FormOutlined,
  PlusOutlined,
  ReloadOutlined,
  RocketOutlined,
  TeamOutlined,
  TrophyTwoTone,
} from '@ant-design/icons';
import { App, Badge, Button, Col, Empty, Input, Modal, Row, Select, Space, Table, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { contestStatusLabel } from '@/lib/dashboard-labels';
import type { ContestRow, ContestStatus } from '@/models';
import dayjs from 'dayjs';

const C = {
  primary: '#1d8fcf',
  amber: '#f59e0b',
  ink: 'rgba(0, 0, 0, 0.88)',
};

function contestStatusStyle(status: ContestStatus): { color?: string; bg: string; border: string } {
  if (status === 'PUBLISHED') {
    return {
      color: '#22c55e',
      bg: 'linear-gradient(135deg, rgba(34,197,94,0.14), rgba(34,197,94,0.08))',
      border: 'none',
    };
  }
  if (status === 'DRAFT') {
    return { bg: 'rgba(0,0,0,0.06)', border: 'none' };
  }
  return {
    bg: 'linear-gradient(135deg, rgba(250,140,22,0.12), rgba(251,191,36,0.08))',
    border: 'none',
  };
}

function StatCell({
  icon,
  value,
  label,
  color,
}: {
  icon: ReactNode;
  value: number;
  label: string;
  color: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 14px',
        background: `${color}0d`,
        borderRadius: 10,
        border: `1px solid ${color}22`,
        height: '100%',
        minWidth: 0,
      }}
    >
      <div
        style={{
          width: 42,
          height: 42,
          borderRadius: 10,
          background: `${color}18`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color,
          fontSize: 20,
          flexShrink: 0,
        }}
      >
        {icon}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 20, fontWeight: 700, lineHeight: 1.2, color: '#111' }}>
          {value.toLocaleString('vi-VN')}
        </div>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.5)', marginTop: 2, whiteSpace: 'nowrap' }}>
          {label}
        </div>
      </div>
    </div>
  );
}

export default function ContestsPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const [rows, setRows] = useState<ContestRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });

  const [searchText, setSearchText] = useState('');
  const [filterStatus, setFilterStatus] = useState<ContestStatus | undefined>(undefined);

  const { hasPerms } = useSessionPermissions();
  const canCreate = hasPerms(['contests:create']);
  const canUpdate = hasPerms(['contests:update']);
  const canPublish = hasPerms(['contests:publish']);
  const canDelete = hasPerms(['contests:delete']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ContestRow[]>('/contests');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải danh sách');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(
    () => ({
      total: rows.length,
      published: rows.filter((r) => r.status === 'PUBLISHED').length,
      draft: rows.filter((r) => r.status === 'DRAFT').length,
      archived: rows.filter((r) => r.status === 'ARCHIVED').length,
    }),
    [rows],
  );

  const filteredRows = useMemo(() => {
    let result = rows;
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      result = result.filter((r) =>
        r.title.toLowerCase().includes(q) || (r.code ?? '').toLowerCase().includes(q),
      );
    }
    if (filterStatus) result = result.filter((r) => r.status === filterStatus);
    return result;
  }, [rows, searchText, filterStatus]);

  const publishContest = async (row: ContestRow) => {
    if (!canPublish) return message.warning('Cần quyền contests:publish');
    try {
      await apiFetch(`/contests/${row.id}/publish`, { method: 'POST' });
      message.success('Đã publish cuộc thi');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không publish được');
    }
  };

  const deleteContest = async (row: ContestRow) => {
    if (!canDelete) return message.warning('Cần quyền contests:delete');
    if (row.status === 'PUBLISHED') {
      message.warning('Không thể xóa cuộc thi đang publish. Hãy lưu trữ trước.');
      return;
    }
    Modal.confirm({
      title: 'Xóa cuộc thi?',
      content: 'Thao tác không thể hoàn tác.',
      okText: 'Xóa',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await apiFetch(`/contests/${row.id}`, { method: 'DELETE' });
          message.success('Đã xóa cuộc thi');
          load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Không xóa được');
        }
      },
    });
  };

  const filterPanel = (
    <div>
      <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
        <Col xs={12} sm={6}>
          <StatCell
            icon={<TrophyTwoTone twoToneColor={C.amber} />}
            value={stats.total}
            label="Tổng cuộc thi"
            color={C.amber}
          />
        </Col>
        <Col xs={12} sm={6}>
          <StatCell icon={<CheckSquareOutlined />} value={stats.published} label="Đang mở" color="#22c55e" />
        </Col>
        <Col xs={12} sm={6}>
          <StatCell icon={<FormOutlined />} value={stats.draft} label="Nháp" color="#94a3b8" />
        </Col>
        <Col xs={12} sm={6}>
          <StatCell icon={<CalendarTwoTone twoToneColor="#fa8c16" />} value={stats.archived} label="Lưu trữ" color="#fa8c16" />
        </Col>
      </Row>
      <Row gutter={[8, 8]} align="middle">
        <Col xs={24} sm={16}>
          <Input
            prefix={<span style={{ color: 'rgba(0,0,0,0.35)', marginRight: 4 }}>🔍</span>}
            placeholder="Tìm theo tiêu đề hoặc mã cuộc thi..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
          />
        </Col>
        <Col xs={24} sm={8}>
          <Select
            placeholder="Trạng thái"
            allowClear
            style={{ width: '100%' }}
            value={filterStatus}
            onChange={setFilterStatus}
            options={[
              { value: 'DRAFT', label: 'Nháp' },
              { value: 'PUBLISHED', label: 'Đang mở' },
              { value: 'ARCHIVED', label: 'Đã lưu trữ' },
            ]}
          />
        </Col>
      </Row>
    </div>
  );

  return (
    <DashboardListShell
      icon={<TrophyTwoTone twoToneColor={C.amber} />}
      title="Cuộc thi"
      description="Tổ chức cuộc thi độc lập: bộ câu hỏi riêng, thời gian & điều kiện tham gia, bảng xếp hạng."
      filters={filterPanel}
      headerExtra={
        <Space size={10} wrap>
          <Button
            icon={<ReloadOutlined />}
            onClick={() => load()}
            style={{
              borderRadius: 10,
              borderColor: 'rgba(245, 158, 11, 0.35)',
              color: C.amber,
              background: 'rgba(255,255,255,0.9)',
            }}
          >
            Làm mới
          </Button>
          {canCreate ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => router.push('/dashboard/contests/new')}
              style={{
                borderRadius: 10,
                height: 36,
                paddingInline: 18,
                fontWeight: 600,
                boxShadow: '0 6px 20px rgba(245, 158, 11, 0.35)',
                border: 'none',
                background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
              }}
            >
              Tạo cuộc thi
            </Button>
          ) : null}
        </Space>
      }
    >
      <Table<ContestRow>
        rowKey="id"
        loading={loading}
        dataSource={filteredRows}
        size="middle"
        scroll={{ x: 980 }}
        pagination={bindAntTablePagination(tablePg, setTablePg, {
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '40'],
          showTotal: (total) =>
            total !== rows.length ? `${total} / ${rows.length} cuộc thi` : `${total} cuộc thi`,
        })}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                searchText || filterStatus
                  ? 'Không tìm thấy cuộc thi phù hợp.'
                  : 'Chưa có cuộc thi — nhấn Tạo cuộc thi để bắt đầu.'
              }
            />
          ),
        }}
        columns={[
          createSttColumn<ContestRow>(tablePg),
          {
            title: 'Tiêu đề',
            dataIndex: 'title',
            ellipsis: true,
            render: (t: string, r) => (
              <Space size={10} align="center" style={{ maxWidth: '100%' }}>
                <span
                  style={{
                    width: 4,
                    height: 22,
                    borderRadius: 3,
                    flexShrink: 0,
                    background: 'linear-gradient(180deg, #f59e0b, #fbbf24)',
                    boxShadow: '0 2px 8px rgba(245,158,11,0.35)',
                  }}
                />
                <div style={{ minWidth: 0 }}>
                  <Link href={`/dashboard/contests/${r.id}`} style={{ color: C.ink }} title={t}>
                    <Typography.Text strong ellipsis style={{ color: 'inherit' }}>
                      {t}
                    </Typography.Text>
                  </Link>
                  {r.code ? (
                    <div style={{ fontSize: 11, color: 'rgba(0,0,0,0.45)' }}>#{r.code}</div>
                  ) : null}
                </div>
              </Space>
            ),
          },
          {
            title: 'Thời gian',
            width: 220,
            render: (_, r) => (
              <Space direction="vertical" size={2}>
                <Typography.Text style={{ fontSize: 12 }}>
                  <b>Mở:</b> {dayjs(r.startAt).format('DD/MM/YYYY HH:mm')}
                </Typography.Text>
                <Typography.Text style={{ fontSize: 12 }}>
                  <b>Đóng:</b> {dayjs(r.endAt).format('DD/MM/YYYY HH:mm')}
                </Typography.Text>
              </Space>
            ),
          },
          {
            title: 'Câu hỏi',
            dataIndex: 'questionCount',
            width: 92,
            align: 'center',
            render: (_: unknown, r) => (
              <Tag
                style={{
                  margin: 0,
                  borderRadius: 999,
                  padding: '2px 10px',
                  fontWeight: 600,
                  border: 'none',
                  background: 'rgba(29,143,207,0.12)',
                  color: C.primary,
                }}
              >
                {r.questionCount ?? 0}
              </Tag>
            ),
          },
          {
            title: 'Hiển thị',
            width: 110,
            render: (_, r) => (
              <Space size={4} wrap>
                {r.featured ? (
                  <Tag color="gold" style={{ margin: 0, borderRadius: 8 }}>
                    Nổi bật
                  </Tag>
                ) : null}
                {r.showOnHome ? (
                  <Tag color="blue" style={{ margin: 0, borderRadius: 8 }}>
                    Trang chủ
                  </Tag>
                ) : null}
              </Space>
            ),
          },
          {
            title: 'Trạng thái',
            dataIndex: 'status',
            width: 138,
            align: 'center',
            render: (s: ContestStatus) => {
              const st = contestStatusStyle(s);
              return (
                <Tag
                  style={{
                    margin: 0,
                    borderRadius: 999,
                    padding: '3px 12px',
                    fontWeight: 600,
                    background: st.bg,
                    border: st.border,
                    color: st.color,
                  }}
                >
                  {contestStatusLabel(s)}
                </Tag>
              );
            },
          },
          {
            title: 'Thao tác',
            key: 'actions',
            width: 168,
            fixed: 'right',
            align: 'center',
            render: (_, r) => (
              <DashboardActionBar
                items={[
                  {
                    key: 'open',
                    tooltip: canUpdate ? 'Mở & chỉnh sửa' : 'Xem cuộc thi',
                    icon: canUpdate ? <EditOutlined style={{ fontSize: 15 }} /> : <EyeOutlined style={{ fontSize: 15 }} />,
                    onClick: () => router.push(`/dashboard/contests/${r.id}`),
                    tone: 'primary',
                  },
                  ...(canPublish && r.status === 'DRAFT'
                    ? [
                        {
                          key: 'publish',
                          tooltip: 'Publish cuộc thi',
                          icon: <RocketOutlined style={{ fontSize: 15 }} />,
                          onClick: () => publishContest(r),
                          tone: 'emerald' as const,
                        },
                      ]
                    : []),
                  ...(canDelete && r.status !== 'PUBLISHED'
                    ? [
                        {
                          key: 'delete',
                          tooltip: 'Xóa cuộc thi',
                          icon: <DeleteOutlined style={{ fontSize: 15 }} />,
                          onClick: () => deleteContest(r),
                          danger: true,
                          tone: 'danger' as const,
                        },
                      ]
                    : []),
                ]}
              />
            ),
          },
        ]}
      />
    </DashboardListShell>
  );
}
