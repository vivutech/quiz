'use client';

/**
 * Trang "Đề của tôi" — list các đề user đã tự tạo (USER_CUSTOM).
 */

import {
  ArrowLeftOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileTextOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Alert, Button, Card, Empty, Modal, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

const { Title, Paragraph, Text } = Typography;
const ACCENT = '#1d8fcf';

type MyExam = {
  id: string;
  title: string;
  instruction: string | null;
  timeLimitMins: number | null;
  visibility: 'PRIVATE' | 'DEPARTMENT' | 'PUBLIC';
  revealAnswersAfterSubmit: boolean;
  createdAt: string;
  updatedAt: string;
  _count: { examQuestions: number; attempts: number };
};

const VISIBILITY_META: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  PRIVATE: { label: 'Riêng tư', icon: <UserOutlined />, color: 'default' },
  DEPARTMENT: { label: 'Phòng ban', icon: <TeamOutlined />, color: 'blue' },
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

  if (loading) {
    return <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}><Spin size="large" /></div>;
  }

  return (
    <div style={{ width: '100%', maxWidth: 1100, margin: '0 auto', padding: '16px 12px 80px' }}>
      <div style={{ marginBottom: 12 }}>
        <Link href="/learn/practice"><Button type="text" icon={<ArrowLeftOutlined />}>Ôn luyện</Button></Link>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 24 }}>
        <div>
          <Title level={2} style={{ marginBottom: 4 }}>Đề của tôi</Title>
          <Paragraph type="secondary" style={{ marginBottom: 0 }}>
            Đề thi tự tạo từ ngân hàng câu hỏi — làm đi làm lại, không lên BXH chính.
          </Paragraph>
        </div>
        <Link href="/learn/exams/create">
          <Button type="primary" size="large" icon={<PlusOutlined />} style={{ background: ACCENT, borderColor: ACCENT, borderRadius: 12 }}>
            Tạo đề mới
          </Button>
        </Link>
      </div>

      {err && <Alert type="error" showIcon message={err} closable style={{ marginBottom: 16 }} />}

      {exams.length === 0 ? (
        <Card style={{ borderRadius: 16, textAlign: 'center', padding: 40 }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <div>
                <Text strong style={{ fontSize: 16 }}>Bạn chưa tạo đề nào</Text>
                <br />
                <Text type="secondary">Tạo đề đầu tiên từ ngân hàng câu hỏi để rèn luyện theo cách của bạn.</Text>
              </div>
            }
          >
            <Link href="/learn/exams/create">
              <Button type="primary" icon={<PlusOutlined />} style={{ background: ACCENT, borderColor: ACCENT, marginTop: 12 }}>
                Tạo đề đầu tiên
              </Button>
            </Link>
          </Empty>
        </Card>
      ) : (
        <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))' }}>
          {exams.map((exam) => {
            const vis = VISIBILITY_META[exam.visibility];
            return (
              <Card
                key={exam.id}
                style={{ borderRadius: 16, height: '100%' }}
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
                  <div style={{ display: 'flex', gap: 12, fontSize: 13, color: '#64748b', flexWrap: 'wrap', marginBottom: 12 }}>
                    <span><FileTextOutlined /> {exam._count.examQuestions} câu</span>
                    {exam.timeLimitMins && <span><ClockCircleOutlined /> {exam.timeLimitMins} phút</span>}
                    <span>📊 {exam._count.attempts} lượt</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <Link href={`/learn/attempt/start?examId=${exam.id}`} style={{ flex: 1 }}>
                    <Button block type="primary" icon={<PlayCircleOutlined />} style={{ background: ACCENT, borderColor: ACCENT, borderRadius: 8 }}>
                      Làm bài
                    </Button>
                  </Link>
                  <Button danger icon={<DeleteOutlined />} onClick={() => handleDelete(exam)} />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
