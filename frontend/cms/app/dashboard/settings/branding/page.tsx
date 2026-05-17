'use client';

import {
  BgColorsOutlined,
  CloseOutlined,
  LoadingOutlined,
  SaveOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  ColorPicker,
  Form,
  Input,
  Row,
  Space,
  Spin,
  Tooltip,
  Typography,
} from 'antd';
import type { Color } from 'antd/es/color-picker';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

const MAX_BYTES_LOGO = 2 * 1024 * 1024; // 2MB cho logo
const MAX_BYTES_FAVICON = 256 * 1024; // 256KB cho favicon
const ACCEPT_LOGO = 'image/png,image/jpeg,image/svg+xml,image/webp';
const ACCEPT_FAVICON = 'image/png,image/x-icon,image/vnd.microsoft.icon,image/svg+xml';

/**
 * Inline file uploader cho field URL.
 * Wrap quanh `<Input>` URL hiện có; thêm nút Upload (presign → PUT S3) tự fill URL.
 */
function BrandingFileInput({
  value,
  onChange,
  placeholder,
  pathPrefix,
  accept,
  maxBytes,
  disabled,
}: {
  value?: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  pathPrefix: string; // vd 'branding/logo'
  accept: string;
  maxBytes: number;
  disabled?: boolean;
}) {
  const { message } = App.useApp();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const onPick = async (file: File) => {
    if (!file) return;
    if (file.size > maxBytes) {
      message.error(`File quá lớn (> ${(maxBytes / 1024).toFixed(0)}KB)`);
      return;
    }
    setUploading(true);
    try {
      const safeName = file.name.replace(/[^\w.-]/g, '_');
      const key = `${pathPrefix}/${Date.now()}-${safeName}`;
      const presign = await apiFetch<{ uploadUrl: string; publicUrl?: string; key: string }>(
        `/storage/presign?key=${encodeURIComponent(key)}&contentType=${encodeURIComponent(file.type)}`,
      );
      const put = await fetch(presign.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type },
      });
      if (!put.ok) throw new Error(`Upload ${put.status}`);
      if (!presign.publicUrl) {
        throw new Error('Chưa cấu hình S3_PUBLIC_BASE_URL — không lấy được URL public.');
      }
      onChange?.(presign.publicUrl);
      message.success('Đã upload');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Upload thất bại');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <Space.Compact style={{ width: '100%' }}>
      <Input
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder={placeholder}
        disabled={disabled || uploading}
      />
      {value ? (
        <Tooltip title="Xoá URL">
          <Button
            icon={<CloseOutlined />}
            disabled={disabled || uploading}
            onClick={() => onChange?.('')}
          />
        </Tooltip>
      ) : null}
      <Tooltip title="Tải file lên">
        <Button
          icon={uploading ? <LoadingOutlined /> : <UploadOutlined />}
          loading={uploading}
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          Upload
        </Button>
      </Tooltip>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
        }}
      />
    </Space.Compact>
  );
}

type BrandingSettings = {
  logoUrl?: string;
  logoCompactUrl?: string;
  faviconUrl?: string;
  brandColor?: string;
};

type FormValues = {
  logoUrl?: string;
  logoCompactUrl?: string;
  faviconUrl?: string;
  brandColor?: string | Color;
};

function colorToHex(value: string | Color | undefined, fallback = '#1d8fcf'): string {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  try {
    return value.toHexString();
  } catch {
    return fallback;
  }
}

