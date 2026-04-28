'use client';

import {
  ArrowLeftOutlined,
  CalendarOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  FireFilled,
  InfoCircleOutlined,
  RightOutlined,
  TeamOutlined,
  TrophyFilled,
} from '@ant-design/icons';
import { App, Avatar, Breadcrumb, Button, Empty, List, Skeleton, Tabs, Tag, Tooltip, Typography } from 'antd';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { pad2 } from '@/lib/quiz';
import { EmptyState, PageShell } from '@/components/learn/shell';

// ── Types ──────────────────────────────────────────────────────────────────
type ContestDetail = {
  id: string;
  code: string | null;
  title: string;
  description: string | null;
  shortDesc: string | null;
  bannerUrl: string | null;
  startAt: string;
  endAt: string;
  registerDeadline: string | null;
  maxAttemptsPerUser: number | null;
  pickMode: string;
  featured: boolean;
  showCountdown: boolean;
  allowPreRegister: boolean;
  showRegistrants: boolean;
  announceAfterEnd: boolean;
  rankCriteria: 'SCORE' | 'TIME' | 'EARLIEST';
  timeLimitMins: number | null;
  questionCount: number;
  registrantCount: number;
  isRegistered: boolean;
  registeredAt: string | null;
  status: 'ONGOING' | 'UPCOMING' | 'ENDED' | 'OTHER';
};

type Registrant = {
  id: string;
  registeredAt: string;
  cancelledAt: string | null;
  user: {
    id: string;
    fullName: string;
    email?: string;
    department?: { id: string; name: string } | null;
  };
};

// ── Tokens ─────────────────────────────────────────────────────────────────
const BRAND = '#1d8fcf';
const ONGOING = '#e0392c';
const UPCOMING = '#0f6ca8';
const MUTED = '#64748b';
const BRAND_BG = '#e7f3fb';

// ── Countdown ──────────────────────────────────────────────────────────────
function useCountdown(targetIso: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!targetIso) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);
  if (!targetIso) return { days: 0, hours: 0, mins: 0, secs: 0, expired: true };
  const diff = Math.max(0, new Date(targetIso).getTime() - now);
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor((diff % 86_400_000) / 3_600_000),
    mins: Math.floor((diff % 3_600_000) / 60_000),
    secs: Math.floor((diff % 60_000) / 1000),
    expired: diff <= 0,
  };
}
const RANK_LABEL: Record<ContestDetail['rankCriteria'], string> = {
  SCORE: 'Điểm cao nhất → Thời gian ngắn nhất',
  TIME: 'Thời gian ngắn nhất → Điểm cao nhất',
  EARLIEST: 'Người nộp bài sớm nhất',
};

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}
function fmtDateOnly(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  });
}

