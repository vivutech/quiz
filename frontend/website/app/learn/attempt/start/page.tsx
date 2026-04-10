'use client';

import { Typography } from 'antd';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

function StartInner() {
  const sp = useSearchParams();
  const examId = sp?.get('examId') ?? null;
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!examId) {
      setErr('Thiếu examId');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const att = await apiFetch<{ id: string }>(`/exams/${examId}/attempts/start`, { method: 'POST' });
        if (!cancelled) router.replace(`/learn/attempt/${att.id}`);
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : 'Không bắt đầu được bài thi');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [examId, router]);

  if (err) {
    return (
      <div>
        <Typography.Text type="danger">{err}</Typography.Text>
      </div>
    );
  }

  return (
    <div style={{ textAlign: 'center', padding: 48 }}>
      <Typography.Text>Đang khởi tạo lượt thi…</Typography.Text>
    </div>
  );
}

export default function StartAttemptPage() {
  return (
    <Suspense
      fallback={
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Typography.Text>Đang tải…</Typography.Text>
        </div>
      }
    >
      <StartInner />
    </Suspense>
  );
}
