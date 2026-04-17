'use client';

import { Descriptions, Drawer, Space, Tag } from 'antd';
import { roleLabel, userStatusLabel } from '@/lib/dashboard-labels';
import type { UserRow } from '@/models';

export function UserDetailDrawer({
  open,
  detail,
  onClose,
  roleColor,
}: {
  open: boolean;
  detail: UserRow | null;
  onClose: () => void;
  roleColor: Record<string, string>;
}) {
  return (
    <Drawer title="Chi tiết người dùng" open={open} onClose={onClose} width={520} destroyOnHidden>
      {detail ? (
        <Descriptions column={1} size="small" bordered>
          <Descriptions.Item label="Họ tên">{detail.fullName}</Descriptions.Item>
          <Descriptions.Item label="Email">{detail.email}</Descriptions.Item>
          <Descriptions.Item label="Roles">
            {(detail.userRoles ?? []).length ? (
              <Space size={4} wrap>
                {(detail.userRoles ?? []).map((x) => (
                  <Tag key={x.role.id} color={roleColor[x.role.code] || 'default'}>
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
      ) : null}
    </Drawer>
  );
}

