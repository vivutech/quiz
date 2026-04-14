'use client';

import {
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  MinusCircleOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Divider,
  Empty,
  Form,
  Input,
  Modal,
  Radio,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
  message,
} from 'antd';
import type { UploadProps } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import {
  apiFetch,
  createMedia,
  getSessionUser,
  listMedia,
  presignUpload,
  type MediaItem,
} from '@/lib/api';
import { DIFFICULTIES, QUESTION_TYPES } from '@/lib/constants';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { QuestionRow, TagRow, TopicOption } from '@/models';

const QUESTION_TYPE_LABELS: Record<(typeof QUESTION_TYPES)[number], string> = {
  SINGLE_CHOICE: "Trắc nghiệm 1 đáp án",
  MULTI_CHOICE: "Trắc nghiệm nhiều đáp án",
  ESSAY: "Tự luận",
  LISTENING_MC: "Nghe - trắc nghiệm",
  READING_MC: "Đọc - trắc nghiệm",
  ERROR_IDENTIFICATION: "Tìm lỗi",
  OFFICE_TASK: "Bài tập Office",
};

const DIFFICULTY_LABELS: Record<(typeof DIFFICULTIES)[number], string> = {
  EASY: "Dễ",
  MEDIUM: "Trung bình",
  HARD: "Khó",
};

const TYPE_TAG_COLOR: Record<string, string> = {
  SINGLE_CHOICE: 'blue',
  MULTI_CHOICE: 'cyan',
  ESSAY: 'purple',
  LISTENING_MC: 'geekblue',
  READING_MC: 'processing',
  ERROR_IDENTIFICATION: 'magenta',
  OFFICE_TASK: 'gold',
};

const DIFFICULTY_TAG_COLOR: Record<string, string> = {
  EASY: 'success',
  MEDIUM: 'warning',
  HARD: 'error',
};

function safeJsonStringify(v: unknown) {
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return '';
  }
}

