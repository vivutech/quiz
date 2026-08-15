'use client';

/**
 * Onboarding — mời học viên làm bài xếp Level (Phase 4, trên nền Phase 3).
 *
 * Placement KHÔNG phải engine riêng — chỉ là đề `LEVEL_ASSESSMENT` đầu tiên
 * của học viên trong khoá, publish sẵn bởi HR. Trang này chỉ đọc trạng thái
 * qua `GET /placement/status` rồi điều hướng vào luồng làm bài đã có sẵn
 * (`/learn/attempt/start?examId=`).
 *
 * Sống ngoài LearnShell (cùng lý do onboarding/topics tách riêng): tránh
 * redirect loop vì đây không phải gate bắt buộc (D4 — khuyến khích, không
 * ép cứng) nên LearnShell không redirect vào đây; trang chỉ được vào qua
 * banner ở learn home hoặc link trực tiếp.
 */

import { CheckCircleFilled, RightOutlined } from '@ant-design/icons';
import { Button, Empty, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Title, Paragraph, Text } = Typography;

type PlacementStatus = {
  hasLevel: boolean;
  currentLevel: { id: string; code: string; name: string; orderIndex: number } | null;
  openAssessmentExams: { id: string; title: string }[];
};

export default function OnboardingPlacementPage() {
  const [status, setStatus] = useState<PlacementStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const s = await apiFetch<PlacementStatus>('/placement/status');
        if (!cancelled) setStatus(s);
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'Không tải được trạng thái xếp Level');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      className="ob-page"
      style={{
        maxWidth: 720,
        margin: '0 auto',
        padding: '48px 20px 80px',
      }}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(29,143,207,0.10)',
          color: 'var(--brand-primary)',
          borderRadius: 999,
          padding: '4px 12px',
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: 0.6,
          marginBottom: 14,
        }}
      >
        BÀI XẾP LEVEL
      </div>

      <Title level={2} style={{ margin: '0 0 10px', fontWeight: 700, color: 'var(--ink-900)' }}>
        Xác định Level phù hợp với bạn
      </Title>
      <Paragraph type="secondary" style={{ fontSize: 15, maxWidth: 560, marginBottom: 32, lineHeight: 1.6 }}>
        Làm một bài kiểm tra ngắn để hệ thống xếp bạn vào đúng Level — nhờ vậy đề và câu hỏi
        gợi ý sẽ vừa sức hơn. Bạn có thể làm lại khi có đợt đánh giá định kỳ mới.
      </Paragraph>

      {loading ? (
        <Text type="secondary">Đang tải…</Text>
      ) : err ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={err}
          style={{ marginBottom: 24 }}
        >
          <Link href="/learn">
            <Button type="primary">Về trang chủ</Button>
          </Link>
        </Empty>
      ) : status?.hasLevel ? (
        <div
          style={{
            borderRadius: 16,
            padding: 24,
            background: 'linear-gradient(135deg, rgba(34,197,94,0.08), rgba(255,255,255,0.98))',
            border: '1px solid rgba(34,197,94,0.25)',
          }}
        >
          <CheckCircleFilled style={{ fontSize: 28, color: '#16a34a', marginBottom: 10 }} />
          <Title level={4} style={{ margin: '0 0 6px', color: 'var(--ink-900)' }}>
            Bạn đang ở Level {status.currentLevel?.code} — {status.currentLevel?.name}
          </Title>
          <Paragraph type="secondary" style={{ marginBottom: 16 }}>
            Bạn đã có Level trong khoá này. Khi có đợt đánh giá định kỳ mới, đề sẽ xuất hiện ở đây
            hoặc ở trang chủ.
          </Paragraph>
          <Link href="/learn">
            <Button type="primary">Về trang chủ</Button>
          </Link>
        </div>
      ) : status && status.openAssessmentExams.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Chưa có đề xếp Level nào được mở cho khoá của bạn — quay lại sau nhé."
          style={{ marginBottom: 24 }}
        >
          <Link href="/learn">
            <Button type="primary">Về trang chủ</Button>
          </Link>
        </Empty>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {status?.openAssessmentExams.map((exam) => (
            <div
              key={exam.id}
              style={{
                borderRadius: 16,
                padding: 20,
                background: 'linear-gradient(135deg, rgba(29,143,207,0.08), rgba(255,255,255,0.98))',
                border: '1px solid rgba(29,143,207,0.20)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 16,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <Text strong style={{ fontSize: 16, color: 'var(--ink-900)' }}>
                  {exam.title}
                </Text>
              </div>
              <Link href={`/learn/attempt/start?examId=${exam.id}`}>
                <Button
                  type="primary"
                  size="large"
                  icon={<RightOutlined />}
                  iconPosition="end"
                  style={{
                    borderRadius: 12,
                    fontWeight: 600,
                    background: 'linear-gradient(90deg, var(--brand-primary) 0%, var(--brand-primary-light) 100%)',
                    border: 'none',
                    boxShadow: '0 4px 14px rgba(29,143,207,0.35)',
                  }}
                >
                  Bắt đầu làm bài
                </Button>
              </Link>
            </div>
          ))}
          <Link href="/learn" style={{ marginTop: 8 }}>
            <Text type="secondary" style={{ fontSize: 13 }}>
              Để sau, về trang chủ →
            </Text>
          </Link>
        </div>
      )}
    </div>
  );
}
