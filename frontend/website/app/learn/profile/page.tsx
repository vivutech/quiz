'use client';

import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Collapse,
  Descriptions,
  Form,
  Grid,
  Input,
  Progress,
  Row,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Me = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  department: { name: string } | null;
};

type LearningProfile = {
  userId: string;
  summary: {
    completedAttempts: number;
    totalDetails: number;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
    scoredWithMax: number;
    scoreVsMaxRate: number | null;
  };
  byTopic: Array<{
    topicId: string;
    topicName: string;
    categoryName: string;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
    scoredWithMax: number;
    scoreVsMaxRate: number | null;
  }>;
  byTag?: Array<{
    tagId: string;
    tagName: string;
    masteryScore: number;
    sampleSize: number;
    lastUpdated: string;
  }>;
  byType: Array<{
    type: string;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
  }>;
  byDifficulty: Array<{
    difficulty: string;
    autoGraded: number;
    autoCorrect: number;
    autoCorrectRate: number | null;
  }>;
  highlights: {
    strengthTopics: Array<{ topicId: string; label: string; autoCorrectRate: number; n: number }>;
    weakTopics: Array<{ topicId: string; label: string; autoCorrectRate: number; n: number }>;
    strengthTags?: Array<{ tagId: string; label: string; masteryScore: number; n: number }>;
    weakTags?: Array<{ tagId: string; label: string; masteryScore: number; n: number }>;
  };
  notes: string[];
};

type LearningRecommendations = {
  summaryLine?: string;
  basedOn?: string;
  note?: string | null;
  practiceTagIds?: string[];
  questionsByTag?: Array<{
    tagId: string;
    label: string;
    recommendedDifficulty?: string | null;
    recommendedDifficultyReason?: string | null;
    items: Array<{ id: string; contentPreview: string; type: string; difficulty: string }>;
  }>;
  questionsByTopic?: Array<{
    topicId: string;
    label: string;
    recommendedDifficulty?: string | null;
    recommendedDifficultyReason?: string | null;
    items: Array<{ id: string; contentPreview: string; type: string; difficulty: string }>;
  }>;
  suggestedExams?: Array<{
    id: string;
    title: string;
    timeLimitMins: number | null;
    isDynamic: boolean;
  }>;
  suggestedExamsByTag?: Array<{
    id: string;
    title: string;
    timeLimitMins: number | null;
    isDynamic: boolean;
  }>;
};

const DIFFICULTY_LABEL: Record<string, string> = {
  EASY: 'Dễ',
  MEDIUM: 'Trung bình',
  HARD: 'Khó',
};

const QUESTION_TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: 'Trắc nghiệm 1 đáp án',
  MULTI_CHOICE: 'Trắc nghiệm nhiều đáp án',
  ESSAY: 'Tự luận',
  LISTENING_MC: 'Nghe hiểu (MC)',
  READING_MC: 'Đọc hiểu (MC)',
  ERROR_IDENTIFICATION: 'Tìm lỗi',
  OFFICE_TASK: 'Bài tập Office',
};

function difficultyLabel(v: unknown): string {
  const k = String(v ?? '').trim();
  return DIFFICULTY_LABEL[k] ?? (k || '—');
}

function questionTypeLabel(v: unknown): string {
  const k = String(v ?? '').trim();
  return QUESTION_TYPE_LABEL[k] ?? (k || '—');
}

function pct(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return '—';
  return `${(n * 100).toFixed(1)}%`;
}

function pct100(n: number | null | undefined) {
  if (n == null || Number.isNaN(n)) return '—';
  return `${n.toFixed(1)}%`;
}

