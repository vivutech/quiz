'use client';

/**
 * Class detail (cohort) — chỉ chứa: Học viên + Tiến độ.
 *
 * Course-centric model: nội dung học (assignments / lộ trình) thuộc KHOÁ.
 * Truy cập quản lý nội dung tại /dashboard/courses/:courseId.
 *
 * Endpoint dùng:
 * - GET /classes/:id  (chi tiết + members)
 * - POST/DELETE /classes/:id/members
 * - GET /classes/:id/progress
 * - GET /classes/:id/leaderboard
 */

import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BookOutlined,
  CalendarOutlined,
  DeleteOutlined,
  DownloadOutlined,
  ReloadOutlined,
  TeamOutlined,
  TrophyOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Drawer,
  Dropdown,
  Empty,
  Popconfirm,
  Progress,
  Row,
  Space,
  Statistic,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { StudentPicker } from '@/components/classes/StudentPicker';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type {
  ClassDetail,
  ClassLeaderboardRow,
  ClassProgressResponse,
} from '@/models';

type TabKey = 'students' | 'progress';

function formatDateTime(v: string | null | undefined): string {
  if (!v) return '—';
  try {
    return dayjs(v).format('DD/MM/YYYY HH:mm');
  } catch {
    return v;
  }
}

export default function ClassDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;
  const { message } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['departments:write']);

  const [tab, setTab] = useState<TabKey>('students');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<ClassDetail | null>(null);
  const [progress, setProgress] = useState<ClassProgressResponse | null>(null);
  const [leaderboard, setLeaderboard] = useState<ClassLeaderboardRow[]>([]);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ClassDetail>(`/classes/${id}`);
      setDetail(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được lớp');
    } finally {
      setLoading(false);
    }
  }, [id, message]);

  const loadProgress = useCallback(async () => {
    try {
      const [p, lb] = await Promise.all([
        apiFetch<ClassProgressResponse>(`/classes/${id}/progress`),
        apiFetch<ClassLeaderboardRow[]>(`/classes/${id}/leaderboard`),
      ]);
      setProgress(p);
      setLeaderboard(lb);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được tiến độ');
    }
  }, [id, message]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (tab === 'progress') void loadProgress();
  }, [tab, loadProgress]);

  // ── Drawer thêm học viên ──────────────────────────────────────────────────
  const [studentDrawerOpen, setStudentDrawerOpen] = useState(false);
  const [studentIds, setStudentIds] = useState<string[]>([]);
  const [savingStudents, setSavingStudents] = useState(false);

  async function handleAddStudents() {
    if (!studentIds.length) {
      setStudentDrawerOpen(false);
      return;
    }
    setSavingStudents(true);
    try {
      await apiFetch(`/classes/${id}/members`, {
        method: 'POST',
        body: JSON.stringify({ userIds: studentIds }),
      });
      message.success(`Đã thêm ${studentIds.length} học viên`);
      setStudentIds([]);
      setStudentDrawerOpen(false);
      await loadDetail();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setSavingStudents(false);
    }
  }

  async function handleRemoveStudent(userId: string) {
    try {
      await apiFetch(`/classes/${id}/members`, {
        method: 'DELETE',
        body: JSON.stringify({ userIds: [userId] }),
      });
      message.success('Đã gỡ học viên');
      await loadDetail();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  }

  if (loading || !detail) {
    return <Typography.Text>{loading ? 'Đang tải…' : 'Không có dữ liệu'}</Typography.Text>;
  }

  // ── Tab content ──────────────────────────────────────────────────────────
  const studentsContent = (
    <>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="Học viên phải thuộc khoá học này trước khi được thêm vào lớp."
        description={
          <Space size={6}>
            <span>Quản lý thành viên khoá tại</span>
            <Link href={`/dashboard/courses/${detail.courseId}`}>
              <strong>{detail.course?.name}</strong>
            </Link>
          </Space>
        }
      />
      <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Typography.Text type="secondary">{detail.members.length} học viên trong lớp.</Typography.Text>
        {canWrite && (
          <Button type="primary" icon={<UserAddOutlined />} onClick={() => setStudentDrawerOpen(true)}>
            Thêm học viên
          </Button>
        )}
      </div>
      <Table
        rowKey={(r) => r.userId}
        size="middle"
        dataSource={detail.members}
        pagination={{ pageSize: 20, showSizeChanger: true, showTotal: (t) => `${t} học viên` }}
        columns={[
          { title: 'Họ tên', render: (_, r) => r.user.fullName },
          { title: 'Email', render: (_, r) => r.user.email },
          {
            title: 'Trạng thái',
            width: 120,
            render: (_, r) => (
              <Tag color={r.user.status === 'ACTIVE' ? 'green' : 'default'}>{r.user.status}</Tag>
            ),
          },
          { title: 'Tham gia', width: 180, render: (_, r) => formatDateTime(r.joinedAt) },
          ...(canWrite
            ? [
                {
                  title: 'Thao tác',
                  width: 100,
                  fixed: 'right' as const,
                  render: (_: unknown, r: ClassDetail['members'][number]) => (
                    <Popconfirm title="Gỡ học viên khỏi lớp?" onConfirm={() => handleRemoveStudent(r.userId)}>
                      <Button danger size="small" icon={<DeleteOutlined />} />
                    </Popconfirm>
                  ),
                },
              ]
            : []),
        ]}
      />
    </>
  );

  const progressContent = !progress ? (
    <Typography.Text>Đang tải tiến độ…</Typography.Text>
  ) : (
    <>
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Học viên" value={progress.totalStudents} prefix={<TeamOutlined />} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Lượt thi" value={progress.totalAttempts} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic
              title="Điểm trung bình"
              value={progress.avgScore ?? '—'}
              precision={2}
              prefix={<TrophyOutlined />}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small">
            <Statistic title="Bài bắt buộc (khoá)" value={progress.requiredAssignmentsCount} suffix=" đề" />
          </Card>
        </Col>
      </Row>

      <Card size="small" title="Tiến độ từng học viên" style={{ marginBottom: 16 }}>
        <Table
          rowKey="userId"
          size="small"
          dataSource={progress.perStudent}
          pagination={{ pageSize: 20 }}
          columns={[
            { title: 'Họ tên', render: (_, r) => r.fullName },
            { title: 'Email', render: (_, r) => r.email },
            { title: 'Lượt thi', dataIndex: 'attemptsCount', width: 100, align: 'right' },
            {
              title: 'Điểm TB',
              width: 100,
              align: 'right',
              render: (_, r) => (r.avgScore != null ? r.avgScore.toFixed(2) : '—'),
            },
            {
              title: 'Hoàn thành',
              width: 200,
              render: (_, r) =>
                r.completionPct != null ? (
                  <Progress percent={r.completionPct} size="small" />
                ) : (
                  <Typography.Text type="secondary">N/A</Typography.Text>
                ),
            },
            { title: 'Hoạt động cuối', width: 170, render: (_, r) => formatDateTime(r.lastActivity) },
          ]}
        />
      </Card>

      <Card size="small" title="Bảng xếp hạng">
        <Table
          rowKey="userId"
          size="small"
          dataSource={leaderboard}
          pagination={false}
          columns={[
            { title: '#', dataIndex: 'rank', width: 60 },
            { title: 'Họ tên', render: (_, r) => r.fullName },
            {
              title: 'Điểm TB',
              width: 100,
              align: 'right',
              render: (_, r) => (r.avgScore != null ? r.avgScore.toFixed(2) : '—'),
            },
            { title: 'Lượt thi', dataIndex: 'attemptsCount', width: 100, align: 'right' },
          ]}
        />
      </Card>
    </>
  );

  return (
    <div style={{ maxWidth: 1280, margin: '0 auto', paddingBottom: 80 }}>
      <Button
        type="text"
        icon={<ArrowLeftOutlined />}
        onClick={() => router.push('/dashboard/classes')}
        style={{ paddingLeft: 0, marginBottom: 12 }}
      >
        Danh sách lớp
      </Button>

      <Card style={{ marginBottom: 16 }}>
        <Row align="middle" justify="space-between" gutter={[16, 8]}>
          <Col flex="auto">
            <Typography.Title level={4} style={{ margin: 0 }}>
              {detail.name}
            </Typography.Title>
            <Space style={{ marginTop: 4, fontSize: 13 }} wrap>
              <Link href={`/dashboard/courses/${detail.courseId}`}>
                <Tag icon={<BookOutlined />} color="blue">
                  {detail.course?.name} <ArrowRightOutlined style={{ fontSize: 11 }} />
                </Tag>
              </Link>
              <Tag color={detail.status === 'ACTIVE' ? 'green' : 'default'}>{detail.status}</Tag>
              {detail.startsAt && (
                <Tag icon={<CalendarOutlined />}>
                  Khai giảng {dayjs(detail.startsAt).format('DD/MM/YYYY')}
                  {detail.endsAt ? ` – ${dayjs(detail.endsAt).format('DD/MM/YYYY')}` : ''}
                </Tag>
              )}
              <Typography.Text type="secondary">{detail.members.length} học viên</Typography.Text>
            </Space>
          </Col>
          <Col>
            <Space>
              <Link href={`/dashboard/courses/${detail.courseId}`}>
                <Button icon={<BookOutlined />}>Lộ trình & đề của khoá</Button>
              </Link>
              {/* PC-4: Dropdown xuất bảng điểm Excel/Word/PDF */}
              <ExportGradesButton classId={detail.id} />
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  void loadDetail();
                  if (tab === 'progress') void loadProgress();
                }}
              >
                Làm mới
              </Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Tabs
        activeKey={tab}
        onChange={(k) => setTab(k as TabKey)}
        items={[
          { key: 'students', label: `Học viên (${detail.members.length})`, children: studentsContent },
          { key: 'progress', label: 'Tiến độ', children: progressContent },
        ]}
      />

      <Drawer
        title="Thêm học viên vào lớp"
        open={studentDrawerOpen}
        width={520}
        onClose={() => setStudentDrawerOpen(false)}
        extra={
          <Space>
            <Button onClick={() => setStudentDrawerOpen(false)}>Huỷ</Button>
            <Button type="primary" loading={savingStudents} onClick={handleAddStudents}>
              Thêm
            </Button>
          </Space>
        }
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="Chỉ hiển thị học viên đã thuộc khoá này."
        />
        <StudentPicker
          value={studentIds}
          onChange={setStudentIds}
          courseId={detail.courseId}
          excludeIds={detail.members.map((m) => m.userId)}
        />
      </Drawer>
    </div>
  );
}

