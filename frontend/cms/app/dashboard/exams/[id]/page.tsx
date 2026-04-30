'use client';

import {
  ArrowLeftOutlined,
  AppstoreTwoTone,
  AppstoreOutlined,
  CalendarTwoTone,
  CopyOutlined,
  DatabaseTwoTone,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
  FileTextTwoTone,
  FileTextOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  NumberOutlined,
  PlusOutlined,
  RocketOutlined,
  SaveOutlined,
  SettingTwoTone,
  TagsTwoTone,
  TeamOutlined,
  FormOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Collapse,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popover,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { topicSelectOptions, topicsInCategory } from '@/lib/topic-select-options';
import { bindAntTablePagination, createSttColumn, createSttColumnStatic } from '@/lib/table-stt';
import type { CategoryRow, TopicOption } from '@/models';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { attemptStatusLabel, examStatusLabel, examStatusSelectOptions } from '@/lib/dashboard-labels';

const C = {
  primary: '#1d8fcf',
  ink: 'rgba(0, 0, 0, 0.88)',
};

const BTN = {
  radius: 10,
  primary: {
    borderRadius: 10,
    fontWeight: 700,
    background: 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)',
    border: 'none',
    boxShadow: '0 6px 18px rgba(29, 143, 207, 0.28)',
  } as const,
  normal: { borderRadius: 10, fontWeight: 600 } as const,
};

function toUiErrorMessage(err: unknown): string | null {
  // `apiFetch` throw new Error(text) với `text` có thể là JSON từ backend NestJS.
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in (err as any)
          ? String((err as any).message ?? '')
          : '';
  const text = String(raw || '').trim();
  if (!text) return null;

  // Try parse JSON: { message, error, statusCode } hoặc variants.
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text) as any;
      const msg = parsed?.message;
      if (Array.isArray(msg)) return msg.filter(Boolean).join(', ');
      if (typeof msg === 'string' && msg.trim()) return msg.trim();
    } catch {
      // ignore
    }
  }
  return text;
}

type PoolGroup = {
  id: string;
  code: string;
  pickCount: number;
  members: { question: { id: string; content: string; type: string } }[];
};

type ExamSection = {
  id: string;
  orderIndex: number;
  code: string;
  title: string;
  examQuestionGroups?: PoolGroup[];
};

type Dept = { id: string; name: string };

type ExamDetail = {
  id: string;
  title: string;
  instruction: string | null;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  isDynamic?: boolean;
  matrixConfig?: {
    rows?: { topicId: string; count: number; points?: number; difficulty?: string }[];
  };
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  revealAnswersAfterSubmit?: boolean;
  revealAnswersAt?: string | null;
  /** Phase B — chủ đề "nhà chính" của đề; null = đề tổng hợp / để hệ thống tự chọn. */
  primaryTopicId?: string | null;
  examDepartments?: { department: Dept }[];
  sections: ExamSection[];
  examQuestions: {
    id: string;
    orderIndex: number;
    points: string;
    questionId: string | null;
    groupId: string | null;
    section: { id: string; code: string; title: string };
    question: { id: string; content: string; type: string } | null;
    group: { id: string; code: string; pickCount: number } | null;
  }[];
};

/**
 * Phase B — phân bổ chủ đề được cache ở backend (`exam_topic_stats`).
 * Endpoint: GET /exams/:id/topic-stats. Mỗi mutation thay đổi câu hỏi
 * sẽ trigger recompute → page reload sau save sẽ thấy số liệu mới.
 */
type TopicDistribution = {
  examId: string;
  primaryTopicId: string | null;
  totalQuestions: number;
  isStale: boolean;
  topics: Array<{
    topicId: string;
    name: string;
    slug: string | null;
    categoryId: string;
    categoryName: string;
    questionCount: number;
    sharePct: number;
    isPrimary: boolean;
  }>;
};

/**
 * Phase B — Widget hiển thị phân bổ chủ đề + dropdown chọn primary topic.
 *
 * Hai phần:
 *   1. Stacked bar + chip per topic — quick scan độ tập trung của đề.
 *   2. Dropdown "Chủ đề chính" — admin override hoặc để hệ thống tự chọn.
 *
 * Quy tắc cảnh báo (không block):
 *   - Đề chưa có câu hỏi → không hiển thị bar (Empty state).
 *   - Primary đã set nhưng chiếm < 30% → Alert warning ("không phù hợp").
 *   - Primary chưa set + có topic ≥ 40% → Info: hệ thống sẽ auto-pick.
 *   - Primary chưa set + không topic nào ≥ 40% → Info: đề tổng hợp.
 */

/**
 * Phải khớp với `PRIMARY_AUTO_PICK_THRESHOLD_PCT` ở backend
 * (`exam-topic-stats.service.ts`). FE dùng để render preview "khi publish hệ
 * thống sẽ chọn X (Y%)" — nếu BE đổi ngưỡng, sửa cả 2.
 */
const PRIMARY_AUTO_PICK_THRESHOLD_PCT = 40;

/**
 * Ngưỡng FE-only — cảnh báo admin khi pick primary có sharePct quá thấp.
 * Đặt < threshold auto-pick để admin có khoảng "đèn vàng" trước khi
 * primary trông kỳ trên trang topic. Không phải policy backend.
 */
const PRIMARY_TOPIC_WEAK_PCT = 30;

/** Sentinel cho dropdown — null primaryTopicId trong UI thành '__auto__' string. */
const AUTO_VALUE = '__auto__';

/** Dải màu deterministic cho stacked bar + chip — hoist module-scope để không re-allocate mỗi render. */
const TOPIC_DIST_PALETTE = [
  '#1d8fcf', // brand
  '#10b981', // green
  '#f59e0b', // amber
  '#8b5cf6', // violet
  '#ef4444', // red
  '#06b6d4', // cyan
  '#ec4899', // pink
  '#84cc16', // lime
];

function TopicDistributionCard({
  exam,
  dist,
  topics,
  canWrite,
  editLocked,
  saving,
  onSave,
}: {
  exam: ExamDetail | null;
  dist: TopicDistribution | null;
  topics: TopicOption[];
  canWrite: boolean;
  editLocked: boolean;
  saving: boolean;
  onSave: (topicId: string | null) => Promise<void> | void;
}) {
  const items = dist?.topics ?? [];
  const hasData = items.length > 0;
  const primaryItem = items.find((t) => t.isPrimary);
  const primaryShare = primaryItem?.sharePct ?? 0;

  // Dropdown options: "Hệ thống tự chọn" + tất cả topic ACTIVE.
  // Topic đã có trong đề được sort lên đầu, hiển thị share %.
  const inExamTopicIds = new Set(items.map((t) => t.topicId));
  const dropdownOptions = [
    {
      value: AUTO_VALUE,
      label: 'Hệ thống tự chọn (auto)',
    },
    ...items.map((t) => ({
      value: t.topicId,
      label: `${t.name} — ${t.sharePct.toFixed(1)}%`,
    })),
    ...topics
      .filter((t) => !inExamTopicIds.has(t.id))
      .map((t) => ({
        value: t.id,
        label: t.category ? `${t.name} (${t.category.name}) — chưa có câu` : `${t.name} — chưa có câu`,
      })),
  ];

  const currentValue = exam?.primaryTopicId ?? AUTO_VALUE;

  return (
    <Card
      size="small"
      variant="borderless"
      style={{
        borderRadius: 18,
        background: 'linear-gradient(180deg, rgba(29,143,207,0.06), rgba(255,255,255,1))',
        border: '1px solid rgba(29,143,207,0.10)',
      }}
      styles={{ body: { padding: 14 } }}
    >
      <Space align="center" style={{ width: '100%', justifyContent: 'space-between', marginBottom: 10 }}>
        <Space size={10} align="center">
          <TagsTwoTone twoToneColor="#1d8fcf" />
          <div>
            <Typography.Text strong>Chủ đề & phân bổ câu hỏi</Typography.Text>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
              Topic được tính tự động từ câu hỏi của đề. Đặt &ldquo;chủ đề chính&rdquo; để đề xuất hiện ở trang chủ đề tương ứng.
            </Typography.Text>
          </div>
        </Space>
        {dist?.totalQuestions ? (
          <Tag color="blue" style={{ borderRadius: 999, fontWeight: 700 }}>
            {dist.totalQuestions} câu · {items.length} chủ đề
          </Tag>
        ) : null}
      </Space>

      {!hasData ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              Đề chưa có câu hỏi nào — phân bổ sẽ hiện sau khi thêm slot/pool.
            </Typography.Text>
          }
          style={{ margin: '14px 0' }}
        />
      ) : (
        <>
          {/* Stacked bar — bề ngang full, màu theo topic */}
          <div
            role="img"
            aria-label="Phân bổ câu hỏi theo chủ đề"
            style={{
              height: 14,
              borderRadius: 999,
              overflow: 'hidden',
              display: 'flex',
              background: 'rgba(15,23,42,0.06)',
              marginBottom: 10,
            }}
          >
            {items.map((t, i) => (
              <Tooltip
                key={t.topicId}
                title={`${t.name} — ${t.sharePct.toFixed(1)}% (${t.questionCount} câu)`}
              >
                <div
                  style={{
                    width: `${t.sharePct}%`,
                    background: TOPIC_DIST_PALETTE[i % TOPIC_DIST_PALETTE.length],
                    transition: 'width 200ms ease',
                  }}
                />
              </Tooltip>
            ))}
          </div>

          {/* Topic chips */}
          <Space wrap size={[8, 8]} style={{ marginBottom: 14 }}>
            {items.map((t, i) => (
              <Tag
                key={t.topicId}
                style={{
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontSize: 12,
                  fontWeight: 600,
                  borderColor: TOPIC_DIST_PALETTE[i % TOPIC_DIST_PALETTE.length],
                  color: TOPIC_DIST_PALETTE[i % TOPIC_DIST_PALETTE.length],
                  background: 'transparent',
                }}
              >
                {t.isPrimary && '★ '}
                {t.name} · {t.sharePct.toFixed(1)}%
              </Tag>
            ))}
          </Space>
        </>
      )}

      {/* Primary topic selector — plain label + Select. KHÔNG dùng AntD <Form>
          ở đây vì không có validation/submit; useForm() bị tách rời sẽ log
          warning "Instance created by useForm is not connected to any Form
          element". Dropdown tự call onSave qua onChange — không cần Form magic. */}
      <div style={{ marginTop: hasData ? 0 : 10, marginBottom: 8 }}>
        <label
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: 14,
            fontWeight: 500,
            color: 'rgba(0,0,0,0.88)',
            marginBottom: 8,
          }}
        >
          <TagsTwoTone twoToneColor="#1d8fcf" />
          <span>Chủ đề chính của đề</span>
          <Tooltip title='Đề sẽ xuất hiện ở mục "Đề chính" của chủ đề được chọn. Để Auto = hệ thống chọn topic chiếm ≥ 40% (nếu có), không thì xếp vào "Đề tổng hợp".'>
            <InfoCircleOutlined style={{ color: 'rgba(0,0,0,0.45)' }} />
          </Tooltip>
        </label>
        <Select
          value={currentValue}
          onChange={(v) => onSave(v === AUTO_VALUE ? null : v)}
          options={dropdownOptions}
          disabled={!canWrite || editLocked || saving}
          loading={saving}
          showSearch
          optionFilterProp="label"
          style={{ maxWidth: 480, width: '100%' }}
        />
      </div>

      {/* Validation/info messages — never blocking */}
      {primaryItem && primaryShare < PRIMARY_TOPIC_WEAK_PCT && (
        <Alert
          type="warning"
          showIcon
          style={{ borderRadius: 10 }}
          message={
            <Typography.Text style={{ fontSize: 13 }}>
              <strong>{primaryItem.name}</strong> chỉ chiếm{' '}
              <strong>{primaryShare.toFixed(1)}%</strong> số câu — đề sẽ trông kỳ trên trang chủ đề
              này. Cân nhắc chuyển sang &ldquo;Hệ thống tự chọn&rdquo; hoặc thêm câu thuộc chủ đề này.
            </Typography.Text>
          }
        />
      )}
      {!primaryItem && hasData && (
        <Alert
          type="info"
          showIcon
          style={{ borderRadius: 10 }}
          message={
            <Typography.Text style={{ fontSize: 13 }}>
              {items[0] && items[0].sharePct >= PRIMARY_AUTO_PICK_THRESHOLD_PCT ? (
                <>
                  Đang ở chế độ <strong>Auto</strong>. Khi xuất bản, hệ thống sẽ chọn{' '}
                  <strong>{items[0].name}</strong> ({items[0].sharePct.toFixed(1)}%) làm chủ đề chính.
                </>
              ) : (
                <>
                  Đang ở chế độ <strong>Auto</strong>. Không có chủ đề nào chiếm ≥{' '}
                  {PRIMARY_AUTO_PICK_THRESHOLD_PCT}% — đề sẽ được xếp vào mục{' '}
                  <strong>&ldquo;Đề tổng hợp&rdquo;</strong>, hiển thị ở các trang chủ đề liên quan.
                </>
              )}
            </Typography.Text>
          }
        />
      )}
      {dist?.isStale && (
        <Alert
          type="info"
          showIcon
          style={{ borderRadius: 10, marginTop: 8 }}
          message="Phân bổ vừa được tính lại từ dữ liệu mới."
        />
      )}
    </Card>
  );
}

function DraggableRow(props: React.HTMLAttributes<HTMLTableRowElement> & { 'data-row-key': string }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props['data-row-key'] });

  const style: React.CSSProperties = {
    ...props.style,
    transform: CSS.Transform.toString(transform),
    transition,
    cursor: 'grab',
    ...(isDragging ? { opacity: 0.6 } : null),
  };

  return <tr ref={setNodeRef} style={style} {...props} {...attributes} {...listeners} />;
}

