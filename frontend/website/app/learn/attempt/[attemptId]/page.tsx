'use client';

import { SaveOutlined, SendOutlined, UploadOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Checkbox, Drawer, Progress, Input, Radio, Space, Tag, Typography, Upload, message } from 'antd';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch, getToken, presignUpload, registerSubmission } from '@/lib/api';
import { createAttemptsSocket } from '@/lib/realtime';
import type { Socket } from 'socket.io-client';
import { PageHeader } from '@/components/learn/PageHeader';

const CLIENT_META = '__client' as const;

type ClientMeta = {
  currentEaqId?: string;
  lastTouchedAt?: string;
  lastSavedAt?: string;
};

type Snap = {
  type?: string;
  content?: string;
  options?: unknown;
  correctAnswer?: unknown;
};

type Eaq = {
  id: string;
  questionId: string;
  orderIndex: number;
  snapshot: Snap | null;
  points: string;
  examQuestion?: {
    id: string;
    section: { id: string; code: string; title: string; orderIndex: number } | null;
    group?: { id: string; code: string; pickCount: number } | null;
  } | null;
};

type AttemptRes = {
  id: string;
  status: string;
  startTime?: string;
  answersState: Record<string, unknown>;
  exam: { title: string; displayMode: string; timeLimitMins?: number | null };
  examAttemptQuestions: Eaq[];
  totalScore?: string | null;
  attemptDetails?: {
    id: string;
    questionId: string;
    examAttemptQuestionId?: string | null;
    studentAnswer?: unknown;
    scoreEarned?: string | null;
    isCorrect?: boolean | null;
    teacherComment?: string | null;
  }[];
  submissionFiles?: { id: string; questionId: string; fileName: string; storageUrl: string }[];
};

function optionLetters(n: number) {
  return Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
}

