'use client';

import { DeleteOutlined, EyeOutlined, RocketOutlined } from '@ant-design/icons';
import { Button, Card, Descriptions, Empty, Modal, Space, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useRouter } from 'next/navigation';
import { examStatusLabel } from '@/lib/dashboard-labels';
import type { ExamDetail } from '@/models';

type Props = {
  open: boolean;
  loading: boolean;
  exam: ExamDetail | null;
  canPublish: boolean;
  canDelete: boolean;
  onClose: () => void;
  onPublish: (exam: ExamDetail) => void;
  onDelete: (exam: ExamDetail) => void;
};

export function ExamDetailDrawer({ open, loading, exam, canPublish, canDelete, onClose, onPublish, onDelete }: Props) {
  const router = useRouter();

  return (
    <Modal
      title={
        <Space direction="vertical" size={0}>
          <Typography.Text strong style={{ fontSize: 17 }}>
            Chi tiết đề thi
          </Typography.Text>
          {exam ? (
            <Typography.Text type="secondary" style={{ fontSize: 13, fontWeight: 400 }}>
              {exam.title}
            </Typography.Text>
          ) : null}
        </Space>
      }
      open={open}
      onCancel={onClose}
      footer={null}
      width={760}
      centered
      destroyOnHidden
      styles={{
        header: { paddingBottom: 12, borderBottom: '1px solid rgba(0,0,0,0.06)' },
        body: { maxHeight: 'min(78vh, 720px)', overflow: 'auto', paddingTop: 16 },
      }}
    >
      {!exam && loading ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Đang tải chi tiết…" />
      ) : !exam ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có dữ liệu." />
      ) : (
        <Space direction="vertical" size="large" style={{ width: '100%' }}>
          <Card
            variant="borderless"
            style={{
              borderRadius: 14,
              background: 'linear-gradient(145deg, rgba(29, 143, 207, 0.11) 0%, rgba(255, 255, 255, 0.98) 45%)',
              border: '1px solid rgba(29, 143, 207, 0.18)',
              boxShadow: '0 8px 28px rgba(29, 143, 207, 0.08)',
            }}
            loading={loading}
          >
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              <Typography.Title level={4} style={{ margin: 0, letterSpacing: '-0.02em' }}>
                {exam.title}
              </Typography.Title>

              <Space wrap size={10}>
                <Tag
                  color={exam.status === 'PUBLISHED' ? 'success' : exam.status === 'DRAFT' ? 'default' : 'warning'}
                  style={{ borderRadius: 999, padding: '2px 12px', fontWeight: 600, margin: 0 }}
                >
                  {examStatusLabel(exam.status)}
                </Tag>
                <Tag style={{ margin: 0, borderRadius: 999, padding: '2px 12px' }}>
                  {exam.displayMode === 'ONE_BY_ONE' ? 'Từng câu' : 'Một trang'}
                </Tag>
                <Tag style={{ margin: 0, borderRadius: 999, padding: '2px 12px' }}>
                  {exam.timeLimitMins != null ? `${exam.timeLimitMins} phút` : 'Không giới hạn thời gian'}
                </Tag>
                <Tag style={{ margin: 0, borderRadius: 999, padding: '2px 12px' }}>
                  Lượt / user: {exam.maxAttemptsPerUser != null ? exam.maxAttemptsPerUser : '—'}
                </Tag>
              </Space>

              <Space wrap size={10} style={{ marginTop: 4 }}>
                <Button
                  type="primary"
                  icon={<EyeOutlined />}
                  onClick={() => router.push(`/dashboard/exams/${exam.id}`)}
                  style={{
                    borderRadius: 10,
                    fontWeight: 600,
                    border: 'none',
                    background: 'linear-gradient(135deg, #1d8fcf 0%, #2eabe2 100%)',
                    boxShadow: '0 4px 16px rgba(29, 143, 207, 0.35)',
                  }}
                >
                  Mở trang đầy đủ
                </Button>

                {canPublish && exam.status !== 'PUBLISHED' ? (
                  <Button icon={<RocketOutlined />} onClick={() => onPublish(exam)} style={{ borderRadius: 10 }}>
                    Xuất bản
                  </Button>
                ) : null}

                {canDelete ? (
                  <Button danger icon={<DeleteOutlined />} onClick={() => onDelete(exam)} style={{ borderRadius: 10 }}>
                    Xóa
                  </Button>
                ) : null}
              </Space>
            </Space>
          </Card>

          <Card
            title="Tóm tắt nhanh"
            size="small"
            style={{ borderRadius: 14, border: '1px solid rgba(0,0,0,0.06)' }}
            styles={{ header: { borderBottom: '1px solid rgba(0,0,0,0.06)' } }}
            loading={loading}
          >
            <Descriptions column={1} size="small" labelStyle={{ width: 160, color: 'rgba(0,0,0,0.45)' }}>
              <Descriptions.Item label="Người tạo">
                {exam.createdBy?.fullName ?? '—'}
                {exam.createdBy?.email ? (
                  <Typography.Text type="secondary" style={{ marginLeft: 8 }}>
                    ({exam.createdBy.email})
                  </Typography.Text>
                ) : null}
              </Descriptions.Item>
              <Descriptions.Item label="Đơn vị được phép thi">
                {exam.examDepartments?.length ? (
                  <Space wrap size={6}>
                    {exam.examDepartments.map((x) => (
                      <Tag key={x.department.id} style={{ margin: 0, borderRadius: 8 }}>
                        {x.department.name}
                      </Tag>
                    ))}
                  </Space>
                ) : (
                  <Tag style={{ margin: 0, borderRadius: 8 }}>Tất cả</Tag>
                )}
              </Descriptions.Item>
              <Descriptions.Item label="Cửa sổ mở đề">
                {exam.availableFrom ? dayjs(exam.availableFrom).format('DD/MM/YYYY HH:mm') : '—'} →{' '}
                {exam.availableUntil ? dayjs(exam.availableUntil).format('DD/MM/YYYY HH:mm') : '—'}
              </Descriptions.Item>
              <Descriptions.Item label="Đếm nhanh">
                <Space wrap size={8}>
                  <Tag style={{ margin: 0, borderRadius: 8 }}>Lượt thi: {exam._count?.attempts ?? 0}</Tag>
                  {exam._count?.sections != null ? <Tag style={{ margin: 0, borderRadius: 8 }}>Sections: {exam._count.sections}</Tag> : null}
                  {exam._count?.examQuestions != null ? <Tag style={{ margin: 0, borderRadius: 8 }}>Câu hỏi: {exam._count.examQuestions}</Tag> : null}
                  {exam._count?.examQuestionGroups != null ? <Tag style={{ margin: 0, borderRadius: 8 }}>Nhóm: {exam._count.examQuestionGroups}</Tag> : null}
                </Space>
              </Descriptions.Item>
            </Descriptions>

            {exam.instruction ? (
              <div style={{ marginTop: 12 }}>
                <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginBottom: 4 }}>
                  Hướng dẫn
                </Typography.Text>
                <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>{exam.instruction}</Typography.Paragraph>
              </div>
            ) : null}
          </Card>
        </Space>
      )}
    </Modal>
  );
}
