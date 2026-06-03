'use client';

/**
 * /dashboard/settings/landing — Cấu hình nội dung TRANG CHỦ công khai.
 *
 * Lưu dạng KV category "landing" (PATCH /settings/landing): hero, features[],
 * plans[], sections{}. Trang chủ website đọc qua /api/public/landing.
 */

import { App, Button, Card, Divider, Form, Input, Select, Space, Switch, Typography } from 'antd';
import { MinusCircleOutlined, PlusOutlined, SaveOutlined } from '@ant-design/icons';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

const { TextArea } = Input;

interface LandingConfig {
  hero?: Record<string, string>;
  features?: { icon?: string; title?: string; desc?: string }[];
  howItWorks?: { title?: string; desc?: string }[];
  testimonials?: { name?: string; role?: string; quote?: string }[];
  faq?: { q?: string; a?: string }[];
  plans?: { name?: string; price?: string; period?: string; highlighted?: boolean; features?: string[]; ctaLabel?: string; ctaHref?: string }[];
  sections?: Record<string, boolean>;
}

export default function LandingSettingsPage() {
  const { message } = App.useApp();
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const cfg = await apiFetch<LandingConfig>('/settings/landing');
      form.setFieldsValue({
        hero: cfg.hero ?? {},
        sections: { stats: true, sampleQuestion: true, features: true, howItWorks: true, testimonials: true, plans: true, faq: true, ...(cfg.sections ?? {}) },
        features: cfg.features ?? [],
        howItWorks: cfg.howItWorks ?? [],
        testimonials: cfg.testimonials ?? [],
        faq: cfg.faq ?? [],
        // plans.features: array → textarea (mỗi dòng 1 mục)
        plans: (cfg.plans ?? []).map((p) => ({ ...p, featuresText: (p.features ?? []).join('\n') })),
      });
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lỗi tải cấu hình');
    } finally {
      setLoading(false);
    }
  }, [form, message]);

  useEffect(() => { void load(); }, [load]);

  const onSave = async () => {
    const v = await form.validateFields();
    setSaving(true);
    try {
      const payload = {
        hero: v.hero ?? {},
        sections: v.sections ?? {},
        features: v.features ?? [],
        howItWorks: v.howItWorks ?? [],
        testimonials: v.testimonials ?? [],
        faq: v.faq ?? [],
        plans: (v.plans ?? []).map((p: Record<string, unknown>) => ({
          name: p.name, price: p.price, period: p.period, highlighted: !!p.highlighted,
          ctaLabel: p.ctaLabel, ctaHref: p.ctaHref,
          features: String(p.featuresText ?? '').split('\n').map((s) => s.trim()).filter(Boolean),
        })),
      };
      await apiFetch('/settings/landing', { method: 'PATCH', body: JSON.stringify(payload) });
      message.success('Đã lưu nội dung trang chủ');
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Form form={form} layout="vertical" disabled={!canWrite || loading}>
      <Card style={{ marginBottom: 16 }}>
        <Typography.Title level={4} style={{ margin: 0 }}>Trang chủ (Landing)</Typography.Title>
        <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 13 }}>
          Nội dung hiển thị ở trang chủ công khai (khi khách chưa đăng nhập).
        </Typography.Paragraph>
      </Card>

      <Card title="Khối Hero (đầu trang)" style={{ marginBottom: 16 }}>
        <Form.Item name={['hero', 'eyebrow']} label="Nhãn nhỏ (eyebrow)"><Input placeholder="Nền tảng ôn luyện & thi trực tuyến" /></Form.Item>
        <Form.Item name={['hero', 'title']} label="Tiêu đề chính"><Input placeholder="Luyện thi thông minh hơn với sQUIZ" /></Form.Item>
        <Form.Item name={['hero', 'subtitle']} label="Mô tả"><TextArea rows={2} /></Form.Item>
        <Space wrap>
          <Form.Item name={['hero', 'primaryCtaLabel']} label="Nút chính — nhãn"><Input placeholder="Bắt đầu miễn phí" /></Form.Item>
          <Form.Item name={['hero', 'primaryCtaHref']} label="Nút chính — link"><Input placeholder="/login" /></Form.Item>
          <Form.Item name={['hero', 'secondaryCtaLabel']} label="Nút phụ — nhãn"><Input placeholder="Thử sức ngay" /></Form.Item>
          <Form.Item name={['hero', 'secondaryCtaHref']} label="Nút phụ — link"><Input placeholder="#thu-suc" /></Form.Item>
        </Space>
      </Card>

      <Card title="Hiển thị các khối" style={{ marginBottom: 16 }}>
        <Space size={28} wrap>
          <Form.Item name={['sections', 'stats']} label="Thống kê" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['sections', 'sampleQuestion']} label="Câu hỏi thử sức" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['sections', 'features']} label="Tính năng" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['sections', 'howItWorks']} label="Cách hoạt động" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['sections', 'testimonials']} label="Đánh giá" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['sections', 'plans']} label="Bảng giá" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['sections', 'faq']} label="FAQ" valuePropName="checked"><Switch /></Form.Item>
        </Space>
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>Dải thống kê lấy số liệu tự động từ hệ thống (môn/đề/câu/lượt/học viên).</Typography.Text>
      </Card>

      <Card title="Tính năng nổi bật" style={{ marginBottom: 16 }}>
        <Form.List name="features">
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => (
                <Space key={field.key} align="baseline" style={{ display: 'flex', marginBottom: 8 }} wrap>
                  <Form.Item name={[field.name, 'icon']} style={{ width: 130, marginBottom: 0 }}>
                    <Select placeholder="Icon" options={[
                      { value: 'book', label: 'Sách' }, { value: 'clock', label: 'Đồng hồ' },
                      { value: 'robot', label: 'Robot/AI' }, { value: 'chart', label: 'Biểu đồ' },
                    ]} />
                  </Form.Item>
                  <Form.Item name={[field.name, 'title']} style={{ width: 220, marginBottom: 0 }}><Input placeholder="Tiêu đề" /></Form.Item>
                  <Form.Item name={[field.name, 'desc']} style={{ width: 380, marginBottom: 0 }}><Input placeholder="Mô tả ngắn" /></Form.Item>
                  <MinusCircleOutlined onClick={() => remove(field.name)} />
                </Space>
              ))}
              <Button type="dashed" onClick={() => add({ icon: 'book' })} icon={<PlusOutlined />}>Thêm tính năng</Button>
            </>
          )}
        </Form.List>
      </Card>

      <Card title="Cách hoạt động (3 bước)" style={{ marginBottom: 16 }}>
        <Form.List name="howItWorks">
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => (
                <Space key={field.key} align="baseline" style={{ display: 'flex', marginBottom: 8 }} wrap>
                  <Form.Item name={[field.name, 'title']} style={{ width: 220, marginBottom: 0 }}><Input placeholder="Tên bước" /></Form.Item>
                  <Form.Item name={[field.name, 'desc']} style={{ width: 440, marginBottom: 0 }}><Input placeholder="Mô tả bước" /></Form.Item>
                  <MinusCircleOutlined onClick={() => remove(field.name)} />
                </Space>
              ))}
              <Button type="dashed" onClick={() => add({})} icon={<PlusOutlined />}>Thêm bước</Button>
            </>
          )}
        </Form.List>
      </Card>

      <Card title="Đánh giá học viên (Testimonials)" style={{ marginBottom: 16 }}>
        <Form.List name="testimonials">
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => (
                <Space key={field.key} align="baseline" style={{ display: 'flex', marginBottom: 8 }} wrap>
                  <Form.Item name={[field.name, 'name']} style={{ width: 160, marginBottom: 0 }}><Input placeholder="Họ tên" /></Form.Item>
                  <Form.Item name={[field.name, 'role']} style={{ width: 200, marginBottom: 0 }}><Input placeholder="Vai trò/Khoá học" /></Form.Item>
                  <Form.Item name={[field.name, 'quote']} style={{ width: 420, marginBottom: 0 }}><Input placeholder="Câu nhận xét" /></Form.Item>
                  <MinusCircleOutlined onClick={() => remove(field.name)} />
                </Space>
              ))}
              <Button type="dashed" onClick={() => add({})} icon={<PlusOutlined />}>Thêm đánh giá</Button>
            </>
          )}
        </Form.List>
      </Card>

      <Card title="Câu hỏi thường gặp (FAQ)" style={{ marginBottom: 16 }}>
        <Form.List name="faq">
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => (
                <Space key={field.key} align="baseline" style={{ display: 'flex', marginBottom: 8 }} wrap>
                  <Form.Item name={[field.name, 'q']} style={{ width: 300, marginBottom: 0 }}><Input placeholder="Câu hỏi" /></Form.Item>
                  <Form.Item name={[field.name, 'a']} style={{ width: 460, marginBottom: 0 }}><TextArea autoSize={{ minRows: 1, maxRows: 4 }} placeholder="Câu trả lời" /></Form.Item>
                  <MinusCircleOutlined onClick={() => remove(field.name)} />
                </Space>
              ))}
              <Button type="dashed" onClick={() => add({})} icon={<PlusOutlined />}>Thêm câu hỏi</Button>
            </>
          )}
        </Form.List>
      </Card>

      <Card title="Gói thành viên (Bảng giá)" style={{ marginBottom: 16 }}>
        <Form.List name="plans">
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => (
                <Card key={field.key} size="small" style={{ marginBottom: 12 }}
                  title={<Space><Form.Item name={[field.name, 'highlighted']} valuePropName="checked" noStyle><Switch size="small" /></Form.Item><span style={{ fontSize: 13 }}>Gói nổi bật</span></Space>}
                  extra={<MinusCircleOutlined onClick={() => remove(field.name)} />}>
                  <Space wrap>
                    <Form.Item name={[field.name, 'name']} label="Tên gói" style={{ marginBottom: 8 }}><Input placeholder="Pro" /></Form.Item>
                    <Form.Item name={[field.name, 'price']} label="Giá" style={{ marginBottom: 8 }}><Input placeholder="99.000đ" /></Form.Item>
                    <Form.Item name={[field.name, 'period']} label="Chu kỳ" style={{ marginBottom: 8 }}><Input placeholder="/tháng" /></Form.Item>
                    <Form.Item name={[field.name, 'ctaLabel']} label="Nhãn nút" style={{ marginBottom: 8 }}><Input placeholder="Chọn gói" /></Form.Item>
                    <Form.Item name={[field.name, 'ctaHref']} label="Link nút" style={{ marginBottom: 8 }}><Input placeholder="/login" /></Form.Item>
                  </Space>
                  <Form.Item name={[field.name, 'featuresText']} label="Tính năng (mỗi dòng 1 mục)" style={{ marginBottom: 0 }}>
                    <TextArea rows={4} placeholder={'Toàn bộ ngân hàng câu hỏi\nThi thử không giới hạn\nAI chấm tự luận'} />
                  </Form.Item>
                </Card>
              ))}
              <Button type="dashed" onClick={() => add({ highlighted: false })} icon={<PlusOutlined />}>Thêm gói</Button>
            </>
          )}
        </Form.List>
      </Card>

      <Divider />
      <Button type="primary" icon={<SaveOutlined />} loading={saving} disabled={!canWrite} onClick={onSave}>
        Lưu nội dung trang chủ
      </Button>
    </Form>
  );
}
