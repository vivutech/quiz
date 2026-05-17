'use client';

import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  BulbOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  ColorPicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Space,
  Spin,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { Color } from 'antd/es/color-picker';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

// ─── Types ─────────────────────────────────────────────────────────────────

type ExamTheme = {
  id: string;
  key: string;
  label: string;
  description?: string | null;
  gradient: string;
  accentColor: string;
  previewColor: string;
  bgImageUrl?: string | null;
  bgImageOpacity?: number;
  isBuiltIn: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
};

type ThemeFormValues = {
  key: string;
  label: string;
  description?: string;
  gradient: string;
  accentColor: string | Color;
  previewColor: string | Color;
  bgImageUrl?: string;
  bgImageOpacity?: number;
  sortOrder?: number;
  isActive: boolean;
};

const GRADIENT_EXAMPLES = [
  'linear-gradient(145deg,#0c4a6e 0%,#0369a1 55%,#0284c7 100%)',
  'linear-gradient(145deg,#7c2d12 0%,#c2410c 55%,#ea580c 100%)',
  'linear-gradient(145deg,#4c1d95 0%,#6d28d9 55%,#7c3aed 100%)',
];

function colorToHex(value: string | Color | undefined, fallback: string): string {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  try {
    return value.toHexString();
  } catch {
    return fallback;
  }
}

// ─── Page ──────────────────────────────────────────────────────────────────

