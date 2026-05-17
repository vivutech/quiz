'use client';

/**
 * Setup phiên ôn luyện theo môn học.
 * Học viên chọn:
 *   - 1–5 môn học
 *   - Số câu (5–100, slider/select)
 *   - Phân bổ độ khó (slider EASY/MEDIUM/HARD, sum=100%)
 *   - Timer optional
 *   - Hiện đáp án ngay sau mỗi câu (mặc định BẬT cho ôn luyện)
 *
 * Sau khi tạo, redirect tới /learn/practice/session/[id]
 */

import {
  ArrowLeftOutlined,
  PlayCircleOutlined,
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

const { Title, Paragraph, Text } = Typography;
const ACCENT = '#1d8fcf';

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

// Phase 3 — Chapter (Chương) trong 1 Subject (Môn học)
type ChapterOption = {
  id: string;
  code: string;
  name: string;
  isDefault: boolean;
  questionCount: number;
  status: 'ACTIVE' | 'HIDDEN' | 'ARCHIVED';
};

export default function PracticeSetupPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Preset từ query — cho phép home shortcut deep-link với số câu định sẵn.
  // VD: /learn/practice/setup?totalQuestions=10 → user chỉ cần chọn topic.
  const presetTotal = (() => {
    const raw = searchParams.get('totalQuestions');
    if (!raw) return null;
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    return Math.min(100, Math.max(5, Math.round(n)));
  })();

  // Preset từ trang chi tiết môn học — khi user bấm "tạo phiên ôn luyện" ở
  // /learn/topics/[slug], topicId được truyền vào để chọn sẵn môn học.
  // VD: /learn/practice/setup?topicId=uuid → môn học được chọn tự động.
  const presetTopicId = searchParams.get('topicId') ?? null;

  const [categories, setCategories] = useState<Category[]>([]);
  const [followedTopicIds, setFollowedTopicIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [showAllTopics, setShowAllTopics] = useState(false);
  // Phase 3 — chapter selection (optional, override subject when present)
  const [chaptersBySubject, setChaptersBySubject] = useState<Record<string, ChapterOption[]>>({});
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [totalQuestions, setTotalQuestions] = useState(presetTotal ?? 10);
  const [difficultyMix, setDifficultyMix] = useState({ EASY: 30, MEDIUM: 50, HARD: 20 });
  const [hasTimer, setHasTimer] = useState(false);
  const [timeLimitMins, setTimeLimitMins] = useState(15);
  const [revealAnswers, setRevealAnswers] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Load categories + followed topics in parallel.
  // After load, apply presetTopicId (deep-link from topic detail page) if present:
  //   • pre-select the topic so user goes straight to picking question count
  //   • if the topic isn't in the user's follow list, auto-enable "show all" so
  //     the pre-selected topic is visible in the dropdown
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
          // Verify the topic actually exists in the available list before selecting.
          const topicExists = cats.some((cat) =>
            (cat.topics ?? []).some((t) => t.id === presetTopicId),
          );
          if (topicExists) {
            setSelectedTopics([presetTopicId]);
            // If the topic isn't followed, reveal the full list so it shows up.
            if (!followedSet.has(presetTopicId)) {
              setShowAllTopics(true);
            }
          }
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Không tải được danh mục');
      } finally {
        setLoading(false);
      }
    })();
  // presetTopicId is derived from URL search params — stable for the lifetime
  // of this page mount, so it's safe to list as a dep without causing loops.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Phase 3 — fetch chapters cho subjects MỚI được chọn.
  // CRITICAL: KHÔNG bỏ chaptersBySubject vào deps (gây infinite loop vì effect set nó).
  // Dùng functional setState để đọc current state mà không cần deps.
  useEffect(() => {
    if (selectedTopics.length === 0) {
      setChaptersBySubject({});
      setSelectedChapters([]);
      return;
    }
    let cancelled = false;
    setChaptersBySubject((current) => {
      const needsFetch = selectedTopics.filter((sid) => !current[sid]);
      if (needsFetch.length === 0) return current; // nothing to do

      // Trigger fetch in background — setState async won't loop because we
      // only run setChaptersBySubject(updater) once selectedTopics changes.
      setChaptersLoading(true);
      void (async () => {
        try {
          const results = await Promise.all(
            needsFetch.map((sid) =>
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
          if (!cancelled) setChaptersLoading(false);
        }
      })();
      return current;
    });

    return () => {
      cancelled = true;
    };
  }, [selectedTopics]);

  // Tách effect: trim selectedChapters khi user bỏ chọn 1 môn (chapter của môn đó không còn valid).
  useEffect(() => {
    setSelectedChapters((prev) => {
      if (prev.length === 0) return prev;
      const validChapterIds = new Set(
        Object.entries(chaptersBySubject)
          .filter(([sid]) => selectedTopics.includes(sid))
          .flatMap(([, chs]) => chs.map((c) => c.id)),
      );
      const filtered = prev.filter((id) => validChapterIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [selectedTopics, chaptersBySubject]);

  // Toggle "Chọn tất cả môn học" — when turning OFF, drop selections not in followed list
  const handleToggleAllTopics = useCallback((checked: boolean) => {
    setShowAllTopics(checked);
    if (!checked) {
      setSelectedTopics((prev) => prev.filter((id) => followedTopicIds.has(id)));
    }
  }, [followedTopicIds]);

  const topicOptions = useMemo(() => {
    const opts: { label: string; value: string }[] = [];
    for (const cat of categories) {
      for (const topic of cat.topics ?? []) {
        // When "show all" is OFF → only show topics the user follows
        if (!showAllTopics && !followedTopicIds.has(topic.id)) continue;
        const cnt = topic.questionCount ?? 0;
        opts.push({
          label: `${cat.name} — ${topic.name}${cnt ? ` (${cnt} câu)` : ''}`,
          value: topic.id,
        });
      }
    }
    return opts;
  }, [categories, showAllTopics, followedTopicIds]);

  const sumPct = difficultyMix.EASY + difficultyMix.MEDIUM + difficultyMix.HARD;
  const valid = selectedTopics.length >= 1 && sumPct === 100 && totalQuestions >= 5;

  const handleStart = async () => {
    if (!valid) return;
    try {
      setSubmitting(true);
      const session = await apiFetch<{ id: string }>('/practice/sessions/by-topic', {
        method: 'POST',
        body: JSON.stringify({
          subjectIds: selectedTopics,
          chapterIds: selectedChapters.length > 0 ? selectedChapters : undefined,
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

  // Auto-balance slider — keep sum = 100
  const adjustDifficulty = (key: 'EASY' | 'MEDIUM' | 'HARD', val: number) => {
    const others = (Object.keys(difficultyMix) as Array<'EASY' | 'MEDIUM' | 'HARD'>).filter((k) => k !== key);
    const remaining = 100 - val;
    const otherSum = others.reduce((s, k) => s + difficultyMix[k], 0);
    const ratio = otherSum > 0 ? remaining / otherSum : 0.5;
    const next = { ...difficultyMix, [key]: val };
    others.forEach((k) => {
      next[k] = Math.max(0, Math.round(difficultyMix[k] * ratio));
    });
    // Patch rounding
    const sum = next.EASY + next.MEDIUM + next.HARD;
    if (sum !== 100) {
      const diff = 100 - sum;
      const target = others[0];
      next[target] = Math.max(0, next[target] + diff);
    }
    setDifficultyMix(next);
  };

  if (loading) {
    return (
      <PageShell>
        <LoadingPlaceholder size="lg" />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHero
        back={{ href: '/learn/practice', label: 'Ôn luyện' }}
        icon={<PlayCircleOutlined />}
        eyebrow="TẠO PHIÊN"
        title="Tạo phiên ôn luyện"
        subtitle="Chọn môn học và cấu hình phiên. Hệ thống sẽ chấm ngay từng câu và hiện giải thích."
      />

      {err && <Alert type="error" showIcon message={err} closable onClose={() => setErr(null)} style={{ marginBottom: 16 }} />}

      {/* Step 1: Môn học */}
      <Card
        title="1. Chọn môn học (1–5)"
        extra={
          <Tooltip
            title={
              showAllTopics
                ? 'Đang hiển thị tất cả môn học — tắt để chỉ thấy môn học bạn đang theo dõi'
                : 'Bật để chọn từ toàn bộ môn học trong hệ thống'
            }
          >
            <Space size={8}>
              <Text style={{ fontSize: 13, color: 'var(--ink-500)' }}>
                Chọn tất cả môn học
              </Text>
              <Switch
                size="small"
                checked={showAllTopics}
                onChange={handleToggleAllTopics}
              />
            </Space>
          </Tooltip>
        }
        style={{ borderRadius: 16, marginBottom: 16 }}
      >
        {/* Empty state when user has no followed topics and switch is OFF */}
        {!showAllTopics && followedTopicIds.size === 0 ? (
          <Alert
            type="info"
            showIcon
            message="Bạn chưa theo dõi môn học nào"
            description={
              <span>
                Bật{' '}
                <Text strong style={{ color: ACCENT }}>Chọn tất cả môn học</Text>{' '}
                ở trên, hoặc{' '}
                <Link href="/learn/topics" style={{ color: ACCENT }}>
                  khám phá và theo dõi môn học
                </Link>{' '}
                trước để hệ thống gợi ý tốt hơn.
              </span>
            }
            style={{ borderRadius: 10, marginBottom: 0 }}
          />
        ) : (
          <>
            <Select
              mode="multiple"
              placeholder={
                showAllTopics
                  ? 'Tìm và chọn môn học (tất cả)...'
                  : 'Tìm trong môn học bạn theo dõi...'
              }
              value={selectedTopics}
              onChange={(v) => setSelectedTopics(v.slice(0, 5))}
              options={topicOptions}
              style={{ width: '100%' }}
              maxTagCount="responsive"
              showSearch
              filterOption={(input, option) =>
                (option?.label ?? '').toString().toLowerCase().includes(input.toLowerCase())
              }
            />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: 8,
                flexWrap: 'wrap',
                gap: 4,
              }}
            >
              <Text type="secondary" style={{ fontSize: 13 }}>
                Đã chọn: {selectedTopics.length} / 5
              </Text>
              {!showAllTopics && (
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Hiển thị {topicOptions.length} môn học đang theo dõi
                </Text>
              )}
            </div>
          </>
        )}
      </Card>

      {/* Step 1.5 — Phase 3: Chapter override (tuỳ chọn) */}
      {selectedTopics.length > 0 && (
        <Card
          title={
            <Space size={8}>
              <span>Chọn chương cụ thể (tuỳ chọn)</span>
              {selectedChapters.length > 0 && (
                <Tag color="blue">{selectedChapters.length} chương được chọn</Tag>
              )}
            </Space>
          }
          extra={
            selectedChapters.length > 0 && (
              <Button size="small" type="link" onClick={() => setSelectedChapters([])}>
                Bỏ chọn tất cả
              </Button>
            )
          }
          style={{ borderRadius: 16, marginBottom: 16 }}
        >
          <Text type="secondary" style={{ fontSize: 13, display: 'block', marginBottom: 12 }}>
            Để trống = ôn cả môn. Tick chương cụ thể để chỉ ôn phạm vi đó.
          </Text>
          {chaptersLoading && <Spin size="small" />}
          {selectedTopics.map((sid) => {
            const subject = categories
              .flatMap((c) => c.topics)
              .find((t) => t.id === sid);
            const chaps = chaptersBySubject[sid] ?? [];
            if (!subject || chaps.length === 0) return null;
            return (
              <div key={sid} style={{ marginBottom: 12 }}>
                <Text strong style={{ display: 'block', marginBottom: 6, fontSize: 13 }}>
                  {subject.name}
                </Text>
                <Checkbox.Group
                  value={selectedChapters}
                  onChange={(v) => setSelectedChapters(v as string[])}
                >
                  <Row gutter={[8, 8]}>
                    {chaps.map((ch) => (
                      <Col xs={24} sm={12} key={ch.id}>
                        <Checkbox value={ch.id} disabled={ch.questionCount === 0}>
                          <span style={{ fontSize: 13 }}>
                            <code style={{ fontSize: 11, opacity: 0.7 }}>{ch.code}</code>{' '}
                            {ch.name}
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
              </div>
            );
          })}
          {!chaptersLoading &&
            selectedTopics.length > 0 &&
            selectedTopics.every((sid) => (chaptersBySubject[sid]?.length ?? 0) === 0) && (
              <Alert
                type="info"
                message="Các môn đã chọn chưa có chương — sẽ ôn từ ngân hàng câu của cả môn."
                style={{ borderRadius: 8 }}
              />
            )}
        </Card>
      )}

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

      {/* Step 3: Độ khó */}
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
          <Text type={sumPct === 100 ? 'success' : 'danger'}>
            Tổng: <strong>{sumPct}%</strong> {sumPct === 100 ? '✓' : '— phải bằng 100%'}
          </Text>
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 30, MEDIUM: 50, HARD: 20 })}>
            Mặc định (30/50/20)
          </Button>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 60, MEDIUM: 30, HARD: 10 })}>
            Người mới (60/30/10)
          </Button>
          <Button size="small" onClick={() => setDifficultyMix({ EASY: 10, MEDIUM: 30, HARD: 60 })}>
            Nâng cao (10/30/60)
          </Button>
        </div>
      </Card>

      {/* Step 4: Timer + reveal */}
      <Card title="4. Tuỳ chọn nâng cao" style={{ borderRadius: 16, marginBottom: 24 }}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <div><Text strong>Giới hạn thời gian</Text></div>
              <Text type="secondary" style={{ fontSize: 13 }}>Bật nếu muốn rèn luyện áp lực thời gian như thi thật</Text>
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
              <Text type="secondary" style={{ fontSize: 13 }}>Tắt nếu muốn làm như đề thi thật (chỉ thấy điểm cuối)</Text>
            </div>
            <Switch checked={revealAnswers} onChange={setRevealAnswers} />
          </div>
        </Space>
      </Card>

      {/* CTA */}
      <Button
        type="primary"
        size="large"
        block
        icon={<PlayCircleOutlined />}
        loading={submitting}
        disabled={!valid}
        onClick={handleStart}
        style={{
          // Disabled → để Ant áp dụng grey bg, tránh chữ grey lẫn vào nền cyan.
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
            selectedTopics.length === 0 ? 'Hãy chọn ít nhất 1 môn học' :
            sumPct !== 100 ? `Phân bổ độ khó hiện đang ${sumPct}% — phải bằng 100%` :
            'Cần ít nhất 5 câu'
          }
          style={{ marginTop: 12, borderRadius: 12 }}
        />
      )}
    </PageShell>
  );
}
