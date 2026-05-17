'use client';

/**
 * FollowButton — single-topic follow/unfollow toggle.
 *
 * Optimistic update: flip the visual state on click, fire the API in the
 * background. On failure, revert and toast. Why optimistic: follow is a
 * low-risk action where users tap repeatedly across cards, so any per-tap
 * latency feels broken. Server roundtrip ~150ms × N taps would compound.
 *
 * The component is uncontrolled by default (manages its own follow state
 * from the initial prop), but exposes `onChange` so parents can mirror the
 * state into a list/grid for instant counter updates.
 *
 * Idempotency on the BE side (Phase 1) means double-clicks are safe.
 */

import { CheckCircleFilled, PlusOutlined } from '@ant-design/icons';
import { App, Button } from 'antd';
import type { ButtonProps } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';

interface Props {
  topicId: string;
  initialFollowed: boolean;
  /** Called after the local state flips (whether or not the API succeeds —
   *  on failure, called again with the reverted value). */
  onChange?: (followed: boolean) => void;
  size?: ButtonProps['size'];
  /** Hide the leading icon. Useful inside dense rows. */
  iconless?: boolean;
  /** Show short labels ("Theo dõi" / "Đã theo dõi" → "+" / "✓"). */
  compact?: boolean;
  block?: boolean;
}

export function FollowButton({
  topicId,
  initialFollowed,
  onChange,
  size = 'middle',
  iconless = false,
  compact = false,
  block = false,
}: Props) {
  const { message } = App.useApp();
  const [followed, setFollowed] = useState(initialFollowed);
  const [loading, setLoading] = useState(false);

  // Sync if parent prop changes (e.g. list re-fetched).
  useEffect(() => {
    setFollowed(initialFollowed);
  }, [initialFollowed]);

  // Avoid double-fires from rapid clicks: ignore clicks while a request is
  // in flight. (Idempotent BE means it'd succeed anyway, but skipping the
  // round-trip is cheaper.)
  const inFlight = useRef(false);

  const onClick = useCallback(
    async (e: React.MouseEvent) => {
      // Stop propagation when nested inside a clickable card (prevents the
      // card's navigation handler from firing on the same click).
      e.preventDefault();
      e.stopPropagation();
      if (inFlight.current) return;
      inFlight.current = true;

      const next = !followed;
      // Optimistic flip
      setFollowed(next);
      setLoading(true);
      onChange?.(next);

      try {
        await apiFetch(`/topics/feed/${topicId}/follow`, {
          method: next ? 'POST' : 'DELETE',
        });
        // Success — keep optimistic state.
      } catch (err) {
        // Revert
        setFollowed(!next);
        onChange?.(!next);
        message.error(
          err instanceof Error
            ? err.message
            : next
              ? 'Không theo dõi được. Thử lại?'
              : 'Không bỏ theo dõi được. Thử lại?',
        );
      } finally {
        setLoading(false);
        inFlight.current = false;
      }
    },
    [followed, topicId, onChange, message],
  );

  const label = followed
    ? compact
      ? '✓'
      : 'Đang theo dõi'
    : compact
      ? '+'
      : 'Theo dõi';

  // Brand-blue filled when not yet followed (primary CTA — "join"); outline
  // green check when followed (de-emphasised, but clearly affirmative).
  const style = followed
    ? {
        color: '#15803d',
        borderColor: 'rgba(34,197,94,0.35)',
        background: '#ffffff',
        fontWeight: 600,
        borderRadius: 8,
      }
    : {
        background: '#1d8fcf',
        borderColor: '#1d8fcf',
        color: '#ffffff',
        fontWeight: 600,
        borderRadius: 8,
      };

  return (
    <Button
      type={followed ? 'default' : 'primary'}
      size={size}
      block={block}
      loading={loading}
      onClick={onClick}
      icon={
        iconless || compact
          ? undefined
          : followed
            ? <CheckCircleFilled />
            : <PlusOutlined />
      }
      style={style}
      aria-pressed={followed}
      aria-label={followed ? `Đang theo dõi (nhấn để bỏ)` : `Theo dõi môn học`}
    >
      {label}
    </Button>
  );
}