function parseJsonField(raw: string | undefined, label: string): unknown {
  if (raw === undefined || raw.trim() === '') return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${label} không phải JSON hợp lệ`);
  }
}

function stripHtmlLite(s: string) {
  return s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

const DEFAULT_MC_ROWS = () => [{ text: 'A' }, { text: 'B' }, { text: 'C' }, { text: 'D' }];

/** Các loại 1 đáp án — học viên chọn theo chữ cái A, B, C… (giống trang làm bài). */
const MC_SINGLE_TYPES = new Set([
  'SINGLE_CHOICE',
  'LISTENING_MC',
  'READING_MC',
  'ERROR_IDENTIFICATION',
  'OFFICE_TASK',
]);

function isMcSingleType(t: string | undefined): boolean {
  return !!t && MC_SINGLE_TYPES.has(t);
}

function usesMcFormType(t: string | undefined): boolean {
  return t === 'MULTI_CHOICE' || isMcSingleType(t);
}

function isAudioMedia(m: MediaItem) {
  const mt = (m.mimeType || '').toLowerCase();
  if (mt.startsWith('audio/')) return true;
  return /\.(mp3|wav|m4a|aac|ogg|flac|webm)$/i.test(m.fileName || '');
}

function displayStorageUrl(url: string) {
  return (url || '').trim();
}

function optionLetter(i: number) {
  return String.fromCharCode(65 + i);
}

function truncatePreview(s: string, max: number) {
  const t = s.replace(/\s+/g, ' ').trim();
  if (!t) return '—';
  if (t.length <= max) return t;
  return `${t.slice(0, max)}…`;
}

/** Đáp án lưu trong DB: một chữ cái A–Z hoặc nội dung trùng phương án (dữ liệu cũ). */
function indexFromStoredAnswer(texts: string[], answer: string): number | null {
  if (/^[A-Z]$/.test(answer)) {
    const i = answer.charCodeAt(0) - 65;
    if (i >= 0 && i < texts.length) return i;
  }
  const j = texts.indexOf(answer);
  return j >= 0 ? j : null;
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string');
}

/** Chuẩn bị giá trị Form cho trắc nghiệm khi mở sửa (options là mảng chuỗi). */
function mcFieldsFromApi(type: string, options: unknown, correctAnswer: unknown) {
  if (!usesMcFormType(type) || !isStringArray(options)) return {};
  const texts = options as string[];
  const mcOptions = texts.map((text) => ({ text }));
  if (type === 'MULTI_CHOICE') {
    const indices: number[] = [];
    if (Array.isArray(correctAnswer)) {
      for (const c of correctAnswer) {
        if (typeof c !== 'string') continue;
        const i = indexFromStoredAnswer(texts, c);
        if (i !== null) indices.push(i);
      }
    } else if (typeof correctAnswer === 'string') {
      const i = indexFromStoredAnswer(texts, correctAnswer);
      if (i !== null) indices.push(i);
    }
    const uniq = [...new Set(indices)].sort((a, b) => a - b);
    return {
      mcOptions,
      correctMultiIndices: uniq.length ? uniq : [0],
      correctSingleIndex: uniq[0] ?? 0,
    };
  }
  let idx = 0;
  if (typeof correctAnswer === 'string') {
    const found = indexFromStoredAnswer(texts, correctAnswer);
    if (found !== null) idx = found;
  }
  return { mcOptions, correctSingleIndex: idx, correctMultiIndices: [idx] };
}

export default function QuestionsPage() {
  const [rows, setRows] = useState<QuestionRow[]>([]);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionRow | null>(null);
  const [searchText, setSearchText] = useState('');
  const [filterTopicId, setFilterTopicId] = useState<string | undefined>();
  const [filterType, setFilterType] = useState<string | undefined>();
  const [filterDifficulty, setFilterDifficulty] = useState<string | undefined>();
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['questions:write']);
  const canDelete = hasPerms(['questions:delete']);
  const [form] = Form.useForm<{
    topicId: string;
    type: string;
    difficulty: string;
    content: string;
    optionsRaw?: string;
    correctAnswerRaw?: string;
    mcOptions?: { text: string }[];
    correctSingleIndex?: number;
    correctMultiIndices?: number[];
    sampleAnswer?: string;
    explanation?: string;
    listeningMediaUrl?: string;
    tagIds?: string[];
  }>();
  const formQuestionType = Form.useWatch('type', form);
  const isMcSingle = isMcSingleType(formQuestionType);
  const isMcMulti = formQuestionType === 'MULTI_CHOICE';
  const isMcBuilder = isMcSingle || isMcMulti;
  const mcOptionsWatch = Form.useWatch('mcOptions', form) as { text?: string }[] | undefined;
  const listeningUrlWatch = Form.useWatch('listeningMediaUrl', form) as string | undefined;
  const isEssay = formQuestionType === 'ESSAY';
  const isListening = formQuestionType === 'LISTENING_MC';
  const showStep3 = Boolean(formQuestionType && !isEssay);
  const showSampleAnswer = isEssay;

  const [audioLibrary, setAudioLibrary] = useState<MediaItem[]>([]);
  const [audioLibLoading, setAudioLibLoading] = useState(false);

  const loadAudioLibrary = useCallback(async () => {
    setAudioLibLoading(true);
    try {
      const res = await listMedia({ size: 400, sort: 'newest' });
      const items = (res.items || []).filter(isAudioMedia);
      setAudioLibrary(items);
    } catch {
      setAudioLibrary([]);
    } finally {
      setAudioLibLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !isListening) return;
    void loadAudioLibrary();
  }, [open, isListening, loadAudioLibrary]);

  const loadMeta = useCallback(async () => {
    const [t, g] = await Promise.all([
      apiFetch<TopicOption[]>('/topics'),
      apiFetch<TagRow[]>('/tags'),
    ]);
    setTopics(t);
    setTags(g);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<QuestionRow[]>('/questions');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMeta().catch(() => undefined);
  }, [loadMeta]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rows.filter((r) => {
      if (q) {
        const plain = stripHtmlLite(r.content).toLowerCase();
        if (!plain.includes(q) && !r.content.toLowerCase().includes(q)) return false;
      }
      if (filterTopicId && r.topicId !== filterTopicId) return false;
      if (filterType && r.type !== filterType) return false;
      if (filterDifficulty && r.difficulty !== filterDifficulty) return false;
      return true;
    });
  }, [rows, searchText, filterTopicId, filterType, filterDifficulty]);

  const hasActiveFilters = !!(filterTopicId || filterType || filterDifficulty || searchText.trim());

  const resetFilters = () => {
    setSearchText('');
    setFilterTopicId(undefined);
    setFilterType(undefined);
    setFilterDifficulty(undefined);
  };

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({
      optionsRaw: '["A","B","C","D"]',
      correctAnswerRaw: '"B"',
      mcOptions: DEFAULT_MC_ROWS(),
      correctSingleIndex: 1,
      correctMultiIndices: [1],
      listeningMediaUrl: '',
      tagIds: [],
    });
    setOpen(true);
  };

  const openEdit = (r: QuestionRow) => {
    setEditing(r);
    const full = rows.find((x) => x.id === r.id);
    apiFetch<
      QuestionRow & {
        options?: unknown;
        correctAnswer?: unknown;
        mediaUrls?: unknown;
        sampleAnswer?: string;
        explanation?: string;
      }
    >(`/questions/${r.id}`)
      .then((q) => {
        const mcExtra = mcFieldsFromApi(q.type, q.options, q.correctAnswer);
        const rawUrls = q.mediaUrls;
        const urls = Array.isArray(rawUrls) ? rawUrls.filter((x): x is string => typeof x === 'string') : [];
        form.setFieldsValue({
          topicId: q.topicId,
          type: q.type,
          difficulty: q.difficulty,
          content: q.content,
          optionsRaw: q.options !== undefined ? safeJsonStringify(q.options) : '',
          correctAnswerRaw: q.correctAnswer !== undefined ? safeJsonStringify(q.correctAnswer) : '',
          sampleAnswer: q.sampleAnswer,
          explanation: q.explanation,
          listeningMediaUrl: urls[0] ?? '',
          tagIds: full?.questionTags?.map((qt) => qt.tag.id) || [],
          ...mcExtra,
        });
        setOpen(true);
      })
      .catch((e) => message.error(e instanceof Error ? e.message : 'Không tải được câu hỏi'));
  };

  const handleListeningUpload: UploadProps['customRequest'] = async ({ file, onError, onSuccess }) => {
    try {
      const f = file as File;
      const MB = 1024 * 1024;
      if (f.size > 50 * MB) {
        message.error('File quá lớn (tối đa 50MB)');
        onError?.(new Error('Too large'));
        return;
      }
      const user = getSessionUser();
      const userId = user?.id ?? 'anonymous';
      const key = `${userId}/questions/audio/${Date.now()}_${f.name.replace(/\s+/g, '_')}`;
      const presign = await presignUpload(key, f.type || 'application/octet-stream');
      const putUrl = displayStorageUrl(presign.uploadUrl);
      const put = await fetch(putUrl, {
        method: 'PUT',
        body: f,
        headers: { 'Content-Type': f.type || 'application/octet-stream' },
      });
      if (!put.ok) throw new Error(`Upload ${put.status}`);
      const publicUrl = displayStorageUrl(presign.publicUrl || presign.downloadUrl || '');
      if (!publicUrl) throw new Error('Thiếu URL sau upload');
      await createMedia({
        storageKey: key,
        url: publicUrl,
        fileName: f.name,
        mimeType: f.type || undefined,
        sizeBytes: f.size,
      });
      form.setFieldsValue({ listeningMediaUrl: publicUrl });
      message.success('Đã tải file âm thanh lên');
      onSuccess?.({});
      void loadAudioLibrary();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Upload thất bại');
      onError?.(e as Error);
    }
  };

  const onSubmit = async () => {
    const v = await form.validateFields();
    try {
      let options: unknown;
      let correctAnswer: unknown;
      if (v.type === 'ESSAY') {
        options = undefined;
        correctAnswer = undefined;
      } else if (usesMcFormType(v.type)) {
        const rows = v.mcOptions ?? [];
        /** Giữ thứ tự index khớp Radio/Checkbox — không filter để tránh lệch ô đáp án đúng. */
        const texts = rows.map((r) => (r?.text ?? '').trim());
        const filledCount = texts.filter((t) => t.length > 0).length;
        if (filledCount < 2) {
          message.error('Cần ít nhất 2 phương án có nội dung');
          return;
        }
        options = texts;
        if (v.type === 'MULTI_CHOICE') {
          const raw = (v.correctMultiIndices ?? []) as unknown[];
          const uniq = [...new Set(raw.map((x) => Number(x)))].filter(
            (i) => Number.isInteger(i) && i >= 0 && i < texts.length && texts[i].length > 0,
          );
          if (uniq.length < 1) {
            message.error('Chọn ít nhất một đáp án đúng');
            return;
          }
          uniq.sort((a, b) => a - b);
          correctAnswer = uniq.map((i) => optionLetter(i));
        } else {
          const idx = Number(v.correctSingleIndex);
          if (
            !Number.isInteger(idx) ||
            idx < 0 ||
            idx >= texts.length ||
            texts[idx].length === 0
          ) {
            message.error('Chọn một đáp án đúng');
            return;
          }
          correctAnswer = optionLetter(idx);
        }
      } else {
        options = parseJsonField(v.optionsRaw, 'Phương án');
        correctAnswer = parseJsonField(v.correctAnswerRaw, 'Đáp án đúng');
      }
      const mediaUrls =
        v.type === 'LISTENING_MC'
          ? (v.listeningMediaUrl ?? '').trim()
            ? [displayStorageUrl((v.listeningMediaUrl ?? '').trim())]
            : []
          : undefined;
      const body = {
        topicId: v.topicId,
        type: v.type,
        difficulty: v.difficulty,
        content: v.content,
        options,
        correctAnswer,
        sampleAnswer: v.sampleAnswer,
        explanation: v.explanation,
        tagIds: v.tagIds?.length ? v.tagIds : undefined,
        ...(mediaUrls !== undefined ? { mediaUrls } : {}),
      };
      if (editing) {
        await apiFetch(`/questions/${editing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/questions', { method: 'POST', body: JSON.stringify(body) });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const onDelete = (r: QuestionRow) => {
    Modal.confirm({
      title: 'Xóa câu hỏi?',
      content: (
        <Typography.Paragraph style={{ marginBottom: 0 }} ellipsis={{ rows: 4, expandable: true }}>
          {stripHtmlLite(r.content) || r.content}
        </Typography.Paragraph>
      ),
      okType: 'danger',
      width: 520,
      onOk: async () => {
        await apiFetch(`/questions/${r.id}`, { method: 'DELETE' });
        message.success('Đã xóa');
        load();
      },
    });
  };

  const topicOptions = useMemo(
    () =>
      topics.map((t) => ({
        value: t.id,
        label: t.category ? `${t.category.name} / ${t.name}` : t.name,
      })),
    [topics],
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card
        variant="borderless"
        style={{
          borderRadius: 12,
          border: '1px solid rgba(29, 143, 207, 0.14)',
          background:
            'linear-gradient(135deg, rgba(29, 143, 207, 0.07) 0%, rgba(255, 255, 255, 0.98) 42%, rgba(255, 255, 255, 1) 100%)',
          boxShadow: '0 4px 20px rgba(29, 143, 207, 0.06)',
        }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <Row gutter={[16, 16]} align="middle">
          <Col flex="auto">
            <Space align="start" size={14}>
              <div
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 12,
                  background: 'linear-gradient(73deg, rgb(29, 143, 207) 32.85%, rgb(46, 171, 226) 82.8%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  fontSize: 22,
                  boxShadow: '0 6px 16px rgba(29, 143, 207, 0.35)',
                  flexShrink: 0,
                }}
              >
                <QuestionCircleOutlined />
              </div>
              <div>
                <Typography.Title level={4} style={{ margin: 0, fontWeight: 700, letterSpacing: '-0.02em' }}>
                  Ngân hàng câu hỏi
                </Typography.Title>
                <Typography.Paragraph type="secondary" style={{ margin: '6px 0 0', maxWidth: 560, marginBottom: 0 }}>
                  Soạn câu theo chủ đề, gắn tag; các loại trắc nghiệm (kể cả nghe/đọc/Office…) dùng form phương án, loại khác nhập JSON. Dùng bộ lọc bên dưới để tìm nhanh.
                </Typography.Paragraph>
              </div>
            </Space>
          </Col>
          <Col>
            <Space wrap>
              <Button icon={<ReloadOutlined />} onClick={() => load()}>
                Làm mới
              </Button>
              {canWrite ? (
                <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                  Thêm câu hỏi
                </Button>
              ) : null}
            </Space>
          </Col>
        </Row>
      </Card>

      <Card
        variant="borderless"
        style={{
          borderRadius: 12,
          border: '1px solid rgba(0, 0, 0, 0.06)',
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
        }}
        styles={{ body: { padding: '16px 20px' } }}
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space align="center">
              <FilterOutlined style={{ color: '#1d8fcf' }} />
              <Typography.Text strong>Bộ lọc</Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                {filteredRows.length} / {rows.length} câu
              </Typography.Text>
            </Space>
            {hasActiveFilters ? (
              <Button type="link" size="small" onClick={resetFilters} style={{ padding: 0 }}>
                Xóa bộ lọc
              </Button>
            ) : null}
          </Space>
          <Row gutter={[12, 12]}>
            <Col xs={24} md={10} lg={8}>
              <Input.Search
                allowClear
                placeholder="Tìm theo nội dung câu…"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                onSearch={setSearchText}
                style={{ width: '100%' }}
              />
            </Col>
            <Col xs={24} sm={12} md={7} lg={5}>
              <Select
                allowClear
                placeholder="Chủ đề"
                style={{ width: '100%' }}
                options={topicOptions}
                value={filterTopicId}
                onChange={setFilterTopicId}
                showSearch
                optionFilterProp="label"
              />
            </Col>
            <Col xs={24} sm={12} md={7} lg={5}>
              <Select
                allowClear
                placeholder="Loại câu"
                style={{ width: '100%' }}
                value={filterType}
                onChange={setFilterType}
                options={QUESTION_TYPES.map((x) => ({
                  value: x,
                  label: QUESTION_TYPE_LABELS[x] ?? x,
                }))}
              />
            </Col>
            <Col xs={24} sm={12} md={24} lg={6}>
              <Select
                allowClear
                placeholder="Độ khó"
                style={{ width: '100%' }}
                value={filterDifficulty}
                onChange={setFilterDifficulty}
                options={DIFFICULTIES.map((x) => ({
                  value: x,
                  label: DIFFICULTY_LABELS[x] ?? x,
                }))}
              />
            </Col>
          </Row>
        </Space>
      </Card>

      <Card
        variant="borderless"
        style={{
          borderRadius: 12,
          border: '1px solid rgba(0, 0, 0, 0.06)',
          overflow: 'hidden',
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
        }}
        styles={{ body: { padding: 0 } }}
      >
        <Table<QuestionRow>
          rowKey="id"
          loading={loading}
          dataSource={filteredRows}
          size="middle"
          scroll={{ x: 920 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} câu`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  hasActiveFilters
                    ? 'Không có câu khớp bộ lọc — thử xóa bộ lọc hoặc đổi từ khóa.'
                    : 'Chưa có câu hỏi — nhấn Thêm câu hỏi để bắt đầu.'
                }
              />
            ),
          }}
          columns={[
            createSttColumn<QuestionRow>(tablePg),
            {
              title: 'Nội dung',
              dataIndex: 'content',
              key: 'content',
              ellipsis: true,
              width: 340,
              render: (text: string) => {
                const plain = stripHtmlLite(text) || text.replace(/<[^>]+>/g, ' ').trim();
                const show = plain.length > 160 ? `${plain.slice(0, 160)}…` : plain || '—';
                return (
                  <Tooltip
                    title={<div style={{ maxWidth: 420, maxHeight: 280, overflow: 'auto', whiteSpace: 'pre-wrap' }}>{text}</div>}
                  >
                    <Typography.Text style={{ fontSize: 13 }}>{show}</Typography.Text>
                  </Tooltip>
                );
              },
            },
            {
              title: 'Loại',
              dataIndex: 'type',
              key: 'type',
              width: 168,
              render: (t: string) => (
                <Tag color={TYPE_TAG_COLOR[t] || 'default'} style={{ margin: 0 }}>
                  {(QUESTION_TYPE_LABELS as Record<string, string>)[t] ?? t}
                </Tag>
              ),
            },
            {
              title: 'Độ khó',
              dataIndex: 'difficulty',
              key: 'difficulty',
              width: 108,
              render: (d: string) => (
                <Tag color={DIFFICULTY_TAG_COLOR[d] || 'default'} style={{ margin: 0 }}>
                  {(DIFFICULTY_LABELS as Record<string, string>)[d] ?? d}
                </Tag>
              ),
            },
            {
              title: 'Chủ đề',
              key: 'topic',
              ellipsis: true,
              width: 220,
              render: (_, r) => (
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {(r.topic?.category?.name ? `${r.topic.category.name} / ${r.topic.name}` : r.topic?.name) || '—'}
                </Typography.Text>
              ),
            },
            {
              title: 'Tags',
              key: 'tags',
              width: 200,
              render: (_, r) => (
                <Space size={[4, 4]} wrap style={{ maxWidth: 196 }}>
                  {r.questionTags?.length ? (
                    r.questionTags.map((qt) => (
                      <Tag key={qt.tag.id} style={{ margin: 0 }}>
                        {qt.tag.name}
                      </Tag>
                    ))
                  ) : (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      —
                    </Typography.Text>
                  )}
                </Space>
              ),
            },
            ...(canWrite || canDelete
              ? [
                  {
                    title: 'Thao tác',
                    key: 'actions',
                    width: 120,
                    fixed: 'right' as const,
                    render: (_: unknown, r: QuestionRow) => (
                      <DashboardActionBar
                        items={[
                          ...(canWrite
                            ? [
                                {
                                  key: 'edit',
                                  tooltip: 'Sửa',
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
                                  tooltip: 'Xóa',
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
                ]
              : []),
          ]}
        />
      </Card>

      <Modal
        title={
          <Space align="center" size={10}>
            <QuestionCircleOutlined style={{ color: '#1d8fcf', fontSize: 20 }} />
            <span style={{ fontWeight: 600 }}>{editing ? 'Sửa câu hỏi' : 'Thêm câu hỏi'}</span>
          </Space>
        }
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        width={1040}
        destroyOnClose
        okText={editing ? 'Lưu thay đổi' : 'Tạo câu hỏi'}
        cancelText="Đóng"
        okButtonProps={{ disabled: !canWrite }}
        styles={{
          body: {
            maxHeight: 'min(78vh, 720px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            paddingTop: 8,
          },
        }}
      >
        <Alert
          type="info"
          showIcon
          message="Gợi ý nhanh"
          description={
            <span>
              Chọn <strong>loại câu</strong> trước — form chỉ hiện phần liên quan. <strong>Nghe — trắc nghiệm</strong> có thêm file audio và thư viện media. Trắc nghiệm khác soạn phương án trên form; đáp án lưu dạng chữ cái{' '}
              <code style={{ fontSize: 12 }}>A</code>, <code style={{ fontSize: 12 }}>B</code>… <strong>Tự luận</strong> không cần phương án JSON.
            </span>
          }
          style={{ marginBottom: 20 }}
        />

        <Form
          form={form}
          layout="vertical"
          requiredMark="optional"
          colon={false}
          onValuesChange={(changed, all) => {
            if (Object.prototype.hasOwnProperty.call(changed, 'type')) {
              const t = all.type;
              if (usesMcFormType(t)) {
                const rows = form.getFieldValue('mcOptions') as { text?: string }[] | undefined;
                if (!Array.isArray(rows) || rows.length === 0) {
                  form.setFieldsValue({
                    mcOptions: DEFAULT_MC_ROWS(),
                    correctSingleIndex: 1,
                    correctMultiIndices: [1],
                  });
                }
              }
            }
          }}
        >
          <Typography.Text type="secondary" strong style={{ fontSize: 13, letterSpacing: '0.02em' }}>
            Bước 1 — Phân loại
          </Typography.Text>
          <Row gutter={[16, 8]} style={{ marginTop: 10 }}>
            <Col xs={24}>
              <Form.Item
                name="topicId"
                label={<span style={{ fontWeight: 500 }}>Chủ đề</span>}
                rules={[{ required: true, message: 'Chọn chủ đề' }]}
              >
                <Select
                  size="large"
                  showSearch
                  optionFilterProp="label"
                  options={topicOptions}
                  placeholder="Chọn danh mục / chủ đề"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="type"
                label={<span style={{ fontWeight: 500 }}>Loại câu</span>}
                rules={[{ required: true, message: 'Chọn loại' }]}
              >
                <Select
                  size="large"
                  placeholder="Chọn loại"
                  options={QUESTION_TYPES.map((x) => ({
                    value: x,
                    label: QUESTION_TYPE_LABELS[x] ?? x,
                  }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="difficulty"
                label={<span style={{ fontWeight: 500 }}>Độ khó</span>}
                rules={[{ required: true, message: 'Chọn độ khó' }]}
              >
                <Select
                  size="large"
                  placeholder="Chọn mức độ"
                  options={DIFFICULTIES.map((x) => ({
                    value: x,
                    label: DIFFICULTY_LABELS[x] ?? x,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider style={{ margin: '20px 0 16px' }} />

          <Typography.Text type="secondary" strong style={{ fontSize: 13, letterSpacing: '0.02em' }}>
            Bước 2 — Nội dung câu hỏi
          </Typography.Text>
          <Typography.Paragraph type="secondary" style={{ margin: '6px 0 10px', fontSize: 12 }}>
            Hiển thị cho học viên. Có thể dùng HTML nhẹ (in đậm, xuống dòng) nếu hệ thống hỗ trợ rich text.
          </Typography.Paragraph>
          <Form.Item name="content" label={null} rules={[{ required: true, message: 'Nhập nội dung câu hỏi' }]}>
            <Input.TextArea
              rows={5}
              placeholder="Nhập đề bài, đoạn văn hoặc câu hỏi trắc nghiệm…"
              showCount
              maxLength={20000}
              style={{ fontSize: 14, lineHeight: 1.55 }}
            />
          </Form.Item>

          {isListening && (
            <>
              <Divider style={{ margin: '18px 0 14px' }} />
              <Typography.Text type="secondary" strong style={{ fontSize: 13, letterSpacing: '0.02em' }}>
                File nghe (mediaUrls)
              </Typography.Text>
              <Typography.Paragraph type="secondary" style={{ margin: '6px 0 10px', fontSize: 12 }}>
                URL lưu trong câu hỏi để snapshot khi thi. Có thể chọn file đã có trong thư viện, tải mới, hoặc dán URL trực tiếp.
              </Typography.Paragraph>
              <Card
                size="small"
                variant="borderless"
                style={{
                  marginBottom: 4,
                  border: '1px solid rgba(29, 143, 207, 0.14)',
                  borderRadius: 10,
                  background: 'linear-gradient(180deg, rgba(29, 143, 207, 0.05) 0%, #fafbfc 100%)',
                }}
                styles={{ body: { padding: '12px 14px' } }}
              >
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  <Space wrap>
                    <Upload
                      showUploadList={false}
                      accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.webm"
                      customRequest={handleListeningUpload}
                      beforeUpload={(file) => {
                        const nameOk = /\.(mp3|wav|m4a|aac|ogg|flac|webm)$/i.test(file.name);
                        const typeOk = (file.type || '').startsWith('audio/');
                        if (!typeOk && !nameOk) {
                          message.error('Chỉ chấp nhận file âm thanh');
                          return Upload.LIST_IGNORE;
                        }
                        return true;
                      }}
                    >
                      <Button icon={<CloudUploadOutlined />}>Tải file âm thanh lên</Button>
                    </Upload>
                    <Button type="link" href="/dashboard/media" target="_blank" rel="noreferrer" style={{ paddingLeft: 0 }}>
                      Mở thư viện media
                    </Button>
                    <Button type="link" onClick={() => void loadAudioLibrary()} style={{ paddingLeft: 0 }}>
                      Làm mới danh sách
                    </Button>
                  </Space>
                  <Spin spinning={audioLibLoading}>
                    <Form.Item
                      label={<span style={{ fontWeight: 500 }}>Chọn từ thư viện</span>}
                      style={{ marginBottom: 0 }}
                    >
                      <Select
                        allowClear
                        showSearch
                        placeholder="Chọn file audio đã upload…"
                        optionFilterProp="label"
                        options={audioLibrary.map((m) => ({
                          value: m.url,
                          label: `${m.fileName}${m.mimeType ? ` (${m.mimeType})` : ''}`,
                        }))}
                        value={(() => {
                          const cur = (listeningUrlWatch ?? '').trim();
                          if (!cur) return undefined;
                          return audioLibrary.some((m) => m.url === cur) ? cur : undefined;
                        })()}
                        onChange={(url) => form.setFieldsValue({ listeningMediaUrl: (url as string) || '' })}
                        notFoundContent={audioLibLoading ? 'Đang tải…' : 'Chưa có file audio — hãy upload hoặc dán URL'}
                        style={{ width: '100%' }}
                      />
                    </Form.Item>
                  </Spin>
                  <Form.Item
                    name="listeningMediaUrl"
                    label={<span style={{ fontWeight: 500 }}>URL file audio</span>}
                    extra="Nếu URL không nằm trong danh sách trên, vẫn lưu bình thường khi bạn dán vào đây."
                  >
                    <Input
                      placeholder="https://… (MinIO / CDN sau upload)"
                      style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 13 }}
                    />
                  </Form.Item>
                </Space>
              </Card>
            </>
          )}

          {showStep3 && (
            <>
          <Divider style={{ margin: '20px 0 16px' }} />

          <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 10 }}>
            <Typography.Text type="secondary" strong style={{ fontSize: 13, letterSpacing: '0.02em' }}>
              {isMcBuilder ? 'Bước 3 — Phương án & đáp án' : 'Bước 3 — Phương án & đáp án (JSON)'}
            </Typography.Text>
            {isMcBuilder ? (
              <Alert
                type="success"
                showIcon
                message="Trắc nghiệm"
                description="Nhập nội dung từng phương án (A, B, C… là nhãn hiển thị khi làm bài). Chọn đáp án đúng bằng radio (một đáp án) hoặc checkbox (nhiều đáp án); khi lưu, đáp án được ghi dạng chữ cái."
              />
            ) : (
              <Alert
                type="warning"
                showIcon
                message="Gợi ý định dạng JSON"
                description={
                  <ul style={{ margin: '4px 0 0', paddingLeft: 18, marginBottom: 0 }}>
                    <li>
                      <strong>Phương án:</strong> mảng chuỗi, ví dụ{' '}
                      <code style={{ fontSize: 12 }}>{'["A","B","C","D"]'}</code>
                    </li>
                    <li>
                      <strong>Đáp án đúng:</strong> chuỗi <code style={{ fontSize: 12 }}>&quot;B&quot;</code> hoặc mảng{' '}
                      <code style={{ fontSize: 12 }}>[&quot;A&quot;,&quot;C&quot;]</code> khi nhiều đáp án
                    </li>
                  </ul>
                }
              />
            )}
          </Space>

          {isMcBuilder ? (
            <Card
              size="small"
              variant="borderless"
              style={{
                background: 'linear-gradient(180deg, rgba(29, 143, 207, 0.04) 0%, #f8fafc 100%)',
                border: '1px solid rgba(29, 143, 207, 0.12)',
                borderRadius: 10,
              }}
              styles={{ body: { padding: '12px 14px 8px' } }}
            >
              <Form.List name="mcOptions">
                {(fields, { add, remove }) => (
                  <>
                    {fields.map((field, index) => {
                      const { key, name, ...restField } = field;
                      return (
                      <Space key={key} align="baseline" style={{ display: 'flex', width: '100%', marginBottom: 8 }}>
                        <Typography.Text type="secondary" style={{ minWidth: 28, flexShrink: 0 }}>
                          {optionLetter(index)}.
                        </Typography.Text>
                        <Form.Item
                          {...restField}
                          name={[name, 'text']}
                          rules={[{ required: true, message: 'Nhập phương án' }]}
                          style={{ flex: 1, marginBottom: 0 }}
                        >
                          <Input placeholder={`Nội dung phương án ${optionLetter(index)}`} />
                        </Form.Item>
                        {fields.length > 2 && (
                          <Button
                            type="text"
                            danger
                            size="small"
                            icon={<MinusCircleOutlined />}
                            onClick={() => {
                              remove(name);
                              form.setFieldsValue({
                                correctSingleIndex: 0,
                                correctMultiIndices: [0],
                              });
                            }}
                            aria-label="Xóa phương án"
                          />
                        )}
                      </Space>
                      );
                    })}
                    <Form.Item style={{ marginBottom: 12 }}>
                      <Button type="dashed" onClick={() => add({ text: '' })} block icon={<PlusOutlined />}>
                        Thêm phương án
                      </Button>
                    </Form.Item>
                  </>
                )}
              </Form.List>
              {isMcSingle ? (
                <Form.Item
                  name="correctSingleIndex"
                  label={<span style={{ fontWeight: 500 }}>Đáp án đúng</span>}
                  rules={[
                    {
                      validator: async (_, val) => {
                        if (val === undefined || val === null || val === '') {
                          throw new Error('Chọn một đáp án');
                        }
                        const n = Number(val);
                        if (!Number.isInteger(n) || n < 0) {
                          throw new Error('Chọn một đáp án');
                        }
                      },
                    },
                  ]}
                >
                  <Radio.Group>
                    <Space direction="vertical" size={6}>
                      {(mcOptionsWatch ?? []).map((row, i) => {
                        const letter = optionLetter(i);
                        const preview = truncatePreview(stripHtmlLite(row?.text ?? ''), 56);
                        return (
                          <Radio key={i} value={i}>
                            <strong>{letter}.</strong>{' '}
                            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                              {preview}
                            </Typography.Text>
                          </Radio>
                        );
                      })}
                    </Space>
                  </Radio.Group>
                </Form.Item>
              ) : (
                <Form.Item
                  name="correctMultiIndices"
                  label={<span style={{ fontWeight: 500 }}>Đáp án đúng (có thể chọn nhiều)</span>}
                  rules={[
                    {
                      required: true,
                      type: 'array',
                      min: 1,
                      message: 'Chọn ít nhất một đáp án',
                    },
                  ]}
                >
                  <Checkbox.Group>
                    <Space direction="vertical" size={6}>
                      {(mcOptionsWatch ?? []).map((row, i) => {
                        const letter = optionLetter(i);
                        const preview = truncatePreview(stripHtmlLite(row?.text ?? ''), 56);
                        return (
                          <Checkbox key={i} value={i}>
                            <strong>{letter}.</strong>{' '}
                            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                              {preview}
                            </Typography.Text>
                          </Checkbox>
                        );
                      })}
                    </Space>
                  </Checkbox.Group>
                </Form.Item>
              )}
            </Card>
          ) : (
            <Card
              size="small"
              variant="borderless"
              style={{
                background: 'linear-gradient(180deg, rgba(29, 143, 207, 0.04) 0%, #f8fafc 100%)',
                border: '1px solid rgba(29, 143, 207, 0.12)',
                borderRadius: 10,
              }}
              styles={{ body: { padding: '12px 14px 4px' } }}
            >
              <Form.Item
                name="optionsRaw"
                label={
                  <span>
                    Danh sách phương án <Typography.Text type="secondary">({'["A","B","C","D"]'})</Typography.Text>
                  </span>
                }
                rules={[{ required: true, message: 'Nhập JSON phương án' }]}
              >
                <Input.TextArea
                  rows={4}
                  placeholder='["A","B","C","D"]'
                  style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 13, lineHeight: 1.5 }}
                />
              </Form.Item>
              <Form.Item
                name="correctAnswerRaw"
                label={
                  <span>
                    Đáp án đúng <Typography.Text type="secondary">(&quot;B&quot; hoặc mảng [&quot;A&quot;,&quot;C&quot;])</Typography.Text>
                  </span>
                }
                rules={[{ required: true, message: 'Nhập JSON đáp án đúng' }]}
              >
                <Input.TextArea
                  rows={2}
                  placeholder='"B"  hoặc  ["A","C"]'
                  style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 13, lineHeight: 1.5 }}
                />
              </Form.Item>
            </Card>
          )}
            </>
          )}

          <Divider style={{ margin: '22px 0 14px' }} />

          <Typography.Text type="secondary" strong style={{ fontSize: 13, letterSpacing: '0.02em' }}>
            Tùy chọn — Rubric, giải thích, nhãn
          </Typography.Text>
          <Typography.Paragraph type="secondary" style={{ margin: '6px 0 12px', fontSize: 12 }}>
            {showSampleAnswer
              ? 'Đáp án mẫu / rubric dùng khi chấm tự luận; lời giải và tag tuỳ chọn.'
              : 'Lời giải và tag có thể bỏ trống. Rubric chỉ hiện với loại tự luận.'}
          </Typography.Paragraph>
          {showSampleAnswer && (
            <Form.Item
              name="sampleAnswer"
              label={<span style={{ fontWeight: 500 }}>Đáp án mẫu / Rubric (tự luận)</span>}
            >
              <Input.TextArea rows={3} placeholder="Gợi ý chấm điểm hoặc đáp án tham khảo…" />
            </Form.Item>
          )}
          <Form.Item name="explanation" label={<span style={{ fontWeight: 500 }}>Lời giải chi tiết</span>}>
            <Input.TextArea rows={3} placeholder="Hiển thị sau khi nộp bài (nếu cấu hình đề cho phép)…" />
          </Form.Item>
          <Form.Item name="tagIds" label={<span style={{ fontWeight: 500 }}>Tags</span>}>
            <Select
              mode="multiple"
              allowClear
              size="large"
              options={tags.map((t) => ({ value: t.id, label: t.name }))}
              placeholder="Gắn nhãn để lọc và báo cáo"
              optionFilterProp="label"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
