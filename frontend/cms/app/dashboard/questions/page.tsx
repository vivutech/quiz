'use client';

import {
  AuditOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  CloudUploadOutlined,
  DeleteOutlined,
  EditOutlined,
  BarChartOutlined,
  EyeOutlined,
  FileExcelOutlined,
  FilterOutlined,
  HistoryOutlined,
  MinusCircleOutlined,
  PartitionOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SendOutlined,
  StopOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import {
  App,
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Divider,
  Empty,
  Form,
  Input,
  InputNumber,
  Collapse,
  Descriptions,
  Modal,
  Popover,
  Progress,
  Radio,
  Row,
  Select,
  Space,
  Spin,
  Statistic,
  Tabs,
  Slider,
  Table,
  Tag,
  Tooltip,
  Typography,
  Upload,
} from 'antd';
import type { UploadProps } from 'antd';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import FormRichTextEditor from '@/components/editor/FormRichTextEditor';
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
import { parseTsktExcel, TSKT_EXCEL_COLUMN_MAP, type TsktParseResult } from '@/lib/excel-tskt-import';
import { topicSelectOptions, topicsInCategory } from '@/lib/topic-select-options';
import { useTaxonomyLabels } from '@/lib/public-config';
import type { CategoryRow, LevelOption, QuestionRow, TagRow, TopicOption } from '@/models';

type QuestionDetail = QuestionRow & {
  options?: unknown;
  correctAnswer?: unknown;
  mediaUrls?: unknown;
  sampleAnswer?: string;
  /** Legacy structured rubric — readonly for backward-compat (form uses sampleAnswer only). */
  gradingRubric?: unknown;
  explanation?: string;
};

// ── Duplicate-detection response types ────────────────────────────────────────

type DupPreviewItem = {
  id: string;
  sourceQuestionId: string | null;
  preview: string;
  createdAt?: string;
};

/** Group returned by `duplicateById` (same sourceQuestionId on multiple rows). */
type DupIdGroup = {
  sourceQuestionId: string | null;
  count: number;
  items: DupPreviewItem[];
};

/** Group returned by `duplicateByFingerprint` (identical content/options hash). */
type DupFingerprintGroup = {
  fingerprint: string;
  count: number;
  items: DupPreviewItem[];
};

type DupFuzzyPair = {
  a: { id: string; sourceQuestionId: string | null; preview: string };
  b: { id: string; sourceQuestionId: string | null; preview: string };
  similarity: number;
};

type DupCheckResult = {
  meta: {
    mode: string;
    topicId: string | null;
    threshold: number;
    scanned: number;
    truncated: boolean;
    maxN: number;
    maxPairs: number;
  };
  duplicateById: DupIdGroup[];
  duplicateByFingerprint: DupFingerprintGroup[];
  fuzzyPairs: DupFuzzyPair[];
};

function parseDecimalToPercent(v: number | string | null | undefined): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'string' ? Number(v) : v;
  if (!Number.isFinite(n)) return null;
  // Heuristic: nếu DB lưu dạng 0..1 thì nhân 100, nếu lưu sẵn dạng % thì giữ nguyên.
  return n <= 1 ? n * 100 : n;
}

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

function buildIdCounts(ids: string[]) {
  const m = new Map<string, number>();
  for (const raw of ids) {
    const id = (raw || '').trim();
    if (!id) continue;
    m.set(id, (m.get(id) || 0) + 1);
  }
  return m;
}

