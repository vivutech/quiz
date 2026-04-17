'use client';

import { DeleteOutlined, EditOutlined, EyeOutlined, PlusOutlined, ReloadOutlined, UserOutlined } from '@ant-design/icons';
import { App, Button, Descriptions, Divider, Drawer, Empty, Form, Input, Modal, Select, Space, Table, Tag, Tooltip } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { roleLabel, userStatusLabel, userStatusSelectOptions } from '@/lib/dashboard-labels';
import type { RoleRow, UserDept, UserRow } from '@/models';

export default function UsersPage() {
  const { message } = App.useApp();
  const [rows, setRows] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [departments, setDepartments] = useState<UserDept[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['users:write']);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<UserRow | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<UserRow | null>(null);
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

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    loadDeps();
  }, [loadDeps]);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  /**
   * Đồng bộ form sau khi Modal mở — tránh gọi resetFields/setFieldsValue khi <Form> chưa mount
   * (gây cảnh báo rc-field-form "useForm not connected").
   */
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

  const ROLE_COLOR: Record<string, string> = {
    ADMIN: 'red',
    TEACHER: 'blue',
    STUDENT: 'default',
  };
  const STATUS_COLOR: Record<string, string> = {
    ACTIVE: 'green',
    INACTIVE: 'default',
  };

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (r: UserRow) => {
    setEditing(r);
    setOpen(true);
  };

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

  return (
    <>
      <DashboardListShell
        icon={<UserOutlined />}
        title="Người dùng"
        description="Chỉ ADMIN. Thêm mới, xem chi tiết, cập nhật vai trò/trạng thái/đơn vị và xóa tài khoản."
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
      >
        <Table<UserRow>
          rowKey="id"
          loading={loading}
          dataSource={rows}
          size="middle"
          scroll={{ x: 980 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} người dùng`,
          })}
          locale={{
            emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có người dùng." />,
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
          <Form.Item name="email" label="Email" rules={[{ required: true, message: 'Nhập email' }, { type: 'email' }]}>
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
                      if (val !== getFieldValue('newPassword')) throw new Error('Mật khẩu mới nhập lại không khớp');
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
    </>
  );
}
