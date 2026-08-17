'use client';

import {
  ApartmentOutlined,
  ArrowLeftOutlined,
  BarChartOutlined,
  DeleteOutlined,
  EditOutlined,
  HistoryOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  TeamOutlined,
  UserAddOutlined,
  UserDeleteOutlined,
} from '@ant-design/icons';
import {
  App,
  Badge,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CourseContentManager } from '@/components/courses/CourseContentManager';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type {
  ClassDetail,
  ClassRow,
  CourseDetail,
  CourseLevelBand,
  CourseLevelHistoryEntry,
  CourseUserOpt,
  LevelOption,
} from '@/models';

const LEVEL_CHANGE_TYPE_VI: Record<string, string> = {
  PLACEMENT: 'Xếp lớp lần đầu',
  PROMOTE: 'Lên Level',
  DEMOTE: 'Xuống Level',
  KEEP: 'Giữ nguyên',
  MANUAL: 'HR gán tay',
};

const LEVEL_CHANGE_TYPE_COLOR: Record<string, string> = {
  PLACEMENT: 'blue',
  PROMOTE: 'success',
  DEMOTE: 'error',
  KEEP: 'default',
  MANUAL: 'purple',
};

const C = {
  primary: '#1d8fcf',
  violet: '#7c3aed',
  emerald: '#059669',
  ink: 'rgba(0, 0, 0, 0.88)',
};

type ClassFormShape = {
  name: string;
  description?: string;
  range?: [Dayjs | null, Dayjs | null] | null;
  status: 'ACTIVE' | 'ARCHIVED';
};

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  ARCHIVED: 'Đã lưu trữ',
};

const fmtDate = (v?: string | null) => (v ? dayjs(v).format('DD/MM/YYYY') : '—');