function duplicatesFromCounts(m: Map<string, number>) {
  return [...m.entries()]
    .filter(([, c]) => c > 1)
    .map(([id, count]) => ({ id, count }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

function computeInitialPreviewOrder(
  rows: { sheetRow: number; sourceQuestionId: string }[],
  existingIds: Set<string>,
) {
  const counts = buildIdCounts(rows.map((r) => r.sourceQuestionId));
  const score = (r: { sheetRow: number; sourceQuestionId: string }) => {
    const id = (r.sourceQuestionId || '').trim();
    const missing = !id;
    const dupInFile = id ? (counts.get(id) || 0) > 1 : false;
    const dupInDb = id ? existingIds.has(id) : false;
    // Ưu tiên cảnh báo lên đầu khi vừa load file.
    return (missing ? 4 : 0) + (dupInFile ? 2 : 0) + (dupInDb ? 1 : 0);
  };
  return [...rows]
    .sort((a, b) => {
      const sa = score(a);
      const sb = score(b);
      if (sa !== sb) return sb - sa;
      return a.sheetRow - b.sheetRow;
    })
    .map((x) => x.sheetRow);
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
  const { message } = App.useApp();
  const searchParams = useSearchParams();
  /** Nhãn 3 tầng phân loại — bảo hiểm: Lĩnh vực / Nghiệp vụ / Loại hình. */
  const tax = useTaxonomyLabels();

  // Reset table horizontal scroll on mount — prevent browser scroll restoration
  // from leaving the table mid-scroll on page revisit.
  useEffect(() => {
    // Two rAF frames: first for React commit, second for browser scroll restore.
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        document.querySelectorAll('.ant-table-content').forEach((el) => {
          (el as HTMLElement).scrollLeft = 0;
        });
      }),
    );
    return () => cancelAnimationFrame(id);
  }, []);

  const [rows, setRows] = useState<QuestionRow[]>([]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [tags, setTags] = useState<TagRow[]>([]);
  const [levels, setLevels] = useState<LevelOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionRow | null>(null);
  const editingId = editing?.id ?? null;
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailQuestion, setDetailQuestion] = useState<QuestionDetail | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsQuestion, setStatsQuestion] = useState<
    Pick<QuestionDetail, 'id' | 'usageCount' | 'correctRate' | 'statsByExams' | 'statsByStudents'> | null
  >(null);
  const [searchText, setSearchText] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState<string | undefined>();
  const [filterTopicId, setFilterTopicId] = useState<string | undefined>();
  const [filterChapterId, setFilterChapterId] = useState<string | undefined>();
  const [filterChapterOptions, setFilterChapterOptions] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    const tid = searchParams.get('topicId');
    if (tid) setFilterTopicId(tid);
  }, [searchParams]);

  // P-B/P-C: Deep-link `?action=create&topicId=X&chapterId=Y` để mở form Thêm câu
  // với môn/chương đã pre-fill. Dùng khi user bấm "+ Thêm câu" từ trang chi tiết môn.
  const [deepLinkPrefill, setDeepLinkPrefill] = useState<{ topicId?: string; chapterId?: string } | null>(null);

  // P-C: Form mode — "quick" (4 fields, default) vs "full" (all fields, như cũ)
  const [formMode, setFormMode] = useState<'quick' | 'full'>('quick');
  useEffect(() => {
    const action = searchParams.get('action');
    if (action !== 'create') return;
    const tid = searchParams.get('topicId') ?? undefined;
    const cid = searchParams.get('chapterId') ?? undefined;
    setDeepLinkPrefill({ topicId: tid, chapterId: cid });
    // Open create modal — defer to next tick to ensure state setters from
    // siblings landed first.
    setTimeout(() => {
      setEditing(null);
      setOpen(true);
    }, 50);
  }, [searchParams]);
  useEffect(() => {
    const tagId = searchParams.get('tagId');
    const tagIdsRaw = searchParams.get('tagIds');
    if (tagId) {
      setFilterTagIds([tagId]);
      return;
    }
    if (tagIdsRaw) {
      const ids = tagIdsRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (ids.length) setFilterTagIds(ids);
    }
  }, [searchParams]);
  const [filterType, setFilterType] = useState<string | undefined>();
  const [filterDifficulty, setFilterDifficulty] = useState<string | undefined>();
  const [filterLevelId, setFilterLevelId] = useState<string | undefined>();
  const [filterTagIds, setFilterTagIds] = useState<string[]>([]);
  const [filterAssigned, setFilterAssigned] = useState<'assigned' | 'unassigned' | undefined>();
  /** Phase 5 (AI authoring) — Nguồn: Người soạn / AI sinh. */
  const [filterOrigin, setFilterOrigin] = useState<'HUMAN' | 'AI_GENERATED' | undefined>();
  /** Phase 5 — preset tab "AI chờ duyệt" bật cả filterOrigin=AI_GENERATED lẫn lifecycleState=IN_REVIEW. */
  const [aiPendingOnly, setAiPendingOnly] = useState(false);
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [importCategoryId, setImportCategoryId] = useState<string | undefined>();
  const [importTopicId, setImportTopicId] = useState<string | undefined>();
  const [importOnlyActionA, setImportOnlyActionA] = useState(true);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<TsktParseResult | null>(null);
  const [importDraftOk, setImportDraftOk] = useState<TsktParseResult['ok']>([]);
  const [importPreviewOrder, setImportPreviewOrder] = useState<number[]>([]);
  const [importParsing, setImportParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
  const [dupOpen, setDupOpen] = useState(false);
  const [dupLoading, setDupLoading] = useState(false);
  const [dupThreshold, setDupThreshold] = useState(0.85);
  const [dupMode, setDupMode] = useState<'all' | 'id' | 'fingerprint' | 'fuzzy'>('all');
  const [dupResult, setDupResult] = useState<DupCheckResult | null>(null);
  const [dupCategoryId, setDupCategoryId] = useState<string | undefined>(undefined);
  const [dupTopicId, setDupTopicId] = useState<string | undefined>(undefined);
  const [dupResolveOpen, setDupResolveOpen] = useState(false);
  const [dupResolving, setDupResolving] = useState(false);
  const [dupResolveStrategy, setDupResolveStrategy] = useState<'null' | 'suffix'>('null');
  const [dupResolveGroup, setDupResolveGroup] = useState<DupIdGroup | null>(null);
  const [dupResolveCanonicalId, setDupResolveCanonicalId] = useState<string | null>(null);
  const [dupResolveProgress, setDupResolveProgress] = useState({ done: 0, total: 0 });
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['questions:write']);
  const canDelete = hasPerms(['questions:delete']);
  const canReview = hasPerms(['questions:review']);
  const [form] = Form.useForm<{
    categoryId?: string;
    topicId: string;
    chapterId?: string;
    type: string;
    difficulty: string;
    levelId?: string;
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
  const formCategoryId = Form.useWatch('categoryId', form);
  // Note: state/form field tên giữ là `topicId` để tương thích với URL query param
  // `?topicId=` (deep links, FE legacy code) và form field name. Ngữ nghĩa = subjectId
  // sau Phase 5b — backend API alias `?subjectId=` cũng work; rename FE side là CQ-8
  // cosmetic-only, không cần thiết.
  const formTopicId = Form.useWatch('topicId', form);
  const formQuestionType = Form.useWatch('type', form);

  // Phase 3 — Chapters auto-load theo filter Subject (list page filter)
  useEffect(() => {
    if (!filterTopicId) {
      setFilterChapterOptions([]);
      return;
    }
    apiFetch<{ items: { id: string; code: string; name: string; isDefault: boolean }[] }>(
      `/chapters?subjectId=${filterTopicId}&status=ACTIVE`,
    )
      .then((res) => {
        setFilterChapterOptions(
          res.items.map((c) => ({
            value: c.id,
            label: `${c.code} — ${c.name}${c.isDefault ? ' (mặc định)' : ''}`,
          })),
        );
      })
      .catch(() => setFilterChapterOptions([]));
  }, [filterTopicId]);

  // Phase 3 — Chapters tự load theo topicId (môn học) đã chọn trong form
  const [chapterOptions, setChapterOptions] = useState<{ value: string; label: string }[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  useEffect(() => {
    if (!formTopicId) {
      setChapterOptions([]);
      return;
    }
    setChaptersLoading(true);
    apiFetch<{ items: { id: string; code: string; name: string; isDefault: boolean; questionCount: number }[] }>(
      `/chapters?subjectId=${formTopicId}&status=ACTIVE`,
    )
      .then((res) => {
        setChapterOptions(
          res.items.map((c) => ({
            value: c.id,
            label: `${c.code} — ${c.name}${c.isDefault ? ' (mặc định)' : ''}`,
          })),
        );
      })
      .catch(() => setChapterOptions([]))
      .finally(() => setChaptersLoading(false));
  }, [formTopicId]);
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

  /** Mở modal tạo mới: setFieldsValue sau khi <Form> đã mount. */
  useEffect(() => {
    if (!open || editing !== null) return;
    form.resetFields();
    form.setFieldsValue({
      optionsRaw: '["A","B","C","D"]',
      correctAnswerRaw: '"B"',
      mcOptions: DEFAULT_MC_ROWS(),
      correctSingleIndex: 1,
      correctMultiIndices: [1],
      listeningMediaUrl: '',
      tagIds: [],
      // P-C: Pre-fill môn/chương khi đến từ deep-link (trang chi tiết môn)
      ...(deepLinkPrefill?.topicId ? { topicId: deepLinkPrefill.topicId } : {}),
      ...(deepLinkPrefill?.chapterId ? { chapterId: deepLinkPrefill.chapterId } : {}),
      type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
    });
    // P-C: nếu prefill có topicId, resolve categoryId từ topic.category.id
    if (deepLinkPrefill?.topicId) {
      const topic = topics.find((t) => t.id === deepLinkPrefill.topicId);
      const catId = topic?.category?.id;
      if (catId) form.setFieldsValue({ categoryId: catId });
    }
  }, [open, editing, form, deepLinkPrefill, topics]);

  /** Mở modal sửa: tải chi tiết rồi setFieldsValue khi Form đã gắn instance. */
  useEffect(() => {
    if (!open || !editingId) return;
    let cancelled = false;
    form.resetFields();
    void apiFetch<
      QuestionRow & {
        options?: unknown;
        correctAnswer?: unknown;
        mediaUrls?: unknown;
        sampleAnswer?: string;
        explanation?: string;
        chapterId?: string | null;
      }
    >(`/questions/${editingId}`)
      .then((q) => {
        if (cancelled) return;
        const full = rowsRef.current.find((x) => x.id === editingId);
        const mcExtra = mcFieldsFromApi(q.type, q.options, q.correctAnswer);
        const rawUrls = q.mediaUrls;
        const urls = Array.isArray(rawUrls) ? rawUrls.filter((x): x is string => typeof x === 'string') : [];
        form.setFieldsValue({
          categoryId: (q as QuestionRow).topic?.category?.id ?? full?.topic?.category?.id,
          topicId: q.topicId,
          chapterId: q.chapterId ?? undefined,
          type: q.type,
          difficulty: q.difficulty,
          levelId: q.levelId ?? undefined,
          content: q.content,
          optionsRaw: q.options !== undefined ? safeJsonStringify(q.options) : '',
          correctAnswerRaw: q.correctAnswer !== undefined ? safeJsonStringify(q.correctAnswer) : '',
          sampleAnswer: q.sampleAnswer,
          explanation: q.explanation,
          listeningMediaUrl: urls[0] ?? '',
          tagIds: full?.questionTags?.map((qt) => qt.tag.id) || [],
          ...mcExtra,
        });
      })
      .catch((e) => {
        if (!cancelled) message.error(e instanceof Error ? e.message : 'Không tải được câu hỏi');
      });
    return () => {
      cancelled = true;
    };
  }, [open, editingId, form, message]);

  const loadMeta = useCallback(async () => {
    try {
      const [c, t, g, lv] = await Promise.all([
        apiFetch<CategoryRow[]>('/categories'),
        apiFetch<TopicOption[]>('/topics'),
        apiFetch<TagRow[]>('/tags'),
        apiFetch<LevelOption[]>('/levels'),
      ]);
      setCategories(c);
      setTopics(t);
      setTags(g);
      setLevels([...lv].sort((a, b) => a.orderIndex - b.orderIndex));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được danh mục/môn học/tags');
    }
  }, [message]);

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
  }, [message]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  /** Khi dupTopicId thay đổi (chọn môn học hoặc mở từ bộ lọc), đồng bộ danh mục theo môn học. */
  useEffect(() => {
    if (!dupTopicId || !topics.length) return;
    const cat = topics.find((t) => t.id === dupTopicId)?.category?.id;
    if (cat) setDupCategoryId(cat);
  }, [dupTopicId, topics]);

  useEffect(() => {
    load();
  }, [load]);

  const importExistingIds = useMemo(() => {
    return new Set(
      (rows || [])
        .map((r) => (r.sourceQuestionId || '').trim())
        .filter((x) => x.length > 0),
    );
  }, [rows]);

  useEffect(() => {
    if (!importOpen || !importFile) return;
    let cancelled = false;
    setImportParsing(true);
    parseTsktExcel(importFile, { onlyActionA: importOnlyActionA })
      .then((r) => {
        if (!cancelled) {
          setImportResult(r);
          setImportDraftOk(r.ok || []);
          setImportPreviewOrder(computeInitialPreviewOrder(r.ok || [], importExistingIds));
        }
      })
      .catch((e) => {
        if (!cancelled) {
          message.error(e instanceof Error ? e.message : 'Không đọc được file Excel');
          setImportResult(null);
          setImportDraftOk([]);
          setImportPreviewOrder([]);
        }
      })
      .finally(() => {
        if (!cancelled) setImportParsing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [importExistingIds, importFile, importOnlyActionA, importOpen]);

  const openImportModal = () => {
    setImportCategoryId(undefined);
    setImportTopicId(undefined);
    setImportOnlyActionA(true);
    setImportFile(null);
    setImportResult(null);
    setImportDraftOk([]);
    setImportPreviewOrder([]);
    setImportProgress({ done: 0, total: 0 });
    setImportOpen(true);
  };

  const runDuplicateScan = async (overrideTopicId?: string) => {
    setDupLoading(true);
    try {
      const qs = new URLSearchParams();
      const effectiveTopicId = overrideTopicId ?? dupTopicId ?? filterTopicId;
      if (effectiveTopicId) qs.set('topicId', effectiveTopicId);
      qs.set('mode', dupMode);
      qs.set('threshold', String(dupThreshold));
      qs.set('maxN', '600');
      qs.set('maxPairs', '250');
      const res = await apiFetch<DupCheckResult>(`/questions/duplicates?${qs.toString()}`);
      setDupResult(res);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không quét được trùng lặp');
      setDupResult(null);
    } finally {
      setDupLoading(false);
    }
  };

  const openResolveDupId = (group: DupIdGroup) => {
    setDupResolveGroup(group);
    const firstId = (group?.items?.[0]?.id as string | undefined) || null;
    setDupResolveCanonicalId(firstId);
    setDupResolveStrategy('null');
    setDupResolveProgress({ done: 0, total: 0 });
    setDupResolveOpen(true);
  };

  const runResolveDupId = async () => {
    if (!dupResolveGroup?.sourceQuestionId) {
      message.error('Thiếu Question ID');
      return;
    }
    const canonicalId = dupResolveCanonicalId;
    if (!canonicalId) {
      message.error('Chọn câu canonical');
      return;
    }
    const items: { id: string }[] = dupResolveGroup.items || [];
    const toFix = items.filter((x) => x.id && x.id !== canonicalId);
    if (!toFix.length) {
      message.info('Không có câu nào cần resolve');
      setDupResolveOpen(false);
      return;
    }
    // Existing ids để tránh suffix trùng.
    const existing = new Set(
      (rows || [])
        .map((r) => (r.sourceQuestionId || '').trim())
        .filter((x) => x.length > 0),
    );
    const base = String(dupResolveGroup.sourceQuestionId).trim();
    setDupResolving(true);
    setDupResolveProgress({ done: 0, total: toFix.length });
    let done = 0;
    try {
      for (let i = 0; i < toFix.length; i++) {
        const id = toFix[i].id;
        if (dupResolveStrategy === 'null') {
          await apiFetch(`/questions/${id}`, { method: 'PATCH', body: JSON.stringify({ sourceQuestionId: null }) });
        } else {
          let k = i + 2;
          // Retry một vài lần nếu bị trùng.
          for (let tries = 0; tries < 20; tries++) {
            const next = `${base}~${k}`;
            if (existing.has(next)) {
              k += 1;
              continue;
            }
            try {
              await apiFetch(`/questions/${id}`, { method: 'PATCH', body: JSON.stringify({ sourceQuestionId: next }) });
              existing.add(next);
              break;
            } catch (e) {
              // Nếu backend báo trùng (unique), tăng suffix và thử lại.
              const msg = e instanceof Error ? e.message : String(e);
              if (msg.includes('không được trùng') || msg.includes('P2002') || msg.toLowerCase().includes('unique')) {
                k += 1;
                continue;
              }
              throw e;
            }
          }
        }
        done += 1;
        setDupResolveProgress({ done, total: toFix.length });
      }
      message.success(`Đã resolve ${done}/${toFix.length} câu trùng ID`);
      setDupResolveOpen(false);
      // Refresh dữ liệu để state & scan cập nhật.
      await load();
      await runDuplicateScan();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Resolve thất bại');
    } finally {
      setDupResolving(false);
    }
  };

  const importDraftCounts = useMemo(() => buildIdCounts(importDraftOk.map((r) => r.sourceQuestionId)), [importDraftOk]);

  const importDuplicateIdsInFile = useMemo(() => {
    return [...importDraftCounts.entries()]
      .filter(([id, c]) => id && c > 1)
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  }, [importDraftCounts]);

  const importDuplicateIdsInDb = useMemo(() => {
    const ids = importDraftOk
      .map((r) => (r.sourceQuestionId || '').trim())
      .filter((id) => id && importExistingIds.has(id));
    return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
  }, [importDraftOk, importExistingIds]);

  const importSortedDraftOk = useMemo(() => {
    // Khi người dùng đang sửa ID, KHÔNG tự động sắp lại để tránh “nhảy dòng”.
    // Thứ tự preview chỉ được set lúc mới load file (cảnh báo lên đầu), và giữ nguyên.
    if (!importPreviewOrder.length) return importDraftOk;
    const byRow = new Map(importDraftOk.map((r) => [r.sheetRow, r] as const));
    const ordered: (typeof importDraftOk) = [];
    for (const sheetRow of importPreviewOrder) {
      const r = byRow.get(sheetRow);
      if (r) ordered.push(r);
      byRow.delete(sheetRow);
    }
    const rest = [...byRow.values()].sort((a, b) => a.sheetRow - b.sheetRow);
    return [...ordered, ...rest];
  }, [importDraftOk, importPreviewOrder]);

  const updateDraftSourceId = (sheetRow: number, next: string) => {
    const v = next.toUpperCase().replace(/\s+/g, '').trim();
    setImportDraftOk((prev) =>
      prev.map((r) => (r.sheetRow === sheetRow ? { ...r, sourceQuestionId: v } : r)),
    );
  };

  const removeImportRow = (sheetRow: number) => {
    setImportDraftOk((prev) => prev.filter((r) => r.sheetRow !== sheetRow));
    setImportPreviewOrder((prev) => prev.filter((x) => x !== sheetRow));
  };

  const runTsktImport = async () => {
    if (!importTopicId || !importDraftOk.length) {
      message.warning('Chọn môn học và file có ít nhất một dòng hợp lệ');
      return;
    }
    const missingIds = importDraftOk.filter((r) => !(r.sourceQuestionId || '').trim());
    if (missingIds.length) {
      message.error(`Có ${missingIds.length} dòng chưa có Question ID — nhập trước khi import.`);
      return;
    }
    if (importDuplicateIdsInFile.length) {
      message.error('Question ID đang bị trùng trong file — hãy sửa trước khi import.');
      return;
    }
    if (importDuplicateIdsInDb.length) {
      message.error('Question ID đang bị trùng với hệ thống (DB) — hãy sửa trước khi import.');
      return;
    }
    setImporting(true);
    const items = [...importDraftOk].sort((a, b) => a.sheetRow - b.sheetRow);
    const total = items.length;
    setImportProgress({ done: 0, total });
    let done = 0;
    for (const row of items) {
      try {
        await apiFetch('/questions', {
          method: 'POST',
          body: JSON.stringify({
            topicId: importTopicId,
            type: row.type,
            difficulty: row.difficulty,
            content: row.content,
            sourceQuestionId: row.sourceQuestionId?.trim() ? row.sourceQuestionId.trim() : undefined,
            poolPath: row.poolPath?.trim() ? row.poolPath.trim() : undefined,
            options: row.options,
            correctAnswer: row.correctAnswer,
          }),
        });
        done += 1;
        setImportProgress({ done, total });
      } catch (e) {
        message.error(`Dòng Excel ${row.sheetRow}: ${e instanceof Error ? e.message : 'Lỗi'}`);
        break;
      }
    }
    if (done === total) {
      message.success(`Đã import ${done} câu`);
      setImportOpen(false);
      load();
    } else if (done > 0) {
      message.warning(`Đã import ${done}/${total} câu trước khi dừng lỗi`);
      load();
    }
    setImporting(false);
  };

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const tagSet = new Set(filterTagIds);
    return rows.filter((r) => {
      if (q) {
        const plain = stripHtmlLite(r.content).toLowerCase();
        if (!plain.includes(q) && !r.content.toLowerCase().includes(q)) return false;
      }
      if (filterTopicId) {
        if (r.topicId !== filterTopicId) return false;
      } else if (filterCategoryId && r.topic?.category?.id !== filterCategoryId) {
        return false;
      }
      if (filterChapterId && r.chapterId !== filterChapterId) return false;
      if (filterType && r.type !== filterType) return false;
      if (filterDifficulty && r.difficulty !== filterDifficulty) return false;
      if (filterLevelId) {
        if (filterLevelId === '__NONE__' ? r.levelId : r.levelId !== filterLevelId) return false;
      }
      if (tagSet.size) {
        const hasTag = r.questionTags?.some((qt) => tagSet.has(qt.tag.id));
        if (!hasTag) return false;
      }
      if (filterAssigned === 'assigned' && !r.isLockedNow) return false;
      if (filterAssigned === 'unassigned' && r.isLockedNow) return false;
      // Phase 5 (AI authoring) — tab "AI chờ duyệt" ưu tiên hơn filterOrigin
      // thường (bật cả 2 điều kiện origin=AI_GENERATED và lifecycleState=IN_REVIEW).
      if (aiPendingOnly) {
        if ((r.origin ?? 'HUMAN') !== 'AI_GENERATED') return false;
        if (r.lifecycleState !== 'IN_REVIEW') return false;
      } else if (filterOrigin && (r.origin ?? 'HUMAN') !== filterOrigin) {
        return false;
      }
      return true;
    });
  }, [
    rows,
    searchText,
    filterCategoryId,
    filterTopicId,
    filterChapterId,
    filterType,
    filterDifficulty,
    filterLevelId,
    filterTagIds,
    filterAssigned,
    filterOrigin,
    aiPendingOnly,
  ]);

  /** Thống kê nhanh trên toàn bộ `rows` (không phụ thuộc bộ lọc) — dùng để hiển thị pill clickable. */
  const stats = useMemo(() => {
    const byType = new Map<string, number>();
    const byDifficulty = new Map<string, number>();
    let assigned = 0;
    let aiGenerated = 0;
    let aiPending = 0;
    for (const r of rows) {
      byType.set(r.type, (byType.get(r.type) || 0) + 1);
      byDifficulty.set(r.difficulty, (byDifficulty.get(r.difficulty) || 0) + 1);
      if (r.isLockedNow) assigned += 1;
      if (r.origin === 'AI_GENERATED') {
        aiGenerated += 1;
        if (r.lifecycleState === 'IN_REVIEW') aiPending += 1;
      }
    }
    return {
      total: rows.length,
      byType,
      byDifficulty,
      assigned,
      unassigned: rows.length - assigned,
      aiGenerated,
      aiPending,
    };
  }, [rows]);

  const rowById = useMemo(() => {
    return new Map(rows.map((r) => [r.id, r] as const));
  }, [rows]);

  const getQuestionLockedMessage = (r?: Pick<QuestionRow, 'isLockedNow' | 'assignmentCount'> | null) => {
    if (!r?.isLockedNow) return null;
    return 'Câu hỏi đang được dùng trong đề và đề đang trong thời gian làm bài, không thể cập nhật hoặc xóa';
  };

  const renderDuplicateQuestionCell = (item: DupPreviewItem) => {
    const row = rowById.get(item.id);
    const raw = row?.content ?? item.preview ?? item.id;
    const plain = stripHtmlLite(raw);
    const topicLabel = row?.topic?.category?.name ? `${row.topic.category.name} / ${row.topic.name}` : row?.topic?.name;
    const difficultyLabel = row?.difficulty
      ? (DIFFICULTY_LABELS as Record<string, string>)[row.difficulty] ?? row.difficulty
      : null;
    const typeLabel = row?.type ? (QUESTION_TYPE_LABELS as Record<string, string>)[row.type] ?? row.type : null;
    return (
      <Space direction="vertical" size={8} style={{ width: '100%' }}>
        <Tooltip title={<div style={{ maxWidth: 560, whiteSpace: 'pre-wrap' }}>{raw}</div>}>
          <Typography.Text style={{ fontSize: 12, lineHeight: 1.65 }}>
            {truncatePreview(plain || raw, 160)}
          </Typography.Text>
        </Tooltip>
        <Space wrap size={[6, 6]}>
          <Tag style={{ margin: 0 }}>ID hệ thống: {item.id}</Tag>
          {row?.sourceQuestionId ? <Tag color="geekblue" style={{ margin: 0 }}>Question ID: {row.sourceQuestionId}</Tag> : null}
          {typeLabel ? <Tag color={TYPE_TAG_COLOR[row?.type || ''] || 'default'} style={{ margin: 0 }}>{typeLabel}</Tag> : null}
          {difficultyLabel ? (
            <Tag color={DIFFICULTY_TAG_COLOR[row?.difficulty || ''] || 'default'} style={{ margin: 0 }}>
              {difficultyLabel}
            </Tag>
          ) : null}
          {row?.isLockedNow ? (
            <Tag color="red" style={{ margin: 0 }}>
              Đã gán đề{row.assignmentCount ? ` (${row.assignmentCount})` : ''}
            </Tag>
          ) : (
            <Tag color="success" style={{ margin: 0 }}>
              Chưa gán đề
            </Tag>
          )}
        </Space>
        {topicLabel ? (
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {tax.tier2Label}: {topicLabel}
          </Typography.Text>
        ) : null}
      </Space>
    );
  };

  const openEditById = (id: string) => {
    const row = rowById.get(id);
    if (!row) {
      message.warning('Không tìm thấy câu trong danh sách hiện tại, hãy bấm Làm mới.');
      return;
    }
    const lockedMessage = getQuestionLockedMessage(row);
    if (lockedMessage) {
      message.warning(lockedMessage);
      return;
    }
    openEdit(row);
  };

  const removeById = (id: string) => {
    const row = rowById.get(id);
    if (!row) {
      message.warning('Không tìm thấy câu trong danh sách hiện tại, hãy bấm Làm mới.');
      return;
    }
    const lockedMessage = getQuestionLockedMessage(row);
    if (lockedMessage) {
      message.warning(lockedMessage);
      return;
    }
    onDelete(row);
  };

  const hasActiveFilters = !!(
    filterCategoryId ||
    filterTopicId ||
    filterType ||
    filterDifficulty ||
    filterLevelId ||
    filterTagIds.length ||
    filterAssigned ||
    filterOrigin ||
    aiPendingOnly ||
    searchText.trim()
  );

  const resetFilters = () => {
    setSearchText('');
    setFilterCategoryId(undefined);
    setFilterTopicId(undefined);
    setFilterType(undefined);
    setFilterDifficulty(undefined);
    setFilterLevelId(undefined);
    setFilterTagIds([]);
    setFilterAssigned(undefined);
    setFilterOrigin(undefined);
    setAiPendingOnly(false);
  };

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (r: QuestionRow) => {
    const lockedMessage = getQuestionLockedMessage(r);
    if (lockedMessage) {
      message.warning(lockedMessage);
      return;
    }
    setEditing(r);
    setOpen(true);
  };

  const openDetail = async (r: QuestionRow) => {
    const local = rows.find((x) => x.id === r.id);
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailQuestion(null);
    try {
      const q = await apiFetch<QuestionDetail>(`/questions/${r.id}`);
    setDetailQuestion({
      ...q,
      isLockedNow: q.isLockedNow ?? r.isLockedNow,
      assignmentCount: q.assignmentCount ?? r.assignmentCount,
      questionTags: local?.questionTags ?? q.questionTags,
      topic: local?.topic ?? q.topic,
    });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được chi tiết câu hỏi');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const openStats = async (r: QuestionRow) => {
    setStatsOpen(true);
    setStatsLoading(true);
    setStatsQuestion(null);
    try {
      // Lấy lại từ backend để thống kê luôn là dữ liệu mới nhất.
      const q = await apiFetch<QuestionDetail>(`/questions/${r.id}`);
      setStatsQuestion({
        id: r.id,
        usageCount: q.usageCount ?? r.usageCount,
        correctRate: q.correctRate ?? r.correctRate,
        statsByExams: q.statsByExams,
        statsByStudents: q.statsByStudents,
      });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được thống kê câu hỏi');
      setStatsOpen(false);
    } finally {
      setStatsLoading(false);
    }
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
    const lockedMessage = editing ? getQuestionLockedMessage(editing) : null;
    if (lockedMessage) {
      message.warning(lockedMessage);
      return;
    }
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
      // Phase 5 (P5-3): Ưu tiên gửi chapterId. Backend tự derive topicId từ chapter.subjectId.
      // Chỉ gửi topicId fallback khi user chưa chọn chapter (form bắt buộc môn nhưng chương optional).
      const body = {
        ...(v.chapterId ? { chapterId: v.chapterId } : { topicId: v.topicId }),
        type: v.type,
        difficulty: v.difficulty,
        // Select có allowClear → null nghĩa là "bỏ gán Level" (backend phân biệt
        // undefined=giữ nguyên / null=bỏ gán / string=gán). Luôn gửi rõ ràng.
        levelId: v.levelId ?? null,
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
        await load();
        await runDuplicateScan();
      } else {
        await apiFetch('/questions', { method: 'POST', body: JSON.stringify(body) });
        message.success('Đã tạo');
        await load();
        if (dupOpen) await runDuplicateScan();
      }
      setOpen(false);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  // ── Phase 3 — Move chapter (single or bulk) ─────────────────────────────
  const [moveChapterOpen, setMoveChapterOpen] = useState(false);
  const [moveChapterTargets, setMoveChapterTargets] = useState<QuestionRow[]>([]);
  const [moveChapterTopicId, setMoveChapterTopicId] = useState<string | undefined>(undefined);
  const [moveChapterOptions, setMoveChapterOptions] = useState<{ value: string; label: string }[]>([]);
  const [moveChapterTargetId, setMoveChapterTargetId] = useState<string | undefined>(undefined);
  const [moveChapterLoading, setMoveChapterLoading] = useState(false);

  const openMoveChapter = useCallback(
    (rows: QuestionRow[]) => {
      if (!rows.length) return;
      // Verify cùng môn học — bulk move chỉ cho phép trong cùng subject
      const sids = Array.from(new Set(rows.map((r) => r.topicId)));
      if (sids.length > 1) {
        message.error('Chỉ có thể bulk-move câu hỏi cùng môn học. Vui lòng chọn lại.');
        return;
      }
      setMoveChapterTargets(rows);
      setMoveChapterTopicId(sids[0]);
      setMoveChapterTargetId(undefined);
      setMoveChapterOpen(true);
    },
    [message],
  );

  useEffect(() => {
    if (!moveChapterOpen || !moveChapterTopicId) {
      setMoveChapterOptions([]);
      return;
    }
    setMoveChapterLoading(true);
    apiFetch<{ items: { id: string; code: string; name: string; isDefault: boolean }[] }>(
      `/chapters?subjectId=${moveChapterTopicId}&status=ACTIVE`,
    )
      .then((res) => {
        setMoveChapterOptions(
          res.items.map((c) => ({
            value: c.id,
            label: `${c.code} — ${c.name}${c.isDefault ? ' (mặc định)' : ''}`,
          })),
        );
      })
      .catch(() => setMoveChapterOptions([]))
      .finally(() => setMoveChapterLoading(false));
  }, [moveChapterOpen, moveChapterTopicId]);

  const submitMoveChapter = async () => {
    if (!moveChapterTargetId || moveChapterTargets.length === 0) return;
    try {
      if (moveChapterTargets.length === 1) {
        await apiFetch(`/questions/${moveChapterTargets[0].id}/move-chapter`, {
          method: 'PATCH',
          body: JSON.stringify({ chapterId: moveChapterTargetId }),
        });
      } else {
        await apiFetch('/questions/bulk-move', {
          method: 'POST',
          body: JSON.stringify({
            questionIds: moveChapterTargets.map((r) => r.id),
            targetChapterId: moveChapterTargetId,
          }),
        });
      }
      message.success(`Đã chuyển ${moveChapterTargets.length} câu hỏi sang chương mới`);
      setMoveChapterOpen(false);
      setSelectedRowKeys([]);
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Chuyển chương thất bại');
    }
  };

  const onDelete = (r: QuestionRow) => {
    const lockedMessage = getQuestionLockedMessage(r);
    if (lockedMessage) {
      message.warning(lockedMessage);
      return;
    }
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
        await load();
        await runDuplicateScan();
      },
    });
  };

  // ── Phase 6 — Question usages popover ──────────────────────────────────
  const openUsages = async (r: QuestionRow) => {
    type Usage = {
      examId: string;
      examTitle: string;
      examStatus: string;
      examType: string;
      sectionId: string;
      sectionTitle: string;
      sectionMode: string;
      via: 'direct' | 'legacy_pool';
    };
    type UsageResponse = {
      stats: { total: number; published: number; draft: number; archived: number };
      usages: Usage[];
    };
    Modal.info({
      title: (
        <Space size={8}>
          <HistoryOutlined style={{ color: '#1d8fcf' }} />
          <span>Đề đang dùng câu hỏi này</span>
        </Space>
      ),
      width: 720,
      content: (
        <div>
          <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 12 }}>
            Tải dữ liệu...
          </Typography.Paragraph>
          <div id={`usages-${r.id}`}>—</div>
        </div>
      ),
      okText: 'Đóng',
    });
    try {
      const data = await apiFetch<UsageResponse>(`/questions/${r.id}/usages`);
      const container = document.getElementById(`usages-${r.id}`);
      if (!container) return;
      // vbsec M5: escape mọi giá trị free-text trước khi nhúng vào innerHTML
      // (tiêu đề đề/phần do người dùng đặt → chống DOM XSS chạy trong session admin).
      const esc = (v: unknown) =>
        String(v ?? '').replace(/[&<>"']/g, (c) =>
          ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
        );
      const exposureRisk =
        data.stats.published > 5
          ? 'cao — câu này đã trong nhiều đề đã publish, cân nhắc retire để chống lộ.'
          : data.stats.published > 0
            ? 'trung bình — đã trong vài đề publish, để ý tần suất.'
            : 'thấp — câu chưa xuất hiện trong đề publish nào.';
      container.innerHTML = `
        <div style="margin-bottom: 12px; padding: 10px; border-radius: 8px; background: rgba(29,143,207,0.06);">
          <strong>Tổng:</strong> ${data.stats.total} đề ·
          <span style="color:#16a34a">${data.stats.published} đã publish</span> ·
          <span style="color:#64748b">${data.stats.draft} draft</span> ·
          <span style="color:#94a3b8">${data.stats.archived} archived</span>
          <br/>
          <strong>Mức độ lộ:</strong> ${exposureRisk}
        </div>
        ${
          data.usages.length === 0
            ? '<em>Câu này chưa được dùng trong đề nào.</em>'
            : '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="background:rgba(0,0,0,0.04)"><th style="text-align:left;padding:6px">Đề</th><th style="text-align:left;padding:6px">Phần</th><th style="padding:6px">Trạng thái</th></tr></thead><tbody>' +
              data.usages
                .map(
                  (u) => `
                    <tr style="border-top:1px solid rgba(0,0,0,0.06)">
                      <td style="padding:6px"><a href="/dashboard/exams/${esc(u.examId)}" target="_blank">${esc(u.examTitle)}</a></td>
                      <td style="padding:6px">${esc(u.sectionTitle)} <span style="color:#94a3b8">(${esc(u.sectionMode)})</span></td>
                      <td style="padding:6px;text-align:center">${esc(u.examStatus)}</td>
                    </tr>`,
                )
                .join('') +
              '</tbody></table>'
        }
      `;
    } catch (e) {
      const container = document.getElementById(`usages-${r.id}`);
      if (container) {
        container.innerHTML = `<em style="color:#dc2626">Lỗi: ${
          e instanceof Error
            ? String(e.message).replace(/[&<>"']/g, (c) =>
                ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
              )
            : 'Không tải được'
        }</em>`;
      }
    }
  };

  // ── Phase 5 — Lifecycle actions per question row ───────────────────────
  const submitForReview = async (r: QuestionRow) => {
    try {
      await apiFetch(`/questions/${r.id}/submit-review`, { method: 'POST' });
      message.success('Đã gửi câu hỏi để duyệt');
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không gửi được');
    }
  };
  const approveQuestion = async (r: QuestionRow) => {
    try {
      await apiFetch(`/questions/${r.id}/approve`, { method: 'POST' });
      message.success('Đã duyệt câu hỏi');
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không duyệt được');
    }
  };
  const rejectOrRetire = (r: QuestionRow, action: 'reject' | 'retire') => {
    const isReject = action === 'reject';
    Modal.confirm({
      title: isReject ? 'Reject câu hỏi' : 'Retire câu hỏi (ngừng dùng cho đề mới)',
      content: (
        <div>
          <Typography.Paragraph style={{ marginBottom: 8 }}>
            {isReject
              ? 'Lý do reject (≥ 5 ký tự, sẽ hiển thị cho author để sửa):'
              : 'Lý do retire (tuỳ chọn — vd: câu đã lộ, có lỗi):'}
          </Typography.Paragraph>
          <Input.TextArea id={`q-${action}-comment`} rows={3} />
        </div>
      ),
      okText: isReject ? 'Reject' : 'Retire',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: async () => {
        const ta = document.getElementById(
          `q-${action}-comment`,
        ) as HTMLTextAreaElement | null;
        const comment = ta?.value?.trim() ?? '';
        if (isReject && comment.length < 5) {
          message.error('Reject comment phải ≥ 5 ký tự');
          return Promise.reject(new Error('comment too short'));
        }
        try {
          await apiFetch(`/questions/${r.id}/${action}`, {
            method: 'POST',
            body: JSON.stringify({ comment: comment || undefined }),
          });
          message.success(isReject ? 'Đã reject câu hỏi' : 'Đã retire câu hỏi');
          await load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Không thực hiện được');
          return Promise.reject(e);
        }
      },
    });
  };

  // ── Gán Level hàng loạt ─────────────────────────────────────────────────
  // Kho câu hỏi cần phân loại theo Nghiệp vụ + Loại hình + Level; sửa tay từng
  // câu qua form là không khả thi với hàng trăm câu.
  const [bulkLevelOpen, setBulkLevelOpen] = useState(false);
  const [bulkLevelValue, setBulkLevelValue] = useState<string | undefined>();
  const [bulkLevelSaving, setBulkLevelSaving] = useState(false);

  const submitBulkLevel = async () => {
    if (!selectedRowKeys.length) return;
    setBulkLevelSaving(true);
    try {
      const res = await apiFetch<{ ok: boolean; updated: number; total: number }>(
        '/questions/bulk-level',
        {
          method: 'POST',
          body: JSON.stringify({
            questionIds: selectedRowKeys,
            // '__NONE__' = gỡ Level khỏi câu đã chọn.
            levelId: bulkLevelValue === '__NONE__' ? null : bulkLevelValue,
          }),
        },
      );
      message.success(
        res.updated === 0
          ? 'Các câu đã ở đúng Level này rồi — không có gì thay đổi'
          : `Đã gán Level cho ${res.updated}/${res.total} câu`,
      );
      setBulkLevelOpen(false);
      setBulkLevelValue(undefined);
      setSelectedRowKeys([]);
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Gán Level thất bại');
    } finally {
      setBulkLevelSaving(false);
    }
  };

  // ── Phase 5 (AI authoring) — sinh biến thể AI từ câu đã APPROVED ────────
  const [generateVariantsTarget, setGenerateVariantsTarget] = useState<QuestionRow | null>(null);
  const [generateVariantsCount, setGenerateVariantsCount] = useState(3);
  const [generateVariantsProvider, setGenerateVariantsProvider] = useState<string | undefined>();
  const [generateVariantsLoading, setGenerateVariantsLoading] = useState(false);

  const openGenerateVariants = (r: QuestionRow) => {
    setGenerateVariantsTarget(r);
    setGenerateVariantsCount(3);
    setGenerateVariantsProvider(undefined);
  };

  const runGenerateVariants = async () => {
    if (!generateVariantsTarget) return;
    setGenerateVariantsLoading(true);
    try {
      const res = await apiFetch<{ createdCount: number; questionIds: string[]; skipped: { reason: string }[] }>(
        `/questions/${generateVariantsTarget.id}/generate-variants`,
        {
          method: 'POST',
          body: JSON.stringify({ count: generateVariantsCount, provider: generateVariantsProvider }),
        },
      );
      if (res.createdCount > 0) {
        message.success(`Đã sinh ${res.createdCount} biến thể — vào hàng đợi "AI chờ duyệt" để xem`);
      }
      if (res.skipped.length > 0) {
        message.warning(`Bỏ qua ${res.skipped.length} biến thể: ${res.skipped.map((s) => s.reason).join('; ')}`);
      }
      setGenerateVariantsTarget(null);
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không sinh được biến thể');
    } finally {
      setGenerateVariantsLoading(false);
    }
  };

  const categoryOptions = useMemo(
    () => categories.map((c) => ({ value: c.id, label: c.name })),
    [categories],
  );

  const topicOptionsForForm = useMemo(() => {
    if (!formCategoryId) return [];
    return topicSelectOptions(topicsInCategory(topics, formCategoryId), false);
  }, [topics, formCategoryId]);

  const topicOptionsForFilter = useMemo(() => {
    if (!filterCategoryId) return [];
    return topicSelectOptions(topicsInCategory(topics, filterCategoryId), false);
  }, [topics, filterCategoryId]);

  const topicOptionsForImport = useMemo(() => {
    if (!importCategoryId) return [];
    return topicSelectOptions(topicsInCategory(topics, importCategoryId), false);
  }, [topics, importCategoryId]);

  const topicOptionsForDup = useMemo(() => {
    if (!dupCategoryId) return [];
    return topicSelectOptions(topicsInCategory(topics, dupCategoryId), false);
  }, [topics, dupCategoryId]);

  /** Helper: stat pill — clickable toggle. Renders count bubble; highlights when active. */
  const statPill = (opts: {
    key: string;
    label: string;
    count: number;
    active?: boolean;
    color?: string;
    onClick?: () => void;
    title?: string;
  }) => {
    const { key, label, count, active, color, onClick, title } = opts;
    return (
      <button
        key={key}
        type="button"
        className={`qb-statpill${active ? ' is-active' : ''}`}
        onClick={onClick}
        title={title ?? label}
        aria-pressed={active ? 'true' : 'false'}
        style={color ? ({ ['--qb-accent' as string]: color } as React.CSSProperties) : undefined}
      >
        <span className="qb-statpill-label">{label}</span>
        <span className="qb-statpill-count">{count}</span>
      </button>
    );
  };

  const categoryLabel = filterCategoryId
    ? categoryOptions.find((c) => c.value === filterCategoryId)?.label
    : undefined;
  const topicLabelForChip = filterTopicId
    ? topicOptionsForFilter.find((t) => t.value === filterTopicId)?.label
    : undefined;

  const typeDifficultyPalette: Record<string, string> = {
    SINGLE_CHOICE: '#1d8fcf',
    MULTI_CHOICE: '#13c2c2',
    ESSAY: '#9254de',
    LISTENING_MC: '#2f54eb',
    READING_MC: '#1677ff',
    ERROR_IDENTIFICATION: '#eb2f96',
    OFFICE_TASK: '#faad14',
    EASY: '#52c41a',
    MEDIUM: '#fa8c16',
    HARD: '#f5222d',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* ── Header card with hero + stats pills — padding khớp DashboardListShell ── */}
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
        {/* Hero row: icon + title | actions */}
        <div className="qb-hero-row">
          <div className="qb-hero-identity">
            <div className="qb-hero-icon">
              <QuestionCircleOutlined />
            </div>
            <div className="qb-hero-text">
              <Typography.Title level={5} style={{ margin: 0, fontWeight: 700, letterSpacing: '-0.02em' }}>
                Ngân hàng câu hỏi
              </Typography.Title>
              <Typography.Text type="secondary" className="qb-description" style={{ fontSize: 12.5 }}>
                Soạn câu theo môn học, gắn tag; bấm thẻ thống kê để lọc nhanh.
              </Typography.Text>
            </div>
          </div>

          {canWrite ? (
            <div className="qb-actions">
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={openCreate}
                style={{ boxShadow: '0 6px 16px rgba(24, 144, 255, 0.22)' }}
              >
                Thêm câu hỏi
              </Button>
              <span className="qb-actions-secondary">
                <Button
                  type="dashed"
                  icon={<AuditOutlined />}
                  onClick={() => {
                    setDupCategoryId(filterCategoryId);
                    setDupTopicId(filterTopicId);
                    setDupOpen(true);
                    void runDuplicateScan(filterTopicId);
                  }}
                  style={{
                    borderColor: 'rgba(250, 173, 20, 0.8)',
                    background: 'rgba(250, 173, 20, 0.08)',
                  }}
                >
                  Quét trùng
                </Button>
              </span>
              <span className="qb-actions-secondary">
                <Button icon={<FileExcelOutlined />} onClick={openImportModal}>Import</Button>
              </span>
              <span className="qb-actions-secondary">
                <Button
                  icon={<FileExcelOutlined />}
                  href="/samples/data-trac-nghiem-mau.xlsx"
                  target="_blank"
                >
                  Tải file mẫu
                </Button>
              </span>
            </div>
          ) : null}
        </div>

        {/* Stats pills — clickable quick filters */}
        {rows.length > 0 && (
          <>
            <Divider style={{ margin: '12px 0 10px' }} />
            <div className="qb-statrow">
              <div className="qb-statgroup">
                <span className="qb-statgroup-label">Tổng</span>
                {statPill({
                  key: 'total',
                  label: filteredRows.length === rows.length ? 'Tất cả' : 'Đang xem',
                  count: filteredRows.length,
                  active: !hasActiveFilters,
                  color: '#1d8fcf',
                  onClick: hasActiveFilters ? resetFilters : undefined,
                  title: hasActiveFilters ? 'Bấm để xóa tất cả bộ lọc' : 'Đang hiển thị toàn bộ câu hỏi',
                })}
                <span className="qb-statgroup-total">/ {rows.length}</span>
              </div>

              <span className="qb-statgroup-sep" aria-hidden />

              <div className="qb-statgroup">
                <span className="qb-statgroup-label">Loại</span>
                {QUESTION_TYPES.filter((t) => (stats.byType.get(t) ?? 0) > 0).map((t) =>
                  statPill({
                    key: `type-${t}`,
                    label: QUESTION_TYPE_LABELS[t] ?? t,
                    count: stats.byType.get(t) ?? 0,
                    active: filterType === t,
                    color: typeDifficultyPalette[t],
                    onClick: () => setFilterType(filterType === t ? undefined : t),
                  }),
                )}
              </div>

              <span className="qb-statgroup-sep" aria-hidden />

              <div className="qb-statgroup">
                <span className="qb-statgroup-label">Độ khó</span>
                {DIFFICULTIES.filter((d) => (stats.byDifficulty.get(d) ?? 0) > 0).map((d) =>
                  statPill({
                    key: `diff-${d}`,
                    label: DIFFICULTY_LABELS[d] ?? d,
                    count: stats.byDifficulty.get(d) ?? 0,
                    active: filterDifficulty === d,
                    color: typeDifficultyPalette[d],
                    onClick: () => setFilterDifficulty(filterDifficulty === d ? undefined : d),
                  }),
                )}
              </div>

              <span className="qb-statgroup-sep" aria-hidden />

              <div className="qb-statgroup">
                <span className="qb-statgroup-label">Gán đề</span>
                {statPill({
                  key: 'assigned',
                  label: 'Đã gán',
                  count: stats.assigned,
                  active: filterAssigned === 'assigned',
                  color: '#f5222d',
                  onClick: () =>
                    setFilterAssigned(filterAssigned === 'assigned' ? undefined : 'assigned'),
                })}
                {statPill({
                  key: 'unassigned',
                  label: 'Chưa gán',
                  count: stats.unassigned,
                  active: filterAssigned === 'unassigned',
                  color: '#52c41a',
                  onClick: () =>
                    setFilterAssigned(filterAssigned === 'unassigned' ? undefined : 'unassigned'),
                })}
              </div>

              {stats.aiGenerated > 0 && (
                <>
                  <span className="qb-statgroup-sep" aria-hidden />
                  <div className="qb-statgroup">
                    <span className="qb-statgroup-label">Nguồn</span>
                    {statPill({
                      key: 'origin-ai',
                      label: 'AI sinh',
                      count: stats.aiGenerated,
                      active: filterOrigin === 'AI_GENERATED' && !aiPendingOnly,
                      color: '#7c3aed',
                      onClick: () => {
                        setAiPendingOnly(false);
                        setFilterOrigin(filterOrigin === 'AI_GENERATED' ? undefined : 'AI_GENERATED');
                      },
                    })}
                    {stats.aiPending > 0 &&
                      statPill({
                        key: 'ai-pending',
                        label: 'AI chờ duyệt',
                        count: stats.aiPending,
                        active: aiPendingOnly,
                        color: '#faad14',
                        onClick: () => {
                          setFilterOrigin(undefined);
                          setAiPendingOnly(!aiPendingOnly);
                        },
                      })}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </Card>

      {/* ── Filter card — padding khớp DashboardListShell ────────────────── */}
      <Card
        variant="borderless"
        style={{
          borderRadius: 12,
          border: '1px solid rgba(0, 0, 0, 0.06)',
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.04)',
        }}
        styles={{ body: { padding: '16px 20px' } }}
      >
        <Space direction="vertical" size={10} style={{ width: '100%' }}>
          {/* Row 1: label + counter + refresh + clear */}
          <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space align="center" size={10} wrap>
              <FilterOutlined style={{ color: '#1d8fcf' }} />
              <Typography.Text strong>Bộ lọc</Typography.Text>
              <Tag
                color="blue"
                style={{
                  margin: 0,
                  borderRadius: 6,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                {filteredRows.length} / {rows.length} câu
              </Tag>
            </Space>
            <Space size={6} wrap>
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => load()}
                loading={loading}
              >
                Làm mới
              </Button>
              {hasActiveFilters ? (
                <Button size="small" danger type="text" onClick={resetFilters}>
                  Xóa bộ lọc
                </Button>
              ) : null}
            </Space>
          </Space>

          {/* Row 2: wide search */}
          <Input.Search
            allowClear
            placeholder="Tìm theo nội dung câu, từ khóa…"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onSearch={setSearchText}
            style={{ width: '100%' }}
          />

          {/* Row 3: secondary filters — 2 col on mobile, 5 col on desktop */}
          <Row gutter={[8, 8]}>
            <Col xs={12} sm={12} md={8} lg={5}>
              <Select
                allowClear
                placeholder={tax.tier1Label}
                style={{ width: '100%' }}
                options={categoryOptions}
                value={filterCategoryId}
                onChange={(v) => {
                  setFilterCategoryId(v);
                  setFilterTopicId(undefined);
                }}
                showSearch
                optionFilterProp="label"
              />
            </Col>
            <Col xs={12} sm={12} md={8} lg={5}>
              <Select
                allowClear
                placeholder={filterCategoryId ? tax.tier2Label : `Chọn ${tax.tier1Label} trước`}
                style={{ width: '100%' }}
                options={topicOptionsForFilter}
                value={filterTopicId}
                onChange={(v) => {
                  setFilterTopicId(v);
                  setFilterChapterId(undefined);
                }}
                disabled={!filterCategoryId}
                showSearch
                optionFilterProp="label"
              />
            </Col>
            <Col xs={12} sm={12} md={8} lg={5}>
              <Select
                allowClear
                placeholder={filterTopicId ? tax.tier3Label : `Chọn ${tax.tier2Label} trước`}
                style={{ width: '100%' }}
                options={filterChapterOptions}
                value={filterChapterId}
                onChange={setFilterChapterId}
                disabled={!filterTopicId}
                showSearch
                optionFilterProp="label"
              />
            </Col>
            <Col xs={12} sm={12} md={8} lg={5}>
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
            <Col xs={12} sm={12} md={8} lg={4}>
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
            <Col xs={12} sm={12} md={8} lg={4}>
              <Select
                allowClear
                placeholder="Level"
                style={{ width: '100%' }}
                value={filterLevelId}
                onChange={setFilterLevelId}
                showSearch
                optionFilterProp="label"
                options={[
                  { value: '__NONE__', label: '— Chưa gán Level —' },
                  ...levels.map((l) => ({ value: l.id, label: `${l.code} — ${l.name}` })),
                ]}
              />
            </Col>
            <Col xs={24} sm={12} md={8} lg={5}>
              <Select
                mode="multiple"
                allowClear
                maxTagCount="responsive"
                placeholder="Tags"
                style={{ width: '100%' }}
                value={filterTagIds}
                onChange={setFilterTagIds}
                options={tags.map((t) => ({ value: t.id, label: t.name }))}
                showSearch
                optionFilterProp="label"
              />
            </Col>
          </Row>

          {/* Row 4: active filter chips (only when filters are active) */}
          {hasActiveFilters && (
            <div className="qb-chiprow">
              <span className="qb-chiprow-label">Đang lọc:</span>
              {searchText.trim() && (
                <Tag
                  closable
                  onClose={() => setSearchText('')}
                  color="blue"
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  Từ khóa: {truncatePreview(searchText.trim(), 32)}
                </Tag>
              )}
              {filterCategoryId && (
                <Tag
                  closable
                  onClose={() => {
                    setFilterCategoryId(undefined);
                    setFilterTopicId(undefined);
                  }}
                  color="geekblue"
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  Danh mục: {String(categoryLabel ?? filterCategoryId)}
                </Tag>
              )}
              {filterTopicId && (
                <Tag
                  closable
                  onClose={() => setFilterTopicId(undefined)}
                  color="geekblue"
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  {tax.tier2Label}: {String(topicLabelForChip ?? filterTopicId)}
                </Tag>
              )}
              {filterType && (
                <Tag
                  closable
                  onClose={() => setFilterType(undefined)}
                  color={TYPE_TAG_COLOR[filterType] || 'default'}
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  Loại: {QUESTION_TYPE_LABELS[filterType as keyof typeof QUESTION_TYPE_LABELS] ?? filterType}
                </Tag>
              )}
              {filterDifficulty && (
                <Tag
                  closable
                  onClose={() => setFilterDifficulty(undefined)}
                  color={DIFFICULTY_TAG_COLOR[filterDifficulty] || 'default'}
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  Độ khó: {DIFFICULTY_LABELS[filterDifficulty as keyof typeof DIFFICULTY_LABELS] ?? filterDifficulty}
                </Tag>
              )}
              {filterLevelId && (
                <Tag
                  closable
                  onClose={() => setFilterLevelId(undefined)}
                  color="cyan"
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  Level:{' '}
                  {filterLevelId === '__NONE__'
                    ? 'Chưa gán'
                    : (() => {
                        const l = levels.find((x) => x.id === filterLevelId);
                        return l ? `${l.code} — ${l.name}` : filterLevelId;
                      })()}
                </Tag>
              )}
              {filterTagIds.map((id) => {
                const t = tags.find((x) => x.id === id);
                return (
                  <Tag
                    key={id}
                    closable
                    onClose={() => setFilterTagIds(filterTagIds.filter((x) => x !== id))}
                    color="purple"
                    style={{ borderRadius: 6, margin: 0 }}
                  >
                    Tag: {t?.name ?? id}
                  </Tag>
                );
              })}
              {filterAssigned && (
                <Tag
                  closable
                  onClose={() => setFilterAssigned(undefined)}
                  color={filterAssigned === 'assigned' ? 'red' : 'success'}
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  {filterAssigned === 'assigned' ? 'Đã gán đề' : 'Chưa gán đề'}
                </Tag>
              )}
              {filterOrigin && !aiPendingOnly && (
                <Tag
                  closable
                  onClose={() => setFilterOrigin(undefined)}
                  color="purple"
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  Nguồn: {filterOrigin === 'AI_GENERATED' ? 'AI sinh' : 'Người soạn'}
                </Tag>
              )}
              {aiPendingOnly && (
                <Tag
                  closable
                  onClose={() => setAiPendingOnly(false)}
                  color="gold"
                  style={{ borderRadius: 6, margin: 0 }}
                >
                  AI chờ duyệt
                </Tag>
              )}
            </div>
          )}
        </Space>
      </Card>

      {selectedRowKeys.length > 0 && canWrite && (
        <div
          style={{
            background: 'rgba(16, 185, 129, 0.08)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: 10,
            padding: '8px 14px',
            marginBottom: 12,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <Typography.Text strong>
            Đã chọn {selectedRowKeys.length} câu hỏi
          </Typography.Text>
          <Button
            type="primary"
            icon={<PartitionOutlined />}
            onClick={() => {
              const selected = filteredRows.filter((r) => selectedRowKeys.includes(r.id));
              openMoveChapter(selected);
            }}
            style={{ background: '#10b981', borderColor: '#10b981' }}
          >
            Chuyển {tax.tier3Label} ({selectedRowKeys.length})
          </Button>
          <Button
            type="primary"
            icon={<BarChartOutlined />}
            onClick={() => setBulkLevelOpen(true)}
            style={{ background: '#0891b2', borderColor: '#0891b2' }}
          >
            Gán Level ({selectedRowKeys.length})
          </Button>
          <Button onClick={() => setSelectedRowKeys([])}>Bỏ chọn</Button>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Lưu ý: chuyển {tax.tier3Label} chỉ áp dụng cho câu cùng {tax.tier2Label}; gán Level thì không giới hạn.
          </Typography.Text>
        </div>
      )}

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
          scroll={{ x: 1144 }}
          rowSelection={
            canWrite
              ? {
                  selectedRowKeys,
                  onChange: (keys) => setSelectedRowKeys(keys as string[]),
                  preserveSelectedRowKeys: true,
                }
              : undefined
          }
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
              width: 300,
              render: (text: string) => {
                const plain = stripHtmlLite(text) || text.replace(/<[^>]+>/g, ' ').trim();
                const show = plain.length > 160 ? `${plain.slice(0, 160)}…` : plain || '—';
                return (
                  <Tooltip
                    title={<div style={{ maxWidth: 420, maxHeight: 280, overflow: 'auto', whiteSpace: 'pre-wrap' }}>{text}</div>}
                  >
                    <Typography.Text style={{ fontSize: 13, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{show}</Typography.Text>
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
              title: 'Level',
              dataIndex: 'level',
              key: 'level',
              width: 108,
              render: (_: unknown, r: QuestionRow) =>
                r.level ? (
                  <Tag color="cyan" style={{ margin: 0 }}>
                    {r.level.code}
                  </Tag>
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    —
                  </Typography.Text>
                ),
            },
            {
              // Phase 5 — vòng đời câu hỏi (governance). Backfill: tất cả câu
              // hiện có → APPROVED, nên cột này đa số xanh.
              title: 'Vòng đời',
              dataIndex: 'lifecycleState',
              key: 'lifecycleState',
              width: 110,
              render: (s: string | undefined, r) => {
                if (!s) return <Tag style={{ margin: 0 }}>—</Tag>;
                const map: Record<string, { color: string; label: string }> = {
                  DRAFT: { color: 'default', label: 'Nháp' },
                  IN_REVIEW: { color: 'processing', label: 'Chờ duyệt' },
                  APPROVED: { color: 'success', label: 'Đã duyệt' },
                  RETIRED: { color: 'orange', label: 'Đã ngừng' },
                };
                const cfg = map[s] ?? { color: 'default', label: s };
                return (
                  <Tooltip
                    title={
                      r.reviewComment
                        ? `Comment: ${r.reviewComment}`
                        : r.reviewedAt
                          ? `Cập nhật: ${new Date(r.reviewedAt).toLocaleString('vi-VN')}`
                          : undefined
                    }
                  >
                    <Tag color={cfg.color} style={{ margin: 0, fontWeight: 600, fontSize: 11 }}>
                      {cfg.label}
                    </Tag>
                  </Tooltip>
                );
              },
            },
            {
              // Phase 5 (AI authoring) — nguồn gốc + kết quả kiểm duyệt Lớp 1.
              title: 'Nguồn',
              key: 'origin',
              width: 130,
              render: (_: unknown, r: QuestionRow) => {
                if ((r.origin ?? 'HUMAN') !== 'AI_GENERATED') {
                  return (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Người soạn
                    </Typography.Text>
                  );
                }
                const v = r.aiVerification;
                return (
                  <Space direction="vertical" size={2}>
                    <Tag color="purple" style={{ margin: 0, fontSize: 11 }}>
                      🤖 AI sinh
                    </Tag>
                    {v ? (
                      <Tooltip title={v.reason}>
                        <Tag
                          color={v.agreed ? 'success' : 'warning'}
                          style={{ margin: 0, fontSize: 11, cursor: 'default' }}
                        >
                          {v.agreed ? '✓ AI đồng thuận' : '⚠ Lệch đáp án'}
                        </Tag>
                      </Tooltip>
                    ) : (
                      <Tag style={{ margin: 0, fontSize: 11 }}>Chưa verify</Tag>
                    )}
                    {r.parentQuestionId && (
                      <Button
                        type="link"
                        size="small"
                        style={{ padding: 0, height: 'auto', fontSize: 11 }}
                        onClick={() => {
                          const parent = rowById.get(r.parentQuestionId!);
                          if (parent) openDetail(parent);
                          else message.warning('Không tìm thấy câu gốc trong danh sách hiện tại');
                        }}
                      >
                        Xem câu gốc
                      </Button>
                    )}
                  </Space>
                );
              },
            },
            {
              title: 'Tags',
              key: 'tags',
              width: 160,
              render: (_, r) => {
                const allTags = r.questionTags ?? [];
                if (!allTags.length) {
                  return <Typography.Text type="secondary" style={{ fontSize: 12 }}>—</Typography.Text>;
                }
                const visible = allTags.slice(0, 2);
                const more = allTags.length - visible.length;
                return (
                  <Space size={[4, 4]} style={{ flexWrap: 'nowrap' }}>
                    {visible.map((qt) => (
                      <Tag
                        key={qt.tag.id}
                        style={{
                          margin: 0,
                          maxWidth: more > 0 ? 56 : 70,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          display: 'inline-block',
                          fontSize: 11,
                        }}
                        title={qt.tag.name}
                      >
                        {qt.tag.name}
                      </Tag>
                    ))}
                    {more > 0 && (
                      <Tooltip title={allTags.slice(2).map((qt) => qt.tag.name).join(', ')}>
                        <Tag style={{ margin: 0, fontSize: 11, color: 'rgba(0,0,0,0.45)', cursor: 'default' }}>
                          +{more}
                        </Tag>
                      </Tooltip>
                    )}
                  </Space>
                );
              },
            },
            {
              title: tax.tier2Label,
              key: 'topic',
              ellipsis: true,
              width: 220,
              render: (_, r) => (
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {(r.topic?.category?.name ? `${r.topic.category.name} / ${r.topic.name}` : r.topic?.name) || '—'}
                </Typography.Text>
              ),
            },
            ...(canWrite || canDelete || canReview
              ? [
                {
                  title: 'Thao tác',
                  key: 'actions',
                  width: 200,
                  fixed: 'right' as const,
                  render: (_: unknown, r: QuestionRow) => (
                    <DashboardActionBar
                      maxVisible={3}
                      items={[
                        {
                          key: 'view',
                          tooltip: 'Xem chi tiết',
                          icon: <EyeOutlined style={{ fontSize: 15 }} />,
                          onClick: () => openDetail(r),
                        },
                        {
                          key: 'stats',
                          tooltip: 'Thống kê',
                          icon: <BarChartOutlined style={{ fontSize: 15 }} />,
                          onClick: () => openStats(r),
                          hideInPrimary: true,
                        },
                        // Phase 6 — Question usages popover (anti-cheat exposure check)
                        {
                          key: 'usages',
                          tooltip: 'Đề đang dùng câu này',
                          icon: <HistoryOutlined style={{ fontSize: 15 }} />,
                          onClick: () => openUsages(r),
                          hideInPrimary: true,
                        },
                        // Phase 5 — Lifecycle actions per state (ẩn vào dropdown để giảm overflow)
                        ...(canWrite && r.lifecycleState === 'DRAFT'
                          ? [
                              {
                                key: 'submit-review',
                                tooltip: 'Gửi duyệt (DRAFT → IN_REVIEW)',
                                icon: <SendOutlined style={{ fontSize: 15 }} />,
                                onClick: () => submitForReview(r),
                                tone: 'primary' as const,
                                hideInPrimary: true,
                              },
                            ]
                          : []),
                        ...(canReview && r.lifecycleState === 'IN_REVIEW'
                          ? [
                              {
                                key: 'approve',
                                tooltip: 'Duyệt câu (IN_REVIEW → APPROVED)',
                                icon: <CheckCircleOutlined style={{ fontSize: 15 }} />,
                                onClick: () => approveQuestion(r),
                                tone: 'emerald' as const,
                                hideInPrimary: true,
                              },
                              {
                                key: 'reject',
                                tooltip: 'Reject + comment',
                                icon: <CloseCircleOutlined style={{ fontSize: 15 }} />,
                                onClick: () => rejectOrRetire(r, 'reject'),
                                danger: true,
                                tone: 'danger' as const,
                                hideInPrimary: true,
                              },
                            ]
                          : []),
                        ...(canReview && r.lifecycleState === 'APPROVED'
                          ? [
                              {
                                key: 'retire',
                                tooltip: 'Retire câu — ngừng dùng cho đề mới',
                                icon: <StopOutlined style={{ fontSize: 15 }} />,
                                onClick: () => rejectOrRetire(r, 'retire'),
                                tone: 'neutral' as const,
                                hideInPrimary: true,
                              },
                            ]
                          : []),
                        // Phase 5 (AI authoring) — chỉ sinh biến thể từ câu đã APPROVED
                        // (đảm bảo câu gốc đáng tin cậy để AI dùng làm mẫu).
                        ...(canWrite && r.lifecycleState === 'APPROVED'
                          ? [
                              {
                                key: 'generate-variants',
                                tooltip: 'Sinh biến thể AI',
                                icon: <ThunderboltOutlined style={{ fontSize: 15 }} />,
                                onClick: () => openGenerateVariants(r),
                                tone: 'violet' as const,
                                hideInPrimary: true,
                              },
                            ]
                          : []),
                        ...(canWrite
                          ? [
                            {
                              key: 'move-chapter',
                              tooltip: 'Chuyển sang chương khác',
                              icon: <PartitionOutlined style={{ fontSize: 15 }} />,
                              onClick: () => openMoveChapter([r]),
                              tone: 'emerald' as const,
                            },
                            {
                              key: 'edit',
                              tooltip: getQuestionLockedMessage(r) ?? 'Sửa',
                              icon: <EditOutlined style={{ fontSize: 15 }} />,
                              onClick: () => openEdit(r),
                              disabled: !!r.isLockedNow,
                              tone: 'violet' as const,
                            },
                          ]
                          : []),
                        ...(canDelete
                          ? [
                            {
                              key: 'delete',
                              tooltip: getQuestionLockedMessage(r) ?? 'Xóa',
                              icon: <DeleteOutlined style={{ fontSize: 15 }} />,
                              onClick: () => onDelete(r),
                              disabled: !!r.isLockedNow,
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
          <Space align="center" size={10} style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space align="center" size={10}>
              <QuestionCircleOutlined style={{ color: '#1d8fcf', fontSize: 20 }} />
              <span style={{ fontWeight: 600 }}>{editing ? 'Sửa câu hỏi' : 'Thêm câu hỏi'}</span>
            </Space>
            {/* P-C: Toggle Nhanh / Đầy đủ — chỉ hiển thị khi tạo mới */}
            {!editing && (
              <Space size={4} style={{ marginRight: 32 }}>
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>Chế độ:</Typography.Text>
                <Button
                  size="small"
                  type={formMode === 'quick' ? 'primary' : 'default'}
                  onClick={() => setFormMode('quick')}
                >
                  Nhanh
                </Button>
                <Button
                  size="small"
                  type={formMode === 'full' ? 'primary' : 'default'}
                  onClick={() => setFormMode('full')}
                >
                  Đầy đủ
                </Button>
              </Space>
            )}
          </Space>
        }
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        width={formMode === 'quick' && !editing ? 760 : 1040}
        destroyOnHidden
        forceRender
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
              <code style={{ fontSize: 12 }}>A</code>, <code style={{ fontSize: 12 }}>B</code>…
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
            if (Object.prototype.hasOwnProperty.call(changed, 'categoryId')) {
              form.setFieldsValue({ topicId: undefined, chapterId: undefined });
            }
            if (Object.prototype.hasOwnProperty.call(changed, 'topicId')) {
              form.setFieldsValue({ chapterId: undefined });
            }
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
            <Col xs={24} md={12}>
              <Form.Item
                name="categoryId"
                label={<span style={{ fontWeight: 500 }}>Danh mục</span>}
                rules={[{ required: true, message: 'Chọn danh mục' }]}
              >
                <Select
                  size="large"
                  showSearch
                  optionFilterProp="label"
                  options={categoryOptions}
                  placeholder="Chọn danh mục trước"
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="topicId"
                label={<span style={{ fontWeight: 500 }}>{tax.tier2Label}</span>}
                rules={[{ required: true, message: `Chọn ${tax.tier2Label}` }]}
              >
                <Select
                  size="large"
                  showSearch
                  optionFilterProp="label"
                  options={topicOptionsForForm}
                  placeholder={formCategoryId ? `Chọn ${tax.tier2Label}` : `Chọn ${tax.tier1Label} trước`}
                  disabled={!formCategoryId}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="chapterId"
                label={<span style={{ fontWeight: 500 }}>{tax.tier3Label} <Typography.Text type="secondary">(tuỳ chọn — để trống = Chưa phân loại)</Typography.Text></span>}
                tooltip={`Trống → tự gán vào mục "Chưa phân loại" của ${tax.tier2Label}`}
              >
                <Select
                  size="large"
                  showSearch
                  allowClear
                  optionFilterProp="label"
                  options={chapterOptions}
                  placeholder={formTopicId ? (chaptersLoading ? 'Đang tải…' : `Chọn ${tax.tier3Label}`) : `Chọn ${tax.tier2Label} trước`}
                  disabled={!formTopicId || chaptersLoading}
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
            <Col xs={24} md={12}>
              <Form.Item
                name="levelId"
                label={<span style={{ fontWeight: 500 }}>Level <Typography.Text type="secondary">(tuỳ chọn — trục năng lực, độc lập với Độ khó)</Typography.Text></span>}
              >
                <Select
                  size="large"
                  showSearch
                  allowClear
                  optionFilterProp="label"
                  placeholder="Chọn Level (tuỳ chọn)"
                  options={levels.map((l) => ({ value: l.id, label: `${l.code} — ${l.name}` }))}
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
          {/* PA-4: RichTextEditor cho nội dung câu hỏi — admin gõ formula
              toán (x^2, fractions, integral...), bold/italic, list. Backend
              sanitize-rich-html.util đã allowlist KaTeX + structural HTML. */}
          <Form.Item name="content" label={null} rules={[{ required: true, message: 'Nhập nội dung câu hỏi' }]}>
            <FormRichTextEditor
              placeholder="Nhập đề bài, đoạn văn hoặc câu hỏi trắc nghiệm… (bấm nút Toán để chèn công thức)"
              minHeight={140}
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
            Tùy chọn — Tiêu chí chấm AI, lời giải, nhãn
          </Typography.Text>
          <Typography.Paragraph type="secondary" style={{ margin: '6px 0 12px', fontSize: 12 }}>
            {showSampleAnswer
              ? 'Đáp án mẫu + Rubric viết chung trong 1 ô. Lời giải và tag là tuỳ chọn.'
              : 'Lời giải và tag có thể bỏ trống. Tiêu chí chấm AI chỉ hiện với loại tự luận.'}
          </Typography.Paragraph>
          {showSampleAnswer && (
            <>
              <Form.Item
                name="sampleAnswer"
                label={
                  <Space size={8} wrap>
                    <span style={{ fontWeight: 500 }}>
                      Tiêu chí chấm AI
                      <span style={{ color: '#f5222d', marginLeft: 4 }}>*</span>
                    </span>
                    <Tag color="purple" style={{ fontSize: 10, lineHeight: '16px', margin: 0 }}>
                      Đáp án mẫu + Rubric
                    </Tag>
                    <Button
                      size="small"
                      type="link"
                      style={{ padding: 0, height: 'auto', fontSize: 12 }}
                      onClick={() => {
                        const tpl = `**Đáp án mẫu:**\n[Mô tả ngắn gọn bài làm hoàn hảo trông như thế nào — ý chính, cấu trúc, điểm nhấn]\n\n**Rubric chấm điểm (10 điểm):**\n- **Tiêu chí 1 (4 điểm):** [Mô tả tiêu chí và yêu cầu]\n- **Tiêu chí 2 (3 điểm):** [Mô tả tiêu chí và yêu cầu]\n- **Tiêu chí 3 (3 điểm):** [Mô tả tiêu chí và yêu cầu]`;
                        const cur = form.getFieldValue('sampleAnswer');
                        if (cur && cur.trim() && !window.confirm('Ghi đè nội dung hiện tại bằng mẫu?')) return;
                        form.setFieldValue('sampleAnswer', tpl);
                      }}
                    >
                      📋 Chèn mẫu rubric
                    </Button>
                  </Space>
                }
                extra={
                  <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                    Bắt buộc nếu đề thi có bật <strong>AI tự động chấm</strong>. Viết cả đáp án mẫu lẫn tiêu chí chấm vào ô này (markdown). Câu thiếu rubric sẽ rơi sang chế độ chấm tay.
                  </Typography.Text>
                }
              >
                <Input.TextArea
                  rows={6}
                  placeholder={`**Đáp án mẫu:** Bài làm hoàn hảo cần ...\n\n**Rubric chấm điểm (10 điểm):**\n- **Cấu trúc (3 điểm):** ...\n- **Nội dung (4 điểm):** ...\n- **Diễn đạt (3 điểm):** ...`}
                  style={{ fontFamily: 'ui-monospace, Consolas, monospace', fontSize: 13, lineHeight: 1.5 }}
                />
              </Form.Item>

              {/* Live quality check — heuristic warning when rubric is too thin for AI grading */}
              <Form.Item
                noStyle
                shouldUpdate={(p, c) => p.sampleAnswer !== c.sampleAnswer}
              >
                {({ getFieldValue }) => {
                  const text: string = (getFieldValue('sampleAnswer') as string) || '';
                  const trimmed = text.trim();
                  if (!trimmed) {
                    return (
                      <Alert
                        type="error"
                        showIcon
                        style={{ marginTop: -8, marginBottom: 16 }}
                        message="Chưa nhập tiêu chí chấm AI"
                        description="Câu này sẽ KHÔNG được AI tự động chấm. Khi học viên nộp bài, hệ thống sẽ chuyển sang chờ giáo viên chấm tay."
                      />
                    );
                  }
                  // Heuristic: rubric is "good enough" if length ≥ 80 chars AND contains
                  // (rubric/tiêu chí/điểm) keyword OR a markdown list (line starting with -)
                  const hasKeyword = /(rubric|tiêu chí|trọng số|thang điểm|\b\d+\s*điểm)/i.test(trimmed);
                  const hasList = /^\s*[-*•]/m.test(trimmed);
                  const tooShort = trimmed.length < 80;
                  if (tooShort || (!hasKeyword && !hasList)) {
                    return (
                      <Alert
                        type="warning"
                        showIcon
                        style={{ marginTop: -8, marginBottom: 16 }}
                        message="Tiêu chí có vẻ chưa đủ chi tiết để AI chấm chính xác"
                        description={
                          <span>
                            Khuyến nghị thêm: rubric với <strong>các tiêu chí cụ thể + thang điểm</strong> (vd: &quot;Cấu trúc bài (3 điểm)&quot;).
                            Bấm <strong>📋 Chèn mẫu rubric</strong> để có sẵn cấu trúc.
                            {tooShort && ` Hiện chỉ ${trimmed.length} ký tự — tối thiểu khoảng 80 ký tự để AI chấm tốt.`}
                          </span>
                        }
                      />
                    );
                  }
                  return (
                    <Alert
                      type="success"
                      showIcon
                      style={{ marginTop: -8, marginBottom: 16 }}
                      message="Tiêu chí chấm hợp lệ — AI có thể chấm tự động câu này"
                    />
                  );
                }}
              </Form.Item>
            </>
          )}
          {/* P-C: Tags + Giải thích chỉ hiện ở Chế độ Đầy đủ hoặc khi edit */}
          {(formMode === 'full' || editing) && (
            <>
              <Form.Item name="explanation" label={<span style={{ fontWeight: 500 }}>Lời giải chi tiết</span>}>
                <FormRichTextEditor
                  placeholder="Hiển thị sau khi nộp bài. Có thể chèn công thức toán + định dạng."
                  minHeight={120}
                />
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
            </>
          )}
        </Form>
      </Modal>

      <Modal
        title="Chi tiết câu hỏi"
        open={detailOpen}
        onCancel={() => {
          setDetailOpen(false);
          setDetailQuestion(null);
        }}
        footer={
          <Space>
            <Button
              onClick={() => {
                setDetailOpen(false);
                setDetailQuestion(null);
              }}
            >
              Đóng
            </Button>
          </Space>
        }
        width={1040}
        destroyOnHidden
        styles={{
          body: {
            maxHeight: 'min(78vh, 720px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            paddingTop: 8,
          },
        }}
      >
        {detailLoading || !detailQuestion ? (
          <Spin spinning={detailLoading} tip="Đang tải..." />
        ) : (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {detailQuestion.isLockedNow ? (
              <Tag color="red" style={{ alignSelf: 'flex-start' }}>
                Đã gán đề{detailQuestion.assignmentCount ? ` (${detailQuestion.assignmentCount})` : ''}
              </Tag>
            ) : (
              <Tag color="success" style={{ alignSelf: 'flex-start' }}>
                Chưa gán đề
              </Tag>
            )}

            <Descriptions size="small" column={1} bordered>
              <Descriptions.Item label="Question ID">
                {(detailQuestion.sourceQuestionId || '').trim() || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Pool">
                {(detailQuestion.poolPath || '').trim() || '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Loại">
                <Tag color={TYPE_TAG_COLOR[detailQuestion.type] || 'default'} style={{ margin: 0 }}>
                  {(QUESTION_TYPE_LABELS as Record<string, string>)[detailQuestion.type] ?? detailQuestion.type}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Độ khó">
                <Tag color={DIFFICULTY_TAG_COLOR[detailQuestion.difficulty] || 'default'} style={{ margin: 0 }}>
                  {(DIFFICULTY_LABELS as Record<string, string>)[detailQuestion.difficulty] ?? detailQuestion.difficulty}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="Tags">
                <Space wrap>
                  {detailQuestion.questionTags?.length ? (
                    detailQuestion.questionTags.map((qt) => (
                      <Tag key={qt.tag.id} style={{ margin: 0 }}>
                        {qt.tag.name}
                      </Tag>
                    ))
                  ) : (
                    <Typography.Text type="secondary">—</Typography.Text>
                  )}
                </Space>
              </Descriptions.Item>
              <Descriptions.Item label="Nội dung">
                <div style={{ whiteSpace: 'pre-wrap' }}>{stripHtmlLite(detailQuestion.content) || '—'}</div>
              </Descriptions.Item>
              <Descriptions.Item label="Phương án & đáp án">
                {(() => {
                  const opts = isStringArray(detailQuestion.options) ? detailQuestion.options : [];
                  const correctRaw = detailQuestion.correctAnswer;
                  const correctText =
                    Array.isArray(correctRaw) ? correctRaw.join(', ') : typeof correctRaw === 'string' ? correctRaw : '—';

                  return (
                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                      <div>
                        <Typography.Text type="secondary">Phương án:</Typography.Text>
                        <div
                          style={{
                            marginTop: 6,
                            padding: '8px 10px',
                            borderRadius: 8,
                            background: 'rgba(22, 119, 255, 0.06)',
                            border: '1px solid rgba(22, 119, 255, 0.18)',
                            whiteSpace: 'pre-wrap',
                          }}
                        >
                          {opts.length ? opts.map((x, i) => `${optionLetter(i)}. ${x}`).join('\n') : '—'}
                        </div>
                      </div>

                      <div>
                        <Typography.Text type="secondary">Đáp án đúng:</Typography.Text>
                        <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>
                          <Typography.Text strong style={{ color: '#1677ff' }}>
                            {correctText}
                          </Typography.Text>
                        </div>
                      </div>

                      {detailQuestion.sampleAnswer ? (
                        <div>
                          <Typography.Text type="secondary">Đáp án mẫu / Rubric:</Typography.Text>
                          <div style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{detailQuestion.sampleAnswer}</div>
                        </div>
                      ) : null}
                    </Space>
                  );
                })()}
              </Descriptions.Item>

              {detailQuestion.explanation ? (
                <Descriptions.Item label="Lời giải chi tiết">
                  <div style={{ whiteSpace: 'pre-wrap' }}>{detailQuestion.explanation}</div>
                </Descriptions.Item>
              ) : (
                <Descriptions.Item label="Lời giải chi tiết">
                  <Typography.Text type="secondary">—</Typography.Text>
                </Descriptions.Item>
              )}

              {(() => {
                const urls = Array.isArray(detailQuestion.mediaUrls)
                  ? (detailQuestion.mediaUrls.filter((x): x is string => typeof x === 'string') as string[])
                  : [];
                return urls.length ? (
                  <Descriptions.Item label="Media (audio)">
                    <Space direction="vertical" size={6}>
                      {urls.map((u) => (
                        <a key={u} href={u} target="_blank" rel="noreferrer">
                          {u}
                        </a>
                      ))}
                    </Space>
                  </Descriptions.Item>
                ) : null;
              })()}
            </Descriptions>
          </Space>
        )}
      </Modal>

      <Modal
        title="Thống kê câu hỏi"
        open={statsOpen}
        onCancel={() => {
          setStatsOpen(false);
          setStatsQuestion(null);
        }}
        footer={
          <Space>
            <Button
              onClick={() => {
                setStatsOpen(false);
                setStatsQuestion(null);
              }}
            >
              Đóng
            </Button>
          </Space>
        }
        width={720}
        destroyOnHidden
        styles={{
          body: {
            maxHeight: 'min(78vh, 720px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            paddingTop: 8,
          },
        }}
      >
        {statsLoading || !statsQuestion ? (
          <Spin spinning={statsLoading} tip="Đang tải thống kê..." />
        ) : (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {(() => {
              const totalPct = parseDecimalToPercent(statsQuestion.correctRate ?? null);
              const totalPctText = totalPct !== null ? `${totalPct.toFixed(2)}%` : '—';
              const safePercent = totalPct !== null ? Math.max(0, Math.min(100, totalPct)) : null;

              return (
                <>
                  <Row gutter={[12, 12]}>
                    <Col xs={24} md={12}>
                      <Card
                        size="small"
                        styles={{
                          body: {
                            padding: '14px 16px',
                            borderRadius: 12,
                            border: '1px solid rgba(29, 143, 207, 0.16)',
                            background: 'linear-gradient(180deg, rgba(29, 143, 207, 0.05) 0%, #fff 100%)',
                          },
                        }}
                      >
                        <Statistic
                          title="Số lần sử dụng"
                          value={statsQuestion.usageCount ?? 0}
                          valueStyle={{ fontWeight: 800, fontSize: 20 }}
                        />
                      </Card>
                    </Col>
                    <Col xs={24} md={12}>
                      <Card
                        size="small"
                        styles={{
                          body: {
                            padding: '14px 16px',
                            borderRadius: 12,
                            border: '1px solid rgba(124, 58, 237, 0.16)',
                            background: 'linear-gradient(180deg, rgba(124, 58, 237, 0.05) 0%, #fff 100%)',
                          },
                        }}
                      >
                        <Statistic
                          title="Tỷ lệ trả lời đúng"
                          value={totalPctText}
                          valueStyle={{ fontWeight: 800, fontSize: 20 }}
                        />
                      </Card>
                    </Col>
                  </Row>

                  <Tabs
                    items={[
                      {
                        key: 'exams',
                        label: 'Theo đề thi',
                        children: (
                          <div>
                            <Table
                              size="small"
                              pagination={false}
                              rowKey={(r) => r.examId}
                              dataSource={statsQuestion.statsByExams || []}
                              locale={{ emptyText: 'Chưa có lượt sử dụng trong các lần thi' }}
                              columns={[
                                {
                                  title: 'Đề thi',
                                  dataIndex: 'examTitle',
                                  key: 'examTitle',
                                  width: 280,
                                  ellipsis: true,
                                },
                                { title: 'Số lần', dataIndex: 'usageCount', key: 'usageCount', width: 100 },
                                {
                                  title: 'Tỷ lệ đúng',
                                  dataIndex: 'correctRate',
                                  key: 'correctRate',
                                  width: 130,
                                  render: (v: number | string | null) => {
                                    const pct = parseDecimalToPercent(v ?? null);
                                    return pct !== null ? `${pct.toFixed(2)}%` : '—';
                                  },
                                },
                              ]}
                            />
                          </div>
                        ),
                      },
                      {
                        key: 'students',
                        label: 'Theo học sinh',
                        children: (
                          <div>
                            <Table
                              size="small"
                              pagination={false}
                              rowKey={(r) => r.userId}
                              dataSource={statsQuestion.statsByStudents || []}
                              locale={{ emptyText: 'Chưa có dữ liệu làm bài cho câu này' }}
                              columns={[
                                {
                                  title: 'Học sinh',
                                  dataIndex: 'fullName',
                                  key: 'fullName',
                                  width: 280,
                                  ellipsis: true,
                                },
                                { title: 'Số lần', dataIndex: 'usageCount', key: 'usageCount', width: 100 },
                                {
                                  title: 'Tỷ lệ đúng',
                                  dataIndex: 'correctRate',
                                  key: 'correctRate',
                                  width: 130,
                                  render: (v: number | string | null) => {
                                    const pct = parseDecimalToPercent(v ?? null);
                                    return pct !== null ? `${pct.toFixed(2)}%` : '—';
                                  },
                                },
                              ]}
                            />
                          </div>
                        ),
                      },
                    ]}
                  />
                </>
              );
            })()}
          </Space>
        )}
      </Modal>

      <Modal
        title={
          <Space align="center" size={10}>
            <FileExcelOutlined style={{ color: '#1d8fcf', fontSize: 20 }} />
            <span style={{ fontWeight: 600 }}>Import câu hỏi từ Excel (định dạng TSKT)</span>
          </Space>
        }
        open={importOpen}
        onCancel={() => !importing && setImportOpen(false)}
        width={1240}
        destroyOnHidden
        footer={
          <Space>
            <Button onClick={() => setImportOpen(false)} disabled={importing}>
              Đóng
            </Button>
            <Button
              type="primary"
              loading={importing}
              disabled={
                !canWrite ||
                !importCategoryId ||
                !importTopicId ||
                !importDraftOk.length ||
                importParsing ||
                !!importDuplicateIdsInFile.length ||
                !!importDuplicateIdsInDb.length ||
                importDraftOk.some((r) => !(r.sourceQuestionId || '').trim())
              }
              onClick={() => void runTsktImport()}
            >
              Import {importDraftOk.length ? `${importDraftOk.length} câu` : ''}
            </Button>
          </Space>
        }
        styles={{
          body: { maxHeight: 'min(82vh, 760px)', overflowY: 'auto', overflowX: 'hidden', paddingTop: 8 },
        }}
      >
        <style>{`
          .row-warn td {
            background: rgba(255, 77, 79, 0.06) !important;
          }
        `}</style>

        <Space direction="vertical" size={14} style={{ width: '100%' }}>
          <div>
            <Space size={10} wrap>
              <Typography.Text strong>Danh mục &amp; môn học (bắt buộc)</Typography.Text>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Chọn danh mục trước, rồi chọn môn học — toàn bộ câu trong file sẽ gán vào môn học đó.
              </Typography.Text>
            </Space>
            <Row gutter={[12, 12]} style={{ marginTop: 8 }}>
              <Col xs={24} md={12}>
                <Select
                  style={{ width: '100%' }}
                  placeholder="Chọn danh mục"
                  options={categoryOptions}
                  showSearch
                  optionFilterProp="label"
                  value={importCategoryId}
                  onChange={(v) => {
                    setImportCategoryId(v);
                    setImportTopicId(undefined);
                  }}
                  size="large"
                  status={!importCategoryId ? 'error' : undefined}
                />
              </Col>
              <Col xs={24} md={12}>
                <Select
                  style={{ width: '100%' }}
                  placeholder={importCategoryId ? 'Chọn môn học' : 'Chọn danh mục trước'}
                  options={topicOptionsForImport}
                  showSearch
                  optionFilterProp="label"
                  value={importTopicId}
                  onChange={(v) => setImportTopicId(v)}
                  size="large"
                  disabled={!importCategoryId}
                  status={importCategoryId && !importTopicId ? 'error' : undefined}
                />
              </Col>
            </Row>
            {!importCategoryId || !importTopicId ? (
              <Typography.Text type="danger" style={{ fontSize: 12, display: 'block', marginTop: 6 }}>
                Bắt buộc chọn danh mục và môn học trước khi import.
              </Typography.Text>
            ) : null}
          </div>

          <Checkbox checked={importOnlyActionA} onChange={(e) => setImportOnlyActionA(e.target.checked)}>
            Chỉ import dòng có cột <strong>Action</strong> = A (hoặc để trống)
          </Checkbox>

          <Upload
            accept=".xlsx,.xls"
            showUploadList={false}
            beforeUpload={(file) => {
              setImportFile(file);
              return false;
            }}
          >
            <Button icon={<FileExcelOutlined />} loading={importParsing}>
              Chọn file .xlsx
            </Button>
          </Upload>
          {importFile ? (
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              Đang dùng: <strong>{importFile.name}</strong>
            </Typography.Text>
          ) : null}

          {importParsing ? (
            <Spin tip="Đang đọc file…" />
          ) : importResult ? (
            <>
              <Row gutter={16}>
                <Col xs={12} sm={6}>
                  <Statistic title="Sheet" value={importResult.sheetName || '—'} />
                </Col>
                <Col xs={12} sm={6}>
                  <Statistic title="Dòng hợp lệ" value={importResult.ok.length} valueStyle={{ color: '#389e0d' }} />
                </Col>
                <Col xs={12} sm={6}>
                  <Statistic title="Bỏ qua (trống / lọc)" value={importResult.skipped} />
                </Col>
                <Col xs={12} sm={6}>
                  <Statistic title="Lỗi parse" value={importResult.errors.length} valueStyle={{ color: '#cf1322' }} />
                </Col>
              </Row>

              {importDuplicateIdsInFile.length ? (
                <Alert
                  type="warning"
                  showIcon
                  message="Trùng Question ID trong file"
                  description={importDuplicateIdsInFile.map((d) => `${d.id} (${d.count} lần)`).join(', ')}
                />
              ) : null}

              {importDuplicateIdsInDb.length ? (
                <Alert
                  type="error"
                  showIcon
                  message="Trùng Question ID với hệ thống (DB)"
                  description={importDuplicateIdsInDb.slice(0, 30).join(', ') + (importDuplicateIdsInDb.length > 30 ? '…' : '')}
                />
              ) : null}

              <Collapse
                defaultActiveKey={['cols']}
                items={[
                  {
                    key: 'cols',
                    label: 'Xem nhanh các dòng sẽ tạo (preview)',
                    children: (
                      <Table
                        size="small"
                        // Không dùng scroll ngang để tránh thanh cuộn ngang trong modal.
                        pagination={{ pageSize: 12, showSizeChanger: false }}
                        rowKey={(r) => String(r.sheetRow)}
                        dataSource={importSortedDraftOk}
                        rowClassName={(r) => {
                          const id = (r.sourceQuestionId || '').trim();
                          const missing = !id;
                          const dupInFile = id ? (importDraftCounts.get(id) || 0) > 1 : false;
                          const dupInDb = id ? importExistingIds.has(id) : false;
                          return missing || dupInFile || dupInDb ? 'row-warn' : '';
                        }}
                        columns={[
                          { title: 'Dòng sheet', dataIndex: 'sheetRow', width: 96 },
                          {
                            title: 'Question ID',
                            dataIndex: 'sourceQuestionId',
                            width: 160,
                            render: (_: unknown, r) => {
                              const id = (r.sourceQuestionId || '').trim();
                              const missing = !id;
                              const dupInFile = id ? (importDraftCounts.get(id) || 0) > 1 : false;
                              const dupInDb = id ? importExistingIds.has(id) : false;
                              const statusText = missing ? 'Thiếu' : dupInFile ? 'Trùng file' : dupInDb ? 'Trùng hệ thống' : '';
                              return (
                                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                                  <Input
                                    value={r.sourceQuestionId || ''}
                                    onChange={(e) => updateDraftSourceId(r.sheetRow, e.target.value)}
                                    status={missing || dupInFile || dupInDb ? 'error' : undefined}
                                    placeholder="VD: PAR006"
                                    size="small"
                                  />
                                  {statusText ? (
                                    <Typography.Text type="danger" style={{ fontSize: 11 }}>
                                      {statusText}
                                    </Typography.Text>
                                  ) : null}
                                </Space>
                              );
                            },
                          },
                          {
                            title: '',
                            key: 'remove',
                            width: 44,
                            fixed: 'right',
                            render: (_: unknown, r) => (
                              <Button
                                size="small"
                                danger
                                icon={<DeleteOutlined />}
                                onClick={() => {
                                  Modal.confirm({
                                    title: 'Xóa dòng khỏi danh sách import?',
                                    content: `Dòng sheet ${r.sheetRow}${(r.sourceQuestionId || '').trim() ? ` • ID: ${(r.sourceQuestionId || '').trim()}` : ''}`,
                                    okText: 'Xóa',
                                    cancelText: 'Hủy',
                                    okType: 'danger',
                                    onOk: () => removeImportRow(r.sheetRow),
                                  });
                                }}
                              />
                            ),
                          },
                          { title: 'Pool', dataIndex: 'poolPath', width: 180, ellipsis: true },
                          {
                            title: 'Nội dung (rút gọn)',
                            dataIndex: 'content',
                            ellipsis: true,
                            render: (t: string) => truncatePreview(t, 72),
                          },
                          {
                            title: 'Thông tin',
                            key: 'info',
                            width: 340,
                            render: (_: unknown, r) => {
                              const diff = (DIFFICULTY_LABELS as Record<string, string>)[r.difficulty] ?? r.difficulty ?? '—';
                              const ans =
                                Array.isArray(r.correctAnswer) ? r.correctAnswer.join(',') : (r.correctAnswer as string);
                              const nOpt = (r.options || []).length;
                              return (
                                <Space direction="vertical" size={2} style={{ width: '100%' }}>
                                  <Space size={6} wrap>
                                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                      Độ khó:
                                    </Typography.Text>
                                    <Tag color={DIFFICULTY_TAG_COLOR[r.difficulty] || 'default'} style={{ margin: 0 }}>
                                      {diff}
                                    </Tag>
                                  </Space>
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Đáp án:{' '}
                                    <Typography.Text strong style={{ color: '#1677ff' }}>
                                      {ans || '—'}
                                    </Typography.Text>
                                    <Typography.Text type="secondary"> • Số phương án: </Typography.Text>
                                    <Typography.Text strong>{nOpt}</Typography.Text>
                                  </Typography.Text>
                                </Space>
                              );
                            },
                          },
                          {
                            title: 'Loại câu',
                            dataIndex: 'type',
                            width: 160,
                            render: (t: string) => (
                              <Tag color={TYPE_TAG_COLOR[t] || 'default'} style={{ margin: 0 }}>
                                {(QUESTION_TYPE_LABELS as Record<string, string>)[t] ?? t ?? '—'}
                              </Tag>
                            ),
                          },
                          {
                            title: 'Chi tiết',
                            key: 'detail',
                            width: 86,
                            fixed: 'right',
                            render: (_: unknown, r) => {
                              const body = (
                                <div style={{ maxWidth: 520 }}>
                                  <Typography.Text strong>Dòng sheet {r.sheetRow}</Typography.Text>
                                  <div style={{ marginTop: 8 }}>
                                    <Descriptions size="small" column={1} bordered>
                                      <Descriptions.Item label="Question ID">
                                        {(r.sourceQuestionId || '').trim() || '—'}
                                      </Descriptions.Item>
                                      <Descriptions.Item label="Pool">
                                        {(r.poolPath || '').trim() || '—'}
                                      </Descriptions.Item>
                                      <Descriptions.Item label="Thông tin">
                                        <Space direction="vertical" size={6} style={{ width: '100%' }}>
                                          <Space wrap size={10}>
                                            <Typography.Text type="secondary">Độ khó:</Typography.Text>
                                            <Typography.Text strong>
                                              {(DIFFICULTY_LABELS as Record<string, string>)[r.difficulty] ??
                                                r.difficulty ??
                                                '—'}
                                            </Typography.Text>
                                            <Typography.Text type="secondary">Loại:</Typography.Text>
                                            <Typography.Text strong>
                                              {(QUESTION_TYPE_LABELS as Record<string, string>)[r.type] ?? r.type ?? '—'}
                                            </Typography.Text>
                                            <Typography.Text type="secondary">Đáp án:</Typography.Text>
                                            <Typography.Text strong style={{ color: '#1677ff' }}>
                                              {Array.isArray(r.correctAnswer) ? r.correctAnswer.join(',') : r.correctAnswer}
                                            </Typography.Text>
                                          </Space>
                                          <div>
                                            <Typography.Text type="secondary">Phương án:</Typography.Text>
                                            <div
                                              style={{
                                                marginTop: 6,
                                                padding: '8px 10px',
                                                borderRadius: 8,
                                                background: 'rgba(22, 119, 255, 0.06)',
                                                border: '1px solid rgba(22, 119, 255, 0.18)',
                                                whiteSpace: 'pre-wrap',
                                              }}
                                            >
                                              {(r.options || []).map((x, i) => `${optionLetter(i)}. ${x}`).join('\n')}
                                            </div>
                                          </div>
                                        </Space>
                                      </Descriptions.Item>
                                      <Descriptions.Item label="Nội dung">
                                        <div style={{ whiteSpace: 'pre-wrap' }}>{r.content}</div>
                                      </Descriptions.Item>
                                    </Descriptions>
                                  </div>
                                </div>
                              );
                              return (
                                <Popover content={body} trigger={['hover', 'click']} placement="leftTop">
                                  <Button size="small" icon={<EyeOutlined />} />
                                </Popover>
                              );
                            },
                          },
                        ]}
                      />
                    ),
                  },
                ]}
              />

              {importResult.errors.length ? (
                <Descriptions title="Chi tiết lỗi từng dòng" size="small" column={1} bordered>
                  {importResult.errors.slice(0, 40).map((e) => (
                    <Descriptions.Item key={`${e.sheetRow}-${e.message}`} label={`Dòng ${e.sheetRow}`}>
                      {e.message}
                    </Descriptions.Item>
                  ))}
                </Descriptions>
              ) : null}

              {importing ? (
                <Progress
                  percent={importProgress.total ? Math.round((importProgress.done / importProgress.total) * 100) : 0}
                  status="active"
                  format={() => `${importProgress.done}/${importProgress.total}`}
                />
              ) : null}
            </>
          ) : (
            <Typography.Text type="secondary">Chọn file để xem thống kê và preview.</Typography.Text>
          )}
        </Space>
      </Modal>

      <Modal
        title="Phát hiện câu hỏi trùng lặp"
        open={dupOpen}
        onCancel={() => !dupLoading && setDupOpen(false)}
        width={1240}
        footer={
          <Space>
            <Button
              icon={<MinusCircleOutlined />}
              onClick={() => setDupOpen(false)}
              disabled={dupLoading}
              style={{
                borderColor: 'rgba(0,0,0,0.08)',
                background: '#fafafa',
              }}
            >
              Đóng
            </Button>
            <Button
              type="primary"
              icon={<ReloadOutlined />}
              onClick={() => void runDuplicateScan()}
              loading={dupLoading}
              style={{
                boxShadow: '0 10px 24px rgba(24, 144, 255, 0.22)',
              }}
            >
              Quét lại
            </Button>
          </Space>
        }
        styles={{ body: { maxHeight: 'min(82vh, 760px)', overflowY: 'auto', overflowX: 'hidden' } }}
        destroyOnHidden
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 16,
              border: '1px solid rgba(24, 144, 255, 0.12)',
              background:
                'linear-gradient(135deg, rgba(24,144,255,0.08) 0%, rgba(255,255,255,0.98) 34%, rgba(250,250,250,1) 100%)',
              boxShadow: '0 10px 30px rgba(15, 23, 42, 0.06)',
            }}
            styles={{ body: { padding: 16 } }}
          >
            <Space direction="vertical" size={14} style={{ width: '100%' }}>
              <Row gutter={[12, 12]}>
                <Col xs={24} md={8}>
                  <Card size="small" style={{ borderRadius: 12, height: '100%' }}>
                    <Statistic
                      title="Nhóm trùng chắc chắn"
                      value={dupResult?.duplicateByFingerprint?.length || 0}
                      valueStyle={{ color: '#1677ff' }}
                    />
                  </Card>
                </Col>
                <Col xs={24} md={8}>
                  <Card size="small" style={{ borderRadius: 12, height: '100%' }}>
                    <Statistic
                      title="Cặp gần đúng"
                      value={dupResult?.fuzzyPairs?.length || 0}
                      valueStyle={{ color: '#722ed1' }}
                    />
                  </Card>
                </Col>
                <Col xs={24} md={8}>
                  <Card size="small" style={{ borderRadius: 12, height: '100%' }}>
                    <Statistic
                      title="Đã quét"
                      value={dupResult?.meta?.scanned || 0}
                      suffix="câu"
                      valueStyle={{ color: '#389e0d' }}
                    />
                  </Card>
                </Col>
              </Row>

              <Card
                size="small"
                style={{
                  borderRadius: 14,
                  border: '1px solid rgba(0,0,0,0.06)',
                  background: 'rgba(255,255,255,0.88)',
                }}
                styles={{ body: { padding: 14 } }}
              >
                <Row gutter={[12, 8]}>
                  <Col xs={24} md={10}>
                    <Form.Item label={<span style={{ fontWeight: 600 }}>Phạm vi</span>} style={{ marginBottom: 6 }}>
                      <Row gutter={8}>
                        <Col xs={24} sm={12}>
                          <Select
                            allowClear
                            placeholder="Danh mục"
                            style={{ width: '100%' }}
                            options={categoryOptions}
                            value={dupCategoryId}
                            onChange={(v) => {
                              setDupCategoryId(v);
                              setDupTopicId(undefined);
                            }}
                            showSearch
                            optionFilterProp="label"
                          />
                        </Col>
                        <Col xs={24} sm={12}>
                          <Select
                            allowClear
                            placeholder={dupCategoryId ? 'Môn học' : 'Chọn danh mục trước'}
                            style={{ width: '100%' }}
                            disabled={!dupCategoryId}
                            options={topicOptionsForDup}
                            value={dupTopicId}
                            onChange={(v) => setDupTopicId(v)}
                            showSearch
                            optionFilterProp="label"
                          />
                        </Col>
                      </Row>
                    </Form.Item>
                    <Typography.Text type="secondary" style={{ display: 'block', marginTop: -2, fontSize: 12 }}>
                      {!dupCategoryId && !dupTopicId
                        ? 'Đang quét toàn bộ ngân hàng câu hỏi. Chọn danh mục + môn học để thu hẹp phạm vi.'
                        : dupTopicId
                          ? 'Đang quét theo môn học bạn chọn.'
                          : 'Đã chọn danh mục — chọn môn học để quét, hoặc xóa danh mục để quét toàn bộ.'}
                    </Typography.Text>
                  </Col>
                  <Col xs={24} md={8}>
                    <Form.Item label={<span style={{ fontWeight: 600 }}>Chế độ</span>} style={{ marginBottom: 6 }}>
                      <Select
                        style={{ width: '100%' }}
                        value={dupMode}
                        onChange={(v) => setDupMode(v)}
                        options={[
                          { value: 'all', label: 'Tất cả' },
                          { value: 'fingerprint', label: 'Trùng nội dung chắc chắn' },
                          { value: 'fuzzy', label: 'Gợi ý trùng gần đúng' },
                        ]}
                      />
                    </Form.Item>
                  </Col>
                  <Col xs={24} md={6}>
                    <Form.Item
                      label={<span style={{ fontWeight: 600 }}>Ngưỡng gần đúng</span>}
                      style={{ marginBottom: 6 }}
                    >
                      <Slider
                        min={0.5}
                        max={0.98}
                        step={0.01}
                        value={dupThreshold}
                        onChange={(v) => setDupThreshold(v as number)}
                        tooltip={{ formatter: (v) => `${v}` }}
                      />
                    </Form.Item>
                  </Col>
                </Row>
              </Card>

              <Space wrap size={8}>
                <Tag color="geekblue">Cách tìm trùng</Tag>
                <Typography.Text type="secondary" style={{ fontSize: 12, maxWidth: 760, whiteSpace: 'normal' }}>
                  {dupMode === 'fingerprint'
                    ? 'Trùng chắc chắn: tìm các câu gần như giống hệt nhau.'
                    : dupMode === 'fuzzy'
                      ? 'Gợi ý gần đúng: tìm các câu có nội dung tương tự nhau.'
                      : 'Tất cả: quét cả câu trùng chắc chắn và câu gần giống nhau.'}
                </Typography.Text>
                <Tag color="orange">Lưu ý</Tag>
                <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: 'normal' }}>
                  Nên lọc theo môn học trước khi quét để kết quả chính xác và dễ kiểm tra hơn.
                </Typography.Text>
              </Space>
            </Space>
          </Card>

          {dupResult?.meta?.truncated ? (
            <Alert
              type="warning"
              showIcon
              message="Dữ liệu quét đã bị giới hạn"
              description={`Chỉ quét ${dupResult.meta.scanned}/${dupResult.meta.maxN} câu gần nhất. Hãy lọc theo môn học để quét chính xác hơn.`}
            />
          ) : null}

          <Tabs
            items={[
              {
                key: 'fp',
                label: `Trùng chắc chắn (${dupResult?.duplicateByFingerprint?.length || 0})`,
                children: (
                  <Table
                    size="small"
                    rowKey={(r: DupFingerprintGroup) => r.fingerprint}
                    dataSource={dupResult?.duplicateByFingerprint || []}
                    pagination={{ pageSize: 8, showSizeChanger: false }}
                    columns={[
                      {
                        title: 'STT',
                        key: 'stt',
                        width: 70,
                        render: (_: unknown, __: DupFingerprintGroup, index: number) => index + 1,
                      },
                      {
                        title: 'Danh sách câu hỏi trùng',
                        key: 'questions',
                        render: (_: unknown, r: DupFingerprintGroup) => (
                          <Table
                            size="small"
                            pagination={false}
                            rowKey={(it: DupPreviewItem) => it.id}
                            dataSource={r.items || []}
                            columns={[
                              {
                                title: 'STT',
                                key: 'stt',
                                width: 70,
                                render: (_: unknown, __: DupPreviewItem, index: number) => index + 1,
                              },
                              {
                                title: 'Nội dung',
                                key: 'content',
                                render: (_: unknown, it: DupPreviewItem) => renderDuplicateQuestionCell(it),
                              },
                              ...(canWrite || canDelete
                                ? [
                                  {
                                    title: 'Xử lý',
                                    key: 'actions',
                                    width: 120,
                                    render: (_: unknown, it: DupPreviewItem) => {
                                      const locked = !!rowById.get(it.id)?.isLockedNow;
                                      const tip = locked
                                        ? 'Câu hỏi đang được dùng trong đề và đề đang trong thời gian làm bài, không thể cập nhật hoặc xóa'
                                        : '';
                                      return (
                                        <Space size={4}>
                                          {canWrite ? (
                                            <Tooltip title={tip || 'Sửa'}>
                                              <Button
                                                size="small"
                                                icon={<EditOutlined />}
                                                onClick={() => openEditById(it.id)}
                                                disabled={locked}
                                              />
                                            </Tooltip>
                                          ) : null}
                                          {canDelete ? (
                                            <Tooltip title={tip || 'Xóa'}>
                                              <Button
                                                size="small"
                                                danger
                                                icon={<DeleteOutlined />}
                                                onClick={() => removeById(it.id)}
                                                disabled={locked}
                                              />
                                            </Tooltip>
                                          ) : null}
                                        </Space>
                                      );
                                    },
                                  },
                                ]
                                : []),
                            ]}
                          />
                        ),
                      },
                    ]}
                  />
                ),
              },
              {
                key: 'fuzzy',
                label: `Gợi ý trùng gần đúng (${dupResult?.fuzzyPairs?.length || 0})`,
                children: (
                  <Table
                    size="small"
                    rowKey={(_, i) => String(i)}
                    dataSource={dupResult?.fuzzyPairs || []}
                    pagination={{ pageSize: 12, showSizeChanger: false }}
                    columns={[
                      {
                        title: 'Tương đồng',
                        dataIndex: 'similarity',
                        width: 110,
                        render: (v: number) => `${Math.round((v || 0) * 100)}%`,
                      },
                      {
                        title: 'Danh sách câu hỏi gần đúng',
                        key: 'questions',
                        render: (_: unknown, r: DupFuzzyPair) => {
                          const items = [r.a, r.b].filter(Boolean);
                          return (
                            <Table
                              size="small"
                              pagination={false}
                              rowKey={(it: DupPreviewItem) => it.id}
                              dataSource={items}
                              columns={[
                                {
                                  title: 'STT',
                                  key: 'stt',
                                  width: 70,
                                  render: (_: unknown, __: DupPreviewItem, index: number) => index + 1,
                                },
                                {
                                  title: 'Nội dung',
                                  key: 'content',
                                  render: (_2: unknown, it: DupPreviewItem) => renderDuplicateQuestionCell(it),
                                },
                                ...(canWrite || canDelete
                                  ? [
                                    {
                                      title: 'Xử lý',
                                      key: 'actions',
                                      width: 120,
                                      render: (_2: unknown, it: DupPreviewItem) => {
                                        const locked = !!rowById.get(it.id)?.isLockedNow;
                                        const tip = locked
                                          ? 'Câu hỏi đang được dùng trong đề và đề đang trong thời gian làm bài, không thể cập nhật hoặc xóa'
                                          : '';
                                        return (
                                          <Space size={4}>
                                            {canWrite ? (
                                              <Tooltip title={tip || 'Sửa'}>
                                                <Button
                                                  size="small"
                                                  icon={<EditOutlined />}
                                                  onClick={() => openEditById(it.id)}
                                                  disabled={locked}
                                                />
                                              </Tooltip>
                                            ) : null}
                                            {canDelete ? (
                                              <Tooltip title={tip || 'Xóa'}>
                                                <Button
                                                  size="small"
                                                  danger
                                                  icon={<DeleteOutlined />}
                                                  onClick={() => removeById(it.id)}
                                                  disabled={locked}
                                                />
                                              </Tooltip>
                                            ) : null}
                                          </Space>
                                        );
                                      },
                                    },
                                  ]
                                  : []),
                              ]}
                            />
                          );
                        },
                      },
                    ]}
                  />
                ),
              },
            ]}
          />
        </Space>
      </Modal>

      <Modal
        title="Resolve trùng Question ID"
        open={dupResolveOpen}
        onCancel={() => !dupResolving && setDupResolveOpen(false)}
        width={720}
        destroyOnHidden
        footer={
          <Space>
            <Button onClick={() => setDupResolveOpen(false)} disabled={dupResolving}>
              Đóng
            </Button>
            <Button type="primary" onClick={() => void runResolveDupId()} loading={dupResolving}>
              Thực hiện
            </Button>
          </Space>
        }
      >
        {dupResolveGroup ? (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Alert
              type="warning"
              showIcon
              message={`Question ID: ${dupResolveGroup.sourceQuestionId}`}
              description="Chọn 1 câu canonical giữ lại ID, các câu còn lại sẽ được resolve theo chiến lược bên dưới."
            />

            <div>
              <Typography.Text strong>Chiến lược</Typography.Text>
              <Radio.Group
                style={{ width: '100%', marginTop: 8 }}
                value={dupResolveStrategy}
                onChange={(e) => setDupResolveStrategy(e.target.value)}
                disabled={dupResolving}
              >
                <Space direction="vertical">
                  <Radio value="null">Đặt `sourceQuestionId = null` cho các câu còn lại (an toàn nhất)</Radio>
                  <Radio value="suffix">Thêm hậu tố `~2/~3...` cho các câu còn lại</Radio>
                </Space>
              </Radio.Group>
            </div>

            <div>
              <Typography.Text strong>Chọn canonical</Typography.Text>
              <Radio.Group
                style={{ width: '100%', marginTop: 8 }}
                value={dupResolveCanonicalId}
                onChange={(e) => setDupResolveCanonicalId(e.target.value)}
                disabled={dupResolving}
              >
                <Space direction="vertical" style={{ width: '100%' }}>
                  {(dupResolveGroup.items || []).map((it: DupPreviewItem) => (
                    <Radio key={it.id} value={it.id}>
                      <Space direction="vertical" size={0}>
                        <Typography.Text style={{ fontSize: 12 }}>{it.preview || it.id}</Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                          {it.id}
                        </Typography.Text>
                      </Space>
                    </Radio>
                  ))}
                </Space>
              </Radio.Group>
            </div>

            {dupResolving || dupResolveProgress.total ? (
              <Progress
                percent={
                  dupResolveProgress.total
                    ? Math.round((dupResolveProgress.done / dupResolveProgress.total) * 100)
                    : 0
                }
                status={dupResolving ? 'active' : 'normal'}
                format={() => `${dupResolveProgress.done}/${dupResolveProgress.total}`}
              />
            ) : null}
          </Space>
        ) : (
          <Typography.Text type="secondary">Chọn một nhóm trùng ID để resolve.</Typography.Text>
        )}
      </Modal>

      {/* Phase 3 — Move chapter modal (single + bulk) */}
      <Modal
        title={
          moveChapterTargets.length === 1
            ? 'Chuyển chương — 1 câu hỏi'
            : `Chuyển chương — ${moveChapterTargets.length} câu hỏi`
        }
        open={moveChapterOpen}
        onCancel={() => setMoveChapterOpen(false)}
        onOk={submitMoveChapter}
        okText="Chuyển"
        okButtonProps={{ disabled: !moveChapterTargetId, loading: moveChapterLoading }}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
          Chọn chương đích trong cùng môn học. Backend sẽ ghi audit log{' '}
          <code>QUESTION_MOVED</code> cho mỗi câu.
        </Typography.Paragraph>
        <Form layout="vertical">
          <Form.Item label="Chương đích" required>
            <Select
              showSearch
              optionFilterProp="label"
              value={moveChapterTargetId}
              onChange={setMoveChapterTargetId}
              options={moveChapterOptions}
              placeholder={moveChapterLoading ? 'Đang tải chương...' : 'Chọn chương đích'}
              disabled={moveChapterLoading}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Gán Level hàng loạt */}
      <Modal
        title={`Gán Level — ${selectedRowKeys.length} câu hỏi`}
        open={bulkLevelOpen}
        onCancel={() => setBulkLevelOpen(false)}
        onOk={submitBulkLevel}
        okText="Gán Level"
        okButtonProps={{ disabled: !bulkLevelValue, loading: bulkLevelSaving }}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
          Level dùng để lọc câu khi tạo đề (chọn {tax.tier2Label} + Level → hệ thống tự bốc câu phù hợp).
          Câu chưa có Level sẽ không được bốc vào đề có lọc theo Level.
        </Typography.Paragraph>
        <Form layout="vertical">
          <Form.Item label="Level áp dụng cho tất cả câu đã chọn" required>
            <Select
              value={bulkLevelValue}
              onChange={setBulkLevelValue}
              placeholder="Chọn Level"
              options={[
                ...levels.map((l) => ({ value: l.id, label: `${l.code} — ${l.name}` })),
                { value: '__NONE__', label: 'Gỡ Level (để trống)' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* Phase 5 (AI authoring) — modal sinh biến thể AI */}
      <Modal
        title="Sinh biến thể AI"
        open={!!generateVariantsTarget}
        onCancel={() => setGenerateVariantsTarget(null)}
        onOk={runGenerateVariants}
        okText="Sinh biến thể"
        okButtonProps={{ loading: generateVariantsLoading }}
        destroyOnHidden
      >
        <Typography.Paragraph type="secondary" style={{ fontSize: 13 }}>
          AI sẽ diễn đạt lại câu hỏi gốc, giữ nguyên dữ kiện nghiệp vụ và đáp án đúng. Biến thể
          mới vào hàng đợi <strong>IN_REVIEW</strong> ("AI chờ duyệt") — không bao giờ tự động
          duyệt thẳng.
        </Typography.Paragraph>
        <Form layout="vertical">
          <Form.Item label="Số biến thể">
            <InputNumber
              min={1}
              max={10}
              value={generateVariantsCount}
              onChange={(v) => setGenerateVariantsCount(v ?? 3)}
              style={{ width: '100%' }}
            />
          </Form.Item>
          <Form.Item label="Provider (tuỳ chọn — bỏ trống dùng mặc định)">
            <Select
              allowClear
              placeholder="Mặc định hệ thống"
              value={generateVariantsProvider}
              onChange={setGenerateVariantsProvider}
              options={[
                { value: 'anthropic', label: 'Claude (Anthropic)' },
                { value: 'openai', label: 'ChatGPT (OpenAI)' },
                { value: 'google', label: 'Gemini (Google)' },
                { value: 'gemma', label: 'Gemma / Ollama' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
