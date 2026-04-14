'use client';

import {
  ArrowLeftOutlined,
  AppstoreOutlined,
  CalendarOutlined,
  DeleteOutlined,
  FileTextOutlined,
  NumberOutlined,
  PlusOutlined,
  RocketOutlined,
  TeamOutlined,
  FormOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import {
  Button,
  Card,
  Col,
  Collapse,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn, createSttColumnStatic } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import { attemptStatusLabel, examStatusLabel, examStatusSelectOptions } from '@/lib/dashboard-labels';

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

type ExamQuestionSlot = NonNullable<ExamDetail['examQuestions']>[number];
type AttemptRow = {
  id: string;
  status: string;
  user: { fullName: string };
  startTime: string;
  departmentAtAttempt?: Dept | null;
};

type QuestionDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
const MATRIX_DIFFICULTIES = new Set<QuestionDifficulty>(['EASY', 'MEDIUM', 'HARD']);

type QOpt = { id: string; content: string; type: string; topicId: string; difficulty?: string };
type TopicOpt = { id: string; name: string; category?: { name: string } };
type MatrixRow = { topicId: string; count: number; points: number; difficulty?: QuestionDifficulty };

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
  const [exam, setExam] = useState<ExamDetail | null>(null);
  const [questions, setQuestions] = useState<QOpt[]>([]);
  const [topics, setTopics] = useState<TopicOpt[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingDynamic, setSavingDynamic] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [dynamicEnabled, setDynamicEnabled] = useState(false);
  const [dynamicDirty, setDynamicDirty] = useState(false);
  const [matrixRows, setMatrixRows] = useState<MatrixRow[]>([]);
  const [secOpen, setSecOpen] = useState(false);
  const [slotOpen, setSlotOpen] = useState(false);
  const [secForm] = Form.useForm<{ orderIndex: number; code: string; title: string; instruction?: string }>();
  const [slotForm] = Form.useForm<{ sectionId: string; orderIndex: number; points: number; questionId: string }>();
  const [groupForm] = Form.useForm<{ code: string; pickCount: number }>();
  const [memberForm] = Form.useForm<{ questionId: string }>();
  const [poolSlotForm] = Form.useForm<{ sectionId: string; orderIndex: number; points: number; groupId: string }>();
  const [basicForm] = Form.useForm<{ title: string; instruction?: string | null; displayMode: string }>();
  const [settingsForm] = Form.useForm<{
    departmentIds?: string[];
    maxAttemptsPerUser?: number | null;
    availability?: [Dayjs, Dayjs] | null;
  }>();
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingBasic, setSavingBasic] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [poolSectionId, setPoolSectionId] = useState<string | null>(null);
  const [memberOpen, setMemberOpen] = useState(false);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [poolSlotOpen, setPoolSlotOpen] = useState(false);
  const [slotTablePg, setSlotTablePg] = useState({ current: 1, pageSize: 15 });
  const [attemptsTablePg, setAttemptsTablePg] = useState({ current: 1, pageSize: 8 });
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['exams:write']);
  const canPublish = hasPerms(['exams:publish']);
  const canDelete = hasPerms(['exams:delete']);

  const editLocked = Boolean(exam?.status === 'PUBLISHED');

  const topicLabelById = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of topics) {
      m.set(t.id, t.category?.name ? `${t.category.name} / ${t.name}` : t.name);
    }
    return m;
  }, [topics]);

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

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [e, q, att] = await Promise.all([
        apiFetch<ExamDetail>(`/exams/${id}`),
        apiFetch<QOpt[]>('/questions'),
        apiFetch<AttemptRow[]>(`/exams/${id}/attempts`),
      ]);
      setExam(e);
      setQuestions(q);
      setAttempts(att);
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
  }, [id, dynamicDirty]);

  const loadTopics = useCallback(async () => {
    try {
      const t = await apiFetch<TopicOpt[]>('/topics');
      setTopics(t);
    } catch {
      setTopics([]);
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
    loadDepartments();
  }, [load, loadTopics, loadDepartments]);

  useEffect(() => {
    if (!exam) return;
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
    });
  }, [exam, settingsForm, basicForm]);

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
      await apiFetch(`/exams/${id}/sections`, {
        method: 'POST',
        body: JSON.stringify(v),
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

  const addSlot = async () => {
    if (editLocked) return message.warning('Đề đã xuất bản — hãy đổi trạng thái khác để chỉnh sửa.');
    try {
      const v = await slotForm.validateFields();
      await apiFetch(`/exams/${id}/exam-questions`, {
        method: 'POST',
        body: JSON.stringify({
          sectionId: v.sectionId,
          orderIndex: v.orderIndex,
          points: v.points,
          questionId: v.questionId,
        }),
      });
      message.success('Đã thêm câu vào đề');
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
      await apiFetch(`/exams/sections/${poolSectionId}/groups`, {
        method: 'POST',
        body: JSON.stringify(v),
      });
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
      await apiFetch(`/exams/groups/${activeGroupId}/members`, {
        method: 'POST',
        body: JSON.stringify(v),
      });
      message.success('Đã thêm câu vào pool');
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
      await apiFetch(`/exams/${id}/exam-questions`, {
        method: 'POST',
        body: JSON.stringify({
          sectionId: v.sectionId,
          orderIndex: v.orderIndex,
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
    Modal.confirm({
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
          message.error(e instanceof Error ? e.message : 'Không xóa được');
        }
      },
    });
  };

  const removePoolGroupById = (groupId: string) => {
    if (editLocked) return;
    Modal.confirm({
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
          message.error(e instanceof Error ? e.message : 'Không xóa được');
        }
      },
    });
  };

  const labelDisplayMode = (m: string) =>
    m === 'ONE_BY_ONE' ? 'Từng câu' : m === 'ALL_IN_ONE' ? 'Tất cả trên một trang' : m;

  if (!exam && !loading) {
    return (
      <Typography.Text type="danger">Không tìm thấy đề — <Link href="/dashboard/exams">Quay lại</Link></Typography.Text>
    );
  }

  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => router.push('/dashboard/exams')}>
          Danh sách
        </Button>
        {exam && (
          <>
            <Tag color={exam.status === 'PUBLISHED' ? 'green' : exam.status === 'DRAFT' ? 'default' : 'orange'}>
              {examStatusLabel(exam.status)}
            </Tag>
            <Typography.Title level={4} style={{ margin: 0 }}>
              {exam.title}
            </Typography.Title>
          </>
        )}
      </Space>

      {exam && (
        <Tabs
          defaultActiveKey="config"
          style={{ marginBottom: 16 }}
          items={[
            {
              key: 'config',
              label: 'Cấu hình',
              children: (
                <>
                  <Space wrap style={{ marginBottom: 16 }}>
        <Tooltip
          title={
            dynamicEnabled
              ? 'Đề động dùng một phần thi do hệ thống tạo (AUTO). Không thêm phần thủ công.'
              : undefined
          }
        >
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setSecOpen(true)}
            disabled={!canWrite || editLocked || dynamicEnabled}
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
        <Button
          icon={<RocketOutlined />}
          onClick={publish}
          disabled={!canPublish || exam?.status === 'PUBLISHED' || savingStatus}
        >
          Xuất bản
        </Button>
      </Space>

      {exam && (
        <Card title="Cấu hình đề động (matrix)" style={{ marginBottom: 24 }} size="small">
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
                          title: 'Chủ đề',
                          dataIndex: 'topicId',
                          width: 180,
                          ellipsis: true,
                          render: (topicId: string, _r: MatrixRow, idx: number) => (
                            <Select
                              size="small"
                              style={{ width: '100%', minWidth: 0 }}
                              showSearch
                              optionFilterProp="label"
                              value={topicId}
                              disabled={editLocked}
                              onChange={(v) =>
                                setMatrixRows((prev) => prev.map((x, i) => (i === idx ? { ...x, topicId: v } : x)))
                              }
                              options={topics.map((t) => ({
                                value: t.id,
                                label: t.category?.name ? `${t.category.name} / ${t.name}` : t.name,
                              }))}
                            />
                          ),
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
                              <Button
                                size="small"
                                disabled={editLocked}
                                onClick={() =>
                                  setMatrixRows((prev) => {
                                    const cur = prev[idx];
                                    if (!cur) return prev;
                                    const copy = { ...cur };
                                    return [...prev.slice(0, idx + 1), copy, ...prev.slice(idx + 1)];
                                  })
                                }
                              >
                                Nhân bản
                              </Button>
                              <Button
                                danger
                                size="small"
                                disabled={editLocked}
                                onClick={() => setMatrixRows((prev) => prev.filter((_, i) => i !== idx))}
                              >
                                Xóa
                              </Button>
                            </Space>
                          ),
                        },
                      ]}
                    />

                    <Space wrap>
                      <Button
                        disabled={editLocked}
                        onClick={() =>
                          setMatrixRows((prev) => [
                            ...prev,
                            { topicId: topics[0]?.id || '', count: 1, points: 1 },
                          ])
                        }
                      >
                        Thêm dòng
                      </Button>
                    </Space>

                    <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
                      Ghi chú: Cùng một chủ đề có thể thêm nhiều dòng (khác độ khó và/hoặc điểm/câu). Khi bắt đầu làm, hệ thống{' '}
                      <strong>không lặp lại câu</strong> giữa các dòng. &quot;Có sẵn / Còn lại&quot; tính theo từng ô (chủ đề + độ khó
                      nếu chọn); &quot;Tất cả&quot; dùng mọi câu thuộc chủ đề.
                    </Typography.Paragraph>

                    <Space wrap style={{ justifyContent: 'flex-end', width: '100%' }}>
                      <Button type="primary" onClick={saveDynamicConfig} loading={savingDynamic}>
                        Lưu cấu hình
                      </Button>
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
          style={{ marginBottom: 24 }}
          items={[
            {
              key: 'sections',
              label: (
                <>
                  <UnorderedListOutlined /> Phần thi ({exam.sections.length})
                </>
              ),
              children: (
                <Table
                  size="small"
                  rowKey="id"
                  pagination={false}
                  dataSource={[...exam.sections].sort((a, b) => a.orderIndex - b.orderIndex)}
                  columns={[
                    createSttColumnStatic<ExamSection>(),
                    { title: 'TT', dataIndex: 'orderIndex', width: 60 },
                    { title: 'Mã', dataIndex: 'code' },
                    { title: 'Tên', dataIndex: 'title' },
                    {
                      title: '',
                      width: 90,
                      render: (_: unknown, r: ExamSection) => (
                        <Button
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          disabled={!canDelete || editLocked}
                          onClick={() => removeExamSection(r.id)}
                        >
                          Xóa
                        </Button>
                      ),
                    },
                  ]}
                />
              ),
            },
          ]}
        />
      )}

      {!dynamicEnabled && exam && (
        <Card title="Pool câu theo phần" style={{ marginBottom: 24 }} size="small">
          <Typography.Paragraph type="secondary">
            Tạo nhóm pool trong từng phần, thêm câu vào nhóm, rồi thêm «slot pool» vào đề để mỗi lượt thi random đúng số
            câu.
          </Typography.Paragraph>
          {(exam.sections || []).map((sec) => (
            <div key={sec.id} style={{ marginBottom: 16 }}>
              <Space wrap style={{ marginBottom: 8 }}>
                <Typography.Text strong>
                  {sec.code} — {sec.title}
                </Typography.Text>
                <Button
                  size="small"
                  type="primary"
                  disabled={!canWrite || editLocked}
                  onClick={() => {
                    setPoolSectionId(sec.id);
                    setGroupOpen(true);
                  }}
                >
                  Tạo pool mới
                </Button>
              </Space>
              <Table
                size="small"
                rowKey="id"
                pagination={false}
                dataSource={sec.examQuestionGroups || []}
                columns={[
                  createSttColumnStatic<PoolGroup>(),
                  { title: 'Mã pool', dataIndex: 'code' },
                  { title: 'Lấy', dataIndex: 'pickCount', width: 70 },
                  {
                    title: 'Câu trong pool',
                    render: (_, g: PoolGroup) => (
                      <ul style={{ margin: 0, paddingLeft: 16 }}>
                        {(g.members || []).map((m) => (
                          <li key={m.question.id}>
                            {questionTypeLabel(m.question.type)}: {m.question.content.slice(0, 50)}…{' '}
                            <Button type="link" size="small" danger onClick={() => removePoolMember(g.id, m.question.id)}>
                              Gỡ
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ),
                  },
                  {
                    title: '',
                    width: 220,
                    render: (_, g: PoolGroup) => (
                      <Space wrap>
                        <Button
                          size="small"
                          disabled={!canWrite || editLocked}
                          onClick={() => {
                            setActiveGroupId(g.id);
                            setMemberOpen(true);
                          }}
                        >
                          Thêm câu
                        </Button>
                        <Button
                          size="small"
                          danger
                          icon={<DeleteOutlined />}
                          disabled={!canDelete || editLocked}
                          onClick={() => removePoolGroupById(g.id)}
                        >
                          Xóa pool
                        </Button>
                      </Space>
                    ),
                  },
                ]}
              />
            </div>
          ))}
        </Card>
      )}

      {!dynamicEnabled && (
        <Card title="Slot câu trong đề" loading={loading}>
          <Table
            rowKey="id"
            loading={loading}
            dataSource={exam?.examQuestions || []}
            pagination={bindAntTablePagination(slotTablePg, setSlotTablePg, {
              showSizeChanger: true,
              pageSizeOptions: ['10', '15', '30'],
              showTotal: (total) => `${total} slot`,
            })}
            columns={[
              createSttColumn<ExamQuestionSlot>(slotTablePg),
              { title: 'Phần', render: (_, r) => r.section?.code },
              { title: 'TT', dataIndex: 'orderIndex', width: 60 },
              {
                title: 'Câu / Pool',
                render: (_, r) =>
                  r.question ? (
                    <span>{r.question.content.slice(0, 80)}…</span>
                  ) : r.group ? (
                    <Tag>Pool {r.group.code} (lấy {r.group.pickCount})</Tag>
                  ) : (
                    '—'
                  ),
              },
              { title: 'Điểm', dataIndex: 'points', width: 80 },
              {
                title: '',
                width: 90,
                render: (_, r) => (
                  <Button size="small" danger disabled={!canDelete || editLocked} onClick={() => removeSlot(r.id)}>
                    Xóa
                  </Button>
                ),
              },
            ]}
          />
        </Card>
      )}
                </>
              ),
            },
            {
              key: 'info',
              label: 'Thông tin',
              children: (
                <Card size="small" bordered={false} styles={{ body: { paddingTop: 8 } }}>
                  {canWrite ? (
                    <Form form={basicForm} layout="vertical" requiredMark="optional" colon={false}>
                      <Row gutter={[16, 0]}>
                        <Col xs={24} lg={14}>
                          <Form.Item
                            name="title"
                            label={
                              <Space size={6}>
                                <FormOutlined />
                                Tiêu đề
                              </Space>
                            }
                            rules={[{ required: true, message: 'Nhập tiêu đề' }]}
                          >
                            <Input
                              prefix={<FormOutlined />}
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
                                <AppstoreOutlined />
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
                                <FileTextOutlined />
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
                      <Button type="primary" onClick={saveExamBasic} loading={savingBasic} disabled={editLocked}>
                        Lưu thông tin đề
                      </Button>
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
              ),
            },
            {
              key: 'scope',
              label: 'Phạm vi đơn vị & lượt thi',
              children: (
                <Card size="small" bordered={false} styles={{ body: { paddingTop: 8 } }}>
                  {canWrite ? (
                    <Form form={settingsForm} layout="vertical" requiredMark="optional" colon={false}>
                      <Form.Item
                        name="departmentIds"
                        label={
                          <Space size={6}>
                            <TeamOutlined />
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
                      <Space style={{ display: 'flex' }} size={12} align="start" wrap>
                        <Form.Item
                          name="maxAttemptsPerUser"
                          label={
                            <Space size={6}>
                              <NumberOutlined />
                              Tối đa lượt / user
                            </Space>
                          }
                          style={{ flex: 1, minWidth: 180 }}
                        >
                          <InputNumber min={1} placeholder="Không giới hạn" style={{ width: '100%' }} />
                        </Form.Item>
                      </Space>
                      <Form.Item
                        name="availability"
                        label={
                          <Space size={6}>
                            <CalendarOutlined />
                            Cửa sổ mở đề (bắt đầu — kết thúc)
                          </Space>
                        }
                      >
                        <DatePicker.RangePicker showTime style={{ width: '100%' }} format="DD/MM/YYYY HH:mm" />
                      </Form.Item>
                      <Button type="primary" onClick={saveExamAccessSettings} loading={savingSettings}>
                        Lưu cài đặt
                      </Button>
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
              label: 'Lượt thi gần đây',
              children: (
                <Card bordered={false} loading={loading} styles={{ body: { paddingTop: 8 } }}>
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
                        render: (s: string) => <Tag>{attemptStatusLabel(s)}</Tag>,
                      },
                      { title: 'Bắt đầu', dataIndex: 'startTime' },
                    ]}
                  />
                </Card>
              ),
            },
          ]}
        />
      )}

      <Modal
        title="Thêm phần thi"
        open={secOpen}
        onCancel={() => setSecOpen(false)}
        onOk={addSection}
        okText="Thêm"
        okButtonProps={{ disabled: editLocked }}
        destroyOnClose
      >
        <Form form={secForm} layout="vertical" initialValues={{ orderIndex: 0 }}>
          <Form.Item name="orderIndex" label="Thứ tự" rules={[{ required: true }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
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
                <FileTextOutlined />
                Hướng dẫn
              </Space>
            }
          >
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Tạo pool trong phần"
        open={groupOpen}
        onCancel={() => setGroupOpen(false)}
        onOk={addPoolGroup}
        okText="Tạo"
        okButtonProps={{ disabled: editLocked }}
        destroyOnClose
      >
        <Form form={groupForm} layout="vertical" initialValues={{ pickCount: 1 }}>
          <Form.Item name="code" label="Mã pool" rules={[{ required: true }]}>
            <Input placeholder="VD: P01" />
          </Form.Item>
          <Form.Item name="pickCount" label="Số câu lấy random mỗi lượt" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="Thêm câu vào pool"
        open={memberOpen}
        onCancel={() => setMemberOpen(false)}
        onOk={addPoolMember}
        okText="Thêm"
        okButtonProps={{ disabled: editLocked }}
        destroyOnClose
      >
        <Form form={memberForm} layout="vertical">
          <Form.Item name="questionId" label="Câu hỏi" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              disabled={editLocked}
              options={questions.map((q) => ({
                value: q.id,
                label: `${questionTypeLabel(q.type)} — ${q.content.slice(0, 60)}…`,
              }))}
            />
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
        destroyOnClose
      >
        <Form form={poolSlotForm} layout="vertical" initialValues={{ orderIndex: 0, points: 1 }}>
          <Form.Item name="sectionId" label="Phần thi" rules={[{ required: true }]}>
            <Select
              options={(exam?.sections || []).map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.title}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="groupId" label="Pool" rules={[{ required: true }]}>
            <Select
              options={(exam?.sections || [])
                .flatMap((s) => (s.examQuestionGroups || []).map((g) => ({ ...g, sec: s.code })))
                .map((g) => ({
                  value: g.id,
                  label: `${g.sec} / ${g.code} (lấy ${g.pickCount})`,
                }))}
            />
          </Form.Item>
          <Form.Item name="orderIndex" label="Thứ tự trong phần" rules={[{ required: true }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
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
        destroyOnClose
      >
        <Form form={slotForm} layout="vertical" initialValues={{ orderIndex: 0, points: 1 }}>
          <Form.Item name="sectionId" label="Phần thi" rules={[{ required: true }]}>
            <Select
              options={(exam?.sections || []).map((s) => ({
                value: s.id,
                label: `${s.code} — ${s.title}`,
              }))}
            />
          </Form.Item>
          <Form.Item name="orderIndex" label="Thứ tự trong phần" rules={[{ required: true }]}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="points" label="Điểm" rules={[{ required: true }]}>
            <InputNumber min={0} step={0.25} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="questionId" label="Câu hỏi" rules={[{ required: true }]}>
            <Select
              showSearch
              optionFilterProp="label"
              options={questions.map((q) => ({
                value: q.id,
                label: `${questionTypeLabel(q.type)} — ${q.content.slice(0, 60)}…`,
              }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
