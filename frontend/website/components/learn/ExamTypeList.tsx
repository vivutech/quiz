'use client';

import {
  BookOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  ReadOutlined,
  RightOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { Button, Card, Col, Empty, Row, Space, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { formatExamAvailability, formatExamDepartments } from '@/lib/learn-exam';

type ExamBrief = {
  id: string;
  title: string;
  type: 'PRACTICE' | 'MOCK' | 'CONTEST';
  status: string;
  timeLimitMins: number | null;
  displayMode: string;
  maxAttemptsPerUser?: number | null;
  availableFrom?: string | null;
  availableUntil?: string | null;
  examDepartments?: { department: { id: string; name: string } }[];
  _count?: { attempts?: number };
};

type Props = {
  examType: 'PRACTICE' | 'MOCK';
  title: string;
  subtitle: string;
  icon: ReactNode;
  accent: string; // hex
  emptyText?: string;
};

export function ExamTypeList({ examType, title, subtitle, icon, accent, emptyText }: Props) {
  const [exams, setExams] = useState<ExamBrief[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch<ExamBrief[]>(`/exams?type=${examType}`)
      .then((data) => {
        if (!cancelled) setExams(data);
      })
      .catch(() => {
        if (!cancelled) setExams([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [examType]);

  return (
    <div className="lpShellPad" style={{ maxWidth: 1200, margin: '0 auto' }}>
      {/* Header — compact, mobile-friendly */}
      <div
        className="lpHeader"
        style={{
          background: `linear-gradient(135deg, ${accent}14 0%, #ffffff 80%)`,
          borderColor: `${accent}22`,
        }}
      >
        <div
          className="lpHeaderIcon"
          style={{ background: `${accent}1a`, color: accent }}
        >
          {icon}
        </div>
        <div className="lpHeaderBody">
          <h2 className="lpHeaderTitle">{title}</h2>
          <p className="lpHeaderSub">{subtitle}</p>
        </div>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40 }}>
          <Spin />
        </div>
      ) : exams.length === 0 ? (
        <Card style={{ borderRadius: 16, border: '1px dashed #e2e8f0' }}>
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              <Typography.Text type="secondary">
                {emptyText ?? 'Chưa có đề nào khả dụng.'}
              </Typography.Text>
            }
          />
        </Card>
      ) : (
        <Row gutter={[16, 16]}>
          {exams.map((exam) => {
            const avail = formatExamAvailability(exam.availableFrom, exam.availableUntil);
            const deptText = formatExamDepartments(exam.examDepartments);
            return (
              <Col key={exam.id} xs={24} sm={12} lg={8}>
                <Card
                  hoverable
                  style={{
                    borderRadius: 14,
                    border: '1px solid #e6f1fa',
                    height: '100%',
                  }}
                  styles={{ body: { padding: 16 } }}
                >
                  <Space direction="vertical" size={10} style={{ width: '100%' }}>
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                      <div
                        style={{
                          width: 40,
                          height: 40,
                          borderRadius: 10,
                          background: `${accent}1a`,
                          color: accent,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 18,
                          flexShrink: 0,
                        }}
                      >
                        {examType === 'PRACTICE' ? <ReadOutlined /> : <FileTextOutlined />}
                      </div>
                      <Typography.Paragraph
                        strong
                        ellipsis={{ rows: 2 }}
                        style={{ margin: 0, fontSize: 15, color: 'rgba(0,0,0,0.88)' }}
                      >
                        {exam.title}
                      </Typography.Paragraph>
                    </div>

                    <Space size={6} wrap>
                      <Tag
                        color={examType === 'PRACTICE' ? 'blue' : 'orange'}
                        style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}
                      >
                        {examType === 'PRACTICE' ? 'Ôn luyện' : 'Thi thử'}
                      </Tag>
                      {avail.canStart ? (
                        <Tag color="success" style={{ margin: 0, borderRadius: 999 }}>
                          Đang mở
                        </Tag>
                      ) : (
                        <Tag color="default" style={{ margin: 0, borderRadius: 999 }}>
                          {avail.shortLabel}
                        </Tag>
                      )}
                    </Space>

                    <Space size={10} wrap style={{ color: 'rgba(0,0,0,0.55)', fontSize: 12 }}>
                      {exam.timeLimitMins ? (
                        <span>
                          <ClockCircleOutlined /> {exam.timeLimitMins} phút
                        </span>
                      ) : null}
                      <span>
                        <TeamOutlined /> {deptText}
                      </span>
                      {exam._count?.attempts != null ? (
                        <span>
                          <BookOutlined /> {exam._count.attempts} lượt
                        </span>
                      ) : null}
                    </Space>

                    <Link href={`/learn/attempt/start?examId=${exam.id}`} style={{ display: 'block' }}>
                      <Button
                        type="primary"
                        block
                        disabled={!avail.canStart}
                        style={{
                          borderRadius: 10,
                          background: avail.canStart ? accent : undefined,
                          borderColor: avail.canStart ? accent : undefined,
                          fontWeight: 600,
                        }}
                      >
                        Làm ngay <RightOutlined />
                      </Button>
                    </Link>
                  </Space>
                </Card>
              </Col>
            );
          })}
        </Row>
      )}
    </div>
  );
}
