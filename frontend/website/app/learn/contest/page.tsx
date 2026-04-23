'use client';

import {
  CalendarOutlined,
  ClockCircleOutlined,
  RightOutlined,
  TeamOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { Button, Card, Col, Empty, Row, Space, Spin, Tag, Typography } from 'antd';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { App } from 'antd';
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
  timeLimitMins: number | null;
  questionCount: number;
};

type AvailableContests = {
  ongoing: ContestBrief[];
  upcoming: ContestBrief[];
};

function formatDateRange(startAt: string, endAt: string): string {
  const s = new Date(startAt);
  const e = new Date(endAt);
  const sStr = s.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const eStr = e.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  return `${sStr} → ${eStr}`;
}

function ContestCard({
  contest,
  mode,
  onStart,
  starting,
}: {
  contest: ContestBrief;
  mode: 'ongoing' | 'upcoming';
  onStart: (c: ContestBrief) => void;
  starting: boolean;
}) {
  return (
    <Card
      hoverable
      style={{
        borderRadius: 16,
        border: mode === 'ongoing' ? '1px solid #fde68a' : '1px solid #e6f1fa',
        background:
          mode === 'ongoing'
            ? 'linear-gradient(135deg, #fffbeb 0%, #ffffff 70%)'
            : 'linear-gradient(135deg, #f0f9ff 0%, #ffffff 70%)',
        height: '100%',
      }}
      styles={{ body: { padding: 18 } }}
    >
      <Space direction="vertical" size={10} style={{ width: '100%' }}>
        <Space size={6} wrap>
          <Tag
            color={mode === 'ongoing' ? 'gold' : 'blue'}
            style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}
          >
            <TrophyOutlined /> {mode === 'ongoing' ? 'Đang diễn ra' : 'Sắp mở'}
          </Tag>
          {contest.featured ? (
            <Tag color="magenta" style={{ margin: 0, borderRadius: 999 }}>
              Nổi bật
            </Tag>
          ) : null}
          {contest.code ? (
            <Tag style={{ margin: 0, borderRadius: 999 }}>#{contest.code}</Tag>
          ) : null}
        </Space>

        <Typography.Title level={4} style={{ margin: 0, fontSize: 18 }}>
          {contest.title}
        </Typography.Title>

        {contest.shortDesc ? (
          <Typography.Paragraph
            type="secondary"
            ellipsis={{ rows: 2 }}
            style={{ margin: 0, fontSize: 13 }}
          >
            {contest.shortDesc}
          </Typography.Paragraph>
        ) : null}

        <Space size={10} wrap style={{ color: 'rgba(0,0,0,0.55)', fontSize: 12 }}>
          <span>
            <CalendarOutlined /> {formatDateRange(contest.startAt, contest.endAt)}
          </span>
          {contest.timeLimitMins ? (
            <span>
              <ClockCircleOutlined /> {contest.timeLimitMins} phút
            </span>
          ) : null}
          <span>
            <TeamOutlined /> {contest.questionCount} câu
          </span>
        </Space>

        {mode === 'ongoing' ? (
          <Button
            type="primary"
            block
            loading={starting}
            onClick={() => onStart(contest)}
            style={{
              borderRadius: 10,
              background: '#d97706',
              borderColor: '#d97706',
              fontWeight: 600,
            }}
          >
            Vào thi ngay <RightOutlined />
          </Button>
        ) : (
          <Button
            block
            disabled
            style={{ borderRadius: 10, fontWeight: 600 }}
          >
            Chưa đến giờ mở
          </Button>
        )}
      </Space>
    </Card>
  );
}

export default function ContestPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const [data, setData] = useState<AvailableContests>({ ongoing: [], upcoming: [] });
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState<string | null>(null);

  const startContest = async (c: ContestBrief) => {
    setStartingId(c.id);
    try {
      const res = await apiFetch<{ attemptId: string }>(
        `/contests/${c.id}/attempts/start`,
        { method: 'POST' },
      );
      router.push(`/learn/attempt/${res.attemptId}`);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không vào thi được');
      setStartingId(null);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch<AvailableContests>('/contests/available')
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) setData({ ongoing: [], upcoming: [] });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const hasAny = useMemo(
    () => data.ongoing.length + data.upcoming.length > 0,
    [data],
  );

  return (
    <div className="lpShellPad" style={{ maxWidth: 1200, margin: '0 auto' }}>
      {/* Header — compact, mobile-friendly */}
      <div
        className="lpHeader"
        style={{
          background: 'linear-gradient(135deg, #fef3c7 0%, #ffffff 80%)',
          borderColor: '#fde68a',
        }}
      >
        <div
          className="lpHeaderIcon"
          style={{ background: '#fde68a', color: '#d97706' }}
        >
          <TrophyOutlined />
        </div>
        <div className="lpHeaderBody">
          <h2 className="lpHeaderTitle">Cuộc thi</h2>
          <p className="lpHeaderSub">
            Tham gia theo đợt — điều kiện, thời gian cố định và BXH riêng.
          </p>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin />
        </div>
      ) : !hasAny ? (
        <Card style={{ borderRadius: 16, border: '1px dashed #e2e8f0' }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Typography.Text type="secondary">
                Hiện chưa có cuộc thi nào khả dụng. Hãy quay lại sau khi có thông báo.
              </Typography.Text>
            }
          />
        </Card>
      ) : (
        <Space direction="vertical" size={24} style={{ width: '100%' }}>
          {data.ongoing.length > 0 ? (
            <section>
              <Typography.Title level={5} style={{ fontSize: 15, marginBottom: 12 }}>
                Đang diễn ra ({data.ongoing.length})
              </Typography.Title>
              <Row gutter={[16, 16]}>
                {data.ongoing.map((c) => (
                  <Col key={c.id} xs={24} md={12} lg={8}>
                    <ContestCard
                      contest={c}
                      mode="ongoing"
                      onStart={startContest}
                      starting={startingId === c.id}
                    />
                  </Col>
                ))}
              </Row>
            </section>
          ) : null}

          {data.upcoming.length > 0 ? (
            <section>
              <Typography.Title level={5} style={{ fontSize: 15, marginBottom: 12 }}>
                Sắp diễn ra ({data.upcoming.length})
              </Typography.Title>
              <Row gutter={[16, 16]}>
                {data.upcoming.map((c) => (
                  <Col key={c.id} xs={24} md={12} lg={8}>
                    <ContestCard
                      contest={c}
                      mode="upcoming"
                      onStart={startContest}
                      starting={false}
                    />
                  </Col>
                ))}
              </Row>
            </section>
          ) : null}
        </Space>
      )}
    </div>
  );
}
