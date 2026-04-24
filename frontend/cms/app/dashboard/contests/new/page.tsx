'use client';

import { ArrowLeftOutlined, PlusOutlined, TrophyTwoTone } from '@ant-design/icons';
import { App, Button, Form, Space, Typography } from 'antd';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import {
  ContestForm,
  type ContestFormValues,
  formValuesToPayload,
} from '../_components/ContestForm';

const C = { amber: '#f59e0b', ink: 'rgba(0, 0, 0, 0.88)' };

export default function NewContestPage() {
  const router = useRouter();
  const { message } = App.useApp();
  const [form] = Form.useForm<ContestFormValues>();
  const [submitting, setSubmitting] = useState(false);
  const { hasPerms } = useSessionPermissions();
  const canCreate = hasPerms(['contests:create']);

  const onSubmit = async () => {
    try {
      const v = await form.validateFields();
      setSubmitting(true);
      const payload = formValuesToPayload(v);
      const created = await apiFetch<{ id: string }>('/contests', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      message.success('Đã tạo cuộc thi');
      router.push(`/dashboard/contests/${created.id}`);
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Không tạo được cuộc thi');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ padding: 16 }}>
      <Space align="center" size={12} style={{ marginBottom: 16 }}>
        <Link href="/dashboard/contests">
          <Button icon={<ArrowLeftOutlined />} shape="circle" />
        </Link>
        <TrophyTwoTone twoToneColor={C.amber} style={{ fontSize: 22 }} />
        <Typography.Title level={4} style={{ margin: 0, color: C.ink }}>
          Tạo cuộc thi mới
        </Typography.Title>
      </Space>

      <ContestForm form={form} disabled={!canCreate} />

      <div style={{ marginTop: 20, display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <Button onClick={() => router.push('/dashboard/contests')} style={{ borderRadius: 10 }}>
          Hủy
        </Button>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          loading={submitting}
          onClick={onSubmit}
          disabled={!canCreate}
          style={{
            borderRadius: 10,
            fontWeight: 700,
            minWidth: 160,
            background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
            border: 'none',
            boxShadow: '0 8px 22px rgba(245,158,11,0.28)',
          }}
        >
          Tạo cuộc thi
        </Button>
      </div>
    </div>
  );
}
