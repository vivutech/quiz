'use client';

import {
  BookOutlined,
  DeleteOutlined,
  EditOutlined,
  LoadingOutlined,
  PartitionOutlined,
  PlusOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  TeamOutlined,
  UploadOutlined,
} from '@ant-design/icons';
import {
  App,
  Avatar,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
} from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { DashboardActionBar } from '@/components/DashboardActionBar';
import { apiFetch } from '@/lib/api';
import { bindAntTablePagination, createSttColumn } from '@/lib/table-stt';
import {
  TOPIC_COVER_ACCEPT_ATTR,
  TOPIC_COVER_MAX_BYTES,
  TOPIC_COVER_MIME_ALLOWLIST,
} from '@/lib/topic-cover';
import { TopicIcon } from '@/components/TopicIcon';
import { TopicIconPicker } from '@/components/TopicIconPicker';
import { ChaptersManager } from '@/components/ChaptersManager';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import type { CategoryRow, TopicRow, TopicStatus } from '@/models';

const STATUS_LABELS: Record<TopicStatus, { label: string; color: string }> = {
  ACTIVE:   { label: 'ACTIVE',   color: 'green' },
  HIDDEN:   { label: 'HIDDEN',   color: 'orange' },
  ARCHIVED: { label: 'ARCHIVED', color: 'red' },
};

