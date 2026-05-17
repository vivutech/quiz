'use client';

import {
  DeleteOutlined,
  EditOutlined,
  GlobalOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Input,
  Modal,
  Row,
  Space,
  Spin,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

// ─── Types ─────────────────────────────────────────────────────────────────

type SeoDefaults = {
  defaultTitle?: string;
  titleTemplate?: string;
  defaultDescription?: string;
  defaultOgImage?: string;
  robots?: string;
  googleAnalyticsId?: string;
  jsonLdOrganization?: string;
};

type SeoOverride = {
  id: string;
  pathPattern: string;
  title?: string | null;
  description?: string | null;
  ogImage?: string | null;
  robots?: string | null;
  jsonLd?: string | null;
  customHead?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
};

type OverrideFormValues = {
  pathPattern: string;
  title?: string;
  description?: string;
  ogImage?: string;
  robots?: string;
  jsonLd?: string;
  customHead?: string;
  isActive: boolean;
};

// ─── Helpers ───────────────────────────────────────────────────────────────

function isValidJsonOrEmpty(value: string | undefined | null): boolean {
  if (!value || !value.trim()) return true;
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

// ─── Defaults tab ──────────────────────────────────────────────────────────

function SeoDefaultsTab({ canWrite }: { canWrite: boolean }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<SeoDefaults>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<SeoDefaults>('/settings/system/seo');
      form.setFieldsValue({
        defaultTitle: data.defaultTitle ?? '',
        titleTemplate: data.titleTemplate ?? '%page% | %site%',
        defaultDescription: data.defaultDescription ?? '',
        defaultOgImage: data.defaultOgImage ?? '',
        robots: data.robots ?? 'index,follow',
        googleAnalyticsId: data.googleAnalyticsId ?? '',
        jsonLdOrganization:
          typeof data.jsonLdOrganization === 'string'
            ? data.jsonLdOrganization
            : data.jsonLdOrganization
              ? JSON.stringify(data.jsonLdOrganization, null, 2)
              : '',
      });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được SEO');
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
      if (!isValidJsonOrEmpty(values.jsonLdOrganization)) {
        message.error('JSON-LD Organization không phải JSON hợp lệ');
        return;
      }
      setSaving(true);
      await apiFetch('/settings/system/seo', {
        method: 'PATCH',
        body: JSON.stringify(values),
      });
      message.success('Đã lưu SEO mặc định');
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  return (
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
            <Form.Item name="defaultTitle" label="Tiêu đề mặc định">
              <Input placeholder="sQUIZ — Nền tảng luyện thi" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="titleTemplate"
              label="Title template"
              extra={
                <span style={{ fontSize: 12 }}>
                  Dùng <code>%page%</code> cho tiêu đề trang, <code>%site%</code> cho tên website.
                </span>
              }
            >
              <Input placeholder="%page% | %site%" />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <Form.Item name="defaultDescription" label="Mô tả mặc định">
              <Input.TextArea rows={3} placeholder="Mô tả ngắn cho website (tối đa 160 ký tự)" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="defaultOgImage" label="Open Graph image (URL)">
              <Input placeholder="https://cdn.example.com/og-default.png" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item
              name="robots"
              label="Robots"
              extra="VD: index,follow hoặc noindex,nofollow"
            >
              <Input placeholder="index,follow" />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item name="googleAnalyticsId" label="Google Analytics ID">
              <Input placeholder="G-XXXXXXXXXX" />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <Form.Item
              name="jsonLdOrganization"
              label="JSON-LD Organization"
              extra="Dán JSON-LD schema cho Organization (để trống nếu không dùng). Phải là JSON hợp lệ."
            >
              <Input.TextArea
                rows={6}
                style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
                placeholder={`{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "sQUIZ"\n}`}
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
        </Space>
      </Form>
    </Card>
    </Spin>
  );
}

// ─── Overrides tab ─────────────────────────────────────────────────────────

function SeoOverridesTab({
  canWrite,
  canDelete,
}: {
  canWrite: boolean;
  canDelete: boolean;
}) {
  const { message, modal } = App.useApp();
  const [rows, setRows] = useState<SeoOverride[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<SeoOverride | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<OverrideFormValues>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<SeoOverride[]>('/seo-overrides');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được override');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.resetFields();
      form.setFieldsValue({
        pathPattern: editing.pathPattern,
        title: editing.title ?? '',
        description: editing.description ?? '',
        ogImage: editing.ogImage ?? '',
        robots: editing.robots ?? '',
        jsonLd:
          typeof editing.jsonLd === 'string'
            ? editing.jsonLd
            : editing.jsonLd
              ? JSON.stringify(editing.jsonLd, null, 2)
              : '',
        customHead: editing.customHead ?? '',
        isActive: editing.isActive,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({ isActive: true });
    }
  }, [open, editing, form]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (r: SeoOverride) => {
    setEditing(r);
    setOpen(true);
  };

  const onSave = async () => {
    try {
      const values = await form.validateFields();
      if (!isValidJsonOrEmpty(values.jsonLd)) {
        message.error('JSON-LD không phải JSON hợp lệ');
        return;
      }
      setSaving(true);
      const payload = {
        pathPattern: values.pathPattern,
        title: values.title ?? '',
        description: values.description ?? '',
        ogImage: values.ogImage ?? '',
        robots: values.robots ?? '',
        jsonLd: values.jsonLd ?? '',
        customHead: values.customHead ?? '',
        isActive: !!values.isActive,
      };
      if (editing) {
        await apiFetch(`/seo-overrides/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        message.success('Đã cập nhật override');
      } else {
        await apiFetch('/seo-overrides', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        message.success('Đã tạo override');
      }
      setOpen(false);
      setEditing(null);
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  const onDelete = (r: SeoOverride) => {
    modal.confirm({
      title: 'Xoá override?',
      content: `Xoá SEO override cho "${r.pathPattern}". Thao tác không thể hoàn tác.`,
      okText: 'Xoá',
      okType: 'danger',
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await apiFetch(`/seo-overrides/${r.id}`, { method: 'DELETE' });
          message.success('Đã xoá');
          load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Xoá thất bại');
        }
      },
    });
  };

  return (
    <>
      <Space style={{ marginBottom: 12 }}>
        <Button icon={<ReloadOutlined />} onClick={() => load()}>
          Làm mới
        </Button>
        {canWrite && (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            Tạo override
          </Button>
        )}
      </Space>

      <Card
        variant="borderless"
        style={{
          borderRadius: 12,
          border: '1px solid rgba(0,0,0,0.06)',
          boxShadow: '0 2px 12px rgba(0,0,0,0.04)',
          overflow: 'hidden',
        }}
        styles={{ body: { padding: 0 } }}
      >
        <Table<SeoOverride>
          rowKey="id"
          loading={loading}
          dataSource={rows}
          size="middle"
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Chưa có override — nhấn Tạo override để bắt đầu."
              />
            ),
          }}
          columns={[
            {
              title: 'Path pattern',
              dataIndex: 'pathPattern',
              render: (v: string) => <code style={{ fontSize: 12 }}>{v}</code>,
            },
            {
              title: 'Tiêu đề',
              dataIndex: 'title',
              ellipsis: true,
              render: (v: string | null) => v || <Typography.Text type="secondary">—</Typography.Text>,
            },
            {
              title: 'Mô tả',
              dataIndex: 'description',
              ellipsis: true,
              render: (v: string | null) => (
                <Tooltip title={v || ''}>
                  <span>{v ? (v.length > 60 ? v.slice(0, 60) + '…' : v) : '—'}</span>
                </Tooltip>
              ),
            },
            {
              title: 'Robots',
              dataIndex: 'robots',
              width: 140,
              render: (v: string | null) => v || <Typography.Text type="secondary">—</Typography.Text>,
            },
            {
              title: 'Hoạt động',
              dataIndex: 'isActive',
              width: 110,
              align: 'center',
              render: (v: boolean) =>
                v ? <Tag color="success">Bật</Tag> : <Tag>Tắt</Tag>,
            },
            {
              title: 'Thao tác',
              key: 'actions',
              width: 140,
              fixed: 'right',
              render: (_, r) => (
                <DashboardActionBar
                  items={[
                    ...(canWrite
                      ? [
                          {
                            key: 'edit',
                            tooltip: 'Sửa override',
                            icon: <EditOutlined style={{ fontSize: 15 }} />,
                            onClick: () => openEdit(r),
                            tone: 'violet' as const,
                          },
                        ]
                      : []),
                    ...(canDelete
                      ? [
                          {
                            key: 'delete',
                            tooltip: 'Xoá override',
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
      </Card>

      <Modal
        title={editing ? 'Sửa SEO override' : 'Tạo SEO override'}
        open={open}
        onCancel={() => {
          setOpen(false);
          setEditing(null);
        }}
        onOk={onSave}
        confirmLoading={saving}
        okText={editing ? 'Lưu thay đổi' : 'Tạo'}
        cancelText="Huỷ"
        destroyOnHidden
        forceRender
        width={720}
      >
        <Form form={form} layout="vertical">
          <Form.Item
            name="pathPattern"
            label="Path pattern"
            rules={[{ required: true, message: 'Nhập path pattern' }]}
            extra="VD: /exams/* hoặc /exams/abc-123 — hỗ trợ wildcard *"
          >
            <Input placeholder="/exams/*" />
          </Form.Item>
          <Form.Item name="title" label="Tiêu đề">
            <Input placeholder="Đề thi luyện tập" />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={3} placeholder="Mô tả ngắn (tối đa 160 ký tự)" />
          </Form.Item>
          <Form.Item name="ogImage" label="OG Image (URL)">
            <Input placeholder="https://cdn.example.com/og.png" />
          </Form.Item>
          <Form.Item name="robots" label="Robots" extra="VD: noindex,nofollow">
            <Input placeholder="index,follow" />
          </Form.Item>
          <Form.Item
            name="jsonLd"
            label="JSON-LD"
            extra="Schema JSON-LD cho path này. Phải là JSON hợp lệ."
          >
            <Input.TextArea
              rows={5}
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
              placeholder='{"@context":"https://schema.org",...}'
            />
          </Form.Item>
          <Form.Item
            name="customHead"
            label="Custom <head>"
            extra="HTML thô chèn vào <head> cho path này (tag meta, link, script…)."
          >
            <Input.TextArea
              rows={4}
              style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
              placeholder='<meta name="custom" content="value" />'
            />
          </Form.Item>
          <Form.Item name="isActive" label="Kích hoạt" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────

export default function SeoSettingsPage() {
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);
  const canDelete = hasPerms(['settings:delete']);

  return (
    <DashboardListShell
      icon={<GlobalOutlined />}
      title="SEO & Metadata"
      description="Cấu hình SEO mặc định cho website và override metadata theo từng đường dẫn."
      wrapTableCard={false}
    >
      <Tabs
        defaultActiveKey="defaults"
        items={[
          {
            key: 'defaults',
            label: 'Mặc định',
            children: <SeoDefaultsTab canWrite={canWrite} />,
          },
          {
            key: 'overrides',
            label: 'Override theo trang',
            children: <SeoOverridesTab canWrite={canWrite} canDelete={canDelete} />,
          },
        ]}
      />
    </DashboardListShell>
  );
}
