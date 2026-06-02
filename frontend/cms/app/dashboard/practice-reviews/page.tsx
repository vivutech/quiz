'use client';

/**
 * /dashboard/practice-reviews — Theo dõi bài ÔN LUYỆN được AI chấm.
 *
 * Đề PRACTICE/USER_CUSTOM → AI tự chấm essay theo rubric → COMPLETED (không cần
 * giáo viên duyệt). Trang này cho giáo viên/admin THEO DÕI các bài đó, lọc theo
 * môn học hoặc học viên, xem điểm + nhận xét AI từng câu.
 *
 * Khác trang "Chấm bài (chờ chấm)" — kia là bài thi thật chờ giáo viên chấm tay.
 */

import { RobotOutlined, EyeOutlined } from '@ant-design/icons';
import {
  App,
  Card,
  DatePicker,
  Drawer,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

interface PracticeReviewRow {
  attemptId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  examId: string;
  examTitle: string;
  subjectId: string | null;
  subjectName: string | null;
  totalScore: number | null;
  aiGradedCount: number;
  aiModel: string | null;
  gradedAt: string | null;
  finishedAt: string | null;
}

interface ListResponse {
  items: PracticeReviewRow[];
  total: number;
  page: number;
  pageSize: number;
}

interface SubjectOption {
  id: string;
  name: string;
}

export default function PracticeReviewsPage() {
  const { message } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canRead = hasPerms(['grading:read']);

  const [data, setData] = useState<ListResponse>({ items: [], total: 0, page: 1, pageSize: 20 });
  const [loading, setLoading] = useState(false);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [subjectId, setSubjectId] = useState<string | undefined>();
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  // Detail drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Load subjects cho filter dropdown
  useEffect(() => {
    apiFetch<{ items: SubjectOption[] }>('/topics?size=200')
      .then((r) => setSubjects(r.items ?? []))
      .catch(() => setSubjects([]));
  }, []);

  const load = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '20' });
      if (subjectId) params.set('subjectId', subjectId);
      if (dateRange) {
        params.set('from', dateRange[0].startOf('day').toISOString());
        params.set('to', dateRange[1].endOf('day').toISOString());
      }
      const r = await apiFetch<ListResponse>(`/reports/practice-reviews?${params.toString()}`);
      setData(r);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải dữ liệu');
    } finally {
      setLoading(false);
    }
  }, [canRead, page, subjectId, dateRange, message]);

  useEffect(() => {
    void load();
  }, [load]);

  // Client-side search theo tên/email/đề (trong trang hiện tại)
  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.items;
    return data.items.filter(
      (r) =>
        r.studentName.toLowerCase().includes(q) ||
        r.studentEmail.toLowerCase().includes(q) ||
        r.examTitle.toLowerCase().includes(q),
    );
  }, [data.items, search]);

  const openDetail = async (attemptId: string) => {
    setDrawerOpen(true);
    setDetailLoading(true);
    setDetail(null);
    try {
      const d = await apiFetch<Record<string, unknown>>(`/attempts/${attemptId}`);
      setDetail(d);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được chi tiết');
    } finally {
      setDetailLoading(false);
    }
  };

  const columns: ColumnsType<PracticeReviewRow> = [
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
      title: 'Môn / Đề',
      key: 'exam',
      render: (_, r) => (
        <div>
          {r.subjectName && (
            <Tag color="blue" style={{ marginBottom: 2 }}>
              {r.subjectName}
            </Tag>
          )}
          <div style={{ fontSize: 13 }}>{r.examTitle}</div>
        </div>
      ),
    },
    {
      title: 'Điểm',
      dataIndex: 'totalScore',
      key: 'score',
      width: 90,
      align: 'center',
      render: (v: number | null) =>
        v != null ? <strong style={{ color: '#16a34a' }}>{v}</strong> : '—',
    },
    {
      title: 'Câu AI chấm',
      dataIndex: 'aiGradedCount',
      key: 'aiCount',
      width: 110,
      align: 'center',
      render: (v: number) => <Tag color="purple">{v} câu</Tag>,
    },
    {
      title: 'AI Model',
      dataIndex: 'aiModel',
      key: 'aiModel',
      width: 160,
      render: (v: string | null) =>
        v ? (
          <span style={{ fontSize: 12, color: '#6b7280' }}>
            <RobotOutlined /> {v}
          </span>
        ) : (
          '—'
        ),
    },
    {
      title: 'Ngày làm',
      dataIndex: 'finishedAt',
      key: 'finishedAt',
      width: 130,
      render: (v: string | null) => (v ? dayjs(v).format('HH:mm DD/MM/YYYY') : '—'),
    },
    {
      title: '',
      key: 'action',
      width: 60,
      render: (_, r) => (
        <EyeOutlined
          style={{ cursor: 'pointer', color: '#2563eb' }}
          onClick={() => openDetail(r.attemptId)}
        />
      ),
    },
  ];

  return (
    <div>
      <Card style={{ marginBottom: 16 }}>
        <Space align="center" style={{ marginBottom: 4 }}>
          <RobotOutlined style={{ fontSize: 20, color: '#7c3aed' }} />
          <Typography.Title level={4} style={{ margin: 0 }}>
            Bài ôn luyện AI đã chấm
          </Typography.Title>
        </Space>
        <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 13 }}>
          Đề ôn luyện (PRACTICE) được AI tự chấm tự luận theo rubric — không cần
          giáo viên duyệt. Theo dõi điểm + nhận xét AI theo môn học / học viên.
        </Typography.Paragraph>
      </Card>

      <Card>
        <Space wrap style={{ marginBottom: 16 }} size={12}>
          <Select
            allowClear
            showSearch
            placeholder="Lọc theo môn học"
            style={{ minWidth: 240 }}
            value={subjectId}
            onChange={(v) => {
              setSubjectId(v);
              setPage(1);
            }}
            optionFilterProp="label"
            options={subjects.map((s) => ({ value: s.id, label: s.name }))}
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
            value={search || undefined}
            onSearch={setSearch}
            onChange={(v) => setSearch(v ?? '')}
            placeholder="Tìm học viên / đề (trong trang)"
            style={{ minWidth: 240 }}
            mode="tags"
            maxTagCount={1}
            options={[]}
            notFoundContent={null}
          />
        </Space>

        <Table
          rowKey="attemptId"
          loading={loading}
          columns={columns}
          dataSource={visibleRows}
          pagination={{
            current: data.page,
            pageSize: data.pageSize,
            total: data.total,
            onChange: (p) => setPage(p),
            showTotal: (t) => `${t} bài`,
          }}
          locale={{ emptyText: 'Chưa có bài ôn luyện nào được AI chấm' }}
        />
      </Card>

      <Drawer
        title="Chi tiết bài ôn luyện"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={720}
      >
        {detailLoading ? (
          <Typography.Text type="secondary">Đang tải…</Typography.Text>
        ) : detail ? (
          <PracticeReviewDetail detail={detail} />
        ) : null}
      </Drawer>
    </div>
  );
}

