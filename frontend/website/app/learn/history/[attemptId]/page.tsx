'use client';

import { ArrowLeftOutlined, FileTextOutlined } from '@ant-design/icons';
import { Button, Card, Col, Descriptions, Divider, Drawer, Grid, Progress, Row, Segmented, Space, Statistic, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { PageHero, PageShell } from '@/components/learn/shell';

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

/** Phase 4 — kết quả lên/xuống Level, đính kèm khi exam.type = LEVEL_ASSESSMENT. */
type LevelResult = {
  changeType: 'PLACEMENT' | 'PROMOTE' | 'DEMOTE' | 'KEEP' | 'MANUAL' | string;
  fromLevel: { id: string; code: string; name: string } | null;
  toLevel: { id: string; code: string; name: string };
};

type AttemptRes = {
  id: string;
  status: string;
  startTime?: string;
  endTime?: string | null;
  answersState: Record<string, unknown>;
  exam: { title: string; type?: string; displayMode: string; timeLimitMins?: number | null };
  examAttemptQuestions: Eaq[];
  totalScore?: string | null;
  levelResult?: LevelResult | null;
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

const CLIENT_META = '__client' as const;

function getClientMeta(v: Record<string, unknown>): { currentEaqId?: string } {
  const raw = v[CLIENT_META];
  if (raw && typeof raw === 'object') return raw as { currentEaqId?: string };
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

function fmtTime(s: string | null | undefined): string {
  if (!s) return '—';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return String(s);
  return d.toLocaleString('vi-VN');
}

function durationMins(start?: string, end?: string | null): string {
  if (!start || !end) return '—';
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return '—';
  const mins = Math.round((b - a) / 60000);
  return `${mins} phút`;
}

const LEVEL_CHANGE_META: Record<string, { label: string; emoji: string; color: string; bg: string }> = {
  PLACEMENT: { label: 'Xếp Level lần đầu', emoji: '🎯', color: '#1d8fcf', bg: 'linear-gradient(135deg, rgba(29,143,207,0.10), rgba(255,255,255,0.98))' },
  PROMOTE: { label: 'Lên Level', emoji: '🚀', color: '#16a34a', bg: 'linear-gradient(135deg, rgba(34,197,94,0.10), rgba(255,255,255,0.98))' },
  DEMOTE: { label: 'Xuống Level', emoji: '📉', color: '#dc2626', bg: 'linear-gradient(135deg, rgba(239,68,68,0.08), rgba(255,255,255,0.98))' },
  KEEP: { label: 'Giữ nguyên Level', emoji: '✅', color: '#64748b', bg: 'linear-gradient(135deg, rgba(100,116,139,0.08), rgba(255,255,255,0.98))' },
  MANUAL: { label: 'HR gán Level', emoji: '🛠️', color: '#7c3aed', bg: 'linear-gradient(135deg, rgba(124,58,237,0.08), rgba(255,255,255,0.98))' },
};

function statusLabel(s: string): { text: string; color?: string } {
  if (s === 'COMPLETED') return { text: 'Hoàn thành', color: 'green' };
  if (s === 'PENDING_GRADING') return { text: 'Chờ chấm', color: 'gold' };
  if (s === 'EXPIRED') return { text: 'Hết giờ', color: 'orange' };
  if (s === 'IN_PROGRESS') return { text: 'Đang làm', color: 'blue' };
  return { text: s };
}

export default function AttemptHistoryDetailPage() {
  const params = useParams();
  const attemptId = (params?.attemptId as string | undefined) ?? '';
  const router = useRouter();
  const screens = Grid.useBreakpoint();
  const [data, setData] = useState<AttemptRes | null>(null);
  const [loading, setLoading] = useState(true);
  const [tocOpen, setTocOpen] = useState(false);
  const [activeEaqId, setActiveEaqId] = useState<string | null>(null);
  const [navAnim, setNavAnim] = useState<'next' | 'prev' | 'jump'>('jump');
  const [filter, setFilter] = useState<'ALL' | 'CORRECT' | 'WRONG' | 'PENDING'>('ALL');

  const doneRef = useRef(true);
  doneRef.current = true;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const att = await apiFetch<AttemptRes>(`/attempts/${attemptId}`);
      setData(att);
      const meta = getClientMeta(att.answersState || {});
      if (meta.currentEaqId) setActiveEaqId(meta.currentEaqId);
    } catch (e) {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [attemptId]);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => [...(data?.examAttemptQuestions || [])].sort((a, b) => a.orderIndex - b.orderIndex), [data]);

  const groupedBySectionAndPool = useMemo(() => {
    type Sec = { id: string; code: string; title: string; orderIndex: number } | null;
    const fallback: Sec = { id: '__AUTO__', code: 'AUTO', title: 'Phần tự động', orderIndex: 999 };
    const bySec = new Map<string, { section: Sec; items: Eaq[] }>();
    for (const r of rows) {
      const sec = r.examQuestion?.section ?? fallback;
      const key = sec ? `${sec.orderIndex}:${sec.id}` : '999:__AUTO__';
      const cur = bySec.get(key);
      if (cur) cur.items.push(r);
      else bySec.set(key, { section: sec, items: [r] });
    }
    const secs = [...bySec.values()].sort((a, b) => (a.section?.orderIndex ?? 999) - (b.section?.orderIndex ?? 999));
    return secs.map((sec) => {
      const pm = new Map<string, { key: string; title: string; items: Eaq[] }>();
      for (const r of sec.items) {
        const g = r.examQuestion?.group;
        const k = g?.code ? `POOL:${g.code}` : 'DIRECT';
        const title = g?.code ? `Pool ${g.code} (lấy ${g.pickCount})` : 'Câu trong phần';
        const cur = pm.get(k);
        if (cur) cur.items.push(r);
        else pm.set(k, { key: k, title, items: [r] });
      }
      return { section: sec.section, pools: [...pm.values()] };
    });
  }, [rows]);

  const detailsByEaqId = useMemo(() => {
    const m = new Map<string, NonNullable<AttemptRes['attemptDetails']>[number]>();
    for (const d of data?.attemptDetails || []) {
      if (d.examAttemptQuestionId) m.set(d.examAttemptQuestionId, d);
    }
    return m;
  }, [data?.attemptDetails]);

  const overallStats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let pending = 0;
    for (const r of rows) {
      const d = detailsByEaqId.get(r.id);
      if (!d) {
        pending += 1;
        continue;
      }
      if (d.isCorrect === true) correct += 1;
      else if (d.isCorrect === false) wrong += 1;
      else pending += 1;
    }
    return { correct, wrong, pending };
  }, [rows, detailsByEaqId]);

  const sectionScore = useMemo(() => {
    type Sec = { id: string; code: string; title: string; orderIndex: number } | null;
    const fallback: Sec = { id: '__AUTO__', code: 'AUTO', title: 'Phần tự động', orderIndex: 999 };
    const m = new Map<string, { section: Sec; max: number; earned: number; correct: number; wrong: number; pending: number }>();
    for (const r of rows) {
      const sec = r.examQuestion?.section ?? fallback;
      const key = sec ? `${sec.orderIndex}:${sec.id}` : '999:__AUTO__';
      const cur = m.get(key) ?? { section: sec, max: 0, earned: 0, correct: 0, wrong: 0, pending: 0 };
      const max = Number(r.points || 0) || 0;
      cur.max += max;
      const d = detailsByEaqId.get(r.id);
      if (!d) cur.pending += 1;
      else if (d.isCorrect === true) cur.correct += 1;
      else if (d.isCorrect === false) cur.wrong += 1;
      else cur.pending += 1;
      const earned = d?.scoreEarned != null ? Number(d.scoreEarned) : 0;
      cur.earned += Number.isFinite(earned) ? earned : 0;
      m.set(key, cur);
    }
    return [...m.values()].sort((a, b) => (a.section?.orderIndex ?? 999) - (b.section?.orderIndex ?? 999));
  }, [rows, detailsByEaqId]);

  const tocItems = useMemo(() => {
    const ok = (eaqId: string) => {
      if (filter === 'ALL') return true;
      const d = detailsByEaqId.get(eaqId);
      if (filter === 'PENDING') return !d || d.isCorrect == null;
      if (filter === 'CORRECT') return d?.isCorrect === true;
      if (filter === 'WRONG') return d?.isCorrect === false;
      return true;
    };
    return groupedBySectionAndPool.flatMap((sec) => {
      const secLabel = sec.section ? `${sec.section.code} — ${sec.section.title}` : 'Phần tự động';
      return sec.pools.flatMap((p) =>
        p.items
          .filter((eaq) => ok(eaq.id))
          .map((eaq, idx) => ({
            key: eaq.id,
            secLabel,
            poolLabel: p.title,
            idx: idx + 1,
            points: eaq.points,
          })),
      );
    });
  }, [groupedBySectionAndPool, filter, detailsByEaqId]);

  const flat = useMemo(() => {
    const ok = (eaqId: string) => {
      if (filter === 'ALL') return true;
      const d = detailsByEaqId.get(eaqId);
      if (filter === 'PENDING') return !d || d.isCorrect == null;
      if (filter === 'CORRECT') return d?.isCorrect === true;
      if (filter === 'WRONG') return d?.isCorrect === false;
      return true;
    };
    return groupedBySectionAndPool.flatMap((sec) =>
      sec.pools.flatMap((p) =>
        p.items
          .filter((eaq) => ok(eaq.id))
          .map((eaq, idx) => ({
            eaq,
            secLabel: sec.section ? `${sec.section.code} — ${sec.section.title}` : 'Phần tự động',
            poolLabel: p.title,
            withinPoolIdx: idx + 1,
          })),
      ),
    );
  }, [groupedBySectionAndPool, filter, detailsByEaqId]);

  const activeIndex = useMemo(() => {
    if (!flat.length) return 0;
    const i = activeEaqId ? flat.findIndex((x) => x.eaq.id === activeEaqId) : -1;
    return i >= 0 ? i : 0;
  }, [flat, activeEaqId]);

  const active = flat[activeIndex];
  const isOneByOne = data?.exam?.displayMode === 'ONE_BY_ONE';

  const answerProgress = useMemo(() => {
    const total = rows.length || 0;
    let answered = 0;
    const st = (data?.answersState || {}) as Record<string, unknown>;
    for (const r of rows) {
      const v = st[r.id];
      if (v === undefined || v === null) continue;
      if (Array.isArray(v) && v.length === 0) continue;
      if (typeof v === 'string' && v.trim() === '') continue;
      answered += 1;
    }
    return { total, answered, percent: total > 0 ? Math.round((answered / total) * 100) : 0 };
  }, [rows, data?.answersState]);

  const setCurrentEaq = useCallback((id: string, cause?: 'next' | 'prev' | 'jump') => {
    setNavAnim(cause ?? 'jump');
    setActiveEaqId(id);
    requestAnimationFrame(() => {
      document.getElementById(`attempt-q-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, []);

  if (loading || !data) {
    return <Typography.Text>Đang tải…</Typography.Text>;
  }

  const st = statusLabel(data.status);

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn/history', label: 'Lịch sử' }}
        icon={<FileTextOutlined />}
        eyebrow="CHI TIẾT KẾT QUẢ"
        title={data.exam.title}
        subtitle="Báo cáo kết quả: tổng quan, tiến độ, đáp án và nhận xét theo từng phần."
        actions={<Button onClick={() => setTocOpen(true)}>Mục lục</Button>}
      />

      {/* Phase 4 — kết quả Level (chỉ hiện khi đề Kiểm tra Level đã áp dụng xong) */}
      {data.levelResult && (() => {
        const meta = LEVEL_CHANGE_META[data.levelResult.changeType] ?? LEVEL_CHANGE_META.KEEP;
        const { fromLevel, toLevel } = data.levelResult;
        return (
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              marginBottom: 16,
              border: `1px solid ${meta.color}33`,
              background: meta.bg,
              textAlign: 'center',
            }}
            styles={{ body: { padding: screens.md ? 24 : 16 } }}
          >
            <div style={{ fontSize: 40, lineHeight: 1, marginBottom: 6 }}>{meta.emoji}</div>
            <Typography.Text style={{ fontSize: 13, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase', color: meta.color }}>
              {meta.label}
            </Typography.Text>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 8 }}>
              {fromLevel && (
                <>
                  <Tag style={{ borderRadius: 999, fontSize: 14, padding: '4px 12px' }}>{fromLevel.code}</Tag>
                  <span style={{ color: 'var(--ink-400, #94a3b8)' }}>→</span>
                </>
              )}
              <Tag color="blue" style={{ borderRadius: 999, fontSize: 16, fontWeight: 700, padding: '6px 16px' }}>
                {toLevel.code} — {toLevel.name}
              </Tag>
            </div>
          </Card>
        );
      })()}

      <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
        <Col xs={24} lg={14}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              border: '1px solid rgba(29,143,207,0.14)',
              boxShadow: '0 12px 34px rgba(29,143,207,0.08)',
              background: 'linear-gradient(135deg, rgba(29,143,207,0.10), rgba(255,255,255,0.98))',
            }}
            styles={{ body: { padding: screens.md ? 18 : 14 } }}
          >
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              <Space wrap>
                <Tag color={st.color} style={{ borderRadius: 999 }}>
                  {st.text}
                </Tag>
                {data.totalScore != null ? (
                  <Tag color="green" style={{ borderRadius: 999 }}>
                    Tổng điểm: {data.totalScore}
                  </Tag>
                ) : null}
                <Tag color="blue" style={{ borderRadius: 999 }}>
                  {data.exam.displayMode === 'ONE_BY_ONE' ? 'Từng câu' : '1 trang'}
                </Tag>
                {data.exam.timeLimitMins ? (
                  <Tag style={{ borderRadius: 999 }}>{data.exam.timeLimitMins} phút</Tag>
                ) : null}
              </Space>

              <Descriptions size="small" column={1} bordered>
                <Descriptions.Item label="Bắt đầu">{fmtTime(data.startTime)}</Descriptions.Item>
                <Descriptions.Item label="Kết thúc">{fmtTime(data.endTime)}</Descriptions.Item>
                <Descriptions.Item label="Thời lượng">{durationMins(data.startTime, data.endTime ?? null)}</Descriptions.Item>
                <Descriptions.Item label="Mã lượt">{data.id}</Descriptions.Item>
              </Descriptions>

              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                Gợi ý: dùng “Mục lục” để nhảy nhanh tới câu/nhóm. Dùng bộ lọc để xem đúng/sai/chờ chấm.
              </Typography.Text>
            </Space>
          </Card>
        </Col>

        <Col xs={24} lg={10}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              border: '1px solid rgba(0,0,0,0.06)',
              boxShadow: '0 12px 34px rgba(0,0,0,0.06)',
              background: 'linear-gradient(180deg, rgba(255,255,255,0.92), rgba(255,255,255,1))',
            }}
            styles={{ body: { padding: screens.md ? 18 : 14 } }}
            title="Tổng quan kết quả"
          >
            <Space direction="vertical" style={{ width: '100%' }} size="small">
              <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                <Statistic title="Đúng" value={overallStats.correct} />
                <Statistic title="Sai" value={overallStats.wrong} />
                <Statistic title="Chờ chấm" value={overallStats.pending} />
              </Space>
              <Divider style={{ margin: '8px 0' }} />
              <Progress percent={answerProgress.percent} />
              <Typography.Text type="secondary">
                Đã trả lời <strong>{answerProgress.answered}</strong>/{answerProgress.total}
              </Typography.Text>
              <Divider style={{ margin: '8px 0' }} />
              <Segmented
                value={filter}
                onChange={(v) => setFilter(v as typeof filter)}
                options={[
                  { label: 'Tất cả', value: 'ALL' },
                  { label: 'Đúng', value: 'CORRECT' },
                  { label: 'Sai', value: 'WRONG' },
                  { label: 'Chờ chấm', value: 'PENDING' },
                ]}
              />
              <Space wrap>
                <Link href="/learn">Danh sách đề</Link>
                <Link href="/learn/history">Quay lại lịch sử</Link>
              </Space>
            </Space>
          </Card>
        </Col>
      </Row>

      <Card style={{ marginBottom: 16, borderRadius: 14 }} title="Điểm theo phần">
        <Space direction="vertical" style={{ width: '100%' }} size="small">
          {sectionScore.map((s) => (
            <Card
              key={s.section?.id ?? '__AUTO__'}
              type="inner"
              size="small"
              title={
                <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                  <strong>{s.section ? `${s.section.code} — ${s.section.title}` : 'Phần tự động'}</strong>
                  <Tag color="blue">
                    {s.earned.toFixed(2).replace(/\.00$/, '')}/{s.max.toFixed(2).replace(/\.00$/, '')}
                  </Tag>
                </Space>
              }
            >
              <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                <Progress
                  percent={s.max > 0 ? Math.round((s.earned / s.max) * 100) : 0}
                  size="small"
                  style={{ width: 240 }}
                />
                <Space wrap>
                  <Tag color="green">Đúng {s.correct}</Tag>
                  <Tag color="red">Sai {s.wrong}</Tag>
                  <Tag color="gold">Chờ {s.pending}</Tag>
                </Space>
              </Space>
            </Card>
          ))}
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            Lưu ý: “Điểm theo phần” dựa trên tổng điểm slot của các câu thuộc phần đó.
          </Typography.Text>
        </Space>
      </Card>

      <Drawer title="Mục lục câu hỏi" placement="right" open={tocOpen} onClose={() => setTocOpen(false)} width={360}>
        <Space direction="vertical" style={{ width: '100%' }} size="small">
          {tocItems.map((it) => (
            <Button
              key={it.key}
              onClick={() => {
                setTocOpen(false);
                setCurrentEaq(it.key, 'jump');
              }}
              style={{ textAlign: 'left', height: 'auto', padding: '10px 12px', whiteSpace: 'normal' }}
            >
              <Space direction="vertical" size={2} style={{ width: '100%' }}>
                <Typography.Text strong>{it.secLabel}</Typography.Text>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {it.poolLabel}
                </Typography.Text>
                <Space wrap>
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
          <Card style={{ marginBottom: 0, borderRadius: 14 }} title={<strong>{active.secLabel}</strong>}>
            <div className="learnQuestionViewport">
              <div
                key={active.eaq.id}
                className={[
                  'learnQuestionSlide',
                  navAnim === 'next' ? 'learnSlideNext' : navAnim === 'prev' ? 'learnSlidePrev' : 'learnSlideJump',
                ].join(' ')}
              >
                <Card
                  type="inner"
                  size="small"
                  title={
                    <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
                      <Space wrap>
                        <Tag color="blue">{active.poolLabel}</Tag>
                        <Tag>{`Câu ${active.withinPoolIdx}`}</Tag>
                        <Tag>{active.eaq.points} điểm</Tag>
                        {(() => {
                          const d = detailsByEaqId.get(active.eaq.id);
                          if (!d) return <Tag>Chưa có kết quả</Tag>;
                          if (d.isCorrect === true) return <Tag color="green">Đúng</Tag>;
                          if (d.isCorrect === false) return <Tag color="red">Sai</Tag>;
                          return <Tag color="gold">Chờ chấm</Tag>;
                        })()}
                      </Space>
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
                          <Tag>{`${activeIndex + 1}/${flat.length}`}</Tag>
                        </Space>
                      )}
                    </Space>
                  }
                >
                  <div id={`attempt-q-${active.eaq.id}`} style={{ scrollMarginTop: 88 }}>
                    <Typography.Paragraph style={{ marginBottom: 12, whiteSpace: 'pre-wrap' }}>
                      {active.eaq.snapshot?.content || ''}
                    </Typography.Paragraph>
                    <Space direction="vertical" style={{ width: '100%' }} size="small">
                      <Typography.Text type="secondary">
                        <strong>Bạn chọn:</strong> {fmtAnswer((data.answersState as any)?.[active.eaq.id])}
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
                  </div>
                </Card>
              </div>
            </div>
          </Card>
        </div>
      )}

      {!isOneByOne &&
        groupedBySectionAndPool
          .map((g) => ({
            ...g,
            pools: g.pools.map((p) => ({
              ...p,
              items:
                filter === 'ALL'
                  ? p.items
                  : p.items.filter((eaq) => {
                      const d = detailsByEaqId.get(eaq.id);
                      if (filter === 'PENDING') return !d || d.isCorrect == null;
                      if (filter === 'CORRECT') return d?.isCorrect === true;
                      if (filter === 'WRONG') return d?.isCorrect === false;
                      return true;
                    }),
            })),
          }))
          .map((g) => (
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
                      <Card size="small" style={{ marginBottom: 12 }}>
                        <Space wrap style={{ width: '100%', justifyContent: 'space-between', marginBottom: 8 }}>
                          <Space wrap>
                            <Tag>{`Câu ${idx + 1}`}</Tag>
                            <Tag>{eaq.points} điểm</Tag>
                            {(() => {
                              const d = detailsByEaqId.get(eaq.id);
                              if (!d) return <Tag>Chưa có kết quả</Tag>;
                              if (d.isCorrect === true) return <Tag color="green">Đúng</Tag>;
                              if (d.isCorrect === false) return <Tag color="red">Sai</Tag>;
                              return <Tag color="gold">Chờ chấm</Tag>;
                            })()}
                          </Space>
                        </Space>

                        <Typography.Paragraph style={{ marginBottom: 12, whiteSpace: 'pre-wrap' }}>
                          {eaq.snapshot?.content || ''}
                        </Typography.Paragraph>

                        <Descriptions size="small" column={1} bordered>
                          <Descriptions.Item label="Bạn chọn">
                            {fmtAnswer((data.answersState as any)?.[eaq.id])}
                          </Descriptions.Item>
                          <Descriptions.Item label="Đáp án đúng">
                            {fmtAnswer(eaq.snapshot?.correctAnswer)}
                          </Descriptions.Item>
                          <Descriptions.Item label="Điểm câu này">
                            {detailsByEaqId.get(eaq.id)?.scoreEarned ?? '—'}
                          </Descriptions.Item>
                          <Descriptions.Item label="Nhận xét">
                            {detailsByEaqId.get(eaq.id)?.teacherComment?.trim() || '—'}
                          </Descriptions.Item>
                        </Descriptions>
                      </Card>
                    </div>
                  ))}
                </Card>
              ))}
            </Space>
          </Card>
        ))}
    </PageShell>
  );
}

