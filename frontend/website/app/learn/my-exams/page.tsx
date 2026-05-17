'use client';

/**
 * Trang "Đề của tôi" — list các đề user đã tự tạo (USER_CUSTOM).
 *
 * Phase 2 — migrated to unified shell (PageShell + PageHero + EmptyState +
 * LoadingPlaceholder). All hardcoded #1d8fcf removed in favor of CSS vars.
 */

import {
  ClockCircleOutlined,
  DeleteOutlined,
  EyeOutlined,
  FileTextOutlined,
  FolderOpenOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Modal, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import {
  EmptyState,
  LoadingPlaceholder,
  PageHero,
  PageShell,
} from '@/components/learn/shell';

const { Title, Paragraph, Text } = Typography;

type MyExam = {
  id: string;
  title: string;
  instruction: string | null;
  timeLimitMins: number | null;
  visibility: 'PRIVATE' | 'COURSE' | 'PUBLIC';
  revealAnswersAfterSubmit: boolean;
  createdAt: string;
  updatedAt: string;
  _count: { attempts: number };
  /** Phase X — section-aware count (STATIC slots + RANDOM_TOPIC count + RANDOM_CURATED pickCount). */
  questionCount: number;
};

const VISIBILITY_META: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  PRIVATE: { label: 'Riêng tư', icon: <UserOutlined />, color: 'default' },
  COURSE: { label: 'Khoá học', icon: <TeamOutlined />, color: 'blue' },
  PUBLIC: { label: 'Công khai', icon: <EyeOutlined />, color: 'green' },
};

export default function MyExamsPage() {
  const [exams, setExams] = useState<MyExam[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const r = await apiFetch<MyExam[]>('/exams/user-custom/mine');
      setExams(r);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tải được danh sách');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleDelete = (exam: MyExam) => {
    Modal.confirm({
      title: 'Xoá đề thi này?',
      content: `Sẽ xoá vĩnh viễn "${exam.title}" và toàn bộ ${exam._count.attempts} lượt thi liên quan.`,
      okText: 'Xoá',
      okButtonProps: { danger: true },
      cancelText: 'Huỷ',
      onOk: async () => {
        try {
          await apiFetch(`/exams/user-custom/${exam.id}`, { method: 'DELETE' });
          load();
        } catch (e) {
          Modal.error({
            title: 'Không xoá được',
            content: e instanceof Error ? e.message : String(e),
          });
        }
      },
    });
  };

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn/practice', label: 'Ôn luyện' }}
        icon={<FolderOpenOutlined />}
        eyebrow="ĐỀ TỰ TẠO"
        title="Đề của tôi"
        subtitle="Đề thi tự tạo từ ngân hàng câu hỏi — làm đi làm lại, không lên BXH chính."
        actions={
          <Link href="/learn/exams/create">
            <Button type="primary" icon={<PlusOutlined />}>
              Tạo đề mới
            </Button>
          </Link>
        }
      />

      {err && (
        <Alert
          type="error"
          showIcon
          message={err}
          closable
          onClose={() => setErr(null)}
          style={{ marginBottom: 'var(--space-4)', borderRadius: 'var(--radius-md)' }}
        />
      )}

      {loading ? (
        <LoadingPlaceholder size="lg" />
      ) : exams.length === 0 ? (
        <Card style={{ borderRadius: 'var(--radius-lg)' }}>
          <EmptyState
            icon={<FolderOpenOutlined />}
            title="Bạn chưa tạo đề nào"
            description="Tạo đề đầu tiên từ ngân hàng câu hỏi để rèn luyện theo cách của bạn."
            action={
              <Link href="/learn/exams/create">
                <Button type="primary" icon={<PlusOutlined />}>
                  Tạo đề đầu tiên
                </Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <div
          style={{
            display: 'grid',
            gap: 'var(--space-4)',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
          }}
        >
          {exams.map((exam) => {
            const vis = VISIBILITY_META[exam.visibility];
            return (
              <Card
                key={exam.id}
                style={{ borderRadius: 'var(--radius-lg)', height: '100%' }}
                styles={{ body: { display: 'flex', flexDirection: 'column', height: '100%' } }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 8, flexWrap: 'wrap' }}>
                    <Tag color={vis.color}>{vis.icon} {vis.label}</Tag>
                    {!exam.revealAnswersAfterSubmit && (
                      <Tag color="warning">🔒 Ẩn đáp án</Tag>
                    )}
                  </div>
                  <Title level={5} style={{ marginBottom: 4 }}>{exam.title}</Title>
                  {exam.instruction && (
                    <Paragraph type="secondary" style={{ fontSize: 13, marginBottom: 12 }} ellipsis={{ rows: 2 }}>
                      {exam.instruction}
                    </Paragraph>
                  )}
                  <div style={{ display: 'flex', gap: 12, fontSize: 13, color: 'var(--ink-500)', flexWrap: 'wrap', marginBottom: 12 }}>
                    <span><FileTextOutlined /> {exam.questionCount} câu</span>
                    {exam.timeLimitMins && <span><ClockCircleOutlined /> {exam.timeLimitMins} phút</span>}
                    <span><Text type="secondary">📊 {exam._count.attempts} lượt</Text></span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <Link href={`/learn/attempt/start?examId=${exam.id}`} style={{ flex: 1 }}>
                    <Button block type="primary" icon={<PlayCircleOutlined />}>
                      Làm bài
                    </Button>
                  </Link>
                  <Button danger icon={<DeleteOutlined />} onClick={() => handleDelete(exam)} aria-label="Xoá đề" />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
