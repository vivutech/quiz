'use client';

/**
 * /learn/practice/history — Lịch sử phiên ôn (PC-P2-5).
 *
 * Gọi GET /practice/sessions/mine?limit=N. Filter client-side:
 *   - Mode: TOPIC (tự tạo) / WRONG_REVIEW / Tất cả
 *   - Trạng thái: COMPLETED / IN_PROGRESS / Tất cả
 *   - Search by topic name
 *
 * Click row → /learn/practice/session/[id] (đã tồn tại).
 *
 * Phase 3 sẽ thêm date range picker + export. MVP đủ để user xem lại bài đã làm.
 */

import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  FieldTimeOutlined,
  FireOutlined,
  PlayCircleOutlined,
  ReadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { Alert, Card, Empty, Input, Segmented, Space, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { PageHero, PageShell } from '@/components/learn/shell';
import { apiFetch } from '@/lib/api';

interface PracticeSessionRow {
  id: string;
  mode: 'TOPIC' | 'WRONG_REVIEW';
  subjectIds: string[];
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  status: 'IN_PROGRESS' | 'COMPLETED' | string;
  scorePercent: string | number | null;
  startedAt: string;
  finishedAt: string | null;
  timeLimitMins: number | null;
  topicNames: string[];
}

type ModeFilter = 'ALL' | 'TOPIC' | 'WRONG_REVIEW';
type StatusFilter = 'ALL' | 'COMPLETED' | 'IN_PROGRESS';

export default function PracticeHistoryPage() {
  const [rows, setRows] = useState<PracticeSessionRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [modeFilter, setModeFilter] = useState<ModeFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    apiFetch<PracticeSessionRow[]>('/practice/sessions/mine?limit=100')
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Không tải được lịch sử');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredRows = useMemo(() => {
    if (!rows) return [];
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (modeFilter !== 'ALL' && r.mode !== modeFilter) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (q) {
        const hay = r.topicNames.join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, modeFilter, statusFilter, search]);

  return (
    <PageShell>
      <PageHero
        eyebrow="LỊCH SỬ"
        title="Phiên ôn luyện của tôi"
        subtitle={rows ? `${rows.length} phiên gần đây` : 'Đang tải…'}
        icon={<FieldTimeOutlined style={{ fontSize: 22 }} />}
      />

      <Card style={{ borderRadius: 14, marginBottom: 12 }} styles={{ body: { padding: 14 } }}>
        <Space wrap size={12} style={{ width: '100%' }}>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Tìm theo tên môn…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ maxWidth: 280 }}
          />
          <Segmented
            value={modeFilter}
            onChange={(v) => setModeFilter(v as ModeFilter)}
            options={[
              { label: 'Mọi loại', value: 'ALL' },
              { label: 'Tự tạo', value: 'TOPIC' },
              { label: 'Câu sai', value: 'WRONG_REVIEW' },
            ]}
          />
          <Segmented
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as StatusFilter)}
            options={[
              { label: 'Mọi trạng thái', value: 'ALL' },
              { label: 'Đã xong', value: 'COMPLETED' },
              { label: 'Đang dở', value: 'IN_PROGRESS' },
            ]}
          />
        </Space>
      </Card>

      {error ? (
        <Alert type="error" showIcon message={error} style={{ borderRadius: 12 }} />
      ) : !rows ? (
        <div style={{ textAlign: 'center', padding: 48 }}>
          <Spin />
        </div>
      ) : filteredRows.length === 0 ? (
        <Card style={{ borderRadius: 14, border: '1px dashed #e5e7eb' }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              rows.length === 0
                ? 'Bạn chưa có phiên ôn luyện nào.'
                : 'Không có phiên nào khớp bộ lọc hiện tại.'
            }
          />
        </Card>
      ) : (
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          {filteredRows.map((row) => (
            <SessionRow key={row.id} row={row} />
          ))}
        </Space>
      )}
    </PageShell>
  );
}

function SessionRow({ row }: { row: PracticeSessionRow }) {
  const isInProgress = row.status === 'IN_PROGRESS';
  const score = row.scorePercent != null ? Number(row.scorePercent) : null;
  const scoreColor =
    score == null ? '#9ca3af' : score >= 70 ? '#10b981' : score >= 40 ? '#f59e0b' : '#ef4444';
  const dateStr = new Date(row.startedAt).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <Link href={`/learn/practice/session/${row.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
      <Card
        hoverable
        size="small"
        styles={{ body: { padding: 14 } }}
        style={{
          borderRadius: 12,
          border: '1px solid #e5e7eb',
          borderLeft: `4px solid ${isInProgress ? '#f59e0b' : scoreColor}`,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {/* Mode icon + label */}
          <div style={{ flexShrink: 0, width: 36, textAlign: 'center', fontSize: 18 }}>
            {row.mode === 'WRONG_REVIEW' ? (
              <FireOutlined style={{ color: '#dc2626' }} />
            ) : (
              <ReadOutlined style={{ color: '#2563eb' }} />
            )}
          </div>

          {/* Topic + meta */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Typography.Text strong style={{ fontSize: 14 }}>
                {row.topicNames.length > 0 ? row.topicNames.join(' + ') : 'Phiên ôn luyện'}
              </Typography.Text>
              {row.mode === 'WRONG_REVIEW' ? (
                <Tag color="red" style={{ fontSize: 10, margin: 0 }}>
                  Câu sai
                </Tag>
              ) : null}
              {isInProgress ? (
                <Tag color="warning" style={{ fontSize: 10, margin: 0 }}>
                  Đang dở
                </Tag>
              ) : null}
            </div>
            <Space size={10} style={{ fontSize: 12, color: '#6b7280', marginTop: 4 }}>
              <span>
                <ClockCircleOutlined /> {dateStr}
              </span>
              <span>
                <ReadOutlined /> {row.answeredCount}/{row.totalQuestions} câu
              </span>
              {!isInProgress ? (
                <span>
                  <CheckCircleOutlined /> {row.correctCount} đúng
                </span>
              ) : null}
            </Space>
          </div>

          {/* Score / CTA */}
          <div style={{ textAlign: 'right', minWidth: 90 }}>
            {isInProgress ? (
              <span style={{ color: '#f59e0b', fontSize: 13, fontWeight: 600 }}>
                <PlayCircleOutlined /> Tiếp tục
              </span>
            ) : score != null ? (
              <div style={{ fontSize: 20, fontWeight: 700, color: scoreColor }}>{Math.round(score)}%</div>
            ) : (
              <span style={{ color: '#9ca3af', fontSize: 12 }}>—</span>
            )}
          </div>
        </div>
      </Card>
    </Link>
  );
}
