'use client';

import { ApartmentOutlined, BarChartOutlined, BookOutlined, DeleteOutlined, EditOutlined, EyeOutlined, PlusOutlined, ReloadOutlined, TeamOutlined, UserAddOutlined } from '@ant-design/icons';
import { App, Button, Card, Checkbox, Col, Drawer, Empty, Form, Input, Modal, Row, Segmented, Select, Space, Table, Tag, Tooltip, Typography } from 'antd';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { CourseDetail, CourseProgressionMode, CourseRow, CourseUserOpt } from '@/models';

const C = {
  primary: '#1d8fcf',
  primarySoft: 'rgba(29, 143, 207, 0.1)',
  violet: '#7c3aed',
  violetSoft: 'rgba(124, 58, 237, 0.1)',
  emerald: '#059669',
  emeraldSoft: 'rgba(5, 150, 105, 0.1)',
  ink: 'rgba(0, 0, 0, 0.88)',
};

const MODAL_SECTION_PICK: CSSProperties = {
  borderRadius: 14,
  border: `1px solid rgba(29, 143, 207, 0.22)`,
  background: 'linear-gradient(165deg, rgba(29, 143, 207, 0.09) 0%, rgba(255, 255, 255, 0.97) 38%, #fff 100%)',
  padding: 16,
  boxShadow: '0 4px 24px rgba(29, 143, 207, 0.07)',
};

const MODAL_SECTION_ASSIGNED: CSSProperties = {
  borderRadius: 14,
  border: `1px solid rgba(5, 150, 105, 0.22)`,
  background: 'linear-gradient(165deg, rgba(5, 150, 105, 0.08) 0%, rgba(255, 255, 255, 0.97) 38%, #fff 100%)',
  padding: 16,
  boxShadow: '0 4px 24px rgba(5, 150, 105, 0.07)',
};

const LIST_SCROLL_BOX: CSSProperties = {
  borderRadius: 10,
  padding: 12,
  maxHeight: 320,
  overflow: 'auto',
  background: 'rgba(255, 255, 255, 0.85)',
  border: '1px solid rgba(0, 0, 0, 0.06)',
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9)',
};

