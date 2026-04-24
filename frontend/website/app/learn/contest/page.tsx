'use client';

import {
  CalendarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  RightOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { App, Button, Card, Col, Empty, Row, Space, Spin, Tag, Typography } from 'antd';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';

type ContestBrief = {
  id: string;
  code: string | null;
  title: string;
  shortDesc: string | null;
  bannerUrl: string | null;
  startAt: string;
  endAt: string;
  maxAttemptsPerUser: number | null;
  pickMode: string;
  featured: boolean;
  showCountdown: boolean;
  allowPreRegister: boolean;
  showRegistrants: boolean;
  registerDeadline: string | null;
  timeLimitMins: number | null;
  questionCount: number;
  registrantCount: number;
  isRegistered: boolean;
};

type AvailableContests = {
  ongoing: ContestBrief[];
  upcoming: ContestBrief[];
};

// 3-color palette — giữ đúng yêu cầu không vượt 3 màu
const INK = '#0f172a';
const MUTED = '#64748b';
const ACCENT = '#b45309';

function formatDateRange(startAt: string, endAt: string): string {
  const opts: Intl.DateTimeFormatOptions = {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  };
  const s = new Date(startAt).toLocaleString('vi-VN', opts);
  const e = new Date(endAt).toLocaleString('vi-VN', opts);
  return `${s} → ${e}`;
}

function ContestCard({
  contest,
  mode,
  onStart,
  onRegister,
  onUnregister,
  starting,
  registering,
}: {
  contest: ContestBrief;
  mode: 'ongoing' | 'upcoming';
  onStart: (c: ContestBrief) => void;
  onRegister: (c: ContestBrief) => void;
  onUnregister: (c: ContestBrief) => void;
  starting: boolean;
  registering: boolean;
}) {
  const isOngoing = mode === 'ongoing';
  const now = Date.now();
  const startMs = new Date(contest.startAt).getTime();
  const deadline = contest.registerDeadline
    ? new Date(contest.registerDeadline).getTime()
    : startMs;
  const canRegisterNow =
    !isOngoing && contest.allowPreRegister && now < deadline;

  return (
    <Card
      hoverable
      style={{
        borderRadius: 12,
        border: `1px solid ${isOngoing ? '#fed7aa' : '#e2e8f0'}`,
        background: '#ffffff',
        height: '100%',
        boxShadow: 'none',
      }}
      styles={{ body: { padding: 20 } }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          height: '100%',
        }}
      >
        {/* Status row — dùng đúng 1 accent color cho ongoing, xám cho phần còn lại */}
        <Space size={6} wrap>
          {isOngoing ? (
            <Tag
              bordered={false}
              style={{
                margin: 0,
                borderRadius: 4,
                fontSize: 11,
                fontWeight: 600,
                color: ACCENT,
                background: '#fef3c7',
                padding: '2px 8px',
                lineHeight: 1.5,
              }}
            >
              Đang diễn ra
            </Tag>
          ) : (
            <Tag
              bordered={false}
              style={{
                margin: 0,
                borderRadius: 4,
                fontSize: 11,
                fontWeight: 600,
                color: MUTED,
                background: '#f1f5f9',
                padding: '2px 8px',
                lineHeight: 1.5,
              }}
            >
              Sắp diễn ra
            </Tag>
          )}
          {contest.isRegistered ? (
            <Tag
              bordered={false}
              style={{
                margin: 0,
                borderRadius: 4,
                fontSize: 11,
                fontWeight: 600,
                color: ACCENT,
                background: 'transparent',
                border: `1px solid ${ACCENT}`,
                padding: '1px 7px',
                lineHeight: 1.5,
              }}
            >
              <CheckCircleOutlined /> Đã ghi danh
            </Tag>
          ) : null}
        </Space>

        {/* Title — cỡ "vừa" */}
        <div>
          <Typography.Title
            level={4}
            style={{
              margin: 0,
              fontSize: 16,
              fontWeight: 600,
              color: INK,
              lineHeight: 1.4,
            }}
          >
            {contest.title}
          </Typography.Title>
          {contest.code ? (
            <Typography.Text style={{ fontSize: 12, color: MUTED }}>
              #{contest.code}
            </Typography.Text>
          ) : null}
        </div>

        {/* Short desc — cỡ "nhỏ" */}
        {contest.shortDesc ? (
          <Typography.Paragraph
            ellipsis={{ rows: 2 }}
            style={{
              margin: 0,
              fontSize: 13,
              color: MUTED,
              lineHeight: 1.6,
            }}
          >
            {contest.shortDesc}
          </Typography.Paragraph>
        ) : null}

        <div style={{ flex: 1 }} />

        {/* Meta — cỡ "nhỏ", tách dòng cho dễ đọc trên mobile */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 6,
            fontSize: 12,
            color: MUTED,
          }}
        >
          <span>
            <CalendarOutlined /> {formatDateRange(contest.startAt, contest.endAt)}
          </span>
          <Space size={14} wrap>
            {contest.timeLimitMins ? (
              <span>
                <ClockCircleOutlined /> {contest.timeLimitMins} phút
              </span>
            ) : null}
            <span>
              <TeamOutlined /> {contest.questionCount} câu
            </span>
            {contest.showRegistrants && contest.registrantCount > 0 ? (
              <span>{contest.registrantCount} ghi danh</span>
            ) : null}
          </Space>
        </div>

        {/* Action — căn phải, tinh tế, không block full-width */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            paddingTop: 12,
            borderTop: '1px solid #f1f5f9',
            minHeight: 32,
          }}
        >
          {isOngoing ? (
            <Button
              type="link"
              loading={starting}
              onClick={() => onStart(contest)}
              style={{
                color: ACCENT,
                fontWeight: 600,
                padding: 0,
                fontSize: 13,
                height: 'auto',
              }}
            >
              Vào thi ngay <RightOutlined />
            </Button>
          ) : contest.isRegistered ? (
            <Button
              size="small"
              loading={registering}
              onClick={() => onUnregister(contest)}
              style={{ borderRadius: 6, fontSize: 12, fontWeight: 500 }}
            >
              Huỷ ghi danh
            </Button>
          ) : canRegisterNow ? (
            <Button
              size="small"
              loading={registering}
              onClick={() => onRegister(contest)}
              style={{
                borderRadius: 6,
                fontSize: 12,
                fontWeight: 600,
                color: ACCENT,
                borderColor: ACCENT,
              }}
            >
              Ghi danh
            </Button>
          ) : (
            <Typography.Text style={{ fontSize: 12, color: MUTED }}>
              {contest.allowPreRegister ? 'Đã đóng ghi danh' : 'Chưa mở ghi danh'}
            </Typography.Text>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function ContestPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const [data, setData] = useState<AvailableContests>({ ongoing: [], upcoming: [] });
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [registeringId, setRegisteringId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const d = await apiFetch<AvailableContests>('/contests/available');
      setData(d);
    } catch {
      setData({ ongoing: [], upcoming: [] });
    }
  }, []);

  const startContest = async (c: ContestBrief) => {
    setStartingId(c.id);
    try {
      const res = await apiFetch<{ id: string }>(
        `/contests/${c.id}/attempts/start`,
        { method: 'POST' },
      );
      router.push(`/learn/attempt/${res.id}`);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không vào thi được');
    } finally {
      setStartingId(null);
    }
  };

  const registerContest = async (c: ContestBrief) => {
    setRegisteringId(c.id);
    try {
      await apiFetch(`/contests/${c.id}/register`, { method: 'POST' });
      message.success(`Đã ghi danh "${c.title}"`);
      await reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không ghi danh được');
    } finally {
      setRegisteringId(null);
    }
  };

  const unregisterContest = async (c: ContestBrief) => {
    setRegisteringId(c.id);
    try {
      await apiFetch(`/contests/${c.id}/register`, { method: 'DELETE' });
      message.success('Đã huỷ ghi danh');
      await reload();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không huỷ được');
    } finally {
      setRegisteringId(null);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reload().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const hasAny = useMemo(
    () => data.ongoing.length + data.upcoming.length > 0,
    [data],
  );

  return (
    <div className="lpShellPad" style={{ maxWidth: 1200, margin: '0 auto' }}>
      {/* Header tối giản — chỉ 1 tiêu đề lớn + 1 mô tả nhỏ, nhiều khoảng trắng */}
      <div
        style={{
          padding: '32px 0 28px',
          borderBottom: '1px solid #f1f5f9',
          marginBottom: 40,
        }}
      >
        <Typography.Title
          level={2}
          style={{
            margin: 0,
            fontSize: 24,
            fontWeight: 700,
            color: INK,
            lineHeight: 1.3,
          }}
        >
          Cuộc thi
        </Typography.Title>
        <Typography.Text
          style={{
            fontSize: 14,
            color: MUTED,
            display: 'block',
            marginTop: 8,
          }}
        >
          Tham gia theo đợt — điều kiện, thời gian cố định và BXH riêng.
        </Typography.Text>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '80px 0' }}>
          <Spin />
        </div>
      ) : !hasAny ? (
        <Card
          style={{
            borderRadius: 12,
            border: '1px dashed #e2e8f0',
            background: '#ffffff',
          }}
        >
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Typography.Text style={{ fontSize: 13, color: MUTED }}>
                Hiện chưa có cuộc thi nào khả dụng.
                <br />
                Hãy quay lại sau khi có thông báo.
              </Typography.Text>
            }
          />
        </Card>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 48 }}>
          {data.ongoing.length > 0 ? (
            <section>
              <Typography.Text
                style={{
                  display: 'block',
                  marginBottom: 20,
                  fontSize: 12,
                  color: MUTED,
                  textTransform: 'uppercase',
                  letterSpacing: 0.6,
                  fontWeight: 600,
                }}
              >
                Đang diễn ra · {data.ongoing.length}
              </Typography.Text>
              <Row gutter={[20, 20]}>
                {data.ongoing.map((c) => (
                  <Col key={c.id} xs={24} md={12} lg={8}>
                    <ContestCard
                      contest={c}
                      mode="ongoing"
                      onStart={startContest}
                      onRegister={registerContest}
                      onUnregister={unregisterContest}
                      starting={startingId === c.id}
                      registering={registeringId === c.id}
                    />
                  </Col>
                ))}
              </Row>
            </section>
          ) : null}

          {data.upcoming.length > 0 ? (
            <section>
              <Typography.Text
                style={{
                  display: 'block',
                  marginBottom: 20,
                  fontSize: 12,
                  color: MUTED,
                  textTransform: 'uppercase',
                  letterSpacing: 0.6,
                  fontWeight: 600,
                }}
              >
                Sắp diễn ra · {data.upcoming.length}
              </Typography.Text>
              <Row gutter={[20, 20]}>
                {data.upcoming.map((c) => (
                  <Col key={c.id} xs={24} md={12} lg={8}>
                    <ContestCard
                      contest={c}
                      mode="upcoming"
                      onStart={startContest}
                      onRegister={registerContest}
                      onUnregister={unregisterContest}
                      starting={false}
                      registering={registeringId === c.id}
                    />
                  </Col>
                ))}
              </Row>
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
