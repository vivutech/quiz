'use client';

import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  CustomerServiceOutlined,
  MessageOutlined,
  SendOutlined,
} from '@ant-design/icons';
import {
  App,
  Badge,
  Button,
  Card,
  Col,
  Empty,
  Form,
  Grid,
  Input,
  Row,
  Select,
  Space,
  Spin,
  Tag,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type FeedbackItem = {
  id: string;
  type: string;
  subject: string | null;
  content: string;
  status: 'PENDING' | 'REPLIED' | 'RESOLVED';
  reply: string | null;
  repliedAt: string | null;
  createdAt: string;
  repliedBy?: { id: string; fullName: string; email: string } | null;
};

const TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: 'general', label: 'Chung' },
  { value: 'bug',     label: 'Báo lỗi' },
  { value: 'feature', label: 'Đề xuất tính năng' },
  { value: 'content', label: 'Nội dung đề / câu hỏi' },
  { value: 'other',   label: 'Khác' },
];

function typeLabel(t: string): string {
  return TYPE_OPTIONS.find(o => o.value === t)?.label ?? t;
}

function fmtDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

function statusTag(status: FeedbackItem['status']) {
  if (status === 'RESOLVED') return <Tag color="success" icon={<CheckCircleOutlined />}>Đã xử lý</Tag>;
  if (status === 'REPLIED')  return <Tag color="processing" icon={<MessageOutlined />}>Đã trả lời</Tag>;
  return <Tag color="warning" icon={<ClockCircleOutlined />}>Đang chờ</Tag>;
}

export default function SupportPage() {
  const { message } = App.useApp();
  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  const [form] = Form.useForm<{ type: string; subject: string; content: string }>();

  const [items, setItems] = useState<FeedbackItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<FeedbackItem[]>('/feedbacks/me');
      setItems(Array.isArray(data) ? data : []);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được danh sách phản hồi');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    load();
  }, [load]);

  const onSubmit = async (values: { type: string; subject?: string; content: string }) => {
    const content = (values.content || '').trim();
    if (!content) {
      message.warning('Vui lòng nhập nội dung phản hồi');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/feedbacks', {
        method: 'POST',
        body: JSON.stringify({
          type: values.type || 'general',
          subject: values.subject?.trim() || undefined,
          content,
        }),
      });
      message.success('Đã gửi phản hồi. Cảm ơn bạn!');
      form.resetFields();
      form.setFieldsValue({ type: 'general' });
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Gửi phản hồi thất bại');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = items.filter(i => i.status === 'PENDING').length;

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: isMobile ? '12px 8px' : '20px 12px' }}>
      <div
        style={{
          borderRadius: 16,
          padding: isMobile ? '18px 16px' : '22px 24px',
          background: 'linear-gradient(135deg, #eaf4fb 0%, #ffffff 65%)',
          border: '1px solid #e6f1fa',
          marginBottom: 16,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: 12,
            background: '#d6ecfb',
            color: '#1d8fcf',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 22,
          }}
        >
          <CustomerServiceOutlined />
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Hỗ trợ &amp; phản hồi
          </Typography.Title>
          <Typography.Text type="secondary">
            Gửi góp ý, báo lỗi hoặc đề xuất tới quản trị viên. Chúng tôi sẽ phản hồi sớm nhất có thể.
          </Typography.Text>
        </div>
        <Space>
          <Badge count={pendingCount} overflowCount={99}>
            <Tag style={{ padding: '4px 10px', fontSize: 13 }}>Phản hồi của bạn</Tag>
          </Badge>
        </Space>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={10}>
          <Card
            title={<span><SendOutlined /> Gửi phản hồi mới</span>}
            styles={{ body: { padding: isMobile ? 14 : 18 } }}
            style={{ borderRadius: 14 }}
          >
            <Form
              form={form}
              layout="vertical"
              initialValues={{ type: 'general' }}
              onFinish={onSubmit}
              requiredMark={false}
            >
              <Form.Item name="type" label="Loại phản hồi">
                <Select options={TYPE_OPTIONS} />
              </Form.Item>
              <Form.Item name="subject" label="Tiêu đề (tuỳ chọn)">
                <Input maxLength={255} placeholder="VD: Đề IT-01 thiếu đáp án câu 3" showCount />
              </Form.Item>
              <Form.Item
                name="content"
                label="Nội dung chi tiết"
                rules={[{ required: true, message: 'Vui lòng nhập nội dung' }]}
              >
                <Input.TextArea
                  rows={5}
                  maxLength={2000}
                  showCount
                  placeholder="Mô tả vấn đề bạn gặp phải hoặc góp ý giúp hệ thống tốt hơn…"
                />
              </Form.Item>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button type="primary" htmlType="submit" icon={<SendOutlined />} loading={submitting}>
                  Gửi phản hồi
                </Button>
              </div>
            </Form>
          </Card>
        </Col>

        <Col xs={24} lg={14}>
          <Card
            title={<span><MessageOutlined /> Lịch sử phản hồi</span>}
            styles={{ body: { padding: isMobile ? 10 : 14 } }}
            style={{ borderRadius: 14 }}
          >
            {loading ? (
              <div style={{ padding: 28, textAlign: 'center' }}>
                <Spin />
              </div>
            ) : items.length === 0 ? (
              <Empty
                description={<span>Bạn chưa gửi phản hồi nào</span>}
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            ) : (
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                {items.map((it) => (
                  <div
                    key={it.id}
                    style={{
                      border: '1px solid #eef1f4',
                      borderRadius: 12,
                      padding: 12,
                      background: '#fcfdff',
                    }}
                  >
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
                      {statusTag(it.status)}
                      <Tag color="blue" style={{ marginInlineEnd: 0 }}>{typeLabel(it.type)}</Tag>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        {fmtDateTime(it.createdAt)}
                      </Typography.Text>
                    </div>

                    {it.subject ? (
                      <Typography.Text strong style={{ display: 'block', marginBottom: 2 }}>
                        {it.subject}
                      </Typography.Text>
                    ) : null}

                    <Typography.Paragraph
                      style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}
                      ellipsis={{ rows: 4, expandable: true, symbol: 'Xem thêm' }}
                    >
                      {it.content}
                    </Typography.Paragraph>

                    {it.reply ? (
                      <div
                        style={{
                          marginTop: 10,
                          padding: 10,
                          borderRadius: 10,
                          background: '#eef7ff',
                          border: '1px solid #d6ecfb',
                        }}
                      >
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                          <MessageOutlined style={{ color: '#1d8fcf' }} />
                          <Typography.Text strong style={{ color: '#14517a', fontSize: 13 }}>
                            Quản trị viên{it.repliedBy?.fullName ? ` – ${it.repliedBy.fullName}` : ''} trả lời
                          </Typography.Text>
                          {it.repliedAt ? (
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              {fmtDateTime(it.repliedAt)}
                            </Typography.Text>
                          ) : null}
                        </div>
                        <Typography.Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-wrap' }}>
                          {it.reply}
                        </Typography.Paragraph>
                      </div>
                    ) : it.status === 'PENDING' ? (
                      <Typography.Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 8 }}>
                        Đang chờ quản trị viên trả lời…
                      </Typography.Text>
                    ) : null}
                  </div>
                ))}
              </Space>
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
}
