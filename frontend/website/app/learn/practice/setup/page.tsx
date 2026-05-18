'use client';

/**
 * Setup phiên ôn luyện theo môn học.
 *
 * 2026-05-18 UX revamp:
 *  - Per-subject "card": user chọn môn → chọn chương cụ thể trong môn đó.
 *  - Nút "+ Thêm môn" để chọn thêm môn khác (max 5).
 *  - Bước "Phân bổ theo môn" chỉ hiện khi user chọn ≥ 2 môn — sliders %
 *    giống difficulty mix, default chia đều.
 *  - Số câu + Phân bổ độ khó + Tuỳ chọn nâng cao giữ nguyên.
 *
 * Backend: POST /practice/sessions/by-topic với `subjectAllocations`
 * (multi-subject %), fallback subjectIds/chapterIds cho legacy.
 */

import {
  CloseOutlined,
  PlayCircleOutlined,
  PlusOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Empty,
  Input,
  InputNumber,
  Row,
  Select,
  Slider,
  Space,
  Spin,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';
import {
  LoadingPlaceholder,
  PageHero,
  PageShell,
} from '@/components/learn/shell';

const { Text } = Typography;
const ACCENT = '#1d8fcf';
const MAX_SUBJECTS = 5;

type Topic = {
  id: string;
  name: string;
  questionCount?: number;
};

type Category = {
  id: string;
  name: string;
  topics: Topic[];
};

type ChapterOption = {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  questionCount: number;
  status: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
};

type SubjectGroup = {
  /** UUID môn học. null = chưa chọn (placeholder cho card mới). */
  subjectId: string | null;
  /** Chương cụ thể; empty = ôn cả môn. */
  chapterIds: string[];
  /** % phân bổ — sum tất cả groups = 100. Chỉ relevant khi ≥ 2 groups. */
  percentage: number;
};

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Chia đều 100% cho n groups, ép sum = 100 bằng cách bù vào group đầu. */
function evenSplit(n: number): number[] {
  if (n <= 0) return [];
  const base = Math.floor(100 / n);
  const remainder = 100 - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0));
}

