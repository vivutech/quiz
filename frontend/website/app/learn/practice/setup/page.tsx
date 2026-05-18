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
  SearchOutlined,
  ThunderboltOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Input,
  InputNumber,
  Row,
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
import {
  CategoryChipBar,
  type ChipKey,
} from '@/components/learn/practice/CategoryChipBar';
import {
  SubjectGrid,
  type SubjectGridItem,
} from '@/components/learn/practice/SubjectGrid';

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
  // FIX-2: Bỏ chip 'ALL' để tránh "ma trận môn" (100+ card cùng lúc).
  // Default sẽ tính sau khi load (FOLLOWED nếu có, else category đầu tiên).
  // Tạm khởi tạo bằng empty string — overwrite trong useEffect.
  const [selectedChip, setSelectedChip] = useState<ChipKey>('');
  // Search query xuyên category — khi có giá trị, override chip filter và
  // hiển thị mọi môn match theo tên (case-insensitive, không phụ thuộc dấu).
  const [search, setSearch] = useState('');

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
   * Items hiển thị trong SubjectGrid theo chip đang chọn.
   *
   * FIX-2 priority logic:
   *   1. Search query (≥ 1 ký tự sau trim) → override chip, match cross-category
   *      bằng tên môn (lowercase + strip dấu để search "phan tich" vẫn tìm
   *      "Phân tích Báo cáo Tài chính").
   *   2. Chip 'FOLLOWED' → chỉ subject user follow
   *   3. Chip = categoryId → chỉ subject của category đó
   */
  const gridItems: SubjectGridItem[] = useMemo(() => {
    const out: SubjectGridItem[] = [];
    const q = normalizeSearch(search);
    const useSearch = q.length > 0;
    for (const cat of categories) {
      for (const t of cat.topics ?? []) {
        const followed = followedTopicIds.has(t.id);
        if (useSearch) {
          if (!normalizeSearch(t.name).includes(q)) continue;
        } else {
          if (selectedChip === 'FOLLOWED' && !followed) continue;
          if (selectedChip !== 'FOLLOWED' && cat.id !== selectedChip) continue;
        }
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
  }, [categories, followedTopicIds, selectedChip, search]);

  const selectedSubjectIdSet = useMemo(() => new Set(groups.map((g) => g.subjectId)), [groups]);

  /** Khi chip là 1 category cụ thể — tính số môn còn thêm được từ category đó. */
  const bulkAddInfo = useMemo(() => {
    // Disabled khi đang search (cross-category), khi chip = FOLLOWED, hoặc chip rỗng (init).
    if (search.trim() || !selectedChip || selectedChip === 'FOLLOWED') return null;
    const cat = categories.find((c) => c.id === selectedChip);
    if (!cat) return null;
    const addable = (cat.topics ?? []).filter(
      (t) => (t.questionCount ?? 0) > 0 && !selectedSubjectIdSet.has(t.id),
    );
    if (addable.length === 0) return null;
    const slots = MAX_SUBJECTS - groups.length;
    const willAdd = Math.min(slots, addable.length);
    if (willAdd <= 0) return null;
    return { willAdd, total: addable.length, exceeds: addable.length > slots };
  }, [selectedChip, categories, selectedSubjectIdSet, groups.length]);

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

  const handleBulkAddCategory = useCallback(() => {
    // Bulk-add chỉ hợp lệ khi đang ở 1 category cụ thể (không phải FOLLOWED / init rỗng).
    if (!selectedChip || selectedChip === 'FOLLOWED') return;
    const cat = categories.find((c) => c.id === selectedChip);
    if (!cat) return;
    setGroups((prev) => {
      const existing = new Set(prev.map((g) => g.subjectId));
      const candidates = (cat.topics ?? []).filter(
        (t) => (t.questionCount ?? 0) > 0 && !existing.has(t.id),
      );
      const slots = MAX_SUBJECTS - prev.length;
      if (slots <= 0 || candidates.length === 0) return prev;
      const toAdd = candidates.slice(0, slots);
      const total = prev.length + toAdd.length;
      const even = evenSplit(total);
      return [
        ...prev.map((g, i) => ({ ...g, percentage: even[i] })),
        ...toAdd.map((t, i) => ({
          subjectId: t.id,
          chapterIds: [] as string[],
          percentage: even[prev.length + i],
        })),
      ];
    });
  }, [selectedChip, categories]);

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

  let gridEmptyMessage: string | undefined;
  if (selectedChip === 'FOLLOWED' && followedTopicIds.size === 0) {
    gridEmptyMessage = 'Bạn chưa theo dõi môn học nào. Chọn 1 danh mục bên dưới hoặc dùng ô tìm kiếm.';
  } else if (gridItems.length === 0) {
    gridEmptyMessage = 'Danh mục này chưa có môn học có câu hỏi.';
  }

  const bulkAddLabel = bulkAddInfo
    ? bulkAddInfo.exceeds
      ? `+ Thêm ${bulkAddInfo.willAdd} môn (còn ${bulkAddInfo.total - bulkAddInfo.willAdd} sẽ không thêm)`
      : `+ Chọn cả danh mục này (${bulkAddInfo.willAdd} môn)`
    : null;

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

      {/* Step 1: Picker theo Danh mục + Môn học */}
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
            {/* FIX-2: Search input phía trên — cho phép tìm môn xuyên category
                bằng tên (strip Vietnamese diacritics). Khi có query, chip filter
                bị override để hiện kết quả match từ mọi category. */}
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="Tìm môn học theo tên… (vd: phan tich, bao hiem nhan tho)"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ marginBottom: 10, borderRadius: 10 }}
              size="large"
            />
            {/* Chip bar chỉ render khi không search — tránh visual conflict. */}
            {!search.trim() && (
              <CategoryChipBar
                categories={chipCategories}
                followedCount={followedTopicIds.size}
                selected={selectedChip}
                onSelect={setSelectedChip}
              />
            )}
            <SubjectGrid
              items={gridItems}
              selectedIds={selectedSubjectIdSet}
              maxReached={maxReached}
              bulkAddLabel={bulkAddLabel}
              bulkAddDisabled={maxReached}
              onPick={handlePickSubject}
              onBulkAdd={handleBulkAddCategory}
              emptyMessage={
                search.trim() && gridItems.length === 0
                  ? `Không tìm thấy môn nào khớp "${search.trim()}"`
                  : gridEmptyMessage
              }
            />
          </>
        )}

        {groups.length > 0 && (
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px dashed #e2e8f0' }}>
            <Text strong style={{ fontSize: 13, color: 'var(--ink-700)', display: 'block', marginBottom: 10 }}>
              Môn đã chọn — tinh chỉnh chương ôn:
            </Text>
            <Space direction="vertical" size={12} style={{ width: '100%' }}>
              {groups.map((group, idx) => (
                <SubjectGroupCard
                  key={group.subjectId}
                  index={idx}
                  group={group}
                  subjectName={subjectNameById.get(group.subjectId) ?? '—'}
                  chapters={chaptersBySubject[group.subjectId]}
                  loading={chaptersLoading.has(group.subjectId)}
                  onChapterChange={(cids) => handleChapterChange(idx, cids)}
                  onRemove={() => removeGroup(idx)}
                />
              ))}
            </Space>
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

      {/* Step 3 (chỉ hiện ≥ 2 môn): Phân bổ câu theo môn */}
      {showAllocStep && (
        <Card
          title={`3. Phân bổ câu theo môn (${groups.length} môn)`}
          style={{ borderRadius: 16, marginBottom: 16 }}
        >
          <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 12 }}>
            Mặc định chia đều. Kéo slider để điều chỉnh — tổng phải = 100%.
          </Text>
          <Space direction="vertical" size={10} style={{ width: '100%' }}>
            {groups.map((group, idx) => {
              const name = subjectNameById.get(group.subjectId) ?? '—';
              const previewCount = Math.max(1, Math.round((group.percentage / 100) * totalQuestions));
              return (
                <div key={group.subjectId} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 60px', gap: 12, alignItems: 'center' }}>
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
// SubjectGroupCard — 1 card cho 1 môn đã chọn: tên môn + chapter Checkbox.Group
// ────────────────────────────────────────────────────────────────────────────

type SubjectGroupCardProps = {
  index: number;
  group: SubjectGroup;
  subjectName: string;
  chapters: ChapterOption[] | undefined;
  loading: boolean;
  onChapterChange: (cids: string[]) => void;
  onRemove: () => void;
};

function SubjectGroupCard({
  index,
  group,
  subjectName,
  chapters,
  loading,
  onChapterChange,
  onRemove,
}: SubjectGroupCardProps) {
  return (
    <div
      style={{
        position: 'relative',
        padding: 12,
        borderRadius: 12,
        background: 'rgba(29, 143, 207, 0.04)',
        border: '1px solid rgba(29, 143, 207, 0.18)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Tag style={{ margin: 0, fontSize: 11, padding: '0 6px', lineHeight: '18px', background: '#fff', color: ACCENT, border: `1px solid ${ACCENT}33`, borderRadius: 6 }}>
            Môn {index + 1}
          </Tag>
          <Text strong style={{ fontSize: 14, marginLeft: 6 }}>
            {subjectName}
          </Text>
        </div>
        <Button
          size="small"
          type="text"
          icon={<CloseOutlined />}
          onClick={onRemove}
          aria-label="Bỏ chọn môn này"
        />
      </div>

      <div>
        {loading ? (
          <Space>
            <Spin size="small" /> <Text type="secondary" style={{ fontSize: 13 }}>Đang tải chương…</Text>
          </Space>
        ) : !chapters || chapters.length === 0 ? (
          <Alert
            type="info"
            showIcon
            message={`${subjectName} chưa có chương — sẽ ôn từ toàn bộ ngân hàng câu của môn.`}
            style={{ borderRadius: 8 }}
          />
        ) : chapters.length === 1 ? (
          <Text type="secondary" style={{ fontSize: 13 }}>
            Toàn bộ câu hỏi
            {chapters[0].questionCount > 0 && (
              <span style={{ marginLeft: 4 }}>({chapters[0].questionCount} câu)</span>
            )}
          </Text>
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
    </div>
  );
}
