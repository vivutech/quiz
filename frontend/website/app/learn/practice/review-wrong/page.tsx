'use client';

/**
 * Trang Ôn câu sai — landing để học viên xem có bao nhiêu câu cần ôn,
 * rồi click "Bắt đầu ôn lại" để tạo phiên mode=WRONG_REVIEW.
 *
 * Backend dùng SM-2 (UserQuestionMastery) để pick câu ưu tiên (mastery thấp,
 * nextReviewAt gần nhất).
 */

import {
  ArrowLeftOutlined,
  PlayCircleOutlined,
  ReadOutlined,
  RedoOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Empty, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Title, Paragraph, Text } = Typography;
const ACCENT = '#1d8fcf';

export default function ReviewWrongPage() {
  const router = useRouter();
  const [count, setCount] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [batchSize, setBatchSize] = useState(10);

  useEffect(() => {
    (async () => {
      try {
        const r = await apiFetch<{ count: number }>('/practice/sessions/wrong-review/count');
        setCount(r.count);
      } catch {
        setCount(0);
      }
    })();
  }, []);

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
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}><Spin size="large" /></div>;
  }

  return (
    <div style={{ width: '100%', maxWidth: 800, margin: '0 auto', padding: '16px 12px 80px' }}>
      <div style={{ marginBottom: 12 }}>
        <Link href="/learn/practice"><Button type="text" icon={<ArrowLeftOutlined />}>Ôn luyện</Button></Link>
      </div>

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
        <Card style={{ borderRadius: 16, textAlign: 'center', padding: '40px 20px' }}>
          <Empty
            description={
              <div>
                <Text strong style={{ fontSize: 16 }}>Tuyệt vời! Bạn không có câu nào cần ôn hôm nay.</Text>
                <br />
                <Text type="secondary">Hãy ôn luyện thêm để hệ thống biết câu nào bạn còn yếu.</Text>
              </div>
            }
          />
          <Link href="/learn/practice/setup">
            <Button type="primary" size="large" icon={<PlayCircleOutlined />} style={{ background: ACCENT, borderColor: ACCENT, marginTop: 16, borderRadius: 12 }}>
              Bắt đầu ôn luyện
            </Button>
          </Link>
        </Card>
      ) : (
        <Card title="Cấu hình phiên ôn câu sai" style={{ borderRadius: 16 }}>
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
                  style={batchSize === n ? { background: ACCENT, borderColor: ACCENT } : {}}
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
            style={{ background: '#ef4444', borderColor: '#ef4444', height: 56, fontSize: 17, borderRadius: 16 }}
          >
            Bắt đầu ôn {Math.min(batchSize, count)} câu sai
          </Button>
        </Card>
      )}
    </div>
  );
}
