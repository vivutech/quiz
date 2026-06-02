'use client';

/**
 * useAntiCheat — track + report anti-cheat events trong attempt page.
 *
 * Capture:
 *   - document.visibilitychange (TAB_HIDDEN)
 *   - window.blur/focus (WINDOW_BLUR)
 *   - document.fullscreenchange (FULLSCREEN_EXIT → trigger auto-submit)
 *   - copy/paste events
 *   - contextmenu (RIGHT_CLICK)
 *   - keydown Ctrl+P (PRINT_ATTEMPT)
 *
 * Batch + flush:
 *   - Buffer events trong Map keyed by clientEventId
 *   - Flush every 3s qua POST /attempts/:id/events
 *   - Final flush khi unmount + navigator.sendBeacon khi pagehide
 *
 * Policy (FIX-4 / Q3 user choice = strictest):
 *   - Request fullscreen khi gọi `start()`
 *   - FULLSCREEN_EXIT → onAutoSubmit callback (caller call API submit)
 *
 * Hook KHÔNG enforce auto-submit — chỉ raise callback. Caller (attempt page)
 * có quyền cancel (vd: nếu user đã ở review mode).
 */

import { useCallback, useEffect, useRef } from 'react';

export type AntiCheatEventType =
  | 'TAB_HIDDEN'
  | 'WINDOW_BLUR'
  | 'FULLSCREEN_EXIT'
  | 'COPY'
  | 'PASTE'
  | 'RIGHT_CLICK'
  | 'PRINT_ATTEMPT'
  | 'DEVTOOLS_OPEN'
  | 'AUTO_SUBMITTED';

interface QueuedEvent {
  clientEventId: string;
  type: AntiCheatEventType;
  occurredAt: string;
  durationMs?: number;
  metadata?: Record<string, unknown>;
}

interface Options {
  /** ID lượt thi đang làm. Khi null → hook idle (no-op). */
  attemptId: string | null;
  /** Bật anti-cheat. Disable khi xem review hoặc preview. */
  active: boolean;
  /** Auth token để gửi beacon (sendBeacon không support header). Em truyền qua query? Nope — beacon dùng body, FE inject Authorization qua fetch fallback. */
  getToken: () => string | null;
  /** Endpoint POST events — default `/api/attempts/:id/events`. */
  endpoint?: (attemptId: string) => string;
  /** Callback khi cần auto-submit (FULLSCREEN_EXIT hoặc TAB_HIDDEN > threshold ms). */
  onAutoSubmit?: (reason: AntiCheatEventType) => void;
  /** Callback khi có event mới — caller dùng để hiển thị toast/modal warning. */
  onEvent?: (event: QueuedEvent) => void;
  /** Cấu hình threshold. Default: tab hidden 30s → auto-submit. */
  tabHiddenAutoSubmitMs?: number;
}

