'use client';

import { Tag, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Row = {
  id: string;
  status: string;
  startTime: string;
  endTime: string | null;
  totalScore: string | null;
  exam: { title: string };
};

const ATTEMPT_STATUS_LABELS: Record<string, string> = {
  IN_PROGRESS: 'Đang làm',
  SUBMITTED: 'Đã nộp',
  PENDING_GRADING: 'Chờ chấm',
  COMPLETED: 'Hoàn thành',
  EXPIRED: 'Hết giờ',
};

export default function HistoryPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Row[]>('/attempts/me')
      .then(setRows)
      .catch(() => setRows([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Typography.Title level={4}>Lịch sử luyện tập</Typography.Title>
      <Typography.Paragraph type="secondary">
        Các lượt thi đã tạo. Bấm vào mã lượt để xem chi tiết (đáp án đã nộp / điểm).
      </Typography.Paragraph>
      {loading ? (
        <Typography.Text>Đang tải…</Typography.Text>
      ) : rows.length === 0 ? (
        <Typography.Text type="secondary">Chưa có lượt thi.</Typography.Text>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {rows.map((r) => (
            <li
              key={r.id}
              style={{
                padding: '12px 0',
                borderBottom: '1px solid #f0f0f0',
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <Typography.Text strong>{r.exam.title}</Typography.Text>
                <div style={{ marginTop: 4 }}>
                  <Tag>{ATTEMPT_STATUS_LABELS[r.status] ?? r.status}</Tag>
                  {r.totalScore != null && <Tag color="green">Điểm: {r.totalScore}</Tag>}
                </div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {r.startTime}
                </Typography.Text>
              </div>
              <Link href={`/learn/attempt/${r.id}`}>Xem</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
