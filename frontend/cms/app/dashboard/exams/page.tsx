'use client';

import { DeleteOutlined, EditOutlined, EyeOutlined, FileTextOutlined, PlusOutlined, ReloadOutlined, RocketOutlined } from '@ant-design/icons';
import { Button, DatePicker, Empty, Form, Input, InputNumber, Modal, Select, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { examStatusLabel } from '@/lib/dashboard-labels';
import type { Dept, ExamRow } from '@/models';

const C = {
  primary: '#1d8fcf',
  ink: 'rgba(0, 0, 0, 0.88)',
};

function statusTagStyle(status: string): { color?: string; bg: string; border: string } {
  if (status === 'PUBLISHED') {
    return {
      color: C.primary,
      bg: 'linear-gradient(135deg, rgba(29,143,207,0.14), rgba(46,171,226,0.1))',
      border: 'none',
    };
  }
  if (status === 'DRAFT') {
    return {
      bg: 'rgba(0,0,0,0.06)',
      border: 'none',
    };
  }
  return {
    bg: 'linear-gradient(135deg, rgba(250,140,22,0.12), rgba(251,191,36,0.08))',
    border: 'none',
  };
}

export default function ExamsPage() {
  const router = useRouter();
  const [rows, setRows] = useState<ExamRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [open, setOpen] = useState(false);
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [form] = Form.useForm<{
    title: string;
    instruction?: string;
    timeLimitMins?: number;
    displayMode: string;
    departmentIds?: string[];
    maxAttemptsPerUser?: number | null;
    availability?: [Dayjs, Dayjs] | null;
  }>();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['exams:write']);
  const canPublish = hasPerms(['exams:publish']);
  const canDelete = hasPerms(['exams:delete']);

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

  const loadDepartments = useCallback(async () => {
    try {
      const d = await apiFetch<Dept[]>('/departments');
      setDepartments(d);
    } catch {
      setDepartments([]);
    }
  }, []);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  const onCreate = async () => {
    try {
      const v = await form.validateFields();
      const range = v.availability;
      await apiFetch('/exams', {
        method: 'POST',
        body: JSON.stringify({
          title: v.title,
          instruction: v.instruction,
          timeLimitMins: v.timeLimitMins,
          displayMode: v.displayMode,
          departmentIds: v.departmentIds?.length ? v.departmentIds : undefined,
          maxAttemptsPerUser: v.maxAttemptsPerUser ?? undefined,
          availableFrom: range?.[0]?.toISOString(),
          availableUntil: range?.[1]?.toISOString(),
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

  const publishExam = async (exam: ExamRow) => {
    if (!canPublish) return message.warning('Cần quyền exams:publish để xuất bản đề');
    try {
      await apiFetch(`/exams/${exam.id}/publish`, { method: 'POST' });
      message.success('Đã xuất bản');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không xuất bản được');
    }
  };

  const deleteExam = async (exam: ExamRow) => {
    if (!canDelete) return message.warning('Cần quyền exams:delete để xóa đề');
    const hasAttempts = (exam._count?.attempts ?? 0) > 0;
    if (exam.status === 'PUBLISHED' || hasAttempts) {
      message.warning('Không thể xóa: đề đã xuất bản hoặc đã có lượt thi.');
      return;
    }
    Modal.confirm({
      title: 'Xóa đề thi?',
      content: 'Thao tác không thể hoàn tác.',
      okText: 'Xóa',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: async () => {
        await apiFetch(`/exams/${exam.id}`, { method: 'DELETE' });
        message.success('Đã xóa đề');
        load();
      },
    });
  };

  return (
    <>
      <DashboardListShell
        icon={<FileTextOutlined />}
        title="Đề thi"
        description="Tạo đề, gắn câu hỏi hoặc pool, xuất bản. Học viên chỉ thấy đề PUBLISHED và theo đơn vị (để trống = mọi đơn vị)."
        headerExtra={
          <Space size={10} wrap>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => load()}
              style={{
                borderRadius: 10,
                borderColor: 'rgba(29, 143, 207, 0.35)',
                color: C.primary,
                background: 'rgba(255,255,255,0.9)',
              }}
            >
              Làm mới
            </Button>
            {canWrite ? (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setOpen(true)}
                style={{
                  borderRadius: 10,
                  height: 36,
                  paddingInline: 18,
                  fontWeight: 600,
                  boxShadow: '0 6px 20px rgba(29, 143, 207, 0.35)',
                  border: 'none',
                  background: 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)',
                }}
              >
                Tạo đề
              </Button>
            ) : null}
          </Space>
        }
      >
        <Table<ExamRow>
          rowKey="id"
          loading={loading}
          dataSource={rows}
          size="middle"
          scroll={{ x: 1120 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['10', '20', '40'],
            showTotal: (total) => `${total} đề`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có đề thi — nhấn Tạo đề để bắt đầu."
              />
            ),
          }}
          columns={[
            createSttColumn<ExamRow>(tablePg),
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
                      background: 'linear-gradient(180deg, #1d8fcf, #5ec0f0)',
                      boxShadow: '0 2px 8px rgba(29, 143, 207, 0.35)',
                    }}
                  />
                  <Link href={`/dashboard/exams/${r.id}`} style={{ minWidth: 0, color: C.ink }} title={t}>
                    <Typography.Text strong ellipsis style={{ color: 'inherit' }}>
                      {t}
                    </Typography.Text>
                  </Link>
                </Space>
              ),
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              width: 148,
              align: 'center',
              render: (s: string) => {
                const st = statusTagStyle(s);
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
                    {examStatusLabel(s)}
                  </Tag>
                );
              },
            },
            {
              title: 'Đơn vị',
              width: 200,
              ellipsis: true,
              render: (_, r) => {
                const list = r.examDepartments ?? [];
                if (!list.length) {
                  return (
                    <Tag style={{ margin: 0, borderRadius: 8, color: C.primary, background: 'rgba(29,143,207,0.08)', border: 'none' }}>
                      Tất cả
                    </Tag>
                  );
                }
                const tags = list.map((x) => x.department.name);
                const shown = tags.slice(0, 2).join(', ');
                const rest = tags.length - 2;
                return (
                  <Tooltip title={tags.join(', ')}>
                    <Typography.Text type="secondary" ellipsis style={{ fontSize: 13 }}>
                      {shown}
                      {rest > 0 ? ` +${rest}` : ''}
                    </Typography.Text>
                  </Tooltip>
                );
              },
            },
            {
              title: 'Lượt / user',
              width: 100,
              align: 'center',
              render: (_, r) => (
                <Typography.Text type="secondary">{r.maxAttemptsPerUser != null ? r.maxAttemptsPerUser : '—'}</Typography.Text>
              ),
            },
            {
              title: 'Phút',
              dataIndex: 'timeLimitMins',
              width: 72,
              align: 'center',
              render: (v: number | null) => (
                <Typography.Text type="secondary">{v != null ? v : '—'}</Typography.Text>
              ),
            },
            {
              title: 'Lượt thi',
              dataIndex: ['_count', 'attempts'],
              width: 96,
              align: 'center',
              render: (n: number) => (
                <Tag
                  style={{
                    margin: 0,
                    borderRadius: 999,
                    padding: '2px 10px',
                    fontWeight: 600,
                    border: 'none',
                    background: 'linear-gradient(135deg, rgba(29,143,207,0.12), rgba(46,171,226,0.08))',
                    color: C.primary,
                  }}
                >
                  {n}
                </Tag>
              ),
            },
            {
              title: 'Người tạo',
              dataIndex: ['createdBy', 'fullName'],
              ellipsis: true,
              render: (name: string) => <Typography.Text type="secondary">{name}</Typography.Text>,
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
                      tooltip: canWrite ? 'Mở & soạn đề' : 'Xem đề',
                      icon: canWrite ? <EditOutlined style={{ fontSize: 15 }} /> : <EyeOutlined style={{ fontSize: 15 }} />,
                      onClick: () => router.push(`/dashboard/exams/${r.id}`),
                      tone: 'primary',
                    },
                    ...(canPublish && r.status !== 'PUBLISHED'
                      ? [
                          {
                            key: 'publish',
                            tooltip: 'Xuất bản',
                            icon: <RocketOutlined style={{ fontSize: 15 }} />,
                            onClick: () => publishExam(r),
                            tone: 'emerald' as const,
                          },
                        ]
                      : []),
                    ...(canDelete
                      ? r.status !== 'PUBLISHED' && (r._count?.attempts ?? 0) === 0
                        ? [
                            {
                              key: 'delete',
                              tooltip: 'Xóa đề thi',
                              icon: <DeleteOutlined style={{ fontSize: 15 }} />,
                              onClick: () => deleteExam(r),
                              danger: true,
                              tone: 'danger' as const,
                            },
                          ]
                        : []
                      : []),
                  ]}
                />
              ),
            },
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
        width={640}
        okButtonProps={{
          disabled: !canWrite,
          style: {
            borderRadius: 10,
            fontWeight: 600,
            minWidth: 120,
            background: 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)',
            border: 'none',
            boxShadow: '0 6px 18px rgba(29, 143, 207, 0.35)',
          },
        }}
        styles={{
          content: { borderRadius: 16, overflow: 'hidden' },
          header: { background: 'linear-gradient(90deg, rgba(29,143,207,0.08), transparent)' },
        }}
      >
        <Form form={form} layout="vertical" requiredMark="optional" initialValues={{ displayMode: 'ONE_BY_ONE' }}>
          <Form.Item name="title" label="Tiêu đề" rules={[{ required: true, message: 'Nhập tiêu đề' }]}>
            <Input placeholder="Tên đề thi" style={{ borderRadius: 10 }} />
          </Form.Item>
          <Form.Item name="instruction" label="Hướng dẫn">
            <Input.TextArea rows={3} placeholder="Hướng dẫn cho thí sinh (tuỳ chọn)" style={{ borderRadius: 10 }} />
          </Form.Item>
          <Form.Item
            name="departmentIds"
            label="Đơn vị được phép thi"
            extra="Không chọn = mọi đơn vị. Chọn một hoặc nhiều đơn vị để giới hạn."
          >
            <Select
              mode="multiple"
              allowClear
              placeholder="Tất cả đơn vị"
              optionFilterProp="label"
              options={departments.map((d) => ({ value: d.id, label: d.name }))}
              style={{ borderRadius: 10 }}
            />
          </Form.Item>
          <Space style={{ display: 'flex' }} size={12} align="start" wrap>
            <Form.Item name="maxAttemptsPerUser" label="Tối đa lượt / user" style={{ flex: 1, minWidth: 160 }}>
              <InputNumber min={1} placeholder="Không giới hạn" style={{ width: '100%', borderRadius: 10 }} />
            </Form.Item>
            <Form.Item name="timeLimitMins" label="Giới hạn thời gian (phút)" style={{ flex: 1, minWidth: 160 }}>
              <InputNumber min={1} style={{ width: '100%', borderRadius: 10 }} />
            </Form.Item>
          </Space>
          <Form.Item name="availability" label="Cửa sổ mở đề (bắt đầu — kết thúc)">
            <DatePicker.RangePicker showTime style={{ width: '100%', borderRadius: 10 }} format="DD/MM/YYYY HH:mm" />
          </Form.Item>
          <Form.Item name="displayMode" label="Hiển thị">
            <Select
              options={[
                { value: 'ONE_BY_ONE', label: 'Từng câu' },
                { value: 'ALL_IN_ONE', label: 'Tất cả trên một trang' },
              ]}
              style={{ borderRadius: 10 }}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