export default function ProfilePage() {
  const { message } = App.useApp();
  const screens = Grid.useBreakpoint();
  const [me, setMe] = useState<Me | null>(null);
  const [lp, setLp] = useState<LearningProfile | null>(null);
  const [fb, setFb] = useState('');
  const [loading, setLoading] = useState(true);
  const [lpLoading, setLpLoading] = useState(true);
  const [lpRec, setLpRec] = useState<LearningRecommendations | null>(null);
  const [startingPractice, setStartingPractice] = useState(false);

  useEffect(() => {
    apiFetch<Me>('/users/me')
      .then(setMe)
      .catch(() => setMe(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setLpLoading(true);
    apiFetch<LearningProfile>('/learning-profile/me')
      .then(setLp)
      .catch(() => setLp(null))
      .finally(() => setLpLoading(false));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await apiFetch<LearningRecommendations>('/learning-profile/me/recommendations');
        if (!cancelled) setLpRec(r);
      } catch {
        if (!cancelled) setLpRec(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sendFeedback = async () => {
    if (!fb.trim()) {
      message.warning('Nhập nội dung phản hồi');
      return;
    }
    try {
      await apiFetch('/feedbacks', { method: 'POST', body: JSON.stringify({ content: fb.trim() }) });
      message.success('Đã gửi phản hồi');
      setFb('');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi');
    }
  };

  const startPersonalPractice = async () => {
    try {
      setStartingPractice(true);
      const r = await apiFetch<{ attemptId: string }>('/learning-profile/me/practice-attempts/start', {
        method: 'POST',
        body: JSON.stringify({ countPerTopic: 5 }),
      });
      window.location.href = `/learn/attempt/${r.attemptId}`;
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tạo được lượt luyện tập');
    } finally {
      setStartingPractice(false);
    }
  };

  if (loading) {
    return <Typography.Text>Đang tải…</Typography.Text>;
  }

  return (
    <div>
      <Row gutter={[12, 12]}>
        <Col xs={24} md={10}>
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
            <Space direction="vertical" style={{ width: '100%' }} size={10}>
              <Space style={{ width: '100%', justifyContent: 'space-between' }}>
                <Typography.Title level={4} style={{ margin: 0 }}>
                  Hồ sơ
                </Typography.Title>
                {me ? (
                  <Tag color={me.status === 'ACTIVE' ? 'green' : 'default'} style={{ borderRadius: 999, margin: 0 }}>
                    {me.status}
                  </Tag>
                ) : null}
              </Space>

              {me ? (
                <Descriptions bordered column={1} size="small">
                  <Descriptions.Item label="Họ tên">{me.fullName}</Descriptions.Item>
                  <Descriptions.Item label="Email">{me.email}</Descriptions.Item>
                  <Descriptions.Item label="Vai trò">{me.role}</Descriptions.Item>
                  <Descriptions.Item label="Đơn vị">{me.department?.name ?? '—'}</Descriptions.Item>
                </Descriptions>
              ) : (
                <Typography.Text type="secondary">Không tải được /users/me</Typography.Text>
              )}
            </Space>
          </Card>
        </Col>

        <Col xs={24} md={14}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              border: '1px solid rgba(0,0,0,0.06)',
              boxShadow: '0 12px 34px rgba(0,0,0,0.06)',
              background: 'linear-gradient(180deg, rgba(255,255,255,0.92), rgba(255,255,255,1))',
            }}
            styles={{ body: { padding: screens.md ? 18 : 14 } }}
          >
            <Typography.Title level={5} style={{ marginTop: 0 }}>
              Gửi phản hồi
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              Góp ý giao diện, nội dung đề, hoặc báo lỗi. Mình sẽ chuyển phản hồi này tới quản trị.
            </Typography.Text>
            <Form layout="vertical" style={{ marginTop: 14 }}>
              <Form.Item label="Nội dung">
                <Input.TextArea
                  rows={5}
                  value={fb}
                  onChange={(e) => setFb(e.target.value)}
                  placeholder="VD: Trang lịch sử khó đọc trên điện thoại; đề ABC bị thiếu câu 3…"
                />
              </Form.Item>
              <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
                <Button type="primary" onClick={sendFeedback}>
                  Gửi phản hồi
                </Button>
              </Space>
            </Form>
          </Card>
        </Col>
      </Row>

      <Row gutter={[12, 12]} style={{ marginTop: 12 }}>
        <Col span={24}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 18,
              border: '1px solid rgba(29,143,207,0.12)',
              boxShadow: '0 12px 34px rgba(29,143,207,0.08)',
            }}
            styles={{ body: { padding: screens.md ? 18 : 14 } }}
            loading={lpLoading}
          >
            <Space direction="vertical" style={{ width: '100%' }} size={12}>
              <div>
                <Typography.Title level={4} style={{ margin: 0 }}>
                  Phân tích kết quả học tập
                </Typography.Title>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  Tổng hợp từ các lượt thi đã hoàn tất: chủ đề, loại câu, độ khó. Trắc nghiệm tự chấm dùng
                  tỷ lệ đúng; câu chấm tay so sánh theo điểm trên thang tối đa từng câu.
                </Typography.Text>
              </div>

              {!lp ? (
                <Typography.Text type="secondary">Chưa tải được dữ liệu phân tích (kiểm tra đăng nhập).</Typography.Text>
              ) : (
                <>
                  {lp.summary.totalDetails === 0 ? (
                    <Alert
                      type="info"
                      showIcon
                      message="Chưa có đủ lịch sử làm bài (cần lượt thi ở trạng thái hoàn tất) để thống kê."
                    />
                  ) : null}

                  {lp.summary.totalDetails > 0 ? (
                <>
                  {lp.notes?.length ? (
                    <Space direction="vertical" size={8} style={{ width: '100%' }}>
                      {lp.notes.map((n) => (
                        <Alert key={n} type="info" showIcon message={n} />
                      ))}
                    </Space>
                  ) : null}

                  <Row gutter={[12, 12]}>
                    <Col xs={24} md={6}>
                      <Card size="small" style={{ borderRadius: 14 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Lượt hoàn tất
                        </Typography.Text>
                        <Typography.Title level={3} style={{ margin: 0 }}>
                          {lp.summary.completedAttempts || 0}
                        </Typography.Title>
                      </Card>
                    </Col>
                    <Col xs={24} md={6}>
                      <Card size="small" style={{ borderRadius: 14 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Số câu (chi tiết)
                        </Typography.Text>
                        <Typography.Title level={3} style={{ margin: 0 }}>
                          {lp.summary.totalDetails || 0}
                        </Typography.Title>
                      </Card>
                    </Col>
                    <Col xs={24} md={6}>
                      <Card size="small" style={{ borderRadius: 14 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Đúng (MC tự chấm)
                        </Typography.Text>
                        <div style={{ marginTop: 6 }}>
                          <Progress
                            percent={lp.summary.autoCorrectRate != null ? lp.summary.autoCorrectRate * 100 : 0}
                            size="small"
                            showInfo={false}
                          />
                          <Typography.Text strong>{pct(lp.summary.autoCorrectRate)}</Typography.Text>
                        </div>
                      </Card>
                    </Col>
                    <Col xs={24} md={6}>
                      <Card size="small" style={{ borderRadius: 14 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Điểm / max
                        </Typography.Text>
                        <div style={{ marginTop: 6 }}>
                          <Progress
                            percent={
                              lp.summary.scoredWithMax ? (lp.summary.scoreVsMaxRate != null ? lp.summary.scoreVsMaxRate * 100 : 0) : 0
                            }
                            size="small"
                            showInfo={false}
                          />
                          <Typography.Text strong>
                            {lp.summary.scoredWithMax ? pct(lp.summary.scoreVsMaxRate) : '—'}
                          </Typography.Text>
                        </div>
                      </Card>
                    </Col>
                  </Row>

                  <Row gutter={[12, 12]}>
                    <Col xs={24} lg={12}>
                      <Card size="small" style={{ borderRadius: 14 }} title="Mạnh / Yếu theo Tag (time‑decay)">
                        <Space direction="vertical" size={10} style={{ width: '100%' }}>
                          <div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Mạnh
                            </Typography.Text>
                            <div style={{ marginTop: 6 }}>
                              <Space wrap size={6}>
                                {(lp.highlights.strengthTags ?? []).length ? (
                                  (lp.highlights.strengthTags ?? []).map((t) => (
                                    <Tag key={t.tagId} color="green" style={{ borderRadius: 999, margin: 0 }}>
                                      {t.label} · {pct100(t.masteryScore)}
                                    </Tag>
                                  ))
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Chưa đủ dữ liệu
                                  </Typography.Text>
                                )}
                              </Space>
                            </div>
                          </div>
                          <div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Cần cải thiện
                            </Typography.Text>
                            <div style={{ marginTop: 6 }}>
                              <Space wrap size={6}>
                                {(lp.highlights.weakTags ?? []).length ? (
                                  (lp.highlights.weakTags ?? []).map((t) => (
                                    <Tag key={`w-${t.tagId}`} color="volcano" style={{ borderRadius: 999, margin: 0 }}>
                                      {t.label} · {pct100(t.masteryScore)}
                                    </Tag>
                                  ))
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Chưa đủ dữ liệu
                                  </Typography.Text>
                                )}
                              </Space>
                            </div>
                          </div>
                        </Space>
                      </Card>
                    </Col>
                    <Col xs={24} lg={12}>
                      <Card size="small" style={{ borderRadius: 14 }} title="Mạnh / Yếu theo Chủ đề (MC)">
                        <Space direction="vertical" size={10} style={{ width: '100%' }}>
                          <div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Mạnh
                            </Typography.Text>
                            <div style={{ marginTop: 6 }}>
                              <Space wrap size={6}>
                                {lp.highlights.strengthTopics.length ? (
                                  lp.highlights.strengthTopics.map((t) => (
                                    <Tag key={t.topicId} color="green" style={{ borderRadius: 999, margin: 0 }}>
                                      {t.label} · {pct(t.autoCorrectRate)}
                                    </Tag>
                                  ))
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Chưa đủ dữ liệu
                                  </Typography.Text>
                                )}
                              </Space>
                            </div>
                          </div>
                          <div>
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Cần cải thiện
                            </Typography.Text>
                            <div style={{ marginTop: 6 }}>
                              <Space wrap size={6}>
                                {lp.highlights.weakTopics.length ? (
                                  lp.highlights.weakTopics.map((t) => (
                                    <Tag key={`w-${t.topicId}`} color="volcano" style={{ borderRadius: 999, margin: 0 }}>
                                      {t.label} · {pct(t.autoCorrectRate)}
                                    </Tag>
                                  ))
                                ) : (
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Chưa đủ dữ liệu
                                  </Typography.Text>
                                )}
                              </Space>
                            </div>
                          </div>
                        </Space>
                      </Card>
                    </Col>
                  </Row>

                  {(lp.byTag?.length ?? 0) > 0 ? (
                    <div style={{ marginTop: 10 }}>
                      <Typography.Text strong>Điểm mạnh / cần cải thiện (theo Tag kiến thức, có time‑decay)</Typography.Text>
                      <div style={{ marginTop: 8 }}>
                        <Space wrap size={6}>
                          <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>Mạnh:</span>
                          {(lp.highlights.strengthTags ?? []).length ? (
                            (lp.highlights.strengthTags ?? []).map((t) => (
                              <Tag key={t.tagId} color="green" style={{ borderRadius: 999, margin: 0 }}>
                                {t.label} · {pct100(t.masteryScore)}
                              </Tag>
                            ))
                          ) : (
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Chưa đủ dữ liệu
                            </Typography.Text>
                          )}
                        </Space>
                      </div>
                      <div style={{ marginTop: 8 }}>
                        <Space wrap size={6}>
                          <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>Yếu:</span>
                          {(lp.highlights.weakTags ?? []).length ? (
                            (lp.highlights.weakTags ?? []).map((t) => (
                              <Tag key={`w-${t.tagId}`} color="volcano" style={{ borderRadius: 999, margin: 0 }}>
                                {t.label} · {pct100(t.masteryScore)}
                              </Tag>
                            ))
                          ) : (
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              Chưa đủ dữ liệu
                            </Typography.Text>
                          )}
                        </Space>
                      </div>
                    </div>
                  ) : null}

                  <Table
                    size="small"
                    pagination={false}
                    rowKey="topicId"
                    title={() => 'Theo chủ đề & danh mục'}
                    dataSource={lp.byTopic}
                    columns={[
                      { title: 'Chủ đề', dataIndex: 'topicName' },
                      { title: 'Danh mục', dataIndex: 'categoryName', width: 160 },
                      {
                        title: 'Tỷ lệ MC',
                        key: 'mc',
                        width: 100,
                        render: (_: unknown, r: LearningProfile['byTopic'][0]) => pct(r.autoCorrectRate),
                      },
                      {
                        title: 'Điểm/max',
                        key: 'sc',
                        width: 100,
                        render: (_: unknown, r: LearningProfile['byTopic'][0]) =>
                          r.scoredWithMax ? pct(r.scoreVsMaxRate) : '—',
                      },
                    ]}
                  />

                  {(lp.byTag?.length ?? 0) > 0 ? (
                    <Table
                      size="small"
                      pagination={{ pageSize: 8 }}
                      rowKey="tagId"
                      title={() => 'Theo Tag kiến thức (time‑decay)'}
                      dataSource={lp.byTag ?? []}
                      columns={[
                        { title: 'Tag', dataIndex: 'tagName' },
                        {
                          title: 'Mastery',
                          width: 120,
                          render: (_: unknown, r: NonNullable<LearningProfile['byTag']>[0]) => pct100(r.masteryScore),
                        },
                        { title: 'Mẫu', width: 80, dataIndex: 'sampleSize' },
                      ]}
                    />
                  ) : null}

                  <Row gutter={[12, 12]}>
                    <Col xs={24} lg={12}>
                      <Table
                        size="small"
                        pagination={false}
                        rowKey="type"
                        title={() => 'Theo loại câu'}
                        dataSource={lp.byType}
                        columns={[
                          { title: 'Loại', dataIndex: 'type', render: (v: unknown) => questionTypeLabel(v) },
                          {
                            title: 'Tỷ lệ đúng (MC)',
                            key: 'r',
                            width: 120,
                            render: (_: unknown, r: LearningProfile['byType'][0]) => pct(r.autoCorrectRate),
                          },
                        ]}
                      />
                    </Col>
                    <Col xs={24} lg={12}>
                      <Table
                        size="small"
                        pagination={false}
                        rowKey="difficulty"
                        title={() => 'Theo độ khó'}
                        dataSource={lp.byDifficulty}
                        columns={[
                          { title: 'Độ khó', dataIndex: 'difficulty', render: (v: unknown) => difficultyLabel(v) },
                          {
                            title: 'Tỷ lệ đúng (MC)',
                            key: 'r',
                            width: 120,
                            render: (_: unknown, r: LearningProfile['byDifficulty'][0]) => pct(r.autoCorrectRate),
                          },
                        ]}
                      />
                    </Col>
                  </Row>
                </>
                  ) : null}

                  {lpRec ? (
                    <div style={{ borderTop: '1px solid rgba(0,0,0,0.06)', paddingTop: 12 }}>
                      <Typography.Title level={5} style={{ marginTop: 0 }}>
                        Gợi ý luyện tập
                      </Typography.Title>
                      <Space style={{ marginBottom: 8 }}>
                        <Button type="primary" onClick={startPersonalPractice} loading={startingPractice}>
                          Tạo lượt luyện tập cá nhân hoá
                        </Button>
                      </Space>
                      {lpRec.note ? (
                        <Alert type="info" showIcon message={lpRec.note} style={{ marginBottom: 8 }} />
                      ) : null}
                      {lpRec.summaryLine ? (
                        <Typography.Paragraph style={{ marginBottom: 8 }}>{lpRec.summaryLine}</Typography.Paragraph>
                      ) : null}
                      {(lpRec.questionsByTag ?? []).length ? (
                        <Collapse
                          style={{ marginTop: 8 }}
                          items={(lpRec.questionsByTag ?? []).map((block) => ({
                            key: block.tagId,
                            label: (
                              <Space wrap>
                                <span>{block.label}</span>
                                {block.recommendedDifficulty ? (
                                  <Tag color="blue" style={{ margin: 0, borderRadius: 999 }}>
                                    Gợi ý: {difficultyLabel(block.recommendedDifficulty)}
                                  </Tag>
                                ) : null}
                              </Space>
                            ),
                            children: (
                              <>
                                {block.recommendedDifficultyReason ? (
                                  <Alert
                                    type="info"
                                    showIcon
                                    message={String(block.recommendedDifficultyReason)}
                                    style={{ marginBottom: 10 }}
                                  />
                                ) : null}
                                <Table
                                  size="small"
                                  pagination={false}
                                  rowKey="id"
                                  dataSource={block.items}
                                  columns={[
                                    { title: 'Nội dung (rút gọn)', dataIndex: 'contentPreview', ellipsis: true },
                                    {
                                      title: 'Loại',
                                      dataIndex: 'type',
                                      width: 170,
                                      render: (v: unknown) => questionTypeLabel(v),
                                    },
                                    {
                                      title: 'Độ khó',
                                      dataIndex: 'difficulty',
                                      width: 100,
                                      render: (v: unknown) => difficultyLabel(v),
                                    },
                                  ]}
                                />
                              </>
                            ),
                          }))}
                        />
                      ) : (lpRec.questionsByTopic ?? []).length ? (
                        <Collapse
                          style={{ marginTop: 8 }}
                          items={(lpRec.questionsByTopic ?? []).map((block) => ({
                            key: block.topicId,
                            label: (
                              <Space wrap>
                                <span>{block.label}</span>
                                {block.recommendedDifficulty ? (
                                  <Tag color="blue" style={{ margin: 0, borderRadius: 999 }}>
                                    Gợi ý: {difficultyLabel(block.recommendedDifficulty)}
                                  </Tag>
                                ) : null}
                              </Space>
                            ),
                            children: (
                              <>
                                {block.recommendedDifficultyReason ? (
                                  <Alert
                                    type="info"
                                    showIcon
                                    message={String(block.recommendedDifficultyReason)}
                                    style={{ marginBottom: 10 }}
                                  />
                                ) : null}
                                <Table
                                  size="small"
                                  pagination={false}
                                  rowKey="id"
                                  dataSource={block.items}
                                  columns={[
                                    { title: 'Nội dung (rút gọn)', dataIndex: 'contentPreview', ellipsis: true },
                                    {
                                      title: 'Loại',
                                      dataIndex: 'type',
                                      width: 170,
                                      render: (v: unknown) => questionTypeLabel(v),
                                    },
                                    {
                                      title: 'Độ khó',
                                      dataIndex: 'difficulty',
                                      width: 100,
                                      render: (v: unknown) => difficultyLabel(v),
                                    },
                                  ]}
                                />
                              </>
                            ),
                          }))}
                        />
                      ) : (
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          Chưa có gợi ý câu theo chủ đề (ngân hàng có thể đang thiếu câu phù hợp).
                        </Typography.Text>
                      )}
                      {(lpRec.suggestedExams ?? []).length ? (
                        <Table
                          style={{ marginTop: 12 }}
                          size="small"
                          rowKey="id"
                          pagination={false}
                          title={() => 'Đề gợi ý'}
                          dataSource={lpRec.suggestedExams ?? []}
                          columns={[
                            { title: 'Tên đề', dataIndex: 'title' },
                            {
                              title: 'Thao tác',
                              key: 'go',
                              width: 140,
                              render: (_: unknown, r: { id: string }) => (
                                <Link href={`/learn/attempt/start?examId=${r.id}`}>Luyện / làm bài</Link>
                              ),
                            },
                          ]}
                        />
                      ) : null}
                    </div>
                  ) : null}
                </>
              )}
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
