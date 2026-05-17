'use client';

import {
  DesktopOutlined,
  MobileOutlined,
  SaveOutlined,
  EyeOutlined,
  LayoutOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  Divider,
  Form,
  Input,
  Row,
  Space,
  Spin,
  Switch,
  Tooltip,
  Typography,
} from 'antd';
import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

const { Title, Text, Paragraph } = Typography;

type HeaderSettings = {
  logoDesktopUrl?: string | null;
  logoMobileUrl?: string | null;
  showSearch?: boolean;
  showLanguage?: boolean;
  ctaLabel?: string;
  ctaHref?: string;
  stickyOnScroll?: boolean;
  transparentTop?: boolean;
};

function LogoPreview({ url, label }: { url?: string | null; label: string }) {
  if (!url) {
    return (
      <div
        style={{
          width: '100%',
          height: 64,
          background: '#f1f5f9',
          borderRadius: 8,
          border: '1.5px dashed #cbd5e1',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#94a3b8',
          fontSize: 12,
        }}
      >
        {label}
      </div>
    );
  }
  return (
    <div
      style={{
        width: '100%',
        height: 64,
        background: '#f8fafc',
        borderRadius: 8,
        border: '1px solid #e2e8f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        padding: 8,
      }}
    >
      <Image
        src={url}
        alt={label}
        width={160}
        height={48}
        style={{ objectFit: 'contain', maxHeight: 48, width: 'auto' }}
        unoptimized
      />
    </div>
  );
}

export default function HeaderSettingsPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<HeaderSettings>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);

  const desktopLogo = Form.useWatch('logoDesktopUrl', form);
  const mobileLogo = Form.useWatch('logoMobileUrl', form);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<HeaderSettings>('/settings/system/header');
      form.setFieldsValue({
        logoDesktopUrl: data.logoDesktopUrl ?? '',
        logoMobileUrl: data.logoMobileUrl ?? '',
        showSearch: data.showSearch ?? true,
        showLanguage: data.showLanguage ?? false,
        ctaLabel: data.ctaLabel ?? 'Bắt đầu học',
        ctaHref: data.ctaHref ?? '/learn',
        stickyOnScroll: data.stickyOnScroll ?? true,
        transparentTop: data.transparentTop ?? false,
      });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được cài đặt header');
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
      const payload: HeaderSettings = {
        ...values,
        logoDesktopUrl: values.logoDesktopUrl || null,
        logoMobileUrl: values.logoMobileUrl || null,
      };
      await apiFetch('/settings/system/header', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      message.success('Đã lưu cài đặt header');
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in e) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardListShell
      icon={<LayoutOutlined />}
      title="Header"
      description="Cấu hình logo desktop/mobile, điều hướng và nút CTA trên thanh đầu trang."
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
          {/* ── Logo ─────────────────────────────────────────────────── */}
          <Card
            style={{ marginBottom: 20, borderRadius: 12, border: '1px solid #e2e8f0' }}
            title={
              <Space>
                <DesktopOutlined style={{ color: '#3b82f6' }} />
                <span>Logo</span>
              </Space>
            }
          >
            <Paragraph type="secondary" style={{ marginBottom: 16, fontSize: 13 }}>
              Dùng 2 logo riêng cho desktop (rộng) và mobile (compact/vuông).
              Nếu để trống, hệ thống dùng logo branding chung.
            </Paragraph>
            <Row gutter={24}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="logoDesktopUrl"
                  label={
                    <Space>
                      <DesktopOutlined />
                      <span>Logo Desktop (ngang)</span>
                    </Space>
                  }
                  extra="PNG/SVG nền trong suốt, tỉ lệ 3:1 đến 5:1. VD: 200×52px"
                >
                  <Input placeholder="https://..." allowClear />
                </Form.Item>
                <LogoPreview url={desktopLogo} label="Xem trước logo desktop" />
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="logoMobileUrl"
                  label={
                    <Space>
                      <MobileOutlined />
                      <span>Logo Mobile (compact/icon)</span>
                    </Space>
                  }
                  extra="PNG/SVG vuông hoặc gần vuông. VD: 48×48px"
                >
                  <Input placeholder="https://..." allowClear />
                </Form.Item>
                <LogoPreview url={mobileLogo} label="Xem trước logo mobile" />
              </Col>
            </Row>
          </Card>

          {/* ── CTA Button ───────────────────────────────────────────── */}
          <Card
            style={{ marginBottom: 20, borderRadius: 12, border: '1px solid #e2e8f0' }}
            title={
              <Space>
                <EyeOutlined style={{ color: '#10b981' }} />
                <span>Nút CTA (Call-to-Action)</span>
              </Space>
            }
          >
            <Row gutter={24}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="ctaLabel"
                  label="Nhãn nút"
                  rules={[{ max: 40, message: 'Tối đa 40 ký tự' }]}
                >
                  <Input placeholder="Bắt đầu học" maxLength={40} showCount />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="ctaHref"
                  label="Đường dẫn"
                  rules={[{ max: 200, message: 'Quá dài' }]}
                >
                  <Input placeholder="/learn hoặc https://..." />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          {/* ── Display options ──────────────────────────────────────── */}
          <Card
            style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}
            title="Tuỳ chọn hiển thị"
          >
            <Row gutter={[24, 8]}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="stickyOnScroll"
                  label="Dính đầu trang khi cuộn"
                  valuePropName="checked"
                  style={{ marginBottom: 0 }}
                >
                  <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                </Form.Item>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Header giữ nguyên trên đầu màn hình khi người dùng cuộn xuống.
                </Text>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="transparentTop"
                  label="Trong suốt ở đầu trang"
                  valuePropName="checked"
                  style={{ marginBottom: 0 }}
                >
                  <Switch checkedChildren="Bật" unCheckedChildren="Tắt" />
                </Form.Item>
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Header trong suốt khi user chưa cuộn (dùng cho hero section tràn màn hình).
                </Text>
              </Col>
              <Col xs={24}><Divider style={{ margin: '12px 0' }} /></Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="showSearch"
                  label="Hiện nút tìm kiếm"
                  valuePropName="checked"
                  style={{ marginBottom: 0 }}
                >
                  <Switch checkedChildren="Hiện" unCheckedChildren="Ẩn" />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="showLanguage"
                  label="Hiện chọn ngôn ngữ"
                  valuePropName="checked"
                  style={{ marginBottom: 0 }}
                >
                  <Switch checkedChildren="Hiện" unCheckedChildren="Ẩn" />
                </Form.Item>
              </Col>
            </Row>
          </Card>
        </Form>
      </Spin>
    </DashboardListShell>
  );
}