/** Generate UUID v4 client-side (không cần thư viện). */
function uuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  // Fallback cho browser cũ — không cryptographically secure nhưng đủ cho dedupe.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export function useAntiCheat({
  attemptId,
  active,
  getToken,
  endpoint = (id) => `/api/attempts/${id}/events`,
  onAutoSubmit,
  onEvent,
  tabHiddenAutoSubmitMs = 30_000,
}: Options) {
  const queueRef = useRef<QueuedEvent[]>([]);
  const flushTimerRef = useRef<number | null>(null);
  const tabHiddenAtRef = useRef<number | null>(null);
  const autoSubmittedRef = useRef(false);

  /** Push event vào queue + schedule flush. */
  const push = useCallback(
    (type: AntiCheatEventType, opts?: { durationMs?: number; metadata?: Record<string, unknown> }) => {
      if (!attemptId || !active || autoSubmittedRef.current) return;
      const event: QueuedEvent = {
        clientEventId: uuid(),
        type,
        occurredAt: new Date().toISOString(),
        durationMs: opts?.durationMs,
        metadata: opts?.metadata,
      };
      queueRef.current.push(event);
      onEvent?.(event);
    },
    [attemptId, active, onEvent],
  );

  /** Flush buffered events lên server qua fetch (có header Authorization). */
  const flush = useCallback(
    async (useBeacon = false) => {
      if (!attemptId) return;
      if (queueRef.current.length === 0) return;
      const events = queueRef.current.splice(0, queueRef.current.length);
      const url = endpoint(attemptId);
      const body = JSON.stringify({ events });
      const token = getToken();

      // sendBeacon dùng cho pagehide — không thể set custom header (Authorization).
      // Compromise: gửi token qua body field cho beacon path; backend cần handle
      // (chưa implement BE side, MVP em chấp nhận mất event khi pagehide nếu
      // sendBeacon không support auth). Production cần thêm endpoint public auth-by-body.
      if (useBeacon && typeof navigator !== 'undefined' && navigator.sendBeacon) {
        try {
          navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }));
          return;
        } catch {
          // ignore — fall through to fetch attempt
        }
      }

      try {
        await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body,
          // keepalive cho phép request finish khi tab close — vẫn hỗ trợ header.
          keepalive: true,
        });
      } catch {
        // Network fail — events lost. KHÔNG re-queue tránh memory bloat khi
        // backend down lâu. UI vẫn hiển thị warning đúng cho user.
      }
    },
    [attemptId, endpoint, getToken],
  );

  /** Trigger auto-submit guard — chỉ chạy 1 lần per attempt. */
  const triggerAutoSubmit = useCallback(
    (reason: AntiCheatEventType) => {
      if (autoSubmittedRef.current) return;
      autoSubmittedRef.current = true;
      // Log lý do auto-submit + flush ngay.
      push('AUTO_SUBMITTED', { metadata: { reason } });
      void flush();
      onAutoSubmit?.(reason);
    },
    [push, flush, onAutoSubmit],
  );

  /** Request browser fullscreen. Gọi từ click event để pass user-gesture check. */
  const requestFullscreen = useCallback(async (): Promise<boolean> => {
    if (typeof document === 'undefined') return false;
    const el = document.documentElement;
    try {
      // Safari: webkitRequestFullscreen. Edge/Chrome/FF: requestFullscreen.
      const fn =
        el.requestFullscreen ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (el as any).webkitRequestFullscreen ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (el as any).mozRequestFullScreen ||
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (el as any).msRequestFullscreen;
      if (!fn) return false;
      await fn.call(el);
      return true;
    } catch {
      return false;
    }
  }, []);

  // ── Register DOM listeners khi active ────────────────────────────────────
  useEffect(() => {
    if (!attemptId || !active) return;

    // visibilitychange — TAB_HIDDEN với durationMs tính khi tab quay lại.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        tabHiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible' && tabHiddenAtRef.current) {
        const durationMs = Date.now() - tabHiddenAtRef.current;
        tabHiddenAtRef.current = null;
        push('TAB_HIDDEN', { durationMs });
        if (durationMs >= tabHiddenAutoSubmitMs) {
          triggerAutoSubmit('TAB_HIDDEN');
        }
      }
    };

    const onBlur = () => {
      // Đè lên visibilitychange — chỉ log nếu chưa có tabHiddenAtRef.
      if (!tabHiddenAtRef.current) push('WINDOW_BLUR');
    };

    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        push('FULLSCREEN_EXIT');
        triggerAutoSubmit('FULLSCREEN_EXIT');
      }
    };

    const onCopy = () => push('COPY');
    const onPaste = () => push('PASTE');
    const onContextMenu = (e: MouseEvent) => {
      push('RIGHT_CLICK');
      e.preventDefault(); // Optional: block context menu
    };
    const onKeyDown = (e: KeyboardEvent) => {
      // Ctrl+P / Cmd+P → print attempt
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        push('PRINT_ATTEMPT');
        e.preventDefault();
      }
    };

    const onPageHide = () => {
      // Flush trên unload — sendBeacon path.
      void flush(true);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('copy', onCopy);
    document.addEventListener('paste', onPaste);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('pagehide', onPageHide);

    // Periodic flush every 3s
    flushTimerRef.current = window.setInterval(() => {
      void flush();
    }, 3000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('copy', onCopy);
      document.removeEventListener('paste', onPaste);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pagehide', onPageHide);
      if (flushTimerRef.current) {
        window.clearInterval(flushTimerRef.current);
        flushTimerRef.current = null;
      }
      // Final flush khi unmount
      void flush();
    };
  }, [attemptId, active, push, flush, triggerAutoSubmit, tabHiddenAutoSubmitMs]);

  return {
    requestFullscreen,
    /** Gọi từ caller khi cần manual log (vd: detect right click via Ant Design Menu). */
    log: push,
    /** Force flush — vd: trước khi navigate away. */
    flushNow: () => flush(false),
  };
}
