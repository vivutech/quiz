'use client';

/**
 * Onboarding — pick ≥3 topics so the system can personalize content.
 *
 * Flow:
 *   1. GET /topics/feed?pageSize=200&sort=popular  → load all ACTIVE topics.
 *   2. User toggles selections in TopicGridPicker (≥3 enables CTA).
 *   3. POST /topics/feed/me/onboarding { topicIds } in one transaction.
 *   4. Redirect to /learn on success.
 *
 * Why pageSize=200: onboarding is a one-shot flow where we show everything;
 * pagination would just add UX friction (user wants to see all 50–100 topics
 * to find the right 3). 200 is a soft cap; if the catalog grows beyond, we'll
 * paginate or virtualize.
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

const MIN_SELECT = MIN_TOPICS_TO_ONBOARD;
const SOFT_MAX_WARN = SOFT_MAX_TOPICS_WARN;

const { Title, Paragraph, Text } = Typography;

type ListResponse = {
  items: TopicForPicker[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export default function OnboardingTopicsPage() {
  const router = useRouter();
  const { message } = App.useApp();

  const [topics, setTopics] = useState<TopicForPicker[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Load topics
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
            e instanceof Error ? e.message : 'Không tải được danh sách chủ đề',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [message]);

  const onToggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const remaining = useMemo(() => {
    return Math.max(0, MIN_SELECT - selected.size);
  }, [selected.size]);

  const overSoftCap = selected.size > SOFT_MAX_WARN;

  const onSubmit = useCallback(async () => {
    if (selected.size < MIN_SELECT) return;
    if (overSoftCap) {
      const proceed = window.confirm(
        `Bạn đang chọn ${selected.size} chủ đề. Quá nhiều có thể làm gợi ý kém chính xác. Tiếp tục?`,
      );
      if (!proceed) return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/topics/feed/me/onboarding', {
        method: 'POST',
        body: JSON.stringify({ topicIds: Array.from(selected) }),
      });
      message.success(`Đã lưu ${selected.size} chủ đề. Chào mừng bạn!`);
      router.replace('/learn');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu được. Thử lại?');
      setSubmitting(false);
    }
  }, [selected, overSoftCap, message, router]);

  const ctaDisabled = selected.size < MIN_SELECT || submitting;
  const ctaLabel =
    submitting
      ? 'Đang lưu…'
      : selected.size < MIN_SELECT
        ? `Chọn thêm ${remaining} chủ đề`
        : `Tiếp tục (${selected.size} chủ đề)`;

  return (
    <div
      style={{
        maxWidth: 1180,
        margin: '0 auto',
        padding: '32px 24px 140px',
      }}
    >
      {/* Hero copy — friendly framing so existing users don't feel forced */}
      <div style={{ marginBottom: 28 }}>
        <Text
          style={{
            color: '#1d8fcf',
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: 1.2,
            textTransform: 'uppercase',
          }}
        >
          Chào mừng bạn
        </Text>
        <Title level={2} style={{ margin: '6px 0 8px' }}>
          Bạn quan tâm chủ đề nào?
        </Title>
        <Paragraph type="secondary" style={{ fontSize: 15, maxWidth: 720, margin: 0 }}>
          Chọn ít nhất <strong>{MIN_SELECT}</strong> chủ đề để hệ thống ưu tiên đề thi,
          câu hỏi và gợi ý ôn luyện phù hợp với bạn. Bạn có thể đổi bất cứ lúc nào sau
          này ở trang hồ sơ.
        </Paragraph>
      </div>

      {/* Live counter (a11y: aria-live for screen readers per skill C4) */}
      <div
        aria-live="polite"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          background:
            selected.size >= MIN_SELECT
              ? 'rgba(34,197,94,0.10)'
              : 'rgba(29,143,207,0.10)',
          color: selected.size >= MIN_SELECT ? '#15803d' : '#1d8fcf',
          padding: '8px 14px',
          borderRadius: 999,
          fontSize: 13,
          fontWeight: 600,
          marginBottom: 18,
          transition: 'background 200ms ease, color 200ms ease',
        }}
      >
        {selected.size === 0
          ? `Hãy chọn ít nhất ${MIN_SELECT} chủ đề`
          : selected.size < MIN_SELECT
            ? `Đã chọn ${selected.size}/${MIN_SELECT} — chọn thêm ${remaining}`
            : `Đã chọn ${selected.size} chủ đề ✓`}
      </div>

      <TopicGridPicker
        topics={topics}
        selectedIds={selected}
        onToggle={onToggle}
        loading={loading}
        mode="onboarding"
      />

      {/* Sticky bottom bar with primary CTA */}
      <div
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(255,255,255,0.96)',
          backdropFilter: 'blur(12px)',
          borderTop: '1px solid var(--learn-border, rgba(15,23,42,0.08))',
          padding: '14px 24px',
          zIndex: 20,
        }}
      >
        <div
          style={{
            maxWidth: 1180,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <Text style={{ fontSize: 13, color: 'var(--ink-500)' }}>
            {selected.size === 0
              ? 'Bạn chưa chọn chủ đề nào'
              : `Đã chọn ${selected.size} chủ đề`}
          </Text>
          <Button
            type="primary"
            size="large"
            disabled={ctaDisabled}
            loading={submitting}
            onClick={onSubmit}
            style={{
              minWidth: 220,
              borderRadius: 10,
              background: ctaDisabled ? undefined : '#1d8fcf',
              borderColor: ctaDisabled ? undefined : '#1d8fcf',
            }}
          >
            {ctaLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
