'use client';

import { AuditOutlined, CheckCircleOutlined, EyeOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { App, Button, Empty, Input, Segmented, Table, Tag, Tooltip, Typography } from 'antd';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { attemptStatusLabel } from '@/lib/dashboard-labels';
import type { GradedAttemptRow, GradedAttemptsResponse, PendingGradingListRow } from '@/models';

type Tab = 'pending' | 'graded';

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

function formatScore(value: number | string | null): string {
  if (value === null || value === undefined) return '—';
  const num = typeof value === 'string' ? Number(value) : value;
  if (Number.isNaN(num)) return '—';
  return num.toFixed(2);
}

export default function GradingListPage() {
  const { message } = App.useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab: Tab = searchParams.get('tab') === 'graded' ? 'graded' : 'pending';
  const [tab, setTab] = useState<Tab>(initialTab);

  const [pendingRows, setPendingRows] = useState<PendingGradingListRow[]>([]);
  const [gradedData, setGradedData] = useState<GradedAttemptsResponse>({
    total: 0,
    page: 1,
    limit: 12,
    rows: [],
  });
  const [loading, setLoading] = useState(false);
  const [pendingPg, setPendingPg] = useState({ current: 1, pageSize: 12 });
  const [gradedPg, setGradedPg] = useState({ current: 1, pageSize: 12 });
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const { hasPerms } = useSessionPermissions();
  const canRead = hasPerms(['grading:read']);

  // Sync URL khi tab đổi để link sharable
  useEffect(() => {
    const url = new URL(window.location.href);
    if (tab === 'graded') url.searchParams.set('tab', 'graded');
    else url.searchParams.delete('tab');
    router.replace(`${url.pathname}${url.search}`, { scroll: false });
  }, [tab, router]);

  const loadPending = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const data = await apiFetch<PendingGradingListRow[]>('/attempts/pending-grading');
      setPendingRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, [canRead, message]);

  const loadGraded = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        graderId: 'me',
        page: String(gradedPg.current),
        limit: String(gradedPg.pageSize),
      });
      if (search.trim()) params.set('search', search.trim());
      const data = await apiFetch<GradedAttemptsResponse>(`/attempts/graded?${params.toString()}`);
      setGradedData(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, [canRead, gradedPg.current, gradedPg.pageSize, message, search]);

  useEffect(() => {
    if (tab === 'pending') void loadPending();
    else void loadGraded();
  }, [tab, loadPending, loadGraded]);

  const segmentedOptions = useMemo(
    () => [
      {
        label: (
          <span>
            <AuditOutlined style={{ marginRight: 6 }} />
            Chờ chấm{pendingRows.length > 0 ? ` (${pendingRows.length})` : ''}
          </span>
        ),
        value: 'pending' as const,
      },
      {
        label: (
          <span>
            <CheckCircleOutlined style={{ marginRight: 6 }} />
            Đã chấm{gradedData.total > 0 ? ` (${gradedData.total})` : ''}
          </span>
        ),
        value: 'graded' as const,
      },
    ],
    [pendingRows.length, gradedData.total],
  );

  const reload = () => (tab === 'pending' ? loadPending() : loadGraded());

  return (
    <DashboardListShell
      icon={<AuditOutlined />}
      title="Chấm bài"
      description={
        tab === 'pending'
          ? 'Các lượt thi đang chờ chấm (tự luận / bài cần chấm tay). Mở chi tiết để nhập điểm và hoàn tất.'
          : 'Các lượt thi bạn đã chấm. Có thể xem lại điểm/nhận xét hoặc sửa nếu cần.'
      }
      headerExtra={
        <Button icon={<ReloadOutlined />} onClick={() => reload()}>
          Làm mới
        </Button>
      }
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <Segmented
          options={segmentedOptions}
          value={tab}
          onChange={(v) => setTab(v as Tab)}
          size="large"
        />
        {tab === 'graded' && (
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm theo học viên, đề..."
            style={{ maxWidth: 320 }}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onPressEnter={() => {
              setGradedPg({ ...gradedPg, current: 1 });
              setSearch(searchInput);
            }}
            onClear={() => {
              setSearchInput('');
              setSearch('');
              setGradedPg({ ...gradedPg, current: 1 });
            }}
          />
        )}
      </div>

      {tab === 'pending' ? (
        <Table<PendingGradingListRow>
          rowKey="id"
          loading={loading}
          dataSource={pendingRows}
          size="middle"
          scroll={{ x: 880 }}
          pagination={bindAntTablePagination(pendingPg, setPendingPg, {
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
            createSttColumn<PendingGradingListRow>(pendingPg),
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
            { title: 'Nộp lúc', dataIndex: 'endTime', width: 200, render: (v: string | null) => formatDateTime(v) },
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
      ) : (
        <Table<GradedAttemptRow>
          rowKey="id"
          loading={loading}
          dataSource={gradedData.rows}
          size="middle"
          scroll={{ x: 1080 }}
          pagination={bindAntTablePagination(gradedPg, setGradedPg, {
            total: gradedData.total,
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} lượt`,
          })}
          locale={{
            emptyText: (
              <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có bài nào được chấm." />
            ),
          }}
          columns={[
            createSttColumn<GradedAttemptRow>(gradedPg),
            { title: 'Đề thi', dataIndex: ['exam', 'title'], ellipsis: true },
            {
              title: 'Học viên',
              ellipsis: true,
              render: (_, r) => `${r.user.fullName} (${r.user.email})`,
            },
            {
              title: 'Điểm',
              dataIndex: 'totalScore',
              width: 90,
              align: 'right',
              render: (v: number | string | null) => (
                <Typography.Text strong>{formatScore(v)}</Typography.Text>
              ),
            },
            {
              title: 'Nhận xét',
              dataIndex: 'hasFeedback',
              width: 120,
              align: 'center',
              render: (has: boolean) =>
                has ? (
                  <Tooltip title="Có nhận xét chung">
                    <Tag color="blue">Đã có</Tag>
                  </Tooltip>
                ) : (
                  <Tag>Chưa có</Tag>
                ),
            },
            {
              title: 'Ngày chấm',
              dataIndex: 'gradedAt',
              width: 170,
              render: (v: string | null) => formatDateTime(v),
            },
            {
              title: 'Thao tác',
              width: 130,
              fixed: 'right',
              render: (_, r) => (
                <Link href={`/dashboard/grading/${r.id}`}>
                  <DashboardActionBar
                    items={[
                      {
                        key: 'view',
                        tooltip: 'Xem / sửa điểm',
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
      )}
    </DashboardListShell>
  );
}
