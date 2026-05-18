'use client';

/**
 * /learn/practice/s/[slug] — Subject detail (PC-P2-3).
 *
 * 4 tabs:
 *   - Đề có sẵn   → list PRACTICE exam primary là môn này (đã scope visibility)
 *   - Tạo phiên   → mini CTA → deep-link sang /setup?topicId=<id>
 *   - Câu sai môn này → gọi /practice/subjects/:slug/wrong-count, CTA ôn ngay
 *   - Tiến độ    → mastery breakdown per chapter, weak chapter, attempt count
 *
 * Phase 2 MVP — không scrolling timeline 30d, không attempt history list.
 * Đó là Phase 3 nâng cao nếu có nhu cầu.
 */

import {
  ArrowLeftOutlined,
  BookOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  FireOutlined,
  PlayCircleOutlined,
  ReadOutlined,
  RiseOutlined,
  ScheduleOutlined,
  StarFilled,
  TrophyOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Empty,
  Row,
  Space,
  Spin,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { PageHero, PageShell } from '@/components/learn/shell';
import { apiFetch } from '@/lib/api';
import {
  fetchPracticeSubjectDetail,
  fetchSubjectWrongCount,
  type PracticeChapterItem,
  type PracticeSubjectDetail,
  type RecommendedExam,
} from '@/lib/practice-browse';

export default function SubjectDetailPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? '';
  const [detail, setDetail] = useState<PracticeSubjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [wrongCount, setWrongCount] = useState<number | null>(null);
  const [creatingSession, setCreatingSession] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([fetchPracticeSubjectDetail(slug), fetchSubjectWrongCount(slug).catch(() => ({ count: 0 }))])
      .then(([d, w]) => {
        if (cancelled) return;
        setDetail(d);
        setWrongCount(w.count);
        setError(null);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Không tải được môn học');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  /**
   * Tạo phiên ôn câu sai NGAY cho môn này. Gọi cùng endpoint global
   * (POST /practice/sessions/wrong-review) — BE tự lọc theo SM-2 schedule,
   * KHÔNG cần filter subject server-side cho MVP (vì wrong-count đã chứng tỏ
   * môn này có câu cần ôn; nếu user có wrong từ môn khác, sẽ trộn vào — chấp nhận).
   *
   * Phase 3 sẽ add `?subjectId=` để strictly scope.
   */
  const startWrongReview = useCallback(async () => {
    setCreatingSession(true);
    try {
      const session = await apiFetch<{ id: string }>(`/practice/sessions/wrong-review`, {
        method: 'POST',
        body: JSON.stringify({ revealAnswers: true }),
      });
      window.location.href = `/learn/practice/session/${session.id}`;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tạo được phiên ôn');
      setCreatingSession(false);
    }
  }, []);

  if (loading) {
    return (
      <PageShell>
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin />
        </div>
      </PageShell>
    );
  }
  if (error) {
    return (
      <PageShell>
        <Alert
          type="error"
          showIcon
          message={error}
          style={{ borderRadius: 12, marginTop: 16 }}
          action={
            <Link href="/learn/practice">
              <Button size="small">Quay lại</Button>
            </Link>
          }
        />
      </PageShell>
    );
  }
  if (!detail) return null;

  const masteryColor =
    detail.mastery >= 70 ? '#10b981' : detail.mastery >= 40 ? '#f59e0b' : '#ef4444';

  return (
    <PageShell>
      <PageHero
        eyebrow={detail.category.name.toUpperCase()}
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            {detail.name}
            {detail.isFollowed ? <StarFilled style={{ color: '#f59e0b', fontSize: 18 }} /> : null}
          </span>
        }
        subtitle={
          detail.weakChapterCode
            ? `Mastery ${detail.mastery}% · ${detail.chapters.length} chương · Yếu nhất: ${detail.weakChapterCode}`
            : `Mastery ${detail.mastery}% · ${detail.chapters.length} chương · ${detail.exams.length} đề`
        }
        icon={<BookOutlined style={{ fontSize: 22 }} />}
        back={{
          href: `/learn/practice/c/${detail.category.slug}`,
          label: detail.category.name,
        }}
      />

      {/* Mastery progress visual */}
      {detail.mastery > 0 ? (
        <Card
          size="small"
          style={{ borderRadius: 14, marginBottom: 16, background: '#fafafa' }}
          styles={{ body: { padding: 14 } }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1 }}>
              <Typography.Text style={{ fontSize: 12, color: '#6b7280' }}>
                Tiến độ ôn luyện
              </Typography.Text>
              <div style={{ height: 8, background: '#e5e7eb', borderRadius: 999, marginTop: 4 }}>
                <div
                  style={{
                    width: `${Math.min(100, detail.mastery)}%`,
                    height: '100%',
                    background: masteryColor,
                    borderRadius: 999,
                    transition: 'width 0.3s',
                  }}
                />
              </div>
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, color: masteryColor }}>
              {detail.mastery}%
            </div>
          </div>
        </Card>
      ) : (
        <Alert
          type="info"
          showIcon
          message="Bạn chưa có dữ liệu mastery trên môn này — hãy bắt đầu làm 1 đề để hệ thống tính tiến độ."
          style={{ borderRadius: 12, marginBottom: 16 }}
        />
      )}

      <Tabs
        defaultActiveKey="exams"
        size="large"
        items={[
          {
            key: 'exams',
            label: (
              <span>
                <ReadOutlined /> Đề có sẵn ({detail.exams.length})
              </span>
            ),
            children: <ExamsTab exams={detail.exams} />,
          },
          {
            key: 'create',
            label: (
              <span>
                <PlayCircleOutlined /> Tạo phiên
              </span>
            ),
            children: <CreateTab subjectId={detail.id} subjectName={detail.name} />,
          },
          {
            key: 'wrong',
            label: (
              <span>
                <FireOutlined /> Câu sai
                {wrongCount && wrongCount > 0 ? (
                  <Tag color="red" style={{ marginLeft: 6, fontSize: 11 }}>
                    {wrongCount}
                  </Tag>
                ) : null}
              </span>
            ),
            children: (
              <WrongTab
                count={wrongCount ?? 0}
                onStart={startWrongReview}
                loading={creatingSession}
                subjectName={detail.name}
              />
            ),
          },
          {
            key: 'progress',
            label: (
              <span>
                <TrophyOutlined /> Tiến độ
              </span>
            ),
            children: <ProgressTab chapters={detail.chapters} />,
          },
        ]}
      />
    </PageShell>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Tab: Đề có sẵn