export default function ExamThemesPage() {
  const { message, modal } = App.useApp();
  const [themes, setThemes] = useState<ExamTheme[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ExamTheme | null>(null);
  const [reordering, setReordering] = useState(false);
  const [form] = Form.useForm<ThemeFormValues>();
  const gradientLive = Form.useWatch('gradient', form);
  const accentLive = Form.useWatch('accentColor', form);
  const previewLive = Form.useWatch('previewColor', form);
  const labelLive = Form.useWatch('label', form);
  const bgImageUrlLive = Form.useWatch('bgImageUrl', form);
  const bgImageOpacityLive = Form.useWatch('bgImageOpacity', form);

  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);
  const canDelete = hasPerms(['settings:delete']);

  const sortedThemes = useMemo(
    () => [...themes].sort((a, b) => a.sortOrder - b.sortOrder),
    [themes],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ExamTheme[]>('/exam-themes');
      setThemes(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được danh sách theme');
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
        key: editing.key,
        label: editing.label,
        description: editing.description ?? '',
        gradient: editing.gradient,
        accentColor: editing.accentColor,
        previewColor: editing.previewColor,
        bgImageUrl: editing.bgImageUrl ?? '',
        bgImageOpacity: editing.bgImageOpacity ?? 0.3,
        sortOrder: editing.sortOrder,
        isActive: editing.isActive,
      });
    } else {
      form.resetFields();
      form.setFieldsValue({
        key: '',
        label: '',
        description: '',
        gradient: 'linear-gradient(145deg,#0c4a6e 0%,#0369a1 55%,#0284c7 100%)',
        accentColor: '#0284c7',
        previewColor: '#0369a1',
        bgImageUrl: '',
        bgImageOpacity: 0.3,
        sortOrder: themes.length,
        isActive: true,
      });
    }
  }, [open, editing, form, themes.length]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (t: ExamTheme) => {
    setEditing(t);
    setOpen(true);
  };

  const onSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload = {
        label: values.label,
        description: values.description ?? '',
        gradient: values.gradient,
        accentColor: colorToHex(values.accentColor, '#0284c7'),
        previewColor: colorToHex(values.previewColor, '#0369a1'),
        bgImageUrl: values.bgImageUrl?.trim() || null,
        bgImageOpacity: typeof values.bgImageOpacity === 'number' ? values.bgImageOpacity : 0.3,
        sortOrder: values.sortOrder ?? 0,
        isActive: !!values.isActive,
      };
      if (editing) {
        await apiFetch(`/exam-themes/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        message.success('Đã cập nhật theme');
      } else {
        await apiFetch('/exam-themes', {
          method: 'POST',
          body: JSON.stringify({ ...payload, key: values.key.trim() }),
        });
        message.success('Đã tạo theme mới');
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

  const onDelete = (t: ExamTheme) => {
    if (t.isBuiltIn) {
      message.warning('Theme built-in không thể xoá. Bạn có thể tắt thay vì xoá.');
      return;
    }
    modal.confirm({
      title: 'Xoá theme?',
      content: `Xoá theme "${t.label}". Thao tác không thể hoàn tác.`,
      okText: 'Xoá',
      okType: 'danger',
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await apiFetch(`/exam-themes/${t.id}`, { method: 'DELETE' });
          message.success('Đã xoá theme');
          load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Xoá thất bại');
        }
      },
    });
  };

  const onToggleActive = async (t: ExamTheme, next: boolean) => {
    try {
      await apiFetch(`/exam-themes/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: next }),
      });
      message.success(next ? 'Đã bật theme' : 'Đã tắt theme');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Cập nhật thất bại');
    }
  };

  const moveTheme = async (t: ExamTheme, direction: -1 | 1) => {
    const idx = sortedThemes.findIndex((x) => x.id === t.id);
    if (idx < 0) return;
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= sortedThemes.length) return;
    const next = [...sortedThemes];
    const tmp = next[idx];
    next[idx] = next[newIdx];
    next[newIdx] = tmp;
    setReordering(true);
    try {
      await apiFetch('/exam-themes/reorder', {
        method: 'POST',
        body: JSON.stringify({ ids: next.map((x) => x.id) }),
      });
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Sắp xếp thất bại');
    } finally {
      setReordering(false);
    }
  };

  // Live preview values for modal
  const previewGradient =
    gradientLive || 'linear-gradient(145deg,#0c4a6e 0%,#0369a1 55%,#0284c7 100%)';

  return (
    <DashboardListShell
      icon={<BulbOutlined />}
      title="Giao diện làm bài"
      description="Quản lý các theme (gradient, màu accent) cho trang làm bài. Theme built-in không thể xoá nhưng có thể tắt."
      wrapTableCard={false}
      headerExtra={
        <Space wrap>
          <Button icon={<ReloadOutlined />} onClick={() => load()}>
            Làm mới
          </Button>
          {canWrite && (
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
              Tạo theme mới
            </Button>
          )}
        </Space>
      }
    >
      <Spin spinning={loading}>
        {!loading && sortedThemes.length === 0 ? (
        <Card variant="borderless" style={{ borderRadius: 12 }}>
          <Empty description="Chưa có theme — nhấn Tạo theme mới." />
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {sortedThemes.map((t, idx) => (
            <Col key={t.id} xs={24} sm={12} md={8} xl={6}>
              <Card
                variant="borderless"
                style={{
                  borderRadius: 14,
                  overflow: 'hidden',
                  border: '1px solid rgba(0,0,0,0.06)',
                  boxShadow: '0 4px 16px rgba(0,0,0,0.06)',
                }}
                styles={{ body: { padding: 0 } }}
              >
                {/* Gradient header — gradient base + bg image overlay nếu có */}
                <div
                  style={{
                    height: 120,
                    background: t.gradient,
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  {t.bgImageUrl ? (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        backgroundImage: `url("${t.bgImageUrl}")`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        opacity:
                          typeof t.bgImageOpacity === 'number' ? t.bgImageOpacity : 0.3,
                        pointerEvents: 'none',
                      }}
                    />
                  ) : null}
                  <div
                    style={{
                      position: 'relative',
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 16,
                    }}
                  >
                    <Typography.Title
                      level={4}
                      style={{
                        color: '#fff',
                        margin: 0,
                        textShadow: '0 2px 8px rgba(0,0,0,0.55)',
                        textAlign: 'center',
                        fontWeight: 700,
                      }}
                    >
                      {t.label}
                    </Typography.Title>
                  </div>
                  <span
                    style={{
                      position: 'absolute',
                      top: 10,
                      left: 10,
                      zIndex: 2,
                    }}
                  >
                    {t.isBuiltIn ? (
                      <Tag color="blue" style={{ margin: 0 }}>
                        Built-in
                      </Tag>
                    ) : (
                      <Tag color="purple" style={{ margin: 0 }}>
                        Custom
                      </Tag>
                    )}
                  </span>
                  {t.bgImageUrl ? (
                    <Tooltip title={`Ảnh nền · opacity ${(t.bgImageOpacity ?? 0.3).toFixed(2)}`}>
                      <span
                        style={{
                          position: 'absolute',
                          top: 10,
                          right: 10,
                          zIndex: 2,
                          background: 'rgba(0,0,0,0.5)',
                          color: '#fff',
                          fontSize: 11,
                          padding: '2px 8px',
                          borderRadius: 999,
                          backdropFilter: 'blur(4px)',
                        }}
                      >
                        🖼 BG
                      </span>
                    </Tooltip>
                  ) : null}
                </div>

                {/* Body */}
                <div style={{ padding: 14 }}>
                  <Typography.Paragraph
                    type="secondary"
                    style={{ fontSize: 12, margin: 0, minHeight: 36 }}
                    ellipsis={{ rows: 2 }}
                  >
                    {t.description || <em>(chưa có mô tả)</em>}
                  </Typography.Paragraph>

                  <div style={{ display: 'flex', gap: 8, marginTop: 8, alignItems: 'center' }}>
                    <Tooltip title={`Accent ${t.accentColor}`}>
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 4,
                          background: t.accentColor,
                          border: '1px solid rgba(0,0,0,0.1)',
                        }}
                      />
                    </Tooltip>
                    <Tooltip title={`Preview ${t.previewColor}`}>
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 4,
                          background: t.previewColor,
                          border: '1px solid rgba(0,0,0,0.1)',
                        }}
                      />
                    </Tooltip>
                    <Typography.Text type="secondary" style={{ fontSize: 11, marginLeft: 'auto' }}>
                      <code>{t.key}</code>
                    </Typography.Text>
                  </div>

                  <div
                    style={{
                      marginTop: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <Space size={4}>
                      <Tooltip title="Bật / tắt theme">
                        <Switch
                          size="small"
                          checked={t.isActive}
                          disabled={!canWrite}
                          onChange={(v) => onToggleActive(t, v)}
                        />
                      </Tooltip>
                      <Typography.Text style={{ fontSize: 11 }} type="secondary">
                        {t.isActive ? 'Bật' : 'Tắt'}
                      </Typography.Text>
                    </Space>

                    <Space size={2}>
                      <Tooltip title="Đưa lên trên">
                        <Button
                          size="small"
                          type="text"
                          icon={<ArrowUpOutlined />}
                          disabled={!canWrite || idx === 0 || reordering}
                          onClick={() => moveTheme(t, -1)}
                        />
                      </Tooltip>
                      <Tooltip title="Đưa xuống dưới">
                        <Button
                          size="small"
                          type="text"
                          icon={<ArrowDownOutlined />}
                          disabled={!canWrite || idx === sortedThemes.length - 1 || reordering}
                          onClick={() => moveTheme(t, 1)}
                        />
                      </Tooltip>
                      <Tooltip title="Sửa theme">
                        <Button
                          size="small"
                          type="text"
                          icon={<EditOutlined />}
                          disabled={!canWrite}
                          onClick={() => openEdit(t)}
                        />
                      </Tooltip>
                      <Tooltip
                        title={
                          t.isBuiltIn
                            ? 'Built-in theme — không thể xoá, chỉ disable được'
                            : 'Xoá theme'
                        }
                      >
                        <Button
                          size="small"
                          type="text"
                          danger
                          icon={<DeleteOutlined />}
                          disabled={!canDelete || t.isBuiltIn}
                          onClick={() => onDelete(t)}
                        />
                      </Tooltip>
                    </Space>
                  </div>
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      )}
      </Spin>

      <Modal
        title={editing ? `Sửa theme: ${editing.label}` : 'Tạo theme mới'}
        open={open}
        onCancel={() => {
          setOpen(false);
          setEditing(null);
        }}
        onOk={onSave}
        okText={editing ? 'Lưu thay đổi' : 'Tạo theme'}
        cancelText="Huỷ"
        confirmLoading={saving}
        destroyOnHidden
        forceRender
        width={760}
      >
        {/* Live preview — gradient base + bg image overlay với opacity */}
        <div
          style={{
            height: 140,
            borderRadius: 12,
            background: previewGradient,
            position: 'relative',
            overflow: 'hidden',
            marginBottom: 16,
            boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
          }}
        >
          {bgImageUrlLive ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundImage: `url("${bgImageUrlLive}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                opacity:
                  typeof bgImageOpacityLive === 'number' ? bgImageOpacityLive : 0.3,
                pointerEvents: 'none',
              }}
            />
          ) : null}
          <div
            style={{
              position: 'relative',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
          >
            <Typography.Title
              level={4}
              style={{
                color: '#fff',
                margin: 0,
                textShadow: '0 2px 8px rgba(0,0,0,0.55)',
                textAlign: 'center',
                fontWeight: 700,
              }}
            >
              {labelLive || 'Xem trước theme'}
            </Typography.Title>
          </div>
        </div>

        <Form form={form} layout="vertical">
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item
                name="key"
                label="Key (định danh)"
                rules={[
                  { required: true, message: 'Nhập key' },
                  {
                    pattern: /^[a-z0-9_-]+$/,
                    message: 'Chỉ dùng chữ thường, số, gạch ngang/gạch dưới',
                  },
                ]}
                extra={
                  editing
                    ? 'Key không thể đổi sau khi tạo'
                    : 'VD: ocean, sunset, my-custom-theme'
                }
              >
                <Input placeholder="my-theme" disabled={!!editing} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="label"
                label="Tên hiển thị"
                rules={[{ required: true, message: 'Nhập tên hiển thị' }]}
              >
                <Input placeholder="Ocean" />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item name="description" label="Mô tả">
                <Input.TextArea rows={2} placeholder="Mô tả ngắn về theme này" />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item
                name="gradient"
                label="Gradient (CSS)"
                rules={[{ required: true, message: 'Nhập gradient' }]}
                extra={
                  <span style={{ fontSize: 12 }}>
                    VD: <code>{GRADIENT_EXAMPLES[0]}</code>
                  </span>
                }
              >
                <Input.TextArea
                  rows={3}
                  style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12 }}
                  placeholder="linear-gradient(145deg,#0c4a6e 0%,#0369a1 55%,#0284c7 100%)"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={16}>
              <Form.Item
                name="bgImageUrl"
                label="Ảnh nền (tuỳ chọn)"
                extra="URL ảnh đè lên gradient. Để trống = chỉ hiển thị gradient."
                rules={[
                  {
                    validator: async (_r, v) => {
                      if (!v) return;
                      const ok =
                        /^https?:\/\//i.test(String(v)) || String(v).startsWith('/');
                      if (!ok) throw new Error('URL phải bắt đầu bằng http(s):// hoặc /');
                    },
                  },
                ]}
              >
                <Input
                  placeholder="https://cdn.example.com/exam-bg.jpg"
                  allowClear
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="bgImageOpacity"
                label="Độ mờ ảnh nền"
                extra="0 = ẩn, 1 = đè full. Khuyên dùng 0.2–0.5 để giữ độ tương phản chữ."
              >
                <InputNumber
                  style={{ width: '100%' }}
                  min={0}
                  max={1}
                  step={0.05}
                  disabled={!bgImageUrlLive}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="accentColor"
                label="Accent color"
                rules={[{ required: true, message: 'Chọn màu accent' }]}
                getValueFromEvent={(c: Color) => c.toHexString()}
                normalize={(v) =>
                  typeof v === 'string' ? v : (v as Color)?.toHexString?.() ?? '#0284c7'
                }
                extra={
                  <span
                    style={{
                      display: 'inline-block',
                      width: '100%',
                      height: 6,
                      borderRadius: 3,
                      background: colorToHex(accentLive, '#0284c7'),
                      marginTop: 4,
                    }}
                  />
                }
              >
                <ColorPicker showText format="hex" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="previewColor"
                label="Preview color"
                rules={[{ required: true, message: 'Chọn màu preview' }]}
                getValueFromEvent={(c: Color) => c.toHexString()}
                normalize={(v) =>
                  typeof v === 'string' ? v : (v as Color)?.toHexString?.() ?? '#0369a1'
                }
                extra={
                  <span
                    style={{
                      display: 'inline-block',
                      width: '100%',
                      height: 6,
                      borderRadius: 3,
                      background: colorToHex(previewLive, '#0369a1'),
                      marginTop: 4,
                    }}
                  />
                }
              >
                <ColorPicker showText format="hex" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="sortOrder" label="Thứ tự sắp xếp">
                <InputNumber style={{ width: '100%' }} min={0} />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item name="isActive" label="Kích hoạt" valuePropName="checked">
                <Switch />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>
    </DashboardListShell>
  );
}
