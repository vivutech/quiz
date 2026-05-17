'use client';

import {
  DeleteOutlined,
  FacebookOutlined,
  PlusOutlined,
  SaveOutlined,
  YoutubeOutlined,
  LayoutOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Space,
  Spin,
  Switch,
  Tooltip,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

const { Text, Paragraph } = Typography;

type FooterLink = { label: string; href: string };
type FooterColumn = { title: string; links: FooterLink[] };
type SocialLink = { platform: string; url: string };

type FooterSettings = {
  copyrightText?: string;
  showNewsletter?: boolean;
  columns?: FooterColumn[];
  socials?: SocialLink[];
};

const SOCIAL_PLATFORMS = [
  { key: 'facebook', label: 'Facebook', icon: <FacebookOutlined />, placeholder: 'https://facebook.com/...' },
  { key: 'youtube', label: 'YouTube', icon: <YoutubeOutlined />, placeholder: 'https://youtube.com/...' },
  { key: 'zalo', label: 'Zalo', icon: null, placeholder: 'https://zalo.me/...' },
  { key: 'tiktok', label: 'TikTok', icon: null, placeholder: 'https://tiktok.com/@...' },
  { key: 'instagram', label: 'Instagram', icon: null, placeholder: 'https://instagram.com/...' },
];

export default function FooterSettingsPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<FooterSettings>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<FooterSettings>('/settings/system/footer');
      form.setFieldsValue({
        copyrightText: data.copyrightText ?? '© 2026 sQUIZ SFB. All rights reserved.',
        showNewsletter: data.showNewsletter ?? false,
        columns: data.columns?.length
          ? data.columns
          : [
              {
                title: 'Sản phẩm',
                links: [{ label: 'Ôn luyện', href: '/learn' }],
              },
            ],
        socials: data.socials?.length
          ? data.socials
          : SOCIAL_PLATFORMS.map((p) => ({ platform: p.key, url: '' })),
      });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được cài đặt footer');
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
      await apiFetch('/settings/system/footer', {
        method: 'PATCH',
        body: JSON.stringify(values),
      });
      message.success('Đã lưu cài đặt footer');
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
      title="Footer"
      description="Cấu hình bản quyền, cột liên kết và mạng xã hội ở cuối trang."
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
          {/* ── Copyright ────────────────────────────────────────────── */}
          <Card
            style={{ marginBottom: 20, borderRadius: 12, border: '1px solid #e2e8f0' }}
            title="Thông tin bản quyền"
          >
            <Row gutter={24}>
              <Col xs={24} md={16}>
                <Form.Item
                  name="copyrightText"
                  label="Dòng bản quyền"
                  rules={[{ max: 200, message: 'Tối đa 200 ký tự' }]}
                >
                  <Input
                    placeholder="© 2026 Tên công ty. All rights reserved."
                    maxLength={200}
                    showCount
                  />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item
                  name="showNewsletter"
                  label="Hiện form đăng ký newsletter"
                  valuePropName="checked"
                >
                  <Switch checkedChildren="Hiện" unCheckedChildren="Ẩn" />
                </Form.Item>
              </Col>
            </Row>
          </Card>

          {/* ── Cột liên kết ─────────────────────────────────────────── */}
          <Card
            style={{ marginBottom: 20, borderRadius: 12, border: '1px solid #e2e8f0' }}
            title={
              <Space>
                <span>Cột liên kết</span>
                <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
                  (tối đa 4 cột)
                </Text>
              </Space>
            }
          >
            <Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 16 }}>
              Mỗi cột có tiêu đề và danh sách liên kết. Kéo thả để sắp xếp thứ tự.
            </Paragraph>

            <Form.List name="columns">
              {(colFields, { add: addCol, remove: removeCol }) => (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {colFields.map((colField, colIdx) => (
                    <Card
                      key={colField.key}
                      size="small"
                      style={{ background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0' }}
                      title={
                        <Space>
                          <span style={{ color: '#64748b', fontSize: 13 }}>
                            Cột {colIdx + 1}
                          </span>
                        </Space>
                      }
                      extra={
                        colFields.length > 1 && canWrite && (
                          <Button
                            size="small"
                            danger
                            type="text"
                            icon={<DeleteOutlined />}
                            onClick={() => removeCol(colField.name)}
                          />
                        )
                      }
                    >
                      <Form.Item
                        name={[colField.name, 'title']}
                        label="Tiêu đề cột"
                        rules={[
                          { required: true, message: 'Nhập tiêu đề cột' },
                          { max: 60 },
                        ]}
                        style={{ marginBottom: 12 }}
                      >
                        <Input placeholder="VD: Sản phẩm" maxLength={60} />
                      </Form.Item>

                      <Form.List name={[colField.name, 'links']}>
                        {(linkFields, { add: addLink, remove: removeLink }) => (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {linkFields.map((linkField) => (
                              <Row key={linkField.key} gutter={8} align="middle">
                                <Col flex="1">
                                  <Form.Item
                                    name={[linkField.name, 'label']}
                                    noStyle
                                    rules={[{ required: true, message: 'Nhập nhãn' }]}
                                  >
                                    <Input placeholder="Nhãn liên kết" />
                                  </Form.Item>
                                </Col>
                                <Col flex="1">
                                  <Form.Item
                                    name={[linkField.name, 'href']}
                                    noStyle
                                    rules={[{ required: true, message: 'Nhập URL' }]}
                                  >
                                    <Input placeholder="/about hoặc https://..." />
                                  </Form.Item>
                                </Col>
                                <Col flex="none">
                                  {canWrite && (
                                    <Button
                                      type="text"
                                      danger
                                      icon={<DeleteOutlined />}
                                      size="small"
                                      onClick={() => removeLink(linkField.name)}
                                    />
                                  )}
                                </Col>
                              </Row>
                            ))}
                            {canWrite && (
                              <Button
                                type="dashed"
                                size="small"
                                icon={<PlusOutlined />}
                                onClick={() => addLink({ label: '', href: '' })}
                                style={{ marginTop: 4 }}
                              >
                                Thêm liên kết
                              </Button>
                            )}
                          </div>
                        )}
                      </Form.List>
                    </Card>
                  ))}

                  {canWrite && colFields.length < 4 && (
                    <Button
                      type="dashed"
                      icon={<PlusOutlined />}
                      onClick={() =>
                        addCol({ title: 'Cột mới', links: [{ label: '', href: '' }] })
                      }
                    >
                      Thêm cột liên kết
                    </Button>
                  )}
                </div>
              )}
            </Form.List>
          </Card>

          {/* ── Mạng xã hội ──────────────────────────────────────────── */}
          <Card
            style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}
            title="Mạng xã hội"
          >
            <Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 16 }}>
              Để trống URL để ẩn icon đó khỏi footer.
            </Paragraph>
            <Form.List name="socials">
              {(fields) => (
                <Row gutter={[16, 8]}>
                  {fields.map((field) => {
                    const platform = form.getFieldValue(['socials', field.name, 'platform']) as string;
                    const meta = SOCIAL_PLATFORMS.find((p) => p.key === platform);
                    return (
                      <Col xs={24} sm={12} md={8} key={field.key}>
                        {/* Hidden field for platform key */}
                        <Form.Item name={[field.name, 'platform']} hidden noStyle>
                          <Input />
                        </Form.Item>
                        <Form.Item
                          name={[field.name, 'url']}
                          label={
                            <Space>
                              {meta?.icon}
                              <span>{meta?.label ?? platform}</span>
                            </Space>
                          }
                        >
                          <Input
                            placeholder={meta?.placeholder ?? 'https://...'}
                            allowClear
                            disabled={!canWrite}
                          />
                        </Form.Item>
                      </Col>
                    );
                  })}
                </Row>
              )}
            </Form.List>
          </Card>
        </Form>
      </Spin>
    </DashboardListShell>
  );
}