export default function PracticeSetupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Preset từ deep-link
  const presetTotal = (() => {
    const raw = searchParams.get('totalQuestions');
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    return Math.min(100, Math.max(5, Math.round(n)));
  })();
  const presetTopicId = searchParams.get('topicId') ?? null;

  const [categories, setCategories] = useState<Category[]>([]);
  const [followedTopicIds, setFollowedTopicIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [showAllTopics, setShowAllTopics] = useState(false);

  // Subject groups: mỗi item = 1 môn + chapters + %. Khởi tạo 1 group rỗng.
  const [groups, setGroups] = useState<SubjectGroup[]>([
    { subjectId: null, chapterIds: [], percentage: 100 },
  ]);

  // Chapters cache theo subjectId — fetch lazy khi user chọn môn.
  const [chaptersBySubject, setChaptersBySubject] = useState<Record<string, ChapterOption[]>>({});
  const [chaptersLoading, setChaptersLoading] = useState<Set<string>>(new Set());

  const [totalQuestions, setTotalQuestions] = useState(presetTotal ?? 10);
  const [difficultyMix, setDifficultyMix] = useState({ EASY: 30, MEDIUM: 50, HARD: 20 });
  const [hasTimer, setHasTimer] = useState(false);
  const [timeLimitMins, setTimeLimitMins] = useState(15);
  const [revealAnswers, setRevealAnswers] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // ── Effects ───────────────────────────────────────────────────────────────

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const [cats, followed] = await Promise.all([
          apiFetch<Category[]>('/practice/sessions/topics'),
          apiFetch<{ id: string }[]>('/topics/feed/me/followed').catch(() => []),
        ]);
        setCategories(cats);
        const followedSet = new Set(followed.map((t) => t.id));
        setFollowedTopicIds(followedSet);

        if (presetTopicId) {
          const topicExists = cats.some((cat) =>
            (cat.topics ?? []).some((t) => t.id === presetTopicId),
          );
          if (topicExists) {
            setGroups([{ subjectId: presetTopicId, chapterIds: [], percentage: 100 }]);
            if (!followedSet.has(presetTopicId)) setShowAllTopics(true);
          }
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Không tải được danh mục');
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lazy-load chapters khi subjectId thay đổi trong any group.
  useEffect(() => {
    const subjectIdsToFetch = groups
      .map((g) => g.subjectId)
      .filter((sid): sid is string => !!sid && !chaptersBySubject[sid] && !chaptersLoading.has(sid));
    if (subjectIdsToFetch.length === 0) return;

    setChaptersLoading((prev) => {
      const next = new Set(prev);
      subjectIdsToFetch.forEach((sid) => next.add(sid));
      return next;
    });

    let cancelled = false;
    void (async () => {
      try {
        const results = await Promise.all(
          subjectIdsToFetch.map((sid) =>
            apiFetch<{ items: ChapterOption[] }>(`/chapters?subjectId=${sid}&status=ACTIVE`)
              .then((r) => [sid, r.items] as const)
              .catch(() => [sid, [] as ChapterOption[]] as const),
          ),
        );
        if (cancelled) return;
        setChaptersBySubject((prev) => {
          const next = { ...prev };
          for (const [sid, chs] of results) next[sid] = chs;
          return next;
        });
      } finally {
        if (!cancelled) {
          setChaptersLoading((prev) => {
            const next = new Set(prev);
            subjectIdsToFetch.forEach((sid) => next.delete(sid));
            return next;
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [groups]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived data ──────────────────────────────────────────────────────────

  const subjectOptions = useMemo(() => {
    const opts: { label: string; value: string; followed: boolean }[] = [];
    for (const cat of categories) {
      for (const topic of cat.topics ?? []) {
        if (!showAllTopics && !followedTopicIds.has(topic.id)) continue;
        const cnt = topic.questionCount ?? 0;
        opts.push({
          label: `${cat.name} — ${topic.name}${cnt ? ` (${cnt} câu)` : ''}`,
          value: topic.id,
          followed: followedTopicIds.has(topic.id),
        });
      }
    }
    return opts;
  }, [categories, showAllTopics, followedTopicIds]);

  const subjectNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      for (const t of cat.topics ?? []) map.set(t.id, t.name);
    }
    return map;
  }, [categories]);

  // Filter subjectOptions để loại trừ subjects đã được chọn ở các groups khác.
  const availableSubjectOptionsForGroup = useCallback(
    (groupIdx: number) => {
      const usedIds = new Set(
        groups
          .map((g, i) => (i === groupIdx ? null : g.subjectId))
          .filter((x): x is string => !!x),
      );
      return subjectOptions.filter((opt) => !usedIds.has(opt.value));
    },
    [groups, subjectOptions],
  );

  const filledGroups = groups.filter((g) => g.subjectId);
  const sumDiffPct = difficultyMix.EASY + difficultyMix.MEDIUM + difficultyMix.HARD;
  const sumAllocPct = groups.reduce((s, g) => s + g.percentage, 0);
  const showAllocStep = filledGroups.length >= 2;

  const valid =
    filledGroups.length >= 1 &&
    sumDiffPct === 100 &&
    totalQuestions >= 5 &&
    (showAllocStep ? sumAllocPct === 100 : true);

  // ── Group manipulation ────────────────────────────────────────────────────

  const updateGroup = (idx: number, patch: Partial<SubjectGroup>) => {
    setGroups((prev) => prev.map((g, i) => (i === idx ? { ...g, ...patch } : g)));
  };

  const handleSubjectChange = (idx: number, newSubjectId: string | null) => {
    updateGroup(idx, { subjectId: newSubjectId, chapterIds: [] });
  };

  const handleChapterChange = (idx: number, chapterIds: string[]) => {
    updateGroup(idx, { chapterIds });
  };

  const addGroup = () => {
    if (groups.length >= MAX_SUBJECTS) return;
    const n = groups.length + 1;
    const even = evenSplit(n);
    setGroups((prev) => [
      ...prev.map((g, i) => ({ ...g, percentage: even[i] })),
      { subjectId: null, chapterIds: [], percentage: even[n - 1] },
    ]);
  };

  const removeGroup = (idx: number) => {
    if (groups.length <= 1) return;
    setGroups((prev) => {
      const filtered = prev.filter((_, i) => i !== idx);
      const even = evenSplit(filtered.length);
      return filtered.map((g, i) => ({ ...g, percentage: even[i] }));
    });
  };

  const adjustAllocation = (idx: number, val: number) => {
    setGroups((prev) => {
      const next = [...prev];
      const others = next.map((_, i) => i).filter((i) => i !== idx);
      const otherSum = others.reduce((s, i) => s + next[i].percentage, 0);
      const remaining = 100 - val;
      const ratio = otherSum > 0 ? remaining / otherSum : 0;
      next[idx] = { ...next[idx], percentage: val };
      for (const i of others) {
        next[i] = { ...next[i], percentage: Math.max(0, Math.round(next[i].percentage * ratio)) };
      }
      // Patch rounding
      let sum = next.reduce((s, g) => s + g.percentage, 0);
      if (sum !== 100 && others.length) {
        next[others[0]] = { ...next[others[0]], percentage: next[others[0]].percentage + (100 - sum) };
      }
      return next;
    });
  };

  // Auto-balance difficulty slider — sum = 100
  const adjustDifficulty = (key: 'EASY' | 'MEDIUM' | 'HARD', val: number) => {
    const others = (Object.keys(difficultyMix) as Array<'EASY' | 'MEDIUM' | 'HARD'>).filter((k) => k !== key);
    const remaining = 100 - val;
    const otherSum = others.reduce((s, k) => s + difficultyMix[k], 0);
    const ratio = otherSum > 0 ? remaining / otherSum : 0.5;
    const next = { ...difficultyMix, [key]: val };
    others.forEach((k) => {
      next[k] = Math.max(0, Math.round(difficultyMix[k] * ratio));
    });
    const sum = next.EASY + next.MEDIUM + next.HARD;
    if (sum !== 100) {
      const target = others[0];
      next[target] = Math.max(0, next[target] + (100 - sum));
    }
    setDifficultyMix(next);
  };

  // ── Submit ────────────────────────────────────────────────────────────────

  const handleStart = async () => {
    if (!valid) return;
    try {
      setSubmitting(true);
      const subjectAllocations = filledGroups.map((g) => ({
        subjectId: g.subjectId!,
        chapterIds: g.chapterIds.length > 0 ? g.chapterIds : undefined,
        percentage: g.percentage,
      }));
      const session = await apiFetch<{ id: string }>('/practice/sessions/by-topic', {
        method: 'POST',
        body: JSON.stringify({
          subjectAllocations,
          totalQuestions,
          difficultyMix,
          timeLimitMins: hasTimer ? timeLimitMins : undefined,
          revealAnswers,
        }),
      });
      router.push(`/learn/practice/session/${session.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không tạo được phiên');
      setSubmitting(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <PageShell>
        <LoadingPlaceholder size="lg" />
      </PageShell>
    );
  }

  const hasNoFollowed = !showAllTopics && followedTopicIds.size === 0;

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn/practice', label: 'Ôn luyện' }}
        icon={<PlayCircleOutlined />}
        eyebrow="TẠO PHIÊN"
        title="Tạo phiên ôn luyện"
        subtitle="Chọn môn học và chương cụ thể. Hệ thống chấm ngay từng câu và hiện giải thích."
      />

      {err && <Alert type="error" showIcon message={err} closable onClose={() => setErr(null)} style={{ marginBottom: 16 }} />}

      {/* Step 1: Môn học + Chương per-subject */}
      <Card
        title={`1. Chọn môn học (${filledGroups.length}/${MAX_SUBJECTS})`}
        extra={
          <Tooltip
            title={
              showAllTopics
                ? 'Đang hiển thị tất cả môn học — tắt để chỉ thấy môn đang theo dõi'
                : 'Bật để chọn từ toàn bộ môn học'
            }
          >
            <Space size={8}>
              <Text style={{ fontSize: 13, color: 'var(--ink-500)' }}>Tất cả môn học</Text>
              <Switch size="small" checked={showAllTopics} onChange={setShowAllTopics} />
            </Space>
          </Tooltip>
        }
        style={{ borderRadius: 16, marginBottom: 16 }}
      >
        {hasNoFollowed ? (
          <Alert
            type="info"
            showIcon
            message="Bạn chưa theo dõi môn học nào"
            description={
              <span>
                Bật <Text strong style={{ color: ACCENT }}>Tất cả môn học</Text> ở trên hoặc{' '}
                <Link href="/learn/topics" style={{ color: ACCENT }}>khám phá và theo dõi môn học</Link>.
              </span>
            }
            style={{ borderRadius: 10, marginBottom: 0 }}
          />
        ) : (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            {groups.map((group, idx) => (
              <SubjectGroupCard
                key={idx}
                index={idx}
                group={group}
                options={availableSubjectOptionsForGroup(idx)}
                subjectName={group.subjectId ? subjectNameById.get(group.subjectId) ?? null : null}
                chapters={group.subjectId ? chaptersBySubject[group.subjectId] : undefined}
                loading={!!group.subjectId && chaptersLoading.has(group.subjectId)}
                canRemove={groups.length > 1}
                onSubjectChange={(sid) => handleSubjectChange(idx, sid)}
                onChapterChange={(cids) => handleChapterChange(idx, cids)}
                onRemove={() => removeGroup(idx)}
              />
            ))}

            {groups.length < MAX_SUBJECTS && (
              <Button
                type="dashed"
                block
                icon={<PlusOutlined />}
                onClick={addGroup}
                style={{ borderRadius: 12, height: 44 }}
              >
                Thêm môn học khác
              </Button>
            )}
          </Space>
        )}
      </Card>

      {/* Step 2: Số câu */}
      <Card title="2. Số câu trong phiên" style={{ borderRadius: 16, marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          {[5, 10, 20, 30, 50].map((n) => (
            <Button
              key={n}
              type={totalQuestions === n ? 'primary' : 'default'}
              onClick={() => setTotalQuestions(n)}
              style={totalQuestions === n ? { background: ACCENT, borderColor: ACCENT } : {}}
            >
              {n} câu
            </Button>
          ))}
          <Space.Compact>
            <InputNumber
              min={5}
              max={100}
              value={totalQuestions}
              onChange={(v) => setTotalQuestions(Number(v) || 10)}
              style={{ width: 96 }}
            />
            <Input readOnly value="câu" style={{ width: 46 }} tabIndex={-1} />
          </Space.Compact>
        </div>
      </Card>

      {/* Step 3 (chỉ hiện ≥ 2 môn): Phân bổ câu theo môn */}
      {showAllocStep && (
        <Card
          title={`3. Phân bổ câu theo môn (${filledGroups.length} môn)`}
          style={{ borderRadius: 16, marginBottom: 16 }}
        >
          <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 12 }}>
            Mặc định chia đều. Kéo slider để điều chỉnh — tổng phải = 100%.
          </Text>
          <Space direction="vertical" size={10} style={{ width: '100%' }}>
            {groups.map((group, idx) => {
              if (!group.subjectId) return null;
              const name = subjectNameById.get(group.subjectId) ?? '—';
              const previewCount = Math.max(1, Math.round((group.percentage / 100) * totalQuestions));
              return (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 60px', gap: 12, alignItems: 'center' }}>
                  <Text strong style={{ fontSize: 13 }}>{name}</Text>
                  <Slider
                    value={group.percentage}
                    onChange={(v) => adjustAllocation(idx, v as number)}
                    min={0}
                    max={100}
                    step={5}
                  />
                  <Tag color={group.percentage > 0 ? 'blue' : 'default'} style={{ textAlign: 'center', margin: 0 }}>
                    {group.percentage}% · {previewCount}c
                  </Tag>
                </div>
              );
            })}
          </Space>
          <div style={{ marginTop: 12, padding: 12, background: '#f8fafc', borderRadius: 8, textAlign: 'center' }}>
            <Text type={sumAllocPct === 100 ? 'success' : 'danger'}>
              Tổng: <strong>{sumAllocPct}%</strong> {sumAllocPct === 100 ? '✓' : '— phải bằng 100%'}
            </Text>
          </div>
        </Card>
      )}

      {/* Step (3 or 4): Độ khó */}
      <Card
        title={`${showAllocStep ? '4' : '3'}. Phân bổ độ khó`}
        style={{ borderRadius: 16, marginBottom: 16 }}
      >
        <Row gutter={16}>
          {(['EASY', 'MEDIUM', 'HARD'] as const).map((d) => {
            const meta = {
              EASY: { label: 'Dễ', color: '#22c55e' },
              MEDIUM: { label: 'Trung bình', color: '#f59e0b' },
              HARD: { label: 'Khó', color: '#ef4444' },
            }[d];
            return (
              <Col key={d} xs={24} sm={8}>
                <div style={{ marginBottom: 8, display: 'flex', justifyContent: 'space-between' }}>
                  <Text strong style={{ color: meta.color }}>{meta.label}</Text>
                  <Tag color={meta.color}>{difficultyMix[d]}%</Tag>
                </div>
                <Slider
                  value={difficultyMix[d]}
                  onChange={(v) => adjustDifficulty(d, v as number)}
                  min={0}
                  max={100}
                  step={5}
                  trackStyle={{ background: meta.color }}
                  handleStyle={{ borderColor: meta.color }}
                />
              </Col>
            );
          })}
        </Row>
        <div style={{ marginTop: 12, padding: 12, background: '#f8fafc', borderRadius: 8, textAlign: 'center' }}>
          <Text type={sumDiffPct === 100 ? 'success' : 'danger'}>
            Tổng: <strong>{sumDiffPct}%</strong> {sumDiffPct === 100 ? '✓' : '— phải bằng 100%'}
          </Text>
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 30, MEDIUM: 50, HARD: 20 })}>Mặc định</Button>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 60, MEDIUM: 30, HARD: 10 })}>Người mới</Button>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 10, MEDIUM: 30, HARD: 60 })}>Nâng cao</Button>
        </div>
      </Card>

      {/* Step (4 or 5): Timer + reveal */}
      <Card
        title={`${showAllocStep ? '5' : '4'}. Tuỳ chọn nâng cao`}
        style={{ borderRadius: 16, marginBottom: 24 }}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div><Text strong>Giới hạn thời gian</Text></div>
              <Text type="secondary" style={{ fontSize: 13 }}>Bật nếu muốn rèn áp lực như thi thật</Text>
            </div>
            <Space>
              <Switch checked={hasTimer} onChange={setHasTimer} />
              {hasTimer && (
                <Space.Compact>
                  <InputNumber
                    min={1}
                    max={180}
                    value={timeLimitMins}
                    onChange={(v) => setTimeLimitMins(Number(v) || 15)}
                    style={{ width: 80 }}
                  />
                  <Input readOnly value="phút" style={{ width: 50 }} tabIndex={-1} />
                </Space.Compact>
              )}
            </Space>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div><Text strong>Hiện đáp án sau mỗi câu</Text></div>
              <Text type="secondary" style={{ fontSize: 13 }}>Tắt nếu muốn như đề thi thật</Text>
            </div>
            <Switch checked={revealAnswers} onChange={setRevealAnswers} />
          </div>
        </Space>
      </Card>

      <Button
        type="primary"
        size="large"
        block
        icon={<PlayCircleOutlined />}
        loading={submitting}
        disabled={!valid}
        onClick={handleStart}
        style={{
          background: !valid ? undefined : ACCENT,
          borderColor: !valid ? undefined : ACCENT,
          height: 56, fontSize: 17, borderRadius: 16,
        }}
      >
        Bắt đầu phiên ôn luyện
      </Button>
      {!valid && (
        <Alert
          type="info"
          showIcon
          icon={<ThunderboltOutlined />}
          message={
            filledGroups.length === 0
              ? 'Hãy chọn ít nhất 1 môn học'
              : sumDiffPct !== 100
                ? `Phân bổ độ khó đang ${sumDiffPct}% — phải bằng 100%`
                : showAllocStep && sumAllocPct !== 100
                  ? `Phân bổ theo môn đang ${sumAllocPct}% — phải bằng 100%`
                  : 'Cần ít nhất 5 câu'
          }
          style={{ marginTop: 12, borderRadius: 12 }}
        />
      )}
    </PageShell>
  );
}

// ────────────────────────────────────────────────────────────────────────────
// SubjectGroupCard — 1 card cho 1 môn: subject Select + chapter Checkbox.Group
// ────────────────────────────────────────────────────────────────────────────

type SubjectGroupCardProps = {
  index: number;
  group: SubjectGroup;
  options: { label: string; value: string; followed: boolean }[];
  subjectName: string | null;
  chapters: ChapterOption[] | undefined;
  loading: boolean;
  canRemove: boolean;
  onSubjectChange: (sid: string | null) => void;
  onChapterChange: (cids: string[]) => void;
  onRemove: () => void;
};

function SubjectGroupCard({
  index,
  group,
  options,
  subjectName,
  chapters,
  loading,
  canRemove,
  onSubjectChange,
  onChapterChange,
  onRemove,
}: SubjectGroupCardProps) {
  return (
    <div
      style={{
        border: '1px solid #e5e7eb',
        borderRadius: 12,
        padding: 12,
        background: group.subjectId ? '#f8fafc' : '#fff',
        position: 'relative',
      }}
    >
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
        <Tag color="blue" style={{ marginRight: 0 }}>Môn {index + 1}</Tag>
        <Select
          showSearch
          allowClear
          placeholder="Chọn môn học..."
          value={group.subjectId}
          onChange={(v) => onSubjectChange(v ?? null)}
          options={options}
          filterOption={(input, option) =>
            (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())
          }
          style={{ flex: 1 }}
        />
        {canRemove && (
          <Tooltip title="Xoá môn này">
            <Button
              type="text"
              size="small"
              danger
              icon={<CloseOutlined />}
              onClick={onRemove}
            />
          </Tooltip>
        )}
      </div>

      {group.subjectId && (
        <div style={{ marginTop: 8 }}>
          {loading ? (
            <Space style={{ padding: 8 }}>
              <Spin size="small" /> <Text type="secondary" style={{ fontSize: 13 }}>Đang tải chương…</Text>
            </Space>
          ) : !chapters || chapters.length === 0 ? (
            <Alert
              type="info"
              showIcon
              message={`${subjectName ?? 'Môn này'} chưa có chương — sẽ ôn từ toàn bộ ngân hàng câu của môn.`}
              style={{ borderRadius: 8 }}
            />
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={{ fontSize: 12, color: 'var(--ink-500)' }}>
                  Chọn chương ({group.chapterIds.length} / {chapters.length}) — bỏ trống = cả môn
                </Text>
                <Space size={4}>
                  <Button
                    size="small"
                    type="link"
                    onClick={() => onChapterChange(chapters.filter((c) => c.questionCount > 0).map((c) => c.id))}
                  >
                    Chọn tất cả
                  </Button>
                  {group.chapterIds.length > 0 && (
                    <Button size="small" type="link" onClick={() => onChapterChange([])}>
                      Bỏ chọn
                    </Button>
                  )}
                </Space>
              </div>
              <Checkbox.Group
                value={group.chapterIds}
                onChange={(v) => onChapterChange(v as string[])}
              >
                <Row gutter={[8, 6]}>
                  {chapters.map((ch) => (
                    <Col xs={24} sm={12} key={ch.id}>
                      <Checkbox value={ch.id} disabled={ch.questionCount === 0}>
                        <span style={{ fontSize: 13 }}>
                          <code style={{ fontSize: 11, opacity: 0.7 }}>{ch.code}</code> {ch.name}
                          {ch.questionCount > 0 ? (
                            <Text type="secondary" style={{ fontSize: 12, marginLeft: 4 }}>
                              ({ch.questionCount} câu)
                            </Text>
                          ) : (
                            <Tag style={{ marginLeft: 4 }}>Chưa có câu</Tag>
                          )}
                        </span>
                      </Checkbox>
                    </Col>
                  ))}
                </Row>
              </Checkbox.Group>
            </>
          )}
        </div>
      )}
    </div>
  );
}