type ExamQuestionSlot = NonNullable<ExamDetail['examQuestions']>[number];
type AttemptRow = {
  id: string;
  status: string;
  user: { fullName: string };
  startTime: string;
  endTime?: string | null;
  // Prisma Decimal có thể serialize thành string/number tuỳ runtime, nên để rộng kiểu.
  totalScore?: unknown;
  departmentAtAttempt?: Dept | null;
  // Thống kê nhanh (computed ở backend)
  usageCount?: number;
  gradedCount?: number;
  correctCount?: number;
  correctRate?: number | null;
};

type QuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
const MATRIX_DIFFICULTIES = new Set<QuestionDifficulty>(['EASY', 'MEDIUM', 'HARD']);

type QOpt = { id: string; content: string; type: string; topicId: string; difficulty?: string };
type MatrixRow = { topicId: string; count: number; points: number; difficulty?: QuestionDifficulty };

const ATTEMPT_STATUS_COLOR: Record<string, string> = {
  IN_PROGRESS: 'processing',
  SUBMITTED: 'geekblue',
  PENDING_GRADING: 'warning',
  COMPLETED: 'success',
  EXPIRED: 'error',
};

function matrixSegmentKey(topicId: string, difficulty?: QuestionDifficulty): string {
  return `${topicId}|${difficulty ?? 'ALL'}`;
}

function parseMatrixSegmentKey(key: string): { topicId: string; difficulty?: QuestionDifficulty } {
  const i = key.indexOf('|');
  if (i < 0) return { topicId: key };
  const topicId = key.slice(0, i);
  const rest = key.slice(i + 1);
  if (rest === 'ALL') return { topicId };
  if (MATRIX_DIFFICULTIES.has(rest as QuestionDifficulty)) return { topicId, difficulty: rest as QuestionDifficulty };
  return { topicId };
}

const DIFFICULTY_LABELS: Record<QuestionDifficulty, string> = {
  EASY: 'Dễ',
  MEDIUM: 'Trung bình',
  HARD: 'Khó',
};

const QUESTION_TYPE_LABELS: Record<string, string> = {
  SINGLE_CHOICE: 'Trắc nghiệm 1 đáp án',
  MULTI_CHOICE: 'Trắc nghiệm nhiều đáp án',
  LISTENING_MC: 'Nghe hiểu (trắc nghiệm)',
  READING_MC: 'Đọc hiểu (trắc nghiệm)',
  ERROR_IDENTIFICATION: 'Tìm lỗi sai',
  OFFICE_TASK: 'Bài tập tin học',
  ESSAY: 'Tự luận',
};

function questionTypeLabel(type: string | undefined | null): string {
  if (!type) return '—';
  return QUESTION_TYPE_LABELS[type] ?? type;
}

function questionMatchesPickerDifficulty(q: QOpt, filter: string | undefined): boolean {
  if (!filter) return true;
  const d = (q.difficulty ?? '').trim();
  if (filter === '__NONE__') return !d || !MATRIX_DIFFICULTIES.has(d as QuestionDifficulty);
  return d === filter;
}

function normalizeMatrixRows(raw: unknown): MatrixRow[] {
  if (!raw || typeof raw !== 'object') return [];
  const rows = (raw as { rows?: unknown }).rows;
  if (!Array.isArray(rows)) return [];
  const out: MatrixRow[] = [];
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const topicId = typeof o.topicId === 'string' ? o.topicId : '';
    const count = Math.max(0, Math.floor(Number(o.count) || 0));
    const pointsRaw = o.points != null ? Number(o.points) : 1;
    const points = Number.isFinite(pointsRaw) && pointsRaw >= 0 ? pointsRaw : 1;
    const diffRaw = o.difficulty;
    let difficulty: QuestionDifficulty | undefined;
    if (typeof diffRaw === 'string' && MATRIX_DIFFICULTIES.has(diffRaw as QuestionDifficulty)) {
      difficulty = diffRaw as QuestionDifficulty;
    }
    if (!topicId || count <= 0) continue;
    out.push(difficulty ? { topicId, count, points, difficulty } : { topicId, count, points });
  }
  return out;
}

