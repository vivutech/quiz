'use client';

/**
 * Setup phiên ôn luyện theo danh mục + môn học.
 *
 * 2026-05-18 Category-led picker:
 *  - Chip row "Tất cả | ★ Theo dõi | <category> …" để filter môn học.
 *  - Lưới SubjectGrid click-to-add (cap 5 môn). Quick-action
 *    "+ Chọn cả danh mục" khi đã chọn 1 category cụ thể.
 *  - SubjectGroupCard bên dưới chỉ giữ tên môn + chapter picker + remove.
 *
 * Backend: POST /practice/sessions/by-topic với `subjectAllocations`
 * (multi-subject %), fallback subjectIds/chapterIds cho legacy.
 */

import {
  CloseOutlined,
  PlayCircleOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Col,
  Input,
  InputNumber,
  Row,
  Select,
  Slider,
  Space,
  Spin,
  Switch,
  Tag,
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
// FIX-3: CategoryChipBar + SubjectGrid retired — replaced by 2 AntD Select
// in main render. Type aliases kept for gridItems memo + selectedChip state.
import type { ChipKey } from '@/components/learn/practice/CategoryChipBar';
import type { SubjectGridItem } from '@/components/learn/practice/SubjectGrid';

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
  subjectId: string;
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

/**
 * Strip Vietnamese diacritics + lowercase + trim cho search match.
 *
 * Dùng cho FIX-2 Search input: user gõ "phan tich" cũng match "Phân tích…".
 * KHÔNG cache hay memo vì input ngắn (≤ 100 ký tự, một regex pass đủ nhẹ).
 */
function normalizeSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .trim();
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
  // FIX-3: selectedChip vẫn dùng để filter dropdown options của Subject Select.
  // Default = empty string (Tất cả) — user có thể chọn category trong Select #1
  // để hẹp lại options của Select #2. Khác FIX-2: không còn ô search riêng (Select
  // showSearch native handle filter), không còn chip bar.
  const [selectedChip, setSelectedChip] = useState<ChipKey>('');

  // Subject groups: mỗi item = 1 môn + chapters + %. Khởi tạo rỗng — picker
  // bên trên thêm vào.
  const [groups, setGroups] = useState<SubjectGroup[]>([]);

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

        // FIX-2: Default chip = FOLLOWED nếu có follow, else category đầu
        // tiên có ≥ 1 môn ACTIVE. KHÔNG còn 'ALL' để tránh load 100+ môn ngay
        // khi vào trang — user explore qua chip + search input.
        const firstCat = cats.find((c) => (c.topics ?? []).length > 0);
        const fallbackChip: ChipKey = firstCat ? firstCat.id : '';
        setSelectedChip(followedSet.size > 0 ? 'FOLLOWED' : fallbackChip);

        if (presetTopicId) {
          const ownerCat = cats.find((cat) =>
            (cat.topics ?? []).some((t) => t.id === presetTopicId),
          );
          if (ownerCat) {
            setGroups([{ subjectId: presetTopicId, chapterIds: [], percentage: 100 }]);
            // Preset có thể nằm ngoài followed — focus chip về category của môn đó.
            if (!followedSet.has(presetTopicId)) setSelectedChip(ownerCat.id);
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
      .filter((sid) => !chaptersBySubject[sid] && !chaptersLoading.has(sid));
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

  /** Chip items: chỉ những category có ≥ 1 môn. */
  const chipCategories = useMemo(() => {
    return categories
      .filter((c) => (c.topics ?? []).length > 0)
      .map((c) => ({
        id: c.id,
        name: c.name,
        subjectCount: c.topics.length,
        questionCount: (c.topics ?? []).reduce((s, t) => s + (t.questionCount ?? 0), 0),
      }));
  }, [categories]);

  const subjectNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      for (const t of cat.topics ?? []) map.set(t.id, t.name);
    }
    return map;
  }, [categories]);

  /**
   * Subject options cho Subject Select dropdown.
   *
   * FIX-3 logic:
   *   - Empty selectedChip (default) → trả về tất cả subject của mọi category
   *     (Subject Select tự handle search filter via showSearch + filterOption).
   *   - selectedChip = 'FOLLOWED' → chỉ subject user follow
   *   - selectedChip = categoryId → chỉ subject của category đó
   */
  const gridItems: SubjectGridItem[] = useMemo(() => {
    const out: SubjectGridItem[] = [];
    for (const cat of categories) {
      for (const t of cat.topics ?? []) {
        const followed = followedTopicIds.has(t.id);
        if (selectedChip === 'FOLLOWED' && !followed) continue;
        if (selectedChip && selectedChip !== 'FOLLOWED' && cat.id !== selectedChip) continue;
        out.push({
          id: t.id,
          name: t.name,
          categoryName: cat.name,
          questionCount: t.questionCount ?? 0,
          followed,
        });
      }
    }
    return out;
  }, [categories, followedTopicIds, selectedChip]);

  const selectedSubjectIdSet = useMemo(() => new Set(groups.map((g) => g.subjectId)), [groups]);

  // FIX-3: bulkAddInfo / handleBulkAddCategory retired — bulk "+ Chọn cả danh
  // mục" giờ đã có ở trang `/learn/practice/c/[slug]` (drill-down rõ ràng hơn).
  // User vào setup thường chỉ pick 1-3 môn cụ thể, không cần bulk.

  const sumDiffPct = difficultyMix.EASY + difficultyMix.MEDIUM + difficultyMix.HARD;
  const sumAllocPct = groups.reduce((s, g) => s + g.percentage, 0);
  const showAllocStep = groups.length >= 2;

  const valid =
    groups.length >= 1 &&
    sumDiffPct === 100 &&
    totalQuestions >= 5 &&
    (showAllocStep ? sumAllocPct === 100 : true);

  // ── Group manipulation ────────────────────────────────────────────────────

  const handlePickSubject = useCallback((subjectId: string) => {
    setGroups((prev) => {
      if (prev.length >= MAX_SUBJECTS) return prev;
      if (prev.some((g) => g.subjectId === subjectId)) return prev;
      const total = prev.length + 1;
      const even = evenSplit(total);
      return [
        ...prev.map((g, i) => ({ ...g, percentage: even[i] })),
        { subjectId, chapterIds: [], percentage: even[total - 1] },
      ];
    });
  }, []);

  // FIX-3: handleBulkAddCategory retired — bulk "+ Chọn cả danh mục" giờ user
  // có thể làm ở /learn/practice/c/[slug] (drill-down rõ ràng hơn).

  const handleChapterChange = (idx: number, chapterIds: string[]) => {
    setGroups((prev) => prev.map((g, i) => (i === idx ? { ...g, chapterIds } : g)));
  };

  const removeGroup = (idx: number) => {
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
      let sum = next.reduce((s, g) => s + g.percentage, 0);
      if (sum !== 100 && others.length) {
        next[others[0]] = { ...next[others[0]], percentage: next[others[0]].percentage + (100 - sum) };
      }
      return next;
    });
  };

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
      const subjectAllocations = groups.map((g) => ({
        subjectId: g.subjectId,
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

  const maxReached = groups.length >= MAX_SUBJECTS;
  const noCategories = chipCategories.length === 0;

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn/practice', label: 'Ôn luyện' }}
        icon={<PlayCircleOutlined />}
        eyebrow="TẠO PHIÊN"
        title="Tạo phiên ôn luyện"
        subtitle="Chọn danh mục hoặc môn học cụ thể. Hệ thống chấm ngay từng câu và hiện giải thích."
      />

      {err && <Alert type="error" showIcon message={err} closable onClose={() => setErr(null)} style={{ marginBottom: 16 }} />}

      {/* FIX-3: Step 1 redesign — 2 Select + per-subject blocks.
          - Bỏ chip bar (scroll ngang) + grid 100+ môn.
          - Category Select: combobox showSearch, filter dropdown của Subject Select.
          - Subject Select: combobox showSearch (strip Vietnamese diacritics), pick →
            add ngay vào groups, reset input.
          - Per-subject block: chapter multi-select + % InputNumber + nút X.
          - % allocation inline (bỏ Step 3 cũ). Sum validation hiển thị dưới cùng. */}
      <Card
        title={`1. Chọn môn học (${groups.length}/${MAX_SUBJECTS})`}
        extra={
          maxReached ? <Tag color="orange" style={{ margin: 0 }}>Đã đủ {MAX_SUBJECTS} môn</Tag> : null
        }
        style={{ borderRadius: 16, marginBottom: 16 }}
      >
        {noCategories ? (
          <Alert
            type="warning"
            showIcon
            message="Hệ thống chưa có danh mục nào với câu hỏi"
            description={
              <span>
                Vui lòng quay lại sau, hoặc <Link href="/learn/topics" style={{ color: ACCENT }}>khám phá môn học</Link>.
              </span>
            }
            style={{ borderRadius: 10 }}
          />
        ) : (
          <>
            {/* 2 Selects ngang nhau trên desktop, stacked trên mobile */}
            <Row gutter={[12, 12]} style={{ marginBottom: 12 }}>
              <Col xs={24} md={10}>
                <Text style={{ fontSize: 12, color: 'var(--ink-500)', display: 'block', marginBottom: 6 }}>
                  Lọc theo danh mục
                </Text>
                <Select
                  showSearch
                  allowClear
                  size="large"
                  placeholder="Tất cả danh mục"
                  style={{ width: '100%' }}
                  value={selectedChip || undefined}
                  onChange={(v) => setSelectedChip(v ?? '')}
                  optionFilterProp="label"
                  options={[
                    ...(followedTopicIds.size > 0
                      ? [{ value: 'FOLLOWED', label: `⭐ Đang theo dõi (${followedTopicIds.size})` }]
                      : []),
                    ...chipCategories.map((c) => ({
                      value: c.id,
                      label: `${c.name} (${c.questionCount} câu)`,
                    })),
                  ]}
                />
              </Col>
              <Col xs={24} md={14}>
                <Text style={{ fontSize: 12, color: 'var(--ink-500)', display: 'block', marginBottom: 6 }}>
                  Thêm môn học
                </Text>
                <Select
                  showSearch
                  size="large"
                  placeholder={
                    maxReached
                      ? `Đã đủ ${MAX_SUBJECTS} môn — xoá bớt để thêm`
                      : 'Tìm & chọn môn học (gõ tên không dấu cũng được)…'
                  }
                  style={{ width: '100%' }}
                  value={null}
                  disabled={maxReached}
                  filterOption={(input, option) => {
                    if (!option) return false;
                    const q = normalizeSearch(input);
                    return normalizeSearch(String(option.label ?? '')).includes(q);
                  }}
                  onChange={(subjectId: string | undefined) => {
                    if (subjectId) handlePickSubject(subjectId);
                  }}
                  options={gridItems.map((s) => ({
                    value: s.id,
                    label: `${s.name} — ${s.categoryName}${s.followed ? ' ⭐' : ''} (${s.questionCount} câu)`,
                    disabled: selectedSubjectIdSet.has(s.id) || s.questionCount === 0,
                  }))}
                  notFoundContent={
                    <Text type="secondary" style={{ fontSize: 13 }}>
                      Không tìm thấy môn nào khớp.
                    </Text>
                  }
                />
              </Col>
            </Row>
          </>
        )}

        {groups.length > 0 && (
          <div style={{ marginTop: 8 }}>
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              {groups.map((group, idx) => (
                <SubjectBlock
                  key={group.subjectId}
                  index={idx}
                  group={group}
                  totalQuestions={totalQuestions}
                  subjectName={subjectNameById.get(group.subjectId) ?? '—'}
                  chapters={chaptersBySubject[group.subjectId]}
                  loading={chaptersLoading.has(group.subjectId)}
                  showAllocation={groups.length >= 2}
                  onChapterChange={(cids) => handleChapterChange(idx, cids)}
                  onPercentChange={(p) => adjustAllocation(idx, p)}
                  onRemove={() => removeGroup(idx)}
                />
              ))}
            </Space>
            {/* Inline sum validation — only when ≥ 2 subjects */}
            {groups.length >= 2 && (
              <div
                style={{
                  marginTop: 10,
                  padding: '8px 12px',
                  background: sumAllocPct === 100 ? '#f0fdf4' : '#fef2f2',
                  border: `1px solid ${sumAllocPct === 100 ? '#bbf7d0' : '#fecaca'}`,
                  borderRadius: 8,
                  fontSize: 13,
                  textAlign: 'center',
                }}
              >
                <Text type={sumAllocPct === 100 ? 'success' : 'danger'}>
                  Tổng tỷ lệ: <strong>{sumAllocPct}%</strong>{' '}
                  {sumAllocPct === 100 ? '✓' : '— phải bằng 100% để tạo phiên'}
                </Text>
              </div>
            )}
          </div>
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

      {/* FIX-3: Step "Phân bổ câu theo môn" cũ đã bỏ — % nay inline trong
          từng SubjectBlock ở Step 1, validation tổng hiển thị ngay dưới. */}

      {/* Step 3: Độ khó (FIX-3: step "Phân bổ câu" cũ đã merge inline vào Step 1) */}
      <Card title="3. Phân bổ độ khó" style={{ borderRadius: 16, marginBottom: 16 }}>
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
        title="4. Tuỳ chọn nâng cao"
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
            groups.length === 0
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
// SubjectBlock (FIX-3) — 1 block compact cho 1 môn đã chọn.
// Header: tên môn + nút X.
// Body: Chapter multi-Select + (nếu ≥ 2 môn) InputNumber % inline.
//
// Replace SubjectGroupCard (Checkbox.Group lớn) → tiết kiệm chiều dọc, không
// còn "Chọn tất cả / Bỏ chọn" button vì Select native đã có clear + tag mode.
// ────────────────────────────────────────────────────────────────────────────

type SubjectBlockProps = {
  index: number;
  group: SubjectGroup;
  totalQuestions: number;
  subjectName: string;
  chapters: ChapterOption[] | undefined;
  loading: boolean;
  /** Show % InputNumber inline (chỉ khi ≥ 2 môn — 1 môn = 100% mặc định). */
  showAllocation: boolean;
  onChapterChange: (cids: string[]) => void;
  onPercentChange: (p: number) => void;
  onRemove: () => void;
};

function SubjectBlock({
  index,
  group,
  totalQuestions,
  subjectName,
  chapters,
  loading,
  showAllocation,
  onChapterChange,
  onPercentChange,
  onRemove,
}: SubjectBlockProps) {
  const previewCount = showAllocation
    ? Math.max(1, Math.round((group.percentage / 100) * totalQuestions))
    : totalQuestions;

  // Chapter options: disable chapter có 0 câu để không pick được.
  const chapterOptions = (chapters ?? []).map((ch) => ({
    value: ch.id,
    label: `${ch.code} · ${ch.name}${ch.questionCount > 0 ? ` (${ch.questionCount} câu)` : ''}`,
    disabled: ch.questionCount === 0,
  }));

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: 12,
        background: 'rgba(29, 143, 207, 0.04)',
        border: '1px solid rgba(29, 143, 207, 0.20)',
      }}
    >
      {/* Header: badge + tên môn + nút X */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
          <Tag
            style={{
              margin: 0,
              fontSize: 11,
              padding: '0 8px',
              lineHeight: '20px',
              background: '#fff',
              color: ACCENT,
              border: `1px solid ${ACCENT}33`,
              borderRadius: 6,
              flexShrink: 0,
            }}
          >
            Môn {index + 1}
          </Tag>
          <Text
            strong
            style={{
              fontSize: 14,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {subjectName}
          </Text>
        </div>
        <Button
          size="small"
          type="text"
          danger
          icon={<CloseOutlined />}
          onClick={onRemove}
          aria-label={`Bỏ chọn môn ${subjectName}`}
        />
      </div>

      {/* FIX-4c: Visual divider rõ giữa subject-header và chapter section,
          label "Chương:" + counter để user biết block này thuộc môn nào,
          % ở row riêng dưới (KHÔNG side-by-side với chapter) tránh nhầm lẫn. */}
      <div
        style={{
          paddingTop: 8,
          borderTop: '1px dashed rgba(29, 143, 207, 0.25)',
        }}
      >
        {loading ? (
          <Space>
            <Spin size="small" />
            <Text type="secondary" style={{ fontSize: 13 }}>Đang tải chương…</Text>
          </Space>
        ) : chapterOptions.length === 0 ? (
          <Text type="secondary" style={{ fontSize: 13, fontStyle: 'italic' }}>
            Môn này chưa có chương — sẽ ôn từ toàn bộ ngân hàng câu.
          </Text>
        ) : chapterOptions.length === 1 ? (
          <Text type="secondary" style={{ fontSize: 13, fontStyle: 'italic' }}>
            Toàn bộ câu hỏi
            {chapters?.[0]?.questionCount ? ` (${chapters[0].questionCount} câu)` : ''}
          </Text>
        ) : (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 6,
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-700, #334155)' }}>
                Chương của môn này
              </Text>
              <Text style={{ fontSize: 11, color: 'var(--ink-500, #64748b)' }}>
                {group.chapterIds.length > 0
                  ? `${group.chapterIds.length}/${chapterOptions.length} đã chọn`
                  : `Bỏ trống = cả ${chapterOptions.length} chương`}
              </Text>
            </div>
            <Select
              mode="multiple"
              allowClear
              showSearch
              placeholder="Chọn các chương muốn ôn…"
              style={{ width: '100%' }}
              value={group.chapterIds}
              onChange={(v) => onChapterChange(v as string[])}
              optionFilterProp="label"
              options={chapterOptions}
              maxTagCount="responsive"
            />
          </>
        )}
      </div>

      {/* % allocation row — chỉ khi ≥ 2 môn. Row riêng dưới chapter để rõ
          ranh giới giữa "chương của môn này" và "tỷ lệ tổng phiên". */}
      {showAllocation && (
        <div
          style={{
            marginTop: 10,
            paddingTop: 8,
            borderTop: '1px dashed rgba(29, 143, 207, 0.25)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            justifyContent: 'flex-end',
          }}
        >
          <Text style={{ fontSize: 12, color: 'var(--ink-500)' }}>Tỷ lệ trong phiên:</Text>
          <InputNumber
            min={0}
            max={100}
            step={5}
            value={group.percentage}
            onChange={(v) => onPercentChange(Number(v) || 0)}
            addonAfter="%"
            style={{ width: 110 }}
          />
          <Tag
            style={{
              margin: 0,
              fontSize: 11,
              background: '#fff',
              flexShrink: 0,
            }}
          >
            ~{previewCount} câu
          </Tag>
        </div>
      )}
    </div>
  );
}
