'use client';

import {
  CalendarTwoTone,
  ClockCircleOutlined,
  FileTextTwoTone,
  FormOutlined,
  NumberOutlined,
  TeamOutlined,
  TrophyTwoTone,
} from '@ant-design/icons';
import {
  Card,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Switch,
  Typography,
} from 'antd';
import type { FormInstance } from 'antd';
import dayjs from 'dayjs';
import type { Dayjs } from 'dayjs';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import {
  CONTEST_PICK_MODE_VI,
  CONTEST_RANK_CRITERIA_VI,
} from '@/lib/dashboard-labels';
import type {
  ContestDetail,
  ContestDisplayMode,
  ContestPickMode,
  ContestRankCriteria,
  Dept,
} from '@/models';

const C = {
  amber: '#f59e0b',
  primary: '#1d8fcf',
  ink: 'rgba(0, 0, 0, 0.88)',
};

export type ContestFormValues = {
  title: string;
  code?: string | null;
  shortDesc?: string | null;
  description?: string | null;
  bannerUrl?: string | null;
  range: [Dayjs, Dayjs];
  minLevel?: number | null;
  maxLevel?: number | null;
  departmentIds?: string[];
  maxAttemptsPerUser?: number | null;
  timeLimitMins?: number | null;
  displayMode: ContestDisplayMode;
  pickMode: ContestPickMode;
  leaderboardEnabled: boolean;
  rankCriteria: ContestRankCriteria;
  topN?: number;
  announceAfterEnd: boolean;
  showOnHome: boolean;
  showCountdown: boolean;
  featured: boolean;
  allowPreRegister: boolean;
  showRegistrants: boolean;
  registerDeadline?: Dayjs | null;
};

/** Chuyển ContestDetail từ API → form values. */
export function contestToFormValues(c: ContestDetail): ContestFormValues {
  return {
    title: c.title,
    code: c.code ?? undefined,
    shortDesc: c.shortDesc ?? undefined,
    description: c.description ?? undefined,
    bannerUrl: c.bannerUrl ?? undefined,
    range: [dayjs(c.startAt), dayjs(c.endAt)],
    minLevel: c.minLevel ?? undefined,
    maxLevel: c.maxLevel ?? undefined,
    departmentIds: c.departmentIds ?? [],
    maxAttemptsPerUser: c.maxAttemptsPerUser ?? undefined,
    timeLimitMins: c.timeLimitMins ?? undefined,
    displayMode: c.displayMode,
    pickMode: c.pickMode,
    leaderboardEnabled: c.leaderboardEnabled,
    rankCriteria: c.rankCriteria,
    topN: c.topN,
    announceAfterEnd: c.announceAfterEnd,
    showOnHome: c.showOnHome,
    showCountdown: c.showCountdown,
    featured: c.featured,
    allowPreRegister: c.allowPreRegister,
    showRegistrants: c.showRegistrants,
    registerDeadline: c.registerDeadline ? dayjs(c.registerDeadline) : null,
  };
}

/** Payload JSON gửi lên POST/PATCH /contests. */
export function formValuesToPayload(v: ContestFormValues) {
  const [start, end] = v.range ?? [];
  return {
    title: v.title?.trim(),
    code: v.code?.trim() || null,
    shortDesc: v.shortDesc?.trim() || null,
    description: v.description?.trim() || null,
    bannerUrl: v.bannerUrl?.trim() || null,
    startAt: start?.toISOString(),
    endAt: end?.toISOString(),
    minLevel: v.minLevel ?? null,
    maxLevel: v.maxLevel ?? null,
    departmentIds: v.departmentIds ?? [],
    maxAttemptsPerUser: v.maxAttemptsPerUser ?? null,
    timeLimitMins: v.timeLimitMins ?? null,
    displayMode: v.displayMode,
    pickMode: v.pickMode,
    leaderboardEnabled: v.leaderboardEnabled,
    rankCriteria: v.rankCriteria,
    topN: v.topN ?? 10,
    announceAfterEnd: v.announceAfterEnd,
    showOnHome: v.showOnHome,
    showCountdown: v.showCountdown,
    featured: v.featured,
    allowPreRegister: v.allowPreRegister,
    showRegistrants: v.showRegistrants,
    registerDeadline: v.registerDeadline ? v.registerDeadline.toISOString() : null,
  };
}

