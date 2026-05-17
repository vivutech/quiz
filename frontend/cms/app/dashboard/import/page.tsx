'use client';

import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  CloudUploadOutlined,
  CodeOutlined,
  DeleteOutlined,
  ExclamationCircleOutlined,
  FileExcelOutlined,
  LinkOutlined,
  LoadingOutlined,
  PlusOutlined,
  ReloadOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Badge,
  Button,
  Card,
  Col,
  Collapse,
  Descriptions,
  Divider,
  Form,
  Input,
  Modal,
  Progress,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd';
import type { UploadFile } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { parseTsktExcel, type TsktParseResult } from '@/lib/excel-tskt-import';
import { createSttColumnStatic } from '@/lib/table-stt';

const { Text, Title, Paragraph } = Typography;

// ─── Types ────────────────────────────────────────────────────────────────────

type ImportMode = 'json-url' | 'excel-upload';

type JobStatus = 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED';

type ImportJob = {
  id: string;
  createdAt: string;
  mode: ImportMode;
  source: string; // URL or filename
  status: JobStatus;
  total: number;
  imported: number;
  skipped: number;
  errors: string[];
};

type JsonQuestion = {
  topicId: string;
  type?: string;
  content: string;
  difficulty?: string;
  options?: string[];
  correctAnswer?: string | string[];
  explanation?: string;
  tags?: string[];
};

// ─── Local storage helpers ─────────────────────────────────────────────────────

const STORAGE_KEY = 'cms_import_jobs_v1';

function loadJobs(): ImportJob[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as ImportJob[];
  } catch {
    return [];
  }
}

/**
 * Persist job history. We cap both the number of jobs and the per-job error
 * list so a pathological import (e.g. 5000 failing rows) cannot blow past the
 * ~5MB localStorage quota and throw QuotaExceededError.
 */
function saveJobs(jobs: ImportJob[]) {
  const MAX_JOBS = 50;
  const MAX_ERRORS_PER_JOB = 100;
  const trimmed = jobs.slice(0, MAX_JOBS).map((j) =>
    j.errors.length > MAX_ERRORS_PER_JOB
      ? { ...j, errors: [...j.errors.slice(0, MAX_ERRORS_PER_JOB), `… ${j.errors.length - MAX_ERRORS_PER_JOB} lỗi khác đã bị cắt bớt`] }
      : j,
  );
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Quota exceeded or private-mode storage disabled — drop oldest jobs and retry once.
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed.slice(0, 10)));
    } catch {
      /* give up silently; in-memory state is still authoritative */
    }
  }
}

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// ─── Status badge ──────────────────────────────────────────────────────────────

function StatusTag({ status }: { status: JobStatus }) {
  const map: Record<JobStatus, { color: string; icon: React.ReactNode; label: string }> = {
    PENDING: { color: 'default', icon: <ExclamationCircleOutlined />, label: 'Chờ xử lý' },
    RUNNING: { color: 'processing', icon: <SyncOutlined spin />, label: 'Đang chạy' },
    DONE: { color: 'success', icon: <CheckCircleOutlined />, label: 'Hoàn thành' },
    FAILED: { color: 'error', icon: <CloseCircleOutlined />, label: 'Thất bại' },
  };
  const { color, icon, label } = map[status];
  return (
    <Tag color={color} icon={icon} style={{ fontWeight: 500 }}>
      {label}
    </Tag>
  );
}

// ─── Main page ─────────────────────────────────────────────────────────────────