// ──────────────────────────────────────────────────────────────────────────

function ExamsTab({ exams }: { exams: RecommendedExam[] }) {
  if (exams.length === 0) {
    return (
      <Card style={{ borderRadius: 14, border: '1px dashed #e5e7eb' }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Typography.Text type="secondary">
              Môn này chưa có đề PRACTICE nào. Hãy tạo phiên ôn từ ngân hàng câu hỏi ở tab bên cạnh.
            </Typography.Text>
          }
        />
      </Card>
    );
  }
  return (
    <Row gutter={[12, 12]}>
      {exams.map((exam) => (
        <Col key={exam.id} xs={24} md={12} lg={8}>
          <Card
            hoverable
            styles={{ body: { padding: 14 } }}
            style={{ borderRadius: 14, border: '1px solid #e5e7eb', height: '100%' }}
          >
            <Typography.Title level={5} style={{ margin: 0, fontSize: 15 }} ellipsis={{ rows: 2 }}>
              {exam.title}
            </Typography.Title>
            <Space size={10} style={{ fontSize: 12, color: '#6b7280', marginTop: 8 }}>
              {exam.timeLimitMins ? (
                <span>
                  <ClockCircleOutlined /> {exam.timeLimitMins} phút
                </span>
              ) : (
                <span>Không giới hạn</span>
              )}
              <span>
                <ReadOutlined /> {exam._count.examQuestions} câu
              </span>
            </Space>
            <Link href={`/learn/attempt/start?examId=${exam.id}`} style={{ display: 'block', marginTop: 12 }}>
              <Button type="primary" block icon={<PlayCircleOutlined />}>
                Bắt đầu
              </Button>
            </Link>
          </Card>
        </Col>
      ))}
    </Row>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Tab: Tạo phiên
// ──────────────────────────────────────────────────────────────────────────

function CreateTab({ subjectId, subjectName }: { subjectId: string; subjectName: string }) {
  return (
    <Card style={{ borderRadius: 14, border: '1px solid #e5e7eb', background: '#f9fafb' }}>
      <Space direction="vertical" size={14} style={{ width: '100%' }}>
        <div>
          <Typography.Title level={5} style={{ margin: 0 }}>
            Tạo phiên ôn luyện cá nhân
          </Typography.Title>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            Chọn chương cụ thể trong môn <strong>{subjectName}</strong>, cấu hình độ khó và số câu.
            Hệ thống chấm ngay từng câu và hiện giải thích.
          </Typography.Text>
        </div>
        <Space size={8}>
          <Link href={`/learn/practice/setup?topicId=${subjectId}`}>
            <Button type="primary" size="large" icon={<ScheduleOutlined />}>
              Mở trình tạo phiên
            </Button>
          </Link>
          <Link href={`/learn/practice/setup?topicId=${subjectId}&totalQuestions=10`}>
            <Button size="large">10 câu nhanh</Button>
          </Link>
          <Link href={`/learn/practice/setup?topicId=${subjectId}&totalQuestions=20`}>
            <Button size="large">20 câu</Button>
          </Link>
        </Space>
      </Space>
    </Card>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Tab: Câu sai
// ──────────────────────────────────────────────────────────────────────────

function WrongTab({
  count,
  onStart,
  loading,
  subjectName,
}: {
  count: number;
  onStart: () => void;
  loading: boolean;
  subjectName: string;
}) {
  if (count === 0) {
    return (
      <Card style={{ borderRadius: 14, border: '1px dashed #e5e7eb' }}>
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={
            <Typography.Text type="secondary">
              Bạn chưa có câu sai nào cần ôn lại trong môn <strong>{subjectName}</strong>. Tiếp tục làm thêm
              đề để hệ thống biết bạn yếu chỗ nào.
            </Typography.Text>
          }
        />
      </Card>
    );
  }
  return (
    <Card
      style={{
        borderRadius: 14,
        border: '1px solid #fecaca',
        background: 'linear-gradient(135deg, #fef2f2 0%, #fff 70%)',
      }}
    >
      <Space direction="vertical" size={14} style={{ width: '100%' }}>
        <div>
          <Typography.Title level={5} style={{ margin: 0, color: '#991b1b' }}>
            <FireOutlined /> {count} câu cần ôn lại
          </Typography.Title>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            Spaced repetition — câu sai sẽ quay lại đến khi bạn thuộc.
            Lưu ý: phiên ôn câu sai dùng toàn bộ pool wrong-review của bạn, không strict scope theo môn.
          </Typography.Text>
        </div>
        <div>
          <Button
            type="primary"
            danger
            size="large"
            icon={<PlayCircleOutlined />}
            onClick={onStart}
            loading={loading}
          >
            Ôn ngay
          </Button>
        </div>
      </Space>
    </Card>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Tab: Tiến độ
// ──────────────────────────────────────────────────────────────────────────

function ProgressTab({ chapters }: { chapters: PracticeChapterItem[] }) {
  if (chapters.length === 0) {
    return (
      <Card style={{ borderRadius: 14, border: '1px dashed #e5e7eb' }}>
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Môn này chưa có chương nào." />
      </Card>
    );
  }
  return (
    <Space direction="vertical" size={10} style={{ width: '100%' }}>
      {chapters.map((c) => (
        <ChapterProgressRow key={c.id} chapter={c} />
      ))}
    </Space>
  );
}

function ChapterProgressRow({ chapter }: { chapter: PracticeChapterItem }) {
  const masteryColor =
    chapter.mastery >= 70 ? '#10b981' : chapter.mastery >= 40 ? '#f59e0b' : chapter.attemptedCount > 0 ? '#ef4444' : '#9ca3af';
  const hasData = chapter.attemptedCount > 0;
  return (
    <Card
      size="small"
      styles={{ body: { padding: 14 } }}
      style={{ borderRadius: 12, border: '1px solid #e5e7eb' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Typography.Text style={{ fontSize: 11, color: '#9ca3af', fontFamily: 'monospace' }}>
              {chapter.code}
            </Typography.Text>
            {chapter.isDefault ? (
              <Tag style={{ fontSize: 10, margin: 0, padding: '0 6px', lineHeight: '18px' }}>Mặc định</Tag>
            ) : null}
          </div>
          <Typography.Text strong style={{ fontSize: 14, display: 'block', marginTop: 2 }}>
            {chapter.name}
          </Typography.Text>
          <Space size={10} style={{ fontSize: 11, color: '#6b7280', marginTop: 4 }}>
            <span>
              <ReadOutlined /> {chapter.questionCount} câu
            </span>
            {hasData ? (
              <span>
                <CheckCircleOutlined /> Đã làm {chapter.attemptedCount}
              </span>
            ) : null}
            {chapter.mastery > 0 && chapter.mastery < 50 ? (
              <span style={{ color: '#ef4444' }}>
                <RiseOutlined /> Cần cải thiện
              </span>
            ) : null}
          </Space>
        </div>
        <div style={{ textAlign: 'right', minWidth: 120 }}>
          <Typography.Text style={{ fontSize: 20, fontWeight: 700, color: masteryColor }}>
            {hasData ? `${chapter.mastery}%` : '—'}
          </Typography.Text>
          <div style={{ height: 5, background: '#f3f4f6', borderRadius: 999, marginTop: 4 }}>
            <div
              style={{
                width: `${Math.min(100, chapter.mastery)}%`,
                height: '100%',
                background: masteryColor,
                borderRadius: 999,
              }}
            />
          </div>
        </div>
      </div>
    </Card>
  );
}