export default function ExamDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { message, modal } = App.useApp();
  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [questions, setQuestions] = useState<QOpt[]>([]);
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  /** Phase B — phân bổ chủ đề (cache từ exam_topic_stats). null = chưa tải. */
  const [topicDist, setTopicDist] = useState<TopicDistribution | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingDynamic, setSavingDynamic] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [dynamicEnabled, setDynamicEnabled] = useState(false);
  const [dynamicDirty, setDynamicDirty] = useState(false);
  const [matrixRows, setMatrixRows] = useState<MatrixRow[]>([]);
  const [secOpen, setSecOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);
  const [secForm] = Form.useForm<{ code: string; title: string; instruction?: string }>();
  const [slotForm] = Form.useForm<{ sectionId: string; points: number; questionIds: string[] }>();
  const [groupForm] = Form.useForm<{ code: string; pickCount: number; questionIds?: string[] }>();
  const [editGroupForm] = Form.useForm<{ pickCount: number }>();
  const [memberForm] = Form.useForm<{ questionIds: string[] }>();
  const [poolSlotForm] = Form.useForm<{ sectionId: string; points: number; groupId: string }>();
  const [basicForm] = Form.useForm<{ title: string; instruction?: string | null; displayMode: string }>();
  const [settingsForm] = Form.useForm<{
    departmentIds?: string[];
    maxAttemptsPerUser?: number | null;
    availability?: [Dayjs, Dayjs] | null;
    revealAnswersAfterSubmit?: boolean;
    revealAnswersAt?: Dayjs | null;
  }>();
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingBasic, setSavingBasic] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [poolSectionId, setPoolSectionId] = useState<string | null>(null);
  const [memberOpen, setMemberOpen] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [editGroupOpen, setEditGroupOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<PoolGroup | null>(null);
  const [poolSlotOpen, setPoolSlotOpen] = useState(false);
  const [qPickerCategoryId, setQPickerCategoryId] = useState<string | undefined>();
  const [qPickerTopic, setQPickerTopic] = useState<string | undefined>();
  const [qPickerType, setQPickerType] = useState<string | undefined>();
  const [qPickerDifficulty, setQPickerDifficulty] = useState<string | undefined>();
  const [slotTablePg, setSlotTablePg] = useState({ current: 1, pageSize: 15 });
  const [attemptsTablePg, setAttemptsTablePg] = useState({ current: 1, pageSize: 8 });

  const [attemptDetailOpen, setAttemptDetailOpen] = useState(false);
  const [attemptDetailLoading, setAttemptDetailLoading] = useState(false);
  const [attemptDetail, setAttemptDetail] = useState<any | null>(null);
  const openAttemptDetail = async (attemptId: string) => {
    setAttemptDetailOpen(true);
    setAttemptDetailLoading(true);
    setAttemptDetail(null);
    try {
      const data = await apiFetch<any>(`/attempts/${attemptId}`);
      setAttemptDetail(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được chi tiết bài thi');
      setAttemptDetailOpen(false);
    } finally {
      setAttemptDetailLoading(false);
    }
  };
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['exams:write']);
  const canPublish = hasPerms(['exams:publish']);
  const canDelete = hasPerms(['exams:delete']);
  const canGrade = hasPerms(['grading:write']);

  const editLocked = Boolean(exam?.status === 'PUBLISHED');

  const attemptSummary = useMemo(() => {
    const total = attempts.length;
    const inProgressCount = attempts.filter((a) => a.status === 'IN_PROGRESS').length;
    const finishedCount = Math.max(0, total - inProgressCount);
    const finishedRate = total ? (finishedCount / total) * 100 : 0;
    const gradedTotal = attempts.reduce((sum, a) => sum + (a.gradedCount ?? 0), 0);
    const correctTotal = attempts.reduce((sum, a) => sum + (a.correctCount ?? 0), 0);
    const wrongTotal = Math.max(0, gradedTotal - correctTotal);
    const correctRate = gradedTotal > 0 ? correctTotal / gradedTotal : null;

    return { total, inProgressCount, finishedCount, finishedRate, gradedTotal, correctTotal, wrongTotal, correctRate };
  }, [attempts]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [slotOrderBySection, setSlotOrderBySection] = useState<Record<string, string[]>>({});
  const [savingSlotOrder, setSavingSlotOrder] = useState(false);
  const [sectionOrder, setSectionOrder] = useState<string[]>([]);
  const [savingSectionOrder, setSavingSectionOrder] = useState(false);

  const poolSlotSectionId = Form.useWatch('sectionId', poolSlotForm);

  const nextOrderIndexBySectionId = useMemo(() => {
    const m = new Map<string, number>();
    for (const slot of exam?.examQuestions || []) {
      const secId = slot.section?.id;
      if (!secId) continue;
      const cur = m.get(secId) ?? -1;
      m.set(secId, Math.max(cur, Number(slot.orderIndex) || 0));
    }
    for (const s of exam?.sections || []) {
      if (!m.has(s.id)) m.set(s.id, -1);
    }
    // next = max + 1
    const out = new Map<string, number>();
    for (const [k, v] of m.entries()) out.set(k, v + 1);
    return out;
  }, [exam]);

  useEffect(() => {
    const sections = exam?.sections || [];
    const slots = exam?.examQuestions || [];
    const m: Record<string, string[]> = {};
    for (const s of sections) m[s.id] = [];
    for (const slot of slots) {
      const secId = slot.section?.id;
      if (!secId) continue;
      if (!m[secId]) m[secId] = [];
      m[secId].push(slot.id);
    }
    for (const secId of Object.keys(m)) {
      m[secId].sort((a, b) => {
        const sa = slots.find((x) => x.id === a);
        const sb = slots.find((x) => x.id === b);
        return (sa?.orderIndex ?? 0) - (sb?.orderIndex ?? 0);
      });
    }
    setSlotOrderBySection(m);
  }, [exam?.id, exam?.sections, exam?.examQuestions]);

  useEffect(() => {
    const sections = (exam?.sections || []).slice().sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
    setSectionOrder(sections.map((s) => s.id));
  }, [exam?.id, exam?.sections]);

  useEffect(() => {
    // Khi đổi phần thi thì reset pool để tránh chọn nhầm pool ở phần khác.
    poolSlotForm.setFieldsValue({ groupId: undefined as unknown as string });
  }, [poolSlotSectionId, poolSlotForm]);

  const topicLabelById = useMemo(() => {
    const m = new Map<string, string>();
    for (const opt of topicSelectOptions(topics, true)) {
      m.set(opt.value, opt.label);
    }
    return m;
  }, [topics]);

  const topicById = useMemo(() => {
    const m = new Map<string, TopicOption>();
    for (const t of topics) m.set(t.id, t);
    return m;
  }, [topics]);

  const categoryOptionsForExam = useMemo(
    () => categories.map((c) => ({ value: c.id, label: c.name })),
    [categories],
  );

  const topicOptionsForQPicker = useMemo(
    () => topicSelectOptions(topicsInCategory(topics, qPickerCategoryId), false),
    [topics, qPickerCategoryId],
  );

  /** Chủ đề mặc định khi thêm dòng ma trận (ưu tiên danh mục đầu tiên). */
  const defaultMatrixTopicId = useMemo(() => {
    if (!topics.length) return '';
    const firstCat = categories[0]?.id;
    if (firstCat) {
      const t = topicsInCategory(topics, firstCat)[0];
      if (t) return t.id;
    }
    return topics[0].id;
  }, [topics, categories]);

  /** Số câu trong kho theo segment: `topicId|ALL` (mọi độ khó) hoặc `topicId|EASY|MEDIUM|HARD`. */
  const availableCountBySegment = useMemo(() => {
    const m = new Map<string, number>();
    for (const q of questions) {
      const allKey = matrixSegmentKey(q.topicId, undefined);
      m.set(allKey, (m.get(allKey) ?? 0) + 1);
      const d = q.difficulty;
      if (typeof d === 'string' && MATRIX_DIFFICULTIES.has(d as QuestionDifficulty)) {
        const dk = matrixSegmentKey(q.topicId, d as QuestionDifficulty);
        m.set(dk, (m.get(dk) ?? 0) + 1);
      }
    }
    return m;
  }, [questions]);

  const requiredCountBySegment = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of matrixRows) {
      if (!r.topicId) continue;
      const key = matrixSegmentKey(r.topicId, r.difficulty);
      m.set(key, (m.get(key) ?? 0) + (Number.isFinite(r.count) ? r.count : 0));
    }
    return m;
  }, [matrixRows]);

  /** Mọi câu đã gắn vào đề: slot cố định + mọi câu trong pool (không cho trùng trong cùng một đề). */
  const usedQuestionIdsInExam = useMemo(() => {
    const ids = new Set<string>();
    for (const slot of exam?.examQuestions || []) {
      if (slot.questionId) ids.add(slot.questionId);
    }
    for (const sec of exam?.sections || []) {
      for (const g of sec.examQuestionGroups || []) {
        for (const m of g.members || []) ids.add(m.question.id);
      }
    }
    return ids;
  }, [exam]);

  const questionTypeSelectOptions = useMemo(() => {
    const s = new Set<string>();
    for (const q of questions) s.add(q.type);
    return Array.from(s)
      .sort()
      .map((t) => ({ value: t, label: questionTypeLabel(t) }));
  }, [questions]);

  /** Câu chưa gắn đề, sau khi lọc chủ đề / loại / độ khó (dùng trong modal gắn câu). */
  const filteredQuestionsForPicker = useMemo(() => {
    return questions.filter((q) => {
      if (usedQuestionIdsInExam.has(q.id)) return false;
      if (qPickerTopic) {
        if (q.topicId !== qPickerTopic) return false;
      } else if (qPickerCategoryId) {
        const t = topicById.get(q.topicId);
        if (t?.category?.id !== qPickerCategoryId) return false;
      }
      if (qPickerType && q.type !== qPickerType) return false;
      return questionMatchesPickerDifficulty(q, qPickerDifficulty);
    });
  }, [
    questions,
    usedQuestionIdsInExam,
    qPickerTopic,
    qPickerCategoryId,
    qPickerType,
    qPickerDifficulty,
    topicById,
  ]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Phase B — load distribution song song với exam detail. Endpoint
      // tự refresh cache nếu phát hiện stale, nên luôn trả số liệu mới nhất.
      const [e, q, att, dist] = await Promise.all([
        apiFetch<ExamDetail>(`/exams/${id}`),
        apiFetch<QOpt[]>('/questions'),
        apiFetch<AttemptRow[]>(`/exams/${id}/attempts`),
        apiFetch<TopicDistribution>(`/exams/${id}/topic-stats`).catch(
          () => null,
        ),
      ]);
      setExam(e);
      setQuestions(q);
      setAttempts(att);
      setTopicDist(dist);
      // Nếu user vừa bật/tắt switch nhưng chưa bấm "Lưu cấu hình", không tự reset theo server khi load lại (vd: sau khi submit popup).
      if (!dynamicDirty) {
        setDynamicEnabled(Boolean(e.isDynamic));
      }
      setMatrixRows(normalizeMatrixRows(e.matrixConfig));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được đề');
    } finally {
      setLoading(false);
    }
  }, [id, dynamicDirty, message]);

  const loadTopics = useCallback(async () => {
    try {
      const t = await apiFetch<TopicOption[]>('/topics');
      setTopics(t);
    } catch {
      setTopics([]);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const c = await apiFetch<CategoryRow[]>('/categories');
      setCategories(c);
    } catch {
      setCategories([]);
    }
  }, []);

  const loadDepartments = useCallback(async () => {
    try {
      const d = await apiFetch<Dept[]>('/departments');
      setDepartments(d);
    } catch {
      setDepartments([]);
    }
  }, []);

  useEffect(() => {
    load();
    loadTopics();
    loadCategories();
    loadDepartments();
  }, [load, loadTopics, loadCategories, loadDepartments]);

  /** Khi chọn chủ đề trong modal gắn câu, đồng bộ danh mục. */
  useEffect(() => {
    if (!qPickerTopic || !topics.length) return;
    const cat = topics.find((t) => t.id === qPickerTopic)?.category?.id;
    if (cat) setQPickerCategoryId(cat);
  }, [qPickerTopic, topics]);

  useEffect(() => {
    if (!exam) return;
    if (!canWrite) return;
    basicForm.setFieldsValue({
      title: exam.title,
      instruction: exam.instruction ?? undefined,
      displayMode: exam.displayMode,
    });
    const range: [Dayjs, Dayjs] | undefined =
      exam.availableFrom && exam.availableUntil
        ? [dayjs(exam.availableFrom), dayjs(exam.availableUntil)]
        : undefined;
    settingsForm.setFieldsValue({
      departmentIds: exam.examDepartments?.map((x) => x.department.id) ?? [],
      maxAttemptsPerUser: exam.maxAttemptsPerUser ?? undefined,
      availability: range,
      revealAnswersAfterSubmit: exam.revealAnswersAfterSubmit ?? true,
      revealAnswersAt: exam.revealAnswersAt ? dayjs(exam.revealAnswersAt) : null,
    });
  }, [exam, canWrite, settingsForm, basicForm]);

  const resetQuestionPickerFilters = useCallback(() => {
    setQPickerCategoryId(undefined);
    setQPickerTopic(undefined);
    setQPickerType(undefined);
    setQPickerDifficulty(undefined);
  }, []);

  useEffect(() => {
    if (!groupOpen) return;
    const cur = groupForm.getFieldValue('questionIds');
    if (!Array.isArray(cur) || !cur.length) return;
    const allowed = new Set(filteredQuestionsForPicker.map((q) => q.id));
    const next = cur.filter((id: string) => allowed.has(id));
    if (next.length !== cur.length) groupForm.setFieldsValue({ questionIds: next });
  }, [filteredQuestionsForPicker, groupOpen, groupForm]);

  useEffect(() => {
    if (!memberOpen) return;
    const qids = memberForm.getFieldValue('questionIds');
    if (!Array.isArray(qids) || !qids.length) return;
    const allowed = new Set(filteredQuestionsForPicker.map((q) => q.id));
    const next = qids.filter((id: string) => allowed.has(id));
    if (next.length !== qids.length) memberForm.setFieldsValue({ questionIds: next });
  }, [filteredQuestionsForPicker, memberOpen, memberForm]);

  useEffect(() => {
    if (!slotOpen) return;
    const qids = slotForm.getFieldValue('questionIds');
    if (!Array.isArray(qids) || !qids.length) return;
    const allowed = new Set(filteredQuestionsForPicker.map((q) => q.id));
    const next = qids.filter((id: string) => allowed.has(id));
    if (next.length !== qids.length) slotForm.setFieldsValue({ questionIds: next });
  }, [filteredQuestionsForPicker, slotOpen, slotForm]);

  const saveExamBasic = async () => {
    if (!canWrite) return;
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    setSavingBasic(true);
    try {
      const v = await basicForm.validateFields();
      await apiFetch(`/exams/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: v.title,
          instruction: v.instruction ?? null,
          displayMode: v.displayMode,
        }),
      });
      message.success('Đã lưu thông tin đề');
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Không lưu được');
    } finally {
      setSavingBasic(false);
    }
  };

  /**
   * Phase B — lưu chủ đề chính của đề (primaryTopicId).
   * `null` = "Hệ thống tự chọn"; backend sẽ recompute và auto-pick (hoặc giữ
   * NULL nếu không có topic ≥ 40%). UUID = admin override; backend respect.
   */
  const [savingPrimaryTopic, setSavingPrimaryTopic] = useState(false);
  const savePrimaryTopic = async (next: string | null) => {
    if (!canWrite) return;
    if (editLocked) {
      message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
      return;
    }
    setSavingPrimaryTopic(true);
    try {
      await apiFetch(`/exams/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ primaryTopicId: next }),
      });
      message.success(
        next
          ? 'Đã đặt chủ đề chính của đề'
          : 'Đã chuyển sang "Hệ thống tự chọn" — hệ thống sẽ pick lại từ phân bổ',
      );
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được chủ đề chính');
    } finally {
      setSavingPrimaryTopic(false);
    }
  };

  const publish = async () => {
    try {
      // Pre-check để tránh 400 từ backend và hướng dẫn rõ luồng xuất bản.
      const slotCount = (exam?.examQuestions || []).length;

      if (dynamicEnabled) {
        if (!matrixRows.length) {
          message.error('Đề động cần ít nhất 1 dòng cấu hình ma trận. Hãy cấu hình và lưu trước khi xuất bản.');
          return;
        }
        if (matrixRows.some((r) => !r.topicId || r.count <= 0 || r.points < 0)) {
          message.error('Ma trận chưa hợp lệ: thiếu chủ đề hoặc số câu/điểm không hợp lệ.');
          return;
        }

        // Đề động: auto-save matrix_config trước khi publish để tránh trường hợp bật đề động nhưng chưa bấm "Lưu cấu hình".
        await apiFetch(`/exams/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            isDynamic: true,
            matrixConfig: { rows: matrixRows },
          }),
        });
      } else {
        if (!slotCount) {
          message.error('Cần ít nhất một slot câu trong đề (hoặc bật đề động và cấu hình ma trận) trước khi xuất bản.');
          return;
        }
      }

      await apiFetch(`/exams/${id}/publish`, { method: 'POST' });
      message.success('Đã xuất bản');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không xuất bản được');
    }
  };

  const updateStatus = async (nextStatus: string) => {
    setSavingStatus(true);
    try {
      await apiFetch(`/exams/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      message.success('Đã cập nhật trạng thái');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không cập nhật được trạng thái');
    } finally {
      setSavingStatus(false);
    }
  };

  const saveExamAccessSettings = async () => {
    if (!canWrite) return;
    setSavingSettings(true);
    try {
      const v = await settingsForm.validateFields();
      const range = v.availability;
      await apiFetch(`/exams/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          departmentIds: v.departmentIds ?? [],
          maxAttemptsPerUser:
            v.maxAttemptsPerUser === undefined || v.maxAttemptsPerUser === null ? null : v.maxAttemptsPerUser,
          availableFrom: range?.[0] ? range[0].toISOString() : null,
          availableUntil: range?.[1] ? range[1].toISOString() : null,
          revealAnswersAfterSubmit: v.revealAnswersAfterSubmit ?? true,
          revealAnswersAt: v.revealAnswersAt ? v.revealAnswersAt.toISOString() : null,
        }),
      });
      message.success('Đã lưu phạm vi đơn vị & lượt thi');
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Không lưu được');
    } finally {
      setSavingSettings(false);
    }
  };

  const addSection = async () => {
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    try {
      const v = await secForm.validateFields();
      const nextOrderIndex = Math.max(-1, ...(exam?.sections || []).map((s) => Number(s.orderIndex) || 0)) + 1;
      await apiFetch(`/exams/${id}/sections`, {
        method: 'POST',
        body: JSON.stringify({ ...v, orderIndex: nextOrderIndex }),
      });
      message.success('Đã thêm phần');
      setSecOpen(false);
      secForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const saveSectionOrder = async (orderedIds: string[]) => {
    if (editLocked || !canWrite) return;
    const key = 'save-section-order';
    setSavingSectionOrder(true);
    message.loading({ content: 'Đang lưu thứ tự phần thi…', key, duration: 0 });
    try {
      await apiFetch(`/exams/${id}/sections/reorder`, {
        method: 'PATCH',
        body: JSON.stringify({ sectionIds: orderedIds }),
      });
      message.success({ content: 'Đã lưu thứ tự phần thi', key, duration: 1.2 });
    } catch (e) {
      message.error({ content: e instanceof Error ? e.message : 'Không lưu được thứ tự phần thi', key, duration: 2 });
      load();
    } finally {
      setSavingSectionOrder(false);
    }
  };

  const addSlot = async () => {
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    try {
      const v = await slotForm.validateFields();
      const picked = Array.from(new Set((v.questionIds || []).filter(Boolean)));
      if (!picked.length) return message.error('Chọn ít nhất 1 câu hỏi.');
      const dup = picked.find((qid) => usedQuestionIdsInExam.has(qid));
      if (dup) return message.error('Có câu đã có trong đề (slot cố định hoặc pool). Bỏ chọn câu trùng.');

      let orderIndex = nextOrderIndexBySectionId.get(v.sectionId) ?? 0;
      for (const questionId of picked) {
        await apiFetch(`/exams/${id}/exam-questions`, {
          method: 'POST',
          body: JSON.stringify({
            sectionId: v.sectionId,
            orderIndex,
            points: v.points,
            questionId,
          }),
        });
        orderIndex += 1;
      }
      message.success(`Đã thêm ${picked.length} câu vào đề`);
      setSlotOpen(false);
      slotForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const removeSlot = async (slotId: string) => {
    if (editLocked) return message.warning('Đề đã xuất bản — không thể xóa slot.');
    try {
      await apiFetch(`/exams/exam-questions/${slotId}`, { method: 'DELETE' });
      message.success('Đã xóa slot');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const addPoolGroup = async () => {
    if (!poolSectionId) return;
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    try {
      const v = await groupForm.validateFields();
      const questionIds = (v.questionIds || []).filter(Boolean);
      if (questionIds.some((qid) => usedQuestionIdsInExam.has(qid))) {
        return message.error('Một hoặc nhiều câu đã có trong đề. Bỏ chọn câu trùng.');
      }
      const pickCount = Math.max(1, Math.floor(Number(v.pickCount) || 1));
      if (questionIds.length > 0 && pickCount > questionIds.length) {
        return message.error(`pickCount (${pickCount}) không được lớn hơn số câu trong pool (${questionIds.length}).`);
      }
      const created = await apiFetch<{ id: string }>(`/exams/sections/${poolSectionId}/groups`, {
        method: 'POST',
        body: JSON.stringify({ code: v.code, pickCount }),
      });
      if (questionIds.length) {
        for (const questionId of questionIds) {
          await apiFetch(`/exams/groups/${created.id}/members`, {
            method: 'POST',
            body: JSON.stringify({ questionId }),
          });
        }
      }
      message.success('Đã tạo pool');
      setGroupOpen(false);
      setPoolSectionId(null);
      groupForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const addPoolMember = async () => {
    if (!activeGroupId) return;
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    try {
      const v = await memberForm.validateFields();
      const picked = Array.from(new Set((v.questionIds || []).filter(Boolean)));
      if (!picked.length) return message.error('Chọn ít nhất 1 câu hỏi.');
      if (picked.some((qid) => usedQuestionIdsInExam.has(qid))) {
        return message.error('Một hoặc nhiều câu đã có trong đề (slot cố định hoặc pool khác). Bỏ chọn câu trùng.');
      }
      for (const questionId of picked) {
        await apiFetch(`/exams/groups/${activeGroupId}/members`, {
          method: 'POST',
          body: JSON.stringify({ questionId }),
        });
      }

      message.success(`Đã thêm ${picked.length} câu vào pool`);
      setMemberOpen(false);
      setActiveGroupId(null);
      memberForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const removePoolMember = async (groupId: string, questionId: string) => {
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    try {
      const curGroup = (exam?.sections || []).flatMap((s) => s.examQuestionGroups || []).find((g) => g.id === groupId);
      const curMembers = curGroup?.members?.length ?? 0;
      const curPickCount = curGroup?.pickCount ?? 1;
      const remaining = curMembers - 1;
      if (remaining > 0 && curPickCount > remaining) {
        return message.error(`Không thể gỡ: pickCount (${curPickCount}) đang lớn hơn số câu còn lại (${remaining}). Hãy giảm pickCount trước.`);
      }
      if (remaining <= 0) {
        return message.error('Không thể gỡ câu cuối cùng khỏi pool. Hãy xóa pool nếu không dùng nữa.');
      }
      await apiFetch(`/exams/groups/${groupId}/members/${questionId}`, { method: 'DELETE' });

      message.success('Đã gỡ câu khỏi pool');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const addPoolSlot = async () => {
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    try {
      const v = await poolSlotForm.validateFields();
      const orderIndex = nextOrderIndexBySectionId.get(v.sectionId) ?? 0;
      await apiFetch(`/exams/${id}/exam-questions`, {
        method: 'POST',
        body: JSON.stringify({
          sectionId: v.sectionId,
          orderIndex,
          points: v.points,
          groupId: v.groupId,
        }),
      });
      message.success('Đã thêm slot lấy ngẫu nhiên từ pool');
      setPoolSlotOpen(false);
      poolSlotForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const saveSlotOrder = async (sectionId: string, orderedIds: string[]) => {
    if (editLocked || !canWrite) return;
    const key = `save-slot-order-${sectionId}`;
    setSavingSlotOrder(true);
    message.loading({ content: 'Đang lưu thứ tự…', key, duration: 0 });
    try {
      for (let i = 0; i < orderedIds.length; i++) {
        const slotId = orderedIds[i];
        await apiFetch(`/exams/exam-questions/${slotId}`, {
          method: 'PATCH',
          body: JSON.stringify({ orderIndex: i }),
        });
      }
      message.success({ content: 'Đã lưu thứ tự', key, duration: 1.2 });
      // Không gọi load() để tránh giật màn hình; state đã được reorder optimistically.
    } catch (e) {
      message.error({ content: e instanceof Error ? e.message : 'Không lưu được thứ tự', key, duration: 2 });
      load(); // chỉ reload khi lỗi để sync lại
    } finally {
      setSavingSlotOrder(false);
    }
  };

  const saveDynamicConfig = async () => {
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    setSavingDynamic(true);
    try {
      if (dynamicEnabled) {
        if (!matrixRows.length) {
          message.error('Đề động cần ít nhất 1 dòng cấu hình ma trận');
          return;
        }
        if (matrixRows.some((r) => !r.topicId || r.count <= 0 || r.points < 0)) {
          message.error('Ma trận chưa hợp lệ: thiếu chủ đề hoặc số câu/điểm không hợp lệ');
          return;
        }
        // Validate: tổng số câu cần theo từng topic không được vượt quá số câu có trong ngân hàng.
        const shortages: string[] = [];
        for (const [key, need] of requiredCountBySegment.entries()) {
          const have = availableCountBySegment.get(key) ?? 0;
          if (need > have) {
            const { topicId, difficulty } = parseMatrixSegmentKey(key);
            const topicPart = topicLabelById.get(topicId) ?? topicId;
            const diffPart = difficulty ? ` — ${DIFFICULTY_LABELS[difficulty]}` : ' (mọi độ khó)';
            shortages.push(`${topicPart}${diffPart} (cần ${need}, có ${have})`);
          }
        }
        if (shortages.length) {
          message.error(`Thiếu câu trong kho cho ma trận: ${shortages.join('; ')}`);
          return;
        }
        if ((exam?.examQuestions || []).length > 0) {
          message.warning('Đề đang có slot câu/pool. Với đề động, cần xóa hết slot thì khi Start mới random theo ma trận.');
        }
      }

      await apiFetch(`/exams/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          isDynamic: dynamicEnabled,
          matrixConfig: dynamicEnabled ? { rows: matrixRows } : null,
        }),
      });
      message.success('Đã lưu cấu hình đề động');
      setDynamicDirty(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được');
    } finally {
      setSavingDynamic(false);
    }
  };

  const toggleDynamic = async (next: boolean) => {
    if (editLocked) {
      message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
      return;
    }
    // Rule: Đề động XOR Slot. Nếu đang có slot thì không cho bật (UI cũng disable, nhưng chặn thêm cho chắc).
    const hasSlots = (exam?.examQuestions || []).length > 0;
    const sectionCount = (exam?.sections || []).length;
    if (next && hasSlots) {
      message.error('Đang có slot câu/pool trong đề. Hãy xóa hết slot thì mới bật đề động.');
      return;
    }
    if (next && sectionCount > 0) {
      message.error('Đề đã có phần thi. Xóa hết phần thi (và pool/slot liên quan) trước khi bật đề động.');
      return;
    }
    if (!next && matrixRows.length > 0) {
      message.error('Xóa hết dòng ma trận (chủ đề) trước khi tắt đề động.');
      return;
    }
    setDynamicEnabled(next);
    setDynamicDirty(true);
    try {
      await apiFetch(`/exams/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(
          next
            ? { isDynamic: true }
            : { isDynamic: false, matrixConfig: { rows: matrixRows } },
        ),
      });
      setDynamicDirty(false);
      load();
    } catch (e) {
      // Rollback UI nếu save fail
      setDynamicEnabled(!next);
      message.error(e instanceof Error ? e.message : 'Không lưu được');
    }
  };

  const removeExamSection = (sectionId: string) => {
    if (editLocked) return;
    modal.confirm({
      title: 'Xóa phần thi?',
      content: 'Chỉ xóa được khi đã xóa hết pool và slot trong phần.',
      okText: 'Xóa',
      okType: 'danger',
      onOk: async () => {
        try {
          await apiFetch(`/exams/sections/${sectionId}`, { method: 'DELETE' });
          message.success('Đã xóa phần thi');
          load();
        } catch (e) {
          message.error(toUiErrorMessage(e) ?? 'Không xóa được');
        }
      },
    });
  };

  const removePoolGroupById = (groupId: string) => {
    if (editLocked) return;
    modal.confirm({
      title: 'Xóa pool?',
      content: 'Các slot trỏ tới pool này cũng sẽ bị xóa.',
      okText: 'Xóa',
      okType: 'danger',
      onOk: async () => {
        try {
          await apiFetch(`/exams/groups/${groupId}`, { method: 'DELETE' });
          message.success('Đã xóa pool');
          load();
        } catch (e) {
          message.error(toUiErrorMessage(e) ?? 'Không xóa được');
        }
      },
    });
  };

  const updatePoolGroup = async () => {
    if (!editingGroup) return;
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    try {
      const v = await editGroupForm.validateFields();
      const membersCount = (editingGroup.members || []).length;
      const pickCount = Math.max(1, Math.floor(Number(v.pickCount) || 1));
      if (membersCount > 0 && pickCount > membersCount) {
        return message.error(`pickCount (${pickCount}) không được lớn hơn số câu trong pool (${membersCount}).`);
      }
      await apiFetch(`/exams/groups/${editingGroup.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ pickCount }),
      });
      message.success('Đã cập nhật pool');
      setEditGroupOpen(false);
      setEditingGroup(null);
      editGroupForm.resetFields();
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const labelDisplayMode = (m: string) =>
    m === 'ONE_BY_ONE' ? 'Từng câu' : m === 'ALL_IN_ONE' ? 'Tất cả trên một trang' : m;

  const formatQuestionPickLabel = (q: QOpt, maxContent: number) => {
    const tp = topicLabelById.get(q.topicId) ?? '—';
    const diff =
      q.difficulty && MATRIX_DIFFICULTIES.has(q.difficulty as QuestionDifficulty)
        ? DIFFICULTY_LABELS[q.difficulty as QuestionDifficulty]
        : q.difficulty
          ? String(q.difficulty)
          : '';
    const mid = diff ? `${tp} · ${questionTypeLabel(q.type)} · ${diff}` : `${tp} · ${questionTypeLabel(q.type)}`;
    return `${mid} — ${q.content.slice(0, maxContent)}…`;
  };

  const questionPickerFiltersRow = (
    <Row gutter={[8, 8]} style={{ marginBottom: 8 }}>
      <Col xs={24} sm={12} md={6}>
        <Select
          allowClear
          placeholder="Danh mục"
          style={{ width: '100%' }}
          value={qPickerCategoryId}
          onChange={(v) => {
            setQPickerCategoryId(v);
            setQPickerTopic(undefined);
          }}
          showSearch
          optionFilterProp="label"
          disabled={editLocked}
          options={categoryOptionsForExam}
        />
      </Col>
      <Col xs={24} sm={12} md={6}>
        <Select
          allowClear
          placeholder={qPickerCategoryId ? 'Chủ đề' : 'Chọn danh mục trước'}
          style={{ width: '100%' }}
          value={qPickerTopic}
          onChange={setQPickerTopic}
          showSearch
          optionFilterProp="label"
          disabled={editLocked || !qPickerCategoryId}
          options={topicOptionsForQPicker}
        />
      </Col>
      <Col xs={24} sm={12} md={6}>
        <Select
          allowClear
          placeholder="Loại câu"
          style={{ width: '100%' }}
          value={qPickerType}
          onChange={setQPickerType}
          showSearch
          optionFilterProp="label"
          disabled={editLocked}
          options={questionTypeSelectOptions}
        />
      </Col>
      <Col xs={24} sm={12} md={6}>
        <Select
          allowClear
          placeholder="Độ khó"
          style={{ width: '100%' }}
          value={qPickerDifficulty}
          onChange={setQPickerDifficulty}
          disabled={editLocked}
          options={[
            { value: 'EASY', label: DIFFICULTY_LABELS.EASY },
            { value: 'MEDIUM', label: DIFFICULTY_LABELS.MEDIUM },
            { value: 'HARD', label: DIFFICULTY_LABELS.HARD },
            { value: '__NONE__', label: 'Chưa gán độ khó' },
          ]}
        />
      </Col>
    </Row>
  );

  const questionPickerHint = (
    <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
      {filteredQuestionsForPicker.length} câu phù hợp bộ lọc
      {filteredQuestionsForPicker.length === 0 && ' — thử đổi lọc hoặc xóa lọc'}
    </Typography.Text>
  );

  if (!exam && !loading) {
    return (
      <Typography.Text type="danger">Không tìm thấy đề — <Link href="/dashboard/exams">Quay lại</Link></Typography.Text>
    );
  }

  return (
    <div>
      <Card
        variant="borderless"
        style={{
          marginBottom: 16,
          borderRadius: 18,
          overflow: 'hidden',
          background: 'linear-gradient(90deg, rgba(29,143,207,0.10), rgba(255,255,255,1))',
          border: '1px solid rgba(29,143,207,0.10)',
        }}
        styles={{ body: { padding: 14 } }}
      >
        <Space wrap align="center" style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap align="center">
            <Button
              icon={<ArrowLeftOutlined />}
              onClick={() => router.push('/dashboard/exams')}
              style={BTN.normal}
            >
              Danh sách
            </Button>
            {exam && (
              <Tag
                style={{
                  margin: 0,
                  borderRadius: 999,
                  padding: '3px 12px',
                  fontWeight: 700,
                  border: 'none',
                  background:
                    exam.status === 'PUBLISHED'
                      ? 'linear-gradient(135deg, rgba(29,143,207,0.14), rgba(46,171,226,0.10))'
                      : exam.status === 'DRAFT'
                        ? 'rgba(0,0,0,0.06)'
                        : 'linear-gradient(135deg, rgba(250,140,22,0.12), rgba(251,191,36,0.08))',
                  color: exam.status === 'PUBLISHED' ? C.primary : C.ink,
                }}
              >
                {examStatusLabel(exam.status)}
              </Tag>
            )}
          </Space>

          {exam && (
            <Space direction="vertical" size={2} style={{ flex: 1, minWidth: 260 }}>
              <Typography.Text style={{ fontSize: 16, fontWeight: 800, color: C.ink }}>{exam.title}</Typography.Text>
              <Typography.Text type="secondary" ellipsis>
                {exam.instruction || '—'}
              </Typography.Text>
            </Space>
          )}
        </Space>
      </Card>

      {exam && (
        <Tabs
          defaultActiveKey="config"
          style={{ marginBottom: 16 }}
          items={[
            {
              key: 'config',
              label: (
                <Space size={8}>
                  <SettingTwoTone twoToneColor={C.primary} />
                  Cấu hình
                </Space>
              ),
              children: (
                <Card
                  variant="borderless"
                  style={{
                    borderRadius: 18,
                    background: 'linear-gradient(180deg, rgba(29,143,207,0.06), rgba(255,255,255,1))',
                    border: '1px solid rgba(29,143,207,0.10)',
                  }}
                  styles={{ body: { padding: 14 } }}
                >
                  <Space wrap style={{ marginBottom: 16 }}>
        <Tooltip
          title={
            dynamicEnabled
              ? 'Đề động dùng một phần thi do hệ thống tạo (AUTO). Không thêm phần thủ công.'
              : 'Thêm phần thi'
          }
        >
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setSecOpen(true)}
            disabled={!canWrite || editLocked || dynamicEnabled}
            style={BTN.primary}
          >
            Thêm phần thi
          </Button>
        </Tooltip>
        <Tooltip
          title={
            !exam?.sections.length
              ? 'Hãy tạo ít nhất một phần thi trước.'
              : dynamicEnabled
                ? 'Đề động: câu được chọn theo ma trận khi học viên bắt đầu làm (không qua slot cố định/pool). Nếu trong đề đã có slot câu thì lượt thi sẽ không dùng ma trận.'
                : undefined
          }
        >
          <span style={{ display: 'inline-block' }}>
            <Button
              icon={<PlusOutlined />}
              onClick={() => setSlotOpen(true)}
              disabled={!canWrite || editLocked || !exam?.sections.length || dynamicEnabled}
              style={BTN.normal}
            >
              Gắn câu hỏi vào đề
            </Button>
          </span>
        </Tooltip>
        <Tooltip
          title={
            !exam?.sections.length
              ? 'Hãy tạo ít nhất một phần thi trước.'
              : dynamicEnabled
                ? 'Đề động: random theo ma trận từ ngân hàng, không dùng pool trên đề. Nếu đã có slot trong đề thì Start sẽ không áp ma trận.'
                : undefined
          }
        >
          <span style={{ display: 'inline-block' }}>
            <Button
              icon={<PlusOutlined />}
              onClick={() => setPoolSlotOpen(true)}
              disabled={!canWrite || editLocked || !exam?.sections.length || dynamicEnabled}
              style={BTN.normal}
            >
              Slot pool (random)
            </Button>
          </span>
        </Tooltip>
        <Select
          size="middle"
          style={{ minWidth: 170 }}
          value={exam?.status}
          disabled={!canWrite || loading || savingStatus}
          onChange={updateStatus}
          options={examStatusSelectOptions()}
        />
        <Tooltip title="Xuất bản">
          <Button
            icon={<RocketOutlined />}
            onClick={publish}
            disabled={!canPublish || exam?.status === 'PUBLISHED' || savingStatus}
            style={BTN.normal}
          >
            Xuất bản
          </Button>
        </Tooltip>
      </Space>

      {exam && (
        <Card
          title={
            <Space size={8}>
              <AppstoreTwoTone twoToneColor={C.primary} />
              Cấu hình đề động (matrix)
            </Space>
          }
          style={{ marginBottom: 24, borderRadius: 16 }}
          size="small"
          variant="borderless"
          styles={{ header: { background: 'rgba(29,143,207,0.06)' }, body: { paddingTop: 12 } }}
        >
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            {(() => {
              const hasSlots = (exam.examQuestions || []).length > 0;
              const hasSections = (exam.sections || []).length > 0;
              const canTurnOnDynamic = !hasSlots && !hasSections;
              const switchDisabled = !dynamicEnabled && !canTurnOnDynamic;
              return (
                <Space
                  align="center"
                  style={{ width: '100%', justifyContent: 'space-between' }}
                >
                  <Space wrap>
                    <Typography.Text strong>Bật đề động</Typography.Text>
                  <Tooltip
                    title={
                      switchDisabled
                        ? hasSlots
                          ? 'Đang có slot câu/pool trong đề. Hãy xóa hết slot ở mục "Slot câu trong đề" thì mới bật đề động.'
                          : hasSections
                            ? 'Đề đã có phần thi. Xóa hết phần thi (và pool/slot liên quan) trước khi bật đề động.'
                            : undefined
                        : undefined
                    }
                  >
                    <span style={{ display: 'inline-block' }}>
                      <Switch
                        checked={dynamicEnabled}
                        onChange={toggleDynamic}
                        disabled={editLocked || switchDisabled}
                      />
                    </span>
                  </Tooltip>
                  <Typography.Text type="secondary">
                    {dynamicEnabled
                      ? '(Mỗi lượt Start sẽ random theo ma trận bên dưới; tắt để gắn câu / pool cố định)'
                      : hasSlots
                        ? '(Không thể bật vì đang có slot. Xóa hết slot bên dưới để dùng đề động.)'
                        : hasSections
                          ? '(Không thể bật vì đang có phần thi. Xóa hết phần thi để dùng đề động.)'
                          : '(Bật để cấu hình ma trận; đang tắt — có thể dùng Gắn câu hỏi / Slot pool)'}
                  </Typography.Text>
                  </Space>

                </Space>
              );
            })()}

            {/* ===== LUỒNG ĐỀ ĐỘNG ===== */}
            {dynamicEnabled && (
              <Typography.Paragraph type="secondary" style={{ marginBottom: 0, fontSize: 13 }}>
                <strong>Phần thi:</strong> hệ thống tự tạo một phần <Tag>AUTO</Tag> khi bật đề động để đủ điều kiện xuất bản / Start. Ma trận không map câu theo từng phần trên CMS.
                {' '}
                <strong>Gắn câu / Pool:</strong> tắt vì đề động lấy câu trực tiếp từ ngân hàng theo ma trận; nếu trong đề có slot câu thì khi làm bài hệ thống ưu tiên slot và <strong>không</strong> random theo ma trận.
              </Typography.Paragraph>
            )}
            {dynamicEnabled && (
              <Space wrap>
                {(exam.sections || []).map((s) => (
                  <Tag key={s.id} color="blue">
                    {s.code} — {s.title}
                  </Tag>
                ))}
              </Space>
            )}

            {dynamicEnabled &&
              (() => {
                const totalQuestions = matrixRows.reduce(
                  (sum, r) => sum + (Number.isFinite(r.count) ? r.count : 0),
                  0,
                );
                const totalPoints = matrixRows.reduce((sum, r) => sum + r.count * r.points, 0);
                const shortageTopics = Array.from(requiredCountBySegment.entries())
                  .filter(([key, need]) => need > (availableCountBySegment.get(key) ?? 0))
                  .map(([key, need]) => ({
                    key,
                    need,
                    have: availableCountBySegment.get(key) ?? 0,
                  }));
                return (
                  <>
                    <Space wrap>
                      <Tag>Tổng câu: {totalQuestions}</Tag>
                      <Tag color="blue">Tổng điểm (ước tính): {totalPoints}</Tag>
                      <Tag color="default">Số slot hiện có: {(exam.examQuestions || []).length}</Tag>
                      {shortageTopics.length > 0 && (
                        <Tag color="red">
                          Thiếu câu ở {shortageTopics.length} ô ma trận (chủ đề + độ khó)
                        </Tag>
                      )}
                    </Space>

                    <Table
                      size="small"
                      pagination={false}
                      rowKey={(_, i) => String(i)}
                      dataSource={matrixRows}
                      scroll={{ x: 'max-content' }}
                      columns={[
                        createSttColumnStatic<MatrixRow>(),
                        {
                          title: 'Danh mục',
                          width: 150,
                          render: (_: unknown, r: MatrixRow, idx: number) => {
                            const rowCatId = r.topicId
                              ? topics.find((t) => t.id === r.topicId)?.category?.id
                              : undefined;
                            return (
                              <Select
                                size="small"
                                allowClear
                                style={{ width: '100%', minWidth: 0 }}
                                showSearch
                                optionFilterProp="label"
                                placeholder="Danh mục"
                                value={rowCatId}
                                disabled={editLocked}
                                onChange={(catId) => {
                                  const nextTopic = catId
                                    ? topicsInCategory(topics, catId)[0]?.id ?? ''
                                    : '';
                                  setMatrixRows((prev) =>
                                    prev.map((x, i) => (i === idx ? { ...x, topicId: nextTopic } : x)),
                                  );
                                }}
                                options={categoryOptionsForExam}
                              />
                            );
                          },
                        },
                        {
                          title: 'Chủ đề',
                          width: 170,
                          ellipsis: true,
                          render: (_: unknown, r: MatrixRow, idx: number) => {
                            const rowCatId = r.topicId
                              ? topics.find((t) => t.id === r.topicId)?.category?.id
                              : undefined;
                            return (
                              <Select
                                size="small"
                                style={{ width: '100%', minWidth: 0 }}
                                showSearch
                                optionFilterProp="label"
                                placeholder={rowCatId ? 'Chủ đề' : 'Chọn danh mục'}
                                value={r.topicId || undefined}
                                disabled={editLocked || !rowCatId}
                                onChange={(v) =>
                                  setMatrixRows((prev) =>
                                    prev.map((x, i) => (i === idx ? { ...x, topicId: v } : x)),
                                  )
                                }
                                options={topicSelectOptions(topicsInCategory(topics, rowCatId), false)}
                              />
                            );
                          },
                        },
                        {
                          title: 'Độ khó',
                          width: 140,
                          render: (_: unknown, r: MatrixRow, idx: number) => (
                            <Select
                              size="small"
                              style={{ width: '100%' }}
                              value={r.difficulty ?? 'ALL'}
                              disabled={editLocked}
                              onChange={(v) =>
                                setMatrixRows((prev) =>
                                  prev.map((x, i) =>
                                    i === idx
                                      ? {
                                        ...x,
                                        difficulty: v === 'ALL' ? undefined : (v as QuestionDifficulty),
                                      }
                                      : x,
                                  ),
                                )
                              }
                              options={[
                                { value: 'ALL', label: 'Tất cả' },
                                { value: 'EASY', label: 'Dễ' },
                                { value: 'MEDIUM', label: 'Trung bình' },
                                { value: 'HARD', label: 'Khó' },
                              ]}
                            />
                          ),
                        },
                        {
                          title: 'Có sẵn',
                          width: 90,
                          render: (_: unknown, r: MatrixRow) =>
                            availableCountBySegment.get(matrixSegmentKey(r.topicId, r.difficulty)) ?? 0,
                        },
                        {
                          title: 'Số câu',
                          dataIndex: 'count',
                          width: 110,
                          render: (count: number, _r: MatrixRow, idx: number) => (
                            <InputNumber
                              size="small"
                              min={1}
                              style={{ width: '100%' }}
                              value={count}
                              disabled={editLocked}
                              onChange={(v) =>
                                setMatrixRows((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, count: Number(v || 1) } : x)),
                                )
                              }
                            />
                          ),
                        },
                        {
                          title: 'Điểm/câu',
                          dataIndex: 'points',
                          width: 120,
                          render: (points: number, _r: MatrixRow, idx: number) => (
                            <InputNumber
                              size="small"
                              min={0}
                              step={0.25}
                              style={{ width: '100%' }}
                              value={points}
                              disabled={editLocked}
                              onChange={(v) =>
                                setMatrixRows((prev) =>
                                  prev.map((x, i) => (i === idx ? { ...x, points: Number(v ?? 1) } : x)),
                                )
                              }
                            />
                          ),
                        },
                        {
                          title: 'Còn lại (ô ma trận)',
                          width: 150,
                          render: (_: unknown, r: MatrixRow) => {
                            const seg = matrixSegmentKey(r.topicId, r.difficulty);
                            const have = availableCountBySegment.get(seg) ?? 0;
                            const need = requiredCountBySegment.get(seg) ?? 0;
                            const remain = have - need;
                            return remain >= 0 ? (
                              <Tag color="green">Còn {remain}</Tag>
                            ) : (
                              <Tag color="red">Thiếu {Math.abs(remain)}</Tag>
                            );
                          },
                        },
                        {
                          title: '',
                          width: 140,
                          render: (_: unknown, _r: MatrixRow, idx: number) => (
                            <Space>
                              <Tooltip title="Nhân bản">
                                <Button
                                  aria-label="Nhân bản"
                                  size="small"
                                  icon={<CopyOutlined />}
                                  disabled={editLocked}
                                  onClick={() =>
                                    setMatrixRows((prev) => {
                                      const cur = prev[idx];
                                      if (!cur) return prev;
                                      const copy = { ...cur };
                                      return [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
                                    })
                                  }
                                />
                              </Tooltip>
                              <Tooltip title="Xóa">
                                <Button
                                  aria-label="Xóa"
                                  danger
                                  size="small"
                                  icon={<DeleteOutlined />}
                                  disabled={editLocked}
                                  onClick={() => setMatrixRows((prev) => prev.filter((_, i) => i !== idx))}
                                />
                              </Tooltip>
                            </Space>
                          ),
                        },
                      ]}
                    />

                    <Space wrap>
                      <Tooltip title="Thêm dòng">
                        <Button
                          aria-label="Thêm dòng"
                          disabled={editLocked}
                          icon={<PlusOutlined />}
                          onClick={() =>
                            setMatrixRows((prev) => [
                              ...prev,
                              { topicId: defaultMatrixTopicId || '', count: 1, points: 1 },
                            ])
                          }
                        />
                      </Tooltip>
                    </Space>

                    <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                      Ghi chú: Cùng một chủ đề có thể thêm nhiều dòng (khác độ khó và/hoặc điểm/câu). Khi bắt đầu làm, hệ thống{' '}
                      <strong>không lặp lại câu</strong> giữa các dòng. &quot;Có sẵn / Còn lại&quot; tính theo từng ô (chủ đề + độ khó
                      nếu chọn); &quot;Tất cả&quot; dùng mọi câu thuộc chủ đề.
                    </Typography.Paragraph>

                    <Space wrap style={{ justifyContent: 'flex-end', width: '100%' }}>
                      <Tooltip title="Lưu cấu hình">
                        <Button
                          aria-label="Lưu cấu hình"
                          type="primary"
                          icon={<SaveOutlined />}
                          onClick={saveDynamicConfig}
                          loading={savingDynamic}
                        />
                      </Tooltip>
                    </Space>
                  </>
                );
              })()}
          </Space>
        </Card>
      )}

      {/* ===== LUỒNG SLOT/POOL (khi KHÔNG bật đề động) ===== */}
      {!dynamicEnabled && exam && (
        <Collapse
          style={{ marginBottom: 24, borderRadius: 16, overflow: 'hidden' }}
          items={[
            {
              key: 'sections',
              label: (
                <>
                  <UnorderedListOutlined /> Phần thi ({exam.sections.length})
                </>
              ),
              children: (
                (() => {
                  const canDrag = canWrite && !editLocked && !savingSectionOrder;
                  const byId = new Map<string, ExamSection>();
                  for (const s of exam.sections || []) byId.set(s.id, s);
                  const ordered = (sectionOrder.length ? sectionOrder : (exam.sections || []).map((s) => s.id))
                    .map((id) => byId.get(id))
                    .filter(Boolean) as ExamSection[];

                  const ids = ordered.map((s) => s.id);
                  const columns = [
                    ...(canDrag
                      ? ([
                        {
                          title: '↕',
                          width: 44,
                          render: () => <span style={{ cursor: 'grab', color: 'rgba(0,0,0,0.35)' }}>⋮⋮</span>,
                        },
                      ] as const)
                      : ([] as const)),
                    { title: 'TT', dataIndex: 'orderIndex', width: 60 },
                    { title: 'Mã', dataIndex: 'code', width: 120 },
                    { title: 'Tên', dataIndex: 'title' },
                    {
                      title: '',
                      width: 74,
                      render: (_: unknown, r: ExamSection) => (
                        <Tooltip title="Xóa phần thi">
                          <Button
                            aria-label="Xóa phần thi"
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            disabled={!canDelete || editLocked}
                            onClick={() => removeExamSection(r.id)}
                          />
                        </Tooltip>
                      ),
                    },
                  ];

                  const table = (
                    <Table
                      size="small"
                      rowKey="id"
                      pagination={false}
                      dataSource={ordered}
                      columns={columns as any}
                    />
                  );

                  if (!canDrag) return table;

                  return (
                    <DndContext
                      sensors={sensors}
                      collisionDetection={closestCenter}
                      onDragEnd={({ active, over }) => {
                        if (!over || active.id === over.id) return;
                        const oldIndex = ids.indexOf(String(active.id));
                        const newIndex = ids.indexOf(String(over.id));
                        if (oldIndex < 0 || newIndex < 0) return;
                        const next = arrayMove(ids, oldIndex, newIndex);
                        setSectionOrder(next);
                        saveSectionOrder(next);
                      }}
                    >
                      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                        <Table
                          size="small"
                          rowKey="id"
                          pagination={false}
                          dataSource={ordered}
                          columns={columns as any}
                          components={{ body: { row: DraggableRow } }}
                        />
                      </SortableContext>
                    </DndContext>
                  );
                })()
              ),
            },
          ]}
        />
      )}

      {!dynamicEnabled && exam && (
        <Card
          title={
            <Space size={8}>
              <DatabaseTwoTone twoToneColor={C.primary} />
              Nhóm câu hỏi theo phần
            </Space>
          }
          style={{ marginBottom: 24, borderRadius: 16 }}
          size="small"
          variant="borderless"
          styles={{ header: { background: 'rgba(0,0,0,0.03)' }, body: { paddingTop: 12 } }}
        >
          <Typography.Paragraph type="secondary">
            Tạo nhóm câu trong từng phần, thêm câu vào nhóm, rồi thêm «slot pool» vào đề để mỗi lượt thi random đúng số câu.
          </Typography.Paragraph>
          <Collapse
            style={{ background: 'transparent' }}
            items={(exam.sections || []).map((sec) => ({
              key: sec.id,
              label: (
                <Space wrap size={10} style={{ width: '100%', justifyContent: 'space-between' }}>
                  <Space wrap size={10}>
                    <Typography.Text strong>
                      {sec.code} — {sec.title}
                    </Typography.Text>
                    <Tag style={{ margin: 0 }}>{(sec.examQuestionGroups || []).length} nhóm</Tag>
                  </Space>
                  <Button
                    size="small"
                    type="primary"
                    disabled={!canWrite || editLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPoolSectionId(sec.id);
                      setGroupOpen(true);
                    }}
                    style={{ borderRadius: 10 }}
                    icon={<PlusOutlined />}
                    aria-label="Tạo nhóm"
                  />
                </Space>
              ),
              children: (
                <Table
                  size="small"
                  rowKey="id"
                  pagination={false}
                  dataSource={sec.examQuestionGroups || []}
                  locale={{ emptyText: <Typography.Text type="secondary">Chưa có nhóm câu trong phần này.</Typography.Text> }}
                  columns={[
                    { title: 'Mã', dataIndex: 'code', width: 120 },
                    {
                      title: 'Số câu lấy',
                      dataIndex: 'pickCount',
                      width: 110,
                      render: (v: number) => <Tag style={{ margin: 0, borderRadius: 999 }}>{v}</Tag>,
                    },
                    {
                      title: 'Câu',
                      render: (_: unknown, g: PoolGroup) => {
                        const count = (g.members || []).length;
                        const preview = (g.members || [])
                          .slice(0, 2)
                          .map((m) => `${questionTypeLabel(m.question.type)}: ${m.question.content.slice(0, 40)}…`)
                          .join(' · ');
                        return (
                          <Space size={8} wrap style={{ maxWidth: 520 }}>
                            <Tag style={{ margin: 0, borderRadius: 999 }}>{count}</Tag>
                            {count ? (
                              <Popover
                                trigger="click"
                                placement="topLeft"
                                content={
                                  <div style={{ maxWidth: 520 }}>
                                    <Typography.Text strong>Trong nhóm</Typography.Text>
                                    <ul style={{ margin: '8px 0 0', paddingLeft: 16 }}>
                                      {(g.members || []).map((m) => (
                                        <li key={m.question.id} style={{ marginBottom: 4 }}>
                                          {questionTypeLabel(m.question.type)}: {m.question.content.slice(0, 80)}…{' '}
                                          <Button
                                            type="link"
                                            size="small"
                                            danger
                                            disabled={editLocked}
                                            onClick={() => removePoolMember(g.id, m.question.id)}
                                          >
                                            Gỡ
                                          </Button>
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                }
                              >
                                <Tooltip title="Xem / gỡ">
                                  <Button aria-label="Xem / gỡ" type="link" size="small" icon={<FileTextTwoTone twoToneColor={C.primary} />} />
                                </Tooltip>
                              </Popover>
                            ) : (
                              <Typography.Text type="secondary">Chưa có câu</Typography.Text>
                            )}
                            {preview ? (
                              <Tooltip title={preview}>
                                <Typography.Text type="secondary" ellipsis style={{ maxWidth: 260, fontSize: 12 }}>
                                  {preview}
                                </Typography.Text>
                              </Tooltip>
                            ) : null}
                          </Space>
                        );
                      },
                    },
                    {
                      title: '',
                      width: 200,
                      render: (_: unknown, g: PoolGroup) => (
                        <Space wrap>
                          <Button
                            size="small"
                            disabled={!canWrite || editLocked}
                            onClick={() => {
                              setActiveGroupId(g.id);
                              setMemberOpen(true);
                            }}
                            style={{ borderRadius: 10 }}
                            icon={<PlusOutlined />}
                            aria-label="Thêm câu"
                          />
                          <Button
                            size="small"
                            disabled={!canWrite || editLocked}
                            onClick={() => {
                              setEditingGroup(g);
                              editGroupForm.setFieldsValue({ pickCount: g.pickCount });
                              setEditGroupOpen(true);
                            }}
                            style={{ borderRadius: 10 }}
                            icon={<EditOutlined />}
                            aria-label="Cập nhật"
                          />
                          <Button
                            size="small"
                            danger
                            icon={<DeleteOutlined />}
                            disabled={!canDelete || editLocked}
                            onClick={() => removePoolGroupById(g.id)}
                            style={{ borderRadius: 10 }}
                            aria-label="Xóa nhóm"
                          />
                        </Space>
                      ),
                    },
                  ]}
                />
              ),
            }))}
          />
        </Card>
      )}

      {!dynamicEnabled && (
        <Card
          title={
            <Space size={8}>
              <TagsTwoTone twoToneColor={C.primary} />
              Slot câu trong đề
            </Space>
          }
          loading={loading}
          variant="borderless"
          style={{ borderRadius: 16 }}
          styles={{ header: { background: 'rgba(0,0,0,0.03)' }, body: { paddingTop: 12 } }}
        >
          {(() => {
            const canDrag = canWrite && !editLocked && !savingSlotOrder;
            const sections = (() => {
              const list = exam?.sections || [];
              if (!list.length) return list;
              if (!sectionOrder.length) return list;
              const byId = new Map(list.map((s) => [s.id, s] as const));
              const ordered = sectionOrder.map((id) => byId.get(id)).filter(Boolean) as typeof list;
              return ordered.length ? ordered : list;
            })();
            const allSlots = (exam?.examQuestions || []).slice();
            const slotById = new Map<string, ExamQuestionSlot>();
            for (const s of allSlots) slotById.set(s.id, s);

            const columns = [
              ...(canDrag
                ? ([
                  {
                    title: '↕',
                    width: 44,
                    render: () => <span style={{ cursor: 'grab', color: 'rgba(0,0,0,0.35)' }}>⋮⋮</span>,
                  },
                ] as const)
                : ([] as const)),
              { title: 'Phần', width: 90, render: (_: unknown, r: ExamQuestionSlot) => r.section?.code },
              {
                title: 'Câu / Nhóm',
                render: (_: unknown, r: ExamQuestionSlot) =>
                  r.question ? (
                    <span>{r.question.content.slice(0, 80)}…</span>
                  ) : r.group ? (
                    <Tag>Nhóm {r.group.code} (lấy {r.group.pickCount})</Tag>
                  ) : (
                    '—'
                  ),
              },
              { title: 'Điểm', dataIndex: 'points', width: 80 },
              {
                title: '',
                width: 74,
                render: (_: unknown, r: ExamQuestionSlot) => (
                  <Tooltip title="Xóa slot">
                    <Button
                      aria-label="Xóa slot"
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      disabled={!canDelete || editLocked}
                      onClick={() => removeSlot(r.id)}
                    />
                  </Tooltip>
                ),
              },
            ];

            return (
              <Space direction="vertical" style={{ width: '100%' }} size={12}>
                {sections.map((sec) => {
                  const order = slotOrderBySection[sec.id] || [];
                  const data = order.map((id) => slotById.get(id)).filter(Boolean) as ExamQuestionSlot[];
                  if (!data.length) return null;
                  const ids = data.map((x) => x.id);
                  return (
                    <Card
                      key={sec.id}
                      size="small"
                      variant="borderless"
                      style={{ borderRadius: 14, background: 'rgba(0,0,0,0.015)', border: '1px solid rgba(0,0,0,0.06)' }}
                      styles={{ body: { padding: 12 } }}
                      title={
                        <Space size={10}>
                          <Typography.Text strong>{sec.code}</Typography.Text>
                          <Typography.Text type="secondary">{sec.title}</Typography.Text>
                          {canDrag ? <Tag style={{ margin: 0 }}>Kéo thả để sắp xếp</Tag> : null}
                        </Space>
                      }
                    >
                      {canDrag ? (
                        <DndContext
                          sensors={sensors}
                          collisionDetection={closestCenter}
                          onDragEnd={({ active, over }) => {
                            if (!over || active.id === over.id) return;
                            const oldIndex = ids.indexOf(String(active.id));
                            const newIndex = ids.indexOf(String(over.id));
                            if (oldIndex < 0 || newIndex < 0) return;
                            const next = arrayMove(ids, oldIndex, newIndex);
                            setSlotOrderBySection((prev) => ({ ...prev, [sec.id]: next }));
                            saveSlotOrder(sec.id, next);
                          }}
                        >
                          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                            <Table
                              rowKey="id"
                              size="small"
                              pagination={false}
                              dataSource={data}
                              columns={columns as any}
                              components={{ body: { row: DraggableRow } }}
                            />
                          </SortableContext>
                        </DndContext>
                      ) : (
                        <Table rowKey="id" size="small" pagination={false} dataSource={data} columns={columns as any} />
                      )}
                    </Card>
                  );
                })}
              </Space>
            );
          })()}
        </Card>
      )}
                </Card>
              ),
            },
            {
              key: 'info',
              label: (
                <Space size={8}>
                  <FileTextOutlined style={{ color: C.primary }} />
                  Thông tin
                </Space>
              ),
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                <TopicDistributionCard
                  exam={exam}
                  dist={topicDist}
                  topics={topics}
                  canWrite={canWrite}
                  editLocked={editLocked}
                  saving={savingPrimaryTopic}
                  onSave={savePrimaryTopic}
                />
                <Card
                  size="small"
                  variant="borderless"
                  style={{
                    borderRadius: 18,
                    background: 'linear-gradient(180deg, rgba(29,143,207,0.06), rgba(255,255,255,1))',
                    border: '1px solid rgba(29,143,207,0.10)',
                  }}
                  styles={{ body: { padding: 14 } }}
                >
                  {canWrite ? (
                    <Form form={basicForm} layout="vertical" requiredMark="optional" colon={false}>
                      <Space align="center" style={{ width: '100%', justifyContent: 'space-between', marginBottom: 10 }}>
                        <Space size={10} align="center">
                          <FileTextOutlined style={{ color: C.primary }} />
                          <div>
                            <Typography.Text strong>Thông tin đề</Typography.Text>
                            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                              Thiết lập nhanh các thông tin hiển thị của đề
                            </Typography.Text>
                          </div>
                        </Space>
                        <Button
                          aria-label="Lưu thông tin đề"
                          type="primary"
                          icon={<SaveOutlined />}
                          onClick={saveExamBasic}
                          loading={savingBasic}
                          disabled={editLocked}
                          style={BTN.primary}
                        >
                          Lưu thay đổi
                        </Button>
                      </Space>
                      <Row gutter={[16, 0]}>
                        <Col xs={24} lg={14}>
                          <Form.Item
                            name="title"
                            label={
                              <Space size={6}>
                                <EditOutlined style={{ color: C.primary }} />
                                Tiêu đề
                              </Space>
                            }
                            rules={[{ required: true, message: 'Nhập tiêu đề' }]}
                          >
                            <Input
                              prefix={<EditOutlined style={{ color: 'rgba(0,0,0,0.45)' }} />}
                              placeholder="Tiêu đề đề thi"
                              disabled={loading || savingBasic || editLocked}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} lg={10}>
                          <Form.Item
                            name="displayMode"
                            label={
                              <Space size={6}>
                                <AppstoreOutlined style={{ color: C.primary }} />
                                Loại hiển thị
                              </Space>
                            }
                            rules={[{ required: true, message: 'Chọn loại hiển thị' }]}
                          >
                            <Select
                              disabled={loading || savingBasic || editLocked}
                              options={[
                                { value: 'ONE_BY_ONE', label: 'Từng câu' },
                                { value: 'ALL_IN_ONE', label: 'Tất cả trên một trang' },
                              ]}
                            />
                          </Form.Item>
                        </Col>
                        <Col span={24}>
                          <Form.Item
                            name="instruction"
                            label={
                              <Space size={6}>
                                <InfoCircleOutlined style={{ color: C.primary }} />
                                Hướng dẫn
                              </Space>
                            }
                          >
                            <Input.TextArea
                              rows={2}
                              placeholder="Hướng dẫn cho thí sinh (tuỳ chọn)"
                              disabled={loading || savingBasic || editLocked}
                            />
                          </Form.Item>
                        </Col>
                      </Row>
                    </Form>
                  ) : (
                    <Space direction="vertical" size="small" style={{ width: '100%' }}>
                      <Typography.Text strong>{exam.title}</Typography.Text>
                      <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                        {exam.instruction || '—'}
                      </Typography.Paragraph>
                      <Typography.Text type="secondary">Hiển thị: {labelDisplayMode(exam.displayMode)}</Typography.Text>
                    </Space>
                  )}
                </Card>
                </Space>
              ),
            },
            {
              key: 'scope',
              label: (
                <Space size={8}>
                  <TeamOutlined style={{ color: C.primary }} />
                  Phạm vi đơn vị & lượt thi
                </Space>
              ),
              children: (
                <Card
                  size="small"
                  variant="borderless"
                  style={{
                    borderRadius: 18,
                    background: 'linear-gradient(180deg, rgba(0,0,0,0.02), rgba(255,255,255,1))',
                    border: '1px solid rgba(0,0,0,0.08)',
                  }}
                  styles={{ body: { padding: 14 } }}
                >
                  {canWrite ? (
                    <Form form={settingsForm} layout="vertical" requiredMark="optional" colon={false}>
                      <Space align="center" style={{ width: '100%', justifyContent: 'space-between', marginBottom: 10 }}>
                        <Space size={10} align="center">
                          <TeamOutlined style={{ color: C.primary }} />
                          <div>
                            <Typography.Text strong>Phạm vi & lượt thi</Typography.Text>
                            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                              Giới hạn đơn vị được phép thi và số lượt tối đa mỗi thí sinh
                            </Typography.Text>
                          </div>
                        </Space>
                        <Button
                          aria-label="Lưu cài đặt"
                          type="primary"
                          icon={<SaveOutlined />}
                          onClick={saveExamAccessSettings}
                          loading={savingSettings}
                          disabled={editLocked}
                          style={BTN.primary}
                        >
                          Lưu cài đặt
                        </Button>
                      </Space>
                      <Form.Item
                        name="departmentIds"
                        label={
                          <Space size={6}>
                            <TeamOutlined style={{ color: C.primary }} />
                            Đơn vị được phép thi
                          </Space>
                        }
                        extra="Không chọn đơn vị nào = mọi đơn vị. Chọn một hoặc nhiều để giới hạn."
                      >
                        <Select
                          mode="multiple"
                          allowClear
                          placeholder="Tất cả đơn vị"
                          optionFilterProp="label"
                          options={departments.map((d) => ({ value: d.id, label: d.name }))}
                        />
                      </Form.Item>
                      <Row gutter={[12, 0]}>
                        <Col xs={24} lg={8}>
                          <Form.Item
                            name="maxAttemptsPerUser"
                            label={
                              <Space size={6}>
                                <NumberOutlined style={{ color: C.primary }} />
                                Tối đa lượt / user
                              </Space>
                            }
                          >
                            <InputNumber min={1} placeholder="Không giới hạn" style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                        <Col xs={24} lg={16}>
                          <Form.Item
                            name="availability"
                            label={
                              <Space size={6}>
                                <CalendarTwoTone twoToneColor={C.primary} />
                                Cửa sổ mở đề (bắt đầu — kết thúc)
                              </Space>
                            }
                          >
                            <DatePicker.RangePicker showTime style={{ width: '100%' }} format="DD/MM/YYYY HH:mm" />
                          </Form.Item>
                        </Col>
                      </Row>

                      {/* Reveal answers toggle — Phase 1 */}
                      <Row gutter={[12, 0]} style={{ marginTop: 4 }}>
                        <Col xs={24} lg={12}>
                          <Form.Item
                            name="revealAnswersAfterSubmit"
                            valuePropName="checked"
                            label={
                              <Space size={6}>
                                <EyeOutlined style={{ color: C.primary }} />
                                Hiện đáp án sau khi nộp
                              </Space>
                            }
                            extra="Tắt để chống chia sẻ đáp án ra ngoài (vd: kỳ thi nghiêm túc)."
                          >
                            <Switch
                              checkedChildren="Hiện"
                              unCheckedChildren={<EyeInvisibleOutlined />}
                            />
                          </Form.Item>
                        </Col>
                        <Col xs={24} lg={12}>
                          <Form.Item
                            noStyle
                            shouldUpdate={(p, c) =>
                              p.revealAnswersAfterSubmit !== c.revealAnswersAfterSubmit
                            }
                          >
                            {({ getFieldValue }) =>
                              getFieldValue('revealAnswersAfterSubmit') === false ? (
                                <Form.Item
                                  name="revealAnswersAt"
                                  label={
                                    <Space size={6}>
                                      <CalendarTwoTone twoToneColor={C.primary} />
                                      Tự động hiện đáp án sau (tuỳ chọn)
                                    </Space>
                                  }
                                  extra="Để trống = không bao giờ hiện. Đặt thời điểm = sau giờ đó học viên xem được."
                                >
                                  <DatePicker
                                    showTime
                                    style={{ width: '100%' }}
                                    format="DD/MM/YYYY HH:mm"
                                  />
                                </Form.Item>
                              ) : null
                            }
                          </Form.Item>
                        </Col>
                      </Row>
                    </Form>
                  ) : (
                    <Space direction="vertical" size="small" style={{ width: '100%' }}>
                      <Typography.Text>
                        <strong>Đơn vị được phép thi:</strong>{' '}
                        {exam.examDepartments?.length
                          ? exam.examDepartments.map((x) => x.department.name).join(', ')
                          : 'Tất cả đơn vị'}
                      </Typography.Text>
                      <Typography.Text>
                        <strong>Tối đa lượt / user:</strong>{' '}
                        {exam.maxAttemptsPerUser != null ? exam.maxAttemptsPerUser : 'Không giới hạn'}
                      </Typography.Text>
                      <Typography.Text>
                        <strong>Cửa sổ mở đề:</strong>{' '}
                        {exam.availableFrom && exam.availableUntil
                          ? `${dayjs(exam.availableFrom).format('DD/MM/YYYY HH:mm')} — ${dayjs(exam.availableUntil).format('DD/MM/YYYY HH:mm')}`
                          : 'Không giới hạn'}
                      </Typography.Text>
                    </Space>
                  )}
                </Card>
              ),
            },
            {
              key: 'attempts',
              label: (
                <Space size={8}>
                  <HistoryOutlined style={{ color: C.primary }} />
                  Lượt thi gần đây
                </Space>
              ),
              children: (
                <Card
                  variant="borderless"
                  loading={loading}
                  style={{
                    borderRadius: 18,
                    background: 'linear-gradient(180deg, rgba(0,0,0,0.02), rgba(255,255,255,1))',
                    border: '1px solid rgba(0,0,0,0.08)',
                  }}
                  styles={{ body: { padding: 14 } }}
                >
                  <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
                    <Col xs={24} md={12}>
                      <Card
                        size="small"
                        variant="borderless"
                        styles={{
                          body: {
                            padding: '12px 14px',
                            borderRadius: 12,
                            background: 'linear-gradient(180deg, rgba(29, 143, 207, 0.05) 0%, #ffffff 100%)',
                            border: '1px solid rgba(29, 143, 207, 0.16)',
                          },
                        }}
                      >
                        <Typography.Text type="secondary">Tổng lượt thi</Typography.Text>
                        <Typography.Text strong style={{ display: 'block', fontSize: 26, marginTop: 6, lineHeight: 1 }}>
                          {attemptSummary.total}
                        </Typography.Text>
                      </Card>
                    </Col>

                    <Col xs={24} md={6}>
                      <Card
                        size="small"
                        variant="borderless"
                        styles={{
                          body: {
                            padding: '12px 14px',
                            borderRadius: 12,
                            background: 'linear-gradient(180deg, rgba(5, 150, 105, 0.06) 0%, #ffffff 100%)',
                            border: '1px solid rgba(5, 150, 105, 0.18)',
                          },
                        }}
                      >
                        <Typography.Text type="secondary">Tỷ lệ đúng</Typography.Text>
                        <Typography.Text strong style={{ display: 'block', fontSize: 26, marginTop: 6, lineHeight: 1 }}>
                          {attemptSummary.correctRate != null ? `${(attemptSummary.correctRate * 100).toFixed(1)}%` : '—'}
                        </Typography.Text>
                        <Tag color="success" style={{ marginTop: 10, fontWeight: 700 }}>
                          Đúng: {attemptSummary.correctTotal}
                        </Tag>
                      </Card>
                    </Col>

                    <Col xs={24} md={6}>
                      <Card
                        size="small"
                        variant="borderless"
                        styles={{
                          body: {
                            padding: '12px 14px',
                            borderRadius: 12,
                            background: 'linear-gradient(180deg, rgba(255, 77, 79, 0.06) 0%, #ffffff 100%)',
                            border: '1px solid rgba(255, 77, 79, 0.18)',
                          },
                        }}
                      >
                        <Typography.Text type="secondary">Tỷ lệ sai</Typography.Text>
                        <Typography.Text strong style={{ display: 'block', fontSize: 26, marginTop: 6, lineHeight: 1 }}>
                          {attemptSummary.correctRate != null ? `${((1 - attemptSummary.correctRate) * 100).toFixed(1)}%` : '—'}
                        </Typography.Text>
                        <Tag color="error" style={{ marginTop: 10, fontWeight: 700 }}>
                          Sai: {attemptSummary.wrongTotal}
                        </Tag>
                      </Card>
                    </Col>
                  </Row>
                  <Table
                    rowKey="id"
                    size="small"
                    dataSource={attempts}
                    pagination={bindAntTablePagination(attemptsTablePg, setAttemptsTablePg, {
                      showSizeChanger: true,
                      pageSizeOptions: ['8', '16', '32'],
                      showTotal: (total) => `${total} lượt`,
                    })}
                    columns={[
                      createSttColumn<AttemptRow>(attemptsTablePg),
                      { title: 'Học viên', dataIndex: ['user', 'fullName'] },
                      {
                        title: 'Đơn vị (lúc thi)',
                        width: 160,
                        ellipsis: true,
                        render: (_, r) => r.departmentAtAttempt?.name ?? '—',
                      },
                      {
                        title: 'Trạng thái',
                        dataIndex: 'status',
                        render: (s: string) => (
                          <Tag color={(ATTEMPT_STATUS_COLOR[s] ?? 'default') as any} style={{ fontWeight: 700 }}>
                            {attemptStatusLabel(s)}
                          </Tag>
                        ),
                      },
                      {
                        title: (
                          <Space size={6}>
                            <InfoCircleOutlined />
                            <span style={{ fontWeight: 800 }}>Thông tin</span>
                          </Space>
                        ),
                        width: 360,
                        render: (_: unknown, r: AttemptRow) => {
                          const usage = r.usageCount ?? null;
                          const graded = r.gradedCount ?? 0;
                          const correct = r.correctCount ?? 0;
                          const hasGraded = graded > 0;
                          const ratePct = r.correctRate != null ? (r.correctRate * 100).toFixed(2) : null;
                          const scoreText = r.totalScore != null ? String(r.totalScore) : null;
                          const startText = r.startTime ? dayjs(r.startTime).format('DD/MM/YYYY HH:mm') : '—';
                          const endText = r.endTime ? dayjs(r.endTime).format('DD/MM/YYYY HH:mm') : '—';

                          const rateNum = ratePct != null ? Number(ratePct) : null;
                          const rateColor =
                            rateNum == null
                              ? 'default'
                              : rateNum >= 70
                                ? 'success'
                                : rateNum >= 40
                                  ? 'warning'
                                  : 'error';

                          return (
                            <Space direction="vertical" size={4} style={{ width: '100%' }}>
                              <Space size={6} wrap>
                                <Typography.Text strong style={{ fontSize: 13 }}>
                                  {usage != null ? `${usage} câu` : '—'}
                                </Typography.Text>
                                {hasGraded ? (
                                  <Tag style={{ margin: 0 }}>{`${correct}/${graded}`}</Tag>
                                ) : (
                                  <Tag color="default" style={{ margin: 0 }}>
                                    Chưa chấm
                                  </Tag>
                                )}
                                {ratePct != null && hasGraded ? (
                                  <Tag color={rateColor as any} style={{ margin: 0 }}>
                                    {ratePct}%
                                  </Tag>
                                ) : null}
                                {scoreText ? (
                                  <Tag color="blue" style={{ margin: 0 }}>
                                    Điểm: {scoreText}
                                  </Tag>
                                ) : null}
                              </Space>

                              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                {`Bắt đầu: ${startText} • Kết thúc: ${endText}`}
                              </Typography.Text>
                            </Space>
                          );
                        },
                      },
                      {
                        title: 'Thao tác',
                        key: 'actions',
                        width: 120,
                        render: (_: unknown, r: AttemptRow) => (
                          <Space size={6}>
                            <Tooltip title="Chi tiết">
                              <Button
                                size="small"
                                icon={<InfoCircleOutlined />}
                                aria-label="Chi tiết"
                                onClick={() => void openAttemptDetail(r.id)}
                              />
                            </Tooltip>

                            {canGrade && r.status === 'PENDING_GRADING' ? (
                              <Tooltip title="Chấm">
                                <Button
                                  size="small"
                                  type="primary"
                                  icon={<SaveOutlined />}
                                  aria-label="Chấm"
                                  onClick={() => router.push(`/dashboard/grading/${r.id}`)}
                                />
                              </Tooltip>
                            ) : null}
                          </Space>
                        ),
                      },
                    ]}
                  />
                </Card>
              ),
            },
          ]}
        />
      )}

      <Modal
        title="Chi tiết lượt thi"
        open={attemptDetailOpen}
        onCancel={() => {
          setAttemptDetailOpen(false);
          setAttemptDetail(null);
        }}
        footer={
          <Space>
            <Button
              onClick={() => {
                setAttemptDetailOpen(false);
                setAttemptDetail(null);
              }}
            >
              Đóng
            </Button>
          </Space>
        }
        width={1200}
        destroyOnHidden
      >
        {attemptDetailLoading || !attemptDetail ? (
          <Typography.Text type="secondary">Đang tải...</Typography.Text>
        ) : (
          (() => {
            const details: any[] = Array.isArray(attemptDetail.attemptDetails) ? attemptDetail.attemptDetails : [];
            const graded = details.filter((x) => x?.isCorrect !== null && x?.isCorrect !== undefined);
            const correct = graded.filter((x) => x?.isCorrect === true);
            const rate = graded.length ? correct.length / graded.length : null;

            const correctByQuestionId = new Map<string, unknown>();
            for (const q of Array.isArray(attemptDetail.examAttemptQuestions) ? attemptDetail.examAttemptQuestions : []) {
              if (!q?.questionId) continue;
              const ca = q?.snapshot?.correctAnswer;
              if (ca !== undefined) correctByQuestionId.set(q.questionId, ca);
            }

            const previewJson = (v: unknown, max = 160) => {
              try {
                const raw = typeof v === 'string' ? v : v == null ? '' : JSON.stringify(v);
                const s = (raw || '').replace(/\s+/g, ' ').trim();
                if (!s) return '—';
                return s.length > max ? `${s.slice(0, max)}…` : s;
              } catch {
                return '—';
              }
            };

            const formatScore = (v: unknown) => (v == null ? '—' : String(v));

            return (
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                <Space wrap size={8}>
                  <Tag>{attemptStatusLabel(String(attemptDetail.status))}</Tag>
                  <Tag color={rate == null ? 'default' : rate >= 0.7 ? 'success' : rate >= 0.4 ? 'warning' : 'error'}>
                    {rate == null ? 'Chưa có dữ liệu chấm' : `Tỷ lệ đúng: ${(rate * 100).toFixed(2)}%`}
                  </Tag>
                  <Tag>
                    {graded.length ? `Đúng/Đã chấm: ${correct.length}/${graded.length}` : 'Chưa có dữ liệu chấm'}
                  </Tag>
                  <Tag>Giá trị: {formatScore(attemptDetail.totalScore)}</Tag>
                  <Tag>
                    {attemptDetail.user?.fullName ? `Học viên: ${attemptDetail.user.fullName}` : 'Học viên: —'}
                  </Tag>
                  {attemptDetail.startTime ? (
                    <Tag>{`Bắt đầu: ${dayjs(attemptDetail.startTime).format('DD/MM/YYYY HH:mm')}`}</Tag>
                  ) : null}
                  {attemptDetail.endTime ? (
                    <Tag>{`Kết thúc: ${dayjs(attemptDetail.endTime).format('DD/MM/YYYY HH:mm')}`}</Tag>
                  ) : null}
                </Space>

                <Table
                  size="small"
                  pagination={false}
                  rowKey="id"
                  dataSource={details}
                  columns={[
                    { title: 'Question ID', dataIndex: 'questionId', key: 'questionId', width: 220 },
                    {
                      title: 'Kết quả',
                      key: 'result',
                      width: 130,
                      render: (_: unknown, r: any) => {
                        if (r?.isCorrect === null || r?.isCorrect === undefined) {
                          return <Tag color="default">Chưa chấm</Tag>;
                        }
                        return r.isCorrect === true ? <Tag color="success">Đúng</Tag> : <Tag color="error">Sai</Tag>;
                      },
                    },
                    {
                      title: 'Điểm',
                      key: 'scoreEarned',
                      width: 110,
                      render: (_: unknown, r: any) => <span>{formatScore(r?.scoreEarned)}</span>,
                    },
                    {
                      title: 'Đáp án SV',
                      key: 'studentAnswer',
                      width: 260,
                      render: (_: unknown, r: any) => {
                        const raw = (() => {
                          try {
                            return typeof r?.studentAnswer === 'string' ? r.studentAnswer : JSON.stringify(r?.studentAnswer);
                          } catch {
                            return String(r?.studentAnswer ?? '');
                          }
                        })();
                        const preview = previewJson(r?.studentAnswer);
                        return (
                          <Tooltip title={<div style={{ maxWidth: 420, whiteSpace: 'pre-wrap' }}>{raw || '—'}</div>}>
                            <Typography.Text>{preview}</Typography.Text>
                          </Tooltip>
                        );
                      },
                    },
                    {
                      title: 'Đáp án đúng (snapshot)',
                      key: 'correctAnswer',
                      width: 260,
                      render: (_: unknown, r: any) => {
                        const ca = correctByQuestionId.get(r?.questionId);
                        if (ca === undefined) return '—';
                        const preview = previewJson(ca);
                        const caRaw =
                          typeof ca === 'string'
                            ? ca
                            : (() => {
                                try {
                                  return JSON.stringify(ca);
                                } catch {
                                  return String(ca ?? '');
                                }
                              })();
                        return (
                          <Tooltip title={<div style={{ maxWidth: 420, whiteSpace: 'pre-wrap' }}>{caRaw || '—'}</div>}>
                            <Typography.Text>{preview}</Typography.Text>
                          </Tooltip>
                        );
                      },
                    },
                  ]}
                />

                {Array.isArray(attemptDetail.submissionFiles) && attemptDetail.submissionFiles.length ? (
                  <Space direction="vertical" size={6}>
                    <Typography.Text strong>File nộp</Typography.Text>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {attemptDetail.submissionFiles.map((f: any) => (
                        <a key={String(f.id ?? f.fileName)} href={f.storageUrl || f.url} target="_blank" rel="noreferrer">
                          {f.fileName || f.storageUrl || '—'}
                        </a>
                      ))}
                    </div>
                  </Space>
                ) : null}
              </Space>
            );
          })()
        )}
      </Modal>

      <Modal
        title="Thêm phần thi"
        open={secOpen}
        onCancel={() => setSecOpen(false)}
        onOk={addSection}
        okText="Thêm"
        okButtonProps={{ disabled: editLocked }}
        width={900}
        styles={{ body: { maxHeight: '70vh', overflowY: 'auto', overflowX: 'hidden' } }}
        destroyOnHidden
        forceRender
      >
        <Form form={secForm} layout="vertical">
          <Form.Item name="code" label="Mã phần" rules={[{ required: true }]}>
            <Input placeholder="VD: TN" />
          </Form.Item>
          <Form.Item name="title" label="Tên phần" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item
            name="instruction"
            label={
              <Space size={6}>
                <FileTextTwoTone twoToneColor={C.primary} />
                Hướng dẫn
              </Space>
            }
          >
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Tạo nhóm câu trong phần"
        open={groupOpen}
        onCancel={() => setGroupOpen(false)}
        onOk={addPoolGroup}
        okText="Tạo"
        okButtonProps={{ disabled: editLocked }}
        width={900}
        styles={{ body: { maxHeight: '70vh', overflowY: 'auto', overflowX: 'hidden' } }}
        destroyOnHidden
        forceRender
        afterOpenChange={(open) => open && resetQuestionPickerFilters()}
      >
        <Form form={groupForm} layout="vertical" initialValues={{ questionIds: [], pickCount: 1 }}>
          <Row gutter={[12, 0]}>
            <Col xs={24} lg={14}>
              <Form.Item name="code" label="Mã pool" rules={[{ required: true, message: 'Nhập mã pool' }]}>
                <Input placeholder="VD: P01" />
              </Form.Item>
            </Col>
            <Col xs={24} lg={10}>
              <Form.Item
                name="pickCount"
                label="Số câu lấy ngẫu nhiên"
                rules={[{ required: true, message: 'Nhập pickCount' }]}
              >
                <InputNumber min={1} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label="Chọn câu cho nhóm">
            {questionPickerFiltersRow}
            {questionPickerHint}
            <Form.Item name="questionIds" noStyle>
              <Select
                mode="multiple"
                showSearch
                allowClear
                optionFilterProp="label"
                placeholder="Chọn câu (tuỳ chọn)"
                disabled={editLocked}
                options={filteredQuestionsForPicker.map((q) => ({
                  value: q.id,
                  label: formatQuestionPickLabel(q, 80),
                }))}
              />
            </Form.Item>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Thêm câu vào nhóm"
        open={memberOpen}
        onCancel={() => setMemberOpen(false)}
        onOk={addPoolMember}
        okText="Thêm"
        okButtonProps={{ disabled: editLocked }}
        width={900}
        styles={{ body: { maxHeight: '70vh', overflowY: 'auto', overflowX: 'hidden' } }}
        destroyOnHidden
        forceRender
        afterOpenChange={(open) => open && resetQuestionPickerFilters()}
      >
        <Form form={memberForm} layout="vertical">
          <Form.Item label="Câu hỏi" required>
            {questionPickerFiltersRow}
            {questionPickerHint}
            <Form.Item name="questionIds" noStyle rules={[{ required: true, message: 'Chọn câu hỏi' }]}>
              <Select
                mode="multiple"
                showSearch
                optionFilterProp="label"
                disabled={editLocked}
                placeholder="Chọn câu"
                options={filteredQuestionsForPicker.map((q) => ({
                  value: q.id,
                  label: formatQuestionPickLabel(q, 60),
                }))}
              />
            </Form.Item>
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Cập nhật pool"
        open={editGroupOpen}
        onCancel={() => {
          setEditGroupOpen(false);
          setEditingGroup(null);
          editGroupForm.resetFields();
        }}
        onOk={updatePoolGroup}
        okText="Lưu"
        okButtonProps={{ disabled: editLocked || !canWrite }}
        width={900}
        styles={{ body: { maxHeight: '70vh', overflowY: 'auto', overflowX: 'hidden' } }}
        destroyOnHidden
        forceRender
      >
        <Form form={editGroupForm} layout="vertical" initialValues={{ pickCount: 1 }}>
          <Form.Item
            name="pickCount"
            label="Số câu rút (pickCount)"
            rules={[{ required: true, message: 'Nhập pickCount' }]}
            extra={
              editingGroup
                ? `Số câu đang có trong pool: ${(editingGroup.members || []).length} • Mã pool: ${editingGroup.code}`
                : 'Mỗi lượt thi sẽ rút ngẫu nhiên đúng số câu này từ pool.'
            }
          >
            <InputNumber min={1} style={{ width: '100%' }} disabled={editLocked} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Slot pool (random từ nhóm)"
        open={poolSlotOpen}
        onCancel={() => setPoolSlotOpen(false)}
        onOk={addPoolSlot}
        okText="Thêm"
        okButtonProps={{ disabled: editLocked }}
        width={900}
        styles={{ body: { maxHeight: '70vh', overflowY: 'auto', overflowX: 'hidden' } }}
        destroyOnHidden
        forceRender
      >
        <Form form={poolSlotForm} layout="vertical" initialValues={{ points: 1 }}>
          <Form.Item name="sectionId" label="Phần thi" rules={[{ required: true }]}>
            <Select
              onChange={() => poolSlotForm.setFieldsValue({ groupId: undefined as unknown as string })}
              options={(exam?.sections || []).map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.title}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="groupId" label="Nhóm" rules={[{ required: true }]}>
            <Select
              placeholder={poolSlotSectionId ? 'Chọn nhóm trong phần' : 'Chọn phần thi trước'}
              disabled={!poolSlotSectionId}
              options={
                (exam?.sections || [])
                  .find((s) => s.id === poolSlotSectionId)
                  ?.examQuestionGroups?.map((g) => ({
                    value: g.id,
                    label: `${g.code} (lấy ${g.pickCount})`,
                  })) || []
              }
            />
          </Form.Item>
          <Form.Item name="points" label="Điểm mỗi câu được chọn" rules={[{ required: true }]}>
            <InputNumber min={0} step={0.25} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Gắn câu cố định vào đề"
        open={slotOpen}
        onCancel={() => setSlotOpen(false)}
        onOk={addSlot}
        okText="Thêm"
        okButtonProps={{ disabled: editLocked }}
        width={900}
        styles={{ body: { maxHeight: '70vh', overflowY: 'auto', overflowX: 'hidden' } }}
        destroyOnHidden
        forceRender
        afterOpenChange={(open) => open && resetQuestionPickerFilters()}
      >
        <Form form={slotForm} layout="vertical" initialValues={{ points: 1 }}>
          <Form.Item name="sectionId" label="Phần thi" rules={[{ required: true }]}>
            <Select
              options={(exam?.sections || []).map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.title}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="points" label="Điểm" rules={[{ required: true }]}>
            <InputNumber min={0} step={0.25} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Câu hỏi" required>
            {questionPickerFiltersRow}
            {questionPickerHint}
            <Form.Item name="questionIds" noStyle rules={[{ required: true, message: 'Chọn câu hỏi' }]}>
              <Select
                mode="multiple"
                showSearch
                optionFilterProp="label"
                placeholder="Chọn câu"
                options={filteredQuestionsForPicker.map((q) => ({
                  value: q.id,
                  label: formatQuestionPickLabel(q, 60),
                }))}
              />
            </Form.Item>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