export default function ImportPage() {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm();
  const [jobs, setJobs] = useState<ImportJob[]>([]);
  const [mode, setMode] = useState<ImportMode>('json-url');
  const [fileList, setFileList] = useState<UploadFile[]>([]);
  const [topics, setTopics] = useState<{ value: string; label: string }[]>([]);
  const [topicId, setTopicId] = useState<string | undefined>();
  const [creating, setCreating] = useState(false);
  const [activeJob, setActiveJob] = useState<ImportJob | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Guard setState calls inside long-running import loops so we don't warn
  // "Can't perform a React state update on an unmounted component" if the
  // user navigates away mid-import.
  const mountedRef = useRef(true);

  // Load jobs + topics on mount
  useEffect(() => {
    setJobs(loadJobs());
    apiFetch<{ items: { id: string; name: string; category?: { name: string } }[] }>('/topics?size=200')
      .then((r) =>
        setTopics(
          r.items.map((t) => ({
            value: t.id,
            label: t.category ? `${t.category.name} / ${t.name}` : t.name,
          })),
        ),
      )
      .catch(() => {});

    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  const upsertJob = useCallback((job: ImportJob) => {
    setJobs((prev) => {
      const next = [job, ...prev.filter((j) => j.id !== job.id)];
      saveJobs(next);
      return next;
    });
  }, []);

  // ── Process JSON URL ────────────────────────────────────────────────────────
  async function processJsonUrl(url: string, defaultTopicId?: string) {
    const job: ImportJob = {
      id: genId(),
      createdAt: new Date().toISOString(),
      mode: 'json-url',
      source: url,
      status: 'RUNNING',
      total: 0,
      imported: 0,
      skipped: 0,
      errors: [],
    };
    upsertJob(job);
    setActiveJob(job);

    const abort = new AbortController();
    abortRef.current = abort;

    try {
      // Validate URL: only http(s). Rejects `file:`, `javascript:`, `data:` etc.
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(url);
      } catch {
        throw new Error('URL không hợp lệ.');
      }
      if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
        throw new Error('URL phải dùng giao thức http:// hoặc https://');
      }

      const resp = await fetch(parsedUrl.toString(), { signal: abort.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data: JsonQuestion[] = await resp.json();
      if (!Array.isArray(data)) throw new Error('File JSON phải là mảng các object câu hỏi.');
      // Bound the import size. 5000 is a sanity cap — legitimate bulk imports
      // of larger files should go through the Excel flow with paging.
      const MAX_ROWS = 5000;
      if (data.length > MAX_ROWS) {
        throw new Error(`File quá lớn (${data.length} câu). Giới hạn ${MAX_ROWS} câu/lần.`);
      }

      job.total = data.length;

      for (const q of data) {
        if (abort.signal.aborted) break;
        try {
          await apiFetch('/questions', {
            method: 'POST',
            body: JSON.stringify({
              topicId: q.topicId || defaultTopicId,
              type: q.type || 'SINGLE_CHOICE',
              content: q.content,
              difficulty: q.difficulty || 'MEDIUM',
              options: q.options || [],
              correctAnswer: q.correctAnswer,
              explanation: q.explanation,
              tagIds: q.tags,
            }),
          });
          job.imported++;
        } catch (e) {
          job.errors.push(e instanceof Error ? e.message : String(e));
          job.skipped++;
        }
        // Update progress every 5 items
        if ((job.imported + job.skipped) % 5 === 0) {
          upsertJob({ ...job });
          setActiveJob({ ...job });
        }
      }

      job.status = job.errors.length > 0 && job.imported === 0 ? 'FAILED' : 'DONE';
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        job.status = 'FAILED';
        job.errors.push('Đã huỷ bởi người dùng.');
      } else {
        job.status = 'FAILED';
        job.errors.push(e instanceof Error ? e.message : String(e));
      }
    }

    if (!mountedRef.current) return;
    upsertJob({ ...job });
    setActiveJob({ ...job });
    setCreating(false);
  }

  // ── Process Excel upload ────────────────────────────────────────────────────
  async function processExcel(file: File, defaultTopicId: string) {
    const job: ImportJob = {
      id: genId(),
      createdAt: new Date().toISOString(),
      mode: 'excel-upload',
      source: file.name,
      status: 'RUNNING',
      total: 0,
      imported: 0,
      skipped: 0,
      errors: [],
    };
    upsertJob(job);
    setActiveJob(job);

    const abort = new AbortController();
    abortRef.current = abort;

    try {
      const parsed: TsktParseResult = await parseTsktExcel(file);
      job.total = parsed.ok.length + parsed.errors.length;
      job.errors = parsed.errors.map((e) => `Dòng ${e.sheetRow}: ${e.message}`);
      job.skipped = parsed.skipped + parsed.errors.length;

      for (const q of parsed.ok) {
        if (abort.signal.aborted) break;
        try {
          await apiFetch('/questions', {
            method: 'POST',
            body: JSON.stringify({
              topicId: defaultTopicId,
              type: q.type,
              content: q.content,
              difficulty: q.difficulty,
              options: q.options,
              correctAnswer: q.correctAnswer,
              sourceQuestionId: q.sourceQuestionId || undefined,
            }),
          });
          job.imported++;
        } catch (e) {
          job.errors.push(
            `Câu ${q.sourceQuestionId || q.sheetRow}: ${e instanceof Error ? e.message : String(e)}`,
          );
          job.skipped++;
        }
        if ((job.imported + job.skipped) % 5 === 0) {
          upsertJob({ ...job });
          setActiveJob({ ...job });
        }
      }

      job.status = job.imported === 0 && job.errors.length > 0 ? 'FAILED' : 'DONE';
    } catch (e) {
      job.status = 'FAILED';
      job.errors.push(e instanceof Error ? e.message : String(e));
    }

    if (!mountedRef.current) return;
    upsertJob({ ...job });
    setActiveJob({ ...job });
    setCreating(false);
  }

  // ── Submit ──────────────────────────────────────────────────────────────────
  const onSubmit = async (values: { url?: string; topicId?: string }) => {
    setCreating(true);
    if (mode === 'json-url') {
      if (!values.url?.trim()) {
        message.error('Vui lòng nhập URL file JSON.');
        setCreating(false);
        return;
      }
      await processJsonUrl(values.url.trim(), values.topicId);
    } else {
      if (!fileList[0]?.originFileObj) {
        message.error('Vui lòng chọn file Excel.');
        setCreating(false);
        return;
      }
      if (!values.topicId) {
        message.error('Vui lòng chọn môn học mặc định cho Excel import.');
        setCreating(false);
        return;
      }
      await processExcel(fileList[0].originFileObj as File, values.topicId);
      setFileList([]);
    }
    form.resetFields();
  };

  const handleDelete = (id: string) => {
    modal.confirm({
      title: 'Xoá lịch sử import?',
      content: 'Thao tác không thể khôi phục.',
      okText: 'Xoá',
      okButtonProps: { danger: true },
      onOk: () => {
        setJobs((prev) => {
          const next = prev.filter((j) => j.id !== id);
          saveJobs(next);
          return next;
        });
        if (activeJob?.id === id) setActiveJob(null);
      },
    });
  };

  const progressPct = activeJob
    ? activeJob.total
      ? Math.round(((activeJob.imported + activeJob.skipped) / activeJob.total) * 100)
      : 0
    : 0;

  const columns: import('antd/es/table').ColumnsType<ImportJob> = [
    createSttColumnStatic<ImportJob>(),
    {
      title: 'Nguồn',
      dataIndex: 'source',
      ellipsis: true,
      render: (v: string, r: ImportJob) => (
        <Space>
          {r.mode === 'json-url' ? (
            <LinkOutlined style={{ color: 'var(--cms-primary)' }} />
          ) : (
            <FileExcelOutlined style={{ color: '#52c41a' }} />
          )}
          <Tooltip title={v}>
            <Text style={{ maxWidth: 260, fontSize: 13 }} ellipsis>
              {v}
            </Text>
          </Tooltip>
        </Space>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (v: JobStatus) => <StatusTag status={v} />,
    },
    {
      title: 'Kết quả',
      width: 160,
      render: (_: unknown, r: ImportJob) => (
        <Space>
          <Tag color="success" style={{ margin: 0 }}>
            +{r.imported}
          </Tag>
          {r.skipped > 0 && (
            <Tag color="warning" style={{ margin: 0 }}>
              ↷{r.skipped}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: 'Tạo lúc',
      dataIndex: 'createdAt',
      width: 172,
      render: (v: string) =>
        new Date(v).toLocaleString('vi-VN', { hour12: false }),
    },
    {
      title: '',
      width: 56,
      render: (_: unknown, r: ImportJob) => (
        <Tooltip title="Xoá lịch sử">
          <Button
            type="text"
            size="small"
            danger
            icon={<DeleteOutlined />}
            onClick={() => handleDelete(r.id)}
          />
        </Tooltip>
      ),
    },
  ];

  return (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      {/* Page header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: 16,
          marginBottom: 24,
          padding: '20px 24px',
          background: '#fff',
          borderRadius: 12,
          border: '1px solid var(--cms-border)',
          boxShadow: 'var(--cms-card-shadow)',
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: 'rgba(29,143,207,0.10)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <CloudUploadOutlined style={{ fontSize: 22, color: 'var(--cms-primary)' }} />
        </div>
        <div>
          <Title level={4} style={{ margin: 0, fontWeight: 700 }}>
            Import câu hỏi
          </Title>
          <Text type="secondary" style={{ fontSize: 13 }}>
            Tải hàng loạt câu hỏi từ file JSON (URL) hoặc Excel (.xlsx) định dạng TSKT.
          </Text>
        </div>
      </div>

      <Row gutter={[20, 20]}>
        {/* Left: form */}
        <Col xs={24} lg={14}>
          <Card
            title={
              <Space>
                <PlusOutlined />
                Tạo job import mới
              </Space>
            }
            styles={{ body: { paddingTop: 20 } }}
          >
            <Form form={form} layout="vertical" onFinish={onSubmit} requiredMark={false}>
              {/* Mode selector */}
              <Form.Item label="Phương thức">
                <Select
                  value={mode}
                  onChange={(v) => setMode(v as ImportMode)}
                  options={[
                    {
                      value: 'json-url',
                      label: (
                        <Space>
                          <CodeOutlined />
                          URL file JSON
                        </Space>
                      ),
                    },
                    {
                      value: 'excel-upload',
                      label: (
                        <Space>
                          <FileExcelOutlined />
                          Upload Excel (.xlsx)
                        </Space>
                      ),
                    },
                  ]}
                />
              </Form.Item>

              {mode === 'json-url' ? (
                <>
                  <Form.Item
                    label="URL file JSON"
                    name="url"
                    rules={[
                      { required: true, message: 'Nhập URL' },
                      { type: 'url', message: 'URL không hợp lệ' },
                    ]}
                  >
                    <Input
                      prefix={<LinkOutlined style={{ color: 'rgba(0,0,0,0.35)' }} />}
                      placeholder="https://example.com/questions.json"
                    />
                  </Form.Item>
                  <Form.Item label="Môn học mặc định (nếu câu không có topicId)" name="topicId">
                    <Select
                      showSearch
                      allowClear
                      placeholder="Chọn môn học…"
                      optionFilterProp="label"
                      options={topics}
                    />
                  </Form.Item>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Định dạng JSON"
                    description={
                      <Text style={{ fontSize: 12 }}>
                        Mảng các object:{' '}
                        <code>
                          {'[{ topicId, type, content, difficulty, options, correctAnswer, explanation }]'}
                        </code>
                      </Text>
                    }
                  />
                </>
              ) : (
                <>
                  <Form.Item
                    label="Môn học mặc định"
                    name="topicId"
                    rules={[{ required: true, message: 'Chọn môn học' }]}
                  >
                    <Select
                      showSearch
                      placeholder="Chọn môn học cho toàn bộ câu trong file…"
                      optionFilterProp="label"
                      options={topics}
                    />
                  </Form.Item>
                  <Form.Item label="File Excel (.xlsx)">
                    <Upload
                      accept=".xlsx,.xls"
                      maxCount={1}
                      fileList={fileList}
                      beforeUpload={() => false}
                      onChange={({ fileList: fl }) => setFileList(fl)}
                    >
                      <Button icon={<CloudUploadOutlined />}>Chọn file…</Button>
                    </Upload>
                  </Form.Item>
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 16 }}
                    message="Định dạng TSKT Excel"
                    description={
                      <Text style={{ fontSize: 12 }}>
                        Sheet <strong>PAR</strong> hoặc sheet đầu tiên. Cột bắt buộc:{' '}
                        <code>Question</code>, <code>Correct Answer</code>,{' '}
                        <code>Choice1…ChoiceN</code>.
                      </Text>
                    }
                  />
                </>
              )}

              <Form.Item style={{ marginBottom: 0 }}>
                <Button
                  type="primary"
                  htmlType="submit"
                  loading={creating}
                  icon={creating ? <LoadingOutlined /> : <CloudUploadOutlined />}
                  block
                >
                  {creating ? 'Đang xử lý…' : 'Xử lý'}
                </Button>
              </Form.Item>
            </Form>
          </Card>
        </Col>

        {/* Right: active job progress */}
        <Col xs={24} lg={10}>
          {activeJob && activeJob.status === 'RUNNING' ? (
            <Card
              title={
                <Space>
                  <SyncOutlined spin style={{ color: 'var(--cms-primary)' }} />
                  Đang import…
                </Space>
              }
            >
              <Progress
                percent={progressPct}
                strokeColor="var(--cms-primary)"
                style={{ marginBottom: 12 }}
              />
              <Descriptions size="small" column={2}>
                <Descriptions.Item label="Tổng">{activeJob.total}</Descriptions.Item>
                <Descriptions.Item label="Thành công">
                  <Text type="success">{activeJob.imported}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Bỏ qua">
                  <Text type="warning">{activeJob.skipped}</Text>
                </Descriptions.Item>
                <Descriptions.Item label="Lỗi">
                  <Text type="danger">{activeJob.errors.length}</Text>
                </Descriptions.Item>
              </Descriptions>
              <Button
                danger
                block
                style={{ marginTop: 12 }}
                onClick={() => abortRef.current?.abort()}
              >
                Huỷ
              </Button>
            </Card>
          ) : activeJob ? (
            <Card
              title={
                <Space>
                  {activeJob.status === 'DONE' ? (
                    <CheckCircleOutlined style={{ color: '#52c41a' }} />
                  ) : (
                    <CloseCircleOutlined style={{ color: '#ff4d4f' }} />
                  )}
                  Kết quả
                </Space>
              }
            >
              <Descriptions size="small" column={2} style={{ marginBottom: 12 }}>
                <Descriptions.Item label="Tổng">{activeJob.total}</Descriptions.Item>
                <Descriptions.Item label="Thành công">
                  <Text type="success" strong>
                    {activeJob.imported}
                  </Text>
                </Descriptions.Item>
                <Descriptions.Item label="Bỏ qua">{activeJob.skipped}</Descriptions.Item>
                <Descriptions.Item label="Lỗi">{activeJob.errors.length}</Descriptions.Item>
              </Descriptions>
              {activeJob.errors.length > 0 && (
                <Collapse
                  size="small"
                  items={[
                    {
                      key: '1',
                      label: `${activeJob.errors.length} lỗi chi tiết`,
                      children: (
                        <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                          {activeJob.errors.map((e, i) => (
                            <div key={i} style={{ fontSize: 12, color: '#ff4d4f', marginBottom: 4 }}>
                              {e}
                            </div>
                          ))}
                        </div>
                      ),
                    },
                  ]}
                />
              )}
            </Card>
          ) : (
            <Card style={{ textAlign: 'center', padding: '24px 0' }}>
              <CloudUploadOutlined
                style={{ fontSize: 40, color: 'rgba(0,0,0,0.15)', display: 'block', marginBottom: 12 }}
              />
              <Text type="secondary">Kết quả import sẽ hiển thị tại đây.</Text>
            </Card>
          )}
        </Col>
      </Row>

      {/* Job history table */}
      <Card
        title={
          <Space>
            <ReloadOutlined />
            Lịch sử import
          </Space>
        }
        style={{ marginTop: 20 }}
        extra={
          jobs.length > 0 && (
            <Button
              type="text"
              danger
              size="small"
              onClick={() => {
                modal.confirm({
                  title: 'Xoá toàn bộ lịch sử?',
                  okButtonProps: { danger: true },
                  okText: 'Xoá tất cả',
                  onOk: () => {
                    setJobs([]);
                    saveJobs([]);
                    setActiveJob(null);
                  },
                });
              }}
            >
              Xoá tất cả
            </Button>
          )
        }
      >
        <Table<ImportJob>
          rowKey="id"
          columns={columns}
          dataSource={jobs}
          size="small"
          pagination={{
            pageSize: 10,
            showSizeChanger: false,
            hideOnSinglePage: true,
            total: jobs.length,
          }}
          onRow={(r) => ({
            style: { cursor: 'pointer' },
            onClick: () => setActiveJob(r),
          })}
          locale={{ emptyText: 'Chưa có lịch sử import nào.' }}
          expandable={{
            rowExpandable: (r) => r.errors.length > 0,
            expandedRowRender: (r) => (
              <div style={{ padding: '8px 0' }}>
                {r.errors.slice(0, 20).map((e, i) => (
                  <div key={i} style={{ fontSize: 12, color: '#ff4d4f', marginBottom: 2 }}>
                    • {e}
                  </div>
                ))}
                {r.errors.length > 20 && (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    …và {r.errors.length - 20} lỗi khác
                  </Text>
                )}
              </div>
            ),
          }}
        />
      </Card>
    </div>
  );
}
