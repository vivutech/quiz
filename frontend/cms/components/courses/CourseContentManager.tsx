'use client';

/**
 * CourseContentManager — quản lý nội dung học của 1 khoá:
 *   - Lộ trình tuần (CourseWeeklyPlan)
 *   - Bài giao (ASSIGNMENT)
 *   - Pool ôn tập (PRACTICE_POOL)
 *   - Đề thi thử (MOCK_SET)
 *
 * Mỗi lớp (cohort) trong khoá đều inherit nội dung này.
 */

import {
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import {
  App,
  Button,
  Card,
  Col,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Radio,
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
import dayjs from 'dayjs';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExamPicker } from '@/components/classes/ExamPicker';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type {
  AssignmentScheduleMode,
  CourseAssignmentType,
  CourseWeeklyPlanRow,
  ExamCourseAssignmentRow,
} from '@/models';

type SubTab = 'weekly' | 'assignments' | 'pool' | 'mock';

const ASSIGNMENT_TYPE_LABEL: Record<CourseAssignmentType, string> = {
  ASSIGNMENT: 'Bài giao',
  WEEKLY_PLAN: 'Lộ trình tuần',
  PRACTICE_POOL: 'Pool ôn tập',
  MOCK_SET: 'Đề thi thử',
};

const SCHEDULE_MODE_LABEL: Record<AssignmentScheduleMode, string> = {
  ABSOLUTE: 'Tuyệt đối (cùng deadline mọi lớp)',
  RELATIVE: 'Tương đối (đếm từ ngày khai giảng lớp)',
  NONE: 'Không có lịch',
};

function fmtDt(v: string | null | undefined) {
  if (!v) return '—';
  return dayjs(v).format('DD/MM/YYYY HH:mm');
}

function fmtSchedule(a: { scheduleMode: AssignmentScheduleMode; startsAt: string | null; endsAt: string | null; offsetStartDays: number | null; offsetEndDays: number | null }) {
  if (a.scheduleMode === 'ABSOLUTE') {
    const s = a.startsAt ? `mở ${fmtDt(a.startsAt)}` : '';
    const e = a.endsAt ? `đóng ${fmtDt(a.endsAt)}` : '';
    return [s, e].filter(Boolean).join(' · ') || 'không lịch';
  }
  if (a.scheduleMode === 'RELATIVE') {
    const s = a.offsetStartDays != null ? `mở ngày +${a.offsetStartDays}` : '';
    const e = a.offsetEndDays != null ? `đóng ngày +${a.offsetEndDays}` : '';
    return [s, e].filter(Boolean).join(' · ') + ' (từ ngày khai giảng lớp)';
  }
  return '—';
}

export function CourseContentManager({ courseId }: { courseId: string }) {
  const { message } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['departments:write']);

  const [subTab, setSubTab] = useState<SubTab>('weekly');
  const [assignments, setAssignments] = useState<ExamCourseAssignmentRow[]>([]);
  const [weeks, setWeeks] = useState<CourseWeeklyPlanRow[]>([]);
  const [loading, setLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [a, w] = await Promise.all([
        apiFetch<ExamCourseAssignmentRow[]>(`/courses/${courseId}/assignments`),
        apiFetch<CourseWeeklyPlanRow[]>(`/courses/${courseId}/weekly-plans`),
      ]);
      setAssignments(a);
      setWeeks(w);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được');
    } finally {
      setLoading(false);
    }
  }, [courseId, message]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const assignmentRows = useMemo(() => assignments.filter((a) => a.type === 'ASSIGNMENT'), [assignments]);
  const poolRows = useMemo(() => assignments.filter((a) => a.type === 'PRACTICE_POOL'), [assignments]);
  const mockRows = useMemo(() => assignments.filter((a) => a.type === 'MOCK_SET'), [assignments]);

  // ── Drawer states ─────────────────────────────────────────────────────────
  const [aDrawer, setADrawer] = useState<{
    open: boolean;
    type?: CourseAssignmentType;
    editing?: ExamCourseAssignmentRow;
  }>({ open: false });
  const [wDrawer, setWDrawer] = useState<{ open: boolean; editing?: CourseWeeklyPlanRow }>({ open: false });
  const [aForm] = Form.useForm();
  const [wForm] = Form.useForm();

  // ── Handlers ─────────────────────────────────────────────────────────────
  function openACreate(type: CourseAssignmentType) {
    aForm.resetFields();
    const defaultMode: AssignmentScheduleMode =
      type === 'PRACTICE_POOL' ? 'NONE' : type === 'WEEKLY_PLAN' ? 'RELATIVE' : 'ABSOLUTE';
    aForm.setFieldsValue({
      type,
      isRequired: type === 'ASSIGNMENT',
      scheduleMode: defaultMode,
      orderIndex: 0,
    });
    setADrawer({ open: true, type });
  }

  function openAEdit(row: ExamCourseAssignmentRow) {
    aForm.setFieldsValue({
      type: row.type,
      examId: row.examId,
      title: row.title || undefined,
      isRequired: row.isRequired,
      scheduleMode: row.scheduleMode,
      startsAt: row.startsAt ? dayjs(row.startsAt) : undefined,
      endsAt: row.endsAt ? dayjs(row.endsAt) : undefined,
      offsetStartDays: row.offsetStartDays ?? undefined,
      offsetEndDays: row.offsetEndDays ?? undefined,
      weekNumber: row.weekNumber ?? undefined,
      orderIndex: row.orderIndex,
      note: row.note || undefined,
    });
    setADrawer({ open: true, type: row.type, editing: row });
  }

  async function submitA() {
    try {
      const v = await aForm.validateFields();
      const payload = {
        examId: v.examId,
        type: v.type,
        title: v.title || undefined,
        isRequired: !!v.isRequired,
        scheduleMode: v.scheduleMode,
        startsAt: v.startsAt ? dayjs(v.startsAt).toISOString() : undefined,
        endsAt: v.endsAt ? dayjs(v.endsAt).toISOString() : undefined,
        offsetStartDays: v.offsetStartDays ?? undefined,
        offsetEndDays: v.offsetEndDays ?? undefined,
        weekNumber: v.weekNumber ?? undefined,
        orderIndex: v.orderIndex ?? 0,
        note: v.note || undefined,
      };
      if (aDrawer.editing) {
        // PATCH không cần examId/type (immutable sau create) — strip out.
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { examId, type, ...patch } = payload;
        await apiFetch(`/courses/${courseId}/assignments/${aDrawer.editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
        message.success('Đã cập nhật');
      } else {
        await apiFetch(`/courses/${courseId}/assignments`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        message.success('Đã thêm');
      }
      setADrawer({ open: false });
      void loadAll();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  }

  async function deleteA(id: string) {
    try {
      await apiFetch(`/courses/${courseId}/assignments/${id}`, { method: 'DELETE' });
      message.success('Đã xoá');
      void loadAll();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  }

  function openWCreate() {
    wForm.resetFields();
    wForm.setFieldsValue({
      weekNumber: (weeks[weeks.length - 1]?.weekNumber ?? 0) + 1,
      scheduleMode: 'RELATIVE',
    });
    setWDrawer({ open: true });
  }

  function openWEdit(row: CourseWeeklyPlanRow) {
    wForm.setFieldsValue({
      weekNumber: row.weekNumber,
      title: row.title,
      description: row.description ?? undefined,
      scheduleMode: row.scheduleMode,
      startsAt: row.startsAt ? dayjs(row.startsAt) : undefined,
      endsAt: row.endsAt ? dayjs(row.endsAt) : undefined,
      offsetStartDays: row.offsetStartDays ?? undefined,
      offsetEndDays: row.offsetEndDays ?? undefined,
    });
    setWDrawer({ open: true, editing: row });
  }

  async function submitW() {
    try {
      const v = await wForm.validateFields();
      const payload = {
        weekNumber: v.weekNumber,
        title: v.title,
        description: v.description || undefined,
        scheduleMode: v.scheduleMode,
        startsAt: v.startsAt ? dayjs(v.startsAt).toISOString() : undefined,
        endsAt: v.endsAt ? dayjs(v.endsAt).toISOString() : undefined,
        offsetStartDays: v.offsetStartDays ?? undefined,
        offsetEndDays: v.offsetEndDays ?? undefined,
      };
      if (wDrawer.editing) {
        // PATCH không cần weekNumber (immutable — strip out).
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { weekNumber, ...patch } = payload;
        await apiFetch(`/courses/${courseId}/weekly-plans/${wDrawer.editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(patch),
        });
        message.success('Đã cập nhật');
      } else {
        await apiFetch(`/courses/${courseId}/weekly-plans`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        message.success('Đã tạo tuần');
      }
      setWDrawer({ open: false });
      void loadAll();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  }

  async function deleteW(id: string) {
    try {
      await apiFetch(`/courses/${courseId}/weekly-plans/${id}`, { method: 'DELETE' });
      message.success('Đã xoá tuần');
      void loadAll();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  }

  // ── Tab content renderers ────────────────────────────────────────────────
  function renderAssignmentTable(rows: ExamCourseAssignmentRow[], type: CourseAssignmentType) {
    return (
      <>
        <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Typography.Text type="secondary">
            {rows.length} mục thuộc loại "{ASSIGNMENT_TYPE_LABEL[type]}". Tất cả lớp trong khoá đều inherit.
          </Typography.Text>
          {canWrite && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openACreate(type)}>
              Thêm
            </Button>
          )}
        </div>
        <Table
          rowKey="id"
          loading={loading}
          size="middle"
          dataSource={rows}
          pagination={{ pageSize: 20, showTotal: (t) => `${t} mục` }}
          locale={{ emptyText: <Empty description="Chưa có mục nào." /> }}
          columns={[
            {
              title: 'Đề / Bài',
              render: (_, r) => (
                <Space direction="vertical" size={0}>
                  <Typography.Text strong>{r.title || r.exam.title}</Typography.Text>
                  {r.title && (
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      Đề: {r.exam.title}
                    </Typography.Text>
                  )}
                </Space>
              ),
            },
            ...(type === 'ASSIGNMENT'
              ? [
                  {
                    title: 'Bắt buộc',
                    dataIndex: 'isRequired',
                    width: 110,
                    render: (v: boolean) => (v ? <Tag color="red">Bắt buộc</Tag> : <Tag>Tuỳ chọn</Tag>),
                  },
                ]
              : []),
            {
              title: 'Lịch',
              width: 280,
              render: (_, r) => (
                <Space direction="vertical" size={0}>
                  <Tag color={r.scheduleMode === 'ABSOLUTE' ? 'blue' : r.scheduleMode === 'RELATIVE' ? 'orange' : 'default'}>
                    {r.scheduleMode === 'ABSOLUTE' ? 'Tuyệt đối' : r.scheduleMode === 'RELATIVE' ? 'Tương đối' : 'Không lịch'}
                  </Tag>
                  <Typography.Text style={{ fontSize: 12 }} type="secondary">
                    {fmtSchedule(r)}
                  </Typography.Text>
                </Space>
              ),
            },
            ...(canWrite
              ? [
                  {
                    title: 'Thao tác',
                    width: 130,
                    fixed: 'right' as const,
                    render: (_: unknown, r: ExamCourseAssignmentRow) => (
                      <Space size={4}>
                        <Tooltip title="Sửa">
                          <Button size="small" icon={<EditOutlined />} onClick={() => openAEdit(r)} />
                        </Tooltip>
                        <Popconfirm title="Xoá mục này?" onConfirm={() => deleteA(r.id)}>
                          <Button danger size="small" icon={<DeleteOutlined />} />
                        </Popconfirm>
                      </Space>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </>
    );
  }

  const weeklyContent = (
    <>
      <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <Typography.Text type="secondary">
          {weeks.length} tuần. Mỗi tuần chứa nhiều mục (đề luyện / quiz / video).
        </Typography.Text>
        {canWrite && (
          <Space>
            <Button type="primary" icon={<PlusOutlined />} onClick={openWCreate}>
              Thêm tuần
            </Button>
            <Button icon={<PlusOutlined />} onClick={() => openACreate('WEEKLY_PLAN')}>
              Thêm mục vào tuần
            </Button>
          </Space>
        )}
      </div>
      {weeks.length === 0 ? (
        <Empty description="Chưa có lộ trình. Tạo tuần đầu tiên để bắt đầu." />
      ) : (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          {weeks.map((w) => {
            const weekAssignments = assignments.filter((a) => a.type === 'WEEKLY_PLAN' && a.weekNumber === w.weekNumber);
            return (
              <Card
                key={w.id}
                size="small"
                title={
                  <Space>
                    <Tag color="blue">Tuần {w.weekNumber}</Tag>
                    <Typography.Text strong>{w.title}</Typography.Text>
                    <Tag color={w.scheduleMode === 'ABSOLUTE' ? 'blue' : 'orange'}>
                      {w.scheduleMode === 'ABSOLUTE' ? 'Tuyệt đối' : 'Tương đối'}
                    </Tag>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {fmtSchedule(w)}
                    </Typography.Text>
                  </Space>
                }
                extra={
                  canWrite && (
                    <Space size={4}>
                      <Button size="small" icon={<EditOutlined />} onClick={() => openWEdit(w)} />
                      <Popconfirm title="Xoá tuần (giữ assignments)?" onConfirm={() => deleteW(w.id)}>
                        <Button danger size="small" icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </Space>
                  )
                }
              >
                {w.description && (
                  <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
                    {w.description}
                  </Typography.Paragraph>
                )}
                {weekAssignments.length === 0 ? (
                  <Typography.Text type="secondary">
                    Chưa có mục nào trong tuần này. Bấm <i>Thêm mục vào tuần</i> ở trên.
                  </Typography.Text>
                ) : (
                  <ul style={{ paddingLeft: 20, margin: 0 }}>
                    {weekAssignments.map((a) => (
                      <li key={a.id}>
                        <Space>
                          <Typography.Text>{a.title || a.exam.title}</Typography.Text>
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            ({fmtSchedule(a)})
                          </Typography.Text>
                          {canWrite && (
                            <>
                              <Button type="link" size="small" onClick={() => openAEdit(a)}>
                                Sửa
                              </Button>
                              <Popconfirm title="Gỡ khỏi tuần?" onConfirm={() => deleteA(a.id)}>
                                <Button type="link" size="small" danger>
                                  Xoá
                                </Button>
                              </Popconfirm>
                            </>
                          )}
                        </Space>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            );
          })}
        </Space>
      )}
    </>
  );

  return (
    <>
      <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
        <Button icon={<ReloadOutlined />} onClick={() => void loadAll()}>
          Làm mới
        </Button>
      </div>

      <Tabs
        activeKey={subTab}
        onChange={(k) => setSubTab(k as SubTab)}
        items={[
          { key: 'weekly', label: `Lộ trình (${weeks.length})`, children: weeklyContent },
          { key: 'assignments', label: `Bài giao (${assignmentRows.length})`, children: renderAssignmentTable(assignmentRows, 'ASSIGNMENT') },
          { key: 'pool', label: `Pool ôn tập (${poolRows.length})`, children: renderAssignmentTable(poolRows, 'PRACTICE_POOL') },
          { key: 'mock', label: `Đề thi thử (${mockRows.length})`, children: renderAssignmentTable(mockRows, 'MOCK_SET') },
        ]}
      />

      {/* Drawer assignment */}
      <Drawer
        title={
          aDrawer.editing
            ? `Sửa: ${aDrawer.editing.exam.title}`
            : `Thêm ${ASSIGNMENT_TYPE_LABEL[aDrawer.type ?? 'ASSIGNMENT']}`
        }
        width={640}
        open={aDrawer.open}
        onClose={() => setADrawer({ open: false })}
        extra={
          <Space>
            <Button onClick={() => setADrawer({ open: false })}>Huỷ</Button>
            <Button type="primary" onClick={submitA}>
              {aDrawer.editing ? 'Lưu' : 'Thêm'}
            </Button>
          </Space>
        }
      >
        <Form form={aForm} layout="vertical">
          <Form.Item label="Loại" name="type" rules={[{ required: true }]}>
            <Select
              disabled={!!aDrawer.editing}
              options={(Object.keys(ASSIGNMENT_TYPE_LABEL) as CourseAssignmentType[]).map((t) => ({
                value: t,
                label: ASSIGNMENT_TYPE_LABEL[t],
              }))}
            />
          </Form.Item>
          <Form.Item label="Đề thi" name="examId" rules={[{ required: true, message: 'Chọn đề' }]}>
            <ExamPicker disabled={!!aDrawer.editing} />
          </Form.Item>
          <Form.Item label="Tên hiển thị (tuỳ chọn)" name="title">
            <Input placeholder="VD: Bài tập tuần 3" />
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(p, n) => p.type !== n.type}>
            {({ getFieldValue }) =>
              getFieldValue('type') === 'WEEKLY_PLAN' ? (
                <Form.Item label="Tuần số" name="weekNumber" rules={[{ required: true, message: 'Nhập tuần' }]}>
                  <InputNumber min={1} style={{ width: '100%' }} />
                </Form.Item>
              ) : null
            }
          </Form.Item>

          <Form.Item label="Lịch trình" name="scheduleMode" rules={[{ required: true }]}>
            <Radio.Group>
              <Radio.Button value="ABSOLUTE">Tuyệt đối</Radio.Button>
              <Radio.Button value="RELATIVE">Tương đối</Radio.Button>
              <Radio.Button value="NONE">Không lịch</Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Form.Item noStyle shouldUpdate={(p, n) => p.scheduleMode !== n.scheduleMode}>
            {({ getFieldValue }) => {
              const m = getFieldValue('scheduleMode') as AssignmentScheduleMode;
              if (m === 'ABSOLUTE') {
                return (
                  <Row gutter={12}>
                    <Col span={12}>
                      <Form.Item label="Bắt đầu" name="startsAt">
                        <DatePicker showTime style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label="Hạn / Đóng" name="endsAt">
                        <DatePicker showTime style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                  </Row>
                );
              }
              if (m === 'RELATIVE') {
                return (
                  <>
                    <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 8 }}>
                      Tính từ ngày khai giảng của mỗi lớp. VD: <code>0</code> = ngày khai giảng,{' '}
                      <code>7</code> = một tuần sau, <code>14</code> = hai tuần sau.
                    </Typography.Paragraph>
                    <Row gutter={12}>
                      <Col span={12}>
                        <Form.Item label="Mở (số ngày từ khai giảng)" name="offsetStartDays">
                          <InputNumber min={0} style={{ width: '100%' }} placeholder="VD: 0" />
                        </Form.Item>
                      </Col>
                      <Col span={12}>
                        <Form.Item label="Hạn (số ngày từ khai giảng)" name="offsetEndDays">
                          <InputNumber min={0} style={{ width: '100%' }} placeholder="VD: 7" />
                        </Form.Item>
                      </Col>
                    </Row>
                  </>
                );
              }
              return (
                <Typography.Paragraph type="secondary">
                  Không có lịch — học viên có thể làm bất kỳ lúc nào (phù hợp PRACTICE_POOL).
                </Typography.Paragraph>
              );
            }}
          </Form.Item>

          <Form.Item noStyle shouldUpdate={(p, n) => p.type !== n.type}>
            {({ getFieldValue }) =>
              getFieldValue('type') === 'ASSIGNMENT' ? (
                <Form.Item label="Bắt buộc" name="isRequired" valuePropName="checked">
                  <Switch />
                </Form.Item>
              ) : null
            }
          </Form.Item>

          <Form.Item label="Thứ tự hiển thị" name="orderIndex" initialValue={0}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="Ghi chú" name="note">
            <Input.TextArea rows={3} />
          </Form.Item>
        </Form>
      </Drawer>

      {/* Drawer week */}
      <Drawer
        title={wDrawer.editing ? `Sửa tuần ${wDrawer.editing.weekNumber}` : 'Thêm tuần mới'}
        width={560}
        open={wDrawer.open}
        onClose={() => setWDrawer({ open: false })}
        extra={
          <Space>
            <Button onClick={() => setWDrawer({ open: false })}>Huỷ</Button>
            <Button type="primary" onClick={submitW}>
              {wDrawer.editing ? 'Lưu' : 'Tạo'}
            </Button>
          </Space>
        }
      >
        <Form form={wForm} layout="vertical">
          <Form.Item label="Tuần số" name="weekNumber" rules={[{ required: true, message: 'Nhập số tuần' }]}>
            <InputNumber min={1} style={{ width: '100%' }} disabled={!!wDrawer.editing} />
          </Form.Item>
          <Form.Item label="Tiêu đề" name="title" rules={[{ required: true, message: 'Nhập tiêu đề' }]}>
            <Input placeholder="VD: Tuần 1: Phương trình bậc 2" />
          </Form.Item>
          <Form.Item label="Mô tả" name="description">
            <Input.TextArea rows={3} />
          </Form.Item>

          <Form.Item label="Lịch trình" name="scheduleMode" rules={[{ required: true }]}>
            <Radio.Group>
              <Radio.Button value="RELATIVE">Tương đối (mặc định)</Radio.Button>
              <Radio.Button value="ABSOLUTE">Tuyệt đối</Radio.Button>
            </Radio.Group>
          </Form.Item>

          <Form.Item noStyle shouldUpdate={(p, n) => p.scheduleMode !== n.scheduleMode}>
            {({ getFieldValue }) => {
              const m = getFieldValue('scheduleMode') as AssignmentScheduleMode;
              if (m === 'ABSOLUTE') {
                return (
                  <Row gutter={12}>
                    <Col span={12}>
                      <Form.Item label="Bắt đầu" name="startsAt" rules={[{ required: true }]}>
                        <DatePicker showTime style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col span={12}>
                      <Form.Item label="Kết thúc" name="endsAt" rules={[{ required: true }]}>
                        <DatePicker showTime style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                  </Row>
                );
              }
              return (
                <Row gutter={12}>
                  <Col span={12}>
                    <Form.Item label="Bắt đầu (số ngày từ khai giảng)" name="offsetStartDays">
                      <InputNumber min={0} style={{ width: '100%' }} placeholder="auto = (tuần-1)*7" />
                    </Form.Item>
                  </Col>
                  <Col span={12}>
                    <Form.Item label="Kết thúc (số ngày từ khai giảng)" name="offsetEndDays">
                      <InputNumber min={0} style={{ width: '100%' }} placeholder="auto = tuần*7" />
                    </Form.Item>
                  </Col>
                </Row>
              );
            }}
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
}