export default function CourseDetailPage() {
  const params = useParams<{ id: string }>();
  const courseId = params?.id;
  const { message } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  // Reuse RBAC keys from departments domain.
  const canWrite = hasPerms(['departments:write']);
  const canDelete = hasPerms(['departments:delete']);
  const canReadUsers = hasPerms(['users:read']);
  const canWriteUsers = hasPerms(['users:write']);

  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [loading, setLoading] = useState(false);
  /** Khoá dùng trục Level thay cho Lớp → ẩn toàn bộ UI Lớp học của khoá này. */
  const isLevelMode = course?.progressionMode === 'LEVEL';

  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [classTablePg, setClassTablePg] = useState({ current: 1, pageSize: 12 });
  const [memberTablePg, setMemberTablePg] = useState({ current: 1, pageSize: 12 });

  const [users, setUsers] = useState<CourseUserOpt[]>([]);
  const [levels, setLevels] = useState<LevelOption[]>([]);

  // ── Phase 2 (Level axis) — gán Level cho thành viên khoá ────────────────
  const [assignLevelOpen, setAssignLevelOpen] = useState(false);
  const [assignLevelTarget, setAssignLevelTarget] = useState<{ id: string; fullName: string } | null>(null);
  const [assignLevelValue, setAssignLevelValue] = useState<string | undefined>();
  const [assignLevelSaving, setAssignLevelSaving] = useState(false);

  const [editClassOpen, setEditClassOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRow | null>(null);
  const [classForm] = Form.useForm<ClassFormShape>();
  const [savingClass, setSavingClass] = useState(false);

  const [memberDrawerOpen, setMemberDrawerOpen] = useState(false);
  const [memberClass, setMemberClass] = useState<ClassDetail | null>(null);
  const [memberLoading, setMemberLoading] = useState(false);
  const [addMemberSelected, setAddMemberSelected] = useState<string[]>([]);
  const [searchAdd, setSearchAdd] = useState('');

  const loadCourse = useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    try {
      const d = await apiFetch<CourseDetail>(`/courses/${courseId}`);
      setCourse(d);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được khoá học');
    } finally {
      setLoading(false);
    }
  }, [courseId, message]);

  const loadClasses = useCallback(async () => {
    if (!courseId) return;
    setClassesLoading(true);
    try {
      const data = await apiFetch<ClassRow[]>(`/classes?courseId=${courseId}`);
      setClasses(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được danh sách lớp');
    } finally {
      setClassesLoading(false);
    }
  }, [courseId, message]);

  const loadUsers = useCallback(async () => {
    if (!canReadUsers) return;
    try {
      const data = await apiFetch<CourseUserOpt[]>('/users');
      setUsers(data);
    } catch {
      setUsers([]);
    }
  }, [canReadUsers]);

  const loadLevels = useCallback(async () => {
    try {
      const data = await apiFetch<LevelOption[]>('/levels');
      setLevels([...data].sort((a, b) => a.orderIndex - b.orderIndex));
    } catch {
      setLevels([]);
    }
  }, []);

  // ── Phase 3 (Level axis) — thang điểm→Level + lịch sử lên/xuống ─────────
  const [levelBands, setLevelBands] = useState<CourseLevelBand[]>([]);
  const [levelBandsLoading, setLevelBandsLoading] = useState(false);
  const [levelBandsSaving, setLevelBandsSaving] = useState(false);
  const [levelBandDraft, setLevelBandDraft] = useState<Record<string, number | null>>({});
  const [levelHistory, setLevelHistory] = useState<CourseLevelHistoryEntry[]>([]);
  const [levelHistoryLoading, setLevelHistoryLoading] = useState(false);
  const [levelHistoryTablePg, setLevelHistoryTablePg] = useState({ current: 1, pageSize: 12 });

  const loadLevelBands = useCallback(async () => {
    if (!courseId) return;
    setLevelBandsLoading(true);
    try {
      const data = await apiFetch<CourseLevelBand[]>(`/courses/${courseId}/level-bands`);
      setLevelBands(data);
      setLevelBandDraft(Object.fromEntries(data.map((b) => [b.levelId, Number(b.minPercent)])));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được thang điểm→Level');
    } finally {
      setLevelBandsLoading(false);
    }
  }, [courseId, message]);

  const loadLevelHistory = useCallback(async () => {
    if (!courseId) return;
    setLevelHistoryLoading(true);
    try {
      const data = await apiFetch<CourseLevelHistoryEntry[]>(`/courses/${courseId}/level-history`);
      setLevelHistory(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được lịch sử Level');
    } finally {
      setLevelHistoryLoading(false);
    }
  }, [courseId, message]);

  useEffect(() => {
    loadCourse();
    loadClasses();
    loadUsers();
    loadLevels();
    loadLevelBands();
    loadLevelHistory();
  }, [loadCourse, loadClasses, loadUsers, loadLevels, loadLevelBands, loadLevelHistory]);

  const saveLevelBands = async () => {
    if (!courseId) return;
    const bands = Object.entries(levelBandDraft)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([levelId, minPercent]) => ({ levelId, minPercent: minPercent as number }));
    setLevelBandsSaving(true);
    try {
      await apiFetch(`/courses/${courseId}/level-bands`, {
        method: 'PUT',
        body: JSON.stringify({ bands }),
      });
      message.success('Đã lưu thang điểm→Level');
      loadLevelBands();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được thang điểm→Level');
    } finally {
      setLevelBandsSaving(false);
    }
  };

  const openAssignLevel = (u: { id: string; fullName: string; level: { id: string } | null }) => {
    setAssignLevelTarget({ id: u.id, fullName: u.fullName });
    setAssignLevelValue(u.level?.id);
    setAssignLevelOpen(true);
  };

  const saveAssignLevel = async () => {
    if (!courseId || !assignLevelTarget || !assignLevelValue) return;
    setAssignLevelSaving(true);
    try {
      await apiFetch(`/courses/${courseId}/members/${assignLevelTarget.id}/level`, {
        method: 'PUT',
        body: JSON.stringify({ levelId: assignLevelValue }),
      });
      message.success('Đã gán Level');
      setAssignLevelOpen(false);
      loadCourse();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không gán được Level');
    } finally {
      setAssignLevelSaving(false);
    }
  };

  // ── Class create/edit modal ─────────────────────────────────────────────
  useEffect(() => {
    if (!editClassOpen) return;
    if (editingClass) {
      classForm.resetFields();
      classForm.setFieldsValue({
        name: editingClass.name,
        description: editingClass.description ?? '',
        range: [
          editingClass.startsAt ? dayjs(editingClass.startsAt) : null,
          editingClass.endsAt ? dayjs(editingClass.endsAt) : null,
        ],
        status: (editingClass.status as 'ACTIVE' | 'ARCHIVED') ?? 'ACTIVE',
      });
    } else {
      classForm.resetFields();
      classForm.setFieldsValue({ status: 'ACTIVE' });
    }
  }, [editClassOpen, editingClass, classForm]);

  const openCreateClass = () => {
    setEditingClass(null);
    setEditClassOpen(true);
  };

  const openEditClass = (r: ClassRow) => {
    setEditingClass(r);
    setEditClassOpen(true);
  };

  const onSaveClass = async () => {
    try {
      setSavingClass(true);
      const v = await classForm.validateFields();
      const basePayload = {
        name: v.name.trim(),
        description: v.description?.trim() || null,
        startsAt: v.range?.[0] ? v.range[0].toISOString() : null,
        endsAt: v.range?.[1] ? v.range[1].toISOString() : null,
        status: v.status,
      };
      if (editingClass) {
        await apiFetch(`/classes/${editingClass.id}`, {
          method: 'PATCH',
          body: JSON.stringify(basePayload),
        });
        message.success('Đã cập nhật lớp');
      } else {
        await apiFetch('/classes', {
          method: 'POST',
          body: JSON.stringify({ ...basePayload, courseId }),
        });
        message.success('Đã tạo lớp');
      }
      setEditClassOpen(false);
      setEditingClass(null);
      classForm.resetFields();
      loadClasses();
      loadCourse();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Lỗi');
    } finally {
      setSavingClass(false);
    }
  };

  const onDeleteClass = (r: ClassRow) => {
    Modal.confirm({
      title: 'Xoá lớp?',
      content:
        (r._count?.members ?? 0) > 0
          ? 'Lớp đang có học viên. Xoá có thể thất bại do ràng buộc dữ liệu.'
          : 'Thao tác không thể hoàn tác.',
      okText: 'Xoá',
      okType: 'danger',
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await apiFetch(`/classes/${r.id}`, { method: 'DELETE' });
          message.success('Đã xoá lớp');
          loadClasses();
          loadCourse();
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Không xoá được');
        }
      },
    });
  };

  // ── Member management ──────────────────────────────────────────────────
  const openMemberDrawer = async (r: ClassRow) => {
    setMemberDrawerOpen(true);
    setMemberClass(null);
    setAddMemberSelected([]);
    setSearchAdd('');
    setMemberLoading(true);
    try {
      const d = await apiFetch<ClassDetail>(`/classes/${r.id}`);
      setMemberClass(d);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được chi tiết lớp');
    } finally {
      setMemberLoading(false);
    }
  };

  const refreshMemberClass = async () => {
    if (!memberClass) return;
    try {
      const d = await apiFetch<ClassDetail>(`/classes/${memberClass.id}`);
      setMemberClass(d);
    } catch {
      // ignore
    }
    loadClasses();
  };

  const onAddMembers = async () => {
    if (!memberClass) return;
    if (!addMemberSelected.length) {
      message.warning('Chọn ít nhất một học viên');
      return;
    }
    try {
      setMemberLoading(true);
      await apiFetch(`/classes/${memberClass.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ userIds: addMemberSelected }),
      });
      message.success('Đã thêm thành viên');
      setAddMemberSelected([]);
      await refreshMemberClass();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không thêm được');
    } finally {
      setMemberLoading(false);
    }
  };

  const onRemoveMember = async (userId: string) => {
    if (!memberClass) return;
    try {
      setMemberLoading(true);
      await apiFetch(`/classes/${memberClass.id}/members`, {
        method: 'DELETE',
        body: JSON.stringify({ userIds: [userId] }),
      });
      message.success('Đã loại khỏi lớp');
      await refreshMemberClass();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không loại được');
    } finally {
      setMemberLoading(false);
    }
  };

  // Users available to add to a class: must belong to this course and not yet in the class.
  const availableForClass = useMemo(() => {
    if (!memberClass || !courseId) return [];
    const inClass = new Set((memberClass.members ?? []).map((m) => m.userId));
    const q = searchAdd.trim().toLowerCase();
    return users.filter((u) => {
      if (u.status !== 'ACTIVE') return false;
      if (u.courseId !== courseId) return false;
      if (inClass.has(u.id)) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    });
  }, [users, memberClass, courseId, searchAdd]);

  // ── Render ─────────────────────────────────────────────────────────────
  const headerExtra = (
    <Space size={10} wrap>
      <Link href="/dashboard/courses" prefetch={false}>
        <Button icon={<ArrowLeftOutlined />} style={{ borderRadius: 10 }}>
          Quay lại
        </Button>
      </Link>
      <Button
        icon={<ReloadOutlined />}
        onClick={() => {
          loadCourse();
          loadClasses();
        }}
        style={{
          borderRadius: 10,
          borderColor: 'rgba(29, 143, 207, 0.35)',
          color: C.primary,
          background: 'rgba(255,255,255,0.9)',
        }}
      >
        Làm mới
      </Button>
    </Space>
  );

  const classColumns = [
    createSttColumn<ClassRow>(classTablePg),
    {
      title: 'Tên lớp',
      dataIndex: 'name',
      ellipsis: true,
      render: (name: string) => (
        <Typography.Text strong style={{ color: C.ink }}>
          {name}
        </Typography.Text>
      ),
    },
    {
      title: 'Mô tả',
      dataIndex: 'description',
      ellipsis: true,
      render: (d: string | null) => d || <Typography.Text type="secondary">—</Typography.Text>,
    },
    {
      title: 'Bắt đầu',
      dataIndex: 'startsAt',
      width: 120,
      render: fmtDate,
    },
    {
      title: 'Kết thúc',
      dataIndex: 'endsAt',
      width: 120,
      render: fmtDate,
    },
    {
      title: 'Học viên',
      dataIndex: ['_count', 'members'],
      align: 'center' as const,
      width: 110,
      render: (n: number) => (
        <Tag
          style={{
            margin: 0,
            borderRadius: 999,
            padding: '2px 12px',
            fontWeight: 600,
            border: 'none',
            background: 'rgba(29,143,207,0.12)',
            color: C.primary,
          }}
        >
          {n ?? 0} người
        </Tag>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (s: string) => (
        <Tag color={s === 'ACTIVE' ? 'success' : 'default'} style={{ borderRadius: 6, margin: 0 }}>
          {STATUS_LABEL[s] ?? s}
        </Tag>
      ),
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: 220,
      fixed: 'right' as const,
      render: (_: unknown, r: ClassRow) => (
        <DashboardActionBar
          items={[
            {
              key: 'members',
              tooltip: 'Xem / quản lý thành viên',
              icon: <TeamOutlined style={{ fontSize: 15 }} />,
              onClick: () => openMemberDrawer(r),
              tone: 'primary' as const,
            },
            ...(canWrite
              ? [
                  {
                    key: 'edit',
                    tooltip: 'Sửa lớp',
                    icon: <EditOutlined style={{ fontSize: 15 }} />,
                    onClick: () => openEditClass(r),
                    tone: 'violet' as const,
                  },
                ]
              : []),
            ...(canDelete
              ? [
                  {
                    key: 'delete',
                    tooltip: 'Xoá lớp',
                    icon: <DeleteOutlined style={{ fontSize: 15 }} />,
                    onClick: () => onDeleteClass(r),
                    danger: true,
                    tone: 'danger' as const,
                  },
                ]
              : []),
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <DashboardListShell
        icon={<ApartmentOutlined />}
        title={course ? course.name : 'Khoá học'}
        description={
          course?.description ||
          (isLevelMode
            ? 'Quản lý Level và thành viên trong khoá.'
            : 'Quản lý lớp học và thành viên trong khoá.')
        }
        headerExtra={headerExtra}
      >
        {!course && loading ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Đang tải khoá học…" />
        ) : !course ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không tìm thấy khoá học" />
        ) : (
          <>
            <Card
              variant="borderless"
              style={{
                borderRadius: 14,
                marginBottom: 16,
                background: 'linear-gradient(145deg, rgba(29, 143, 207, 0.10) 0%, rgba(255, 255, 255, 0.98) 50%)',
                border: '1px solid rgba(29, 143, 207, 0.18)',
                boxShadow: '0 8px 28px rgba(29, 143, 207, 0.08)',
              }}
            >
              <Space wrap size={12} align="center">
                <Tag
                  style={{
                    margin: 0,
                    borderRadius: 999,
                    padding: '4px 14px',
                    fontWeight: 600,
                    border: 'none',
                    background: 'rgba(29, 143, 207, 0.12)',
                    color: C.primary,
                  }}
                >
                  {course._count.users} học viên
                </Tag>
                {isLevelMode ? (
                  <Tag
                    style={{
                      margin: 0,
                      borderRadius: 999,
                      padding: '4px 14px',
                      fontWeight: 600,
                      border: 'none',
                      background: 'rgba(8, 145, 178, 0.12)',
                      color: '#0891b2',
                    }}
                  >
                    Khoá chạy theo Level
                  </Tag>
                ) : (
                  <Tag
                    style={{
                      margin: 0,
                      borderRadius: 999,
                      padding: '4px 14px',
                      fontWeight: 600,
                      border: 'none',
                      background: 'rgba(124, 58, 237, 0.12)',
                      color: C.violet,
                    }}
                  >
                    {course._count.classes} lớp
                  </Tag>
                )}
              </Space>
            </Card>

            <Tabs
              defaultActiveKey={isLevelMode ? 'members' : 'classes'}
              items={[
                // Khoá chạy theo trục Level thì Level THAY THẾ vai trò của Lớp
                // — ẩn hẳn tab Lớp học khỏi khoá đó. Dữ liệu Lớp vẫn giữ
                // nguyên trong hệ thống cho các khối còn dùng Lớp thật.
                ...(isLevelMode
                  ? []
                  : [{
                  key: 'classes',
                  label: (
                    <Space size={6}>
                      <ApartmentOutlined />
                      Lớp học
                      <Badge count={classes.length} color={C.violet} showZero overflowCount={999} />
                    </Space>
                  ),
                  children: (
                    <>
                      <div style={{ marginBottom: 12, display: 'flex', justifyContent: 'flex-end' }}>
                        {canWrite ? (
                          <Button
                            type="primary"
                            icon={<PlusOutlined />}
                            onClick={openCreateClass}
                            style={{
                              borderRadius: 10,
                              fontWeight: 600,
                              border: 'none',
                              background: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
                              boxShadow: '0 6px 20px rgba(124, 58, 237, 0.32)',
                            }}
                          >
                            Tạo lớp mới
                          </Button>
                        ) : null}
                      </div>
                      <Table<ClassRow>
                        rowKey="id"
                        size="middle"
                        loading={classesLoading}
                        dataSource={classes}
                        scroll={{ x: 900 }}
                        pagination={bindAntTablePagination(classTablePg, setClassTablePg, {
                          showSizeChanger: true,
                          pageSizeOptions: ['12', '24', '48'],
                          showTotal: (total) => `${total} lớp`,
                        })}
                        locale={{
                          emptyText: (
                            <Empty
                              image={Empty.PRESENTED_IMAGE_SIMPLE}
                              description="Khoá học chưa có lớp nào."
                            />
                          ),
                        }}
                        columns={classColumns}
                      />
                    </>
                  ),
                }]),
                {
                  key: 'content',
                  label: (
                    <Space size={6}>
                      <ApartmentOutlined />
                      Lộ trình & Đề thi
                    </Space>
                  ),
                  children: <CourseContentManager courseId={course.id} />,
                },
                {
                  key: 'members',
                  label: (
                    <Space size={6}>
                      <TeamOutlined />
                      Thành viên khoá
                      <Badge count={course._count.users} color={C.primary} showZero overflowCount={9999} />
                    </Space>
                  ),
                  children: (
                    <Table
                      rowKey="id"
                      size="middle"
                      dataSource={course.users || []}
                      scroll={{ x: 600 }}
                      pagination={bindAntTablePagination(memberTablePg, setMemberTablePg, {
                        showSizeChanger: true,
                        pageSizeOptions: ['12', '24', '48'],
                        showTotal: (total) => `${total} học viên`,
                      })}
                      columns={[
                        createSttColumn<CourseDetail['users'][number]>(memberTablePg),
                        { title: 'Họ tên', dataIndex: 'fullName', ellipsis: true },
                        { title: 'Email', dataIndex: 'email', ellipsis: true },
                        { title: 'Vai trò', dataIndex: 'role', width: 110 },
                        {
                          title: 'Trạng thái',
                          dataIndex: 'status',
                          width: 140,
                          render: (s: string) => (
                            <Tag color={s === 'ACTIVE' ? 'success' : 'default'} style={{ borderRadius: 6, margin: 0 }}>
                              {s}
                            </Tag>
                          ),
                        },
                        {
                          title: 'Level',
                          key: 'level',
                          width: 200,
                          render: (_: unknown, u: CourseDetail['users'][number]) => (
                            <Space size={6}>
                              {u.level ? (
                                <Tag color="cyan" style={{ borderRadius: 6, margin: 0 }}>
                                  {u.level.code} — {u.level.name}
                                </Tag>
                              ) : (
                                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                  Chưa gán
                                </Typography.Text>
                              )}
                              {canWrite ? (
                                <Button size="small" type="link" onClick={() => openAssignLevel(u)} style={{ padding: 0 }}>
                                  Gán Level
                                </Button>
                              ) : null}
                            </Space>
                          ),
                        },
                      ]}
                      locale={{
                        emptyText: (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description="Khoá học chưa có học viên nào."
                          />
                        ),
                      }}
                    />
                  ),
                },
                {
                  key: 'level',
                  label: (
                    <Space size={6}>
                      <BarChartOutlined />
                      Level
                    </Space>
                  ),
                  children: (
                    <Space direction="vertical" size="large" style={{ width: '100%' }}>
                      <Card
                        size="small"
                        style={{ borderRadius: 12 }}
                        title={<Typography.Text strong>Thang điểm → Level</Typography.Text>}
                        extra={
                          canWrite ? (
                            <Button
                              type="primary"
                              size="small"
                              icon={<SaveOutlined />}
                              loading={levelBandsSaving}
                              onClick={saveLevelBands}
                              style={{ borderRadius: 8, fontWeight: 600 }}
                            >
                              Lưu
                            </Button>
                          ) : null
                        }
                      >
                        <Typography.Paragraph type="secondary" style={{ marginTop: -4, fontSize: 12 }}>
                          Dùng cho đề "Kiểm tra Level": khi học viên nộp bài, hệ thống so % điểm với mốc
                          thấp nhất thoả điều kiện (điểm ≥ mốc) trong bảng dưới để tính Level kết quả. Bỏ
                          trống Level nào không áp dụng. Chưa cấu hình đủ thì không publish được đề Kiểm
                          tra Level của khoá này.
                        </Typography.Paragraph>
                        {levelBandsLoading ? (
                          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Đang tải…" />
                        ) : (
                          <Table
                            rowKey="id"
                            size="small"
                            pagination={false}
                            dataSource={levels}
                            columns={[
                              {
                                title: 'Level',
                                key: 'level',
                                render: (_: unknown, l: LevelOption) => (
                                  <Tag color="cyan" style={{ borderRadius: 6, margin: 0 }}>
                                    {l.code} — {l.name}
                                  </Tag>
                                ),
                              },
                              {
                                title: 'Mốc điểm tối thiểu (%)',
                                key: 'minPercent',
                                width: 240,
                                render: (_: unknown, l: LevelOption) => (
                                  <InputNumber
                                    min={0}
                                    max={100}
                                    style={{ width: 140, borderRadius: 8 }}
                                    placeholder="Chưa áp dụng"
                                    disabled={!canWrite}
                                    value={levelBandDraft[l.id] ?? null}
                                    onChange={(v) =>
                                      setLevelBandDraft((prev) => ({ ...prev, [l.id]: v }))
                                    }
                                  />
                                ),
                              },
                            ]}
                            locale={{
                              emptyText: (
                                <Empty
                                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                                  description="Chưa có Level nào trong hệ thống."
                                />
                              ),
                            }}
                          />
                        )}
                      </Card>

                      <Card
                        size="small"
                        style={{ borderRadius: 12 }}
                        title={
                          <Space size={6}>
                            <HistoryOutlined />
                            <Typography.Text strong>Lịch sử lên/xuống Level</Typography.Text>
                          </Space>
                        }
                      >
                        <Table<CourseLevelHistoryEntry>
                          rowKey="id"
                          size="small"
                          loading={levelHistoryLoading}
                          dataSource={levelHistory}
                          scroll={{ x: 700 }}
                          pagination={bindAntTablePagination(levelHistoryTablePg, setLevelHistoryTablePg, {
                            showSizeChanger: true,
                            pageSizeOptions: ['12', '24', '48'],
                            showTotal: (total) => `${total} sự kiện`,
                          })}
                          columns={[
                            createSttColumn<CourseLevelHistoryEntry>(levelHistoryTablePg),
                            {
                              title: 'Thời gian',
                              dataIndex: 'createdAt',
                              width: 150,
                              render: (v: string) => dayjs(v).format('DD/MM/YYYY HH:mm'),
                            },
                            {
                              title: 'Học viên',
                              key: 'user',
                              render: (_: unknown, r: CourseLevelHistoryEntry) => (
                                <>
                                  <Typography.Text strong>{r.user.fullName}</Typography.Text>
                                  <br />
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    {r.user.email}
                                  </Typography.Text>
                                </>
                              ),
                            },
                            {
                              title: 'Từ Level',
                              key: 'fromLevel',
                              width: 130,
                              render: (_: unknown, r: CourseLevelHistoryEntry) =>
                                r.fromLevel ? (
                                  <Tag style={{ borderRadius: 6, margin: 0 }}>{r.fromLevel.code}</Tag>
                                ) : (
                                  <Typography.Text type="secondary">—</Typography.Text>
                                ),
                            },
                            {
                              title: 'Đến Level',
                              key: 'toLevel',
                              width: 130,
                              render: (_: unknown, r: CourseLevelHistoryEntry) => (
                                <Tag color="cyan" style={{ borderRadius: 6, margin: 0 }}>
                                  {r.toLevel.code}
                                </Tag>
                              ),
                            },
                            {
                              title: 'Loại thay đổi',
                              dataIndex: 'changeType',
                              width: 140,
                              render: (t: string) => (
                                <Tag color={LEVEL_CHANGE_TYPE_COLOR[t] ?? 'default'} style={{ borderRadius: 6, margin: 0 }}>
                                  {LEVEL_CHANGE_TYPE_VI[t] ?? t}
                                </Tag>
                              ),
                            },
                          ]}
                          locale={{
                            emptyText: (
                              <Empty
                                image={Empty.PRESENTED_IMAGE_SIMPLE}
                                description="Chưa có sự kiện lên/xuống Level nào."
                              />
                            ),
                          }}
                        />
                      </Card>
                    </Space>
                  ),
                },
              ]}
            />
          </>
        )}
      </DashboardListShell>

      <Modal
        title={editingClass ? 'Cập nhật lớp' : 'Tạo lớp mới'}
        open={editClassOpen}
        onCancel={() => {
          setEditClassOpen(false);
          setEditingClass(null);
        }}
        onOk={onSaveClass}
        okText={editingClass ? 'Lưu thay đổi' : 'Tạo'}
        confirmLoading={savingClass}
        destroyOnHidden
        forceRender
        okButtonProps={{
          disabled: !canWrite,
          style: {
            borderRadius: 10,
            fontWeight: 600,
            minWidth: 120,
            background: 'linear-gradient(135deg, #7c3aed 0%, #a855f7 100%)',
            border: 'none',
            boxShadow: '0 6px 18px rgba(124, 58, 237, 0.35)',
          },
        }}
        styles={{
          content: { borderRadius: 16, overflow: 'hidden' },
          header: { background: 'linear-gradient(90deg, rgba(124,58,237,0.08), transparent)' },
        }}
      >
        <Form form={classForm} layout="vertical" requiredMark="optional">
          <Form.Item name="name" label="Tên lớp" rules={[{ required: true, message: 'Nhập tên lớp' }]}>
            <Input placeholder="VD: Lớp A1 — K2026" style={{ borderRadius: 10 }} />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea rows={2} placeholder="Mô tả ngắn (tuỳ chọn)" style={{ borderRadius: 10 }} />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} md={16}>
              <Form.Item name="range" label="Khoảng thời gian">
                <DatePicker.RangePicker style={{ width: '100%', borderRadius: 10 }} format="DD/MM/YYYY" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="status"
                label="Trạng thái"
                rules={[{ required: true, message: 'Chọn trạng thái' }]}
                initialValue="ACTIVE"
              >
                <Select
                  options={[
                    { value: 'ACTIVE', label: STATUS_LABEL.ACTIVE },
                    { value: 'ARCHIVED', label: STATUS_LABEL.ARCHIVED },
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
      </Modal>

      <Drawer
        title={
          memberClass ? (
            <Space align="center" size={10}>
              <span
                style={{
                  width: 8,
                  height: 24,
                  borderRadius: 4,
                  background: 'linear-gradient(180deg, #7c3aed, #a855f7)',
                }}
              />
              <span>Thành viên — {memberClass.name}</span>
            </Space>
          ) : (
            'Thành viên lớp'
          )
        }
        open={memberDrawerOpen}
        onClose={() => {
          setMemberDrawerOpen(false);
          setMemberClass(null);
          setAddMemberSelected([]);
        }}
        width={720}
        destroyOnHidden
      >
        {memberLoading && !memberClass ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Đang tải…" />
        ) : !memberClass ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có dữ liệu" />
        ) : (
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <Card
              size="small"
              style={{
                borderRadius: 12,
                border: '1px solid rgba(124, 58, 237, 0.18)',
                background: 'linear-gradient(135deg, rgba(124,58,237,0.06), rgba(255,255,255,0.95))',
              }}
            >
              <Space wrap size={10}>
                <Tag color="purple" style={{ borderRadius: 999, margin: 0 }}>
                  {memberClass.members?.length ?? 0} thành viên
                </Tag>
                <Tag color={memberClass.status === 'ACTIVE' ? 'success' : 'default'} style={{ borderRadius: 999, margin: 0 }}>
                  {STATUS_LABEL[memberClass.status] ?? memberClass.status}
                </Tag>
                {memberClass.startsAt || memberClass.endsAt ? (
                  <Tag style={{ borderRadius: 999, margin: 0 }}>
                    {fmtDate(memberClass.startsAt)} → {fmtDate(memberClass.endsAt)}
                  </Tag>
                ) : null}
              </Space>
              {memberClass.description ? (
                <Typography.Paragraph type="secondary" style={{ marginTop: 8, marginBottom: 0 }}>
                  {memberClass.description}
                </Typography.Paragraph>
              ) : null}
            </Card>

            {canWrite && canReadUsers ? (
              <Card size="small" style={{ borderRadius: 12 }} title={<Typography.Text strong>Thêm học viên</Typography.Text>}>
                <Typography.Paragraph type="secondary" style={{ marginTop: -4, marginBottom: 8, fontSize: 12 }}>
                  Chỉ hiển thị tài khoản ACTIVE thuộc khoá này và chưa có trong lớp.
                </Typography.Paragraph>
                <Input.Search
                  allowClear
                  placeholder="Tìm theo tên hoặc email…"
                  value={searchAdd}
                  onChange={(e) => setSearchAdd(e.target.value)}
                  style={{ marginBottom: 8 }}
                />
                <div
                  style={{
                    borderRadius: 10,
                    padding: 12,
                    maxHeight: 260,
                    overflow: 'auto',
                    background: 'rgba(255, 255, 255, 0.85)',
                    border: '1px solid rgba(0, 0, 0, 0.06)',
                  }}
                >
                  {availableForClass.length === 0 ? (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Không có học viên khả dụng" />
                  ) : (
                    <Checkbox.Group
                      style={{ width: '100%' }}
                      value={addMemberSelected}
                      onChange={(v) => setAddMemberSelected(v as string[])}
                    >
                      <Space direction="vertical" size={8} style={{ width: '100%' }}>
                        {availableForClass.map((u) => (
                          <Checkbox key={u.id} value={u.id}>
                            <Typography.Text strong>{u.fullName}</Typography.Text>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              {' '}
                              ({u.email})
                            </Typography.Text>
                          </Checkbox>
                        ))}
                      </Space>
                    </Checkbox.Group>
                  )}
                </div>
                <Button
                  type="primary"
                  icon={<UserAddOutlined />}
                  loading={memberLoading}
                  disabled={addMemberSelected.length === 0}
                  onClick={onAddMembers}
                  style={{
                    marginTop: 12,
                    borderRadius: 10,
                    fontWeight: 600,
                    border: 'none',
                    background: 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)',
                    boxShadow: '0 6px 20px rgba(29, 143, 207, 0.32)',
                  }}
                >
                  Thêm vào lớp
                </Button>
              </Card>
            ) : null}

            <Card size="small" style={{ borderRadius: 12 }} title={<Typography.Text strong>Danh sách thành viên</Typography.Text>}>
              <Table
                rowKey={(r: any) => r.userId}
                size="small"
                pagination={{ pageSize: 10 }}
                dataSource={memberClass.members ?? []}
                columns={[
                  { title: 'Họ tên', dataIndex: ['user', 'fullName'], ellipsis: true },
                  { title: 'Email', dataIndex: ['user', 'email'], ellipsis: true },
                  { title: 'Vai trò', dataIndex: ['user', 'role'], width: 110 },
                  {
                    title: 'Trạng thái',
                    dataIndex: ['user', 'status'],
                    width: 120,
                    render: (s: string) => (
                      <Tag color={s === 'ACTIVE' ? 'success' : 'default'} style={{ borderRadius: 6, margin: 0 }}>
                        {s}
                      </Tag>
                    ),
                  },
                  ...(canWrite
                    ? [
                        {
                          title: 'Thao tác',
                          key: 'actions',
                          width: 110,
                          render: (_: unknown, r: any) => (
                            <Button
                              size="small"
                              danger
                              icon={<UserDeleteOutlined />}
                              loading={memberLoading}
                              onClick={() => onRemoveMember(r.userId)}
                            >
                              Loại
                            </Button>
                          ),
                        },
                      ]
                    : []),
                ]}
                locale={{
                  emptyText: (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Lớp chưa có thành viên." />
                  ),
                }}
              />
            </Card>
          </Space>
        )}
      </Drawer>

      {/* Phase 2 (Level axis) — gán Level cho 1 thành viên khoá */}
      <Modal
        title={`Gán Level — ${assignLevelTarget?.fullName ?? ''}`}
        open={assignLevelOpen}
        onCancel={() => setAssignLevelOpen(false)}
        onOk={saveAssignLevel}
        okText="Gán"
        confirmLoading={assignLevelSaving}
        okButtonProps={{ disabled: !assignLevelValue }}
        destroyOnHidden
      >
        <Select
          style={{ width: '100%' }}
          placeholder="Chọn Level"
          value={assignLevelValue}
          onChange={setAssignLevelValue}
          options={levels.map((l) => ({ value: l.id, label: `${l.code} — ${l.name}` }))}
        />
      </Modal>
    </>
  );
}