export default function TopicsPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const [rows, setRows] = useState<TopicRow[]>([]);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TopicRow | null>(null);
  const [searchText, setSearchText] = useState('');
  const [filterCategoryId, setFilterCategoryId] = useState<string | undefined>();
  const [filterStatus, setFilterStatus] = useState<TopicStatus | undefined>();
  const [tablePg, setTablePg] = useState({ current: 1, pageSize: 12 });

  // Phase 3 — ChaptersManager drawer state
  const [chaptersTarget, setChaptersTarget] = useState<TopicRow | null>(null);

  // Cover-image state for the edit modal — separate from form values so we
  // can keep the preview URL while the user is still editing other fields.
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);

  const [form] = Form.useForm();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['topics:write']);
  const canDelete = hasPerms(['topics:delete']);

  const loadCats = useCallback(async () => {
    const data = await apiFetch<CategoryRow[]>('/categories');
    setCategories(data);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<TopicRow[]>('/topics');
      setRows(data);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    loadCats().catch(() => undefined);
  }, [loadCats]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredRows = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return rows.filter((r) => {
      if (filterCategoryId && r.categoryId !== filterCategoryId) return false;
      if (filterStatus && r.status !== filterStatus) return false;
      if (q) {
        const inName = r.name.toLowerCase().includes(q);
        const inCode = (r.code || '').toLowerCase().includes(q);
        const inSlug = (r.slug || '').toLowerCase().includes(q);
        if (!inName && !inCode && !inSlug) return false;
      }
      return true;
    });
  }, [rows, searchText, filterCategoryId, filterStatus]);

  const hasFilters = !!(filterCategoryId || filterStatus || searchText.trim());

  /** Sync form + cover state after Modal opens — avoid resetFields/setFieldsValue
   *  before <Form> mounts. */
  useEffect(() => {
    if (!open) return;
    if (editing) {
      form.resetFields();
      form.setFieldsValue({
        name: editing.name,
        categoryId: editing.categoryId,
        code: editing.code ?? '',
        slug: editing.slug ?? '',
        description: editing.description ?? '',
        status: editing.status ?? 'ACTIVE',
        iconCode: editing.iconCode ?? undefined,
      });
      setCoverUrl(editing.imageUrl ?? null);
    } else {
      form.resetFields();
      form.setFieldsValue({ status: 'ACTIVE' });
      setCoverUrl(null);
    }
  }, [open, editing, form]);

  const openCreate = () => {
    setEditing(null);
    setOpen(true);
  };

  const openEdit = (r: TopicRow) => {
    setEditing(r);
    setOpen(true);
  };

  /**
   * Cover image upload via /storage/presign:
   *   1. Client-side mime + size check (AC-014 frontend layer).
   *   2. GET /storage/presign?key=...&contentType=... → presigned PUT URL.
   *   3. PUT the file directly to S3/MinIO.
   *   4. Set state with the public URL — saved on form submit.
   */
  const onPickCover = async (file: File) => {
    if (!TOPIC_COVER_MIME_ALLOWLIST.includes(file.type as (typeof TOPIC_COVER_MIME_ALLOWLIST)[number])) {
      message.error(`Chỉ chấp nhận ảnh JPG / PNG / WEBP / GIF`);
      return;
    }
    if (file.size > TOPIC_COVER_MAX_BYTES) {
      message.error('Ảnh > 2MB — vui lòng chọn ảnh nhỏ hơn');
      return;
    }
    setCoverUploading(true);
    try {
      const safeName = file.name.replace(/[^\w.-]/g, '_');
      const topicId = editing?.id || 'pending';
      const key = `topics/${topicId}/cover-${Date.now()}-${safeName}`;

      const presign = await apiFetch<{ uploadUrl: string; publicUrl?: string; key: string }>(
        `/storage/presign?key=${encodeURIComponent(key)}&contentType=${encodeURIComponent(file.type)}`,
      );

      const put = await fetch(presign.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type },
      });
      if (!put.ok) throw new Error(`Upload ${put.status}`);

      // Without a public URL the BE allowlist rejects the resulting imageUrl
      // on form submit (a bare S3 key fails @IsUrl). Fail here with a
      // clearer message instead of letting the user discover this on save.
      if (!presign.publicUrl) {
        throw new Error(
          'Hệ thống chưa cấu hình S3_PUBLIC_BASE_URL — không lấy được URL public. Liên hệ quản trị viên.',
        );
      }
      setCoverUrl(presign.publicUrl);
      message.success('Đã tải ảnh lên');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Upload thất bại');
    } finally {
      setCoverUploading(false);
    }
  };

  const onSubmit = async () => {
    const v = await form.validateFields();
    const codeRaw = typeof v.code === 'string' ? v.code.trim() : '';
    const codeNorm = codeRaw ? codeRaw.toUpperCase().replace(/\s+/g, '') : '';
    const payload: Record<string, unknown> = {
      categoryId: v.categoryId,
      name: typeof v.name === 'string' ? v.name.trim() : v.name,
      code: editing ? codeNorm || null : codeNorm,
    };
    if (editing) {
      // Only send extended fields on update — create endpoint doesn't accept
      // them yet (admin sets cover/description after creating shell).
      if (typeof v.slug === 'string') {
        const s = v.slug.trim().toLowerCase();
        if (s) payload.slug = s;
      }
      if (typeof v.description === 'string') {
        payload.description = v.description.trim();
      }
      if (v.status) payload.status = v.status;
      if (coverUrl !== editing.imageUrl) {
        payload.imageUrl = coverUrl ?? '';
      }
      // iconCode: undefined → bỏ chọn → server clear (gửi "")
      if (v.iconCode !== undefined || editing.iconCode != null) {
        payload.iconCode = typeof v.iconCode === 'string' && v.iconCode ? v.iconCode : '';
      }
    }
    try {
      if (editing) {
        await apiFetch(`/topics/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        message.success('Đã cập nhật');
      } else {
        await apiFetch('/topics', { method: 'POST', body: JSON.stringify(payload) });
        message.success('Đã tạo');
      }
      setOpen(false);
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const onDelete = (r: TopicRow) => {
    const followers = r._count?.followers ?? r.followerCount ?? 0;
    Modal.confirm({
      title: 'Xóa môn học?',
      content:
        followers > 0
          ? `${r.name} — đang có ${followers} người theo dõi. Cân nhắc đặt status=ARCHIVED thay vì xoá để giữ data lịch sử.`
          : r.name,
      okType: 'danger',
      onOk: async () => {
        await apiFetch(`/topics/${r.id}`, { method: 'DELETE' });
        message.success('Đã xóa');
        load();
      },
    });
  };

  return (
    <>
      <DashboardListShell
        icon={<BookOutlined />}
        title="Môn học"
        description="Môn học thuộc lĩnh vực; dùng khi soạn câu hỏi và gắn với đề thi. Học viên có thể theo dõi để cá nhân hoá nội dung."
        headerExtra={
          <>
            <Button icon={<ReloadOutlined />} onClick={() => load()}>
              Làm mới
            </Button>
            {canWrite ? (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                Thêm môn học
              </Button>
            ) : null}
          </>
        }
        filters={
          <Space wrap style={{ width: '100%' }}>
            <Input.Search
              allowClear
              placeholder="Tìm theo tên / mã / slug…"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 280, maxWidth: '100%' }}
            />
            <Select
              allowClear
              placeholder="Lọc danh mục"
              style={{ width: 220 }}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              value={filterCategoryId}
              onChange={setFilterCategoryId}
              showSearch
              optionFilterProp="label"
            />
            <Select
              allowClear
              placeholder="Trạng thái"
              style={{ width: 160 }}
              options={[
                { value: 'ACTIVE',   label: 'ACTIVE'   },
                { value: 'HIDDEN',   label: 'HIDDEN'   },
                { value: 'ARCHIVED', label: 'ARCHIVED' },
              ]}
              value={filterStatus}
              onChange={(v) => setFilterStatus(v as TopicStatus | undefined)}
            />
            {hasFilters ? (
              <Button
                type="link"
                size="small"
                onClick={() => {
                  setSearchText('');
                  setFilterCategoryId(undefined);
                  setFilterStatus(undefined);
                }}
                style={{ padding: 0 }}
              >
                Xóa bộ lọc
              </Button>
            ) : null}
          </Space>
        }
      >
        <Table<TopicRow>
          rowKey="id"
          loading={loading}
          dataSource={filteredRows}
          size="middle"
          scroll={{ x: 980 }}
          pagination={bindAntTablePagination(tablePg, setTablePg, {
            showSizeChanger: true,
            pageSizeOptions: ['12', '24', '48'],
            showTotal: (total) => `${total} môn học`,
          })}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  hasFilters
                    ? 'Không có môn học khớp bộ lọc — thử xóa bộ lọc hoặc đổi từ khoá.'
                    : 'Chưa có môn học — nhấn Thêm môn học.'
                }
              />
            ),
          }}
          columns={[
            createSttColumn<TopicRow>(tablePg),
            {
              title: 'Ảnh',
              key: 'cover',
              width: 64,
              render: (_, r) =>
                // Ưu tiên ảnh cover; fallback icon đại diện; cuối cùng là gạch ngang.
                r.imageUrl ? (
                  <Avatar
                    shape="square"
                    size={40}
                    src={r.imageUrl}
                    style={{ borderRadius: 8 }}
                  />
                ) : r.iconCode ? (
                  <Avatar
                    shape="square"
                    size={40}
                    style={{
                      background: 'rgba(29,143,207,0.08)',
                      color: '#1d8fcf',
                      borderRadius: 8,
                    }}
                  >
                    <TopicIcon code={r.iconCode} size={22} color="#1d8fcf" />
                  </Avatar>
                ) : (
                  <Avatar
                    shape="square"
                    size={40}
                    style={{ background: '#f1f5f9', color: '#64748b', borderRadius: 8 }}
                  >
                    —
                  </Avatar>
                ),
            },
            {
              title: 'Mã (code)',
              dataIndex: 'code',
              key: 'code',
              width: 130,
              ellipsis: true,
              render: (c: string | null) => c || '—',
            },
            {
              title: 'Tên',
              dataIndex: 'name',
              key: 'name',
              ellipsis: true,
              render: (_v, r) => (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <span style={{ fontWeight: 500 }}>{r.name}</span>
                  {r.slug ? (
                    <span style={{ fontSize: 11, color: '#64748b' }}>/{r.slug}</span>
                  ) : null}
                </div>
              ),
            },
            {
              title: 'Danh mục',
              key: 'cat',
              ellipsis: true,
              render: (_, r) => r.category?.name || '—',
            },
            {
              title: 'Trạng thái',
              key: 'status',
              width: 110,
              render: (_, r) => {
                const s = r.status ?? 'ACTIVE';
                const meta = STATUS_LABELS[s];
                return <Tag color={meta.color}>{meta.label}</Tag>;
              },
            },
            {
              title: (
                <span>
                  <PartitionOutlined /> Chương
                </span>
              ),
              key: 'chapters',
              width: 110,
              align: 'center',
              sorter: (a, b) => (a._count?.chapters ?? 0) - (b._count?.chapters ?? 0),
              render: (_, r) => {
                const n = r._count?.chapters ?? 0;
                return (
                  <Link href={`/dashboard/topics/${r.id}`} prefetch={false}>
                    <Button
                      size="small"
                      type="link"
                      style={{ padding: 0, fontVariantNumeric: 'tabular-nums' }}
                    >
                      {n} chương →
                    </Button>
                  </Link>
                );
              },
            },
            {
              title: (
                <span>
                  <QuestionCircleOutlined /> Câu hỏi
                </span>
              ),
              key: 'questions',
              width: 100,
              align: 'right',
              sorter: (a, b) => (a._count?.questions ?? 0) - (b._count?.questions ?? 0),
              render: (_, r) => (
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {(r._count?.questions ?? 0).toLocaleString('vi-VN')}
                </span>
              ),
            },
            {
              title: (
                <span>
                  <TeamOutlined /> Followers
                </span>
              ),
              key: 'followers',
              width: 110,
              align: 'right',
              sorter: (a, b) =>
                (a._count?.followers ?? a.followerCount ?? 0) -
                (b._count?.followers ?? b.followerCount ?? 0),
              render: (_, r) => {
                const n = r._count?.followers ?? r.followerCount ?? 0;
                return (
                  <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {n.toLocaleString('vi-VN')}
                  </span>
                );
              },
            },
            ...(true
              ? [
                  {
                    title: 'Thao tác',
                    key: 'actions',
                    width: 120,
                    fixed: 'right' as const,
                    render: (_: unknown, r: TopicRow) => (
                      <DashboardActionBar
                        items={[
                          {
                            key: 'detail',
                            tooltip: 'Vào trang chi tiết môn (chương + câu hỏi)',
                            icon: <PartitionOutlined style={{ fontSize: 15 }} />,
                            onClick: () => router.push(`/dashboard/topics/${r.id}`),
                            tone: 'emerald' as const,
                          },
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
      </DashboardListShell>

      <Modal
        title={editing ? 'Sửa môn học' : 'Thêm môn học'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={onSubmit}
        destroyOnHidden
        forceRender
        okText={editing ? 'Cập nhật' : 'Tạo mới'}
        okButtonProps={{ disabled: !canWrite || coverUploading }}
        width={640}
      >
        <Form form={form} layout="vertical" requiredMark="optional">
          <Form.Item
            name="categoryId"
            label="Danh mục"
            rules={[{ required: true, message: 'Chọn danh mục' }]}
          >
            <Select
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
              placeholder="Chọn danh mục"
              showSearch
              optionFilterProp="label"
            />
          </Form.Item>
          <Form.Item
            name="code"
            label="Mã môn học (TOPIC_CODE)"
            rules={[
              { required: true, message: 'Nhập mã môn học' },
              {
                validator(_: unknown, value: unknown) {
                  const s = typeof value === 'string' ? value.trim() : '';
                  if (!s) return Promise.reject(new Error('Nhập mã môn học'));
                  const n = s.toUpperCase().replace(/\s+/g, '');
                  if (n.length < 2 || n.length > 32) {
                    return Promise.reject(new Error('Độ dài mã: 2–32 ký tự'));
                  }
                  if (!/^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(n)) {
                    return Promise.reject(
                      new Error('Chỉ chữ A–Z, số và gạch nối giữa các cụm (vd ATGT, PCCC-LUAT)'),
                    );
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input
              placeholder="VD: ATGT, PCCC-LUAT"
              style={{ textTransform: 'uppercase' }}
              allowClear
            />
          </Form.Item>
          <Form.Item name="name" label="Tên môn học" rules={[{ required: true, message: 'Nhập tên' }]}>
            <Input placeholder="Tên môn học" />
          </Form.Item>

          {/* Phase 1+ extended fields — only meaningful on update path. */}
          {editing && (
            <>
              <Form.Item
                name="slug"
                label="Slug (URL)"
                tooltip="lowercase, dash-separated. Để trống = giữ slug auto-sinh."
                rules={[
                  {
                    pattern: /^[a-z0-9]+(-[a-z0-9]+)*$/,
                    message: 'Slug chỉ chứa a-z, 0-9, dấu gạch giữa các cụm',
                  },
                ]}
              >
                <Input placeholder="vd: bao-hiem-nhan-tho" allowClear />
              </Form.Item>

              <Form.Item
                name="description"
                label="Mô tả"
                tooltip="Hiển thị ở picker chọn môn học và topic detail page."
              >
                <Input.TextArea
                  rows={3}
                  maxLength={2000}
                  showCount
                  placeholder="Mô tả ngắn về môn học (1-3 câu)..."
                />
              </Form.Item>

              <Form.Item label="Ảnh cover" tooltip="JPG / PNG / WEBP / GIF — tối đa 2MB.">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {coverUrl ? (
                    <Avatar
                      shape="square"
                      size={64}
                      src={coverUrl}
                      style={{ borderRadius: 10, border: '1px solid #e5e7eb' }}
                    />
                  ) : (
                    <Avatar
                      shape="square"
                      size={64}
                      style={{
                        background: '#f1f5f9',
                        color: '#64748b',
                        borderRadius: 10,
                        fontSize: 24,
                      }}
                    >
                      🖼️
                    </Avatar>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <input
                      type="file"
                      id="topic-cover-input"
                      accept={TOPIC_COVER_ACCEPT_ATTR}
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onPickCover(f);
                        e.target.value = '';
                      }}
                    />
                    <Space>
                      <Button
                        icon={coverUploading ? <LoadingOutlined /> : <UploadOutlined />}
                        loading={coverUploading}
                        onClick={() => document.getElementById('topic-cover-input')?.click()}
                      >
                        {coverUrl ? 'Thay ảnh' : 'Tải ảnh lên'}
                      </Button>
                      {coverUrl && (
                        <Button danger type="link" size="small" onClick={() => setCoverUrl(null)}>
                          Xoá ảnh
                        </Button>
                      )}
                    </Space>
                    {coverUrl && (
                      <span
                        style={{
                          fontSize: 11,
                          color: '#64748b',
                          maxWidth: 360,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {coverUrl}
                      </span>
                    )}
                  </div>
                </div>
              </Form.Item>

              <Form.Item
                name="iconCode"
                label="Icon đại diện"
                tooltip="Hiển thị inline cho topic (avatar nhỏ trong list/picker). Để trống để dùng emoji 📚 mặc định."
              >
                <TopicIconPicker />
              </Form.Item>

              <Form.Item
                name="status"
                label="Trạng thái"
                tooltip="ACTIVE: hiển thị mọi nơi · HIDDEN: ẩn khỏi picker (deep-link vẫn hoạt động) · ARCHIVED: ẩn hoàn toàn + force-unfollow tất cả followers."
              >
                <Select
                  options={[
                    { value: 'ACTIVE',   label: <Tag color="green">ACTIVE</Tag>   },
                    { value: 'HIDDEN',   label: <Tag color="orange">HIDDEN</Tag>  },
                    { value: 'ARCHIVED', label: <Tag color="red">ARCHIVED</Tag>   },
                  ]}
                />
              </Form.Item>
            </>
          )}
        </Form>
      </Modal>

      {/* Phase 3 — Chapters drawer */}
      {chaptersTarget && (
        <ChaptersManager
          open={!!chaptersTarget}
          onClose={() => setChaptersTarget(null)}
          subjectId={chaptersTarget.id}
          subjectName={chaptersTarget.name}
        />
      )}
    </>
  );
}