export function ContestForm({
  form,
  initialValues,
  disabled,
}: {
  form: FormInstance<ContestFormValues>;
  initialValues?: Partial<ContestFormValues>;
  disabled?: boolean;
}) {
  const [departments, setDepartments] = useState<Dept[]>([]);

  useEffect(() => {
    apiFetch<Dept[]>('/departments')
      .then(setDepartments)
      .catch(() => setDepartments([]));
  }, []);

  return (
    <Form<ContestFormValues>
      form={form}
      layout="vertical"
      requiredMark="optional"
      size="large"
      disabled={disabled}
      initialValues={{
        pickMode: 'FIXED',
        displayMode: 'ONE_BY_ONE',
        leaderboardEnabled: true,
        rankCriteria: 'SCORE',
        topN: 10,
        announceAfterEnd: false,
        showOnHome: true,
        showCountdown: true,
        featured: false,
        allowPreRegister: false,
        showRegistrants: false,
        registerDeadline: null,
        departmentIds: [],
        ...initialValues,
      }}
    >
      <Row gutter={[16, 16]}>
        {/* ─── Thông tin + cấu hình bài thi ──────────────── */}
        <Col xs={24} md={14}>
          <Card
            size="small"
            variant="borderless"
            style={{
              borderRadius: 16,
              background:
                'linear-gradient(180deg, rgba(245,158,11,0.06), rgba(255,255,255,1))',
              border: '1px solid rgba(245,158,11,0.10)',
            }}
            styles={{ body: { padding: 14 } }}
          >
            <Typography.Text style={{ fontWeight: 800, color: C.ink }}>
              Thông tin cuộc thi
            </Typography.Text>
            <Divider style={{ margin: '10px 0 14px' }} />

            <Form.Item
              name="title"
              label={
                <Space size={8}>
                  <TrophyTwoTone twoToneColor={C.amber} />
                  Tiêu đề
                </Space>
              }
              rules={[{ required: true, message: 'Nhập tiêu đề' }]}
            >
              <Input
                placeholder="Ví dụ: Giải lập trình nội bộ Q4/2026"
                style={{ borderRadius: 12 }}
              />
            </Form.Item>

            <Row gutter={[12, 0]}>
              <Col xs={24} sm={10}>
                <Form.Item
                  name="code"
                  label={
                    <Space size={8}>
                      <FormOutlined style={{ color: C.primary }} />
                      Mã cuộc thi
                    </Space>
                  }
                >
                  <Input placeholder="VD: CONTEST-2026Q4" style={{ borderRadius: 12 }} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={14}>
                <Form.Item
                  name="shortDesc"
                  label={
                    <Space size={8}>
                      <FileTextTwoTone twoToneColor={C.primary} />
                      Mô tả ngắn
                    </Space>
                  }
                >
                  <Input placeholder="1-2 dòng giới thiệu" style={{ borderRadius: 12 }} />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              name="description"
              label={
                <Space size={8}>
                  <FileTextTwoTone twoToneColor={C.primary} />
                  Mô tả chi tiết
                </Space>
              }
            >
              <Input.TextArea
                rows={3}
                placeholder="Thể lệ, giải thưởng, lưu ý..."
                style={{ borderRadius: 12 }}
              />
            </Form.Item>

            <Form.Item
              name="range"
              label={
                <Space size={8}>
                  <CalendarTwoTone twoToneColor={C.amber} />
                  Thời gian tổ chức
                </Space>
              }
              rules={[{ required: true, message: 'Chọn khoảng thời gian' }]}
            >
              <DatePicker.RangePicker
                showTime
                style={{ width: '100%', borderRadius: 12 }}
                format="DD/MM/YYYY HH:mm"
              />
            </Form.Item>

            <Divider style={{ margin: '10px 0 14px' }} />
            <Typography.Text style={{ fontWeight: 800, color: C.ink }}>
              Cấu hình bài thi
            </Typography.Text>
            <Divider style={{ margin: '10px 0 14px' }} />

            <Row gutter={[12, 0]}>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="timeLimitMins"
                  label={
                    <Space size={8}>
                      <ClockCircleOutlined style={{ color: C.primary }} />
                      Thời gian làm bài (phút)
                    </Space>
                  }
                  extra="Bỏ trống = không giới hạn"
                >
                  <InputNumber
                    min={1}
                    max={600}
                    placeholder="Không giới hạn"
                    style={{ width: '100%', borderRadius: 12 }}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="displayMode"
                  label="Hiển thị câu hỏi"
                >
                  <Select
                    style={{ borderRadius: 12 }}
                    options={[
                      { value: 'ONE_BY_ONE', label: 'Từng câu' },
                      { value: 'ALL_IN_ONE', label: 'Tất cả trên 1 trang' },
                    ]}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Typography.Paragraph
              type="secondary"
              style={{ margin: 0, fontSize: 12 }}
            >
              💡 Quản lý câu hỏi tại tab <b>Câu hỏi</b> sau khi lưu cuộc thi.
            </Typography.Paragraph>
          </Card>
        </Col>

        {/* ─── Tiêu chí & hiển thị ──────────────────────── */}
        <Col xs={24} md={10}>
          <Card
            size="small"
            variant="borderless"
            style={{
              borderRadius: 16,
              background:
                'linear-gradient(180deg, rgba(29,143,207,0.05), rgba(255,255,255,1))',
              border: '1px solid rgba(29,143,207,0.10)',
            }}
            styles={{ body: { padding: 14 } }}
          >
            <Typography.Text style={{ fontWeight: 800, color: C.ink }}>
              Tiêu chí tham gia
            </Typography.Text>
            <Divider style={{ margin: '10px 0 14px' }} />

            <Form.Item
              name="departmentIds"
              label={
                <Space size={8}>
                  <TeamOutlined style={{ color: C.primary }} />
                  Đơn vị
                </Space>
              }
              extra="Không chọn = mọi đơn vị."
            >
              <Select
                mode="multiple"
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="Tất cả đơn vị"
                options={departments.map((d) => ({ value: d.id, label: d.name }))}
                style={{ borderRadius: 12 }}
              />
            </Form.Item>

            <Row gutter={[12, 0]}>
              <Col span={12}>
                <Form.Item
                  name="minLevel"
                  label={
                    <Space size={8}>
                      <NumberOutlined style={{ color: C.primary }} />
                      Level tối thiểu
                    </Space>
                  }
                >
                  <InputNumber
                    min={0}
                    placeholder="Không giới hạn"
                    style={{ width: '100%', borderRadius: 12 }}
                  />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="maxLevel"
                  label={
                    <Space size={8}>
                      <NumberOutlined style={{ color: C.primary }} />
                      Level tối đa
                    </Space>
                  }
                >
                  <InputNumber
                    min={0}
                    placeholder="Không giới hạn"
                    style={{ width: '100%', borderRadius: 12 }}
                  />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              name="maxAttemptsPerUser"
              label={
                <Space size={8}>
                  <NumberOutlined style={{ color: C.primary }} />
                  Số lượt thi tối đa / user
                </Space>
              }
            >
              <InputNumber
                min={1}
                placeholder="Không giới hạn"
                style={{ width: '100%', borderRadius: 12 }}
              />
            </Form.Item>

            <Divider style={{ margin: '10px 0 14px' }} />
            <Typography.Text style={{ fontWeight: 800, color: C.ink }}>
              Xếp hạng & hiển thị
            </Typography.Text>
            <Divider style={{ margin: '10px 0 14px' }} />

            <Form.Item name="pickMode" label="Chế độ chọn câu hỏi">
              <Select
                options={Object.entries(CONTEST_PICK_MODE_VI).map(([value, label]) => ({
                  value,
                  label,
                }))}
                style={{ borderRadius: 12 }}
              />
            </Form.Item>

            <Row gutter={[12, 0]}>
              <Col span={14}>
                <Form.Item name="rankCriteria" label="Tiêu chí xếp hạng">
                  <Select
                    options={Object.entries(CONTEST_RANK_CRITERIA_VI).map(([value, label]) => ({
                      value,
                      label,
                    }))}
                    style={{ borderRadius: 12 }}
                  />
                </Form.Item>
              </Col>
              <Col span={10}>
                <Form.Item name="topN" label="Top N">
                  <InputNumber min={1} max={1000} style={{ width: '100%', borderRadius: 12 }} />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={[12, 4]}>
              <Col span={12}>
                <Form.Item name="leaderboardEnabled" label="Bật BXH" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="announceAfterEnd"
                  label="Ẩn BXH đến khi kết thúc"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="showOnHome" label="Hiển thị trang chủ" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="showCountdown" label="Đếm ngược" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="featured" label="Nổi bật" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
            </Row>

            <Divider style={{ margin: '10px 0 14px' }} />
            <Typography.Text style={{ fontWeight: 800, color: C.ink }}>
              Ghi danh trước
            </Typography.Text>
            <Typography.Paragraph type="secondary" style={{ margin: '4px 0 12px', fontSize: 12 }}>
              Cho phép học viên đăng ký trước khi cuộc thi bắt đầu và nhận nhắc giờ.
            </Typography.Paragraph>

            <Row gutter={[12, 4]}>
              <Col span={12}>
                <Form.Item
                  name="allowPreRegister"
                  label="Mở ghi danh trước"
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="showRegistrants"
                  label="Công khai danh sách"
                  valuePropName="checked"
                  tooltip="Học viên khác có thể xem danh sách người đã ghi danh."
                >
                  <Switch />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              name="registerDeadline"
              label="Hạn chót ghi danh"
              extra="Bỏ trống = nhận đến thời điểm bắt đầu."
            >
              <DatePicker
                showTime
                style={{ width: '100%', borderRadius: 12 }}
                format="DD/MM/YYYY HH:mm"
              />
            </Form.Item>
          </Card>
        </Col>
      </Row>
    </Form>
  );
}
