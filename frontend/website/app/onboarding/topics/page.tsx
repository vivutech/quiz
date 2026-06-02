'use client';

/**
 * Onboarding — pick ≥3 topics so the system can personalise content.
 *
 * Flow:
 *   1. GET /topics/feed?pageSize=200&sort=popular  → load all ACTIVE topics.
 *   2. User toggles selections in TopicGridPicker (≥3 enables CTA).
 *   3. POST /topics/feed/me/onboarding { subjectIds } in one transaction.
 *      (Phase 5 rename — backend DTO field is `subjectIds`. Field name là
 *      subject sau khi rename Topic→Subject; URL path giữ `/topics/feed` cho
 *      backward compat.)
 *   4. Redirect to /learn on success.
 */

import { App, Button, Typography } from 'antd';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import {
  MIN_TOPICS_TO_ONBOARD,
  SOFT_MAX_TOPICS_WARN,
} from '@/lib/topic-onboarding';
import {
  TopicGridPicker,
  type TopicForPicker,
} from '@/components/topics/TopicGridPicker';

const { Title, Paragraph, Text } = Typography;

type ListResponse = {
  items: TopicForPicker[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

const MIN_SELECT = MIN_TOPICS_TO_ONBOARD;
const SOFT_MAX_WARN = SOFT_MAX_TOPICS_WARN;

// Progress bar: fills as the user selects more topics (caps at MIN_SELECT for
// the "unlock" fill; beyond that the bar stays full and turns green).
function SelectionProgress({
  selected,
  min,
}: {
  selected: number;
  min: number;
}) {
  const pct = Math.min(100, (selected / min) * 100);
  const done = selected >= min;

  return (
    <div style={{ marginBottom: 24 }}>
      {/* Label row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
        }}
      >
        <Text
          aria-live="polite"
          style={{
            fontSize: 13,
            fontWeight: 600,
            color: done ? '#15803d' : 'var(--brand-primary)',
            transition: 'color 250ms ease',
          }}
        >
          {selected === 0
            ? `Hãy chọn ít nhất ${min} môn học để tiếp tục`
            : selected < min
              ? `Đã chọn ${selected} / ${min} — còn ${min - selected} nữa`
              : `✓ Đã chọn ${selected} môn học — bạn có thể tiếp tục!`}
        </Text>
        <Text style={{ fontSize: 12, color: 'var(--ink-400)' }}>
          {selected}/{min}
        </Text>
      </div>

      {/* Track */}
      <div
        style={{
          height: 6,
          background: 'rgba(15,23,42,0.08)',
          borderRadius: 999,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: '100%',
            width: `${pct}%`,
            background: done
              ? 'linear-gradient(90deg,#16a34a,#22c55e)'
              : 'var(--brand-gradient)',
            borderRadius: 999,
            transition: 'width 200ms ease-out, background 300ms ease',
          }}
        />
      </div>
    </div>
  );
}

export default function OnboardingTopicsPage() {
  const router = useRouter();
  const { message } = App.useApp();

  const [topics, setTopics] = useState<TopicForPicker[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await apiFetch<ListResponse>(
          '/topics/feed?pageSize=200&sort=popular',
        );
        if (cancelled) return;
        setTopics(r.items);
      } catch (e) {
        if (!cancelled) {
          message.error(
            e instanceof Error ? e.message : 'Không tải được danh sách môn học',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [message]);

  const onToggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const remaining = useMemo(() => Math.max(0, MIN_SELECT - selected.size), [selected.size]);
  const overSoftCap = selected.size > SOFT_MAX_WARN;

  const onSubmit = useCallback(async () => {
    if (selected.size < MIN_SELECT) return;
    if (overSoftCap) {
      const proceed = window.confirm(
        `Bạn đang chọn ${selected.size} môn học. Quá nhiều có thể làm gợi ý kém chính xác. Tiếp tục?`,
      );
      if (!proceed) return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/topics/feed/me/onboarding', {
        method: 'POST',
        // BE DTO field rename (Phase 5): subjectIds. Trước đây FE gửi topicIds
        // → BE reject 400 "property topicIds should not exist".
        body: JSON.stringify({ subjectIds: Array.from(selected) }),
      });
      message.success(`Đã lưu ${selected.size} môn học. Chào mừng bạn!`);
      router.replace('/learn');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được. Thử lại?');
      setSubmitting(false);
    }
  }, [selected, overSoftCap, message, router]);

  const ctaDisabled = selected.size < MIN_SELECT || submitting;
  const ctaLabel = submitting
    ? 'Đang lưu…'
    : selected.size < MIN_SELECT
      ? `Chọn thêm ${remaining} môn học nữa`
      : `Bắt đầu học  →`;

  return (
    <>
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .ob-page { animation: fadeUp 280ms ease-out both; }
        @media (max-width: 640px) {
          .ob-hero-title { font-size: 22px !important; }
        }
      `}</style>

      <div
        className="ob-page"
        style={{
          maxWidth: 1160,
          margin: '0 auto',
          padding: '36px 20px 160px',
        }}
      >
        {/* ── Hero copy ───────────────────────────────────────────────── */}
        <div style={{ marginBottom: 32 }}>
          {/* Step badge */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(29,143,207,0.10)',
              color: 'var(--brand-primary)',
              borderRadius: 999,
              padding: '4px 12px',
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: 0.6,
              marginBottom: 14,
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 18,
                height: 18,
                background: 'var(--brand-primary)',
                color: '#fff',
                borderRadius: '50%',
                fontSize: 10,
                fontWeight: 800,
              }}
            >
              1
            </span>
            THIẾT LẬP HỒ SƠ HỌC TẬP
          </div>

          <Title
            level={2}
            className="ob-hero-title"
            style={{ margin: '0 0 10px', fontWeight: 700, color: 'var(--ink-900)' }}
          >
            Bạn quan tâm môn học nào?
          </Title>
          <Paragraph
            type="secondary"
            style={{ fontSize: 15, maxWidth: 660, margin: 0, lineHeight: 1.6 }}
          >
            Chọn ít nhất{' '}
            <strong style={{ color: 'var(--ink-800)' }}>{MIN_SELECT} môn học</strong> để
            hệ thống ưu tiên đề thi, câu hỏi và gợi ý ôn luyện phù hợp với bạn.
            Bạn có thể đổi bất cứ lúc nào ở trang hồ sơ.
          </Paragraph>
        </div>

        {/* ── Progress bar ────────────────────────────────────────────── */}
        <SelectionProgress selected={selected.size} min={MIN_SELECT} />

        {/* ── Topic grid ──────────────────────────────────────────────── */}
        <TopicGridPicker
          topics={topics}
          selectedIds={selected}
          onToggle={onToggle}
          loading={loading}
          mode="onboarding"
          layout="accordion"
        />
      </div>

      {/* ── Sticky CTA bar ──────────────────────────────────────────────── */}
      <div
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(255,255,255,0.97)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          borderTop: '1px solid rgba(15,23,42,0.08)',
          padding: '12px 20px',
          zIndex: 20,
        }}
      >
        <div
          style={{
            maxWidth: 1160,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          {/* Left side — selection summary */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {selected.size === 0 ? (
              <Text style={{ fontSize: 13, color: 'var(--ink-400)' }}>
                Chưa chọn môn học nào
              </Text>
            ) : (
              <>
                {/* mini counter pill */}
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    background: selected.size >= MIN_SELECT
                      ? 'rgba(21,128,61,0.10)'
                      : 'rgba(29,143,207,0.10)',
                    color: selected.size >= MIN_SELECT ? '#15803d' : 'var(--brand-primary)',
                    borderRadius: 999,
                    padding: '5px 12px',
                    fontSize: 13,
                    fontWeight: 600,
                    transition: 'background 250ms ease, color 250ms ease',
                    flexShrink: 0,
                  }}
                >
                  <span>{selected.size >= MIN_SELECT ? '✓' : '○'}</span>
                  <span>
                    {selected.size} môn học đã chọn
                  </span>
                </div>
                {selected.size < MIN_SELECT && (
                  <Text style={{ fontSize: 12, color: 'var(--ink-400)' }}>
                    cần thêm {remaining}
                  </Text>
                )}
              </>
            )}
          </div>

          {/* Right side — CTA button */}
          <Button
            type="primary"
            size="large"
            disabled={ctaDisabled}
            loading={submitting}
            onClick={onSubmit}
            style={{
              minWidth: 200,
              borderRadius: 12,
              height: 44,
              fontSize: 15,
              fontWeight: 600,
              background: ctaDisabled
                ? undefined
                : 'linear-gradient(90deg, var(--brand-primary) 0%, var(--brand-primary-light) 100%)',
              borderColor: ctaDisabled ? undefined : 'transparent',
              boxShadow: ctaDisabled
                ? 'none'
                : '0 4px 14px rgba(29,143,207,0.35)',
              transition: 'all 200ms ease',
              flexShrink: 0,
            }}
          >
            {ctaLabel}
          </Button>
        </div>
      </div>
    </>
  );
}
