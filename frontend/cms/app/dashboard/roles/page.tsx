'use client';

import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SafetyOutlined } from '@ant-design/icons';
import { App, Button, Card, Empty, Form, Input, Modal, Select, Space, Table, Tabs, Tag, Tooltip, Typography } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import type { PermRow, RoleRow } from '@/models';

function genRoleCode(name: string): string {
  const base = (name || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_');
  if (base.length >= 2) return base.slice(0, 80);
  return `ROLE_${Date.now()}`.slice(0, 80);
}

export default function RolesPage() {
  const { message } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['rbac:write']);

  const [loading, setLoading] = useState(false);
  const [permissionRows, setPermissionRows] = useState<PermRow[]>([]);
  const [roleRows, setRoleRows] = useState<RoleRow[]>([]);
  const [activeTab, setActiveTab] = useState<'roles' | 'permissions'>('roles');
  const [rolesPg, setRolesPg] = useState({ current: 1, pageSize: 12 });
  const [permsPg, setPermsPg] = useState({ current: 1, pageSize: 12 });

  const [permOpen, setPermOpen] = useState(false);
  const [permEditing, setPermEditing] = useState<PermRow | null>(null);
  const [permForm] = Form.useForm<{ key: string; name: string; description?: string }>();

  const [roleOpen, setRoleOpen] = useState(false);
  const [roleEditing, setRoleEditing] = useState<RoleRow | null>(null);
  const [roleForm] = Form.useForm<{ code: string; name: string; description?: string; permissionIds: string[] }>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, r] = await Promise.all([apiFetch<PermRow[]>('/permissions'), apiFetch<RoleRow[]>('/roles')]);
      setPermissionRows(p);
      setRoleRows(r);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được RBAC');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  /** Đồng bộ form sau khi Modal mở — tránh resetFields/setFieldsValue khi <Form> chưa mount. */
  useEffect(() => {
    if (!permOpen) return;
    if (permEditing) {
      permForm.resetFields();
      permForm.setFieldsValue({ key: permEditing.key, name: permEditing.name, description: permEditing.description });
    } else {
      permForm.resetFields();
    }
  }, [permOpen, permEditing, permForm]);

  useEffect(() => {
    if (!roleOpen) return;
    if (!roleEditing) {
      roleForm.resetFields();
      roleForm.setFieldsValue({ permissionIds: [] });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const detail = await apiFetch<{ rolePermissions: { permission: { id: string } }[] }>(`/roles/${roleEditing.id}`);
        if (cancelled) return;
        roleForm.resetFields();
        roleForm.setFieldsValue({
          code: roleEditing.code,
          name: roleEditing.name,
          description: roleEditing.description,
          permissionIds: (detail.rolePermissions || []).map((x) => x.permission.id),
        });
      } catch (e) {
        message.error(e instanceof Error ? e.message : 'Không tải được role');
        setRoleOpen(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [roleOpen, roleEditing, roleForm, message]);

  const permOptions = useMemo(
    () => permissionRows.map((p) => ({ value: p.id, label: `${p.key} — ${p.name}` })),
    [permissionRows],
  );

  const openCreatePerm = () => {
    setPermEditing(null);
    setPermOpen(true);
  };
  const openEditPerm = (r: PermRow) => {
    setPermEditing(r);
    setPermOpen(true);
  };
  const savePerm = async () => {
    const v = await permForm.validateFields();
    if (permEditing) {
      await apiFetch(`/permissions/${permEditing.id}`, { method: 'PATCH', body: JSON.stringify(v) });
      message.success('Đã cập nhật permission');
    } else {
      await apiFetch('/permissions', { method: 'POST', body: JSON.stringify(v) });
      message.success('Đã tạo permission');
    }
    setPermOpen(false);
    load();
  };
  const deletePerm = (r: PermRow) => {
    Modal.confirm({
      title: 'Xóa permission?',
      content: `${r.key}`,
      okType: 'danger',
      onOk: async () => {
        await apiFetch(`/permissions/${r.id}`, { method: 'DELETE' });
        message.success('Đã xóa');
        load();
      },
    });
  };

  const openCreateRole = () => {
    setRoleEditing(null);
    setRoleOpen(true);
  };
  const openEditRole = (r: RoleRow) => {
    setRoleEditing(r);
    setRoleOpen(true);
  };
  const saveRole = async () => {
    const v = await roleForm.validateFields();
    // Code tự sinh khi tạo mới; khi sửa giữ nguyên.
    const code = roleEditing?.code ?? genRoleCode(v.name);
    const payload = { ...v, code };
    if (roleEditing) {
      await apiFetch(`/roles/${roleEditing.id}`, { method: 'PATCH', body: JSON.stringify(payload) });
      message.success('Đã cập nhật role');
    } else {
      await apiFetch('/roles', { method: 'POST', body: JSON.stringify(payload) });
      message.success('Đã tạo role');
    }
    setRoleOpen(false);
    load();
  };
  const deleteRole = (r: RoleRow) => {
    Modal.confirm({
      title: 'Xóa role?',
      content: `${r.code} — ${r.name}`,
      okType: 'danger',
      onOk: async () => {
        await apiFetch(`/roles/${r.id}`, { method: 'DELETE' });
        message.success('Đã xóa');
        load();
      },
    });
  };

  const rolesTab = (
    <Card size="small" variant="borderless" loading={loading} styles={{ body: { padding: 0 } }}>
      <Table<RoleRow>
        rowKey="id"
        size="small"
        pagination={bindAntTablePagination(rolesPg, setRolesPg, { showSizeChanger: true, pageSizeOptions: ['12', '24', '48'] })}
        locale={{ emptyText: <Empty description="Chưa có role." /> }}
        columns={[
          createSttColumn<RoleRow>(rolesPg),
          { title: 'Tên', dataIndex: 'name', ellipsis: true },
          {
            title: 'Thao tác',
            width: 120,
            render: (_, r) => (
              <DashboardActionBar
                items={[
                  ...(canWrite
                    ? [
                        {
                          key: 'edit',
                          tooltip: 'Sửa',
                          icon: <EditOutlined style={{ fontSize: 15 }} />,
                          onClick: () => void openEditRole(r),
                          tone: 'violet' as const,
                        },
                        {
                          key: 'delete',
                          tooltip: 'Xóa',
                          icon: <DeleteOutlined style={{ fontSize: 15 }} />,
                          onClick: () => deleteRole(r),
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
        dataSource={roleRows}
      />
    </Card>
  );

  const permissionsTab = (
    <Card size="small" variant="borderless" loading={loading} styles={{ body: { padding: 0 } }}>
      <Table<PermRow>
        rowKey="id"
        size="small"
        pagination={bindAntTablePagination(permsPg, setPermsPg, { showSizeChanger: true, pageSizeOptions: ['12', '24', '48'] })}
        locale={{ emptyText: <Empty description="Chưa có permission." /> }}
        columns={[
          createSttColumn<PermRow>(permsPg),
          { title: 'Key', dataIndex: 'key', width: 220, render: (k: string) => <Tag>{k}</Tag> },
          { title: 'Tên', dataIndex: 'name', ellipsis: true },
          {
            title: 'Thao tác',
            width: 120,
            render: (_, r) => (
              <DashboardActionBar
                items={[
                  ...(canWrite
                    ? [
                        {
                          key: 'edit',
                          tooltip: 'Sửa',
                          icon: <EditOutlined style={{ fontSize: 15 }} />,
                          onClick: () => openEditPerm(r),
                          tone: 'violet' as const,
                        },
                        {
                          key: 'delete',
                          tooltip: 'Xóa',
                          icon: <DeleteOutlined style={{ fontSize: 15 }} />,
                          onClick: () => deletePerm(r),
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
        dataSource={permissionRows}
      />
    </Card>
  );

  return (
    <DashboardListShell
      icon={<SafetyOutlined />}
      title="Roles & permissions"
      description="Quản lý role và permission. Mỗi user có thể gán nhiều role; mỗi role có thể gồm nhiều permission."
      headerExtra={
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={() => load()}>
            Làm mới
          </Button>
          {canWrite && activeTab === 'roles' ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateRole}>
              Thêm role
            </Button>
          ) : null}
          {canWrite && activeTab === 'permissions' ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreatePerm}>
              Thêm permission
            </Button>
          ) : null}
        </Space>
      }
    >
      <Tabs
        activeKey={activeTab}
        onChange={(k) => setActiveTab(k as 'roles' | 'permissions')}
        style={{ paddingLeft: 6, paddingRight: 6 }}
        tabBarStyle={{ margin: '0 0 12px', paddingLeft: 8 }}
        items={[
          { key: 'roles', label: 'Roles', children: rolesTab },
          { key: 'permissions', label: 'Permissions', children: permissionsTab },
        ]}
      />

      <Modal
        title={permEditing ? 'Cập nhật permission' : 'Thêm permission'}
        open={permOpen}
        onCancel={() => setPermOpen(false)}
        onOk={savePerm}
        okText="Lưu"
        cancelText="Đóng"
        destroyOnHidden
        forceRender
        width={640}
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={permForm} layout="vertical" colon={false} requiredMark="optional">
          <Form.Item name="key" label="Key" rules={[{ required: true, message: 'Nhập key' }]}>
            <Input placeholder="VD: questions:write" />
          </Form.Item>
          <Form.Item name="name" label="Tên" rules={[{ required: true, message: 'Nhập tên' }]}>
            <Input placeholder="Mô tả ngắn" />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={roleEditing ? 'Cập nhật role' : 'Thêm role'}
        open={roleOpen}
        onCancel={() => setRoleOpen(false)}
        onOk={saveRole}
        okText="Lưu"
        cancelText="Đóng"
        destroyOnHidden
        forceRender
        width={720}
        okButtonProps={{ disabled: !canWrite }}
      >
        <Form form={roleForm} layout="vertical" colon={false} requiredMark="optional">
          <Space style={{ display: 'flex' }} align="start">
            <Form.Item name="name" label="Tên" rules={[{ required: true, message: 'Nhập tên' }]} style={{ flex: 1 }}>
              <Input placeholder="VD: Quản lý nội dung" />
            </Form.Item>
          </Space>
          {/* Code tự sinh, không cho nhập */}
          <Form.Item name="code" style={{ display: 'none' }}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item
            name="permissionIds"
            label="Permissions"
            rules={[{ required: true, type: 'array', min: 1, message: 'Chọn ít nhất 1 permission' }]}
          >
            <Select
              mode="multiple"
              allowClear
              showSearch
              optionFilterProp="label"
              options={permOptions}
              placeholder="Chọn permission cho role…"
            />
          </Form.Item>
        </Form>
      </Modal>
    </DashboardListShell>
  );
}
