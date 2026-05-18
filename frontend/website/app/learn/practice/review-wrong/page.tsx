'use client';

/**
 * Trang Ôn câu sai — landing để học viên xem có bao nhiêu câu cần ôn,
 * rồi click "Bắt đầu ôn lại" để tạo phiên mode=WRONG_REVIEW.
 *
 * Backend dùng SM-2 (UserQuestionMastery) để pick câu ưu tiên (mastery thấp,
 * nextReviewAt gần nhất).
 */

import {
  ArrowRightOutlined,
  BookOutlined,
  FireOutlined,
  PlayCircleOutlined,
  ReadOutlined,
  RedoOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Empty, Space, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import {
  fetchWrongReviewBreakdown,
  type WrongReviewBreakdown,
} from '@/lib/practice-browse';
import {
  EmptyState,
  LoadingPlaceholder,
  PageShell,
} from '@/components/learn/shell';

const { Title, Paragraph } = Typography;

export default function ReviewWrongPage() {
  const router = useRouter();
  const [breakdown, setBreakdown] = useState<WrongReviewBreakdown | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [batchSize, setBatchSize] = useState(10);

  useEffect(() => {
    // PC-P2-4: dùng endpoint breakdown thay vì chỉ count. Tổng vẫn có trong
    // `total`, plus per-subject list để render "câu sai theo môn".
    fetchWrongReviewBreakdown()
      .then(setBreakdown)
      .catch(() => setBreakdown({ total: 0, bySubject: [] }));
  }, []);

  const count = breakdown?.total ?? null;

  const startReview = async () => {
    setErr(null);
    try {
      setSubmitting(true);
      const session = await apiFetch<{ id: string }>('/practice/sessions/wrong-review', {
        method: 'POST',
        body: JSON.stringify({ totalQuestions: batchSize, revealAnswers: true }),
      });
      router.push(`/learn/practice/session/${session.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tạo được phiên');
      setSubmitting(false);
    }
  };

  if (count === null) {
    return (
      <PageShell>
        <LoadingPlaceholder size="lg" />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <Card
        style={{
          borderRadius: 20,
          marginBottom: 16,
          background: 'linear-gradient(135deg, #fef2f2 0%, #fff 70%)',
          borderLeft: '6px solid #ef4444',
        }}
      >
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ fontSize: 56 }}>🔁</div>
          <div style={{ flex: 1, minWidth: 240 }}>
            <Title level={2} style={{ marginBottom: 4 }}>Ôn câu sai</Title>
            <Paragraph type="secondary" style={{ fontSize: 15, marginBottom: 8 }}>
              Hệ thống ghi nhớ những câu bạn đã làm sai và đưa lại theo lịch <em>spaced repetition</em>.
              Đúng 3 lần liên tiếp = "thuộc bài", câu đó sẽ ngừng quay lại.
            </Paragraph>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginTop: 16 }}>
              <Tag color="error" style={{ padding: '6px 16px', fontSize: 15, borderRadius: 8 }}>
                <ReadOutlined style={{ marginRight: 6 }} />
                <strong>{count}</strong> câu cần ôn hôm nay
              </Tag>
            </div>
          </div>
        </div>
      </Card>

      {count === 0 ? (
        <Card style={{ borderRadius: 'var(--radius-lg)' }}>
          <EmptyState
            icon={<RedoOutlined />}
            title="Tuyệt vời! Không có câu nào cần ôn hôm nay"
            description="Hãy ôn luyện thêm để hệ thống biết câu nào bạn còn yếu."
            action={
              <Link href="/learn/practice/setup">
                <Button type="primary" icon={<PlayCircleOutlined />}>
                  Bắt đầu ôn luyện
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          {/* PC-P2-4: Breakdown theo môn — hợp lý hơn breakdown theo chương
              (quyết định Q4 plan). User dễ chọn ôn theo môn nào cụ thể. */}
          {breakdown && breakdown.bySubject.length > 0 ? (
            <Card
              title={
                <Space>
                  <FireOutlined style={{ color: '#ef4444' }} />
                  <span>Câu sai theo môn</span>
                </Space>
              }
              style={{ borderRadius: 'var(--radius-lg)', marginBottom: 16 }}
            >
              <Space direction="vertical" size={8} style={{ width: '100%' }}>
                {breakdown.bySubject.map((s) => (
                  <SubjectWrongRow
                    key={s.subjectId}
                    name={s.subjectName}
                    slug={s.subjectSlug}
                    count={s.count}
                  />
                ))}
              </Space>
            </Card>
          ) : null}

          <Card title="Cấu hình phiên ôn câu sai" style={{ borderRadius: 'var(--radius-lg)' }}>
          {err && (
            <Alert type="error" showIcon message={err} closable onClose={() => setErr(null)} style={{ marginBottom: 16 }} />
          )}
          <Paragraph type="secondary" style={{ marginBottom: 16 }}>
            Số câu trong phiên này:
          </Paragraph>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
            {[5, 10, 20, 30, 50].map((n) => {
              const disabled = n > count;
              return (
                <Button
                  key={n}
                  disabled={disabled}
                  type={batchSize === n ? 'primary' : 'default'}
                  onClick={() => setBatchSize(n)}
                >
                  {n} câu{disabled ? ` (chỉ có ${count})` : ''}
                </Button>
              );
            })}
          </div>
          <Button
            type="primary"
            size="large"
            block
            icon={<RedoOutlined />}
            loading={submitting}
            onClick={startReview}
            style={{ background: 'var(--accent-danger)', borderColor: 'var(--accent-danger)', height: 56, fontSize: 17, borderRadius: 'var(--radius-lg)' }}
          >
            Bắt đầu ôn {Math.min(batchSize, count)} câu sai
          </Button>
        </Card>
        </>
      )}
    </PageShell>
  );
}

/**
 * Row hiển thị 1 môn + count câu sai + nút "Vào môn" → subject detail page
 * (nơi user có CTA "Ôn ngay" scope theo môn đó qua tab Câu sai).
 */
function SubjectWrongRow({
  name,
  slug,
  count,
}: {
  name: string;
  slug: string | null;
  count: number;
}) {
  const href = slug ? `/learn/practice/s/${slug}` : null;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '10px 14px',
        background: '#fff',
        border: '1px solid #fee2e2',
        borderRadius: 10,
      }}
    >
      <BookOutlined style={{ color: '#dc2626', fontSize: 16 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Typography.Text strong style={{ fontSize: 14 }}>
          {name}
        </Typography.Text>
      </div>
      <Tag color="error" style={{ margin: 0, fontSize: 13, padding: '2px 10px' }}>
        {count} câu
      </Tag>
      {href ? (
        <Link href={href}>
          <Button size="small" type="link" icon={<ArrowRightOutlined />}>
            Vào môn
          </Button>
        </Link>
      ) : null}
    </div>
  );
}
