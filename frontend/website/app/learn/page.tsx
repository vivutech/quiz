'use client';

import { BookOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { Button, Card, Col, Empty, Row, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type ExamBrief = {
  id: string;
  title: string;
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
};

export default function LearnHomePage() {
  const [exams, setExams] = useState<ExamBrief[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<ExamBrief[]>('/exams');
      setExams(data);
    } catch {
      setExams([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <Typography.Title level={4}>Đề luyện tập</Typography.Title>
      <Typography.Paragraph type="secondary">
        Chọn một đề đã xuất bản để bắt đầu. Hệ thống tạo lượt thi và lưu đáp án theo từng câu.
      </Typography.Paragraph>
      <Row gutter={[16, 16]} style={{ marginTop: 24 }}>
        <Col xs={24}>
          <Card loading={loading} title={<><BookOutlined /> Đề có sẵn</>}>
            {exams.length === 0 && !loading ? (
              <Empty description="Chưa có đề xuất bản" />
            ) : (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {exams.map((e) => (
                  <li
                    key={e.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '12px 0',
                      borderBottom: '1px solid #f0f0f0',
                    }}
                  >
                    <div>
                      <Typography.Text strong>{e.title}</Typography.Text>
                      <div style={{ marginTop: 4 }}>
                        {e.timeLimitMins != null && <Tag>{e.timeLimitMins} phút</Tag>}
                        <Tag color="green">{e.status}</Tag>
                      </div>
                    </div>
                    <Link href={`/learn/attempt/start?examId=${e.id}`}>
                      <Button type="primary" icon={<PlayCircleOutlined />} style={{ background: '#059669' }}>
                        Làm bài
                      </Button>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
}