// ── Page ───────────────────────────────────────────────────────────────────
export default function ContestDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { message } = App.useApp();

  const [data, setData] = useState<ContestDetail | null>(null);
  const [regs, setRegs] = useState<Registrant[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [starting, setStarting] = useState(false);

  const reload = useCallback(async () => {
    try {
      const detail = await apiFetch<ContestDetail>(`/contests/${id}/learner-detail`);
      setData(detail);
      // try fetching registrations — may fail if private
      if (detail.showRegistrants) {
        try {
          const r = await apiFetch<Registrant[]>(`/contests/${id}/registrations`);
          setRegs(Array.isArray(r) ? r : []);
        } catch {
          setRegs([]);
        }
      } else {
        setRegs(null);
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được thông tin cuộc thi');
    }
  }, [id, message]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reload().finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reload]);

  const onStart = async () => {
    if (!data) return;
    setStarting(true);
    try {
      const res = await apiFetch<{ id: string }>(`/contests/${id}/attempts/start`, { method: 'POST' });
      router.push(`/learn/attempt/${res.id}`);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không vào thi được');
    } finally {
      setStarting(false);
    }
  };
  const onRegister = async () => {
    if (!data) return;
    setBusy(true);
    try {
      await apiFetch(`/contests/${id}/register`, { method: 'POST' });
      message.success('Đã ghi danh');
      await reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không ghi danh được');
    } finally {
      setBusy(false);
    }
  };
  const onUnregister = async () => {
    if (!data) return;
    setBusy(true);
    try {
      await apiFetch(`/contests/${id}/register`, { method: 'DELETE' });
      message.success('Đã huỷ ghi danh');
      await reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không huỷ được');
    } finally {
      setBusy(false);
    }
  };

  // Countdown target depends on status
  const cdTarget = useMemo(() => {
    if (!data) return null;
    if (data.status === 'UPCOMING') return data.startAt;
    if (data.status === 'ONGOING') return data.endAt;
    return null;
  }, [data]);
  const cd = useCountdown(cdTarget);

  if (loading) {
    return (
      <PageShell>
        <Skeleton active paragraph={{ rows: 4 }} />
      </PageShell>
    );
  }
  if (!data) {
    return (
      <PageShell>
        <EmptyState
          title="Không tìm thấy cuộc thi"
          description="Cuộc thi có thể đã bị xoá hoặc bạn không có quyền truy cập."
          action={
            <Link href="/learn/contest">
              <Button type="primary">Về danh sách cuộc thi</Button>
            </Link>
          }
        />
      </PageShell>
    );
  }

  const startMs = new Date(data.startAt).getTime();
  const regDeadline = data.registerDeadline
    ? new Date(data.registerDeadline).getTime()
    : startMs;
  const canRegister =
    data.status === 'UPCOMING' && data.allowPreRegister && Date.now() < regDeadline;

  return (
    <PageShell>
      {/* Compact breadcrumb row — title now lives inside the hero. */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 12,
          flexWrap: 'wrap',
        }}
      >
        <Breadcrumb
          items={[
            { title: <Link href="/learn/contest">Cuộc thi</Link> },
            { title: data.code ? `#${data.code}` : data.title },
          ]}
        />
        <Link href="/learn/contest">
          <Button icon={<ArrowLeftOutlined />} size="small">Quay lại</Button>
        </Link>
      </div>

      {/* Hero */}
      <div
        style={{
          position: 'relative',
          borderRadius: 18,
          overflow: 'hidden',
          marginBottom: 16,
          minHeight: 280,
          background: data.bannerUrl
            ? `url(${data.bannerUrl}) center/cover no-repeat`
            : 'linear-gradient(120deg, #0b4f80 0%, #0f6ca8 45%, #1d8fcf 100%)',
          color: '#fff',
          boxShadow: '0 8px 24px -16px rgba(15,108,168,0.55)',
        }}
      >
        <div style={{
          position: 'absolute', inset: 0,
          background: data.bannerUrl
            ? 'linear-gradient(180deg, rgba(15,23,42,0.10) 0%, rgba(15,23,42,0.72) 100%)'
            : 'transparent',
        }} />
        {/* radial glow on the right side */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            right: -120, top: -120,
            width: 480, height: 480,
            background: 'radial-gradient(circle, rgba(255,255,255,0.16) 0%, transparent 60%)',
            pointerEvents: 'none',
          }}
        />
        {/* Big decorative trophy watermark — fills the empty right space */}
        {!data.bannerUrl && (
          <TrophyFilled
            aria-hidden
            style={{
              position: 'absolute',
              right: -10, bottom: -30,
              fontSize: 220,
              color: 'rgba(255,255,255,0.10)',
              transform: 'rotate(-8deg)',
              pointerEvents: 'none',
            }}
          />
        )}
        <div
          aria-hidden
          style={{
            position: 'absolute', inset: 0,
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 24px), repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, transparent 1px, transparent 24px)',
            mixBlendMode: 'overlay',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'relative',
            padding: '26px 30px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            justifyContent: 'space-between',
            minHeight: 280,
          }}
        >
          {/* status pill */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <StatusPill status={data.status} />
            {data.isRegistered && (
              <span
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  padding: '4px 12px', borderRadius: 999,
                  fontSize: 11, fontWeight: 700,
                  background: 'rgba(255,255,255,0.95)',
                  color: BRAND,
                }}
              >
                <CheckCircleFilled /> Đã ghi danh
              </span>
            )}
            {data.code && (
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'rgba(255,255,255,0.85)',
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.12)',
                  border: '1px solid rgba(255,255,255,0.2)',
                }}
              >
                #{data.code}
              </span>
            )}
          </div>

          {/* TITLE block — fills the empty middle */}
          <div style={{ maxWidth: 760 }}>
            <div
              style={{
                color: '#fff',
                fontSize: 'clamp(22px, 2.6vw, 32px)',
                fontWeight: 800,
                lineHeight: 1.18,
                letterSpacing: -0.5,
                textShadow: '0 1px 2px rgba(0,0,0,0.18)',
              }}
            >
              {data.title}
            </div>
            {data.shortDesc && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: 14,
                  color: 'rgba(255,255,255,0.92)',
                  lineHeight: 1.55,
                  maxWidth: 640,
                }}
              >
                {data.shortDesc}
              </div>
            )}
          </div>

          {/* CTA + countdown row */}
          <div
            style={{
              display: 'flex',
              gap: 16,
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ flex: '1 1 280px' }}>
              <div style={{ fontSize: 12, opacity: 0.85, marginBottom: 4 }}>
                <CalendarOutlined /> {fmtDateTime(data.startAt)} → {fmtDateTime(data.endAt)}
              </div>
              {data.status !== 'ENDED' && (
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.85, letterSpacing: 1.4, textTransform: 'uppercase' }}>
                    {data.status === 'ONGOING' ? 'Kết thúc sau' : 'Bắt đầu sau'}
                  </span>
                  <span
                    style={{
                      fontSize: 28,
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      letterSpacing: -0.5,
                    }}
                  >
                    {cd.days > 0 && `${cd.days}d `}
                    {pad2(cd.hours)}:{pad2(cd.mins)}:{pad2(cd.secs)}
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {data.status === 'ONGOING' && (
                <Button
                  type="primary"
                  size="large"
                  loading={starting}
                  onClick={onStart}
                  style={{ background: '#fff', color: BRAND, fontWeight: 700, height: 44, padding: '0 22px' }}
                >
                  Vào thi ngay <RightOutlined />
                </Button>
              )}
              {data.status === 'UPCOMING' && (
                data.isRegistered ? (
                  <Button size="large" loading={busy} onClick={onUnregister} style={{ height: 44 }}>
                    Huỷ ghi danh
                  </Button>
                ) : canRegister ? (
                  <Button
                    type="primary"
                    size="large"
                    loading={busy}
                    onClick={onRegister}
                    style={{ background: '#fff', color: BRAND, fontWeight: 700, height: 44, padding: '0 22px' }}
                  >
                    Ghi danh ngay
                  </Button>
                ) : (
                  <Tooltip title={data.allowPreRegister ? 'Đã đóng ghi danh' : 'Chưa mở ghi danh'}>
                    <Button size="large" disabled style={{ height: 44 }}>
                      Chưa mở ghi danh
                    </Button>
                  </Tooltip>
                )
              )}
              {data.status === 'ENDED' && (
                <Link href={`/learn/leaderboard?scope=contest&contestId=${data.id}`}>
                  <Button size="large" type="primary" style={{ background: '#fff', color: BRAND, fontWeight: 700, height: 44 }}>
                    Xem BXH <TrophyFilled />
                  </Button>
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Stats strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <StatCard icon={<TrophyFilled style={{ color: '#f59e0b' }} />} label="Số câu hỏi" value={`${data.questionCount}`} />
        <StatCard icon={<ClockCircleOutlined style={{ color: BRAND }} />} label="Thời gian" value={data.timeLimitMins ? `${data.timeLimitMins} phút` : 'Không giới hạn'} />
        <StatCard icon={<TeamOutlined style={{ color: '#10b981' }} />} label="Đã ghi danh" value={`${data.registrantCount}`} />
        <StatCard icon={<FireFilled style={{ color: ONGOING }} />} label="Số lượt tối đa / người" value={data.maxAttemptsPerUser ? `${data.maxAttemptsPerUser}` : 'Không giới hạn'} />
      </div>

      {/* Content tabs — width locked to 100% so panels never shrink to content size */}
      <Tabs
        style={{ width: '100%' }}
        items={[
          {
            key: 'about',
            label: <span><InfoCircleOutlined /> Thông tin</span>,
            children: (
              <div style={{ width: '100%' }}>
                <AboutTab data={data} regDeadline={regDeadline} />
              </div>
            ),
          },
          {
            key: 'registrants',
            label: (
              <span>
                <TeamOutlined /> Người ghi danh{' '}
                <span style={{ color: MUTED, fontSize: 12 }}>({data.registrantCount})</span>
              </span>
            ),
            children: (
              <div style={{ width: '100%' }}>
                <RegistrantsTab
                  showRegistrants={data.showRegistrants}
                  regs={regs}
                />
              </div>
            ),
          },
        ]}
      />
    </PageShell>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────
function StatusPill({ status }: { status: ContestDetail['status'] }) {
  const cfg = {
    ONGOING: { label: 'Đang diễn ra', color: '#fff', bg: ONGOING, icon: <FireFilled /> },
    UPCOMING: { label: 'Sắp diễn ra', color: '#fff', bg: UPCOMING, icon: <CalendarOutlined /> },
    ENDED: { label: 'Đã kết thúc', color: '#fff', bg: '#475569', icon: <ClockCircleOutlined /> },
    OTHER: { label: 'Khác', color: '#fff', bg: '#475569', icon: <InfoCircleOutlined /> },
  }[status];
  return (
    <span
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        padding: '4px 12px', borderRadius: 999,
        fontSize: 11, fontWeight: 700, letterSpacing: 0.5,
        color: cfg.color, background: cfg.bg,
        textTransform: 'uppercase',
      }}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid rgba(15,23,42,0.07)',
        borderRadius: 14,
        padding: '14px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
      }}
    >
      <div style={{ fontSize: 22 }}>{icon}</div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, color: MUTED, fontWeight: 600, letterSpacing: 0.3 }}>{label}</div>
        <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--ink-800,#1e293b)', lineHeight: 1.3 }}>{value}</div>
      </div>
    </div>
  );
}