/**
 * Render chi tiết bài: list essay với câu hỏi + bài làm HS + điểm + nhận xét AI.
 */
function PracticeReviewDetail({ detail }: { detail: Record<string, unknown> }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d = detail as any;
  const details: any[] = Array.isArray(d.attemptDetails) ? d.attemptDetails : [];
  const eaqs: Record<string, any> = {};
  for (const e of Array.isArray(d.examAttemptQuestions) ? d.examAttemptQuestions : []) {
    eaqs[e.id] = e;
  }

  const essays = details.filter((x) => {
    const eaq = eaqs[x.examAttemptQuestionId];
    return eaq?.snapshot?.type === 'ESSAY';
  });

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

  if (essays.length === 0) {
    return <Typography.Text type="secondary">Bài này không có câu tự luận.</Typography.Text>;
  }

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      {essays.map((x, idx) => {
        const eaq = eaqs[x.examAttemptQuestionId];
        const content = eaq?.snapshot?.content ?? '';
        return (
          <Card key={x.id} size="small" style={{ borderRadius: 10 }}>
            <Typography.Text strong>Câu {idx + 1}</Typography.Text>
            <Typography.Paragraph style={{ marginTop: 4, marginBottom: 8 }}>
              {String(content).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}
            </Typography.Paragraph>

            <div style={{ background: '#f8fafc', padding: 10, borderRadius: 8, marginBottom: 8 }}>
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Bài làm học viên:
              </Typography.Text>
              <div style={{ fontSize: 13, marginTop: 4 }}>{fmtAnswer(x.studentAnswer)}</div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <Tag color="green">Điểm: {x.scoreEarned ?? '—'}</Tag>
            </div>

            {x.teacherComment && (
              <div
                style={{
                  background: 'rgba(124,58,237,0.06)',
                  border: '1px solid rgba(124,58,237,0.18)',
                  padding: 10,
                  borderRadius: 8,
                  fontSize: 13,
                  color: '#4b5563',
                }}
              >
                <RobotOutlined style={{ color: '#7c3aed', marginRight: 6 }} />
                {x.teacherComment}
              </div>
            )}
          </Card>
        );
      })}
    </Space>
  );
}
