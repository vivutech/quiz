'use client';

import {
  CalendarOutlined,
  CameraOutlined,
  CheckCircleFilled,
  CustomerServiceOutlined,
  EditOutlined,
  EnvironmentOutlined,
  FacebookFilled,
  FireFilled,
  GithubFilled,
  GlobalOutlined,
  KeyOutlined,
  LinkedinFilled,
  LoadingOutlined,
  PhoneOutlined,
  PictureFilled,
  StarFilled,
  TrophyFilled,
} from '@ant-design/icons';
import {
  App,
  Avatar,
  Button,
  Card,
  DatePicker,
  Divider,
  Drawer,
  Form,
  Input,
  Select,
  Skeleton,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch, getToken } from '@/lib/api';
import { ErrorState, PageShell } from '@/components/learn/shell';
import { MyFollowedTopicsSection } from '@/components/topics/MyFollowedTopicsSection';

// ── Types ─────────────────────────────────────────────────────────────────────

type SocialLinks = { facebook?: string; linkedin?: string; zalo?: string; github?: string };

type Me = {
  id: string; email: string; fullName: string; phone: string | null; role: string;
  status: string; courseId: string | null; course: { id: string; name: string } | null;
  classId?: string | null; class?: { id: string; name: string } | null;
  avatarUrl: string | null; coverUrl: string | null; bio: string | null;
  location: string | null; dateOfBirth: string | null; gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  website: string | null; socialLinks: SocialLinks | null; createdAt: string; updatedAt: string;
};

type Overview = {
  completedAttempts: number; avgScore: number; highestScore: number;
  totalTimeSpentMins: number; currentStreakDays: number;
};

// ── Constants ─────────────────────────────────────────────────────────────────

const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  STUDENT: { label: 'Học viên', color: 'blue' },
  TEACHER: { label: 'Giáo viên', color: 'green' },
  ADMIN: { label: 'Quản trị viên', color: 'red' },
};

