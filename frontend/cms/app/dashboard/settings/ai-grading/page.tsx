'use client';

import {
  ApiOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  KeyOutlined,
  RobotOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

// ─── Types ────────────────────────────────────────────────────────────────────

type ProviderKey = 'anthropic' | 'openai' | 'google' | 'gemma';

interface ProviderCfg {
  apiKey: string;
  model: string;
  baseUrl?: string;
}

interface AiConfig {
  defaultProvider: ProviderKey;
  providers: Partial<Record<ProviderKey, ProviderCfg>>;
}

type FormValues = {
  defaultProvider: ProviderKey;
  [key: string]: string | ProviderKey | undefined;
};

// ─── Provider metadata ────────────────────────────────────────────────────────

const PROVIDERS: Array<{
  key: ProviderKey;
  label: string;
  color: string;
  defaultModel: string;
  models: Array<{ label: string; value: string }>;
  hasBaseUrl?: boolean;
  apiKeyPlaceholder: string;
  docsUrl: string;
}> = [
  {
    key: 'anthropic',
    label: 'Claude (Anthropic)',
    color: '#d4763b',
    defaultModel: 'claude-3-5-sonnet-20241022',
    apiKeyPlaceholder: 'sk-ant-api03-...',
    docsUrl: 'https://console.anthropic.com/settings/keys',
    models: [
      { label: 'claude-3-5-sonnet-20241022 (Recommended)', value: 'claude-3-5-sonnet-20241022' },
      { label: 'claude-3-5-haiku-20241022 (Fast / Cheap)', value: 'claude-3-5-haiku-20241022' },
      { label: 'claude-opus-4-5', value: 'claude-opus-4-5' },
      { label: 'claude-sonnet-4-5', value: 'claude-sonnet-4-5' },
    ],
  },
  {
    key: 'openai',
    label: 'ChatGPT (OpenAI)',
    color: '#10a37f',
    defaultModel: 'gpt-4o',
    apiKeyPlaceholder: 'sk-proj-...',
    docsUrl: 'https://platform.openai.com/api-keys',
    models: [
      { label: 'gpt-4o (Recommended)', value: 'gpt-4o' },
      { label: 'gpt-4o-mini (Fast / Cheap)', value: 'gpt-4o-mini' },
      { label: 'gpt-4-turbo', value: 'gpt-4-turbo' },
      { label: 'o1-mini', value: 'o1-mini' },
    ],
  },
  {
    key: 'google',
    label: 'Gemini (Google)',
    color: '#4285f4',
    defaultModel: 'gemini-1.5-pro',
    apiKeyPlaceholder: 'AIzaSy...',
    docsUrl: 'https://aistudio.google.com/app/apikey',
    models: [
      { label: 'gemini-1.5-pro (Recommended)', value: 'gemini-1.5-pro' },
      { label: 'gemini-1.5-flash (Fast / Cheap)', value: 'gemini-1.5-flash' },
      { label: 'gemini-2.0-flash', value: 'gemini-2.0-flash' },
    ],
  },
  {
    key: 'gemma',
    label: 'Gemma / Ollama (Local)',
    color: '#7c3aed',
    defaultModel: 'gemma2:9b',
    apiKeyPlaceholder: '(tuỳ chọn — để trống nếu không dùng auth)',
    docsUrl: 'https://ollama.com/library/gemma2',
    hasBaseUrl: true,
    models: [
      { label: 'gemma2:9b', value: 'gemma2:9b' },
      { label: 'gemma2:27b', value: 'gemma2:27b' },
      { label: 'gemma3:12b', value: 'gemma3:12b' },
      { label: 'llama3.1:8b', value: 'llama3.1:8b' },
      { label: 'qwen2.5:7b', value: 'qwen2.5:7b' },
    ],
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AiGradingSettingsPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<FormValues>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testStatus, setTestStatus] = useState<
    Partial<Record<ProviderKey, 'idle' | 'testing' | 'ok' | 'fail'>>
  >({});
  const [configured, setConfigured] = useState(false);

  // ── Load existing config ──────────────────────────────────────────────────

  /**
   * Track which providers already have a saved key in DB.
   * Used to:
   * - Show "Đã lưu — để trống nếu không đổi" placeholder instead of masked key
   * - Skip sending empty apiKey on save (backend keeps existing)
   */
  const [savedProviders, setSavedProviders] = useState<Set<ProviderKey>>(new Set());
  /**
   * Providers whose stored apiKey is corrupted (masked pattern saved from a
   * pre-fix version of the FE). User MUST re-enter to fix. Shown as red warning.
   */
  const [corruptedProviders, setCorruptedProviders] = useState<Set<ProviderKey>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ configured: boolean; config?: AiConfig }>(
        '/ai-grading/config',
      );
      setConfigured(res.configured);
      if (res.config) {
        const cfg = res.config;
        const vals: FormValues = {
          defaultProvider: cfg.defaultProvider ?? 'anthropic',
        };
        const saved = new Set<ProviderKey>();
        const corrupted = new Set<ProviderKey>();
        // GET /config returns apiKey masked via "first6 + 12*'*' + last4" pattern.
        // If the RAW underlying apiKey was already masked (pre-fix bug), the GET
        // response shows a doubly-masked nonsense → length is short or contains
        // multiple "***" runs. Heuristic: if the mask doesn't follow the expected
        // shape (6 chars + 12 stars + 4 chars = 22 chars), assume corrupted.
        const looksLikeNormalMask = (s: string): boolean =>
          /^.{6}\*{12}.{4}$/.test(s);
        for (const p of PROVIDERS) {
          const pc = cfg.providers[p.key];
          if (pc?.apiKey) {
            if (!looksLikeNormalMask(pc.apiKey)) {
              corrupted.add(p.key);
            }
            // CRITICAL: do NOT pre-fill the masked apiKey into the input.
            // If user clicks Save without changing it, the masked value would
            // be sent back and overwrite the real key on the server.
            // Instead leave the input empty and remember "already saved" via
            // savedProviders set → placeholder shows "Đã lưu" hint.
            saved.add(p.key);
            (vals as Record<string, unknown>)[`${p.key}_apiKey`] = '';
            (vals as Record<string, unknown>)[`${p.key}_model`] =
              pc.model || p.defaultModel;
            if (p.hasBaseUrl) {
              (vals as Record<string, unknown>)[`${p.key}_baseUrl`] =
                pc.baseUrl || '';
            }
          } else {
            (vals as Record<string, unknown>)[`${p.key}_model`] = p.defaultModel;
          }
        }
        setSavedProviders(saved);
        setCorruptedProviders(corrupted);
        form.setFieldsValue(vals);
      } else {
        setSavedProviders(new Set());
        setCorruptedProviders(new Set());
        // Defaults
        const defaults: FormValues = { defaultProvider: 'anthropic' };
        for (const p of PROVIDERS) {
          (defaults as Record<string, unknown>)[`${p.key}_model`] = p.defaultModel;
        }
        form.setFieldsValue(defaults);
      }
    } catch (e) {
      message.error(
        e instanceof Error ? e.message : 'Không tải được cấu hình AI',
      );
    } finally {
      setLoading(false);
    }
  }, [form, message]);

  useEffect(() => {
    load();
  }, [load]);

  // ── Save ──────────────────────────────────────────────────────────────────

  const save = async () => {
    const vals = await form.validateFields();
    setSaving(true);
    try {
      const providers: Partial<Record<ProviderKey, ProviderCfg>> = {};
      for (const p of PROVIDERS) {
        const apiKey =
          (vals as Record<string, unknown>)[`${p.key}_apiKey`] as
            | string
            | undefined;
        const model =
          ((vals as Record<string, unknown>)[`${p.key}_model`] as
            | string
            | undefined) || p.defaultModel;
        const baseUrl =
          p.hasBaseUrl
            ? ((vals as Record<string, unknown>)[`${p.key}_baseUrl`] as
                | string
                | undefined)
            : undefined;

        const apiKeyTrimmed = apiKey?.trim() ?? '';
        // Reject masked keys (input shouldn't contain ***, but defense in depth)
        const isMasked = /\*{3,}/.test(apiKeyTrimmed);

        if (isMasked) {
          // Skip — backend will preserve existing key when masked detected
          continue;
        }

        if (apiKeyTrimmed) {
          // Fresh key entered → send full config
          providers[p.key] = { apiKey: apiKeyTrimmed, model, ...(baseUrl ? { baseUrl } : {}) };
        } else if (savedProviders.has(p.key)) {
          // User left the apiKey blank but provider already has one in DB:
          // send model/baseUrl updates without apiKey → backend keeps existing key.
          providers[p.key] = {
            apiKey: '',
            model,
            ...(baseUrl ? { baseUrl } : {}),
          };
        }
        // else: provider has no key and user didn't enter one → skip entirely
      }

      await apiFetch('/ai-grading/config', {
        method: 'PATCH',
        body: JSON.stringify({
          defaultProvider: vals.defaultProvider,
          providers,
        }),
      });

      message.success('Đã lưu cấu hình AI grading');
      setConfigured(true);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  // ── Test provider ─────────────────────────────────────────────────────────

  const testProvider = async (providerKey: ProviderKey) => {
    const vals = form.getFieldsValue();
    const apiKey = (vals as Record<string, unknown>)[
      `${providerKey}_apiKey`
    ] as string | undefined;
    const model = (vals as Record<string, unknown>)[
      `${providerKey}_model`
    ] as string | undefined;
    const baseUrl = (vals as Record<string, unknown>)[
      `${providerKey}_baseUrl`
    ] as string | undefined;

    if (!apiKey || apiKey.includes('*')) {
      message.warning('Nhập API key thực trước khi test kết nối');
      return;
    }

    setTestStatus((s) => ({ ...s, [providerKey]: 'testing' }));
    try {
      const res = await apiFetch<{ ok: boolean; model: string; error?: string }>(
        '/ai-grading/test-provider',
        {
          method: 'POST',
          body: JSON.stringify({
            provider: providerKey,
            config: { apiKey, model: model || undefined, baseUrl: baseUrl || undefined },
          }),
        },
      );
      if (res.ok) {
        message.success(`Kết nối thành công — model: ${res.model}`);
        setTestStatus((s) => ({ ...s, [providerKey]: 'ok' }));
      } else {
        message.error(`Kết nối thất bại: ${res.error}`);
        setTestStatus((s) => ({ ...s, [providerKey]: 'fail' }));
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Test thất bại');
      setTestStatus((s) => ({ ...s, [providerKey]: 'fail' }));
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  const statusIcon = (pk: ProviderKey) => {
    const s = testStatus[pk];
    if (s === 'ok')
      return <CheckCircleOutlined style={{ color: '#52c41a', marginLeft: 6 }} />;
    if (s === 'fail')
      return <CloseCircleOutlined style={{ color: '#ff4d4f', marginLeft: 6 }} />;
    return null;
  };

  return (
    <Spin spinning={loading}>
    <div style={{ maxWidth: 860, margin: '0 auto' }}>
      {/* Header */}
      <Space align="start" style={{ marginBottom: 24, width: '100%' }}>
        <RobotOutlined style={{ fontSize: 32, color: '#6366f1' }} />
        <div>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Cấu hình AI Chấm bài tự luận
          </Typography.Title>
          <Typography.Text type="secondary">
            Thiết lập API key cho từng nhà cung cấp AI. AI sẽ sử dụng Đáp án mẫu / Rubric để tự động chấm điểm câu tự luận.
          </Typography.Text>
        </div>
      </Space>

      {!configured && (
        <Alert
          message="Chưa cấu hình AI grading"
          description="Nhập ít nhất một API key để bật tính năng chấm bài tự luận bằng AI."
          type="warning"
          showIcon
          style={{ marginBottom: 20 }}
        />
      )}

      {corruptedProviders.size > 0 && (
        <Alert
          message="Phát hiện API key bị hỏng — cần nhập lại"
          description={
            <div>
              <Typography.Paragraph style={{ marginBottom: 6, fontSize: 13 }}>
                Các provider sau có API key bị lưu nhầm dạng masked (lỗi cũ trước fix).
                Vui lòng <strong>nhập lại API key thật</strong> rồi bấm Lưu để khắc phục:
              </Typography.Paragraph>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                {Array.from(corruptedProviders).map((pk) => {
                  const meta = PROVIDERS.find((p) => p.key === pk);
                  return <li key={pk}>{meta?.label ?? pk}</li>;
                })}
              </ul>
            </div>
          }
          type="error"
          showIcon
          style={{ marginBottom: 20 }}
        />
      )}

      <Form form={form} layout="vertical" onFinish={save}>
        {/* Default provider */}
        <Card
          title={
            <Space>
              <ApiOutlined />
              Provider mặc định
            </Space>
          }
          style={{ marginBottom: 20 }}
        >
          <Form.Item
            name="defaultProvider"
            label="Provider AI mặc định"
            rules={[{ required: true }]}
            style={{ marginBottom: 0 }}
          >
            <Select
              options={PROVIDERS.map((p) => ({
                label: (
                  <Space>
                    <Badge color={p.color} />
                    {p.label}
                  </Space>
                ),
                value: p.key,
              }))}
              style={{ width: 320 }}
            />
          </Form.Item>
          <Typography.Text type="secondary" style={{ fontSize: 12, marginTop: 6, display: 'block' }}>
            Provider này được dùng mặc định khi chấm bài. Có thể đổi từng lần chấm trên trang grading.
          </Typography.Text>
        </Card>

        {/* Per-provider config */}
        {PROVIDERS.map((p) => {
          const status = testStatus[p.key];
          return (
            <Card
              key={p.key}
              style={{ marginBottom: 16 }}
              title={
                <Space>
                  <Badge color={p.color} />
                  <span style={{ fontWeight: 600 }}>{p.label}</span>
                  {statusIcon(p.key)}
                </Space>
              }
              extra={
                <Space>
                  <Tooltip title="Xem hướng dẫn lấy API key">
                    <Button
                      size="small"
                      type="link"
                      icon={<KeyOutlined />}
                      onClick={() => window.open(p.docsUrl, '_blank')}
                    >
                      Lấy API key
                    </Button>
                  </Tooltip>
                  <Button
                    size="small"
                    loading={status === 'testing'}
                    icon={status === 'ok' ? <CheckCircleOutlined /> : <ApiOutlined />}
                    onClick={() => testProvider(p.key)}
                  >
                    Test kết nối
                  </Button>
                </Space>
              }
            >
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Form.Item
                    name={`${p.key}_apiKey`}
                    label={
                      <Space>
                        <KeyOutlined />
                        API Key
                        {corruptedProviders.has(p.key) ? (
                          <Tag color="error" style={{ fontSize: 10, margin: 0 }}>
                            Cần nhập lại
                          </Tag>
                        ) : savedProviders.has(p.key) ? (
                          <Tag color="blue" style={{ fontSize: 10, margin: 0 }}>
                            Đã lưu
                          </Tag>
                        ) : null}
                        {status === 'ok' && (
                          <Tag color="success" icon={<CheckCircleOutlined />}>
                            Đã xác minh
                          </Tag>
                        )}
                        {status === 'fail' && (
                          <Tag color="error" icon={<CloseCircleOutlined />}>
                            Lỗi
                          </Tag>
                        )}
                      </Space>
                    }
                    extra={
                      corruptedProviders.has(p.key) ? (
                        <span style={{ fontSize: 11, color: '#dc2626' }}>
                          ⚠ Key cũ bị hỏng — nhập lại API key thật để fix.
                        </span>
                      ) : savedProviders.has(p.key) ? (
                        <span style={{ fontSize: 11, color: '#0958d9' }}>
                          🔒 Key đã được lưu mã hoá. Để trống ô này nếu không cần đổi —
                          chỉ nhập nếu muốn thay key mới.
                        </span>
                      ) : undefined
                    }
                  >
                    <Input.Password
                      placeholder={
                        corruptedProviders.has(p.key)
                          ? '⚠ Nhập lại key thật ở đây'
                          : savedProviders.has(p.key)
                            ? '••••••••  (để trống = giữ key hiện tại)'
                            : p.apiKeyPlaceholder
                      }
                      autoComplete="off"
                      visibilityToggle
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item name={`${p.key}_model`} label="Model">
                    <Select
                      showSearch
                      placeholder="Chọn model"
                      options={p.models}
                      filterOption={(input, opt) =>
                        (opt?.value?.toString() ?? '').toLowerCase().includes(input.toLowerCase())
                      }
                    />
                  </Form.Item>
                </Col>
                {p.hasBaseUrl && (
                  <Col xs={24}>
                    <Form.Item
                      name={`${p.key}_baseUrl`}
                      label="Base URL (Ollama endpoint)"
                    >
                      <Input
                        placeholder="http://localhost:11434"
                        prefix={<ApiOutlined style={{ color: '#aaa' }} />}
                      />
                    </Form.Item>
                  </Col>
                )}
              </Row>
            </Card>
          );
        })}

        {/* Save */}
        <Card>
          <Space>
            <Button
              type="primary"
              size="large"
              icon={<SaveOutlined />}
              htmlType="submit"
              loading={saving}
            >
              Lưu cấu hình
            </Button>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              API key được lưu mã hoá trong database, không hiển thị lại đầy đủ.
            </Typography.Text>
          </Space>
        </Card>
      </Form>
    </div>
    </Spin>
  );
}
