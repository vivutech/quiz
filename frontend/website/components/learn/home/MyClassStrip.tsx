'use client';

/**
 * Compact strip cho dashboard /learn — hiển thị lớp tôi + bài sắp đến hạn.
 * Đặt ngay sau TodayHero để học viên thấy ngay context lớp + việc cần làm.
 *
 * Nếu user chưa có lớp/assignment nào → render null (homepage giữ nguyên flow).
 */

import { ApartmentOutlined, ClockCircleOutlined, RightOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type ClassRow = {
  id: string;
  name: string;
  course?: { id: string; name: string } | null;
};

type AssignmentRow = {
  id: string;
  examId: string;
  type: string;
  title: string | null;
  isRequired: boolean;
  resolvedEndsAt: string | null;
  exam: { id: string; title: string };
  class: { id: string; name: string; courseId: string };
};

function deadlineColor(endsAt: string | null): string {
  if (!endsAt) return '#94a3b8';
  const diff = dayjs(endsAt).diff(dayjs(), 'hour');
  if (diff < 0) return '#dc2626';
  if (diff < 48) return '#f59e0b';
  return '#475569';
}

export function MyClassStrip() {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [upcoming, setUpcoming] = useState<AssignmentRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      apiFetch<ClassRow[]>('/me/classes').catch(() => [] as ClassRow[]),
      apiFetch<AssignmentRow[]>('/me/assignments?status=upcoming').catch(
        () => [] as AssignmentRow[],
      ),
    ]).then(([cls, asn]) => {
      if (cancelled) return;
      setClasses(cls);
      setUpcoming(asn.slice(0, 4));
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Hide nếu user chưa có lớp/bài giao — giữ trang home gọn cho user mới.
  if (!loaded) return null;
  if (classes.length === 0 && upcoming.length === 0) return null;

  const primaryClass = classes[0];

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(220px, 1fr) 2fr',
        gap: 12,
        padding: '14px 16px',
        background: 'var(--surface-elevated, #fff)',
        border: '1px solid var(--border-200, #e5e7eb)',
        borderRadius: 14,
        boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
      }}
      className="myClassStrip"
    >
      {/* My class card */}
      {primaryClass ? (
        <Link
          href={`/learn/classes/${primaryClass.id}`}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            padding: '8px 12px',
            borderRadius: 10,
            background: 'linear-gradient(135deg, rgba(124,58,237,0.06) 0%, rgba(168,85,247,0.04) 100%)',
            border: '1px solid rgba(124,58,237,0.18)',
            textDecoration: 'none',
            color: 'inherit',
            transition: 'transform 0.15s ease',
          }}
        >
          <span
            style={{
              fontSize: 11,
              fontWeight: 500,
              color: '#7c3aed',
              letterSpacing: '0.04em',
            }}
          >
            <ApartmentOutlined style={{ marginRight: 4 }} />
            LỚP CỦA TÔI
          </span>
          <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink-800, #1f2937)' }}>
            {primaryClass.name}
          </span>
          {primaryClass.course?.name && (
            <span style={{ fontSize: 12, color: 'var(--ink-500, #6b7280)' }}>
              {primaryClass.course.name}
            </span>
          )}
        </Link>
      ) : (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            padding: '8px 12px',
            borderRadius: 10,
            background: '#f8fafc',
            border: '1px dashed #cbd5e1',
          }}
        >
          <span style={{ fontSize: 11, color: '#64748b' }}>
            <ApartmentOutlined style={{ marginRight: 4 }} /> CHƯA Ở LỚP NÀO
          </span>
          <span style={{ fontSize: 13, color: '#475569' }}>
            Liên hệ giáo viên để được thêm vào lớp.
          </span>
        </div>
      )}

      {/* Upcoming list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 500,
            color: '#475569',
            letterSpacing: '0.04em',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span>
            <ClockCircleOutlined style={{ marginRight: 4 }} />
            BÀI SẮP ĐẾN HẠN
          </span>
          <Link
            href="/learn/assignments"
            style={{ fontSize: 11, color: '#7c3aed', textDecoration: 'none' }}
          >
            Xem tất cả <RightOutlined style={{ fontSize: 9 }} />
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <div style={{ fontSize: 13, color: '#64748b', padding: '8px 0' }}>
            Không có bài nào cần nộp. 🎉
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {upcoming.map((a) => (
              <Link
                key={a.id}
                href={`/learn/attempt/start?examId=${a.examId}`}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  padding: '6px 10px',
                  borderRadius: 8,
                  fontSize: 13,
                  textDecoration: 'none',
                  color: 'var(--ink-700, #374151)',
                  background: 'transparent',
                  border: '1px solid transparent',
                  transition: 'background 0.15s ease, border-color 0.15s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#f8fafc';
                  e.currentTarget.style.borderColor = '#e2e8f0';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.borderColor = 'transparent';
                }}
              >
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    flex: 1,
                  }}
                >
                  {a.isRequired && (
                    <span
                      style={{
                        display: 'inline-block',
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: '#dc2626',
                        marginRight: 6,
                      }}
                    />
                  )}
                  {a.title || a.exam.title}
                  <span style={{ marginLeft: 6, fontSize: 11, color: '#94a3b8' }}>
                    · {a.class.name}
                  </span>
                </span>
                {a.resolvedEndsAt && (
                  <span
                    style={{
                      fontSize: 11,
                      color: deadlineColor(a.resolvedEndsAt),
                      fontWeight: 500,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {dayjs(a.resolvedEndsAt).format('DD/MM HH:mm')}
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