const GENDER_LABELS: Record<string, string> = { MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác' };

const COVER_GRADIENTS = [
  'linear-gradient(135deg,#1e3a8a 0%,#2563eb 50%,#38bdf8 100%)',
  'linear-gradient(135deg,#065f46 0%,#059669 50%,#34d399 100%)',
  'linear-gradient(135deg,#7c2d12 0%,#ea580c 50%,#fb923c 100%)',
  'linear-gradient(135deg,#4c1d95 0%,#7c3aed 50%,#c4b5fd 100%)',
];

function pickGradient(id: string) {
  return COVER_GRADIENTS[id.charCodeAt(0) % COVER_GRADIENTS.length];
}

function fmtJoined(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', { month: 'long', year: 'numeric' });
}

function fmtBirthday(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_SIZE = 5 * 1024 * 1024;

// ── Image upload helper (server-side multipart) ───────────────────────────────

async function uploadImageFile(
  endpoint: string,   // e.g. '/users/me/avatar'
  file: File,
): Promise<{ avatarUrl?: string; coverUrl?: string; user: Me }> {
  const token = getToken();
  const fd = new FormData();
  fd.append('file', file);
  const base = typeof window !== 'undefined'
    ? `${window.location.origin}/api`
    : `http://127.0.0.1:3000/api`;
  const res = await fetch(`${base}${endpoint}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: fd,
  });
  const text = await res.text();
  if (!res.ok) {
    let msg = text;
    try { const j = JSON.parse(text); msg = Array.isArray(j.message) ? j.message.join(', ') : (j.message ?? text); } catch { /* ignore */ }
    throw new Error(msg || res.statusText);
  }
  return JSON.parse(text);
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatBadge({ icon, value, label, color }: { icon: React.ReactNode; value: string | number; label: string; color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '12px 8px', borderRadius: 12, background: `${color}18`, flex: 1, minWidth: 76 }}>
      <span style={{ fontSize: 20, color }}>{icon}</span>
      <span style={{ fontSize: 18, fontWeight: 800, color: '#1e293b', lineHeight: 1.1 }}>{value}</span>
      <span style={{ fontSize: 11, color: 'rgba(0,0,0,0.5)', textAlign: 'center', lineHeight: 1.2 }}>{label}</span>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
      <span style={{ color: 'rgba(0,0,0,0.4)', fontSize: 15, flexShrink: 0, width: 20, textAlign: 'center' }}>{icon}</span>
      <span style={{ color: 'rgba(0,0,0,0.5)', minWidth: 72, flexShrink: 0 }}>{label}</span>
      <span style={{ color: '#1e293b', fontWeight: 500, wordBreak: 'break-all' }}>{value}</span>
    </div>
  );
}

function SocialBtn({ href, icon, label, color }: { href: string; icon: React.ReactNode; label: string; color: string }) {
  const full = href.startsWith('http') ? href : `https://${href}`;
  return (
    <Tooltip title={label}>
      <a href={full} target="_blank" rel="noopener noreferrer" style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 36, height: 36, borderRadius: 10, background: `${color}18`, color, fontSize: 18, textDecoration: 'none',
      }}>
        {icon}
      </a>
    </Tooltip>
  );
}

// ── Image upload button — avatar ──────────────────────────────────────────────

function AvatarUploadBtn({ userId, onSuccess }: { userId: string; onSuccess: (me: Me) => void }) {
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handle = async (file: File) => {
    if (!ALLOWED_TYPES.includes(file.type)) { message.error('Chỉ chấp nhận ảnh JPG, PNG, WebP, GIF'); return; }
    if (file.size > MAX_SIZE) { message.error('Ảnh tối đa 5 MB'); return; }
    setUploading(true);
    try {
      const res = await uploadImageFile('/users/me/avatar', file);
      onSuccess(res.user);
      message.success('Đã cập nhật ảnh đại diện!');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Upload thất bại');
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        title="Đổi ảnh đại diện"
        style={{
          position: 'absolute', bottom: 2, right: 2, width: 28, height: 28, borderRadius: '50%',
          border: 'none', background: '#fff', boxShadow: '0 1px 6px rgba(0,0,0,0.25)',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 12, color: '#2563eb',
        }}
      >
        {uploading ? <LoadingOutlined /> : <CameraOutlined />}
      </button>
      <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handle(f); e.target.value = ''; }} />
    </>
  );
}

// ── Cover upload button ───────────────────────────────────────────────────────