function AboutTab({ data, regDeadline }: { data: ContestDetail; regDeadline: number }) {
  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid rgba(15,23,42,0.07)',
        borderRadius: 14,
        padding: 22,
        display: 'flex', flexDirection: 'column', gap: 18,
      }}
    >
      {data.description && (
        <Section title="Thể lệ & mô tả">
          <Typography.Paragraph
            style={{ whiteSpace: 'pre-wrap', margin: 0, color: 'var(--ink-700,#334155)', fontSize: 14, lineHeight: 1.7 }}
          >
            {data.description}
          </Typography.Paragraph>
        </Section>
      )}
      <Section title="Lịch trình">
        <ScheduleRow label="Bắt đầu" value={fmtDateTime(data.startAt)} />
        <ScheduleRow label="Kết thúc" value={fmtDateTime(data.endAt)} />
        {data.allowPreRegister && (
          <ScheduleRow
            label="Hạn ghi danh"
            value={data.registerDeadline ? fmtDateTime(data.registerDeadline) : fmtDateTime(data.startAt)}
            tone={Date.now() < regDeadline ? 'ok' : 'closed'}
          />
        )}
      </Section>

      <Section title="Tiêu chí xếp hạng">
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 14px',
            background: BRAND_BG,
            border: '1px solid #bae6fd',
            borderRadius: 10,
            color: 'var(--ink-800,#1e293b)',
            fontSize: 13,
          }}
        >
          <TrophyFilled style={{ color: BRAND, fontSize: 18 }} />
          {RANK_LABEL[data.rankCriteria]}
          {data.announceAfterEnd && (
            <Tag color="orange" style={{ marginLeft: 'auto' }}>Công bố sau khi kết thúc</Tag>
          )}
        </div>
      </Section>

      {data.isRegistered && data.registeredAt && (
        <Section title="Trạng thái ghi danh">
          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '10px 14px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: 10,
              color: '#065f46',
              fontSize: 13,
            }}
          >
            <CheckCircleFilled style={{ color: '#10b981', fontSize: 18 }} />
            Bạn đã ghi danh lúc <strong style={{ marginLeft: 4 }}>{fmtDateTime(data.registeredAt)}</strong>
          </div>
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 1.4,
          textTransform: 'uppercase',
          color: MUTED,
          marginBottom: 8,
        }}
      >
        {title}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {children}
      </div>
    </div>
  );
}