function formatCountdown(totalSec: number) {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getClientMeta(v: Record<string, unknown>): ClientMeta {
  const raw = v[CLIENT_META];
  if (raw && typeof raw === 'object') return raw as ClientMeta;
  return {};
}

function fmtAnswer(v: unknown): string {
  if (v === undefined || v === null) return '—';
  if (Array.isArray(v)) return v.map(String).join(', ');
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

export default function AttemptPage() {
  const params = useParams();
  const attemptId = (params?.attemptId as string | undefined) ?? '';
  const [data, setData] = useState<AttemptRes | null>(null);
  const [loading, setLoading] = useState(true);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [tick, setTick] = useState(0);
  const [saving, setSaving] = useState(false);
  const [lastSaveOk, setLastSaveOk] = useState<Date | null>(null);
  const [wsState, setWsState] = useState<'idle' | 'connected' | 'disconnected'>('idle');
  const [tocOpen, setTocOpen] = useState(false);
  const [activeEaqId, setActiveEaqId] = useState<string | null>(null);
  const [navAnim, setNavAnim] = useState<'next' | 'prev' | 'jump'>('jump');

  const valuesRef = useRef(values);
  valuesRef.current = values;
  const doneRef = useRef(false);

  const socketRef = useRef<Socket | null>(null);
  const scrolledRef = useRef(false);
  const autoSubmitFiredRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const att = await apiFetch<AttemptRes>(`/attempts/${attemptId}`);
      setData(att);
      const st = { ...(att.answersState || {}) } as Record<string, unknown>;
      setValues(st);
      const q = sessionStorage.getItem(`attempt_queue_${attemptId}`);
      if (q && att.status === 'IN_PROGRESS') {
        try {
          const parsed = JSON.parse(q) as Record<string, unknown>;
          await apiFetch(`/attempts/${attemptId}/answers`, {
            method: 'PATCH',
            body: JSON.stringify({ answersState: parsed }),
          });
          sessionStorage.removeItem(`attempt_queue_${attemptId}`);
          message.info('Đã đồng bộ bài làm từ bộ nhớ tạm (mất mạng trước đó).');
          const again = await apiFetch<AttemptRes>(`/attempts/${attemptId}`);
          setData(again);
          setValues({ ...(again.answersState || {}) });
        } catch {
          /* giữ queue */
        }
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải bài');
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    scrolledRef.current = false;
    autoSubmitFiredRef.current = false;
  }, [attemptId]);

  const flushSave = useCallback(
    async (state: Record<string, unknown>, opts?: { silent?: boolean }) => {
      if (data?.status !== 'IN_PROGRESS' || !data?.id) return;
      setSaving(true);
      const merged = {
        ...state,
        [CLIENT_META]: {
          ...getClientMeta(state),
          lastSavedAt: new Date().toISOString(),
        },
      };
      try {
        await apiFetch(`/attempts/${attemptId}/answers`, {
          method: 'PATCH',
          body: JSON.stringify({ answersState: merged }),
        });
        sessionStorage.removeItem(`attempt_queue_${attemptId}`);
        setLastSaveOk(new Date());
        const sock = socketRef.current;
        if (sock?.connected) {
          sock.emit(
            'attempt:autosave',
            { attemptId, answersState: merged, token: getToken() },
            (ack: { ok?: boolean; error?: string }) => {
              if (ack && !ack.ok && process.env.NODE_ENV === 'development') {
                console.debug('[ws autosave ack]', ack);
              }
            },
          );
        }
      } catch {
        try {
          sessionStorage.setItem(`attempt_queue_${attemptId}`, JSON.stringify(merged));
        } catch {
          /* ignore */
        }
        if (!opts?.silent) {
          message.warning('Không lưu được — đang giữ bản nháp trên máy; thử lại khi có mạng.');
        }
      } finally {
        setSaving(false);
      }
    },
    [attemptId, data?.id, data?.status],
  );

  /** Debounce ~1s sau mỗi lần đổi đáp án */
  useEffect(() => {
    if (data?.status !== 'IN_PROGRESS' || !data?.id) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      void flushSave(valuesRef.current, { silent: true });
    }, 1000);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [values, data?.id, data?.status, flushSave]);

  /** Định kỳ 20s */
  useEffect(() => {
    if (data?.status !== 'IN_PROGRESS' || !data?.id) return;
    const id = window.setInterval(() => {
      void flushSave(valuesRef.current, { silent: true });
    }, 20_000);
    return () => clearInterval(id);
  }, [data?.id, data?.status, flushSave]);

  /** Socket.IO — song song với REST */
  useEffect(() => {
    if (data?.status !== 'IN_PROGRESS' || !data?.id) {
      socketRef.current?.close();
      socketRef.current = null;
      setWsState('idle');
      return;
    }
    const socket = createAttemptsSocket();
    socketRef.current = socket;
    socket.on('connect', () => {
      setWsState('connected');
      const t = getToken();
      if (t) socket.auth = { token: t };
    });
    socket.on('disconnect', () => setWsState('disconnected'));
    socket.on('connect_error', () => setWsState('disconnected'));
    return () => {
      socket.close();
      socketRef.current = null;
      setWsState('idle');
    };
  }, [data?.id, data?.status]);

  useEffect(() => {
    const onOnline = () => {
      const q = sessionStorage.getItem(`attempt_queue_${attemptId}`);
      if (q) {
        try {
          const st = JSON.parse(q) as Record<string, unknown>;
          void flushSave(st, { silent: true });
        } catch {
          /* ignore */
        }
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [attemptId, flushSave]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void load();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [load]);

  useEffect(() => {
    if (data?.status !== 'IN_PROGRESS' || !data?.id) return;
    const id = window.setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [data?.id, data?.status]);

  const rows = useMemo(() => [...(data?.examAttemptQuestions || [])].sort((a, b) => a.orderIndex - b.orderIndex), [data]);

  const groupedBySection = useMemo(() => {
    type Sec = { id: string; code: string; title: string; orderIndex: number } | null;
    const fallback: Sec = { id: '__AUTO__', code: 'AUTO', title: 'Phần tự động', orderIndex: 999 };
    const m = new Map<string, { section: Sec; items: Eaq[] }>();
    for (const r of rows) {
      const sec = r.examQuestion?.section ?? fallback;
      const key = sec ? `${sec.orderIndex}:${sec.id}` : '999:__AUTO__';
      const cur = m.get(key);
      if (cur) cur.items.push(r);
      else m.set(key, { section: sec, items: [r] });
    }
    return [...m.entries()]
      .sort((a, b) => {
        const ao = a[1].section?.orderIndex ?? 999;
        const bo = b[1].section?.orderIndex ?? 999;
        return ao - bo;
      })
      .map(([, v]) => v);
  }, [rows]);

  const groupedBySectionAndPool = useMemo(() => {
    return groupedBySection.map((sec) => {
      const pm = new Map<
        string,
        { key: string; title: string; items: Eaq[]; meta?: { pickCount?: number } }
      >();
      for (const r of sec.items) {
        const g = r.examQuestion?.group;
        const k = g?.code ? `POOL:${g.code}` : 'DIRECT';
        const title = g?.code ? `Pool ${g.code} (lấy ${g.pickCount})` : 'Câu trong phần';
        const cur = pm.get(k);
        if (cur) cur.items.push(r);
        else pm.set(k, { key: k, title, items: [r], meta: g ? { pickCount: g.pickCount } : undefined });
      }
      return { section: sec.section, pools: [...pm.values()] };
    });
  }, [groupedBySection]);

  const answerProgress = useMemo(() => {
    const total = rows.length || 0;
    let answered = 0;
    for (const r of rows) {
      const v = values[r.id];
      if (v === undefined || v === null) continue;
      if (Array.isArray(v) && v.length === 0) continue;
      if (typeof v === 'string' && v.trim() === '') continue;
      answered += 1;
    }
    return { total, answered, percent: total > 0 ? Math.round((answered / total) * 100) : 0 };
  }, [rows, values]);

  const tocItems = useMemo(() => {
    return groupedBySectionAndPool.flatMap((sec) => {
      const secLabel = sec.section ? `${sec.section.code} — ${sec.section.title}` : 'Phần tự động';
      return sec.pools.flatMap((p) => {
        return p.items.map((eaq, idx) => ({
          key: eaq.id,
          secLabel,
          poolLabel: p.title,
          idx: idx + 1,
          points: eaq.points,
          answered: (() => {
            const v = values[eaq.id];
            if (v === undefined || v === null) return false;
            if (Array.isArray(v)) return v.length > 0;
            if (typeof v === 'string') return v.trim() !== '';
            return true;
          })(),
        }));
      });
    });
  }, [groupedBySectionAndPool, values]);

  const setCurrentEaq = useCallback((id: string, cause?: 'next' | 'prev' | 'jump') => {
    setNavAnim(cause ?? 'jump');
    setActiveEaqId(id);
    // Khi đang làm bài: lưu meta để lần sau cuộn đúng câu.
    // Khi đã nộp/xem lịch sử: chỉ điều hướng UI, không ghi vào answersState.
    if (!doneRef.current) {
      setValues((prev) => ({
        ...prev,
        [CLIENT_META]: {
          ...getClientMeta(prev),
          currentEaqId: id,
          lastTouchedAt: new Date().toISOString(),
        },
      }));
    }
    requestAnimationFrame(() => {
      document.getElementById(`attempt-q-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  // tick: nhịp 1 giây để đồng hồ đếm ngược cập nhật (tick chỉ dùng để kích hoạt re-render)
  const remainingSec = (() => {
    if (!data?.startTime || data.exam?.timeLimitMins == null || data.exam.timeLimitMins <= 0) return null;
    const deadline = new Date(data.startTime).getTime() + data.exam.timeLimitMins * 60_000;
    return Math.max(0, Math.floor((deadline - Date.now()) / 1000));
  })();
  void tick;

  const detailsByEaqId = useMemo(() => {
    const m = new Map<string, NonNullable<AttemptRes['attemptDetails']>[number]>();
    for (const d of data?.attemptDetails || []) {
      if (d.examAttemptQuestionId) m.set(d.examAttemptQuestionId, d);
    }
    return m;
  }, [data?.attemptDetails]);

  const patchAnswer = useCallback((eaq: Eaq, answer: unknown) => {
    setValues((prev) => ({
      ...prev,
      [eaq.id]: answer,
      [CLIENT_META]: {
        ...getClientMeta(prev),
        currentEaqId: eaq.id,
        lastTouchedAt: new Date().toISOString(),
      },
    }));
  }, []);

  /** Cuộn tới câu đang làm (lần đầu sau khi tải) */
  useEffect(() => {
    if (loading || data?.status !== 'IN_PROGRESS' || !data?.id || rows.length === 0) return;
    if (scrolledRef.current) return;
    scrolledRef.current = true;
    const meta = getClientMeta(valuesRef.current);
    let target = meta.currentEaqId;
    if (!target) {
      const firstEmpty = rows.find((r) => {
        const v = valuesRef.current[r.id];
        if (v === undefined || v === null) return true;
        if (Array.isArray(v)) return v.length === 0;
        if (typeof v === 'string') return v.trim() === '';
        return false;
      });
      target = firstEmpty?.id || rows[0].id;
    }
    setActiveEaqId(target || rows[0].id);
    requestAnimationFrame(() => {
      document.getElementById(`attempt-q-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [loading, data?.id, data?.status, rows]);

  // Đồng bộ activeEaqId nếu user đã làm bài (patchAnswer set currentEaqId)
  useEffect(() => {
    // Khi xem lịch sử/đã nộp: không auto-sync theo __client, để nút Trước/Sau hoạt động.
    if (doneRef.current) return;
    const meta = getClientMeta(values);
    if (meta.currentEaqId && meta.currentEaqId !== activeEaqId) {
      setActiveEaqId(meta.currentEaqId);
    }
  }, [values, activeEaqId]);

  const save = async () => {
    await flushSave(values, { silent: false });
    message.success('Đã lưu nháp');
  };

  const submit = async () => {
    try {
      await flushSave(values, { silent: true });
      await apiFetch(`/attempts/${attemptId}/submit`, { method: 'POST' });
      message.success('Đã nộp bài');
      await load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi nộp');
    }
  };

  useEffect(() => {
    if (remainingSec !== 0 || !data || data.status !== 'IN_PROGRESS' || autoSubmitFiredRef.current) return;
    autoSubmitFiredRef.current = true;
    void (async () => {
      message.warning('Hết giờ — đang nộp bài…');
      try {
        await flushSave(valuesRef.current, { silent: true });
        await apiFetch(`/attempts/${attemptId}/submit`, { method: 'POST' });
        await load();
      } catch (e) {
        message.error(e instanceof Error ? e.message : 'Không nộp được — tải lại trang.');
        await load();
      }
    })();
  }, [remainingSec, data, attemptId, flushSave, load]);

  const renderQ = (eaq: Eaq) => {
    const snap = eaq.snapshot || {};
    const t = snap.type || '';
    const opts = Array.isArray(snap.options) ? (snap.options as string[]) : [];
    const letters = optionLetters(opts.length);
    const v = values[eaq.id];

    if (t === 'SINGLE_CHOICE' || t === 'LISTENING_MC' || t === 'READING_MC' || t === 'ERROR_IDENTIFICATION' || t === 'OFFICE_TASK') {
      return (
        <Radio.Group
          value={v as string | undefined}
          onChange={(e) => patchAnswer(eaq, e.target.value)}
        >
          <Space direction="vertical">
            {opts.map((opt, i) => (
              <Radio key={letters[i]} value={letters[i]}>
                <strong>{letters[i]}.</strong> {opt}
              </Radio>
            ))}
          </Space>
        </Radio.Group>
      );
    }

    if (t === 'MULTI_CHOICE') {
      const arr = Array.isArray(v) ? (v as string[]) : [];
      return (
        <Checkbox.Group
          value={arr}
          onChange={(checked) => patchAnswer(eaq, checked)}
        >
          <Space direction="vertical">
            {opts.map((opt, i) => (
              <Checkbox key={letters[i]} value={letters[i]}>
                <strong>{letters[i]}.</strong> {opt}
              </Checkbox>
            ))}
          </Space>
        </Checkbox.Group>
      );
    }

    if (t === 'ESSAY') {
      const files = (data?.submissionFiles || []).filter((f) => f.questionId === eaq.questionId);
      return (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Input.TextArea
            rows={6}
            value={typeof v === 'string' ? v : ''}
            onChange={(e) => patchAnswer(eaq, e.target.value)}
            placeholder="Viết câu trả lời…"
          />
          {files.length > 0 && (
            <Typography.Text type="secondary">
              Đã đính kèm:{' '}
              {files.map((f) => (
                <a key={f.id} href={f.storageUrl} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>
                  {f.fileName}
                </a>
              ))}
            </Typography.Text>
          )}
          <Upload
            maxCount={5}
            showUploadList
            customRequest={async (opt) => {
              const file = opt.file as File;
              try {
                const safe = file.name.replace(/[^\w.-]/g, '_');
                const key = `attempts/${attemptId}/${eaq.questionId}/${Date.now()}-${safe}`;
                const pres = await presignUpload(key, file.type || 'application/octet-stream');
                const put = await fetch(pres.uploadUrl, {
                  method: 'PUT',
                  body: file,
                  headers: { 'Content-Type': file.type || 'application/octet-stream' },
                });
                if (!put.ok) {
                  throw new Error(`Upload ${put.status}`);
                }
                const storageUrl = pres.publicUrl || pres.key;
                await registerSubmission(attemptId, {
                  questionId: eaq.questionId,
                  storageUrl,
                  fileName: file.name,
                  mimeType: file.type || undefined,
                  sizeBytes: String(file.size),
                });
                opt.onSuccess?.({}, file);
                message.success('Đã tải file lên');
                await load();
              } catch (e) {
                message.error(e instanceof Error ? e.message : 'Upload thất bại');
                opt.onError?.(e as Error);
              }
            }}
          >
            <Button icon={<UploadOutlined />}>Đính kèm file (tuỳ chọn)</Button>
          </Upload>
        </Space>
      );
    }

    return <Typography.Text type="secondary">Dạng câu {t || 'không xác định'} — nhập JSON tại chỗ (dev).</Typography.Text>;
  };

  const renderQOneByOne = (eaq: Eaq) => {
    const snap = eaq.snapshot || {};
    const t = snap.type || '';
    const opts = Array.isArray(snap.options) ? (snap.options as string[]) : [];
    const letters = optionLetters(opts.length);
    const v = values[eaq.id];

    const onPickSingle = (val: string) => patchAnswer(eaq, val);
    const onToggleMulti = (val: string) => {
      const arr = Array.isArray(v) ? (v as string[]) : [];
      const next = arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];
      patchAnswer(eaq, next);
    };

    if (t === 'SINGLE_CHOICE' || t === 'LISTENING_MC' || t === 'READING_MC' || t === 'ERROR_IDENTIFICATION' || t === 'OFFICE_TASK') {
      const cur = typeof v === 'string' ? v : '';
      return (
        <>
          <div className="learnQuizHint">
            <Typography.Text type="secondary">Chọn đúng <strong>1</strong> đáp án.</Typography.Text>
            <Tag color="blue">1 đáp án</Tag>
          </div>
          <div className="learnQuizOptions">
            {opts.map((opt, i) => {
              const key = letters[i];
              const selected = cur === key;
              return (
                <div
                  key={key}
                  className={['learnQuizOption', 'learnQuizOptionSingle', selected ? 'learnQuizOptionSelected' : ''].join(' ')}
                  role="button"
                  tabIndex={0}
                  onClick={() => onPickSingle(key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onPickSingle(key);
                  }}
                >
                  <div className="learnQuizLetter">{key}</div>
                  <div className="learnQuizOptionText">{opt}</div>
                </div>
              );
            })}
          </div>
        </>
      );
    }

    if (t === 'MULTI_CHOICE') {
      const arr = Array.isArray(v) ? (v as string[]) : [];
      return (
        <>
          <div className="learnQuizHint">
            <Typography.Text type="secondary">
              Câu này cho phép <strong>chọn nhiều</strong> đáp án (bấm lại để bỏ chọn).
            </Typography.Text>
            <Tag color="purple">Nhiều đáp án</Tag>
          </div>
          <div className="learnQuizOptions">
            {opts.map((opt, i) => {
              const key = letters[i];
              const selected = arr.includes(key);
              return (
                <div
                  key={key}
                  className={['learnQuizOption', 'learnQuizOptionMulti', selected ? 'learnQuizOptionSelected' : ''].join(' ')}
                  role="button"
                  tabIndex={0}
                  onClick={() => onToggleMulti(key)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onToggleMulti(key);
                  }}
                >
                  <div className="learnQuizLetter">{key}</div>
                  <div className="learnQuizOptionText">{opt}</div>
                </div>
              );
            })}
          </div>
        </>
      );
    }

    if (t === 'ESSAY') {
      const files = (data?.submissionFiles || []).filter((f) => f.questionId === eaq.questionId);
      return (
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Input.TextArea
            rows={6}
            value={typeof v === 'string' ? v : ''}
            onChange={(e) => patchAnswer(eaq, e.target.value)}
            placeholder="Viết câu trả lời…"
          />
          {files.length > 0 && (
            <Typography.Text type="secondary">
              Đã đính kèm:{' '}
              {files.map((f) => (
                <a key={f.id} href={f.storageUrl} target="_blank" rel="noreferrer" style={{ marginRight: 8 }}>
                  {f.fileName}
                </a>
              ))}
            </Typography.Text>
          )}
        </Space>
      );
    }

    return <Typography.Text type="secondary">Dạng câu {t || 'không xác định'}.</Typography.Text>;
  };

  const done = data?.status ? data.status !== 'IN_PROGRESS' : true;
  const isOneByOne = data?.exam?.displayMode === 'ONE_BY_ONE';

  const flat = useMemo(() => {
    // flatten theo thứ tự hiển thị: section -> pool -> items
    return groupedBySectionAndPool.flatMap((sec) =>
      sec.pools.flatMap((p) =>
        p.items.map((eaq, idx) => ({
          eaq,
          secLabel: sec.section ? `${sec.section.code} — ${sec.section.title}` : 'Phần tự động',
          poolLabel: p.title,
          withinPoolIdx: idx + 1,
        })),
      ),
    );
  }, [groupedBySectionAndPool]);

  const activeIndex = useMemo(() => {
    if (!flat.length) return 0;
    const id = activeEaqId || getClientMeta(values).currentEaqId;
    const i = id ? flat.findIndex((x) => x.eaq.id === id) : -1;
    return i >= 0 ? i : 0;
  }, [flat, activeEaqId, values]);

  const active = flat[activeIndex];

  if (loading || !data) {
    return <Typography.Text>Đang tải…</Typography.Text>;
  }

  doneRef.current = data.status !== 'IN_PROGRESS';

  return (
    <div>
      <PageHeader
        title={data.exam.title}
        subtitle="Làm bài và nộp kết quả. Hệ thống tự lưu đáp án."
        crumbs={[{ label: 'Ôn luyện', href: '/learn' }, { label: 'Làm bài' }]}
        extra={
          <Space wrap>
            {!done && (
              <>
                <Button icon={<SaveOutlined />} onClick={save} loading={saving}>
                  Lưu nháp
                </Button>
                <Button type="primary" icon={<SendOutlined />} onClick={submit} style={{ background: '#059669' }}>
                  Nộp bài
                </Button>
              </>
            )}
            <Button onClick={() => setTocOpen(true)}>Mục lục</Button>
          </Space>
        }
      />

      {!done && remainingSec != null && (
        <Alert
          style={{ marginBottom: 16 }}
          type={remainingSec < 300 ? 'warning' : 'info'}
          showIcon
          message={
            <Space wrap>
              <strong>Thời gian còn lại:</strong>
              <Typography.Text strong style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>
                {formatCountdown(remainingSec)}
              </Typography.Text>
              {saving && <Typography.Text type="secondary">Đang lưu…</Typography.Text>}
              {lastSaveOk && !saving && (
                <Typography.Text type="secondary">
                  Đã lưu {lastSaveOk.toLocaleTimeString()}
                </Typography.Text>
              )}
              <Typography.Text type="secondary">
                {wsState === 'connected' ? '● Realtime' : wsState === 'disconnected' ? '○ Mất kết nối realtime (vẫn lưu qua API)' : ''}
              </Typography.Text>
            </Space>
          }
          description="Đáp án được lưu tự động khi chọn; thêm lưu mỗi ~20s. Mất mạng: bài nháp trong trình duyệt được gửi lại khi có mạng."
        />
      )}

      {!done && remainingSec == null && (
        <Alert
          style={{ marginBottom: 16 }}
          type="info"
          showIcon
          message={
            <Space>
              <span>Đề không giới hạn thời gian (hoặc chưa cấu hình).</span>
              {saving && <Typography.Text type="secondary">Đang lưu…</Typography.Text>}
            </Space>
          }
        />
      )}

      {done && (
        <Alert
          style={{ marginBottom: 16 }}
          type={data.status === 'COMPLETED' ? 'success' : data.status === 'EXPIRED' ? 'warning' : 'info'}
          message={
            data.status === 'COMPLETED'
              ? `Hoàn thành — tổng điểm: ${data.totalScore ?? '—'}`
              : data.status === 'EXPIRED'
                ? 'Hết giờ làm bài — lượt thi đã đóng.'
                : `Trạng thái: ${data.status} (có phần cần chấm tay)`
          }
          showIcon
        />
      )}

      <Card style={{ marginBottom: 16, borderRadius: 14 }}>
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space>
            <Progress
              percent={answerProgress.percent}
              size="small"
              style={{ width: 200 }}
            />
            <Typography.Text type="secondary">
              Đã trả lời <strong>{answerProgress.answered}</strong>/{answerProgress.total}
            </Typography.Text>
          </Space>
          <Space wrap>
            <Link href="/learn/history">Lịch sử</Link>
            <Link href="/learn">Danh sách đề</Link>
          </Space>
        </Space>
      </Card>

      <Drawer
        title="Mục lục câu hỏi"
        placement="right"
        open={tocOpen}
        onClose={() => setTocOpen(false)}
        width={360}
      >
        <Space direction="vertical" style={{ width: '100%' }} size="small">
          {tocItems.map((it) => (
            <Button
              key={it.key}
              type={it.answered ? 'default' : 'dashed'}
              onClick={() => {
                setTocOpen(false);
                setCurrentEaq(it.key, 'jump');
              }}
              style={{ textAlign: 'left', height: 'auto', padding: '10px 12px', whiteSpace: 'normal' }}
            >
              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                <Typography.Text strong>
                  {it.secLabel}
                </Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {it.poolLabel}
                </Typography.Text>
                <Space wrap>
                  <Tag color={it.answered ? 'green' : 'default'}>{it.answered ? 'Đã làm' : 'Chưa làm'}</Tag>
                  <Tag>{`Câu ${it.idx}`}</Tag>
                  <Tag>{it.points} điểm</Tag>
                </Space>
              </Space>
            </Button>
          ))}
        </Space>
      </Drawer>

      {isOneByOne && active && (
        <div className="learnQuestionStage" style={{ marginBottom: 16 }}>
          <div className="learnQuizFrame learnQuestionViewport">
            <div
              key={active.eaq.id}
              className={[
                'learnQuestionSlide',
                navAnim === 'next' ? 'learnSlideNext' : navAnim === 'prev' ? 'learnSlidePrev' : 'learnSlideJump',
              ].join(' ')}
            >
              <div className="learnQuizTopbar">
                <div className="learnQuizMetaLeft">
                  <Tag color="blue">{active.secLabel}</Tag>
                  <Tag>{active.poolLabel}</Tag>
                  <Tag>{`Câu ${activeIndex + 1}/${flat.length}`}</Tag>
                  <Tag>{active.eaq.points} điểm</Tag>
                  {done && (() => {
                    const d = detailsByEaqId.get(active.eaq.id);
                    if (!d) return <Tag>Chưa có kết quả</Tag>;
                    if (d.isCorrect === true) return <Tag color="green">Đúng</Tag>;
                    if (d.isCorrect === false) return <Tag color="red">Sai</Tag>;
                    return <Tag color="gold">Chờ chấm</Tag>;
                  })()}
                </div>

                {flat.length > 0 && (
                  <Space>
                    <Button
                      size="small"
                      disabled={activeIndex <= 0}
                      onClick={() => {
                        const prev = flat[activeIndex - 1];
                        if (prev) setCurrentEaq(prev.eaq.id, 'prev');
                      }}
                    >
                      Trước
                    </Button>
                    <Button
                      size="small"
                      disabled={activeIndex >= flat.length - 1}
                      onClick={() => {
                        const next = flat[activeIndex + 1];
                        if (next) setCurrentEaq(next.eaq.id, 'next');
                      }}
                    >
                      Sau
                    </Button>
                  </Space>
                )}
              </div>

              <div className="learnQuizBody" id={`attempt-q-${active.eaq.id}`} style={{ scrollMarginTop: 88 }}>
                <div className="learnQuizQuestionBox">
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Câu hỏi
                  </Typography.Text>
                  <Typography.Title level={5} style={{ margin: '6px 0 0 0' }}>
                    {active.eaq.snapshot?.content || ''}
                  </Typography.Title>
                </div>

                {!done && renderQOneByOne(active.eaq)}

                {done && (
                  <Card type="inner" size="small" title="Kết quả câu này">
                    <Space direction="vertical" style={{ width: '100%' }} size="small">
                      <Typography.Text type="secondary">
                        <strong>Bạn chọn:</strong> {fmtAnswer(values[active.eaq.id])}
                      </Typography.Text>
                      <Typography.Text type="secondary">
                        <strong>Đáp án đúng:</strong> {fmtAnswer(active.eaq.snapshot?.correctAnswer)}
                      </Typography.Text>
                      {(() => {
                        const d = detailsByEaqId.get(active.eaq.id);
                        if (!d) return null;
                        return (
                          <>
                            {d.scoreEarned != null && (
                              <Typography.Text type="secondary">
                                <strong>Điểm câu này:</strong> {d.scoreEarned}
                              </Typography.Text>
                            )}
                            {d.teacherComment && d.teacherComment.trim() !== '' && (
                              <Typography.Paragraph style={{ marginBottom: 0 }}>
                                <strong>Nhận xét:</strong> {d.teacherComment}
                              </Typography.Paragraph>
                            )}
                          </>
                        );
                      })()}
                    </Space>
                  </Card>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {!isOneByOne && groupedBySectionAndPool.map((g) => (
        <Card
          key={g.section?.id ?? '__AUTO__'}
          style={{ marginBottom: 16 }}
          title={
            <Space wrap>
              <strong>{g.section ? `${g.section.code} — ${g.section.title}` : 'Phần tự động'}</strong>
              <Tag>{g.pools.reduce((sum, p) => sum + p.items.length, 0)} câu</Tag>
            </Space>
          }
        >
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            {g.pools.map((p) => (
              <Card
                key={p.key}
                type="inner"
                size="small"
                title={
                  <Space wrap>
                    <Tag color={p.key === 'DIRECT' ? 'default' : 'blue'}>{p.title}</Tag>
                    <Tag>{p.items.length} câu</Tag>
                  </Space>
                }
              >
                {p.items.map((eaq, idx) => (
                  <div key={eaq.id} id={`attempt-q-${eaq.id}`} style={{ scrollMarginTop: 88 }}>
                    <div className="learnQuizFrame" style={{ marginBottom: 12 }}>
                      <div className="learnQuizTopbar">
                        <div className="learnQuizMetaLeft">
                          <Tag>{`Câu ${idx + 1}/${p.items.length}`}</Tag>
                          <Tag>{eaq.points} điểm</Tag>
                          {(() => {
                            const t = eaq.snapshot?.type || '';
                            if (t === 'MULTI_CHOICE') return <Tag color="purple">Nhiều đáp án</Tag>;
                            if (t) return <Tag color="blue">1 đáp án</Tag>;
                            return null;
                          })()}
                          {(() => {
                            const v = values[eaq.id];
                            const answered = v != null && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== '');
                            return <Tag color={answered ? 'green' : 'default'}>{answered ? 'Đã làm' : 'Chưa làm'}</Tag>;
                          })()}
                          {done && (() => {
                            const d = detailsByEaqId.get(eaq.id);
                            if (!d) return <Tag>Chưa có kết quả</Tag>;
                            if (d.isCorrect === true) return <Tag color="green">Đúng</Tag>;
                            if (d.isCorrect === false) return <Tag color="red">Sai</Tag>;
                            return <Tag color="gold">Chờ chấm</Tag>;
                          })()}
                        </div>
                        <Tag color={p.key === 'DIRECT' ? 'default' : 'blue'}>{p.title}</Tag>
                      </div>

                      <div className="learnQuizBody">
                        <div className="learnQuizQuestionBox">
                          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                            Câu hỏi
                          </Typography.Text>
                          <Typography.Title level={5} style={{ margin: '6px 0 0 0', whiteSpace: 'pre-wrap' }}>
                            {eaq.snapshot?.content || ''}
                          </Typography.Title>
                        </div>

                        {!done && (eaq.snapshot?.type === 'ESSAY' ? renderQ(eaq) : renderQOneByOne(eaq))}

                        {done && (
                          <Card type="inner" size="small" title="Kết quả câu này">
                            <Space direction="vertical" style={{ width: '100%' }} size="small">
                              <Typography.Text type="secondary">
                                <strong>Bạn chọn:</strong> {fmtAnswer(values[eaq.id])}
                              </Typography.Text>
                              <Typography.Text type="secondary">
                                <strong>Đáp án đúng:</strong> {fmtAnswer(eaq.snapshot?.correctAnswer)}
                              </Typography.Text>
                              {(() => {
                                const d = detailsByEaqId.get(eaq.id);
                                if (!d) return null;
                                return (
                                  <>
                                    {d.scoreEarned != null && (
                                      <Typography.Text type="secondary">
                                        <strong>Điểm câu này:</strong> {d.scoreEarned}
                                      </Typography.Text>
                                    )}
                                    {d.teacherComment && d.teacherComment.trim() !== '' && (
                                      <Typography.Paragraph style={{ marginBottom: 0 }}>
                                        <strong>Nhận xét:</strong> {d.teacherComment}
                                      </Typography.Paragraph>
                                    )}
                                  </>
                                );
                              })()}
                            </Space>
                          </Card>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
                {p.items.length === 0 && <Typography.Text type="secondary">Không có câu.</Typography.Text>}
              </Card>
            ))}
          </Space>
        </Card>
      ))}

      {!done && (
        <Button type="primary" block size="large" icon={<SendOutlined />} onClick={submit} style={{ background: '#059669' }}>
          Nộp bài
        </Button>
      )}
    </div>
  );
}
