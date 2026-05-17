'use client';

import { SaveOutlined, ToolOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

type GeneralSettings = {
  siteName?: string;
  slogan?: string;
  contactEmail?: string;
  hotline?: string;
  timezone?: string;
  locale?: 'vi' | 'en';
  footerText?: string;
};

const TIMEZONE_OPTIONS = [
  { label: 'Asia/Ho_Chi_Minh (GMT+7)', value: 'Asia/Ho_Chi_Minh' },
  { label: 'Asia/Bangkok (GMT+7)', value: 'Asia/Bangkok' },
  { label: 'Asia/Singapore (GMT+8)', value: 'Asia/Singapore' },
  { label: 'Asia/Tokyo (GMT+9)', value: 'Asia/Tokyo' },
  { label: 'Asia/Seoul (GMT+9)', value: 'Asia/Seoul' },
  { label: 'UTC', value: 'UTC' },
  { label: 'America/New_York (GMT-5)', value: 'America/New_York' },
  { label: 'America/Los_Angeles (GMT-8)', value: 'America/Los_Angeles' },
  { label: 'Europe/London (GMT+0)', value: 'Europe/London' },
  { label: 'Europe/Paris (GMT+1)', value: 'Europe/Paris' },
];

export default function GeneralSettingsPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<GeneralSettings>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<GeneralSettings>('/settings/system/general');
      form.setFieldsValue({
        siteName: data.siteName ?? '',
        slogan: data.slogan ?? '',
        contactEmail: data.contactEmail ?? '',
        hotline: data.hotline ?? '',
        timezone: data.timezone ?? 'Asia/Ho_Chi_Minh',
        locale: (data.locale as 'vi' | 'en') ?? 'vi',
        footerText: data.footerText ?? '',
      });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được cài đặt');
    } finally {
      setLoading(false);
    }
  }, [form, message]);

  useEffect(() => {
    load();
  }, [load]);

  const onSave = async () => {
    if (!canWrite) {
      message.warning('Bạn cần quyền settings:write để lưu thay đổi.');
      return;
    }
    try {
      const values = await form.validateFields();
      setSaving(true);
      await apiFetch('/settings/system/general', {
        method: 'PATCH',
        body: JSON.stringify(values),
      });
      message.success('Đã lưu cài đặt chung');
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardListShell
      icon={<ToolOutlined />}
      title="Cài đặt chung"
      description="Thông tin chung của hệ thống — tên website, slogan, liên hệ, múi giờ và ngôn ngữ mặc định."
      wrapTableCard={false}
    >
      <Spin spinning={loading}>
        <Card
          variant="borderless"
          style={{
            borderRadius: 12,
            border: '1px solid rgba(0,0,0,0.06)',
            boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
          }}
          styles={{ body: { padding: 24 } }}
        >
          <Form form={form} layout="vertical" onFinish={onSave} disabled={!canWrite}>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="siteName"
                  label="Tên website"
                  rules={[{ required: true, message: 'Nhập tên website' }]}
                >
                  <Input placeholder="sQUIZ" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="slogan" label="Slogan">
                  <Input placeholder="Nền tảng luyện thi thông minh" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="contactEmail"
                  label="Email liên hệ"
                  rules={[{ type: 'email', message: 'Email không hợp lệ' }]}
                >
                  <Input placeholder="contact@example.com" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="hotline" label="Hotline">
                  <Input placeholder="1900 0000" />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="timezone" label="Múi giờ">
                  <Select
                    showSearch
                    options={TIMEZONE_OPTIONS}
                    optionFilterProp="label"
                    placeholder="Chọn múi giờ"
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="locale" label="Ngôn ngữ mặc định">
                  <Select
                    options={[
                      { label: 'Tiếng Việt (vi)', value: 'vi' },
                      { label: 'English (en)', value: 'en' },
                    ]}
                  />
                </Form.Item>
              </Col>
              <Col xs={24}>
                <Form.Item name="footerText" label="Footer text">
                  <Input.TextArea
                    rows={3}
                    placeholder="© 2026 sQUIZ. All rights reserved."
                  />
                </Form.Item>
              </Col>
            </Row>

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
                  Bạn không có quyền chỉnh sửa cài đặt.
                </Typography.Text>
              )}
            </Space>
          </Form>
        </Card>
      </Spin>
    </DashboardListShell>
  );
}