export default function BrandingSettingsPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<BrandingSettings>({
    logoUrl: '',
    faviconUrl: '',
    brandColor: '#1d8fcf',
  });
  const [siteName, setSiteName] = useState('sQUIZ');
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [branding, general] = await Promise.all([
        apiFetch<BrandingSettings>('/settings/system/branding'),
        apiFetch<{ siteName?: string }>('/settings/system/general').catch(
          () => ({}) as { siteName?: string },
        ),
      ]);
      const values: FormValues = {
        logoUrl: branding.logoUrl ?? '',
        logoCompactUrl: branding.logoCompactUrl ?? '',
        faviconUrl: branding.faviconUrl ?? '',
        brandColor: branding.brandColor ?? '#1d8fcf',
      };
      form.setFieldsValue(values);
      setPreview({
        logoUrl: branding.logoUrl ?? '',
        logoCompactUrl: branding.logoCompactUrl ?? '',
        faviconUrl: branding.faviconUrl ?? '',
        brandColor: branding.brandColor ?? '#1d8fcf',
      });
      if (general?.siteName) setSiteName(general.siteName);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được cài đặt');
    } finally {
      setLoading(false);
    }
  }, [form, message]);

  useEffect(() => {
    load();
  }, [load]);

  const onValuesChange = (_: unknown, all: FormValues) => {
    setPreview({
      logoUrl: all.logoUrl,
      logoCompactUrl: all.logoCompactUrl,
      faviconUrl: all.faviconUrl,
      brandColor: colorToHex(all.brandColor, '#1d8fcf'),
    });
  };

  const onSave = async () => {
    if (!canWrite) {
      message.warning('Bạn cần quyền settings:write để lưu thay đổi.');
      return;
    }
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload: BrandingSettings = {
        logoUrl: values.logoUrl ?? '',
        logoCompactUrl: values.logoCompactUrl ?? '',
        faviconUrl: values.faviconUrl ?? '',
        brandColor: colorToHex(values.brandColor, '#1d8fcf'),
      };
      await apiFetch('/settings/system/branding', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      message.success('Đã lưu cài đặt thương hiệu');
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  const brandHex = preview.brandColor || '#1d8fcf';

  return (
    <DashboardListShell
      icon={<BgColorsOutlined />}
      title="Thương hiệu"
      description="Logo, favicon và màu thương hiệu — áp dụng cho website public và email gửi đi."
      wrapTableCard={false}
    >
      <Spin spinning={loading}>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          {/* Live preview */}
          <Card
            variant="borderless"
            title="Xem trước header"
            style={{
              borderRadius: 12,
              border: '1px solid rgba(0,0,0,0.06)',
              boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
            }}
            styles={{ body: { padding: 0 } }}
          >
            <div
              style={{
                padding: '14px 20px',
                background: '#fff',
                borderBottom: `3px solid ${brandHex}`,
                display: 'flex',
                alignItems: 'center',
                gap: 14,
              }}
            >
              {preview.logoUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={preview.logoUrl}
                  alt="logo"
                  style={{ height: 36, width: 'auto', borderRadius: 6 }}
                />
              ) : (
                <div
                  style={{
                    height: 36,
                    width: 36,
                    borderRadius: 8,
                    background: brandHex,
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                  }}
                >
                  {siteName.charAt(0).toUpperCase()}
                </div>
              )}
              <Typography.Title level={4} style={{ margin: 0 }}>
                {siteName}
              </Typography.Title>
              <span style={{ flex: 1 }} />
              <Button type="primary" style={{ background: brandHex, borderColor: brandHex }}>
                Đăng nhập
              </Button>
            </div>
            <div style={{ padding: '12px 20px', display: 'flex', gap: 16, alignItems: 'center' }}>
              {preview.faviconUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={preview.faviconUrl}
                  alt="favicon"
                  style={{ height: 16, width: 16 }}
                />
              ) : null}
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Brand color: <code>{brandHex}</code>
              </Typography.Text>
            </div>
          </Card>

          {/* Form */}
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
              onValuesChange={onValuesChange}
              disabled={!canWrite}
            >
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="logoUrl"
                    label="Logo (chính)"
                    extra="PNG/SVG/WebP, ≤2MB. Hiển thị trên header chính (tỷ lệ ngang)"
                  >
                    <BrandingFileInput
                      placeholder="https://cdn.example.com/logo.png"
                      pathPrefix="branding/logo"
                      accept={ACCEPT_LOGO}
                      maxBytes={MAX_BYTES_LOGO}
                      disabled={!canWrite}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="logoCompactUrl"
                    label="Logo (compact / vuông)"
                    extra="Dùng cho sidebar thu gọn — tỷ lệ vuông, ≤2MB"
                  >
                    <BrandingFileInput
                      placeholder="https://cdn.example.com/logo-compact.png"
                      pathPrefix="branding/logo-compact"
                      accept={ACCEPT_LOGO}
                      maxBytes={MAX_BYTES_LOGO}
                      disabled={!canWrite}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="faviconUrl"
                    label="Favicon"
                    extra="ICO/PNG/SVG, ≤256KB. Hiển thị trên tab trình duyệt"
                  >
                    <BrandingFileInput
                      placeholder="https://cdn.example.com/favicon.ico"
                      pathPrefix="branding/favicon"
                      accept={ACCEPT_FAVICON}
                      maxBytes={MAX_BYTES_FAVICON}
                      disabled={!canWrite}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    name="brandColor"
                    label="Màu thương hiệu (hex)"
                    extra="Màu chính dùng cho nút primary, link, accent"
                    getValueFromEvent={(c: Color) => c.toHexString()}
                    normalize={(v) => (typeof v === 'string' ? v : (v as Color)?.toHexString?.() ?? '#1d8fcf')}
                  >
                    <ColorPicker showText format="hex" />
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
