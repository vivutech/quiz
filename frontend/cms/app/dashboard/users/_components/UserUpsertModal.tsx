'use client';

import { Divider, Form, Input, Modal, Select, Space } from 'antd';
import type { FormInstance } from 'antd';
import { roleLabel, userStatusSelectOptions } from '@/lib/dashboard-labels';
import type { UserDept, UserRoleRow, UserRow } from '@/models';

export function UserUpsertModal({
  open,
  canWrite,
  saving,
  editing,
  form,
  departments,
  roles,
  onCancel,
  onOk,
}: {
  open: boolean;
  canWrite: boolean;
  saving: boolean;
  editing: UserRow | null;
  form: FormInstance<{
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
  }>;
  departments: UserDept[];
  roles: UserRoleRow[];
  onCancel: () => void;
  onOk: () => void;
}) {
  return (
    <Modal
      title={editing ? 'Cập nhật người dùng' : 'Thêm người dùng'}
      open={open}
      onCancel={onCancel}
      onOk={onOk}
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
          <Select allowClear placeholder="Không gắn đơn vị" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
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
          <Form.Item name="role" style={{ display: 'none' }}>
            <Input />
          </Form.Item>
          <Form.Item name="status" label="Trạng thái" rules={[{ required: true, message: 'Chọn trạng thái' }]} style={{ flex: 1 }}>
            <Select options={userStatusSelectOptions()} />
          </Form.Item>
        </Space>
      </Form>
    </Modal>
  );
}