/**
 * PC-4: Dropdown button "Xuất bảng điểm" → 3 format Excel/Word/PDF.
 *
 * Auth: dùng fetch + Authorization header (download không qua apiFetch vì
 * apiFetch parse response as JSON, ta cần blob). Trigger download bằng anchor
 * tag tạo URL từ blob.
 */
function ExportGradesButton({ classId }: { classId: string }) {
  const [downloading, setDownloading] = useState<string | null>(null);

  const download = async (format: 'xlsx' | 'docx' | 'pdf') => {
    setDownloading(format);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
      const res = await fetch(`/api/reports/classes/${classId}/grades.${format}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const blob = await res.blob();
      // Trigger browser download dialog
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      // Filename từ Content-Disposition (backend đã set)
      const cd = res.headers.get('Content-Disposition') ?? '';
      const m = /filename="([^"]+)"/.exec(cd);
      a.download = m?.[1] ?? `bang-diem.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Xuất file thất bại';
      // antd message global qua App context — fallback alert nếu không có
      // eslint-disable-next-line no-alert
      alert(msg);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Dropdown
      menu={{
        items: [
          {
            key: 'xlsx',
            label: downloading === 'xlsx' ? 'Đang xuất Excel…' : 'Xuất Excel (.xlsx)',
            disabled: !!downloading,
          },
          {
            key: 'docx',
            label: downloading === 'docx' ? 'Đang xuất Word…' : 'Xuất Word (.docx)',
            disabled: !!downloading,
          },
          {
            key: 'pdf',
            label: downloading === 'pdf' ? 'Đang xuất PDF…' : 'Xuất PDF (.pdf)',
            disabled: !!downloading,
          },
        ],
        onClick: ({ key }) => {
          void download(key as 'xlsx' | 'docx' | 'pdf');
        },
      }}
      trigger={['click']}
    >
      <Button icon={<DownloadOutlined />} loading={!!downloading}>
        Xuất bảng điểm
      </Button>
    </Dropdown>
  );
}
