'use client';

/**
 * /learn/courses — danh sách khoá học mà tôi đang theo + lớp trong từng khoá.
 */

import { ApartmentOutlined, BookOutlined, ReadOutlined, RightOutlined } from '@ant-design/icons';
import { Card, Space, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  EmptyState,
  ErrorState,
  LoadingPlaceholder,
  PageHero,
  PageShell,
} from '@/components/learn/shell';
import { apiFetch } from '@/lib/api';

type CourseRow = {
  id: string;
  name: string;
  description: string | null;
  _count?: { classes: number; examCourses: number };
  classes: Array<{ id: string; name: string; startsAt: string | null; endsAt: string | null }>;
};

type ClassRow = {
  id: string;
  name: string;
  course?: { id: string; name: string } | null;
};

export default function LearnCoursesPage() {
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [myClasses, setMyClasses] = useState<ClassRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [c, cl] = await Promise.all([
          apiFetch<CourseRow[]>('/me/courses'),
          apiFetch<ClassRow[]>('/me/classes'),
        ]);
        if (cancelled) return;
        setCourses(c);
        setMyClasses(cl);
      } catch (e) {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : 'Không tải được');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <LoadingPlaceholder />;
  if (error) return <ErrorState description={error} />;

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn', label: 'Trang chủ' }}
        icon={<ReadOutlined />}
        eyebrow="HỌC TẬP"
        title="Khoá học của tôi"
        subtitle="Các khoá đang theo, lớp đang ở và lộ trình tuần."
      />

      {courses.length === 0 ? (
        <EmptyState title="Chưa có khoá học nào" description="Bạn chưa được gắn vào khoá học nào. Liên hệ quản trị viên để được thêm." />
      ) : (
        <Space direction="vertical" size={20} style={{ width: '100%' }}>
          {courses.map((c) => {
            const classesInCourse = myClasses.filter(
              (cl) => cl.course && cl.course.id === c.id,
            );
            return (
              <Card key={c.id}>
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  <Space style={{ width: '100%', justifyContent: 'space-between' }} wrap>
                    <Space>
                      <BookOutlined style={{ fontSize: 18 }} />
                      <Typography.Title level={4} style={{ margin: 0 }}>
                        {c.name}
                      </Typography.Title>
                    </Space>
                    <Space>
                      <Tag icon={<ApartmentOutlined />}>{c._count?.classes ?? c.classes.length} lớp</Tag>
                      <Tag>{c._count?.examCourses ?? 0} đề được gán</Tag>
                    </Space>
                  </Space>
                  {c.description && (
                    <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
                      {c.description}
                    </Typography.Paragraph>
                  )}

                  {classesInCourse.length > 0 ? (
                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        LỚP CỦA TÔI TRONG KHOÁ
                      </Typography.Text>
                      {classesInCourse.map((cl) => (
                        <Link key={cl.id} href={`/learn/classes/${cl.id}`}>
                          <Card hoverable size="small">
                            <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                              <Typography.Text strong>{cl.name}</Typography.Text>
                              <RightOutlined />
                            </Space>
                          </Card>
                        </Link>
                      ))}
                    </Space>
                  ) : (
                    <Typography.Text type="secondary">
                      Bạn chưa được phân lớp trong khoá này.
                    </Typography.Text>
                  )}
                </Space>
              </Card>
            );
          })}
        </Space>
      )}
    </PageShell>
  );
}
