'use client';

import {
  BarChartOutlined,
  FileTextOutlined,
  GlobalOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { App, Card, Select, Skeleton, Tabs, Typography } from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { LeaderboardTable } from '@/components/learn/leaderboard/LeaderboardTable';
import { LockedLeaderboardCard } from '@/components/learn/leaderboard/LockedLeaderboardCard';
import { PeriodFilter } from '@/components/learn/leaderboard/PeriodFilter';
import { PodiumTop3 } from '@/components/learn/leaderboard/PodiumTop3';
import type {
  AvailableContest,
  AvailableExam,
  ContestLeaderboardResult,
  LeaderboardResult,
  Period,
} from '@/components/learn/leaderboard/types';

// ── Helpers ───────────────────────────────────────────────────────────────────

type Scope = 'overall' | 'exam' | 'contest';

// ── Page ─────────────────────────────────────────────────────────────────────

export default function LeaderboardPage() {
  const { message } = App.useApp();

  // Scope / filter state
  const [scope, setScope] = useState<Scope>('overall');
  const [period, setPeriod] = useState<Period>('all');
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [selectedContestId, setSelectedContestId] = useState<string | null>(null);

  // Data
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<LeaderboardResult | null>(null);
  const [contestData, setContestData] = useState<ContestLeaderboardResult | null>(null);

  // Available selectors
  const [exams, setExams] = useState<AvailableExam[]>([]);
  const [contests, setContests] = useState<AvailableContest[]>([]);
  const [selectorsLoading, setSelectorsLoading] = useState(true);

  // Load selector lists once
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [examList, contestList] = await Promise.all([
          apiFetch<AvailableExam[]>('/leaderboards/available-exams'),
          apiFetch<AvailableContest[]>('/leaderboards/available-contests'),
        ]);
        if (cancelled) return;
        setExams(examList);
        setContests(contestList);
        if (examList.length) setSelectedExamId(examList[0].examId);
        if (contestList.length) setSelectedContestId(contestList[0].contestId);
      } catch (e) {
        if (!cancelled)
          message.error(e instanceof Error ? e.message : 'Không tải được danh sách');
      } finally {
        if (!cancelled) setSelectorsLoading(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Load leaderboard data when scope/filters change
  const load = useCallback(async () => {
    setLoading(true);
    setData(null);
    setContestData(null);
    try {
      if (scope === 'overall') {
        const res = await apiFetch<LeaderboardResult>(
          `/leaderboards/overall?period=${period}&limit=50`,
        );
        setData(res);
      } else if (scope === 'exam' && selectedExamId) {
        const res = await apiFetch<LeaderboardResult>(
          `/leaderboards/exams/${selectedExamId}?limit=50`,
        );
        setData(res);
      } else if (scope === 'contest' && selectedContestId) {
        const res = await apiFetch<ContestLeaderboardResult>(
          `/leaderboards/contests/${selectedContestId}?limit=50`,
        );
        setContestData(res);
      }
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được bảng xếp hạng');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, period, selectedExamId, selectedContestId]);

  useEffect(() => {
    if (selectorsLoading) return;
    // For exam/contest scope, only load when a selection exists
    if (scope === 'exam' && !selectedExamId) return;
    if (scope === 'contest' && !selectedContestId) return;
    load();
  }, [load, scope, selectorsLoading, selectedExamId, selectedContestId]);

  // Resolved rows for display
  const rows = scope === 'contest' ? (contestData?.rows ?? []) : (data?.rows ?? []);
  const me = scope === 'contest' ? (contestData?.me ?? null) : (data?.me ?? null);
  const total = scope === 'contest' ? (contestData?.total ?? 0) : (data?.total ?? 0);
  const top3 = rows.slice(0, 3);
  const restRows = rows.slice(3);

  const isGated = scope === 'contest' && contestData?.gated === true;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      <div>
        <Typography.Title
          level={3}
          style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}
        >
          <TrophyOutlined style={{ color: '#f59e0b' }} />
          Bảng xếp hạng
        </Typography.Title>
        <Typography.Text type="secondary">
          So tài với học viên khác — điểm thi, tỉ lệ đúng và thành tích cuộc thi.
        </Typography.Text>
      </div>

      {/* Scope tabs */}
      <Tabs
        activeKey={scope}
        onChange={(k) => setScope(k as Scope)}
        items={[
          {
            key: 'overall',
            label: (
              <span>
                <GlobalOutlined /> Toàn hệ thống
              </span>
            ),
          },
          {
            key: 'exam',
            label: (
              <span>
                <FileTextOutlined /> Theo đề thi
              </span>
            ),
          },
          {
            key: 'contest',
            label: (
              <span>
                <TrophyOutlined /> Theo cuộc thi
              </span>
            ),
          },
        ]}
        tabBarExtraContent={
          scope === 'overall' ? (
            <PeriodFilter value={period} onChange={setPeriod} />
          ) : undefined
        }
      />

      {/* Scope-specific selectors */}
      {scope === 'exam' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.6)', flexShrink: 0 }}>Chọn đề:</span>
          {selectorsLoading ? (
            <Skeleton.Input active style={{ width: 240 }} />
          ) : exams.length === 0 ? (
            <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.4)' }}>
              Chưa có đề nào có lượt thi hoàn thành.
            </span>
          ) : (
            <Select
              style={{ flex: 1, maxWidth: 400 }}
              value={selectedExamId}
              onChange={(v) => setSelectedExamId(v)}
              options={exams.map((e) => ({
                value: e.examId,
                label: `[${e.type === 'MOCK' ? 'Thi thử' : 'Ôn luyện'}] ${e.title}`,
              }))}
              showSearch
              filterOption={(input, opt) =>
                String(opt?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
              placeholder="Tìm đề thi..."
            />
          )}
        </div>
      )}

      {scope === 'contest' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.6)', flexShrink: 0 }}>
            Cuộc thi:
          </span>
          {selectorsLoading ? (
            <Skeleton.Input active style={{ width: 240 }} />
          ) : contests.length === 0 ? (
            <span style={{ fontSize: 13, color: 'rgba(0,0,0,0.4)' }}>
              Chưa có cuộc thi nào có bảng xếp hạng.
            </span>
          ) : (
            <Select
              style={{ flex: 1, maxWidth: 400 }}
              value={selectedContestId}
              onChange={(v) => setSelectedContestId(v)}
              options={contests.map((c) => ({
                value: c.contestId,
                label: c.title,
              }))}
              showSearch
              filterOption={(input, opt) =>
                String(opt?.label ?? '').toLowerCase().includes(input.toLowerCase())
              }
              placeholder="Tìm cuộc thi..."
            />
          )}
        </div>
      )}

      {/* Main card */}
      <Card
        style={{ borderRadius: 12 }}
        styles={{ body: { padding: 20 } }}
        title={
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>
              <BarChartOutlined style={{ marginRight: 6 }} />
              {scope === 'overall' && `Top ${total} học viên`}
              {scope === 'exam' && `Top ${total} kết quả tốt nhất`}
              {scope === 'contest' && `Top ${total} người tham gia`}
            </span>
          </div>
        }
      >
        {loading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[...Array(5)].map((_, i) => (
              <Skeleton key={i} active avatar paragraph={{ rows: 1 }} />
            ))}
          </div>
        ) : isGated ? (
          <LockedLeaderboardCard contest={contestData!.contest} />
        ) : (
          <>
            {/* Podium top 3 */}
            {top3.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <PodiumTop3 top3={top3} />
              </div>
            )}

            {/* Table: rank 4+ */}
            <LeaderboardTable
              rows={restRows}
              me={me}
              scope={scope}
              emptyText={
                scope === 'overall'
                  ? 'Chưa có dữ liệu. Hãy hoàn thành ít nhất 1 đề thi!'
                  : scope === 'exam'
                    ? 'Chưa có học viên nào hoàn thành đề này.'
                    : 'Chưa có kết quả cuộc thi.'
              }
            />

            {/* If there are no entries at all */}
            {rows.length === 0 && !me && (
              <div
                style={{ textAlign: 'center', color: 'rgba(0,0,0,0.4)', padding: '32px 0', fontSize: 13 }}
              >
                {scope === 'overall'
                  ? 'Chưa có dữ liệu. Hãy hoàn thành ít nhất 1 đề thi!'
                  : scope === 'exam'
                    ? 'Chưa có học viên nào hoàn thành đề này.'
                    : 'Chưa có kết quả cuộc thi.'}
              </div>
            )}
          </>
        )}
      </Card>

      {/* Ranking criteria info */}
      {scope === 'overall' && (
        <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0' }} styles={{ body: { padding: 14 } }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.5)' }}>
            <strong style={{ color: '#1e293b' }}>Cách tính điểm XP:</strong>{' '}
            Số lượt hoàn thành × 10 + Điểm TB × 20 + Tỉ lệ đúng × 100
          </div>
        </Card>
      )}
      {scope === 'exam' && (
        <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0' }} styles={{ body: { padding: 14 } }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.5)' }}>
            <strong style={{ color: '#1e293b' }}>Tiêu chí xếp hạng:</strong>{' '}
            Điểm cao nhất → Thời gian làm bài ngắn nhất (tie-break)
          </div>
        </Card>
      )}
      {scope === 'contest' && contestData?.contest && !isGated && (
        <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0' }} styles={{ body: { padding: 14 } }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,0.5)' }}>
            <strong style={{ color: '#1e293b' }}>Tiêu chí xếp hạng:</strong>{' '}
            {contestData.contest.rankCriteria === 'SCORE' && 'Điểm cao nhất → Thời gian ngắn nhất'}
            {contestData.contest.rankCriteria === 'TIME' && 'Thời gian làm bài ngắn nhất → Điểm cao'}
            {contestData.contest.rankCriteria === 'EARLIEST' && 'Nộp bài sớm nhất → Điểm cao'}
          </div>
        </Card>
      )}
    </div>
  );
}
