'use client';

import { SaveOutlined, WarningOutlined } from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Form,
  Input,
  Space,
  Spin,
  Switch,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

type MaintenanceSettings = {
  enabled: boolean;
  message?: string;
  allowAdmin?: boolean;
};

export default function MaintenanceSettingsPage() {
  const { message: msg } = App.useApp();
  const [form] = Form.useForm<MaintenanceSettings>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabledLive, setEnabledLive] = useState(false);
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<MaintenanceSettings>('/settings/system/maintenance');
      const values: MaintenanceSettings = {
        enabled: !!data.enabled,
        message: data.message ?? '',
        allowAdmin: data.allowAdmin ?? true,
      };
      form.setFieldsValue(values);
      setEnabledLive(values.enabled);
    } catch (e) {
      msg.error(e instanceof Error ? e.message : 'Không tải được cài đặt');
    } finally {
      setLoading(false);
    }
  }, [form, msg]);

  useEffect(() => {
    load();
  }, [load]);

  const onSave = async () => {
    if (!canWrite) {
      msg.warning('Bạn cần quyền settings:write để lưu thay đổi.');
      return;
    }
    try {
      const values = await form.validateFields();
      setSaving(true);
      await apiFetch('/settings/system/maintenance', {
        method: 'PATCH',
        body: JSON.stringify({
          enabled: !!values.enabled,
          message: values.message ?? '',
          allowAdmin: values.allowAdmin ?? true,
        }),
      });
      msg.success('Đã lưu cài đặt bảo trì');
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      msg.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardListShell
      icon={<WarningOutlined />}
      title="Maintenance"
      description="Bật chế độ bảo trì để tạm dừng truy cập của user thường khi nâng cấp hoặc sự cố."
      wrapTableCard={false}
    >
      <Spin spinning={loading}>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          {enabledLive && (
            <Alert
              type="warning"
              showIcon
              message="Chế độ bảo trì đang BẬT"
              description="Website sẽ hiển thị trang bảo trì cho user thường. Chỉ admin (nếu được cho phép) mới truy cập được."
            />
          )}

          <Card
            variant="borderless"
            style={{
              borderRadius: 12,
              border: '1px solid rgba(0,0,0,0.06)',
              boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
            }}
            styles={{ body: { padding: 24 } }}
          >
            <Form
              form={form}
              layout="vertical"
              onFinish={onSave}
              onValuesChange={(_, all) => setEnabledLive(!!all.enabled)}
              disabled={!canWrite}
            >
              <Form.Item
                name="enabled"
                label="Bật chế độ bảo trì"
                valuePropName="checked"
                extra="Khi bật, user thường sẽ bị chuyển hướng đến trang bảo trì."
              >
                <Switch />
              </Form.Item>

              <Form.Item
                name="message"
                label="Thông báo bảo trì"
                extra="Hiển thị trên trang bảo trì cho user. Có thể dùng để giải thích lý do và thời gian dự kiến."
              >
                <Input.TextArea
                  rows={4}
                  placeholder="Hệ thống đang được nâng cấp. Vui lòng quay lại sau khoảng 30 phút. Cảm ơn bạn đã kiên nhẫn!"
                />
              </Form.Item>

              <Form.Item
                name="allowAdmin"
                label="Cho phép admin truy cập trong khi bảo trì"
                valuePropName="checked"
                extra="Nếu BẬT, tài khoản admin vẫn truy cập được CMS và website. Nếu TẮT, mọi người đều thấy trang bảo trì."
              >
                <Switch defaultChecked />
              </Form.Item>

              <Space>
                <Button
                  type="primary"
                  size="large"
                  htmlType="submit"
                  icon={<SaveOutlined />}
                  loading={saving}
                  disabled={!canWrite}
                >
                  Lưu thay đổi
                </Button>
                {!canWrite && (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Bạn không có quyền chỉnh sửa.
                  </Typography.Text>
                )}
              </Space>
            </Form>
          </Card>
        </Space>
      </Spin>
    </DashboardListShell>
  );
}
