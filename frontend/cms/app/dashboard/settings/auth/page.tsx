'use client';

import { LockOutlined, SaveOutlined, LoginOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Space,
  Spin,
  Switch,
  Tooltip,
  Typography,
} from 'antd';
import Image from 'next/image';
import { useCallback, useEffect } from 'react';
import { useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

const { Text, Paragraph } = Typography;

type AuthSettings = {
  heroTitle?: string;
  heroSubtitle?: string;
  heroBgImageUrl?: string | null;
  heroBgOverlay?: number;
  heroBgColor?: string;
  showSocialLogin?: boolean;
  termsHref?: string;
  privacyHref?: string;
};

function LoginPreview({
  title,
  subtitle,
  bgImageUrl,
  bgOverlay,
  bgColor,
}: {
  title: string;
  subtitle: string;
  bgImageUrl?: string | null;
  bgOverlay: number;
  bgColor: string;
}) {
  return (
    <div
      style={{
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid #e2e8f0',
        height: 240,
        position: 'relative',
        background: bgColor,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        justifyContent: 'flex-end',
        padding: '20px 24px',
      }}
    >
      {/* Background image */}
      {bgImageUrl && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage: `url("${bgImageUrl}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            opacity: 1,
            zIndex: 0,
          }}
        />
      )}
      {/* Overlay */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          background: bgColor,
          opacity: bgImageUrl ? bgOverlay : 0,
          zIndex: 1,
        }}
      />
      {/* Content */}
      <div style={{ position: 'relative', zIndex: 2 }}>
        <div
          style={{
            color: '#fff',
            fontSize: 18,
            fontWeight: 700,
            lineHeight: 1.3,
            marginBottom: 6,
            textShadow: '0 1px 4px rgba(0,0,0,0.4)',
          }}
        >
          {title || 'Chào mừng trở lại'}
        </div>
        <div
          style={{
            color: 'rgba(255,255,255,0.80)',
            fontSize: 13,
            lineHeight: 1.5,
            textShadow: '0 1px 3px rgba(0,0,0,0.3)',
          }}
        >
          {subtitle || 'Đăng nhập để tiếp tục hành trình học tập của bạn.'}
        </div>
      </div>
      {/* Preview badge */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          right: 10,
          background: 'rgba(0,0,0,0.45)',
          color: '#fff',
          fontSize: 10,
          padding: '2px 8px',
          borderRadius: 99,
          zIndex: 3,
        }}
      >
        Xem trước
      </div>
    </div>
  );
}

export default function AuthSettingsPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<AuthSettings>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);

  const heroTitle = Form.useWatch('heroTitle', form) as string | undefined;
  const heroSubtitle = Form.useWatch('heroSubtitle', form) as string | undefined;
  const heroBgImageUrl = Form.useWatch('heroBgImageUrl', form) as string | null | undefined;
  const heroBgOverlay = Form.useWatch('heroBgOverlay', form) as number | undefined;
  const heroBgColor = Form.useWatch('heroBgColor', form) as string | undefined;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<AuthSettings>('/settings/system/auth');
      form.setFieldsValue({
        heroTitle: data.heroTitle ?? 'Chào mừng trở lại',
        heroSubtitle: data.heroSubtitle ?? 'Đăng nhập để tiếp tục hành trình học tập của bạn.',
        heroBgImageUrl: data.heroBgImageUrl ?? '',
        heroBgOverlay: data.heroBgOverlay ?? 0.45,
        heroBgColor: data.heroBgColor ?? '#0f172a',
        showSocialLogin: data.showSocialLogin ?? false,
        termsHref: data.termsHref ?? '/terms',
        privacyHref: data.privacyHref ?? '/privacy',
      });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được cài đặt trang đăng nhập');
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
      const payload: AuthSettings = {
        ...values,
        heroBgImageUrl: values.heroBgImageUrl || null,
      };
      await apiFetch('/settings/system/auth', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      message.success('Đã lưu cài đặt trang đăng nhập');
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in e) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardListShell
      icon={<LoginOutlined />}
      title="Trang đăng nhập"
      description="Tuỳ chỉnh tiêu đề, mô tả và ảnh nền hiển thị trên panel trái màn hình đăng nhập."
      wrapTableCard={false}
      headerExtra={
        <Tooltip title={!canWrite ? 'Cần quyền settings:write' : ''}>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            onClick={onSave}
            loading={saving}
            disabled={!canWrite}
          >
            Lưu cài đặt
          </Button>
        </Tooltip>
      }
    >
      <Spin spinning={loading}>
        <Form form={form} layout="vertical" requiredMark={false}>
          <Row gutter={24}>
            {/* ── Form fields ──────────────────────────────────────── */}
            <Col xs={24} lg={14}>
              {/* Hero content */}
              <Card
                style={{ marginBottom: 20, borderRadius: 12, border: '1px solid #e2e8f0' }}
                title={
                  <Space>
                    <LockOutlined style={{ color: '#8b5cf6' }} />
                    <span>Nội dung panel trái</span>
                  </Space>
                }
              >
                <Form.Item
                  name="heroTitle"
                  label="Tiêu đề"
                  rules={[{ max: 80, message: 'Tối đa 80 ký tự' }]}
                >
                  <Input placeholder="Chào mừng trở lại" maxLength={80} showCount />
                </Form.Item>
                <Form.Item
                  name="heroSubtitle"
                  label="Mô tả phụ"
                  rules={[{ max: 200, message: 'Tối đa 200 ký tự' }]}
                >
                  <Input.TextArea
                    placeholder="Đăng nhập để tiếp tục hành trình học tập của bạn."
                    maxLength={200}
                    showCount
                    autoSize={{ minRows: 2, maxRows: 4 }}
                  />
                </Form.Item>
              </Card>

              {/* Background */}
              <Card
                style={{ marginBottom: 20, borderRadius: 12, border: '1px solid #e2e8f0' }}
                title="Ảnh nền & màu nền"
              >
                <Form.Item
                  name="heroBgImageUrl"
                  label="URL ảnh nền"
                  extra="Để trống để chỉ dùng màu nền đơn thuần. JPG/PNG/WebP, tỉ lệ 4:3 đến 9:16."
                >
                  <Input placeholder="https://..." allowClear />
                </Form.Item>
                <Row gutter={16}>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="heroBgColor"
                      label="Màu nền (fallback / overlay)"
                      extra="Dùng khi không có ảnh; hoặc làm lớp phủ tối lên ảnh"
                    >
                      <Input placeholder="#0f172a" maxLength={20} />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item
                      name="heroBgOverlay"
                      label="Độ mờ overlay (0–1)"
                      extra="0 = trong suốt, 1 = che hoàn toàn"
                    >
                      <InputNumber
                        min={0}
                        max={1}
                        step={0.05}
                        style={{ width: '100%' }}
                        placeholder="0.45"
                      />
                    </Form.Item>
                  </Col>
                </Row>
              </Card>

              {/* Links & options */}
              <Card
                style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}
                title="Liên kết & tuỳ chọn"
              >
                <Form.Item
                  name="showSocialLogin"
                  label="Hiện đăng nhập mạng xã hội"
                  valuePropName="checked"
                  extra="Chỉ hiện khi tích hợp OAuth được cấu hình (Facebook, Google, ...)"
                >
                  <Switch checkedChildren="Hiện" unCheckedChildren="Ẩn" />
                </Form.Item>
                <Row gutter={16}>
                  <Col xs={24} sm={12}>
                    <Form.Item name="termsHref" label="Đường dẫn Điều khoản sử dụng">
                      <Input placeholder="/terms" />
                    </Form.Item>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Form.Item name="privacyHref" label="Đường dẫn Chính sách quyền riêng tư">
                      <Input placeholder="/privacy" />
                    </Form.Item>
                  </Col>
                </Row>
              </Card>
            </Col>

            {/* ── Live preview ────────────────────────────────────── */}
            <Col xs={24} lg={10}>
              <div style={{ position: 'sticky', top: 80 }}>
                <Card
                  style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}
                  title="Xem trước panel trái"
                  styles={{ body: { padding: 12 } }}
                >
                  <LoginPreview
                    title={heroTitle ?? ''}
                    subtitle={heroSubtitle ?? ''}
                    bgImageUrl={heroBgImageUrl}
                    bgOverlay={heroBgOverlay ?? 0.45}
                    bgColor={heroBgColor ?? '#0f172a'}
                  />
                  <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
                    Panel trái ~40% màn hình, ẩn trên mobile.
                  </Text>
                </Card>
              </div>
            </Col>
          </Row>
        </Form>
      </Spin>
    </DashboardListShell>
  );
}
