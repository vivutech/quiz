'use client';

/**
 * /dashboard/attempts — QUẢN LÝ LƯỢT THI TỔNG (lưới an toàn).
 *
 * Phủ MỌI tổ hợp (exam.type × status) để không lượt thi nào bị mồ côi khỏi CMS.
 * Các view chuyên biệt vẫn giữ: /dashboard/grading (chờ chấm thi thật),
 * /dashboard/practice-reviews (bài ôn luyện AI). Trang này bao phủ phía dưới +
 * cho phép thao tác: Hoàn tất (finalize) bài kẹt, Chấm tay, Xóa preview.
 *
 * Preset "Cần chú ý" = lọc nhanh các trạng thái chưa giải quyết gọn
 * (SUBMITTED / PENDING_GRADING / EXPIRED).
 */

import { EyeOutlined, WarningOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  DatePicker,
  Drawer,
  Popconfirm,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

type AttemptStatus =
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'PENDING_GRADING'
  | 'COMPLETED'
  | 'EXPIRED';
type ExamType = 'PRACTICE' | 'MOCK' | 'CONTEST' | 'USER_CUSTOM';

interface AttemptRow {
  attemptId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  examId: string;
  examTitle: string;
  examType: ExamType;
  status: AttemptStatus;
  totalScore: number | null;
  isPreview: boolean;
  startTime: string | null;
  endTime: string | null;
  gradedAt: string | null;
  gradedByName: string | null;
  hasTeacherGrade: boolean;
  totalDetails: number;
  gradedDetails: number;
  ungradedDetails: number;
  aiGradedCount: number;
  canFinalize: boolean;
}

interface ListResponse {
  items: AttemptRow[];
  total: number;
  page: number;
  pageSize: number;
}

const STATUS_META: Record<AttemptStatus, { label: string; color: string }> = {
  IN_PROGRESS: { label: 'Đang làm', color: 'processing' },
  SUBMITTED: { label: 'Đã nộp', color: 'cyan' },
  PENDING_GRADING: { label: 'Chờ chấm', color: 'gold' },
  COMPLETED: { label: 'Hoàn tất', color: 'green' },
  EXPIRED: { label: 'Hết giờ', color: 'red' },
};
const TYPE_META: Record<ExamType, { label: string; color: string }> = {
  PRACTICE: { label: 'Ôn luyện', color: 'blue' },
  MOCK: { label: 'Thi thử', color: 'purple' },
  CONTEST: { label: 'Cuộc thi', color: 'magenta' },
  USER_CUSTOM: { label: 'Tự tạo', color: 'geekblue' },
};
const ATTENTION_STATUSES: AttemptStatus[] = [
  'SUBMITTED',
  'PENDING_GRADING',
  'EXPIRED',
];

export default function AttemptsManagementPage() {
  const { message } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canRead = hasPerms(['grading:read']);
  const canWrite = hasPerms(['grading:write']);

  const [data, setData] = useState<ListResponse>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [loading, setLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<AttemptStatus[]>([]);
  const [typeFilter, setTypeFilter] = useState<ExamType[]>([]);
  const [preview, setPreview] = useState<'hide' | 'only' | 'all'>('hide');
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Detail drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Đọc query ?status=... khi vào từ dashboard drill-down
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const s = sp.get('status');
    if (s) {
      const valid = s.split(',').filter((x): x is AttemptStatus => x in STATUS_META);
      if (valid.length) setStatusFilter(valid);
    }
    const t = sp.get('type');
    if (t) {
      const valid = t.split(',').filter((x): x is ExamType => x in TYPE_META);
      if (valid.length) setTypeFilter(valid);
    }
  }, []);

  const load = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (statusFilter.length) params.set('status', statusFilter.join(','));
      if (typeFilter.length) params.set('type', typeFilter.join(','));
      params.set('preview', preview);
      if (search.trim()) params.set('search', search.trim());
      if (dateRange) {
        params.set('from', dateRange[0].startOf('day').toISOString());
        params.set('to', dateRange[1].endOf('day').toISOString());
      }
      const r = await apiFetch<ListResponse>(`/attempts?${params.toString()}`);
      setData(r);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải dữ liệu');
    } finally {
      setLoading(false);
    }
  }, [canRead, page, statusFilter, typeFilter, preview, search, dateRange, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const openDetail = async (attemptId: string) => {
    setDrawerOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      setDetail(await apiFetch<Record<string, unknown>>(`/attempts/${attemptId}`));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được chi tiết');
    } finally {
      setDetailLoading(false);
    }
  };

  const finalize = async (attemptId: string) => {
    try {
      await apiFetch(`/attempts/${attemptId}/finalize`, { method: 'POST' });
      message.success('Đã hoàn tất lượt thi');
      void load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không hoàn tất được');
    }
  };

  const deletePreview = async (attemptId: string) => {
    try {
      await apiFetch(`/attempts/${attemptId}`, { method: 'DELETE' });
      message.success('Đã xóa lượt preview');
      void load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không xóa được');
    }
  };

  const applyAttentionPreset = () => {
    setStatusFilter(ATTENTION_STATUSES);
    setTypeFilter([]);
    setPreview('hide');
    setSearch('');
    setDateRange(null);
    setPage(1);
  };

  const resetFilters = () => {
    setStatusFilter([]);
    setTypeFilter([]);
    setPreview('hide');
    setSearch('');
    setDateRange(null);
    setPage(1);
  };

  const columns: ColumnsType<AttemptRow> = [
    {
      title: 'Học viên',
      key: 'student',
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 500 }}>{r.studentName}</div>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            {r.studentEmail}
          </Typography.Text>
        </div>
      ),
    },
    {
      title: 'Đề thi',
      key: 'exam',
      render: (_, r) => (
        <div>
          <Space size={4} style={{ marginBottom: 2 }}>
            <Tag color={TYPE_META[r.examType]?.color}>{TYPE_META[r.examType]?.label ?? r.examType}</Tag>
            {r.isPreview && <Tag color="default">Preview</Tag>}
          </Space>
          <div style={{ fontSize: 13 }}>{r.examTitle}</div>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (s: AttemptStatus) => (
        <Tag color={STATUS_META[s]?.color}>{STATUS_META[s]?.label ?? s}</Tag>
      ),
    },
    {
      title: 'Điểm',
      dataIndex: 'totalScore',
      key: 'score',
      width: 80,
      align: 'center',
      render: (v: number | null) => (v != null ? <strong>{v}</strong> : '—'),
    },
    {
      title: 'Chấm',
      key: 'grading',
      width: 130,
      render: (_, r) => (
        <Space size={4} wrap>
          <Typography.Text style={{ fontSize: 12 }}>
            {r.gradedDetails}/{r.totalDetails} câu
          </Typography.Text>
          {r.aiGradedCount > 0 && <Tag color="purple" style={{ margin: 0 }}>AI {r.aiGradedCount}</Tag>}
          {r.hasTeacherGrade && <Tag color="green" style={{ margin: 0 }}>GV</Tag>}
        </Space>
      ),
    },
    {
      title: 'Thời gian',
      key: 'time',
      width: 140,
      render: (_, r) => {
        const t = r.endTime ?? r.startTime;
        return t ? (
          <Typography.Text style={{ fontSize: 12 }}>
            {dayjs(t).format('HH:mm DD/MM/YY')}
          </Typography.Text>
        ) : (
          '—'
        );
      },
    },
    {
      title: '',
      key: 'action',
      width: 230,
      render: (_, r) => (
        <Space size={4} wrap>
          <Button size="small" icon={<EyeOutlined />} onClick={() => openDetail(r.attemptId)}>
            Chi tiết
          </Button>
          {canWrite && r.canFinalize && (
            <Popconfirm
              title="Hoàn tất lượt thi?"
              description="Cộng điểm các câu đã chấm và chuyển sang Hoàn tất."
              onConfirm={() => finalize(r.attemptId)}
              okText="Hoàn tất"
              cancelText="Hủy"
            >
              <Button size="small" type="primary" ghost>
                Hoàn tất
              </Button>
            </Popconfirm>
          )}
          {canWrite &&
            r.ungradedDetails > 0 &&
            (r.status === 'PENDING_GRADING' || r.status === 'SUBMITTED') && (
              <Link href={`/dashboard/grading/${r.attemptId}`}>
                <Button size="small">Chấm tay</Button>
              </Link>
            )}
          {canWrite && r.isPreview && (
            <Popconfirm
              title="Xóa lượt preview?"
              description="Chỉ xóa bài thử của giáo viên. Không thể hoàn tác."
              onConfirm={() => deletePreview(r.attemptId)}
              okText="Xóa"
              okButtonProps={{ danger: true }}
              cancelText="Hủy"
            >
              <Button size="small" danger>
                Xóa
              </Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  const attentionActive = useMemo(
    () =>
      statusFilter.length === ATTENTION_STATUSES.length &&
      ATTENTION_STATUSES.every((s) => statusFilter.includes(s)),
    [statusFilter],
  );

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Typography.Title level={4} style={{ margin: 0 }}>
          Quản lý lượt thi
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 13 }}>
          Toàn bộ lượt làm bài — mọi loại đề, mọi trạng thái. Lọc, theo dõi và xử
          lý các lượt còn dang dở (chờ chấm, đã nộp, hết giờ, preview).
        </Typography.Paragraph>
      </Card>

      <Card>
        <Space wrap style={{ marginBottom: 16 }} size={10}>
          <Button
            type={attentionActive ? 'primary' : 'default'}
            danger={attentionActive}
            icon={<WarningOutlined />}
            onClick={applyAttentionPreset}
          >
            Cần chú ý
          </Button>
          <Select<AttemptStatus[]>
            mode="multiple"
            allowClear
            placeholder="Trạng thái"
            style={{ minWidth: 200 }}
            value={statusFilter}
            onChange={(v) => {
              setStatusFilter(v);
              setPage(1);
            }}
            options={Object.entries(STATUS_META).map(([k, m]) => ({ value: k, label: m.label }))}
          />
          <Select<ExamType[]>
            mode="multiple"
            allowClear
            placeholder="Loại đề"
            style={{ minWidth: 180 }}
            value={typeFilter}
            onChange={(v) => {
              setTypeFilter(v);
              setPage(1);
            }}
            options={Object.entries(TYPE_META).map(([k, m]) => ({ value: k, label: m.label }))}
          />
          <Select
            style={{ width: 150 }}
            value={preview}
            onChange={(v) => {
              setPreview(v);
              setPage(1);
            }}
            options={[
              { value: 'hide', label: 'Ẩn preview' },
              { value: 'only', label: 'Chỉ preview' },
              { value: 'all', label: 'Tất cả (kèm preview)' },
            ]}
          />
          <DatePicker.RangePicker
            value={dateRange}
            onChange={(v) => {
              setDateRange(v as [dayjs.Dayjs, dayjs.Dayjs] | null);
              setPage(1);
            }}
            format="DD/MM/YYYY"
          />
          <Select
            allowClear
            showSearch
            mode="tags"
            maxTagCount={1}
            value={search ? [search] : []}
            onChange={(v) => {
              setSearch(v[v.length - 1] ?? '');
              setPage(1);
            }}
            placeholder="Tìm học viên / đề"
            style={{ minWidth: 220 }}
            options={[]}
            notFoundContent={null}
          />
          <Button icon={<ReloadOutlined />} onClick={resetFilters}>
            Đặt lại
          </Button>
        </Space>

        <Table
          rowKey="attemptId"
          loading={loading}
          columns={columns}
          dataSource={data.items}
          pagination={{
            current: data.page,
            pageSize: data.pageSize,
            total: data.total,
            onChange: (p) => setPage(p),
            showTotal: (t) => `${t} lượt`,
          }}
          locale={{ emptyText: 'Không có lượt thi nào khớp bộ lọc' }}
          scroll={{ x: 900 }}
        />
      </Card>

      <Drawer
        title="Chi tiết lượt thi"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={720}
      >
        {detailLoading ? (
          <Typography.Text type="secondary">Đang tải…</Typography.Text>
        ) : detail ? (
          <AttemptDetailView detail={detail} />
        ) : null}
      </Drawer>
    </div>
  );
}

/** Render chi tiết: thông tin chung + từng câu (đáp án HS + điểm + nhận xét). */
function AttemptDetailView({ detail }: { detail: Record<string, unknown> }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = detail as any;
  const details: any[] = Array.isArray(d.attemptDetails) ? d.attemptDetails : [];
  const eaqs: Record<string, any> = {};
  for (const e of Array.isArray(d.examAttemptQuestions) ? d.examAttemptQuestions : []) {
    eaqs[e.id] = e;
  }

  const fmtAnswer = (v: unknown): string => {
    if (v == null) return '(bỏ trống)';
    if (typeof v === 'string') return v;
    if (typeof v === 'object') {
      const o = v as { text?: string; richHtml?: string };
      if (o.text) return o.text;
      if (o.richHtml) return o.richHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    }
    return JSON.stringify(v);
  };

  return (
    <Space direction="vertical" size={14} style={{ width: '100%' }}>
      {details.length === 0 && (
        <Typography.Text type="secondary">Chưa có dữ liệu câu trả lời.</Typography.Text>
      )}
      {details.map((x, idx) => {
        const eaq = eaqs[x.examAttemptQuestionId];
        const content = eaq?.snapshot?.content ?? '';
        const type = eaq?.snapshot?.type ?? '';
        return (
          <Card key={x.id ?? idx} size="small" style={{ borderRadius: 10 }}>
            <Space size={6} style={{ marginBottom: 4 }}>
              <Typography.Text strong>Câu {idx + 1}</Typography.Text>
              {type && <Tag>{type}</Tag>}
            </Space>
            <Typography.Paragraph style={{ marginTop: 4, marginBottom: 8 }}>
              {String(content).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() || '(không có nội dung)'}
            </Typography.Paragraph>
            <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, marginBottom: 8 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Bài làm học viên:
              </Typography.Text>
              <div style={{ fontSize: 13, marginTop: 4 }}>{fmtAnswer(x.studentAnswer)}</div>
            </div>
            <Space size={8} wrap>
              <Tag color={x.scoreEarned != null ? 'green' : 'default'}>
                Điểm: {x.scoreEarned ?? '—'}
              </Tag>
              {x.isCorrect === true && <Tag color="green">Đúng</Tag>}
              {x.isCorrect === false && <Tag color="red">Sai</Tag>}
            </Space>
            {x.teacherComment && (
              <div
                style={{
                  marginTop: 8,
                  background: 'rgba(124,58,237,0.06)',
                  border: '1px solid rgba(124,58,237,0.18)',
                  padding: 10,
                  borderRadius: 8,
                  fontSize: 13,
                  color: '#4b5563',
                }}
              >
                {x.teacherComment}
              </div>
            )}
          </Card>
        );
      })}
    </Space>
  );
}
