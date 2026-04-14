'use client';

import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, Button, Space, Spin, Typography } from 'antd';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

function StartInner() {
  const sp = useSearchParams();
  const examId = sp?.get('examId') ?? null;
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!examId) {
      setErr('Thiếu mã đề (examId).');
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setErr(null);
      try {
        const att = await apiFetch<{ id: string }>(`/exams/${examId}/attempts/start`, { method: 'POST' });
        if (!cancelled) router.replace(`/learn/attempt/${att.id}`);
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'Không bắt đầu được bài thi');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [examId, router]);

  if (err) {
    return (
      <div style={{ maxWidth: 520, margin: '48px auto', padding: '0 16px' }}>
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <Alert type="error" showIcon message="Không thể bắt đầu lượt thi" description={err} />
          <Space wrap>
            <Link href="/learn">
              <Button type="primary" icon={<ArrowLeftOutlined />}>
                Về danh sách đề
              </Button>
            </Link>
            <Button onClick={() => router.refresh()}>Thử lại</Button>
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Các lý do thường gặp: đề chưa đến giờ mở hoặc đã hết hạn, đã hết số lượt làm, hoặc đề không dành cho đơn vị
            của tài khoản.
          </Typography.Text>
        </Space>
      </div>
    );
  }

  return (
    <div style={{ textAlign: 'center', padding: 48 }}>
      <Space direction="vertical" size="middle">
        <Spin size="large" />
        <Typography.Text type="secondary">
          {loading ? 'Đang khởi tạo lượt thi…' : 'Đang chuyển trang…'}
        </Typography.Text>
      </Space>
    </div>
  );
}

export default function StartAttemptPage() {
  return (
    <Suspense
      fallback={
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin size="large" />
          <div style={{ marginTop: 16 }}>
            <Typography.Text type="secondary">Đang tải…</Typography.Text>
          </div>
        </div>
      }
    >
      <StartInner />
    </Suspense>
  );
}
