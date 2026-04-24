'use client';

import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  CrownOutlined,
  BarChartOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FilterOutlined,
  PlusOutlined,
  ReloadOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import {
  App,
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Collapse,
  Descriptions,
  Divider,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tabs,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { roleLabel, userStatusLabel, userStatusSelectOptions } from '@/lib/dashboard-labels';
import type { RoleRow, UserDept, UserRow } from '@/models';

// ── Stat cell ─────────────────────────────────────────────────────────────────

const DIFFICULTY_LABEL: Record<string, string> = {
  EASY: 'Dễ',
  MEDIUM: 'Trung bình',
  HARD: 'Khó',
};

const QUESTION_TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: 'Trắc nghiệm 1 đáp án',
  MULTI_CHOICE: 'Trắc nghiệm nhiều đáp án',
  ESSAY: 'Tự luận',
  LISTENING_MC: 'Nghe hiểu (MC)',
  READING_MC: 'Đọc hiểu (MC)',
  ERROR_IDENTIFICATION: 'Tìm lỗi',
  OFFICE_TASK: 'Bài tập Office',
};

function difficultyLabel(v: unknown): string {
  const k = String(v ?? '').trim();
  return DIFFICULTY_LABEL[k] ?? (k || '—');
}

function questionTypeLabel(v: unknown): string {
  const k = String(v ?? '').trim();
  return QUESTION_TYPE_LABEL[k] ?? (k || '—');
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

// ── Page ───────────────────────────────────────────────────────────────────────

export default function UsersPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [departments, setDepartments] = useState<UserDept[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['users:write']);
  const canReadLearningProfile = hasPerms(['users:read']);

  // ── Search & filter ────────────────────────────────────────────────────────
  const [searchText, setSearchText] = useState('');
  const [filterRole, setFilterRole] = useState<string | undefined>(undefined);
  const [filterStatus, setFilterStatus] = useState<string | undefined>(undefined);
  const [filterDept, setFilterDept] = useState<string | undefined>(undefined);
  const [filterOpen, setFilterOpen] = useState(false);

  const activeFilterCount = [filterRole, filterStatus, filterDept].filter(Boolean).length;

  const resetFilters = () => {
    setSearchText('');
    setFilterRole(undefined);
    setFilterStatus(undefined);
    setFilterDept(undefined);
  };

  // ── Modal / Drawer state ──────────────────────────────────────────────────
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<UserRow | null>(null);
  const [lpOpen, setLpOpen] = useState(false);
  const [lpLoading, setLpLoading] = useState(false);
  const [lp, setLp] = useState<Record<string, unknown> | null>(null);
  const [lpRec, setLpRec] = useState<{
    summaryLine?: string;
    basedOn?: string;
    practiceTagIds?: string[];
    questionsByTag?: Array<{
      tagId: string;
      label: string;
      recommendedDifficulty?: string | null;
      recommendedDifficultyReason?: string | null;
      items: Array<{ id: string; contentPreview: string; type: string; difficulty: string }>;
    }>;
    questionsByTopic?: Array<{
      topicId: string;
      label: string;
      recommendedDifficulty?: string | null;
      recommendedDifficultyReason?: string | null;
      items: Array<{ id: string; contentPreview: string; type: string; difficulty: string }>;
    }>;
    suggestedExams?: Array<{
      id: string;
      title: string;
      timeLimitMins: number | null;
      isDynamic: boolean;
    }>;
    suggestedExamsByTag?: Array<{
      id: string;
      title: string;
      timeLimitMins: number | null;
      isDynamic: boolean;
    }>;
    note?: string | null;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<{
    fullName: string;
    email: string;
    password?: string;
    confirmPassword?: string;
    newPassword?: string;
    confirmNewPassword?: string;
    role: string;
    roleIds?: string[];
    status: string;
    departmentId?: string | null;
  }>();

  // ── Data loading ──────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<UserRow[]>('/users');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setLoading(false);
    }
  }, [message]);

  const loadDeps = useCallback(async () => {
    try {
      const deps = await apiFetch<UserDept[]>('/departments');
      setDepartments(deps);
    } catch {
      setDepartments([]);
    }
  }, []);

  const loadRoles = useCallback(async () => {
    try {
      const rs = await apiFetch<RoleRow[]>('/roles');
      setRoles(rs);
    } catch {
      setRoles([]);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadDeps(); }, [loadDeps]);
  useEffect(() => { loadRoles(); }, [loadRoles]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.resetFields();
      form.setFieldsValue({
        fullName: editing.fullName,
        email: editing.email,
        role: editing.role,
        roleIds: (editing.userRoles ?? []).map((x) => x.role.id),
        status: editing.status,
        departmentId: editing.departmentId ?? null,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        role: 'STUDENT',
        roleIds: roles[0]?.id ? [roles[0].id] : [],
        status: 'ACTIVE',
        departmentId: null,
      });
    }
  }, [open, editing, roles, form]);

  // ── Derived data ──────────────────────────────────────────────────────────
  const stats = useMemo(
    () => ({
      total: rows.length,
      active: rows.filter((r) => r.status === 'ACTIVE').length,
      inactive: rows.filter((r) => r.status === 'INACTIVE').length,
      admins: rows.filter((r) => r.role === 'ADMIN').length,
    }),
    [rows],
  );

  const filteredRows = useMemo(() => {
    let result = rows;
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      result = result.filter(
        (r) =>
          r.fullName.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q) ||
          (r.phone && r.phone.toLowerCase().includes(q)),
      );
    }
    if (filterRole) {
      result = result.filter(
        (r) =>
          r.role === filterRole ||
          r.userRoles?.some((x) => x.role.code === filterRole),
      );
    }
    if (filterStatus) result = result.filter((r) => r.status === filterStatus);
    if (filterDept) result = result.filter((r) => r.departmentId === filterDept);
    return result;
  }, [rows, searchText, filterRole, filterStatus, filterDept]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const ROLE_COLOR: Record<string, string> = {
    ADMIN: 'red',
    TEACHER: 'blue',
    STUDENT: 'default',
  };
  const STATUS_COLOR: Record<string, string> = {
    ACTIVE: 'green',
    INACTIVE: 'default',
  };

  const openCreate = () => { setEditing(null); setOpen(true); };
  const openEdit = (r: UserRow) => { setEditing(r); setOpen(true); };

  const openDetail = async (r: UserRow) => {
    setDetailOpen(true);
    setDetail(null);
    try {
      const d = await apiFetch<UserRow>(`/users/${r.id}`);
      setDetail(d);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được chi tiết');
    }
  };

  const openLearningProfile = async (r: UserRow) => {
    setLpOpen(true);
    setLpLoading(true);
    setLp(null);
    setLpRec(null);
    type Rec = {
      summaryLine?: string;
      basedOn?: string;
      questionsByTopic?: Array<{
        topicId: string;
        label: string;
        items: Array<{ id: string; contentPreview: string; type: string; difficulty: string }>;
      }>;
      suggestedExams?: Array<{
        id: string;
        title: string;
        timeLimitMins: number | null;
        isDynamic: boolean;
      }>;
      note?: string | null;
    };
    try {
      const data = await apiFetch<Record<string, unknown>>(`/learning-profile/users/${r.id}`);
      setLp(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được phân tích');
    }
    try {
      const rec = await apiFetch<Rec>(`/learning-profile/users/${r.id}/recommendations`);
      setLpRec(rec);
    } catch {
      setLpRec(null);
    } finally {
      setLpLoading(false);
    }
  };

  const startPracticeForUser = async (r: UserRow) => {
    try {
      const res = await apiFetch<{ attemptId: string }>(`/learning-profile/users/${r.id}/practice-attempts/start`, {
        method: 'POST',
        body: JSON.stringify({ countPerTopic: 5 }),
      });
      message.success(`Đã tạo lượt luyện tập: ${res.attemptId}`);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tạo được lượt luyện tập');
    }
  };

  const pct = (n: number | null | undefined) => {
    if (n == null || Number.isNaN(n)) return '—';
    return `${(n * 100).toFixed(1)}%`;
  };

  const pct100 = (n: number | null | undefined) => {
    if (n == null || Number.isNaN(n)) return '—';
    return `${Number(n).toFixed(1)}%`;
  };

  const onDelete = (r: UserRow) => {
    Modal.confirm({
      title: 'Xóa người dùng?',
      content: (
        <div>
          <div><strong>{r.fullName}</strong></div>
          <div style={{ marginTop: 4, color: 'rgba(0,0,0,0.65)' }}>{r.email}</div>
          <div style={{ marginTop: 8, color: 'rgba(0,0,0,0.65)' }}>
            Lưu ý: xóa là <strong>vĩnh viễn</strong> và có thể ảnh hưởng dữ liệu liên quan.
          </div>
        </div>
      ),
      okType: 'danger',
      okText: 'Xóa',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await apiFetch(`/users/${r.id}`, { method: 'DELETE' });
          message.success('Đã xóa');
          load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Không xóa được');
        }
      },
    });
  };

  const onSubmit = async () => {
    try {
      const v = await form.validateFields();
      setSaving(true);
      if (editing) {
        await apiFetch(`/users/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            fullName: v.fullName,
            email: v.email,
            role: v.role,
            roleIds: v.roleIds ?? [],
            status: v.status,
            departmentId: v.departmentId ?? null,
          }),
        });
        const np = (v.newPassword ?? '').trim();
        if (np) {
          await apiFetch(`/users/${editing.id}/password`, {
            method: 'POST',
            body: JSON.stringify({ password: np }),
          });
        }
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/users', {
          method: 'POST',
          body: JSON.stringify({
            fullName: v.fullName,
            email: v.email,
            password: v.password,
            role: v.role,
            roleIds: v.roleIds ?? [],
            status: v.status,
            departmentId: v.departmentId ?? null,
          }),
        });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setSaving(false);
    }
  };

  // ── Filter panel (passed to DashboardListShell) ────────────────────────────
  const filterPanel = (
    <div>
      {/* Stats row */}
      <Row gutter={[10, 10]} style={{ marginBottom: 14 }}>
        <Col xs={12} sm={6}>
          <StatCell
            icon={<TeamOutlined />}
            value={stats.total}
            label="Tổng người dùng"
            color="#1d8fcf"
          />
        </Col>
        <Col xs={12} sm={6}>
          <StatCell
            icon={<CheckCircleOutlined />}
            value={stats.active}
            label="Đang hoạt động"
            color="#52c41a"
          />
        </Col>
        <Col xs={12} sm={6}>
          <StatCell
            icon={<CloseCircleOutlined />}
            value={stats.inactive}
            label="Vô hiệu hóa"
            color="#ff4d4f"
          />
        </Col>
        <Col xs={12} sm={6}>
          <StatCell
            icon={<CrownOutlined />}
            value={stats.admins}
            label="Quản trị viên"
            color="#722ed1"
          />
        </Col>
      </Row>

      {/* Search + toggle */}
      <div style={{ display: 'flex', gap: 8 }}>
        <Input
          prefix={<span style={{ color: 'rgba(0,0,0,0.35)', marginRight: 4 }}>🔍</span>}
          placeholder="Tìm theo tên, email, điện thoại..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          allowClear
          style={{ flex: 1 }}
        />
        <Badge count={activeFilterCount} offset={[-4, 4]} size="small">
          <Button
            icon={<FilterOutlined />}
            onClick={() => setFilterOpen((v) => !v)}
            type={filterOpen || activeFilterCount > 0 ? 'primary' : 'default'}
            ghost={!filterOpen && activeFilterCount > 0}
          >
            Bộ lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </Button>
        </Badge>
      </div>

      {/* Collapsible filter panel */}
      {filterOpen && (
        <div
          style={{
            marginTop: 10,
            padding: '12px 14px',
            background: 'rgba(0,0,0,0.02)',
            borderRadius: 8,
            border: '1px solid rgba(0,0,0,0.06)',
          }}
        >
          <Row gutter={[10, 10]} align="middle">
            <Col xs={24} sm={8} md={6}>
              <Select
                placeholder="Vai trò"
                allowClear
                style={{ width: '100%' }}
                value={filterRole}
                onChange={setFilterRole}
                options={[
                  { value: 'ADMIN', label: 'Quản trị viên' },
                  { value: 'TEACHER', label: 'Giáo viên' },
                  { value: 'STUDENT', label: 'Học viên' },
                ]}
              />
            </Col>
            <Col xs={24} sm={8} md={6}>
              <Select
                placeholder="Trạng thái"
                allowClear
                style={{ width: '100%' }}
                value={filterStatus}
                onChange={setFilterStatus}
                options={userStatusSelectOptions()}
              />
            </Col>
            <Col xs={24} sm={8} md={8}>
              <Select
                placeholder="Đơn vị"
                allowClear
                showSearch
                optionFilterProp="label"
                style={{ width: '100%' }}
                value={filterDept}
                onChange={setFilterDept}
                options={departments.map((d) => ({ value: d.id, label: d.name }))}
              />
            </Col>
            {activeFilterCount > 0 && (
              <Col xs={24} sm={24} md={4}>
                <Button block onClick={resetFilters} size="small">
                  Xóa bộ lọc
                </Button>
              </Col>
            )}
          </Row>
        </div>
      )}
    </div>
  );

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      <DashboardListShell
        icon={<UserOutlined />}
        title="Người dùng"
        description="Thêm mới, xem chi tiết, cập nhật vai trò/trạng thái/đơn vị và xóa tài khoản."
        headerExtra={
          <Space wrap>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                Thêm người dùng
              </Button>
            ) : null}
          </Space>
        }
        filters={filterPanel}
      >
        <Table<UserRow>
          rowKey="id"
          loading={loading}
          dataSource={filteredRows}
          size="middle"
          scroll={{ x: 980 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) =>
              total !== rows.length
                ? `${total} / ${rows.length} người dùng`
                : `${total} người dùng`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  searchText || activeFilterCount > 0
                    ? 'Không tìm thấy người dùng phù hợp.'
                    : 'Không có người dùng.'
                }
              />
            ),
          }}
          columns={[
            createSttColumn<UserRow>(tablePg),
            { title: 'Họ tên', dataIndex: 'fullName', ellipsis: true },
            { title: 'Email', dataIndex: 'email', ellipsis: true, width: 240 },
            {
              title: 'Roles',
              width: 240,
              render: (_, r) => {
                const rs = (r.userRoles ?? []).map((x) => x.role);
                if (!rs.length) return <Tag>—</Tag>;
                return (
                  <Space size={4} wrap>
                    {rs.map((x) => (
                      <Tag key={x.id} color={ROLE_COLOR[x.code] || 'default'}>
                        {roleLabel(x)}
                      </Tag>
                    ))}
                  </Space>
                );
              },
            },
            {
              title: 'Trạng thái',
              dataIndex: 'status',
              width: 140,
              render: (status: string) => (
                <Tag color={STATUS_COLOR[status] || 'default'}>{userStatusLabel(status)}</Tag>
              ),
            },
            {
              title: 'Đơn vị',
              width: 200,
              ellipsis: true,
              render: (_, r) => r.department?.name || <Tag>—</Tag>,
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 160,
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
                    {
                      key: 'learning-profile',
                      tooltip: !canReadLearningProfile ? 'Cần quyền users:read' : 'Phân tích học tập',
                      icon: <BarChartOutlined style={{ fontSize: 15 }} />,
                      onClick: () => openLearningProfile(r),
                      disabled: !canReadLearningProfile,
                      tone: 'violet' as const,
                    },
                    {
                      key: 'practice',
                      tooltip: !canReadLearningProfile ? 'Cần quyền users:read' : 'Tạo lượt luyện tập cá nhân hoá',
                      icon: <PlusOutlined style={{ fontSize: 15 }} />,
                      onClick: () => startPracticeForUser(r),
                      disabled: !canReadLearningProfile,
                      tone: 'primary' as const,
                    },
                    ...(canWrite
                      ? [
                          {
                            key: 'edit',
                            tooltip: 'Sửa',
                            icon: <EditOutlined style={{ fontSize: 15 }} />,
                            onClick: () => openEdit(r),
                            tone: 'violet' as const,
                          },
                          {
                            key: 'delete',
                            tooltip: 'Xóa',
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

      {/* Create / Edit Modal */}
      <Modal
        title={editing ? 'Cập nhật người dùng' : 'Thêm người dùng'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        okText={editing ? 'Lưu thay đổi' : 'Tạo người dùng'}
        cancelText="Đóng"
        confirmLoading={saving}
        destroyOnHidden
        forceRender
        width={640}
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={form} layout="vertical" requiredMark="optional" colon={false}>
          <Form.Item name="fullName" label="Họ tên" rules={[{ required: true, message: 'Nhập họ tên' }]}>
            <Input placeholder="Nguyễn Văn A" />
          </Form.Item>
          <Form.Item
            name="email"
            label="Email"
            rules={[{ required: true, message: 'Nhập email' }, { type: 'email' }]}
          >
            <Input placeholder="user@domain.com" />
          </Form.Item>
          {!editing && (
            <>
              <Form.Item
                name="password"
                label="Mật khẩu"
                rules={[{ required: true, message: 'Nhập mật khẩu' }, { min: 6, message: 'Tối thiểu 6 ký tự' }]}
              >
                <Input.Password placeholder="••••••••" />
              </Form.Item>
              <Form.Item
                name="confirmPassword"
                label="Nhập lại mật khẩu"
                dependencies={['password']}
                rules={[
                  { required: true, message: 'Nhập lại mật khẩu' },
                  ({ getFieldValue }) => ({
                    validator: async (_, val) => {
                      if (!val) return;
                      if (val !== getFieldValue('password')) throw new Error('Mật khẩu nhập lại không khớp');
                    },
                  }),
                ]}
              >
                <Input.Password placeholder="••••••••" />
              </Form.Item>
            </>
          )}
          {editing && (
            <>
              <Divider style={{ margin: '16px 0 10px' }} />
              <Form.Item
                name="newPassword"
                label="Đặt mật khẩu mới (tuỳ chọn)"
                rules={[{ min: 6, message: 'Tối thiểu 6 ký tự' }]}
                extra="Nếu để trống, hệ thống giữ nguyên mật khẩu hiện tại."
              >
                <Input.Password placeholder="••••••••" />
              </Form.Item>
              <Form.Item
                name="confirmNewPassword"
                label="Nhập lại mật khẩu mới"
                dependencies={['newPassword']}
                rules={[
                  ({ getFieldValue }) => ({
                    validator: async (_, val) => {
                      const np = (getFieldValue('newPassword') as string | undefined)?.trim() ?? '';
                      if (!np) return;
                      if (!val) throw new Error('Nhập lại mật khẩu mới');
                      if (val !== getFieldValue('newPassword'))
                        throw new Error('Mật khẩu mới nhập lại không khớp');
                    },
                  }),
                ]}
              >
                <Input.Password placeholder="••••••••" />
              </Form.Item>
            </>
          )}
          <Form.Item name="departmentId" label="Đơn vị">
            <Select
              allowClear
              placeholder="Không gắn đơn vị"
              options={departments.map((d) => ({ value: d.id, label: d.name }))}
            />
          </Form.Item>
          <Space style={{ display: 'flex' }} size={12} align="start">
            <Form.Item
              name="roleIds"
              label="Roles"
              rules={[{ required: true, type: 'array', min: 1, message: 'Chọn ít nhất 1 role' }]}
              style={{ flex: 1 }}
            >
              <Select
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Chọn role…"
                options={roles.map((r) => ({ value: r.id, label: roleLabel(r) }))}
              />
            </Form.Item>
            {/* Legacy enum role: giữ để tương thích backend, ẩn khỏi UI. */}
            <Form.Item name="role" style={{ display: 'none' }}>
              <Input />
            </Form.Item>
            <Form.Item
              name="status"
              label="Trạng thái"
              rules={[{ required: true, message: 'Chọn trạng thái' }]}
              style={{ flex: 1 }}
            >
              <Select options={userStatusSelectOptions()} />
            </Form.Item>
          </Space>
        </Form>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        title="Chi tiết người dùng"
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        width={520}
        destroyOnHidden
      >
        {detail ? (
          <Descriptions column={1} size="small" bordered>
            <Descriptions.Item label="Họ tên">{detail.fullName}</Descriptions.Item>
            <Descriptions.Item label="Email">{detail.email}</Descriptions.Item>
            <Descriptions.Item label="Roles">
              {(detail.userRoles ?? []).length ? (
                <Space size={4} wrap>
                  {(detail.userRoles ?? []).map((x) => (
                    <Tag key={x.role.id} color={ROLE_COLOR[x.role.code] || 'default'}>
                      {roleLabel(x.role)}
                    </Tag>
                  ))}
                </Space>
              ) : (
                '—'
              )}
            </Descriptions.Item>
            <Descriptions.Item label="Trạng thái">{userStatusLabel(detail.status)}</Descriptions.Item>
            <Descriptions.Item label="Đơn vị">{detail.department?.name ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Điện thoại">{detail.phone ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Tạo lúc">{detail.createdAt ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="Cập nhật">{detail.updatedAt ?? '—'}</Descriptions.Item>
            <Descriptions.Item label="ID">{detail.id}</Descriptions.Item>
          </Descriptions>
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Đang tải chi tiết…" />
        )}
      </Drawer>

      <Drawer
        title="Phân tích kết quả học tập"
        open={lpOpen}
        onClose={() => setLpOpen(false)}
        width={900}
        destroyOnHidden
      >
        {lpLoading ? (
          <Typography.Text>Đang tải…</Typography.Text>
        ) : !lp ? (
          <Typography.Text type="secondary">Không tải được dữ liệu phân tích.</Typography.Text>
        ) : (
          <Space direction="vertical" size={12} style={{ width: '100' + '%' }}>
            {(() => {
              const summary = (lp as any)?.summary ?? {};
              const totalDetails = Number(summary?.totalDetails ?? 0);
              const completedAttempts = Number(summary?.completedAttempts ?? 0);
              const autoCorrectRate = summary?.autoCorrectRate as number | null | undefined;
              const scoredWithMax = Number(summary?.scoredWithMax ?? 0);
              const scoreVsMaxRate = summary?.scoreVsMaxRate as number | null | undefined;

              const strengthTopics = ((lp as any)?.highlights?.strengthTopics ?? []) as Array<any>;
              const weakTopics = ((lp as any)?.highlights?.weakTopics ?? []) as Array<any>;
              const strengthTags = ((lp as any)?.highlights?.strengthTags ?? []) as Array<any>;
              const weakTags = ((lp as any)?.highlights?.weakTags ?? []) as Array<any>;

              const byTopic = ((lp as any)?.byTopic ?? []) as any[];
              const byTag = ((lp as any)?.byTag ?? []) as any[];
              const byType = ((lp as any)?.byType ?? []) as any[];
              const byDifficulty = ((lp as any)?.byDifficulty ?? []) as any[];

              return (
                <>
                  {totalDetails === 0 ? (
                    <Alert type="info" showIcon message="Chưa có đủ lịch sử làm bài (cần lượt thi ở trạng thái hoàn tất)." />
                  ) : null}

                  <Row gutter={[12, 12]}>
                    <Col xs={24} md={6}>
                      <Card size="small" style={{ borderRadius: 14 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Lượt hoàn tất
                        </Typography.Text>
                        <Typography.Title level={3} style={{ margin: 0 }}>
                          {completedAttempts || 0}
                        </Typography.Title>
                      </Card>
                    </Col>
                    <Col xs={24} md={6}>
                      <Card size="small" style={{ borderRadius: 14 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Số câu (chi tiết)
                        </Typography.Text>
                        <Typography.Title level={3} style={{ margin: 0 }}>
                          {totalDetails || 0}
                        </Typography.Title>
                      </Card>
                    </Col>
                    <Col xs={24} md={6}>
                      <Card size="small" style={{ borderRadius: 14 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Đúng (MC tự chấm)
                        </Typography.Text>
                        <div style={{ marginTop: 6 }}>
                          <Progress percent={autoCorrectRate != null ? autoCorrectRate * 100 : 0} size="small" showInfo={false} />
                          <Typography.Text strong>{pct(autoCorrectRate)}</Typography.Text>
                        </div>
                      </Card>
                    </Col>
                    <Col xs={24} md={6}>
                      <Card size="small" style={{ borderRadius: 14 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Điểm / max
                        </Typography.Text>
                        <div style={{ marginTop: 6 }}>
                          <Progress
                            percent={scoredWithMax ? (scoreVsMaxRate != null ? scoreVsMaxRate * 100 : 0) : 0}
                            size="small"
                            showInfo={false}
                          />
                          <Typography.Text strong>{scoredWithMax ? pct(scoreVsMaxRate) : '—'}</Typography.Text>
                        </div>
                      </Card>
                    </Col>
                  </Row>

                  {Array.isArray((lp as any)?.notes) && (lp as any).notes.length ? (
                    <Card size="small" style={{ borderRadius: 14 }}>
                      <Space direction="vertical" size={6} style={{ width: '100%' }}>
                        {(lp as any).notes.map((n: string) => (
                          <Alert key={n} type="warning" showIcon message={n} />
                        ))}
                      </Space>
                    </Card>
                  ) : null}

                  <Row gutter={[12, 12]}>
                    <Col xs={24} lg={12}>
                      <Card size="small" style={{ borderRadius: 14 }} title="Mạnh / Yếu theo Tag (time‑decay)">
                        <Space direction="vertical" size={10} style={{ width: '100%' }}>
                          <div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Mạnh
                            </Typography.Text>
                            <div style={{ marginTop: 6 }}>
                              <Space wrap size={6}>
                                {(strengthTags ?? []).length ? (
                                  strengthTags.map((t) => (
                                    <Tag key={t.tagId} color="green" style={{ borderRadius: 999, margin: 0 }}>
                                      {t.label} · {pct100(t.masteryScore)}
                                    </Tag>
                                  ))
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Chưa đủ dữ liệu
                                  </Typography.Text>
                                )}
                              </Space>
                            </div>
                          </div>
                          <div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Cần cải thiện
                            </Typography.Text>
                            <div style={{ marginTop: 6 }}>
                              <Space wrap size={6}>
                                {(weakTags ?? []).length ? (
                                  weakTags.map((t) => (
                                    <Tag key={`w-${t.tagId}`} color="volcano" style={{ borderRadius: 999, margin: 0 }}>
                                      {t.label} · {pct100(t.masteryScore)}
                                    </Tag>
                                  ))
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Chưa đủ dữ liệu
                                  </Typography.Text>
                                )}
                              </Space>
                            </div>
                          </div>
                        </Space>
                      </Card>
                    </Col>
                    <Col xs={24} lg={12}>
                      <Card size="small" style={{ borderRadius: 14 }} title="Mạnh / Yếu theo Chủ đề (MC)">
                        <Space direction="vertical" size={10} style={{ width: '100%' }}>
                          <div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Mạnh
                            </Typography.Text>
                            <div style={{ marginTop: 6 }}>
                              <Space wrap size={6}>
                                {(strengthTopics ?? []).length ? (
                                  strengthTopics.map((t) => (
                                    <Tag key={t.topicId} color="green" style={{ borderRadius: 999, margin: 0 }}>
                                      {t.label} · {pct(t.autoCorrectRate)}
                                    </Tag>
                                  ))
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Chưa đủ dữ liệu
                                  </Typography.Text>
                                )}
                              </Space>
                            </div>
                          </div>
                          <div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Cần cải thiện
                            </Typography.Text>
                            <div style={{ marginTop: 6 }}>
                              <Space wrap size={6}>
                                {(weakTopics ?? []).length ? (
                                  weakTopics.map((t) => (
                                    <Tag key={`w-${t.topicId}`} color="volcano" style={{ borderRadius: 999, margin: 0 }}>
                                      {t.label} · {pct(t.autoCorrectRate)}
                                    </Tag>
                                  ))
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Chưa đủ dữ liệu
                                  </Typography.Text>
                                )}
                              </Space>
                            </div>
                          </div>
                        </Space>
                      </Card>
                    </Col>
                  </Row>

                  <Card
                    size="small"
                    style={{ borderRadius: 14 }}
                    title="Chi tiết"
                    extra={<Typography.Text type="secondary" style={{ fontSize: 12 }}>Tab để xem nhanh theo từng góc</Typography.Text>}
                  >
                    <Tabs
                      items={[
                        {
                          key: 'tag',
                          label: 'Theo Tag',
                          children: (
                            <Table
                              size="small"
                              pagination={{ pageSize: 8 }}
                              rowKey="tagId"
                              dataSource={byTag}
                              columns={[
                                { title: 'Tag', dataIndex: 'tagName' },
                                { title: 'Mastery', width: 110, render: (_: unknown, r: any) => pct100(r?.masteryScore) },
                                { title: 'Mẫu', width: 70, dataIndex: 'sampleSize' },
                              ]}
                            />
                          ),
                        },
                        {
                          key: 'topic',
                          label: 'Theo Chủ đề',
                          children: (
                            <Table
                              size="small"
                              pagination={{ pageSize: 10 }}
                              rowKey="topicId"
                              dataSource={byTopic}
                              columns={[
                                { title: 'Chủ đề', dataIndex: 'topicName' },
                                { title: 'Danh mục', dataIndex: 'categoryName', width: 200 },
                                { title: 'Tỷ lệ MC', width: 110, render: (_: unknown, r: any) => pct(r?.autoCorrectRate) },
                                { title: 'Điểm/max', width: 110, render: (_: unknown, r: any) => (r?.scoredWithMax ? pct(r?.scoreVsMaxRate) : '—') },
                              ]}
                            />
                          ),
                        },
                        {
                          key: 'type',
                          label: 'Theo Loại câu',
                          children: (
                            <Table
                              size="small"
                              pagination={false}
                              rowKey="type"
                              dataSource={byType}
                              columns={[
                                { title: 'Loại', dataIndex: 'type', render: (v: unknown) => questionTypeLabel(v) },
                                { title: 'Tỷ lệ đúng (MC)', width: 140, render: (_: unknown, r: any) => pct(r?.autoCorrectRate) },
                              ]}
                            />
                          ),
                        },
                        {
                          key: 'difficulty',
                          label: 'Theo Độ khó',
                          children: (
                            <Table
                              size="small"
                              pagination={false}
                              rowKey="difficulty"
                              dataSource={byDifficulty}
                              columns={[
                                { title: 'Độ khó', dataIndex: 'difficulty', render: (v: unknown) => difficultyLabel(v) },
                                { title: 'Tỷ lệ đúng (MC)', width: 140, render: (_: unknown, r: any) => pct(r?.autoCorrectRate) },
                              ]}
                            />
                          ),
                        },
                      ]}
                    />
                  </Card>

                  {lpRec ? (
                    <Card size="small" style={{ borderRadius: 14 }} title="Gợi ý luyện tập">
                      {lpRec.note ? <Alert type="info" showIcon message={lpRec.note} style={{ marginBottom: 8 }} /> : null}
                      {lpRec.summaryLine ? (
                        <Typography.Paragraph style={{ marginBottom: 8 }}>{lpRec.summaryLine}</Typography.Paragraph>
                      ) : null}

                      {(lpRec.questionsByTag ?? []).length ? (
                        <Collapse
                          style={{ marginTop: 10 }}
                          items={(lpRec.questionsByTag ?? []).map((block: any) => ({
                            key: block.tagId,
                            label: (
                              <Space wrap>
                                <span>{block.label}</span>
                                {block.recommendedDifficulty ? (
                                  <Tag color="blue" style={{ margin: 0, borderRadius: 999 }}>
                                    Gợi ý: {difficultyLabel(block.recommendedDifficulty)}
                                  </Tag>
                                ) : null}
                                <Link href={`/dashboard/questions?tagId=${encodeURIComponent(block.tagId)}`}>
                                  Mở kho câu (lọc Tag)
                                </Link>
                              </Space>
                            ),
                            children: (
                              <>
                                {block.recommendedDifficultyReason ? (
                                  <Alert
                                    type="info"
                                    showIcon
                                    message={String(block.recommendedDifficultyReason)}
                                    style={{ marginBottom: 10 }}
                                  />
                                ) : null}
                                <Table
                                  size="small"
                                  pagination={false}
                                  rowKey="id"
                                  dataSource={block.items}
                                  columns={[
                                    { title: 'Nội dung (rút gọn)', dataIndex: 'contentPreview', ellipsis: true },
                                    { title: 'Loại', dataIndex: 'type', width: 180, render: (v: unknown) => questionTypeLabel(v) },
                                    { title: 'Độ khó', dataIndex: 'difficulty', width: 110, render: (v: unknown) => difficultyLabel(v) },
                                  ]}
                                />
                              </>
                            ),
                          }))}
                        />
                      ) : null}

                      {(lpRec.questionsByTopic ?? []).length ? (
                        <Collapse
                          style={{ marginTop: 10 }}
                          items={(lpRec.questionsByTopic ?? []).map((block) => ({
                            key: block.topicId,
                            label: (
                              <Space wrap>
                                <span>{block.label}</span>
                                {block.recommendedDifficulty ? (
                                  <Tag color="blue" style={{ margin: 0, borderRadius: 999 }}>
                                    Gợi ý: {difficultyLabel(block.recommendedDifficulty)}
                                  </Tag>
                                ) : null}
                                <Link href={`/dashboard/questions?topicId=${encodeURIComponent(block.topicId)}`}>
                                  Mở kho câu (lọc chủ đề)
                                </Link>
                              </Space>
                            ),
                            children: (
                              <>
                                {block.recommendedDifficultyReason ? (
                                  <Alert
                                    type="info"
                                    showIcon
                                    message={String(block.recommendedDifficultyReason)}
                                    style={{ marginBottom: 10 }}
                                  />
                                ) : null}
                                <Table
                                  size="small"
                                  pagination={false}
                                  rowKey="id"
                                  dataSource={block.items}
                                  columns={[
                                    { title: 'Nội dung (rút gọn)', dataIndex: 'contentPreview', ellipsis: true },
                                    { title: 'Loại', dataIndex: 'type', width: 180, render: (v: unknown) => questionTypeLabel(v) },
                                    { title: 'Độ khó', dataIndex: 'difficulty', width: 110, render: (v: unknown) => difficultyLabel(v) },
                                  ]}
                                />
                              </>
                            ),
                          }))}
                        />
                      ) : null}

                      {(lpRec.suggestedExamsByTag ?? []).length ? (
                        <Table
                          style={{ marginTop: 12 }}
                          size="small"
                          rowKey="id"
                          pagination={false}
                          title={() => 'Đề thi gợi ý (liên quan Tag)'}
                          dataSource={lpRec.suggestedExamsByTag ?? []}
                          columns={[
                            { title: 'Tên đề', dataIndex: 'title' },
                            { title: 'Phút', dataIndex: 'timeLimitMins', width: 80, render: (v: number | null) => v ?? '—' },
                            { title: 'Loại', width: 100, render: (_: unknown, r: { isDynamic: boolean }) => (r.isDynamic ? 'Động' : 'Cố định') },
                            { title: 'Mở', key: 'go2', width: 100, render: (_: unknown, r: any) => <Link href={`/dashboard/exams/${r.id}`}>Chi tiết đề</Link> },
                          ]}
                        />
                      ) : null}

                      {(lpRec.suggestedExams ?? []).length ? (
                        <Table
                          style={{ marginTop: 12 }}
                          size="small"
                          rowKey="id"
                          pagination={false}
                          title={() => 'Đề thi gợi ý (liên quan Chủ đề)'}
                          dataSource={lpRec.suggestedExams ?? []}
                          columns={[
                            { title: 'Tên đề', dataIndex: 'title' },
                            { title: 'Phút', dataIndex: 'timeLimitMins', width: 80, render: (v: number | null) => v ?? '—' },
                            { title: 'Loại', width: 100, render: (_: unknown, r: { isDynamic: boolean }) => (r.isDynamic ? 'Động' : 'Cố định') },
                            { title: 'Mở', key: 'go', width: 100, render: (_: unknown, r: any) => <Link href={`/dashboard/exams/${r.id}`}>Chi tiết đề</Link> },
                          ]}
                        />
                      ) : null}
                    </Card>
                  ) : null}
                </>
              );
            })()}
          </Space>
        )}
      </Drawer>
    </>
  );
}