export default function CoursesPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<CourseRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CourseRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<{ name: string; description?: string; progressionMode?: CourseProgressionMode }>();
  const { hasPerms } = useSessionPermissions();
  // RBAC permission keys (`departments:*`) are persisted in DB; keep unchanged.
  const canWrite = hasPerms(['departments:write']);
  const canDelete = hasPerms(['departments:delete']);
  const canReadUsers = hasPerms(['users:read']);
  const canWriteUsers = hasPerms(['users:write']);
  const canReadAnalytics = hasPerms(['attempts:read', 'departments:read', 'users:read']);

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<CourseDetail | null>(null);

  const [anaOpen, setAnaOpen] = useState(false);
  const [anaLoading, setAnaLoading] = useState(false);
  const [anaCourse, setAnaCourse] = useState<CourseRow | null>(null);
  const [ana, setAna] = useState<any>(null);
  const [anaDays, setAnaDays] = useState<7 | 30 | 90>(30);
  const [anaExamId, setAnaExamId] = useState<string | undefined>(undefined);
  const [anaExams, setAnaExams] = useState<Array<{ id: string; title: string; status?: string }>>([]);

  const pct = (n: number | null | undefined) => {
    if (n == null || Number.isNaN(n)) return '—';
    return `${(n * 100).toFixed(1)}%`;
  };

  const [assignOpen, setAssignOpen] = useState(false);
  const [assigning, setAssigning] = useState<CourseRow | null>(null);
  const [assignLoading, setAssignLoading] = useState(false);
  const [users, setUsers] = useState<CourseUserOpt[]>([]);
  const [assignSelectedIds, setAssignSelectedIds] = useState<string[]>([]);
  const [searchAvailable, setSearchAvailable] = useState('');
  const [searchAssigned, setSearchAssigned] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<CourseRow[]>('/courses');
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

  const loadUsers = useCallback(async () => {
    if (!canReadUsers) return;
    try {
      const data = await apiFetch<CourseUserOpt[]>('/users');
      setUsers(data);
    } catch {
      setUsers([]);
    }
  }, [canReadUsers]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  /** Đồng bộ form sau khi Modal mở — tránh resetFields/setFieldsValue khi <Form> chưa mount. */
  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.resetFields();
      form.setFieldsValue({
        name: editing.name,
        description: editing.description ?? '',
        progressionMode: editing.progressionMode ?? 'CLASS',
      });
    } else {
      form.resetFields();
    }
  }, [open, editing, form]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (r: CourseRow) => {
    setEditing(r);
    setOpen(true);
  };

  const onSave = async () => {
    try {
      setSaving(true);
      const v = await form.validateFields();
      if (editing) {
        await apiFetch(`/courses/${editing.id}`, { method: 'PATCH', body: JSON.stringify(v) });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/courses', { method: 'POST', body: JSON.stringify(v) });
        message.success('Đã tạo');
      }
      setOpen(false);
      form.resetFields();
      setEditing(null);
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (r: CourseRow) => {
    setDetailOpen(true);
    setDetail(null);
    try {
      const d = await apiFetch<CourseDetail>(`/courses/${r.id}`);
      setDetail(d);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được chi tiết');
    }
  };

  const loadAnalytics = useCallback(
    async (courseId: string, days: number, examId?: string) => {
      const qs = new URLSearchParams();
      if (days) qs.set('days', String(days));
      if (examId) qs.set('examId', examId);
      const q = qs.toString();
      return apiFetch(`/learning-profile/departments/${courseId}/overview${q ? `?${q}` : ''}`);
    },
    [],
  );

  const openAnalytics = async (r: CourseRow) => {
    setAnaOpen(true);
    setAnaCourse(r);
    setAnaDays(30);
    setAnaExamId(undefined);
    setAnaLoading(true);
    setAna(null);
    try {
      const data = await loadAnalytics(r.id, 30);
      setAna(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được thống kê');
    } finally {
      setAnaLoading(false);
    }
  };

  useEffect(() => {
    if (!anaOpen) return;
    (async () => {
      try {
        const data = await apiFetch<any[]>('/exams?status=PUBLISHED');
        const cleaned = (data ?? [])
          .map((x) => ({ id: String(x?.id ?? ''), title: String(x?.title ?? ''), status: x?.status ? String(x.status) : undefined }))
          .filter((x) => x.id && x.title);
        setAnaExams(cleaned);
      } catch {
        setAnaExams([]);
      }
    })();
  }, [anaOpen]);

  const onDelete = (r: CourseRow) => {
    Modal.confirm({
      title: 'Xóa khoá học?',
      content: r._count.users > 0 ? 'Khoá học đang có user. Xóa có thể thất bại do ràng buộc dữ liệu.' : 'Thao tác không thể hoàn tác.',
      okText: 'Xóa',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await apiFetch(`/courses/${r.id}`, { method: 'DELETE' });
          message.success('Đã xóa');
          load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Không xóa được');
        }
      },
    });
  };

  const openAssignUsers = (r: CourseRow) => {
    setAssigning(r);
    setAssignSelectedIds([]);
    setSearchAvailable('');
    setSearchAssigned('');
    setAssignOpen(true);
  };

  const courseNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of rows) m.set(r.id, r.name);
    return m;
  }, [rows]);

  const availableToAssign = useMemo(() => {
    if (!assigning) return [];
    const q = searchAvailable.trim().toLowerCase();
    return users.filter((u) => {
      if (u.status !== 'ACTIVE') return false;
      if (u.courseId === assigning.id) return false;
      if (!q) return true;
      const courseLabel = u.courseId
        ? (courseNameById.get(u.courseId) ?? '').toLowerCase()
        : 'chưa gán khoá học';
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        courseLabel.includes(q)
      );
    });
  }, [users, assigning, searchAvailable, courseNameById]);

  const assignedInCourse = useMemo(() => {
    if (!assigning) return [];
    const q = searchAssigned.trim().toLowerCase();
    return users
      .filter((u) => u.courseId === assigning.id)
      .filter((u) => {
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
        );
      });
  }, [users, assigning, searchAssigned]);

  const refreshAfterAssignChange = async (courseId: string) => {
    load();
    await loadUsers();
    if (detailOpen && detail?.id === courseId) {
      const d = await apiFetch<CourseDetail>(`/courses/${courseId}`);
      setDetail(d);
    }
  };

  const onAddSelectedUsers = async () => {
    if (!assigning) return;
    if (!assignSelectedIds.length) {
      message.warning('Chọn ít nhất một user ở cột trái');
      return;
    }
    try {
      setAssignLoading(true);
      await apiFetch(`/courses/${assigning.id}/users`, {
        method: 'POST',
        body: JSON.stringify({ userIds: assignSelectedIds }),
      });
      message.success('Đã gán user vào khoá học');
      setAssignSelectedIds([]);
      await refreshAfterAssignChange(assigning.id);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không gán được');
    } finally {
      setAssignLoading(false);
    }
  };

  const onUnassignUser = async (userId: string) => {
    if (!canWriteUsers) {
      message.warning('Cần quyền users:write để bỏ gán user');
      return;
    }
    if (!assigning) return;
    try {
      setAssignLoading(true);
      await apiFetch(`/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ courseId: null }),
      });
      message.success('Đã bỏ gán user khỏi khoá học');
      await refreshAfterAssignChange(assigning.id);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không bỏ gán được');
    } finally {
      setAssignLoading(false);
    }
  };

  return (
    <>
      <DashboardListShell
        icon={<BookOutlined />}
        title="Khoá học"
        description="Nhóm người dùng theo khoá học. Mỗi khoá học có thể quản lý nhiều lớp."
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
                onClick={openCreate}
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
                Thêm khoá học
              </Button>
            ) : null}
          </Space>
        }
      >
        <Table<CourseRow>
          rowKey="id"
          loading={loading}
          dataSource={rows}
          size="middle"
          scroll={{ x: 640 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} khoá học`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có khoá học — nhấn Thêm khoá học."
              />
            ),
          }}
          columns={[
            createSttColumn<CourseRow>(tablePg),
            {
              title: 'Tên khoá học',
              dataIndex: 'name',
              ellipsis: true,
              render: (name: string) => (
                <Space size={10} align="center">
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 4,
                      background: 'linear-gradient(145deg, #1d8fcf, #5ec0f0)',
                      flexShrink: 0,
                      boxShadow: '0 2px 8px rgba(29, 143, 207, 0.35)',
                    }}
                  />
                  <Typography.Text strong style={{ color: C.ink }}>
                    {name}
                  </Typography.Text>
                </Space>
              ),
            },
            {
              title: 'Học viên',
              dataIndex: ['_count', 'users'],
              width: 120,
              align: 'center',
              render: (n: number) => (
                <Tag
                  color="processing"
                  style={{
                    margin: 0,
                    borderRadius: 999,
                    padding: '2px 14px',
                    fontWeight: 600,
                    border: 'none',
                    background: 'linear-gradient(135deg, rgba(29,143,207,0.15), rgba(46,171,226,0.12))',
                    color: C.primary,
                  }}
                >
                  {n} người
                </Tag>
              ),
            },
            {
              title: 'Lớp',
              dataIndex: ['_count', 'classes'],
              width: 110,
              align: 'center',
              render: (n: number) => (
                <Tag
                  style={{
                    margin: 0,
                    borderRadius: 999,
                    padding: '2px 14px',
                    fontWeight: 600,
                    border: 'none',
                    background: 'linear-gradient(135deg, rgba(124,58,237,0.15), rgba(167,139,250,0.12))',
                    color: C.violet,
                  }}
                >
                  {n} lớp
                </Tag>
              ),
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 296,
              fixed: 'right',
              render: (_, r) => (
                <DashboardActionBar
                  items={[
                    {
                      key: 'detail',
                      tooltip: 'Xem chi tiết',
                      icon: <EyeOutlined style={{ fontSize: 15 }} />,
                      onClick: () => openDetail(r),
                      tone: 'primary',
                    },
                    ...(canWrite
                      ? [
                          {
                            key: 'edit',
                            tooltip: 'Sửa khoá học',
                            icon: <EditOutlined style={{ fontSize: 15 }} />,
                            onClick: () => openEdit(r),
                            tone: 'violet' as const,
                          },
                          {
                            key: 'analytics',
                            tooltip: !canReadAnalytics ? 'Cần quyền attempts:read / departments:read / users:read' : 'Phân tích học tập theo khoá học',
                            icon: <BarChartOutlined style={{ fontSize: 15 }} />,
                            onClick: () => openAnalytics(r),
                            disabled: !canReadAnalytics,
                            tone: 'primary' as const,
                          },
                          {
                            key: 'assign',
                            tooltip: !canReadUsers ? 'Cần quyền users:read' : 'Gán / quản lý user trong khoá học',
                            icon: <UserAddOutlined style={{ fontSize: 15 }} />,
                            onClick: () => openAssignUsers(r),
                            disabled: !canReadUsers,
                            tone: 'emerald' as const,
                          },
                        ]
                      : []),
                    ...(canDelete
                      ? [
                          {
                            key: 'delete',
                            tooltip: 'Xóa khoá học',
                            icon: <DeleteOutlined style={{ fontSize: 15 }} />,
                            onClick: () => onDelete(r),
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

      <Modal
        title={editing ? 'Cập nhật khoá học' : 'Khoá học mới'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSave}
        okText={editing ? 'Lưu thay đổi' : 'Tạo'}
        destroyOnHidden
        forceRender
        confirmLoading={saving}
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
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item name="name" label="Tên khoá học" rules={[{ required: true, message: 'Nhập tên' }]}>
            <Input placeholder="Tên khoá học" style={{ borderRadius: 10 }} />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea
              rows={3}
              placeholder="Mô tả ngắn về khoá học (tuỳ chọn)"
              style={{ borderRadius: 10 }}
            />
          </Form.Item>
          <Form.Item
            name="progressionMode"
            label="Chế độ tiến trình"
            tooltip="LEVEL bật trục Level (thi Kiểm tra Level, xếp/lên/xuống bậc) thay cho Lớp. Đổi được sau, không mất dữ liệu Lớp hiện có."
            initialValue="CLASS"
          >
            <Select
              options={[
                { value: 'CLASS', label: 'Lớp (mặc định — khối ngoại ngữ)' },
                { value: 'LEVEL', label: 'Level (khối dùng trục Level)' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={
          <Space align="center" size={10}>
            <span
              style={{
                width: 8,
                height: 24,
                borderRadius: 4,
                background: 'linear-gradient(180deg, #1d8fcf, #5ec0f0)',
              }}
            />
            <span>Chi tiết khoá học</span>
          </Space>
        }
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        width={560}
        destroyOnHidden
        styles={{ body: { paddingTop: 16 } }}
      >
        {!detail ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Đang tải chi tiết…" />
        ) : (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Card
              variant="borderless"
              style={{
                borderRadius: 14,
                background: 'linear-gradient(145deg, rgba(29, 143, 207, 0.11) 0%, rgba(255, 255, 255, 0.98) 45%)',
                border: '1px solid rgba(29, 143, 207, 0.18)',
                boxShadow: '0 8px 28px rgba(29, 143, 207, 0.08)',
              }}
            >
              <Typography.Title level={4} style={{ margin: '0 0 12px', color: C.ink, letterSpacing: '-0.02em' }}>
                {detail.name}
              </Typography.Title>
              {detail.description ? (
                <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
                  {detail.description}
                </Typography.Paragraph>
              ) : null}
              <Space wrap size={10}>
                <Tag
                  style={{
                    margin: 0,
                    borderRadius: 999,
                    padding: '4px 14px',
                    fontWeight: 600,
                    border: 'none',
                    background: 'rgba(29, 143, 207, 0.12)',
                    color: C.primary,
                  }}
                >
                  {detail._count.users} người
                </Tag>
                <Tag
                  style={{
                    margin: 0,
                    borderRadius: 999,
                    padding: '4px 14px',
                    fontWeight: 600,
                    border: 'none',
                    background: 'rgba(124, 58, 237, 0.12)',
                    color: C.violet,
                  }}
                >
                  {detail._count.classes} lớp
                </Tag>
                <Link href={`/dashboard/courses/${detail.id}`} prefetch={false}>
                  <Button
                    type="primary"
                    icon={<ApartmentOutlined />}
                    style={{
                      borderRadius: 10,
                      fontWeight: 600,
                      border: 'none',
                      background: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
                      boxShadow: '0 4px 16px rgba(124, 58, 237, 0.35)',
                    }}
                  >
                    Quản lý lớp học
                  </Button>
                </Link>
                {canWrite ? (
                  <Button
                    type="primary"
                    icon={<UserAddOutlined />}
                    onClick={() => openAssignUsers(detail)}
                    disabled={!canReadUsers}
                    style={{
                      borderRadius: 10,
                      fontWeight: 600,
                      border: 'none',
                      background: 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)',
                      boxShadow: '0 4px 16px rgba(29, 143, 207, 0.35)',
                    }}
                  >
                    Gán / quản lý user
                  </Button>
                ) : null}
              </Space>
            </Card>
            <div
              style={{
                borderRadius: 12,
                border: '1px solid rgba(0, 0, 0, 0.06)',
                overflow: 'hidden',
                boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
              }}
            >
              <Table
                rowKey="id"
                size="small"
                dataSource={detail.users || []}
                pagination={{ pageSize: 8 }}
                columns={[
                  { title: 'Họ tên', dataIndex: 'fullName', ellipsis: true },
                  { title: 'Email', dataIndex: 'email', ellipsis: true },
                  { title: 'Role', dataIndex: 'role', width: 110 },
                  {
                    title: 'Trạng thái',
                    dataIndex: 'status',
                    width: 120,
                    render: (s: string) => (
                      <Tag color={s === 'ACTIVE' ? 'success' : 'default'} style={{ borderRadius: 6, margin: 0 }}>
                        {s}
                      </Tag>
                    ),
                  },
                ]}
              />
            </div>
          </Space>
        )}
      </Drawer>

      <Drawer
        title={`Phân tích học tập theo khoá học${anaCourse?.name ? `: ${anaCourse.name}` : ''}`}
        open={anaOpen}
        onClose={() => setAnaOpen(false)}
        width={920}
        destroyOnHidden
      >
        <Card size="small" style={{ borderRadius: 14, marginBottom: 12 }}>
          <Row gutter={[12, 10]} align="middle">
            <Col flex="none">
              <Typography.Text strong>Khoảng thời gian</Typography.Text>
            </Col>
            <Col flex="auto">
              <Segmented
                value={anaDays}
                options={[
                  { label: '7 ngày', value: 7 },
                  { label: '30 ngày', value: 30 },
                  { label: '90 ngày', value: 90 },
                ]}
                onChange={(v) => setAnaDays(v as 7 | 30 | 90)}
              />
            </Col>
            <Col flex="none">
              <Typography.Text strong>Đề thi</Typography.Text>
            </Col>
            <Col flex="auto">
              <Select
                allowClear
                showSearch
                placeholder="Tất cả đề"
                value={anaExamId}
                onChange={(v) => setAnaExamId(v || undefined)}
                optionFilterProp="label"
                options={anaExams.map((e) => ({ value: e.id, label: e.title }))}
                style={{ width: '100%' }}
              />
            </Col>
            <Col flex="none">
              <Button
                icon={<ReloadOutlined />}
                loading={anaLoading}
                disabled={!anaCourse}
                onClick={async () => {
                  if (!anaCourse) return;
                  setAnaLoading(true);
                  try {
                    const data = await loadAnalytics(anaCourse.id, anaDays, anaExamId);
                    setAna(data);
                  } catch (e) {
                    message.error(e instanceof Error ? e.message : 'Không tải được thống kê');
                  } finally {
                    setAnaLoading(false);
                  }
                }}
              >
                Áp dụng
              </Button>
            </Col>
          </Row>
        </Card>

        {anaLoading ? (
          <Typography.Text>Đang tải…</Typography.Text>
        ) : !ana ? (
          <Typography.Text type="secondary">Không có dữ liệu.</Typography.Text>
        ) : (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Card size="small" style={{ borderRadius: 14 }}>
              <Space wrap size={12}>
                <Tag color="processing" style={{ borderRadius: 999, margin: 0 }}>
                  {ana.windowDays} ngày
                </Tag>
                <Tag color="blue" style={{ borderRadius: 999, margin: 0 }}>
                  {ana.summary?.distinctStudents ?? 0} học viên
                </Tag>
                <Tag color="geekblue" style={{ borderRadius: 999, margin: 0 }}>
                  {ana.summary?.completedAttempts ?? 0} lượt hoàn tất
                </Tag>
                <Tag color="green" style={{ borderRadius: 999, margin: 0 }}>
                  Tỷ lệ đúng (MC): {pct(ana.summary?.autoCorrectRate)}
                </Tag>
                <Tag color="purple" style={{ borderRadius: 999, margin: 0 }}>
                  Điểm/max: {ana.summary?.scoredWithMax ? pct(ana.summary?.scoreVsMaxRate) : '—'}
                </Tag>
              </Space>
            </Card>

            {(ana.notes ?? []).length ? (
              <Space direction="vertical" size={6} style={{ width: '100%' }}>
                {(ana.notes ?? []).map((n: string) => (
                  <Tag key={n} color="warning" style={{ borderRadius: 999, margin: 0 }}>
                    {n}
                  </Tag>
                ))}
              </Space>
            ) : null}

            <Table
              size="small"
              rowKey="topicId"
              pagination={false}
              title={() => 'Theo môn học'}
              dataSource={ana.byTopic ?? []}
              columns={[
                { title: 'Môn học', dataIndex: 'topicName' },
                { title: 'Danh mục', dataIndex: 'categoryName', width: 220 },
                { title: 'Tỷ lệ đúng (MC)', width: 140, render: (_: unknown, r: any) => pct(r?.autoCorrectRate) },
                { title: 'Điểm/max', width: 120, render: (_: unknown, r: any) => (r?.scoredWithMax ? pct(r?.scoreVsMaxRate) : '—') },
              ]}
            />
          </Space>
        )}
      </Drawer>

      <Modal
        title={
          assigning ? (
            <Space direction="vertical" size={0} style={{ marginTop: -4 }}>
              <Typography.Text style={{ fontSize: 18, fontWeight: 700, display: 'block', color: C.ink }}>
                Quản lý người dùng
              </Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                {assigning.name}
              </Typography.Text>
            </Space>
          ) : (
            'Quản lý người dùng khoá học'
          )
        }
        open={assignOpen}
        onCancel={() => {
          setAssignOpen(false);
          setAssigning(null);
          setAssignSelectedIds([]);
        }}
        footer={null}
        width={960}
        destroyOnHidden
        styles={{
          content: { borderRadius: 16, overflow: 'hidden' },
          header: {
            background:
              'linear-gradient(100deg, rgba(29,143,207,0.09) 0%, rgba(124,58,237,0.07) 45%, transparent 100%)',
            borderBottom: '1px solid rgba(0,0,0,0.06)',
          },
        }}
      >
        {!canReadUsers ? (
          <Typography.Text type="warning">Bạn cần quyền users:read để xem danh sách user.</Typography.Text>
        ) : (
          <>
            <Row gutter={[16, 16]}>
              <Col xs={24} md={12}>
                <div style={MODAL_SECTION_PICK}>
                <Typography.Text strong>Danh sách chọn người dùng</Typography.Text>
                <Typography.Paragraph type="secondary" style={{ marginBottom: 8, fontSize: 12 }}>
                  Chỉ hiển thị tài khoản và chưa thuộc khoá học này.
                </Typography.Paragraph>
                <Input.Search
                  allowClear
                  placeholder="Tìm theo tên hoặc email…"
                  value={searchAvailable}
                  onChange={(e) => setSearchAvailable(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
                <div
                  style={LIST_SCROLL_BOX}
                >
                  {availableToAssign.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có user khả dụng" />
                  ) : (
                    <Checkbox.Group
                      style={{ width: '100%' }}
                      value={assignSelectedIds}
                      onChange={(v) => setAssignSelectedIds(v as string[])}
                    >
                      <Space direction="vertical" size={8} style={{ width: '100%' }}>
                        {availableToAssign.map((u) => {
                          const courseLabel =
                            u.courseId === null
                              ? 'Chưa gán khoá học'
                              : courseNameById.get(u.courseId) ?? 'Khoá học khác';
                          return (
                            <Checkbox key={u.id} value={u.id}>
                              <Typography.Text>
                                <Typography.Text strong>{u.fullName}</Typography.Text>
                                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                  {' '}
                                  ({u.email})
                                </Typography.Text>
                                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                  {' · '}
                                  {courseLabel}
                                </Typography.Text>
                              </Typography.Text>
                            </Checkbox>
                          );
                        })}
                      </Space>
                    </Checkbox.Group>
                  )}
                </div>
                <Button
                  type="primary"
                  icon={<UserAddOutlined />}
                  style={{
                    marginTop: 14,
                    borderRadius: 10,
                    fontWeight: 600,
                    border: 'none',
                    background: 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)',
                    boxShadow: '0 6px 20px rgba(29, 143, 207, 0.32)',
                  }}
                  loading={assignLoading}
                  disabled={!canWrite || assignSelectedIds.length === 0}
                  onClick={onAddSelectedUsers}
                >
                  Gán người dùng đã chọn
                </Button>
                </div>
              </Col>
              <Col xs={24} md={12}>
                <div style={MODAL_SECTION_ASSIGNED}>
                <Typography.Text strong>Người dùng đã gán khoá học</Typography.Text>
                <Typography.Paragraph type="secondary" style={{ marginBottom: 8, fontSize: 12 }}>
                  Bỏ gán sẽ đặt lại khoá học của người dùng.
                </Typography.Paragraph>
                <Input.Search
                  allowClear
                  placeholder="Tìm theo tên hoặc email…"
                  value={searchAssigned}
                  onChange={(e) => setSearchAssigned(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
                <div
                  style={LIST_SCROLL_BOX}
                >
                  {assignedInCourse.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có user trong khoá học" />
                  ) : (
                    <Space direction="vertical" size={10} style={{ width: '100%' }}>
                      {assignedInCourse.map((u) => (
                        <div
                          key={u.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            padding: '10px 12px',
                            borderRadius: 10,
                            background: 'linear-gradient(135deg, rgba(5,150,105,0.07), rgba(255,255,255,0.95))',
                            border: '1px solid rgba(5, 150, 105, 0.14)',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <Typography.Text strong ellipsis>
                              {u.fullName}
                            </Typography.Text>
                            {u.status !== 'ACTIVE' ? (
                              <Tag style={{ marginLeft: 6, borderRadius: 6 }}>{u.status}</Tag>
                            ) : (
                              <Tag color="success" style={{ marginLeft: 6, borderRadius: 6 }}>
                                Hoạt động
                              </Tag>
                            )}
                          </div>
                          <Button
                            shape="round"
                            size="small"
                            danger
                            variant="outlined"
                            loading={assignLoading}
                            disabled={!canWriteUsers}
                            onClick={() => onUnassignUser(u.id)}
                          >
                            Bỏ gán
                          </Button>
                        </div>
                      ))}
                    </Space>
                  )}
                </div>
                </div>
              </Col>
            </Row>
          </>
        )}
      </Modal>
    </>
  );
}
