'use client';

import {
  ApartmentOutlined,
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  PlusOutlined,
  ReloadOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import {
  App,
  Badge,
  Button,
  Card,
  DatePicker,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import type { ClassRow, CourseRow } from '@/models';

type ClassFormShape = {
  courseId: string;
  name: string;
  description?: string;
  range?: [Dayjs | null, Dayjs | null] | null;
  status: 'ACTIVE' | 'ARCHIVED';
};

const C = { primary: '#1d8fcf' };

/**
 * Global "Quản lý lớp" page.
 *
 * Hiển thị danh sách tất cả lớp xuyên suốt mọi khoá học. Cho phép filter
 * theo khoá, search theo tên, CRUD nhanh. Quản lý thành viên chi tiết →
 * vào trang khoá học để có UI đầy đủ.
 */
export default function ClassesPage() {
  const { message, modal } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['departments:write']);
  const canDelete = hasPerms(['departments:delete']);

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ClassRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [search, setSearch] = useState('');
  const [filterCourseId, setFilterCourseId] = useState<string | undefined>();
  const [filterStatus, setFilterStatus] = useState<string | undefined>();
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 20 });

  // Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ClassRow | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form] = Form.useForm<ClassFormShape>();

  const loadCourses = useCallback(async () => {
    try {
      const data = await apiFetch<CourseRow[]>('/courses');
      setCourses(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được danh sách khoá học');
    }
  }, [message]);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const qs = filterCourseId ? `?courseId=${filterCourseId}` : '';
      const data = await apiFetch<ClassRow[]>(`/classes${qs}`);
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được danh sách lớp');
    } finally {
      setLoading(false);
    }
  }, [filterCourseId, message]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  // Sync form when opening modal
  useEffect(() => {
    if (!formOpen) return;
    if (editing) {
      form.setFieldsValue({
        courseId: editing.courseId,
        name: editing.name,
        description: editing.description ?? undefined,
        range:
          editing.startsAt || editing.endsAt
            ? [editing.startsAt ? dayjs(editing.startsAt) : null, editing.endsAt ? dayjs(editing.endsAt) : null]
            : undefined,
        status: (editing.status as 'ACTIVE' | 'ARCHIVED') ?? 'ACTIVE',
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        courseId: filterCourseId,
        status: 'ACTIVE',
      });
    }
  }, [formOpen, editing, filterCourseId, form]);

  const filteredRows = useMemo(() => {
    const s = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterStatus && r.status !== filterStatus) return false;
      if (!s) return true;
      return (
        r.name.toLowerCase().includes(s) ||
        (r.description ?? '').toLowerCase().includes(s) ||
        (r.course?.name ?? '').toLowerCase().includes(s)
      );
    });
  }, [rows, search, filterStatus]);

  const submit = async () => {
    setSubmitting(true);
    try {
      const v = await form.validateFields();
      const [startsAt, endsAt] = v.range ?? [null, null];
      const payload = {
        name: v.name.trim(),
        description: v.description?.trim() || null,
        startsAt: startsAt ? startsAt.toISOString() : null,
        endsAt: endsAt ? endsAt.toISOString() : null,
        status: v.status,
      };
      if (editing) {
        await apiFetch(`/classes/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
        message.success('Đã cập nhật lớp');
      } else {
        await apiFetch('/classes', {
          method: 'POST',
          body: JSON.stringify({ ...payload, courseId: v.courseId }),
        });
        message.success('Đã tạo lớp');
      }
      setFormOpen(false);
      setEditing(null);
      loadClasses();
    } catch (e) {
      if (e instanceof Error) message.error(e.message);
    } finally {
      setSubmitting(false);
    }
  };

  const remove = (row: ClassRow) => {
    modal.confirm({
      title: `Xoá lớp "${row.name}"?`,
      content:
        (row._count?.members ?? 0) > 0
          ? `Lớp này có ${row._count?.members} thành viên. Tất cả liên kết sẽ bị xoá.`
          : 'Hành động không thể hoàn tác.',
      okText: 'Xoá',
      okButtonProps: { danger: true },
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await apiFetch(`/classes/${row.id}`, { method: 'DELETE' });
          message.success('Đã xoá lớp');
          loadClasses();
        } catch (e) {
          if (e instanceof Error) message.error(e.message);
        }
      },
    });
  };

  const STATUS_META: Record<string, { color: string; label: string }> = {
    ACTIVE: { color: 'success', label: 'Đang hoạt động' },
    ARCHIVED: { color: 'default', label: 'Đã lưu trữ' },
  };

  return (
    <DashboardListShell
      icon={<ApartmentOutlined />}
      title="Quản lý lớp"
      description="Tổng hợp tất cả lớp (cohort) xuyên suốt mọi khoá học. Mỗi lớp là một đợt chạy của khoá."
      headerExtra={
        <Space size={10} wrap>
          <Button icon={<ReloadOutlined />} onClick={loadClasses}>
            Làm mới
          </Button>
          {canWrite ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
              disabled={courses.length === 0}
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
              Tạo lớp
            </Button>
          ) : null}
        </Space>
      }
      filters={
        <Card
          variant="borderless"
          styles={{ body: { padding: 14 } }}
          style={{ borderRadius: 12, border: '1px solid rgba(0,0,0,0.06)' }}
        >
          <Space wrap size={12}>
            <Input.Search
              placeholder="Tìm theo tên lớp / khoá học"
              allowClear
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 320 }}
            />
            <Select
              allowClear
              placeholder="Lọc theo khoá học"
              prefix={<FilterOutlined />}
              value={filterCourseId}
              onChange={setFilterCourseId}
              style={{ minWidth: 220 }}
              options={courses.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Select
              allowClear
              placeholder="Trạng thái"
              value={filterStatus}
              onChange={setFilterStatus}
              style={{ minWidth: 160 }}
              options={[
                { value: 'ACTIVE', label: 'Đang hoạt động' },
                { value: 'ARCHIVED', label: 'Đã lưu trữ' },
              ]}
            />
          </Space>
        </Card>
      }
    >
      <Table<ClassRow>
        rowKey="id"
        loading={loading}
        dataSource={filteredRows}
        size="middle"
        scroll={{ x: 720 }}
        pagination={bindAntTablePagination(tablePg, setTablePg, {
          showSizeChanger: true,
          pageSizeOptions: ['10', '20', '50'],
          showTotal: (total) => `${total} lớp`,
        })}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                courses.length === 0
                  ? 'Chưa có khoá học — hãy tạo khoá học trước rồi mới tạo lớp.'
                  : 'Chưa có lớp — nhấn Tạo lớp.'
              }
            />
          ),
        }}
        columns={[
          createSttColumn<ClassRow>(tablePg),
          {
            title: 'Tên lớp',
            key: 'name',
            render: (_: unknown, r: ClassRow) => (
              <Space direction="vertical" size={2}>
                <Link href={`/dashboard/classes/${r.id}`}>
                  <Typography.Text strong style={{ cursor: 'pointer' }}>
                    {r.name}
                  </Typography.Text>
                </Link>
                {r.description ? (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {r.description}
                  </Typography.Text>
                ) : null}
              </Space>
            ),
          },
          {
            title: 'Khoá học',
            key: 'course',
            render: (_: unknown, r: ClassRow) =>
              r.course ? (
                <Link href={`/dashboard/courses/${r.course.id}`}>
                  <Tag color="blue" icon={<ApartmentOutlined />}>
                    {r.course.name}
                  </Tag>
                </Link>
              ) : (
                <Typography.Text type="secondary">—</Typography.Text>
              ),
          },
          {
            title: 'Thời gian',
            key: 'date',
            render: (_: unknown, r: ClassRow) => {
              const f = (s?: string | null) => (s ? dayjs(s).format('DD/MM/YYYY') : '—');
              return (
                <Space size={4}>
                  <CalendarOutlined style={{ color: '#94a3b8' }} />
                  <Typography.Text style={{ fontSize: 12 }}>
                    {f(r.startsAt)} → {f(r.endsAt)}
                  </Typography.Text>
                </Space>
              );
            },
          },
          {
            title: 'Thành viên',
            key: 'members',
            width: 110,
            render: (_: unknown, r: ClassRow) => (
              <Badge count={r._count?.members ?? 0} showZero color={C.primary} />
            ),
          },
          {
            title: 'Trạng thái',
            key: 'status',
            width: 140,
            render: (_: unknown, r: ClassRow) => {
              const m = STATUS_META[r.status] ?? { color: 'default', label: r.status };
              return <Tag color={m.color}>{m.label}</Tag>;
            },
          },
          {
            title: 'Thao tác',
            key: 'actions',
            width: 240,
            render: (_: unknown, r: ClassRow) => (
              <Space size={4}>
                {r.course ? (
                  <Tooltip title="Quản lý thành viên trong khoá">
                    <Link href={`/dashboard/courses/${r.course.id}`}>
                      <Button size="small" icon={<TeamOutlined />}>
                        Thành viên
                      </Button>
                    </Link>
                  </Tooltip>
                ) : null}
                <Tooltip title="Sửa">
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    disabled={!canWrite}
                    onClick={() => {
                      setEditing(r);
                      setFormOpen(true);
                    }}
                  />
                </Tooltip>
                <Tooltip title="Xoá">
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    disabled={!canDelete}
                    onClick={() => remove(r)}
                  />
                </Tooltip>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={editing ? 'Cập nhật lớp' : 'Tạo lớp mới'}
        open={formOpen}
        onCancel={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onOk={submit}
        confirmLoading={submitting}
        destroyOnHidden
        okText={editing ? 'Cập nhật' : 'Tạo'}
        cancelText="Huỷ"
      >
        <Form form={form} layout="vertical" requiredMark="optional" preserve={false}>
          <Form.Item name="courseId" label="Khoá học" rules={[{ required: true, message: 'Chọn khoá học' }]}>
            <Select
              placeholder="Chọn khoá học"
              showSearch
              optionFilterProp="label"
              disabled={!!editing}
              options={courses.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label="Tên lớp"
            rules={[{ required: true, message: 'Nhập tên lớp' }, { max: 255 }]}
          >
            <Input placeholder='Ví dụ: "Lớp T05/2026 — ATTT căn bản"' autoFocus />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={2} placeholder="Mô tả ngắn về lớp (tuỳ chọn)" />
          </Form.Item>
          <Form.Item name="range" label="Thời gian (bắt đầu → kết thúc)">
            <DatePicker.RangePicker style={{ width: '100%' }} format="DD/MM/YYYY" />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" initialValue="ACTIVE">
            <Select
              options={[
                { value: 'ACTIVE', label: 'Đang hoạt động' },
                { value: 'ARCHIVED', label: 'Đã lưu trữ' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </DashboardListShell>
  );
}
