'use client';

import {
  AimOutlined,
  ArrowLeftOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  CalendarTwoTone,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
  FileTextOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  NumberOutlined,
  PlusOutlined,
  PrinterOutlined,
  RobotOutlined,
  RocketOutlined,
  SaveOutlined,
  SettingTwoTone,
  TagsTwoTone,
  TeamOutlined,
  ThunderboltOutlined,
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
  Checkbox,
  Col,
  Collapse,
  DatePicker,
  Divider,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Spin,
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
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { topicSelectOptions, topicsInCategory } from '@/lib/topic-select-options';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import type { CategoryRow, LevelOption, TopicOption } from '@/models';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { attemptStatusLabel, examStatusLabel, examStatusSelectOptions } from '@/lib/dashboard-labels';
import { THEME_PRESETS } from '@/lib/exam-theme-presets';
import { useExamThemes } from '@/lib/public-config';

const C = {
  primary: '#1d8fcf',
  ink: 'rgba(0, 0, 0, 0.88)',
};

// Phase X — Legacy matrix/groups UI fully removed; section modes are the only flow.

// BTN — pure layout overrides. Color/background giờ handled bởi globals.css
// (.ant-btn-primary:not(...:not(...:disabled)) → handle solid/ghost/disabled
// đúng cách). Bỏ inline gradient để disabled state không bị phủ làm chìm chữ.
const BTN = {
  radius: 10,
  primary: { borderRadius: 10, fontWeight: 600 } as const,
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

type SectionMode = 'STATIC' | 'RANDOM_SUBJECT' | 'RANDOM_CHAPTER' | 'RANDOM_CURATED';

type DifficultyMix = { EASY?: number; MEDIUM?: number; HARD?: number };

type ExamSection = {
  id: string;
  orderIndex: number;
  code: string;
  title: string;
  // Phase X — examQuestionGroups removed (pool model retired).
  mode: SectionMode;
  pickCount: number | null;
  shuffleOrder: boolean;
  randomSubjectId: string | null;
  /** RANDOM_CHAPTER — chapter cụ thể được random */
  randomChapterId: string | null;
  randomType: string | null;
  randomCount: number | null;
  /** Phase 1 (Level axis) — filter tuỳ chọn, kết hợp thêm với RANDOM_SUBJECT/RANDOM_CHAPTER. */
  randomLevelId: string | null;
  difficultyMix: DifficultyMix | null;
  randomTopic?: { id: string; name: string } | null;
  randomChapter?: { id: string; name: string; code: string; subjectId: string } | null;
  randomLevel?: { id: string; code: string; name: string; orderIndex: number } | null;
};

type Course = { id: string; name: string };

/**
 * Phase 5 — Quy trình duyệt đề. Tách khỏi exam.status:
 *   status      → vận hành (DRAFT/PUBLISHED/ARCHIVED)
 *   reviewState → kiểm duyệt (DRAFT/IN_REVIEW/APPROVED/REJECTED)
 * Đề chỉ publish được khi reviewState = APPROVED.
 */
type ReviewState = 'DRAFT' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED';

const REVIEW_STATE_BADGE: Record<ReviewState, { label: string; color: string }> = {
  DRAFT: { label: 'Chưa gửi duyệt', color: 'default' },
  IN_REVIEW: { label: 'Đang chờ duyệt', color: 'processing' },
  APPROVED: { label: 'Đã duyệt', color: 'success' },
  REJECTED: { label: 'Bị reject', color: 'error' },
};

type ExamDetail = {
  id: string;
  title: string;
  instruction: string | null;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  // Phase X — isDynamic + matrixConfig retired.
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  revealAnswersAfterSubmit?: boolean;
  revealAnswersAt?: string | null;
  /** AI tự động chấm câu tự luận sau khi nộp (yêu cầu cấu hình AI grading). */
  aiAutoGradeEssay?: boolean;
  /** Theme preset cho màn làm bài (slate | ocean | forest | sunset | royal | ruby | emerald | mono). */
  themePreset?: string | null;
  /** Phase B — môn học "nhà chính" của đề; null = đề tổng hợp / để hệ thống tự chọn. */
  primaryTopicId?: string | null;
  /** Phase 5 — quy trình duyệt đề. */
  reviewState?: ReviewState;
  reviewedById?: string | null;
  reviewedAt?: string | null;
  reviewComment?: string | null;
  examCourses?: { course: Course }[];
  /** Phase 2 (Level axis) — Level được phép thi trong khoá. */
  examLevels?: { level: { id: string; code: string; name: string; orderIndex: number } }[];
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
 * Phase B — phân bổ môn học được cache ở backend (`exam_topic_stats`).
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
 * Phase B — Widget hiển thị phân bổ môn học + dropdown chọn primary topic.
 *
 * Hai phần:
 *   1. Stacked bar + chip per topic — quick scan độ tập trung của đề.
 *   2. Dropdown "Môn học chính" — admin override hoặc để hệ thống tự chọn.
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
            <Typography.Text strong>Môn học & phân bổ câu hỏi</Typography.Text>
            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
              Topic được tính tự động từ câu hỏi của đề. Đặt &ldquo;môn học chính&rdquo; để đề xuất hiện ở trang môn học tương ứng.
            </Typography.Text>
          </div>
        </Space>
        {dist?.totalQuestions ? (
          <Tag color="blue" style={{ borderRadius: 999, fontWeight: 700 }}>
            {dist.totalQuestions} câu · {items.length} môn học
          </Tag>
        ) : null}
      </Space>

      {!hasData ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              Đề chưa có câu hỏi nào — phân bổ sẽ hiện sau khi thêm câu vào phần thi.
            </Typography.Text>
          }
          style={{ margin: '14px 0' }}
        />
      ) : (
        <>
          {/* Stacked bar — bề ngang full, màu theo topic */}
          <div
            role="img"
            aria-label="Phân bổ câu hỏi theo môn học"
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
          <span>Môn học chính của đề</span>
          <Tooltip title='Đề sẽ xuất hiện ở mục "Đề chính" của môn học được chọn. Để Auto = hệ thống chọn topic chiếm ≥ 40% (nếu có), không thì xếp vào "Đề tổng hợp".'>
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
              <strong>{primaryShare.toFixed(1)}%</strong> số câu — đề sẽ trông kỳ trên trang môn học
              này. Cân nhắc chuyển sang &ldquo;Hệ thống tự chọn&rdquo; hoặc thêm câu thuộc môn học này.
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
                  <strong>{items[0].name}</strong> ({items[0].sharePct.toFixed(1)}%) làm môn học chính.
                </>
              ) : (
                <>
                  Đang ở chế độ <strong>Auto</strong>. Không có môn học nào chiếm ≥{' '}
                  {PRIMARY_AUTO_PICK_THRESHOLD_PCT}% — đề sẽ được xếp vào mục{' '}
                  <strong>&ldquo;Đề tổng hợp&rdquo;</strong>, hiển thị ở các trang môn học liên quan.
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

/**
 * Sortable wrapper around each section's Collapse panel.
 *
 * Drag handle is exposed inline in `SectionPanel` header (for accessibility);
 * we attach `listeners` to the dedicated handle, not to the whole panel,
 * so users can click into Collapse without accidentally dragging.
 */
function SortableSectionItem({
  id,
  children,
  canDrag,
}: {
  id: string;
  children: React.ReactNode;
  canDrag: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id, disabled: !canDrag });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(isDragging ? { opacity: 0.6, zIndex: 10 } : null),
  };

  return (
    <div ref={setNodeRef} style={style} data-section-id={id}>
      {/* Inject drag attrs/listeners into the first child via context-free wrapper.
          Children render the visible drag handle and call dragHandleProps={...attributes ...listeners}. */}
      <SectionDragContext.Provider value={canDrag ? { ...attributes, ...listeners } : null}>
        {children}
      </SectionDragContext.Provider>
    </div>
  );
}

/** Context to pass dnd-kit handle props from SortableSectionItem to inner header. */
const SectionDragContext = createContext<Record<string, unknown> | null>(null);

/**
 * One collapsible card per exam section.
 *
 * Collapsed view (always visible):
 *   [drag] [TT] [code] [title + mode badge] [stats] [edit] [delete]
 *
 * Expanded view (Collapse panel):
 *   - STATIC: numbered list of questions with title + meta tags
 *   - RANDOM_SUBJECT: read-only config card (topic, count, difficulty mix)
 *   - RANDOM_CURATED: numbered list of pool candidates + pickCount info
 */
function SectionPanel({
  section,
  examQuestions,
  canWrite,
  canDelete,
  editLocked,
  topicLabelById,
  onEdit,
  onDelete,
}: {
  section: ExamSection;
  examQuestions: ExamQuestionSlot[];
  canWrite: boolean;
  canDelete: boolean;
  editLocked: boolean;
  topicLabelById: Map<string, string>;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const dragHandleProps = useContext(SectionDragContext);
  const badge = SECTION_MODE_BADGE[section.mode];
  const qCount = examQuestions.length;

  // Stats line shown next to title in collapsed header
  const statsLine = (() => {
    if (section.mode === 'STATIC') {
      return (
        <>
          <span style={{ marginRight: 10 }}>
            📝 {qCount === 0 ? 'Chưa có câu nào' : `${qCount} câu`}
          </span>
          {section.shuffleOrder ? <span>🔀 Trộn thứ tự</span> : null}
        </>
      );
    }
    if (section.mode === 'RANDOM_SUBJECT') {
      return (
        <>
          <span style={{ marginRight: 10 }}>
            📚 {section.randomTopic?.name ??
              topicLabelById.get(section.randomSubjectId ?? '') ??
              '— chưa chọn'}
          </span>
          <span style={{ marginRight: 10 }}>🔢 {section.randomCount ?? '—'} câu</span>
          {section.randomLevel ? <span>🎚 {section.randomLevel.code}</span> : null}
        </>
      );
    }
    if (section.mode === 'RANDOM_CHAPTER') {
      return (
        <>
          <span style={{ marginRight: 10 }}>
            📖 Chương: {section.randomChapter?.name ?? '— chưa chọn'}
          </span>
          <span style={{ marginRight: 10 }}>🔢 {section.randomCount ?? '—'} câu</span>
          {section.randomLevel ? <span>🎚 {section.randomLevel.code}</span> : null}
        </>
      );
    }
    return (
      <>
        <span style={{ marginRight: 10 }}>
          🎯 Pool {qCount} / lấy {section.pickCount ?? '—'}
        </span>
        {qCount > 0 && section.pickCount && qCount < section.pickCount ? (
          <Tag color="error" style={{ margin: 0, fontSize: 10 }}>
            Pool thiếu
          </Tag>
        ) : null}
      </>
    );
  })();

  // Header rendered inside Collapse label
  const header = (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%' }}
      onClick={(e) => {
        // Don't toggle Collapse when clicking action buttons
        const target = e.target as HTMLElement;
        if (target.closest('[data-section-action]')) e.stopPropagation();
      }}
    >
      {dragHandleProps && (
        <span
          {...(dragHandleProps as Record<string, unknown>)}
          onClick={(e) => e.stopPropagation()}
          style={{
            cursor: 'grab',
            color: 'rgba(0,0,0,0.35)',
            fontSize: 16,
            userSelect: 'none',
            padding: '0 4px',
          }}
          aria-label="Kéo để sắp xếp"
          title="Kéo để sắp xếp"
        >
          ⋮⋮
        </span>
      )}
      <div
        style={{
          minWidth: 32,
          height: 22,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#e6f4ff',
          color: '#1677ff',
          borderRadius: 4,
          fontSize: 11,
          fontWeight: 700,
          flexShrink: 0,
        }}
      >
        #{section.orderIndex + 1}
      </div>
      {section.code && (
        <Typography.Text
          code
          style={{ fontSize: 11, flexShrink: 0 }}
        >
          {section.code}
        </Typography.Text>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <Space size={6} wrap style={{ marginBottom: 2 }}>
          <Typography.Text strong style={{ fontSize: 14 }}>
            {section.title}
          </Typography.Text>
          <Tag color={badge.color} style={{ margin: 0, fontSize: 10 }}>
            {badge.label}
          </Tag>
        </Space>
        <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
          {statsLine}
        </Typography.Text>
      </div>
      <Space size={4} data-section-action>
        <Tooltip title="Sửa phần thi">
          <Button
            size="small"
            type="primary"
            ghost
            icon={<EditOutlined />}
            disabled={!canWrite || editLocked}
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
          >
            Sửa
          </Button>
        </Tooltip>
        <Tooltip title="Xóa phần thi">
          <Button
            size="small"
            danger
            icon={<DeleteOutlined />}
            disabled={!canDelete || editLocked}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            aria-label="Xóa phần thi"
          />
        </Tooltip>
      </Space>
    </div>
  );

  // Detail rendered inside Collapse panel children
  const detail = (() => {
    if (section.mode === 'RANDOM_SUBJECT') {
      return (
        <Space direction="vertical" size={8} style={{ width: '100%', fontSize: 13 }}>
          <Typography.Text>
            📚 <strong>Môn học:</strong>{' '}
            {section.randomTopic?.name ??
              topicLabelById.get(section.randomSubjectId ?? '') ??
              <em style={{ color: '#dc2626' }}>chưa chọn</em>}
          </Typography.Text>
          <Typography.Text>
            🔢 <strong>Số câu lấy mỗi lượt:</strong> {section.randomCount ?? '—'}
          </Typography.Text>
          {section.randomLevel && (
            <Typography.Text>
              🎚 <strong>Lọc Level:</strong> {section.randomLevel.code} — {section.randomLevel.name}
            </Typography.Text>
          )}
          {section.randomType && (
            <Typography.Text>
              🏷️ <strong>Lọc loại câu:</strong> {questionTypeLabel(section.randomType)}
            </Typography.Text>
          )}
          {section.difficultyMix ? (
            <Typography.Text>
              📊 <strong>Phân bổ độ khó:</strong>{' '}
              {section.difficultyMix.EASY ?? 0} Dễ ·{' '}
              {section.difficultyMix.MEDIUM ?? 0} Trung bình ·{' '}
              {section.difficultyMix.HARD ?? 0} Khó
            </Typography.Text>
          ) : (
            <Typography.Text type="secondary">
              📊 Không phân bổ độ khó (lấy random toàn bộ)
            </Typography.Text>
          )}
          <Alert
            type="info"
            showIcon
            style={{ marginTop: 4 }}
            message="Mode RANDOM_SUBJECT: học viên A và B có thể thi câu khác nhau."
          />
        </Space>
      );
    }

    // STATIC + RANDOM_CURATED: show questions list
    if (qCount === 0) {
      return (
        <Typography.Text type="secondary" style={{ fontSize: 13 }}>
          Phần này chưa có câu hỏi nào. Bấm <strong>Sửa</strong> ở header để thêm câu.
        </Typography.Text>
      );
    }

    return (
      <div>
        {section.mode === 'RANDOM_CURATED' && (
          <Typography.Paragraph
            type="secondary"
            style={{ fontSize: 12, marginBottom: 8 }}
          >
            Hệ thống bốc ngẫu nhiên <strong>{section.pickCount ?? '?'}</strong> câu
            từ pool dưới đây mỗi lượt thi.
            {section.difficultyMix && (
              <>
                {' '}
                Phân bổ: {section.difficultyMix.EASY ?? 0} Dễ ·{' '}
                {section.difficultyMix.MEDIUM ?? 0} TB ·{' '}
                {section.difficultyMix.HARD ?? 0} Khó.
              </>
            )}
          </Typography.Paragraph>
        )}
        <div
          style={{
            background: '#fafafa',
            border: '1px solid #f0f0f0',
            borderRadius: 8,
            maxHeight: 400,
            overflowY: 'auto',
          }}
        >
          {examQuestions.map((eq, idx) => {
            const q = eq.question;
            return (
              <div
                key={eq.id}
                style={{
                  padding: '8px 12px',
                  borderBottom:
                    idx < examQuestions.length - 1 ? '1px solid #f0f0f0' : undefined,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  background: idx % 2 === 0 ? '#fff' : '#fafafa',
                }}
              >
                <div
                  style={{
                    minWidth: 24,
                    height: 22,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#e6f4ff',
                    color: '#1677ff',
                    borderRadius: 4,
                    fontSize: 11,
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Typography.Text
                    style={{ display: 'block', fontSize: 13, lineHeight: 1.4 }}
                    ellipsis={{ tooltip: q?.content ?? '' }}
                  >
                    {q?.content ?? <em style={{ color: '#dc2626' }}>(câu hỏi đã bị xóa)</em>}
                  </Typography.Text>
                  {q && (
                    <Space size={6} wrap style={{ marginTop: 3 }}>
                      <Tag style={{ fontSize: 10, margin: 0 }}>
                        {questionTypeLabel(q.type)}
                      </Tag>
                      <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                        {Number(eq.points).toFixed(2)} điểm
                      </Typography.Text>
                    </Space>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  })();

  return (
    <Collapse
      style={{ borderRadius: 10, background: '#fff' }}
      items={[
        {
          key: section.id,
          label: header,
          children: detail,
        },
      ]}
    />
  );
}
type AttemptRow = {
  id: string;
  status: string;
  user: { fullName: string };
  startTime: string;
  endTime?: string | null;
  // Prisma Decimal có thể serialize thành string/number tuỳ runtime, nên để rộng kiểu.
  totalScore?: unknown;
  courseAtAttempt?: Course | null;
  // Thống kê nhanh (computed ở backend)
  usageCount?: number;
  gradedCount?: number;
  correctCount?: number;
  correctRate?: number | null;
};

type QuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
const MATRIX_DIFFICULTIES = new Set<QuestionDifficulty>(['EASY', 'MEDIUM', 'HARD']);

type QOpt = { id: string; content: string; type: string; topicId: string; difficulty?: string };

const ATTEMPT_STATUS_COLOR: Record<string, string> = {
  IN_PROGRESS: 'processing',
  SUBMITTED: 'geekblue',
  PENDING_GRADING: 'warning',
  COMPLETED: 'success',
  EXPIRED: 'error',
};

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

// ====================================================================
// Phase 3 — Section Mode UI helpers + components
// ====================================================================

/** Color/label cho mode badge — cùng config dùng cho card + form. */
const SECTION_MODE_BADGE: Record<SectionMode, { label: string; color: string; description: string }> = {
  STATIC: {
    label: 'Câu cố định',
    color: 'default',
    description: 'Pick từng câu trong ngân hàng — đề chuẩn, có thứ tự',
  },
  RANDOM_SUBJECT: {
    label: 'Random theo môn học',
    color: 'blue',
    description: 'Hệ thống tự bốc câu trong môn học — đề thay đổi mỗi lượt',
  },
  RANDOM_CHAPTER: {
    label: 'Random theo chương',
    color: 'cyan',
    description: 'Bốc câu chỉ trong 1 chương cụ thể — phù hợp kiểm tra chuyên đề',
  },
  RANDOM_CURATED: {
    label: 'Pool bốc thăm',
    color: 'orange',
    description: 'Tôi chọn pool, hệ thống bốc N câu — fair play',
  },
};

/** Label cho từng mode card trong picker modal. */
const SECTION_MODE_CARDS: Array<{
  mode: SectionMode;
  title: string;
  Icon: React.ComponentType<{ style?: React.CSSProperties }>;
}> = [
  { mode: 'STATIC', title: 'Tự chọn câu hỏi', Icon: FileTextOutlined },
  { mode: 'RANDOM_SUBJECT', title: 'Random từ môn học', Icon: ThunderboltOutlined },
  { mode: 'RANDOM_CHAPTER', title: 'Random từ chương', Icon: ThunderboltOutlined },
  { mode: 'RANDOM_CURATED', title: 'Pool bốc thăm', Icon: AimOutlined },
];

/** Default split 30/50/20 cho difficulty mix khi admin lần đầu bật toggle. */
function defaultDifficultyMix(total: number): DifficultyMix {
  const t = Math.max(0, Math.floor(total) || 0);
  if (t <= 0) return { EASY: 0, MEDIUM: 0, HARD: 0 };
  const easy = Math.round(t * 0.3);
  const hard = Math.round(t * 0.2);
  const medium = Math.max(0, t - easy - hard);
  return { EASY: easy, MEDIUM: medium, HARD: hard };
}

function sumMix(m: DifficultyMix | null | undefined): number {
  if (!m) return 0;
  return (m.EASY ?? 0) + (m.MEDIUM ?? 0) + (m.HARD ?? 0);
}

/**
 * DifficultyMixInput — toggle "phân bổ theo độ khó" + 3 input E/M/H.
 *
 * `value = null` ⇒ toggle off (random toàn pool, không phân bổ).
 * `value != null` ⇒ toggle on; sum phải khớp `total` để publish pass.
 */
/**
 * Question picker — server-paginated, infinite scroll.
 *
 * Architecture (post-perf-fix):
 * - Picker no longer receives a pre-loaded `options: QOpt[]` from parent.
 *   At ~1M questions, holding all in memory + filtering client-side froze
 *   the dropdown.
 * - Calls `GET /questions/picker` with cursor + filters; server returns 30
 *   items per page. User scrolls → next page lazy-loaded.
 * - Search debounced 300ms → server-side ILIKE on `content`.
 * - Selected questions resolved via `selectedIds` query param (server returns
 *   their full info even if outside current pagination/filters).
 *
 * State machine:
 * - `items`: current page rows (accumulated across scroll)
 * - `nextCursor`: cursor to fetch next page; null = no more
 * - `loading`: fetch in flight (covers initial + scroll-to-load)
 * - `searchInput`: raw input value (controlled)
 * - `searchTerm`: debounced version (drives the API call)
 * - `selectedDetails`: server-resolved info for selectedIds
 *
 * Filters (categoryId/topicId/type/difficulty) are passed via props from
 * parent — when they change, items + cursor reset.
 */
function QuestionPickerList({
  selectedIds,
  onChange,
  filters,
  excludeIds,
  topicLabelById,
  pickCount,
  placeholder = 'Tìm và thêm câu hỏi…',
  fillHeight = false,
}: {
  selectedIds: string[];
  onChange: (next: string[]) => void;
  /** Server-side filters; when these change, the dropdown refetches from cursor=null. */
  filters: {
    categoryId?: string;
    topicId?: string;
    type?: string;
    difficulty?: string;
    levelId?: string;
  };
  /** IDs to exclude from dropdown (e.g., questions used in other sections of this exam). */
  excludeIds?: string[];
  topicLabelById: Map<string, string>;
  pickCount?: number;
  placeholder?: string;
  fillHeight?: boolean;
}) {
  const [items, setItems] = useState<QOpt[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [totalCount, setTotalCount] = useState<number | null>(null);
  /**
   * Server-resolved details for selectedIds — kept separate from `items` so
   * scrolling/searching never wipes our knowledge of currently-selected questions.
   * Map keyed by id for O(1) lookup during render.
   */
  const [selectedDetails, setSelectedDetails] = useState<Map<string, QOpt>>(new Map());
  const [open, setOpen] = useState(false);

  // Debounce search input → searchTerm (300ms)
  useEffect(() => {
    const handle = setTimeout(() => setSearchTerm(searchInput.trim()), 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  // Stable JSON keys so we don't refetch when filter object identity changes but values don't
  const filtersKey = JSON.stringify(filters);
  const excludeKey = (excludeIds ?? []).join(',');
  const selectedKey = selectedIds.join(',');

  // Fetch first page when filters/search change
  useEffect(() => {
    let cancelled = false;
    const fetchFirst = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('limit', '30');
        if (searchTerm) params.set('search', searchTerm);
        if (filters.categoryId) params.set('categoryId', filters.categoryId);
        if (filters.topicId) params.set('topicId', filters.topicId);
        if (filters.type) params.set('type', filters.type);
        if (filters.difficulty) params.set('difficulty', filters.difficulty);
      if (filters.levelId) params.set('levelId', filters.levelId);
        if (excludeIds?.length) params.set('excludeIds', excludeIds.join(','));
        // Resolve selected only on first fetch / when selection changes
        if (selectedIds.length) params.set('selectedIds', selectedIds.join(','));

        const res = await apiFetch<{
          items: QOpt[];
          nextCursor: string | null;
          hasMore: boolean;
          total: number | null;
          selected: QOpt[];
        }>(`/questions/picker?${params.toString()}`);

        if (cancelled) return;
        setItems(res.items);
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore);
        setTotalCount(res.total);
        // Merge server-resolved selected into our map (keep prior entries to
        // avoid flicker if a stale fetch resolves later).
        if (res.selected?.length) {
          setSelectedDetails((prev) => {
            const next = new Map(prev);
            for (const q of res.selected) next.set(q.id, q);
            return next;
          });
        }
      } catch {
        if (!cancelled) {
          setItems([]);
          setNextCursor(null);
          setHasMore(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchFirst();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTerm, filtersKey, excludeKey, selectedKey]);

  // Load next page (called from onPopupScroll near bottom)
  const loadMore = useCallback(async () => {
    if (loading || !hasMore || !nextCursor) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set('limit', '30');
      params.set('cursor', nextCursor);
      if (searchTerm) params.set('search', searchTerm);
      if (filters.categoryId) params.set('categoryId', filters.categoryId);
      if (filters.topicId) params.set('topicId', filters.topicId);
      if (filters.type) params.set('type', filters.type);
      if (filters.difficulty) params.set('difficulty', filters.difficulty);
      if (filters.levelId) params.set('levelId', filters.levelId);
      if (excludeIds?.length) params.set('excludeIds', excludeIds.join(','));

      const res = await apiFetch<{
        items: QOpt[];
        nextCursor: string | null;
        hasMore: boolean;
      }>(`/questions/picker?${params.toString()}`);

      setItems((prev) => [...prev, ...res.items]);
      setNextCursor(res.nextCursor);
      setHasMore(res.hasMore);
    } catch {
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, [loading, hasMore, nextCursor, searchTerm, filters, excludeIds]);

  const removeOne = (id: string) => onChange(selectedIds.filter((x) => x !== id));

  // Selected list resolved from cache: prefer freshly-fetched data, fall back to
  // anything we already had (covers race when user adds before next page arrives).
  const selectedQuestions = selectedIds
    .map((id) => selectedDetails.get(id) ?? items.find((q) => q.id === id))
    .filter((q): q is QOpt => q != null);

  // Pool readiness color (for RANDOM_CURATED mode)
  const poolHint = (() => {
    if (pickCount == null) return null;
    const ratio = selectedIds.length / pickCount;
    if (selectedIds.length < pickCount) {
      return { color: '#dc2626', text: ` — chưa đủ (cần ≥ ${pickCount})` };
    }
    if (ratio < 1.5) {
      return { color: '#d97706', text: ' — pool mỏng, học viên dễ trùng câu' };
    }
    return { color: '#16a34a', text: ' ✓' };
  })();

  // Format dropdown label inline (avoid prop drilling)
  const formatItemLabel = (q: QOpt) => {
    const tp = topicLabelById.get(q.topicId) ?? '—';
    const diff =
      q.difficulty && MATRIX_DIFFICULTIES.has(q.difficulty as QuestionDifficulty)
        ? DIFFICULTY_LABELS[q.difficulty as QuestionDifficulty]
        : q.difficulty
          ? String(q.difficulty)
          : '';
    const meta = diff
      ? `${tp} · ${questionTypeLabel(q.type)} · ${diff}`
      : `${tp} · ${questionTypeLabel(q.type)}`;
    return `${meta} — ${q.content.slice(0, 100)}${q.content.length > 100 ? '…' : ''}`;
  };

  // Filter selected from dropdown options (don't show already-picked)
  const selectedSet = new Set(selectedIds);
  const dropdownItems = items.filter((q) => !selectedSet.has(q.id));

  return (
    <div
      style={
        fillHeight
          ? {
              display: 'flex',
              flexDirection: 'column',
              height: '100%',
              width: '100%',
              minHeight: 0,
            }
          : undefined
      }
    >
      {/* Server-paginated search dropdown.
          - filterOption=false → don't filter client-side; rely on server search
          - onSearch sets controlled `searchInput` → debounced via useEffect
          - onPopupScroll detects bottom → loadMore() */}
      <Select
        showSearch
        allowClear
        value={null}
        filterOption={false}
        searchValue={searchInput}
        onSearch={(v) => setSearchInput(v)}
        open={open}
        onDropdownVisibleChange={setOpen}
        placeholder={placeholder}
        style={{ width: '100%', flex: '0 0 auto' }}
        onChange={(v) => {
          if (v) {
            onChange([...selectedIds, v as string]);
            // Clear search after pick so user can keep adding
            setSearchInput('');
          }
        }}
        onPopupScroll={(e) => {
          const target = e.target as HTMLDivElement;
          // Trigger when within 80px of bottom — gives a smoother infinite-scroll feel
          if (
            target.scrollHeight - target.scrollTop - target.clientHeight < 80 &&
            hasMore &&
            !loading
          ) {
            loadMore();
          }
        }}
        options={dropdownItems.map((q) => ({
          value: q.id,
          label: formatItemLabel(q),
        }))}
        notFoundContent={
          loading ? (
            <div style={{ textAlign: 'center', padding: '8px 0' }}>
              <Spin size="small" /> Đang tải…
            </div>
          ) : items.length === 0 ? (
            'Không có câu phù hợp bộ lọc'
          ) : (
            'Tất cả câu phù hợp đã được chọn'
          )
        }
        dropdownRender={(menu) => (
          <div>
            {menu}
            {loading && items.length > 0 && (
              <div
                style={{
                  textAlign: 'center',
                  padding: '6px 0',
                  fontSize: 12,
                  color: 'rgba(0,0,0,0.45)',
                  borderTop: '1px solid #f0f0f0',
                }}
              >
                <Spin size="small" /> Đang tải thêm…
              </div>
            )}
            {!hasMore && items.length > 0 && (
              <div
                style={{
                  textAlign: 'center',
                  padding: '6px 0',
                  fontSize: 11,
                  color: 'rgba(0,0,0,0.35)',
                  borderTop: '1px solid #f0f0f0',
                }}
              >
                Đã hết câu hỏi
              </div>
            )}
          </div>
        )}
      />

      {/* Filter status hint */}
      {totalCount != null && !searchTerm && (
        <Typography.Text
          type="secondary"
          style={{ fontSize: 11, marginTop: 4, display: 'block', flex: '0 0 auto' }}
        >
          {totalCount.toLocaleString('vi-VN')} câu phù hợp bộ lọc
        </Typography.Text>
      )}

      {/* Selected questions — full-width list */}
      <div
        style={{
          marginTop: 12,
          background: '#fafafa',
          border: '1px solid #f0f0f0',
          borderRadius: 8,
          ...(fillHeight
            ? { flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }
            : { maxHeight: 360, overflowY: 'auto', minHeight: 56 }),
        }}
      >
        {selectedQuestions.length === 0 ? (
          <div
            style={{
              padding: '20px 16px',
              textAlign: 'center',
              color: 'rgba(0,0,0,0.45)',
              fontSize: 13,
            }}
          >
            Chưa chọn câu hỏi nào — dùng ô tìm kiếm bên trên
          </div>
        ) : (
          selectedQuestions.map((q, idx) => {
            const tp = topicLabelById.get(q.topicId) ?? '—';
            const diff =
              q.difficulty && MATRIX_DIFFICULTIES.has(q.difficulty as QuestionDifficulty)
                ? DIFFICULTY_LABELS[q.difficulty as QuestionDifficulty]
                : q.difficulty
                  ? String(q.difficulty)
                  : null;
            return (
              <div
                key={q.id}
                style={{
                  padding: '10px 12px',
                  borderBottom:
                    idx < selectedQuestions.length - 1 ? '1px solid #f0f0f0' : undefined,
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  background: idx % 2 === 0 ? '#fff' : '#fafafa',
                }}
              >
                <div
                  style={{
                    minWidth: 28,
                    height: 24,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: '#e6f4ff',
                    color: '#1677ff',
                    borderRadius: 4,
                    fontSize: 12,
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {idx + 1}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Typography.Text
                    strong
                    style={{ display: 'block', fontSize: 13, lineHeight: 1.4 }}
                    ellipsis={{ tooltip: q.content }}
                  >
                    {q.content}
                  </Typography.Text>
                  <Space size={6} wrap style={{ marginTop: 4 }}>
                    <Tag color="blue" style={{ fontSize: 10, margin: 0 }}>
                      {tp}
                    </Tag>
                    <Tag style={{ fontSize: 10, margin: 0 }}>
                      {questionTypeLabel(q.type)}
                    </Tag>
                    {diff && (
                      <Tag color="orange" style={{ fontSize: 10, margin: 0 }}>
                        {diff}
                      </Tag>
                    )}
                  </Space>
                </div>
                <Button
                  size="small"
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => removeOne(q.id)}
                  aria-label="Bỏ câu này"
                />
              </div>
            );
          })
        )}
      </div>

      {/* Footer hint */}
      <div
        style={{
          marginTop: 8,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flex: '0 0 auto',
        }}
      >
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Đã chọn: <strong>{selectedQuestions.length}</strong> câu
          {pickCount != null && ` / lấy ${pickCount} mỗi lượt`}
        </Typography.Text>
        {poolHint && (
          <Typography.Text style={{ fontSize: 12, color: poolHint.color, fontWeight: 500 }}>
            {poolHint.text}
          </Typography.Text>
        )}
      </div>
    </div>
  );
}

function DifficultyMixInput({
  total,
  value,
  onChange,
  disabled,
}: {
  total: number;
  value: DifficultyMix | null;
  onChange: (next: DifficultyMix | null) => void;
  disabled?: boolean;
}) {
  const enabled = value != null;
  const sum = sumMix(value);
  const matches = enabled && sum === total;

  return (
    <div>
      <Checkbox
        checked={enabled}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.checked) onChange(defaultDifficultyMix(total));
          else onChange(null);
        }}
      >
        Phân bổ theo độ khó
      </Checkbox>
      {enabled && value ? (
        <div style={{ marginTop: 10, paddingLeft: 24 }}>
          <Row gutter={[12, 8]} align="middle">
            <Col xs={8}>
              <Typography.Text>Dễ</Typography.Text>
              <InputNumber
                min={0}
                max={total}
                value={value.EASY ?? 0}
                disabled={disabled}
                style={{ width: '100%', marginTop: 4 }}
                onChange={(v) => onChange({ ...value, EASY: Math.max(0, Math.floor(Number(v) || 0)) })}
              />
            </Col>
            <Col xs={8}>
              <Typography.Text>Trung bình</Typography.Text>
              <InputNumber
                min={0}
                max={total}
                value={value.MEDIUM ?? 0}
                disabled={disabled}
                style={{ width: '100%', marginTop: 4 }}
                onChange={(v) => onChange({ ...value, MEDIUM: Math.max(0, Math.floor(Number(v) || 0)) })}
              />
            </Col>
            <Col xs={8}>
              <Typography.Text>Khó</Typography.Text>
              <InputNumber
                min={0}
                max={total}
                value={value.HARD ?? 0}
                disabled={disabled}
                style={{ width: '100%', marginTop: 4 }}
                onChange={(v) => onChange({ ...value, HARD: Math.max(0, Math.floor(Number(v) || 0)) })}
              />
            </Col>
          </Row>
          <Typography.Text
            style={{
              display: 'block',
              marginTop: 8,
              fontWeight: 600,
              color: matches ? '#16a34a' : '#dc2626',
            }}
          >
            Tổng = {sum} / {total}
            {matches ? ' ✓' : ' (chưa khớp)'}
          </Typography.Text>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Form state cho cả 3 mode — fields thừa được ignore trong payload theo mode.
 */
type SectionModeFormState = {
  code: string;
  title: string;
  instruction: string;
  // STATIC + CURATED
  shuffleOrder: boolean;
  // CURATED
  pickCount: number;
  // RANDOM_SUBJECT
  randomSubjectId: string | null;
  // RANDOM_CHAPTER
  randomChapterId: string | null;
  randomType: string | null;
  randomCount: number;
  /** Phase 1 (Level axis) — filter tuỳ chọn, kết hợp thêm với RANDOM_SUBJECT/RANDOM_CHAPTER. */
  randomLevelId: string | null;
  // both random modes
  difficultyMix: DifficultyMix | null;
  /** Phase X — Inline question picker. Áp dụng cho STATIC + RANDOM_CURATED. */
  questionIds: string[];
  /** Điểm mặc định cho mỗi câu trong picker (default 1). */
  pointsPerQuestion: number;
};

function emptySectionModeForm(): SectionModeFormState {
  return {
    code: '',
    title: '',
    instruction: '',
    shuffleOrder: false,
    pickCount: 5,
    randomSubjectId: null,
    randomChapterId: null,
    randomType: null,
    randomCount: 5,
    randomLevelId: null,
    difficultyMix: null,
    questionIds: [],
    pointsPerQuestion: 1,
  };
}

/** Build payload to POST /exams/:id/sections or PATCH /exams/sections/:id, scoped to mode. */
function buildSectionPayload(mode: SectionMode, s: SectionModeFormState): Record<string, unknown> {
  const base = {
    // Phase X — `code` optional. Trim + gửi `null` (không gửi key) khi trống
    // để backend auto-gen từ title (vd "Phần I — Đọc hiểu" → "PI"…).
    code: s.code.trim() || undefined,
    title: s.title.trim(),
    instruction: s.instruction.trim() || undefined,
    mode,
  };
  if (mode === 'STATIC') {
    return {
      ...base,
      shuffleOrder: !!s.shuffleOrder,
      pickCount: null,
      randomSubjectId: null,
      randomType: null,
      randomCount: null,
      randomLevelId: null,
      difficultyMix: null,
      // Phase X — inline picker. Backend tạo/diff ExamQuestion rows.
      questionIds: s.questionIds,
      pointsPerQuestion: s.pointsPerQuestion,
    };
  }
  if (mode === 'RANDOM_SUBJECT') {
    return {
      ...base,
      shuffleOrder: false,
      pickCount: null,
      randomSubjectId: s.randomSubjectId,
      randomChapterId: null,
      randomType: s.randomType,
      randomCount: Math.max(1, Math.floor(s.randomCount) || 1),
      randomLevelId: s.randomLevelId,
      difficultyMix: s.difficultyMix,
      // RANDOM_SUBJECT sample tại runtime → không gửi questionIds.
    };
  }
  if (mode === 'RANDOM_CHAPTER') {
    return {
      ...base,
      shuffleOrder: false,
      pickCount: null,
      randomSubjectId: null,
      randomChapterId: s.randomChapterId,
      randomType: s.randomType,
      randomCount: Math.max(1, Math.floor(s.randomCount) || 1),
      randomLevelId: s.randomLevelId,
      difficultyMix: s.difficultyMix,
    };
  }
  // RANDOM_CURATED
  return {
    ...base,
    shuffleOrder: true,
    pickCount: Math.max(1, Math.floor(s.pickCount) || 1),
    randomSubjectId: null,
    randomType: null,
    randomCount: null,
    randomLevelId: null,
    difficultyMix: s.difficultyMix,
    questionIds: s.questionIds,
    pointsPerQuestion: s.pointsPerQuestion,
  };
}

/**
 * Compact, collapsible pre-publish readiness banner.
 *
 * UX goals:
 * - When ok=true + 0 warnings → collapsed slim banner (~30px), gives full vertical
 *   space to "Cấu trúc đề thi" section. User can expand for audit log.
 * - When errors → auto-expanded; user MUST see what's wrong to act.
 * - When only warnings → collapsed by default but a small badge shows count.
 *
 * Design: replaces antd Alert (which is always-expanded) with custom flex banner
 * for finer control over collapsed height + animation.
 */
function PublishReadinessBanner({
  publishReadiness,
  sectionCount,
  reviewState,
}: {
  publishReadiness: { ok: boolean; errors: string[]; warnings: string[] };
  sectionCount: number;
  reviewState: ReviewState;
}) {
  const hasErrors = publishReadiness.errors.length > 0 || sectionCount === 0;
  const hasWarnings = publishReadiness.warnings.length > 0;
  const reviewOk = reviewState === 'APPROVED';
  // Default expanded only when user must act (errors). Warnings keep collapsed
  // so green status is the steady state — user can still expand on demand.
  const [expanded, setExpanded] = useState<boolean>(hasErrors);

  // Auto-expand when status changes from ok to errors (e.g., after deleting a section)
  useEffect(() => {
    if (hasErrors) setExpanded(true);
  }, [hasErrors]);

  const status: 'success' | 'warning' | 'error' = hasErrors
    ? 'error'
    : hasWarnings || !reviewOk
      ? 'warning'
      : 'success';

  const palette = {
    success: { bg: '#f6ffed', border: '#b7eb8f', icon: '#16a34a', accent: '#16a34a' },
    warning: { bg: '#fffbe6', border: '#ffe58f', icon: '#d97706', accent: '#92400e' },
    error: { bg: '#fff2f0', border: '#ffccc7', icon: '#dc2626', accent: '#dc2626' },
  }[status];

  const titleText = hasErrors
    ? `Còn ${publishReadiness.errors.length + (sectionCount === 0 ? 1 : 0)} việc cần làm trước khi xuất bản`
    : hasWarnings
      ? `Đề sẵn sàng — có ${publishReadiness.warnings.length} cảnh báo`
      : !reviewOk
        ? 'Đề chưa được duyệt — chưa thể xuất bản'
        : 'Đề đã sẵn sàng xuất bản';

  return (
    <div
      style={{
        marginBottom: 12,
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        borderRadius: 10,
        overflow: 'hidden',
        transition: 'box-shadow 200ms ease',
      }}
    >
      {/* Header — always visible, click to toggle */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={expanded ? 'Thu gọn checklist' : 'Mở rộng checklist'}
        style={{
          width: '100%',
          padding: '8px 12px',
          background: 'transparent',
          border: 'none',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          textAlign: 'left',
          fontSize: 13,
          color: palette.accent,
          fontWeight: 500,
          minHeight: 36,
        }}
      >
        <span style={{ fontSize: 16, color: palette.icon, flexShrink: 0 }}>
          {status === 'success' ? '✓' : status === 'warning' ? '⚠' : '✗'}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>{titleText}</span>
        {hasWarnings && !expanded && (
          <Tag color="orange" style={{ margin: 0, fontSize: 10 }}>
            {publishReadiness.warnings.length} cảnh báo
          </Tag>
        )}
        <span
          style={{
            fontSize: 11,
            color: palette.accent,
            opacity: 0.7,
            transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
            transition: 'transform 180ms ease',
            display: 'inline-block',
          }}
        >
          ▶
        </span>
      </button>

      {/* Body — only when expanded */}
      {expanded && (
        <div
          style={{
            padding: '4px 12px 12px 38px',
            borderTop: `1px solid ${palette.border}`,
            fontSize: 13,
          }}
        >
          <ul style={{ paddingLeft: 0, margin: '8px 0 0', listStyle: 'none' }}>
            {/* Section count check */}
            <li
              style={{
                color: sectionCount > 0 ? '#16a34a' : '#dc2626',
                marginBottom: 4,
                lineHeight: 1.5,
              }}
            >
              {sectionCount > 0 ? '✓ ' : '✗ '}
              Có ít nhất 1 phần thi
              {sectionCount === 0 && ' — hãy bấm "Thêm phần thi"'}
            </li>
            {/* Section validity errors */}
            {publishReadiness.errors
              .filter((e) => e.includes('Phần ') || e.includes('chưa có'))
              .map((err, i) => (
                <li
                  key={`err-${i}`}
                  style={{ color: '#dc2626', marginBottom: 4, lineHeight: 1.5 }}
                >
                  ✗ {err}
                </li>
              ))}
            {publishReadiness.errors
              .filter((e) => !e.includes('Phần ') && !e.includes('chưa có'))
              .map((err, i) => (
                <li
                  key={`oerr-${i}`}
                  style={{ color: '#dc2626', marginBottom: 4, lineHeight: 1.5 }}
                >
                  ✗ {err}
                </li>
              ))}
            {/* Review state */}
            <li
              style={{
                color: reviewOk ? '#16a34a' : '#92400e',
                marginBottom: 4,
                lineHeight: 1.5,
              }}
            >
              {reviewOk ? '✓ ' : '○ '}
              {reviewOk
                ? 'Đã được duyệt'
                : reviewState === 'IN_REVIEW'
                  ? 'Đang chờ duyệt — cần reviewer "Duyệt đề"'
                  : reviewState === 'REJECTED'
                    ? 'Đề bị reject — sửa xong bấm "Gửi lại"'
                    : 'Chưa gửi duyệt — bấm "Gửi duyệt"'}
            </li>
          </ul>

          {hasWarnings && (
            <div
              style={{
                marginTop: 10,
                paddingTop: 10,
                borderTop: `1px dashed ${palette.border}`,
                fontSize: 12,
              }}
            >
              <strong style={{ color: '#92400e', fontSize: 12 }}>
                ⚠ Cảnh báo (không chặn xuất bản):
              </strong>
              <ul style={{ paddingLeft: 18, margin: '4px 0 0', color: '#92400e' }}>
                {publishReadiness.warnings.map((w, i) => (
                  <li key={`w-${i}`} style={{ marginBottom: 2, lineHeight: 1.5 }}>
                    {w}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Theme preset picker for the exam taking screen.
 *
 * Renders 8 visual swatches in a responsive grid. Click a swatch → emit the key
 * via Form value (so antd Form handles save). Selected swatch gets a strong
 * outline + checkmark.
 *
 * Designed to be used INSIDE a `<Form.Item name="themePreset">` so antd
 * passes `value` and `onChange` automatically.
 */
function ThemePresetPicker({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (val: string) => void;
}) {
  const current = value || 'slate';
  // Fetch themes from /public/config so admin custom themes show up here.
  // Hardcoded THEME_PRESETS dùng làm fallback khi backend chưa response.
  const { themes: fetchedThemes } = useExamThemes();
  const themes = fetchedThemes.length ? fetchedThemes : THEME_PRESETS;
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
        gap: 10,
      }}
    >
      {themes.map((preset) => {
        const selected = current === preset.key;
        return (
          <button
            key={preset.key}
            type="button"
            onClick={() => onChange?.(preset.key)}
            aria-label={`Chọn theme ${preset.label}`}
            aria-pressed={selected}
            style={{
              cursor: 'pointer',
              padding: 0,
              border: selected ? '2px solid #1d8fcf' : '2px solid transparent',
              borderRadius: 12,
              background: 'transparent',
              transition: 'border-color 160ms ease, transform 160ms ease',
              transform: selected ? 'scale(1.02)' : 'scale(1)',
            }}
          >
            <div
              style={{
                height: 64,
                borderRadius: 10,
                background: preset.gradient,
                position: 'relative',
                boxShadow: '0 2px 6px rgba(15,23,42,0.08)',
              }}
            >
              {selected && (
                <div
                  style={{
                    position: 'absolute',
                    top: 6,
                    right: 6,
                    width: 22,
                    height: 22,
                    borderRadius: 999,
                    background: '#fff',
                    color: '#1d8fcf',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  ✓
                </div>
              )}
            </div>
            <div
              style={{
                padding: '6px 8px 4px',
                textAlign: 'left',
                background: '#fff',
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: selected ? '#1d8fcf' : '#0f172a',
                }}
              >
                {preset.label}
              </div>
              <div
                style={{
                  fontSize: 10,
                  color: '#64748b',
                  marginTop: 2,
                  lineHeight: 1.4,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {preset.description}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Pre-flight readiness panel for AI auto-grading.
 *
 * Calls GET /ai-grading/exam-readiness/:examId and renders:
 * - Loading skeleton while fetching
 * - Success alert if all essay questions have adequate rubric
 * - Warning alert listing questions that need attention (with click-to-edit links)
 * - Info alert if exam has no essay questions yet
 *
 * Auto-refetches when examId changes; user can manually refresh too.
 */
function AiReadinessPanel({ examId }: { examId: string }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<{
    ready: boolean;
    totalEssays: number;
    invalidQuestions: Array<{ questionId: string; content: string; reason: string }>;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchReadiness = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        ready: boolean;
        totalEssays: number;
        invalidQuestions: Array<{ questionId: string; content: string; reason: string }>;
      }>(`/ai-grading/exam-readiness/${examId}`);
      setData(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không kiểm tra được');
    } finally {
      setLoading(false);
    }
  }, [examId]);

  useEffect(() => {
    fetchReadiness();
  }, [fetchReadiness]);

  if (loading) {
    return (
      <Alert
        type="info"
        showIcon
        message="Đang kiểm tra rubric của các câu tự luận..."
        style={{ marginTop: 8 }}
      />
    );
  }

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        message={`Lỗi kiểm tra: ${error}`}
        action={<Button size="small" onClick={fetchReadiness}>Thử lại</Button>}
        style={{ marginTop: 8 }}
      />
    );
  }

  if (!data) return null;

  if (data.totalEssays === 0) {
    return (
      <Alert
        type="info"
        showIcon
        message="Đề chưa có câu tự luận"
        description="Tính năng AI auto-grade chỉ áp dụng cho câu tự luận. Khi đề có câu tự luận, hệ thống sẽ tự kiểm tra rubric."
        style={{ marginTop: 8 }}
      />
    );
  }

  if (data.ready) {
    return (
      <Alert
        type="success"
        showIcon
        message={`✓ Sẵn sàng AI chấm tự động — Tất cả ${data.totalEssays} câu tự luận đã có rubric đầy đủ`}
        style={{ marginTop: 8 }}
        action={
          <Button size="small" type="link" onClick={fetchReadiness}>
            Kiểm tra lại
          </Button>
        }
      />
    );
  }

  // Warning state: some questions lack rubric
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginTop: 8 }}
      message={
        <Space>
          <span>
            ⚠️ {data.invalidQuestions.length}/{data.totalEssays} câu tự luận chưa đủ rubric cho AI chấm
          </span>
          <Button size="small" type="link" onClick={fetchReadiness}>
            Kiểm tra lại
          </Button>
        </Space>
      }
      description={
        <div>
          <Typography.Paragraph style={{ marginBottom: 8, fontSize: 13 }}>
            Các câu sau sẽ <strong>không được AI chấm tự động</strong> mà chuyển sang chờ giáo viên chấm tay:
          </Typography.Paragraph>
          <div
            style={{
              maxHeight: 240,
              overflow: 'auto',
              background: '#fff7e6',
              border: '1px solid #ffd591',
              borderRadius: 6,
              padding: '6px 0',
            }}
          >
            {data.invalidQuestions.map((q) => (
              <div
                key={q.questionId}
                style={{
                  padding: '6px 12px',
                  borderBottom: '1px solid #ffe7ba',
                  fontSize: 12,
                }}
              >
                <a
                  href={`/dashboard/questions?edit=${q.questionId}`}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontWeight: 500 }}
                >
                  {q.content}
                  {q.content.length >= 120 ? '…' : ''}
                </a>
                <div style={{ color: '#d46b08', marginTop: 2 }}>
                  ⚠️ {q.reason}
                </div>
              </div>
            ))}
          </div>
          <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0, fontSize: 12 }}>
            💡 Bạn vẫn có thể bật AI auto-grade — các câu đủ rubric vẫn được chấm tự động.
            Câu thiếu rubric sẽ chờ chấm tay.
          </Typography.Paragraph>
        </div>
      }
    />
  );
}

export default function ExamDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const router = useRouter();
  const { message, modal } = App.useApp();
  const [exam, setExam] = useState<ExamDetail | null>(null);
  // Removed page-level `questions` state — was loading ALL questions on mount which
  // froze the page at 1M+ rows. Picker now fetches paginated server-side.
  const [topics, setTopics] = useState<TopicOption[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  /** Phase B — phân bổ môn học (cache từ exam_topic_stats). null = chưa tải. */
  const [topicDist, setTopicDist] = useState<TopicDistribution | null>(null);
  /**
   * Phase X — Pre-publish readiness check.
   * null = chưa fetch; { ok, errors, warnings } = đã có kết quả validate.
   * Auto-refresh khi sections / status đổi để admin thấy ngay đề đã sẵn sàng publish chưa.
   */
  const [publishReadiness, setPublishReadiness] = useState<{
    ok: boolean;
    errors: string[];
    warnings: string[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingStatus, setSavingStatus] = useState(false);
  const [secOpen, setSecOpen] = useState(false);
  // Phase X — slot/pool/matrix legacy state retired (inline section editor only).

  // Phase 3 (taxonomy) — Chapter options cho RANDOM_CHAPTER picker
  const [randomChapterOptions, setRandomChapterOptions] = useState<
    { value: string; label: string }[]
  >([]);

  // Phase 3 — section mode picker state
  /** null = đang ở bước chọn mode card; set = đã chọn mode, hiển thị form. */
  const [pickedMode, setPickedMode] = useState<SectionMode | null>(null);
  const [modeFormState, setModeFormState] = useState<SectionModeFormState>(emptySectionModeForm());

  // Phase 3 — Auto-fetch chapters khi RANDOM_CHAPTER mode + subject thay đổi
  useEffect(() => {
    if (pickedMode !== 'RANDOM_CHAPTER' || !modeFormState.randomSubjectId) {
      setRandomChapterOptions([]);
      return;
    }
    apiFetch<{ items: { id: string; code: string; name: string; isDefault: boolean }[] }>(
      `/chapters?subjectId=${modeFormState.randomSubjectId}&status=ACTIVE`,
    )
      .then((res) => {
        setRandomChapterOptions(
          res.items.map((c) => ({
            value: c.id,
            label: `${c.code} — ${c.name}${c.isDefault ? ' (mặc định)' : ''}`,
          })),
        );
      })
      .catch(() => setRandomChapterOptions([]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickedMode, modeFormState.randomSubjectId]);
  const [modeSubmitting, setModeSubmitting] = useState(false);
  /** Khi != null đang edit section đó; null = create new. */
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [basicForm] = Form.useForm<{ title: string; instruction?: string | null; displayMode: string }>();
  const [settingsForm] = Form.useForm<{
    courseIds?: string[];
    levelIds?: string[];
    maxAttemptsPerUser?: number | null;
    availability?: [Dayjs, Dayjs] | null;
    revealAnswersAfterSubmit?: boolean;
    revealAnswersAt?: Dayjs | null;
    aiAutoGradeEssay?: boolean;
    themePreset?: string;
  }>();
  const [courses, setCourses] = useState<Course[]>([]);
  const [levels, setLevels] = useState<LevelOption[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingBasic, setSavingBasic] = useState(false);
  const [qPickerCategoryId, setQPickerCategoryId] = useState<string | undefined>();
  const [qPickerTopic, setQPickerTopic] = useState<string | undefined>();
  const [qPickerType, setQPickerType] = useState<string | undefined>();
  const [qPickerDifficulty, setQPickerDifficulty] = useState<string | undefined>();
  const [qPickerLevelId, setQPickerLevelId] = useState<string | undefined>();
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
  // Phase X — slot order DnD đã xoá cùng panel "Câu hỏi trong đề". Section
  // editor là single source-of-truth cho thứ tự câu (preserve user-pick order
  // khi append; backend không reorder).
  const [sectionOrder, setSectionOrder] = useState<string[]>([]);
  const [savingSectionOrder, setSavingSectionOrder] = useState(false);

  useEffect(() => {
    const sections = (exam?.sections || []).slice().sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
    setSectionOrder(sections.map((s) => s.id));
  }, [exam?.id, exam?.sections]);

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

  /** Mọi câu đã gắn vào đề (slot questionId). Phase X — pool group retired. */
  const usedQuestionIdsInExam = useMemo(() => {
    const ids = new Set<string>();
    for (const slot of exam?.examQuestions || []) {
      if (slot.questionId) ids.add(slot.questionId);
    }
    return ids;
  }, [exam]);

  // Static — types are bounded by the QuestionType enum. Avoids loading all
  // questions just to extract distinct types (was a perf hazard at 1M+ rows).
  const questionTypeSelectOptions = useMemo(
    () =>
      Object.entries(QUESTION_TYPE_LABELS)
        .map(([value, label]) => ({ value, label }))
        .sort((a, b) => a.value.localeCompare(b.value)),
    [],
  );

  // Picker filter state (categoryId/topicId/type/difficulty) is owned here at the page
  // level so it persists across modal opens. The picker fetches its own paginated data
  // server-side using these as filter params — see QuestionPickerList.

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Phase B — load distribution song song với exam detail. Endpoint
      // tự refresh cache nếu phát hiện stale, nên luôn trả số liệu mới nhất.
      // NOTE: Câu hỏi KHÔNG còn được preload ở đây — section editor's
      // QuestionPickerList tự fetch theo cursor pagination (xem
      // GET /questions/picker), tránh treo page khi DB có 100k+ câu.
      const [e, att, dist, readiness] = await Promise.all([
        apiFetch<ExamDetail>(`/exams/${id}`),
        apiFetch<AttemptRow[]>(`/exams/${id}/attempts`),
        apiFetch<TopicDistribution>(`/exams/${id}/topic-stats`).catch(
          () => null,
        ),
        // Phase X — fetch readiness song song. Silent catch (chỉ fail mềm,
        // không phá load main exam data).
        apiFetch<{ ok: boolean; errors: string[]; warnings: string[] }>(
          `/exams/${id}/validate-publish`,
        ).catch(() => null),
      ]);
      setExam(e);
      setAttempts(att);
      setTopicDist(dist);
      setPublishReadiness(readiness);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được đề');
    } finally {
      setLoading(false);
    }
  }, [id, message]);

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

  const loadCourses = useCallback(async () => {
    try {
      const d = await apiFetch<Course[]>('/courses');
      setCourses(d);
    } catch {
      setCourses([]);
    }
  }, []);

  const loadLevels = useCallback(async () => {
    try {
      const lv = await apiFetch<LevelOption[]>('/levels');
      setLevels([...lv].sort((a, b) => a.orderIndex - b.orderIndex));
    } catch {
      setLevels([]);
    }
  }, []);

  useEffect(() => {
    load();
    loadTopics();
    loadCategories();
    loadCourses();
    loadLevels();
  }, [load, loadTopics, loadCategories, loadCourses, loadLevels]);

  /** Khi chọn môn học trong modal gắn câu, đồng bộ danh mục. */
  useEffect(() => {
    if (!qPickerTopic || !topics.length) return;
    const cat = topics.find((t) => t.id === qPickerTopic)?.category?.id;
    if (cat) setQPickerCategoryId(cat);
  }, [qPickerTopic, topics]);

  /**
   * Pre-compute initialValues for both forms.
   *
   * Why initialValues instead of imperative setFieldsValue:
   * - setFieldsValue triggers `warningUnhooked()` which fires "not connected"
   *   warning if Form's mount effect hasn't completed (StrictMode double-effect
   *   makes this race even worse).
   * - initialValues is consumed at Form mount-time by antd internally — no
   *   external method call → no warning.
   *
   * Forms are re-keyed on `exam?.id` so when data loads, Form unmount+remount
   * picks up fresh initialValues. This is the antd-recommended pattern for
   * "show data after async load".
   */
  const basicInitialValues = useMemo(
    () =>
      exam
        ? {
            title: exam.title,
            instruction: exam.instruction ?? undefined,
            displayMode: exam.displayMode,
          }
        : { displayMode: 'ONE_BY_ONE' },
    [exam],
  );

  const settingsInitialValues = useMemo(() => {
    if (!exam) {
      return {
        revealAnswersAfterSubmit: true,
        aiAutoGradeEssay: false,
        themePreset: 'slate',
      };
    }
    const range: [Dayjs, Dayjs] | undefined =
      exam.availableFrom && exam.availableUntil
        ? [dayjs(exam.availableFrom), dayjs(exam.availableUntil)]
        : undefined;
    return {
      courseIds: exam.examCourses?.map((x) => x.course.id) ?? [],
      levelIds: exam.examLevels?.map((x) => x.level.id) ?? [],
      maxAttemptsPerUser: exam.maxAttemptsPerUser ?? undefined,
      availability: range,
      revealAnswersAfterSubmit: exam.revealAnswersAfterSubmit ?? true,
      revealAnswersAt: exam.revealAnswersAt ? dayjs(exam.revealAnswersAt) : null,
      aiAutoGradeEssay: exam.aiAutoGradeEssay ?? false,
      themePreset: exam.themePreset ?? 'slate',
    };
  }, [exam]);

  // Phase X — legacy group/member/slot filter-sync useEffects retired.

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
   * Phase B — lưu môn học chính của đề (primaryTopicId).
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
          ? 'Đã đặt môn học chính của đề'
          : 'Đã chuyển sang "Hệ thống tự chọn" — hệ thống sẽ pick lại từ phân bổ',
      );
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được môn học chính');
    } finally {
      setSavingPrimaryTopic(false);
    }
  };

  const publish = async () => {
    try {
      // Phase X — Pre-check legacy retired. Validate-publish (backend) is source-
      // of-truth: section-aware, hiểu RANDOM_SUBJECT (0 slot mà vẫn valid) +
      // RANDOM_CURATED (đếm pool đúng cách).

      // Phase 6 — Kiểm tra warnings trước khi publish. Errors đã block ở
      // backend nhưng warnings (vd pool nông) chỉ là soft signal — admin
      // phải confirm có muốn tiếp không.
      try {
        const validation = await apiFetch<{
          ok: boolean;
          errors: string[];
          warnings: string[];
        }>(`/exams/${id}/validate-publish`);
        if (validation.ok && validation.warnings.length > 0) {
          // Có warnings → confirm trước khi publish
          const confirmed = await new Promise<boolean>((resolve) => {
            Modal.confirm({
              title: 'Cảnh báo trước khi xuất bản',
              width: 640,
              content: (
                <div>
                  <Typography.Paragraph style={{ marginBottom: 8 }}>
                    Đề đáp ứng đủ điều kiện publish, nhưng có cảnh báo:
                  </Typography.Paragraph>
                  <ul style={{ paddingLeft: 18, marginBottom: 8 }}>
                    {validation.warnings.map((w, i) => (
                      <li key={i} style={{ fontSize: 13, color: '#92400e' }}>
                        {w}
                      </li>
                    ))}
                  </ul>
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Tiếp tục publish hay quay lại sửa?
                  </Typography.Text>
                </div>
              ),
              okText: 'Vẫn publish',
              cancelText: 'Quay lại sửa',
              onOk: () => resolve(true),
              onCancel: () => resolve(false),
            });
          });
          if (!confirmed) return;
        }
      } catch {
        // Validate endpoint lỗi — vẫn cho thử publish, backend sẽ block nếu cần
      }

      await apiFetch(`/exams/${id}/publish`, { method: 'POST' });
      message.success('Đã xuất bản');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không xuất bản được');
    }
  };

  // ── Phase 5 — Quy trình duyệt đề ───────────────────────────────────────
  const submitExamForReview = async () => {
    try {
      await apiFetch(`/exams/${id}/submit-review`, { method: 'POST' });
      message.success('Đã gửi đề để duyệt — chờ tổ trưởng/phòng đào tạo review.');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không gửi được');
    }
  };
  const approveExamReview = async () => {
    try {
      await apiFetch(`/exams/${id}/approve-review`, { method: 'POST' });
      message.success('Đã duyệt đề — sẵn sàng publish.');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không duyệt được');
    }
  };
  const rejectExamReview = async () => {
    Modal.confirm({
      title: 'Reject đề',
      content: (
        <div>
          <Typography.Paragraph style={{ marginBottom: 8 }}>
            Lý do reject (≥ 5 ký tự, sẽ hiển thị cho author để sửa):
          </Typography.Paragraph>
          <Input.TextArea
            id="reject-comment"
            rows={3}
            placeholder="VD: Câu 3 sai đáp án; câu 7 trùng với đề cuối kỳ tháng trước..."
          />
        </div>
      ),
      okText: 'Reject',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: async () => {
        const ta = document.getElementById('reject-comment') as HTMLTextAreaElement | null;
        const comment = ta?.value?.trim() ?? '';
        if (comment.length < 5) {
          message.error('Comment phải ≥ 5 ký tự');
          return Promise.reject(new Error('comment too short'));
        }
        try {
          await apiFetch(`/exams/${id}/reject-review`, {
            method: 'POST',
            body: JSON.stringify({ comment }),
          });
          message.success('Đã reject đề + ghi comment cho author.');
          load();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Không reject được');
          return Promise.reject(e);
        }
      },
    });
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
          courseIds: v.courseIds ?? [],
          levelIds: v.levelIds ?? [],
          maxAttemptsPerUser:
            v.maxAttemptsPerUser === undefined || v.maxAttemptsPerUser === null ? null : v.maxAttemptsPerUser,
          availableFrom: range?.[0] ? range[0].toISOString() : null,
          availableUntil: range?.[1] ? range[1].toISOString() : null,
          revealAnswersAfterSubmit: v.revealAnswersAfterSubmit ?? true,
          revealAnswersAt: v.revealAnswersAt ? v.revealAnswersAt.toISOString() : null,
          aiAutoGradeEssay: v.aiAutoGradeEssay ?? false,
          themePreset: v.themePreset ?? 'slate',
        }),
      });
      message.success('Đã lưu phạm vi khoá học & lượt thi');
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Không lưu được');
    } finally {
      setSavingSettings(false);
    }
  };

  /** Reset modal state khi đóng — gọi cả khi cancel + sau submit. */
  const resetSectionModeModal = () => {
    setPickedMode(null);
    setModeFormState(emptySectionModeForm());
    setEditingSectionId(null);
    setModeSubmitting(false);
  };

  /** Validate form theo mode trước khi gửi backend — báo lỗi inline. */
  const validateSectionModeForm = (mode: SectionMode, s: SectionModeFormState): string | null => {
    // Phase X — `code` optional (backend auto-gen từ title nếu trống).
    if (!s.title.trim()) return 'Nhập Tên phần';
    if (mode === 'RANDOM_SUBJECT') {
      if (!s.randomSubjectId) return 'Chọn môn học cho random';
      if (!Number.isFinite(s.randomCount) || s.randomCount < 1) return 'Số câu phải ≥ 1';
    }
    if (mode === 'RANDOM_CHAPTER') {
      if (!s.randomSubjectId) return 'Chọn môn học trước';
      if (!s.randomChapterId) return 'Chọn chương cho random';
      if (!Number.isFinite(s.randomCount) || s.randomCount < 1) return 'Số câu phải ≥ 1';
    }
    if (mode === 'RANDOM_CURATED') {
      if (!Number.isFinite(s.pickCount) || s.pickCount < 1) return 'Số câu lấy ra phải ≥ 1';
    }
    if (s.difficultyMix) {
      const total = mode === 'RANDOM_SUBJECT' ? s.randomCount : s.pickCount;
      if (sumMix(s.difficultyMix) !== total) {
        return `Tổng phân bổ độ khó (${sumMix(s.difficultyMix)}) phải bằng số câu (${total}).`;
      }
    }
    // Phase X — inline picker validation
    if (mode === 'STATIC' && s.questionIds.length === 0) {
      return 'Hãy chọn ít nhất 1 câu hỏi cho phần thi (mode Câu cố định).';
    }
    if (mode === 'RANDOM_CURATED') {
      if (s.questionIds.length < s.pickCount) {
        return `Pool cần ≥ ${s.pickCount} câu (đang chọn ${s.questionIds.length}).`;
      }
    }
    return null;
  };

  /** Submit form mode — POST khi tạo mới, PATCH khi đổi mode existing section. */
  const submitSectionModeForm = async () => {
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    if (!pickedMode) return;
    const err = validateSectionModeForm(pickedMode, modeFormState);
    if (err) {
      message.error(err);
      return;
    }
    const payload = buildSectionPayload(pickedMode, modeFormState);
    setModeSubmitting(true);
    try {
      if (editingSectionId) {
        await apiFetch(`/exams/sections/${editingSectionId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        message.success('Đã cập nhật phần thi');
      } else {
        const nextOrderIndex =
          Math.max(-1, ...(exam?.sections || []).map((s) => Number(s.orderIndex) || 0)) + 1;
        await apiFetch(`/exams/${id}/sections`, {
          method: 'POST',
          body: JSON.stringify({ ...payload, orderIndex: nextOrderIndex }),
        });
        message.success('Đã thêm phần thi');
      }
      setSecOpen(false);
      resetSectionModeModal();
      load();
    } catch (e) {
      message.error(toUiErrorMessage(e) ?? 'Không lưu được phần thi');
    } finally {
      setModeSubmitting(false);
    }
  };

  /**
   * Mở modal "Sửa phần thi" cho 1 section đã tồn tại.
   * Phase X — không còn wipe-confirm khi mở: backend chỉ wipe nếu mode THỰC SỰ
   * thay đổi (xử lý bởi `updateSectionMode`). Confirm wipe được hiển thị inline
   * khi user click "Đổi cách chọn câu" trong modal.
   * Preload questionIds từ examQuestions hiện có để picker đầy đủ.
   */
  const openEditSection = (sec: ExamSection) => {
    if (editLocked) {
      message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
      return;
    }
    // Lấy questionIds đang có ở section — chỉ slot có questionId (bỏ slot pool legacy)
    const existingQuestionIds = (exam?.examQuestions || [])
      .filter((eq) => eq.section?.id === sec.id && eq.question?.id)
      .map((eq) => eq.question!.id);
    setEditingSectionId(sec.id);
    setPickedMode(sec.mode);
    setModeFormState({
      code: sec.code ?? '',
      title: sec.title ?? '',
      instruction: '',
      shuffleOrder: !!sec.shuffleOrder,
      pickCount: sec.pickCount ?? 5,
      randomSubjectId: sec.randomSubjectId ?? null,
      randomChapterId: sec.randomChapterId ?? null,
      randomType: sec.randomType ?? null,
      randomCount: sec.randomCount ?? 5,
      randomLevelId: sec.randomLevelId ?? null,
      difficultyMix: sec.difficultyMix ?? null,
      questionIds: existingQuestionIds,
      pointsPerQuestion: 1,
    });
    setSecOpen(true);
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

  // Phase X — addSlot/removeSlot đã xoá. Inline section editor là single
  // source-of-truth: questionIds diff trong updateSection (backend xử lý add/
  // remove). Nếu cần xoá nhanh 1 câu khỏi section, mở section editor và bỏ
  // chọn câu đó trong picker.

  // Phase X — Pool group / pool slot / dynamic-matrix legacy actions retired.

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
          placeholder={qPickerCategoryId ? 'Môn học' : 'Chọn danh mục trước'}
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
      <Col xs={24} sm={12} md={6}>
        <Select
          allowClear
          placeholder="Level"
          style={{ width: '100%' }}
          value={qPickerLevelId}
          onChange={setQPickerLevelId}
          showSearch
          optionFilterProp="label"
          disabled={editLocked}
          options={[
            { value: '__NONE__', label: 'Chưa gán Level' },
            ...levels.map((l) => ({ value: l.id, label: `${l.code} — ${l.name}` })),
          ]}
        />
      </Col>
    </Row>
  );

  // Note: count hint now rendered inside QuestionPickerList using server-returned `total`.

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
            {exam && exam.reviewState && (
              <Tag
                color={REVIEW_STATE_BADGE[exam.reviewState].color}
                style={{
                  margin: 0,
                  borderRadius: 999,
                  padding: '3px 12px',
                  fontWeight: 600,
                  fontSize: 11,
                }}
                title={
                  exam.reviewedAt
                    ? `Cập nhật review lần cuối: ${new Date(exam.reviewedAt).toLocaleString('vi-VN')}`
                    : undefined
                }
              >
                {REVIEW_STATE_BADGE[exam.reviewState].label}
              </Tag>
            )}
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
              forceRender: true,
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
        <Tooltip title="Thêm phần thi">
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              resetSectionModeModal();
              setSecOpen(true);
            }}
            disabled={!canWrite || editLocked}
            style={BTN.primary}
          >
            Thêm phần thi
          </Button>
        </Tooltip>
        {/* Legacy buttons "Gắn câu hỏi vào đề" + "Slot pool (random)" đã xoá
            (Phase X simplification). Section là lối duy nhất để thêm câu —
            mở rộng section (mode STATIC hoặc RANDOM_CURATED) để add câu trong đó. */}
        <Select
          size="middle"
          style={{ minWidth: 170 }}
          value={exam?.status}
          disabled={!canWrite || loading || savingStatus}
          onChange={updateStatus}
          options={examStatusSelectOptions()}
        />
        {/* Phase 5 — Workflow buttons xuất hiện theo reviewState */}
        {exam && exam.reviewState === 'DRAFT' && (
          <Tooltip title="Gửi đề để tổ trưởng / phòng đào tạo duyệt">
            <Button
              type="primary"
              ghost
              onClick={submitExamForReview}
              disabled={!canWrite || exam?.status === 'PUBLISHED'}
            >
              Gửi duyệt
            </Button>
          </Tooltip>
        )}
        {exam && exam.reviewState === 'REJECTED' && (
          <Tooltip title="Đề đã bị reject — sửa xong rồi gửi lại">
            <Button
              type="primary"
              ghost
              onClick={submitExamForReview}
              disabled={!canWrite}
            >
              Gửi lại sau khi sửa
            </Button>
          </Tooltip>
        )}
        {exam && exam.reviewState === 'IN_REVIEW' && (
          <>
            <Tooltip title="Duyệt đề (cần quyền `exams:review`)">
              <Button type="primary" onClick={approveExamReview}>
                Duyệt đề
              </Button>
            </Tooltip>
            <Tooltip title="Reject + comment (cần quyền `exams:review`)">
              <Button danger onClick={rejectExamReview}>
                Reject
              </Button>
            </Tooltip>
          </>
        )}
        <Tooltip
          title={
            exam?.reviewState !== 'APPROVED'
              ? 'Đề chưa được duyệt — phải qua Gửi duyệt → Duyệt trước khi publish.'
              : 'Xuất bản'
          }
        >
          <Button
            icon={<RocketOutlined />}
            onClick={publish}
            disabled={
              !canPublish ||
              exam?.status === 'PUBLISHED' ||
              exam?.reviewState !== 'APPROVED' ||
              savingStatus
            }
            style={BTN.normal}
          >
            Xuất bản
          </Button>
        </Tooltip>
      </Space>

      {/* Phase 5 — REJECTED comment Alert */}
      {exam && exam.reviewState === 'REJECTED' && exam.reviewComment && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12, borderRadius: 10 }}
          message="Đề bị reject — author sửa rồi gửi lại"
          description={
            <Typography.Paragraph style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
              {exam.reviewComment}
            </Typography.Paragraph>
          }
        />
      )}

      {/* Pre-publish checklist — collapsible to save vertical space.
          - status=ok + no warnings: collapsed (slim pill), user can expand
          - errors / warnings: expanded by default (user must act)
          - User toggle persists per-render via local state
          Reasoning: when status is green (most steady state), banner takes ~28px.
          When user is fixing issues, full detail is visible — progressive disclosure. */}
      {exam && exam.status !== 'PUBLISHED' && publishReadiness && (
        <PublishReadinessBanner
          publishReadiness={publishReadiness}
          sectionCount={exam.sections?.length ?? 0}
          reviewState={exam.reviewState ?? 'DRAFT'}
        />
      )}

      {/* Sections — Header + per-section Collapse with detail panel.
          Trước đây: 1 outer Collapse → Table. Sau redesign:
          - Header phẳng (không Collapse outer) với subtitle "Đề thi này có N phần"
          - Mỗi phần thi là 1 Collapse riêng, mở ra thấy chi tiết câu hỏi / cấu hình. */}
      {exam && (() => {
        const canDrag = canWrite && !editLocked && !savingSectionOrder;
        const byId = new Map<string, ExamSection>();
        for (const s of exam.sections || []) byId.set(s.id, s);
        const ordered = (sectionOrder.length ? sectionOrder : (exam.sections || []).map((s) => s.id))
          .map((id) => byId.get(id))
          .filter(Boolean) as ExamSection[];
        const ids = ordered.map((s) => s.id);

        // sectionId → list of questions assigned to that section (preserve orderIndex)
        const questionsBySection = (() => {
          const map = new Map<string, typeof exam.examQuestions>();
          for (const eq of exam.examQuestions || []) {
            const sid = eq.section?.id;
            if (!sid) continue;
            if (!map.has(sid)) map.set(sid, []);
            map.get(sid)!.push(eq);
          }
          // Sort by orderIndex within each section
          for (const arr of map.values()) {
            arr.sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
          }
          return map;
        })();

        const sectionList = (
          <Space direction="vertical" size={10} style={{ width: '100%' }}>
            {ordered.map((section) => (
              <SortableSectionItem
                key={section.id}
                id={section.id}
                canDrag={canDrag}
              >
                <SectionPanel
                  section={section}
                  examQuestions={questionsBySection.get(section.id) ?? []}
                  canWrite={canWrite}
                  canDelete={canDelete}
                  editLocked={editLocked}
                  topicLabelById={topicLabelById}
                  onEdit={() => openEditSection(section)}
                  onDelete={() => removeExamSection(section.id)}
                />
              </SortableSectionItem>
            ))}
          </Space>
        );

        return (
          <Card
            style={{ marginBottom: 24, borderRadius: 16 }}
            styles={{ body: { padding: '18px 20px' } }}
          >
            {/* Header: title + subtitle */}
            <div style={{ marginBottom: ordered.length > 0 ? 16 : 8 }}>
              <Space size={10} align="center">
                <UnorderedListOutlined style={{ fontSize: 18, color: '#1d8fcf' }} />
                <Typography.Title level={5} style={{ margin: 0 }}>
                  Cấu trúc đề thi
                </Typography.Title>
              </Space>
              <Typography.Text
                type="secondary"
                style={{ display: 'block', fontSize: 13, marginTop: 4 }}
              >
                {ordered.length === 0
                  ? 'Đề thi chưa có phần nào — bấm "Thêm phần thi" ở trên để bắt đầu'
                  : `Đề thi này có ${ordered.length} phần`}
              </Typography.Text>
            </div>

            {/* Section list with optional drag-drop */}
            {ordered.length === 0 ? null : !canDrag ? (
              sectionList
            ) : (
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
                  {sectionList}
                </SortableContext>
              </DndContext>
            )}
          </Card>
        );
      })()}

      {/* Phase X — Legacy "Nhóm câu hỏi theo phần" panel removed (RANDOM_CURATED mode replaces it). */}
                </Card>
              ),
            },
            {
              key: 'info',
              forceRender: true,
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
                  {/* Form re-keys on exam.id so when data loads, the Form
                      unmounts+remounts with fresh initialValues — declarative
                      population avoids setFieldsValue-triggered warnings. */}
                  <Form
                    key={`basic-${exam?.id ?? 'init'}`}
                    form={basicForm}
                    initialValues={basicInitialValues}
                    layout="vertical"
                    requiredMark="optional"
                    colon={false}
                    style={canWrite ? {} : { display: 'none' }}
                  >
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
                  {!canWrite && (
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
              // Phải forceRender để settingsForm (Form.useForm ở đầu component)
              // được mount NGAY trên render đầu tiên, tránh warning
              // "useForm not connected" do rc-field-form schedule setTimeout(0).
              forceRender: true,
              label: (
                <Space size={8}>
                  <TeamOutlined style={{ color: C.primary }} />
                  Phạm vi khoá học & lượt thi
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
                  {/* Form re-keys on exam.id; initialValues is the source of truth
                      so we never call setFieldsValue → no race with formHooked. */}
                  <Form
                    key={`settings-${exam?.id ?? 'init'}`}
                    form={settingsForm}
                    initialValues={settingsInitialValues}
                    layout="vertical"
                    requiredMark="optional"
                    colon={false}
                    style={canWrite ? {} : { display: 'none' }}
                  >
                      <Space align="center" style={{ width: '100%', justifyContent: 'space-between', marginBottom: 10 }}>
                        <Space size={10} align="center">
                          <TeamOutlined style={{ color: C.primary }} />
                          <div>
                            <Typography.Text strong>Phạm vi & lượt thi</Typography.Text>
                            <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12 }}>
                              Giới hạn khoá học được phép thi và số lượt tối đa mỗi thí sinh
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
                        name="courseIds"
                        label={
                          <Space size={6}>
                            <TeamOutlined style={{ color: C.primary }} />
                            Khoá học được phép thi
                          </Space>
                        }
                        extra="Không chọn khoá học nào = mọi khoá học. Chọn một hoặc nhiều để giới hạn."
                      >
                        <Select
                          mode="multiple"
                          allowClear
                          placeholder="Tất cả khoá học"
                          optionFilterProp="label"
                          options={courses.map((d) => ({ value: d.id, label: d.name }))}
                        />
                      </Form.Item>
                      <Form.Item
                        name="levelIds"
                        label={
                          <Space size={6}>
                            <BarChartOutlined style={{ color: C.primary }} />
                            Level được phép thi
                          </Space>
                        }
                        extra="Không chọn Level nào = mọi Level trong khoá. Chọn để giới hạn đề chỉ mở cho đúng Level đó (Phase 2)."
                      >
                        <Select
                          mode="multiple"
                          allowClear
                          showSearch
                          placeholder="Tất cả Level"
                          optionFilterProp="label"
                          options={levels.map((l) => ({ value: l.id, label: `${l.code} — ${l.name}` }))}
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

                      {/* AI auto-grade essay toggle */}
                      <Row gutter={[12, 0]} style={{ marginTop: 4 }}>
                        <Col xs={24}>
                          <Form.Item
                            name="aiAutoGradeEssay"
                            valuePropName="checked"
                            label={
                              <Space size={6}>
                                <RobotOutlined style={{ color: '#6366f1' }} />
                                <span>AI tự động chấm câu tự luận</span>
                                <Tag color="purple" style={{ fontSize: 10, lineHeight: '16px' }}>
                                  Beta
                                </Tag>
                              </Space>
                            }
                            extra={
                              <span>
                                Khi bật: sau khi học viên nộp bài, AI Modal (Claude / ChatGPT / Gemini / Gemma) sẽ tự chấm điểm và viết nhận xét cho câu tự luận dựa trên <strong>Đáp án mẫu / Rubric</strong>. Yêu cầu: đã cấu hình API key tại{' '}
                                <a href="/dashboard/settings/ai-grading" target="_blank" rel="noreferrer">
                                  Settings → AI Chấm bài
                                </a>
                                .
                              </span>
                            }
                          >
                            <Switch
                              checkedChildren={<RobotOutlined />}
                              unCheckedChildren="Off"
                            />
                          </Form.Item>
                        </Col>
                      </Row>

                      {/* Readiness check — Form.Item shouldUpdate render-prop is
                          ALWAYS inside Form context, so getFieldValue is safe and
                          doesn't trigger "useForm not connected" warning that
                          Form.useWatch could emit during the form's first render. */}
                      <Form.Item
                        noStyle
                        shouldUpdate={(prev, cur) =>
                          prev.aiAutoGradeEssay !== cur.aiAutoGradeEssay
                        }
                      >
                        {({ getFieldValue }) =>
                          getFieldValue('aiAutoGradeEssay') ? (
                            <AiReadinessPanel examId={id as string} />
                          ) : null
                        }
                      </Form.Item>

                      {/* ── Theme picker ── */}
                      <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid #f0f0f0' }}>
                        <Form.Item
                          name="themePreset"
                          label={
                            <Space size={6}>
                              <span style={{ fontWeight: 500 }}>Giao diện màn làm bài</span>
                              <Tag color="blue" style={{ fontSize: 10, lineHeight: '16px' }}>
                                Mới
                              </Tag>
                            </Space>
                          }
                          extra="Học viên sẽ thấy nền gradient này khi đang làm bài. Sau khi nộp, trang kết quả luôn nền sáng để dễ đọc."
                        >
                          <ThemePresetPicker />
                        </Form.Item>
                      </div>
                    </Form>
                  {!canWrite && (
                    <Space direction="vertical" size="small" style={{ width: '100%' }}>
                      <Typography.Text>
                        <strong>Khoá học được phép thi:</strong>{' '}
                        {exam.examCourses?.length
                          ? exam.examCourses.map((x) => x.course.name).join(', ')
                          : 'Tất cả khoá học'}
                      </Typography.Text>
                      <Typography.Text>
                        <strong>Level được phép thi:</strong>{' '}
                        {exam.examLevels?.length
                          ? exam.examLevels.map((x) => `${x.level.code} — ${x.level.name}`).join(', ')
                          : 'Tất cả Level'}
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
              forceRender: true,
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
                        title: 'Khoá học (lúc thi)',
                        width: 160,
                        ellipsis: true,
                        render: (_, r) => r.courseAtAttempt?.name ?? '—',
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
            // PD-2: Tab "In đề" — config + preview + download PDF
            {
              key: 'print',
              forceRender: false,
              label: (
                <Space size={8}>
                  <PrinterOutlined style={{ color: C.primary }} />
                  In đề
                </Space>
              ),
              children: exam ? <PrintExamTab examId={exam.id} /> : null,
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
        title={
          editingSectionId
            ? `Sửa phần thi${pickedMode ? ` — ${SECTION_MODE_BADGE[pickedMode].label}` : ''}`
            : pickedMode == null
              ? 'Thêm phần thi — chọn cách chọn câu'
              : `Thêm phần thi — ${SECTION_MODE_BADGE[pickedMode].label}`
        }
        open={secOpen}
        onCancel={() => {
          setSecOpen(false);
          resetSectionModeModal();
        }}
        footer={
          pickedMode == null
            ? null
            : [
                <Button
                  key="back"
                  onClick={() => {
                    if (editingSectionId) {
                      setSecOpen(false);
                      resetSectionModeModal();
                    } else {
                      setPickedMode(null);
                    }
                  }}
                >
                  {editingSectionId ? 'Huỷ' : 'Quay lại'}
                </Button>,
                <Button
                  key="ok"
                  type="primary"
                  loading={modeSubmitting}
                  disabled={editLocked || !canWrite}
                  style={BTN.primary}
                  onClick={submitSectionModeForm}
                >
                  {editingSectionId ? 'Lưu thay đổi' : 'Tạo phần'}
                </Button>,
              ]
        }
        // Wider modal to fit 2-column layout (config | questions) for STATIC + RANDOM_CURATED.
        // RANDOM_SUBJECT + mode-picker still center comfortably with the new width.
        width={pickedMode === 'STATIC' || pickedMode === 'RANDOM_CURATED' ? 1100 : 760}
        styles={{
          body: {
            // Fixed body height with internal flex regions instead of body-level scroll.
            // Eliminates the nested-scroll UX issue: user no longer sees scrollbar inside
            // the modal AND another inside the question list. Inner panels handle overflow.
            maxHeight: '78vh',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
          },
        }}
        destroyOnHidden
      >
        {pickedMode == null ? (
          <div>
            <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
              Mỗi phần thi thuộc đúng 1 trong 3 mode. Mode quyết định câu hỏi đến từ đâu.
            </Typography.Paragraph>
            <Row gutter={[12, 12]}>
              {SECTION_MODE_CARDS.map(({ mode, title, Icon }) => {
                const meta = SECTION_MODE_BADGE[mode];
                return (
                  <Col xs={24} md={8} key={mode}>
                    <Card
                      hoverable
                      onClick={() => {
                        setEditingSectionId(null);
                        setPickedMode(mode);
                        setModeFormState(emptySectionModeForm());
                      }}
                      style={{ borderRadius: 14, cursor: 'pointer', height: '100%' }}
                      styles={{ body: { padding: 16 } }}
                    >
                      <Space direction="vertical" size={6}>
                        <Icon style={{ fontSize: 28, color: C.primary }} />
                        <Typography.Text strong style={{ fontSize: 15 }}>
                          {title}
                        </Typography.Text>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          {meta.description}
                        </Typography.Text>
                        <Tag color={meta.color} style={{ marginTop: 6 }}>
                          {meta.label}
                        </Tag>
                      </Space>
                    </Card>
                  </Col>
                );
              })}
            </Row>
          </div>
        ) : (
          (() => {
            const hasQuestionPicker = pickedMode === 'STATIC' || pickedMode === 'RANDOM_CURATED';
            // Wipe-warning when changing mode of an existing section
            const wipeWarning =
              editingSectionId &&
              (() => {
                const orig = (exam?.sections || []).find((s) => s.id === editingSectionId);
                return orig && pickedMode && orig.mode !== pickedMode;
              })();

            // Wipe warning — placed RIGHT BELOW modal title (above all content).
            const headerWarning = wipeWarning ? (
              <div style={{ flex: '0 0 auto', marginBottom: 12 }}>
                <Alert
                  type="warning"
                  showIcon
                  message="Bạn đang đổi cách chọn câu — câu hỏi/cấu hình hiện có của phần này sẽ bị xoá khi lưu."
                />
              </div>
            ) : null;

            // Reusable identity fields (title + code + instruction).
            // Embedded INTO the config column so left side shows full section identity + config,
            // and right side is dedicated to questions. Reduces context-switching.
            const identityFields = (
              <Space direction="vertical" size={10} style={{ width: '100%' }}>
                <div>
                  <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                    Tên phần <span style={{ color: '#dc2626' }}>*</span>
                  </Typography.Text>
                  <Input
                    value={modeFormState.title}
                    onChange={(e) =>
                      setModeFormState((s) => ({ ...s, title: e.target.value }))
                    }
                    placeholder="VD: Phần I — Đọc hiểu"
                    style={{ marginTop: 4 }}
                  />
                </div>
                <div>
                  <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                    Mã phần{' '}
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      (tuỳ chọn)
                    </Typography.Text>
                  </Typography.Text>
                  <Input
                    value={modeFormState.code}
                    onChange={(e) =>
                      setModeFormState((s) => ({ ...s, code: e.target.value }))
                    }
                    placeholder="Tự sinh nếu để trống"
                    style={{ marginTop: 4 }}
                  />
                </div>
                <div>
                  <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                    Hướng dẫn{' '}
                    <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                      (tuỳ chọn)
                    </Typography.Text>
                  </Typography.Text>
                  <Input.TextArea
                    value={modeFormState.instruction}
                    onChange={(e) =>
                      setModeFormState((s) => ({ ...s, instruction: e.target.value }))
                    }
                    rows={2}
                    style={{ marginTop: 4 }}
                  />
                </div>
              </Space>
            );

            // Config column for STATIC mode — identity fields + section config grouped together
            const staticConfigColumn = (
              <Space direction="vertical" size={16} style={{ width: '100%' }}>
                {/* Group 1: Identity */}
                <div>
                  <Typography.Text
                    strong
                    style={{
                      fontSize: 11,
                      color: '#94a3b8',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      display: 'block',
                      marginBottom: 8,
                    }}
                  >
                    Thông tin phần thi
                  </Typography.Text>
                  {identityFields}
                </div>
                <Divider style={{ margin: 0 }} />
                {/* Group 2: Behavior config */}
                <div>
                  <Typography.Text
                    strong
                    style={{
                      fontSize: 11,
                      color: '#94a3b8',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      display: 'block',
                      marginBottom: 8,
                    }}
                  >
                    Cấu hình chấm điểm
                  </Typography.Text>
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <Checkbox
                      checked={modeFormState.shuffleOrder}
                      onChange={(e) =>
                        setModeFormState((s) => ({ ...s, shuffleOrder: e.target.checked }))
                      }
                    >
                      Trộn thứ tự câu khi học viên thi
                    </Checkbox>
                    <div>
                      <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                        Điểm mỗi câu (mới)
                      </Typography.Text>
                      <InputNumber
                        min={0}
                        step={0.25}
                        style={{ width: '100%', marginTop: 4 }}
                        value={modeFormState.pointsPerQuestion}
                        onChange={(v) =>
                          setModeFormState((s) => ({
                            ...s,
                            pointsPerQuestion: Math.max(0, Number(v) || 1),
                          }))
                        }
                      />
                    </div>
                    <Alert
                      type="info"
                      showIcon
                      style={{ fontSize: 12 }}
                      message="Mode Câu cố định"
                      description="Học viên A và B sẽ làm cùng tập câu hỏi. Phù hợp khi cần kết quả so sánh."
                    />
                  </Space>
                </div>
              </Space>
            );

            // Config column for RANDOM_CURATED mode — identity + config grouped together
            const curatedConfigColumn = (
              <Space direction="vertical" size={16} style={{ width: '100%' }}>
                {/* Group 1: Identity */}
                <div>
                  <Typography.Text
                    strong
                    style={{
                      fontSize: 11,
                      color: '#94a3b8',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      display: 'block',
                      marginBottom: 8,
                    }}
                  >
                    Thông tin phần thi
                  </Typography.Text>
                  {identityFields}
                </div>
                <Divider style={{ margin: 0 }} />
                {/* Group 2: Pool config */}
                <div>
                  <Typography.Text
                    strong
                    style={{
                      fontSize: 11,
                      color: '#94a3b8',
                      letterSpacing: '0.06em',
                      textTransform: 'uppercase',
                      display: 'block',
                      marginBottom: 8,
                    }}
                  >
                    Cấu hình pool
                  </Typography.Text>
                  <Space direction="vertical" size={12} style={{ width: '100%' }}>
                    <div>
                      <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                        Số câu lấy ra mỗi lượt thi
                      </Typography.Text>
                      <InputNumber
                        min={1}
                        max={1000}
                        style={{ width: '100%', marginTop: 4 }}
                        value={modeFormState.pickCount}
                        onChange={(v) => {
                          const next = Math.max(1, Math.floor(Number(v) || 1));
                          setModeFormState((s) => {
                            const mix = s.difficultyMix ? defaultDifficultyMix(next) : null;
                            return { ...s, pickCount: next, difficultyMix: mix };
                          });
                        }}
                      />
                    </div>
                    <div>
                      <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                        Điểm mỗi câu (mới)
                      </Typography.Text>
                      <InputNumber
                        min={0}
                        step={0.25}
                        style={{ width: '100%', marginTop: 4 }}
                        value={modeFormState.pointsPerQuestion}
                        onChange={(v) =>
                          setModeFormState((s) => ({
                            ...s,
                            pointsPerQuestion: Math.max(0, Number(v) || 1),
                          }))
                        }
                      />
                    </div>
                    <DifficultyMixInput
                      total={modeFormState.pickCount}
                      value={modeFormState.difficultyMix}
                      onChange={(next) =>
                        setModeFormState((s) => ({ ...s, difficultyMix: next }))
                      }
                    />
                    <Alert
                      type="info"
                      showIcon
                      style={{ fontSize: 12 }}
                      message="Mode Pool bốc thăm"
                      description={`Hệ thống bốc ngẫu nhiên ${modeFormState.pickCount} câu từ pool mỗi lượt. Pool nên có ≥ ${Math.ceil(modeFormState.pickCount * 1.5)} câu để fair play.`}
                    />
                  </Space>
                </div>
              </Space>
            );

            // Questions panel: filters + picker, fills available height with internal scroll
            const questionsPanel = (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  height: '100%',
                  minHeight: 0, // Critical: allow flex child to shrink below content size
                }}
              >
                <Typography.Text
                  strong
                  style={{ fontSize: 13, color: '#475569', marginBottom: 8, display: 'block' }}
                >
                  {pickedMode === 'STATIC' ? 'Câu hỏi trong phần' : 'Pool câu candidate'}
                </Typography.Text>
                <div style={{ flex: '0 0 auto' }}>{questionPickerFiltersRow}</div>
                <div style={{ flex: '1 1 auto', minHeight: 0, display: 'flex', marginTop: 8 }}>
                  <QuestionPickerList
                    selectedIds={modeFormState.questionIds}
                    onChange={(next) => setModeFormState((s) => ({ ...s, questionIds: next }))}
                    filters={{
                      categoryId: qPickerCategoryId,
                      topicId: qPickerTopic,
                      type: qPickerType,
                      difficulty: qPickerDifficulty,
                      levelId: qPickerLevelId,
                    }}
                    // Hide questions used in OTHER sections of this exam (but keep
                    // those used in THIS section so user can review/edit them).
                    excludeIds={Array.from(usedQuestionIdsInExam).filter(
                      (id) => !modeFormState.questionIds.includes(id),
                    )}
                    topicLabelById={topicLabelById}
                    pickCount={pickedMode === 'RANDOM_CURATED' ? modeFormState.pickCount : undefined}
                    placeholder={
                      pickedMode === 'RANDOM_CURATED'
                        ? 'Chọn câu candidate vào pool…'
                        : 'Tìm và thêm câu hỏi…'
                    }
                    fillHeight
                  />
                </div>
              </div>
            );

            // ── RANDOM_SUBJECT: single column (no question picker) ──
            // Identity (title/code/instruction) + config grouped vertically.
            if (pickedMode === 'RANDOM_SUBJECT') {
              return (
                <>
                  {headerWarning}
                  <div style={{ flex: '1 1 auto', overflow: 'auto', paddingTop: 4 }}>
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                      <div>
                        <Typography.Text
                          strong
                          style={{
                            fontSize: 11,
                            color: '#94a3b8',
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            display: 'block',
                            marginBottom: 8,
                          }}
                        >
                          Thông tin phần thi
                        </Typography.Text>
                        {identityFields}
                      </div>
                      <Divider style={{ margin: 0 }} />
                      <div>
                        <Typography.Text
                          strong
                          style={{
                            fontSize: 11,
                            color: '#94a3b8',
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            display: 'block',
                            marginBottom: 8,
                          }}
                        >
                          Cấu hình random
                        </Typography.Text>
                        <Space direction="vertical" size={12} style={{ width: '100%' }}>
                          <div>
                            <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                              Môn học (random)
                            </Typography.Text>
                            <Select
                              showSearch
                              optionFilterProp="label"
                              placeholder="Chọn môn học"
                              style={{ width: '100%', marginTop: 4 }}
                              value={modeFormState.randomSubjectId ?? undefined}
                              onChange={(v) =>
                                setModeFormState((s) => ({
                                  ...s,
                                  randomSubjectId: (v as string) || null,
                                }))
                              }
                              options={topicSelectOptions(topics, true)}
                            />
                          </div>
                          <Row gutter={[12, 0]}>
                            <Col xs={24} md={8}>
                              <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                                Loại câu (lọc, tuỳ chọn)
                              </Typography.Text>
                              <Select
                                allowClear
                                placeholder="Tất cả loại câu"
                                style={{ width: '100%', marginTop: 4 }}
                                value={modeFormState.randomType ?? undefined}
                                onChange={(v) =>
                                  setModeFormState((s) => ({
                                    ...s,
                                    randomType: (v as string) || null,
                                  }))
                                }
                                options={questionTypeSelectOptions}
                              />
                            </Col>
                            <Col xs={24} md={8}>
                              <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                                Level (lọc, tuỳ chọn)
                              </Typography.Text>
                              <Select
                                allowClear
                                showSearch
                                optionFilterProp="label"
                                placeholder="Tất cả Level"
                                style={{ width: '100%', marginTop: 4 }}
                                value={modeFormState.randomLevelId ?? undefined}
                                onChange={(v) =>
                                  setModeFormState((s) => ({
                                    ...s,
                                    randomLevelId: (v as string) || null,
                                  }))
                                }
                                options={levels.map((l) => ({ value: l.id, label: `${l.code} — ${l.name}` }))}
                              />
                            </Col>
                            <Col xs={24} md={8}>
                              <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                                Số câu
                              </Typography.Text>
                              <InputNumber
                                min={1}
                                max={1000}
                                style={{ width: '100%', marginTop: 4 }}
                                value={modeFormState.randomCount}
                                onChange={(v) => {
                                  const next = Math.max(1, Math.floor(Number(v) || 1));
                                  setModeFormState((s) => {
                                    const mix = s.difficultyMix
                                      ? defaultDifficultyMix(next)
                                      : null;
                                    return { ...s, randomCount: next, difficultyMix: mix };
                                  });
                                }}
                              />
                            </Col>
                          </Row>
                          <DifficultyMixInput
                            total={modeFormState.randomCount}
                            value={modeFormState.difficultyMix}
                            onChange={(next) =>
                              setModeFormState((s) => ({ ...s, difficultyMix: next }))
                            }
                          />
                          <Alert
                            type="info"
                            showIcon
                            message="Học viên A và B có thể thi câu khác nhau (đó là mục đích của random)."
                          />
                        </Space>
                      </div>
                    </Space>
                  </div>
                </>
              );
            }

            // ── RANDOM_CHAPTER: chọn 1 chương cụ thể trong môn → bốc N câu ──
            if (pickedMode === 'RANDOM_CHAPTER') {
              return (
                <>
                  {headerWarning}
                  <div style={{ flex: '1 1 auto', overflow: 'auto', paddingTop: 4 }}>
                    <Space direction="vertical" size={16} style={{ width: '100%' }}>
                      <div>
                        <Typography.Text
                          strong
                          style={{
                            fontSize: 11,
                            color: '#94a3b8',
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            display: 'block',
                            marginBottom: 8,
                          }}
                        >
                          Thông tin phần thi
                        </Typography.Text>
                        {identityFields}
                      </div>
                      <Divider style={{ margin: 0 }} />
                      <div>
                        <Typography.Text
                          strong
                          style={{
                            fontSize: 11,
                            color: '#94a3b8',
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                            display: 'block',
                            marginBottom: 8,
                          }}
                        >
                          Cấu hình random theo chương
                        </Typography.Text>
                        <Space direction="vertical" size={12} style={{ width: '100%' }}>
                          <Row gutter={[12, 0]}>
                            <Col xs={24} md={12}>
                              <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                                Môn học
                              </Typography.Text>
                              <Select
                                showSearch
                                optionFilterProp="label"
                                placeholder="Chọn môn học"
                                style={{ width: '100%', marginTop: 4 }}
                                value={modeFormState.randomSubjectId ?? undefined}
                                onChange={(v) => {
                                  setModeFormState((s) => ({
                                    ...s,
                                    randomSubjectId: (v as string) || null,
                                    randomChapterId: null, // reset chapter when subject changes
                                  }));
                                }}
                                options={topicSelectOptions(topics, true)}
                              />
                            </Col>
                            <Col xs={24} md={12}>
                              <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                                Chương
                              </Typography.Text>
                              <Select
                                showSearch
                                optionFilterProp="label"
                                placeholder={
                                  modeFormState.randomSubjectId
                                    ? randomChapterOptions.length
                                      ? 'Chọn chương'
                                      : 'Đang tải...'
                                    : 'Chọn môn học trước'
                                }
                                style={{ width: '100%', marginTop: 4 }}
                                value={modeFormState.randomChapterId ?? undefined}
                                onChange={(v) =>
                                  setModeFormState((s) => ({
                                    ...s,
                                    randomChapterId: (v as string) || null,
                                  }))
                                }
                                disabled={!modeFormState.randomSubjectId}
                                options={randomChapterOptions}
                              />
                            </Col>
                          </Row>
                          <Row gutter={[12, 0]}>
                            <Col xs={24} md={8}>
                              <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                                Loại câu (lọc, tuỳ chọn)
                              </Typography.Text>
                              <Select
                                allowClear
                                placeholder="Tất cả loại câu"
                                style={{ width: '100%', marginTop: 4 }}
                                value={modeFormState.randomType ?? undefined}
                                onChange={(v) =>
                                  setModeFormState((s) => ({
                                    ...s,
                                    randomType: (v as string) || null,
                                  }))
                                }
                                options={questionTypeSelectOptions}
                              />
                            </Col>
                            <Col xs={24} md={8}>
                              <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                                Level (lọc, tuỳ chọn)
                              </Typography.Text>
                              <Select
                                allowClear
                                showSearch
                                optionFilterProp="label"
                                placeholder="Tất cả Level"
                                style={{ width: '100%', marginTop: 4 }}
                                value={modeFormState.randomLevelId ?? undefined}
                                onChange={(v) =>
                                  setModeFormState((s) => ({
                                    ...s,
                                    randomLevelId: (v as string) || null,
                                  }))
                                }
                                options={levels.map((l) => ({ value: l.id, label: `${l.code} — ${l.name}` }))}
                              />
                            </Col>
                            <Col xs={24} md={8}>
                              <Typography.Text style={{ fontSize: 13, fontWeight: 500 }}>
                                Số câu
                              </Typography.Text>
                              <InputNumber
                                min={1}
                                max={1000}
                                style={{ width: '100%', marginTop: 4 }}
                                value={modeFormState.randomCount}
                                onChange={(v) => {
                                  const next = Math.max(1, Math.floor(Number(v) || 1));
                                  setModeFormState((s) => {
                                    const mix = s.difficultyMix ? defaultDifficultyMix(next) : null;
                                    return { ...s, randomCount: next, difficultyMix: mix };
                                  });
                                }}
                              />
                            </Col>
                          </Row>
                          <DifficultyMixInput
                            total={modeFormState.randomCount}
                            value={modeFormState.difficultyMix}
                            onChange={(next) =>
                              setModeFormState((s) => ({ ...s, difficultyMix: next }))
                            }
                          />
                          <Alert
                            type="info"
                            showIcon
                            message="Bốc câu chỉ trong 1 chương — phù hợp kiểm tra theo chuyên đề."
                          />
                        </Space>
                      </div>
                    </Space>
                  </div>
                </>
              );
            }

            // ── STATIC + RANDOM_CURATED: 2-column layout (config | questions) ──
            return (
              <>
                {headerWarning}
                {hasQuestionPicker ? (
                  <Row
                    gutter={[20, 12]}
                    style={{ flex: '1 1 auto', minHeight: 0, marginBottom: 0 }}
                    wrap
                  >
                    {/* LEFT: Config — fixed width on desktop, fills height with own scroll */}
                    <Col
                      xs={24}
                      md={9}
                      style={{
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        minHeight: 0,
                      }}
                    >
                      <div
                        style={{
                          flex: '1 1 auto',
                          overflowY: 'auto',
                          overflowX: 'hidden',
                          paddingRight: 8,
                          minHeight: 0,
                        }}
                      >
                        {pickedMode === 'STATIC' ? staticConfigColumn : curatedConfigColumn}
                      </div>
                    </Col>
                    {/* Vertical divider — only on md+ to separate columns */}
                    <Col
                      xs={0}
                      md={0}
                      style={{
                        borderLeft: '1px solid #f0f0f0',
                        margin: '0 -10px',
                        padding: 0,
                      }}
                    />
                    {/* RIGHT: Questions — fills remaining width, internal scroll for list only */}
                    <Col
                      xs={24}
                      md={15}
                      style={{
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        minHeight: 0,
                        borderLeft: undefined, // Use box-shadow instead for clean look
                      }}
                    >
                      <div
                        style={{
                          flex: '1 1 auto',
                          minHeight: 0,
                          display: 'flex',
                          flexDirection: 'column',
                        }}
                      >
                        {questionsPanel}
                      </div>
                    </Col>
                  </Row>
                ) : null}
              </>
            );
          })()
        )}
      </Modal>

      {/* Phase X — Legacy pool-group / pool-member / pool-slot modals removed. */}
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// PD-2: PrintExamTab — config + preview + download PDF
// ────────────────────────────────────────────────────────────────────────────

function PrintExamTab({ examId }: { examId: string }) {
  const [variant, setVariant] = useState<'student' | 'teacher'>('student');
  const [paperSize, setPaperSize] = useState<'A4' | 'A5'>('A4');
  const [fontSize, setFontSize] = useState<number>(12);
  const [shuffleQ, setShuffleQ] = useState(false);
  const [shuffleA, setShuffleA] = useState(false);
  const [headerText, setHeaderText] = useState('');
  const [watermark, setWatermark] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const buildQuery = () => {
    const p = new URLSearchParams();
    p.set('variant', variant);
    p.set('paperSize', paperSize);
    p.set('fontSize', String(fontSize));
    if (shuffleQ) p.set('shuffleQ', '1');
    if (shuffleA) p.set('shuffleA', '1');
    if (headerText.trim()) p.set('headerText', headerText.trim());
    if (watermark.trim()) p.set('watermark', watermark.trim());
    return p.toString();
  };

  const fetchPdf = async (): Promise<Blob | null> => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    const url = `/api/reports/exams/${examId}/print.pdf?${buildQuery()}`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res.blob();
  };

  const generatePreview = async () => {
    setGenerating(true);
    try {
      const blob = await fetchPdf();
      if (!blob) return;
      // Revoke URL cũ tránh memory leak
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (e) {
      // eslint-disable-next-line no-alert
      alert(e instanceof Error ? e.message : 'Không tạo được preview');
    } finally {
      setGenerating(false);
    }
  };

  const downloadPdf = async () => {
    setDownloading(true);
    try {
      const blob = await fetchPdf();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `de-thi-${examId.slice(0, 8)}-${variant === 'teacher' ? 'gv' : 'hs'}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      // eslint-disable-next-line no-alert
      alert(e instanceof Error ? e.message : 'Tải PDF thất bại');
    } finally {
      setDownloading(false);
    }
  };

  // Cleanup preview URL khi unmount
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Card
      variant="borderless"
      style={{
        borderRadius: 18,
        background: 'linear-gradient(180deg, rgba(29,143,207,0.06), rgba(255,255,255,1))',
        border: '1px solid rgba(29,143,207,0.10)',
      }}
      styles={{ body: { padding: 14 } }}
    >
      <Row gutter={[16, 16]}>
        {/* Config column */}
        <Col xs={24} lg={10}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Cấu hình in đề
          </Typography.Title>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Chỉnh các tuỳ chọn rồi bấm <em>Xem trước</em> để render PDF.
          </Typography.Text>

          <div style={{ marginTop: 16 }}>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Bản in
            </Typography.Text>
            <Space direction="vertical" style={{ width: '100%' }}>
              <Button
                block
                type={variant === 'student' ? 'primary' : 'default'}
                onClick={() => setVariant('student')}
              >
                Bản học sinh (không đáp án)
              </Button>
              <Button
                block
                danger={variant === 'teacher'}
                type={variant === 'teacher' ? 'primary' : 'default'}
                onClick={() => setVariant('teacher')}
              >
                Bản giáo viên (kèm đáp án + giải thích)
              </Button>
            </Space>
          </div>

          <div style={{ marginTop: 16 }}>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Khổ giấy
            </Typography.Text>
            <Space>
              <Button
                type={paperSize === 'A4' ? 'primary' : 'default'}
                onClick={() => setPaperSize('A4')}
              >
                A4
              </Button>
              <Button
                type={paperSize === 'A5' ? 'primary' : 'default'}
                onClick={() => setPaperSize('A5')}
              >
                A5
              </Button>
            </Space>
          </div>

          <div style={{ marginTop: 16 }}>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Cỡ chữ: {fontSize}pt
            </Typography.Text>
            <input
              type="range"
              min={9}
              max={16}
              step={1}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <Space direction="vertical" style={{ width: '100%' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={shuffleQ}
                  onChange={(e) => setShuffleQ(e.target.checked)}
                />
                <span>Xáo trộn thứ tự câu hỏi (mỗi lần in 1 thứ tự khác)</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={shuffleA}
                  onChange={(e) => setShuffleA(e.target.checked)}
                />
                <span>Xáo trộn đáp án A/B/C/D (chống copy bài)</span>
              </label>
            </Space>
          </div>

          <div style={{ marginTop: 16 }}>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Header tuỳ chỉnh (tuỳ chọn)
            </Typography.Text>
            <Input
              placeholder="Vd: TRƯỜNG ABC - NĂM HỌC 2025-2026"
              value={headerText}
              onChange={(e) => setHeaderText(e.target.value)}
              maxLength={120}
            />
          </div>

          <div style={{ marginTop: 12 }}>
            <Typography.Text strong style={{ display: 'block', marginBottom: 6 }}>
              Watermark (tuỳ chọn)
            </Typography.Text>
            <Input
              placeholder='Vd: "BẢN MẪU" — chữ chìm xéo qua trang'
              value={watermark}
              onChange={(e) => setWatermark(e.target.value)}
              maxLength={40}
            />
          </div>

          <Space style={{ marginTop: 20 }}>
            <Button type="primary" loading={generating} onClick={generatePreview}>
              Xem trước
            </Button>
            <Button icon={<PrinterOutlined />} loading={downloading} onClick={downloadPdf}>
              Tải PDF
            </Button>
          </Space>
        </Col>

        {/* Preview column */}
        <Col xs={24} lg={14}>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Xem trước PDF
          </Typography.Title>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Preview iframe — dùng nút <em>In</em> của trình duyệt (Ctrl+P) trực tiếp trên file PDF nếu cần in.
          </Typography.Text>
          <div
            style={{
              marginTop: 12,
              minHeight: 520,
              border: '1px solid #d1d5db',
              borderRadius: 8,
              background: '#f3f4f6',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {previewUrl ? (
              <iframe
                title="Xem trước đề thi"
                src={previewUrl}
                style={{ width: '100%', height: 600, border: 'none' }}
              />
            ) : (
              <Typography.Text type="secondary" style={{ padding: 32 }}>
                Bấm <strong>Xem trước</strong> để render PDF với cấu hình hiện tại.
              </Typography.Text>
            )}
          </div>
        </Col>
      </Row>
    </Card>
  );
}