function CoverUploadBtn({ onSuccess }: { onSuccess: (me: Me) => void }) {
  const { message } = App.useApp();
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handle = async (file: File) => {
    if (!ALLOWED_TYPES.includes(file.type)) { message.error('Chỉ chấp nhận ảnh JPG, PNG, WebP, GIF'); return; }
    if (file.size > MAX_SIZE) { message.error('Ảnh tối đa 5 MB'); return; }
    setUploading(true);
    try {
      const res = await uploadImageFile('/users/me/cover', file);
      onSuccess(res.user);
      message.success('Đã cập nhật ảnh bìa!');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Upload thất bại');
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <button
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        title="Đổi ảnh bìa"
        style={{
          position: 'absolute', top: 10, right: 10,
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '6px 12px', borderRadius: 8, border: 'none',
          background: 'rgba(0,0,0,0.45)', color: '#fff',
          backdropFilter: 'blur(4px)', cursor: 'pointer', fontSize: 13, fontWeight: 500,
        }}
      >
        {uploading ? <LoadingOutlined /> : <PictureFilled />}
        {uploading ? 'Đang tải…' : 'Đổi ảnh bìa'}
      </button>
      <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handle(f); e.target.value = ''; }} />
    </>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ProfilePage() {
  const { message } = App.useApp();
  const [me, setMe] = useState<Me | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [form] = Form.useForm();

  const [pwOpen, setPwOpen] = useState(false);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwForm] = Form.useForm();

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiFetch<Me>('/users/me'),
      apiFetch<{ overview: Overview }>('/attempts/me/results-summary').catch(() => null),
    ]).then(([meData, summary]) => {
      if (cancelled) return;
      setMe(meData);
      setOverview(summary?.overview ?? null);
    }).catch(() => {
      if (!cancelled) message.error('Không tải được hồ sơ');
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openEdit = useCallback(() => {
    if (!me) return;
    form.setFieldsValue({
      fullName: me.fullName,
      email: me.email,
      phone: me.phone ?? '',
      bio: me.bio ?? '',
      location: me.location ?? '',
      website: me.website ?? '',
      dateOfBirth: me.dateOfBirth ? dayjs(me.dateOfBirth) : null,
      gender: me.gender ?? undefined,
      facebook: me.socialLinks?.facebook ?? '',
      linkedin: me.socialLinks?.linkedin ?? '',
      zalo: me.socialLinks?.zalo ?? '',
      github: me.socialLinks?.github ?? '',
    });
    setEditOpen(true);
  }, [me, form]);

  const submitEdit = async () => {
    let vals: Record<string, unknown>;
    try {
      vals = await form.validateFields();
    } catch {
      return; // validation errors handled by form
    }
    setEditLoading(true);
    try {
      // Build payload — empty strings → omit field so backend treats as unchanged
      const clean = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);
      const payload = {
        fullName: vals.fullName as string,
        email: vals.email as string,
        phone: clean(vals.phone),
        bio: clean(vals.bio),
        location: clean(vals.location),
        website: clean(vals.website),
        gender: vals.gender || undefined,
        dateOfBirth: vals.dateOfBirth
          ? (vals.dateOfBirth as dayjs.Dayjs).format('YYYY-MM-DD')
          : undefined,
        socialLinks: {
          facebook: clean(vals.facebook) as string | undefined,
          linkedin: clean(vals.linkedin) as string | undefined,
          zalo: clean(vals.zalo) as string | undefined,
          github: clean(vals.github) as string | undefined,
        },
      };

      const updated = await apiFetch<Me>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setMe(updated);
      setEditOpen(false);
      message.success('Đã cập nhật hồ sơ!');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được hồ sơ');
    } finally {
      setEditLoading(false);
    }
  };

  const submitPassword = async () => {
    let vals: Record<string, string>;
    try {
      vals = await pwForm.validateFields() as Record<string, string>;
    } catch {
      return;
    }
    if (vals.newPassword !== vals.confirmPassword) {
      message.error('Mật khẩu xác nhận không khớp');
      return;
    }
    setPwLoading(true);
    try {
      await apiFetch('/users/me/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: vals.currentPassword, newPassword: vals.newPassword }),
      });
      pwForm.resetFields();
      setPwOpen(false);
      message.success('Đã đổi mật khẩu!');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Đổi mật khẩu thất bại');
    } finally {
      setPwLoading(false);
    }
  };

  if (loading) {
    return (
      <PageShell>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card style={{ borderRadius: 16 }} styles={{ body: { padding: 0 } }}>
            <Skeleton.Image active style={{ width: '100%', height: 160 }} />
            <div style={{ padding: '60px 24px 20px' }}>
              <Skeleton avatar={{ size: 80 }} active paragraph={{ rows: 2 }} />
            </div>
          </Card>
          <Skeleton active />
        </div>
      </PageShell>
    );
  }

  if (!me) {
    return (
      <PageShell>
        <ErrorState
          title="Không tải được hồ sơ"
          description="Vui lòng thử lại sau hoặc kiểm tra kết nối mạng."
          onRetry={() => window.location.reload()}
        />
      </PageShell>
    );
  }

  const roleInfo = ROLE_LABELS[me.role] ?? { label: me.role, color: 'default' };
  const hasSocials = me.socialLinks && Object.values(me.socialLinks).some(Boolean);
  const hasInfo = !!(me.phone || me.gender || me.dateOfBirth || me.location || me.website);

  return (
    <PageShell>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* ── Hero card ── */}
      <Card style={{ borderRadius: 16, overflow: 'hidden' }} styles={{ body: { padding: 0 } }}>
        {/* Cover */}
        <div style={{
          height: 180,
          background: me.coverUrl ? `url(${me.coverUrl}) center/cover no-repeat` : pickGradient(me.id),
          position: 'relative',
        }}>
          <CoverUploadBtn onSuccess={setMe} />
        </div>

        {/* Avatar + name */}
        <div style={{ padding: '0 24px 20px' }}>
          <div style={{ position: 'relative', display: 'inline-block', marginTop: -52 }}>
            <Avatar
              size={100}
              src={me.avatarUrl ?? undefined}
              style={{
                border: '4px solid #fff', background: '#2563eb', fontSize: 38,
                fontWeight: 700, boxShadow: '0 2px 14px rgba(0,0,0,0.15)', display: 'block',
              }}
            >
              {me.fullName[0]?.toUpperCase()}
            </Avatar>
            <AvatarUploadBtn userId={me.id} onSuccess={setMe} />
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginTop: 12, flexWrap: 'wrap', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Typography.Title level={3} style={{ margin: 0 }}>{me.fullName}</Typography.Title>
                <Tag color={roleInfo.color} style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}>
                  {roleInfo.label}
                </Tag>
                {me.status === 'ACTIVE' && (
                  <Tooltip title="Tài khoản đang hoạt động">
                    <CheckCircleFilled style={{ color: '#10b981', fontSize: 16 }} />
                  </Tooltip>
                )}
              </div>

              <div style={{ display: 'flex', gap: 14, marginTop: 6, flexWrap: 'wrap' }}>
                {me.course && (
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    🏢 {me.course.name}
                  </Typography.Text>
                )}
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  📅 Tham gia {fmtJoined(me.createdAt)}
                </Typography.Text>
                {me.location && (
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    📍 {me.location}
                  </Typography.Text>
                )}
              </div>

              {me.bio && (
                <Typography.Text style={{ display: 'block', marginTop: 10, fontSize: 14, color: '#475569', maxWidth: 540, lineHeight: 1.6 }}>
                  {me.bio}
                </Typography.Text>
              )}

              {(hasSocials || me.website) && (
                <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                  {me.socialLinks?.facebook && <SocialBtn href={me.socialLinks.facebook} icon={<FacebookFilled />} label="Facebook" color="#1877f2" />}
                  {me.socialLinks?.linkedin && <SocialBtn href={me.socialLinks.linkedin} icon={<LinkedinFilled />} label="LinkedIn" color="#0a66c2" />}
                  {me.socialLinks?.zalo && (
                    <SocialBtn href={`https://zalo.me/${me.socialLinks.zalo}`} icon={<span style={{ fontWeight: 800, fontSize: 12 }}>Z</span>} label="Zalo" color="#0068ff" />
                  )}
                  {me.socialLinks?.github && <SocialBtn href={me.socialLinks.github} icon={<GithubFilled />} label="GitHub" color="#24292e" />}
                  {me.website && <SocialBtn href={me.website} icon={<GlobalOutlined />} label={me.website} color="#64748b" />}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
              <Button icon={<EditOutlined />} onClick={openEdit}>Chỉnh sửa</Button>
              <Button icon={<KeyOutlined />} onClick={() => setPwOpen(true)}>Đổi mật khẩu</Button>
            </div>
          </div>
        </div>
      </Card>

      {/* ── Stats + Info ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 16 }}>
        {/* Stats */}
        <Card
          title={<span style={{ fontSize: 14, fontWeight: 600 }}>📊 Thống kê học tập</span>}
          style={{ borderRadius: 14 }}
          styles={{ body: { padding: 16 } }}
        >
          {overview ? (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <StatBadge icon={<TrophyFilled />} value={overview.completedAttempts} label="Lượt hoàn thành" color="#f59e0b" />
              <StatBadge icon={<StarFilled />} value={overview.avgScore.toFixed(2)} label="Điểm TB" color="#2563eb" />
              <StatBadge icon={<CheckCircleFilled />} value={overview.highestScore.toFixed(2)} label="Cao nhất" color="#10b981" />
              <StatBadge icon={<FireFilled />} value={`${overview.currentStreakDays}d`} label="Chuỗi học" color="#ef4444" />
            </div>
          ) : (
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              Hoàn thành ít nhất 1 đề để xem thống kê.
            </Typography.Text>
          )}
          <Divider style={{ margin: '14px 0' }} />
          <div style={{ display: 'flex', gap: 8 }}>
            <Link href="/learn/results" style={{ flex: 1 }}><Button block size="small">Kết quả học tập</Button></Link>
            <Link href="/learn/history" style={{ flex: 1 }}><Button block size="small">Lịch sử thi</Button></Link>
          </div>
        </Card>

        {/* Info */}
        <Card
          title={<span style={{ fontSize: 14, fontWeight: 600 }}>👤 Thông tin cá nhân</span>}
          style={{ borderRadius: 14 }}
          styles={{ body: { padding: 16 } }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <InfoRow icon="✉️" label="Email" value={me.email} />
            {me.phone && <InfoRow icon={<PhoneOutlined />} label="Điện thoại" value={me.phone} />}
            {me.gender && <InfoRow icon="⚧" label="Giới tính" value={GENDER_LABELS[me.gender] ?? me.gender} />}
            {me.dateOfBirth && <InfoRow icon={<CalendarOutlined />} label="Sinh nhật" value={fmtBirthday(me.dateOfBirth)} />}
            {me.location && <InfoRow icon={<EnvironmentOutlined />} label="Địa điểm" value={me.location} />}
            {me.website && (
              <InfoRow icon={<GlobalOutlined />} label="Website" value={
                <a href={me.website.startsWith('http') ? me.website : `https://${me.website}`}
                  target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb' }}>
                  {me.website.replace(/^https?:\/\//, '')}
                </a>
              } />
            )}
          </div>
          {!hasInfo && !hasSocials && (
            <Button type="dashed" block onClick={openEdit} style={{ marginTop: 10, borderRadius: 8 }}>
              + Hoàn thiện hồ sơ của bạn
            </Button>
          )}
        </Card>
      </div>

      {/* ── My Followed Topics ── */}
      <MyFollowedTopicsSection />

      {/* ── Support ── */}
      <Card style={{ borderRadius: 14, border: '1px dashed rgba(29,143,207,0.3)' }} styles={{ body: { padding: '14px 16px' } }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <Typography.Text strong style={{ display: 'block' }}>Có góp ý hoặc cần hỗ trợ?</Typography.Text>
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>Gửi phản hồi tới quản trị viên và xem lịch sử phản hồi đã được trả lời.</Typography.Text>
          </div>
          <Link href="/learn/support">
            <Button type="primary" icon={<CustomerServiceOutlined />}>Gửi phản hồi</Button>
          </Link>
        </div>
      </Card>

      {/* ── Edit Profile Drawer ──
          forceRender mounts the inner <Form> eagerly so the useForm() instance
          stays bound — otherwise openEdit's setFieldsValue() runs before the
          form is in the DOM and AntD logs a "not connected" warning. */}
      <Drawer
        title="Chỉnh sửa hồ sơ"
        width={480}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        extra={<Button type="primary" loading={editLoading} onClick={submitEdit}>Lưu</Button>}
        forceRender
      >
        <Form form={form} layout="vertical" requiredMark={false}>
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 14 }}>Thông tin cơ bản</Typography.Text>

          <Form.Item name="fullName" label="Họ và tên" rules={[{ required: true, message: 'Nhập họ tên' }]}>
            <Input placeholder="Nguyễn Văn A" />
          </Form.Item>
          <Form.Item name="email" label="Email" rules={[{ required: true, type: 'email', message: 'Email không hợp lệ' }]}>
            <Input placeholder="example@email.com" />
          </Form.Item>
          <Form.Item name="phone" label="Số điện thoại">
            <Input prefix={<PhoneOutlined />} placeholder="0901 234 567" />
          </Form.Item>
          <Form.Item name="gender" label="Giới tính">
            <Select placeholder="Chọn giới tính" allowClear options={[
              { value: 'MALE', label: 'Nam' },
              { value: 'FEMALE', label: 'Nữ' },
              { value: 'OTHER', label: 'Khác' },
            ]} />
          </Form.Item>
          <Form.Item name="dateOfBirth" label="Ngày sinh">
            <DatePicker style={{ width: '100%' }} format="DD/MM/YYYY" placeholder="DD/MM/YYYY" disabledDate={(d) => d.isAfter(dayjs())} />
          </Form.Item>

          <Divider style={{ margin: '8px 0 14px' }} />
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 14 }}>Giới thiệu bản thân</Typography.Text>

          <Form.Item name="bio" label="Tiểu sử" extra="Tối đa 500 ký tự">
            <Input.TextArea rows={3} maxLength={500} showCount placeholder="Chia sẻ đôi điều về bạn…" />
          </Form.Item>
          <Form.Item name="location" label="Địa điểm">
            <Input prefix={<EnvironmentOutlined />} placeholder="Hà Nội, Việt Nam" />
          </Form.Item>
          <Form.Item name="website" label="Website">
            <Input prefix={<GlobalOutlined />} placeholder="https://yoursite.com" />
          </Form.Item>

          <Divider style={{ margin: '8px 0 14px' }} />
          <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 14 }}>Mạng xã hội</Typography.Text>

          <Form.Item name="facebook" label="Facebook">
            <Input prefix={<FacebookFilled style={{ color: '#1877f2' }} />} placeholder="https://facebook.com/..." />
          </Form.Item>
          <Form.Item name="linkedin" label="LinkedIn">
            <Input prefix={<LinkedinFilled style={{ color: '#0a66c2' }} />} placeholder="https://linkedin.com/in/..." />
          </Form.Item>
          <Form.Item name="zalo" label="Zalo">
            <Input prefix={<span style={{ fontWeight: 800, color: '#0068ff', fontSize: 11 }}>Z</span>} placeholder="Số điện thoại Zalo" />
          </Form.Item>
          <Form.Item name="github" label="GitHub">
            <Input prefix={<GithubFilled />} placeholder="https://github.com/..." />
          </Form.Item>
        </Form>
      </Drawer>

      {/* ── Change Password Drawer ── (forceRender — see edit drawer above) */}
      <Drawer
        title="Đổi mật khẩu"
        width={400}
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        extra={<Button type="primary" loading={pwLoading} onClick={submitPassword}>Xác nhận</Button>}
        forceRender
      >
        <Form form={pwForm} layout="vertical" requiredMark={false}>
          <Form.Item name="currentPassword" label="Mật khẩu hiện tại" rules={[{ required: true, message: 'Nhập mật khẩu hiện tại' }]}>
            <Input.Password placeholder="••••••••" />
          </Form.Item>
          <Form.Item name="newPassword" label="Mật khẩu mới" rules={[{ required: true, message: 'Nhập mật khẩu mới' }, { min: 8, message: 'Tối thiểu 8 ký tự' }]}>
            <Input.Password placeholder="••••••••" />
          </Form.Item>
          <Form.Item name="confirmPassword" label="Xác nhận mật khẩu mới" rules={[{ required: true, message: 'Nhập lại mật khẩu mới' }]}>
            <Input.Password placeholder="••••••••" />
          </Form.Item>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Mật khẩu mạnh nên có ít nhất 8 ký tự, bao gồm chữ hoa, chữ thường và số.
          </Typography.Text>
        </Form>
      </Drawer>
      </div>
    </PageShell>
  );
}