function ScheduleRow({
  label, value, tone,
}: {
  label: string; value: string; tone?: 'ok' | 'closed';
}) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '8px 0',
        borderBottom: '1px dashed rgba(15,23,42,0.08)',
        fontSize: 13,
      }}
    >
      <span style={{ color: MUTED, fontWeight: 600 }}>{label}</span>
      <span
        style={{
          color: tone === 'closed' ? '#dc2626' : 'var(--ink-800,#1e293b)',
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </span>
    </div>
  );
}

function RegistrantsTab({ showRegistrants, regs }: { showRegistrants: boolean; regs: Registrant[] | null }) {
  if (!showRegistrants) {
    return (
      <div className="mxEmptyWrap">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Cuộc thi này không công khai danh sách người ghi danh"
        />
      </div>
    );
  }
  if (regs === null) {
    return <Skeleton active paragraph={{ rows: 4 }} />;
  }
  if (regs.length === 0) {
    return (
      <div className="mxEmptyWrap">
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Chưa có ai ghi danh — hãy là người đầu tiên!"
        />
      </div>
    );
  }
  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid rgba(15,23,42,0.07)',
        borderRadius: 14,
        overflow: 'hidden',
      }}
    >
      <List
        itemLayout="horizontal"
        dataSource={regs}
        renderItem={(r, idx) => (
          <List.Item style={{ padding: '12px 16px', background: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
            <List.Item.Meta
              avatar={
                <Avatar
                  style={{ background: BRAND, fontWeight: 700 }}
                >
                  {r.user.fullName?.[0]?.toUpperCase() ?? '?'}
                </Avatar>
              }
              title={
                <span style={{ fontWeight: 600, color: 'var(--ink-800,#1e293b)' }}>
                  {r.user.fullName}
                </span>
              }
              description={
                <span style={{ color: MUTED, fontSize: 12 }}>
                  {r.user.department?.name ? `${r.user.department.name} · ` : ''}
                  Ghi danh {fmtDateOnly(r.registeredAt)}
                </span>
              }
            />
            <span
              style={{
                fontSize: 11,
                color: MUTED,
                fontVariantNumeric: 'tabular-nums',
                fontWeight: 600,
              }}
            >
              #{idx + 1}
            </span>
          </List.Item>
        )}
      />
    </div>
  );
}
