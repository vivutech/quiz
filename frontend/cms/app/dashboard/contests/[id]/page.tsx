'use client';

import {
  ArrowLeftOutlined,
  DeleteOutlined,
  InboxOutlined,
  QuestionCircleOutlined,
  RocketOutlined,
  SaveOutlined,
  TeamOutlined,
  TrophyTwoTone,
} from '@ant-design/icons';
import { App, Button, Form, Modal, Space, Spin, Tag, Typography } from 'antd';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { contestStatusLabel } from '@/lib/dashboard-labels';
import { useSessionPermissions } from '@/hooks/use-session-permissions';
import {
  ContestForm,
  type ContestFormValues,
  contestToFormValues,
  formValuesToPayload,
} from '../_components/ContestForm';
import type { ContestDetail, ContestStatus } from '@/models';

const C = { amber: '#f59e0b', ink: 'rgba(0, 0, 0, 0.88)' };

function statusColor(s: ContestStatus): string {
  if (s === 'PUBLISHED') return 'green';
  if (s === 'ARCHIVED') return 'orange';
  return 'default';
}

export default function ContestEditPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const id = params?.id;
  const { message } = App.useApp();
  const [form] = Form.useForm<ContestFormValues>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [contest, setContest] = useState<ContestDetail | null>(null);

  const { hasPerms } = useSessionPermissions();
  const canUpdate = hasPerms(['contests:update']);
  const canPublish = hasPerms(['contests:publish']);
  const canDelete = hasPerms(['contests:delete']);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await apiFetch<ContestDetail>(`/contests/${id}`);
      setContest(data);
      form.setFieldsValue(contestToFormValues(data));
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không tải được cuộc thi');
    } finally {
      setLoading(false);
    }
  }, [id, form, message]);

  useEffect(() => {
    load();
  }, [load]);

  const onSave = async () => {
    try {
      const v = await form.validateFields();
      setSaving(true);
      await apiFetch(`/contests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(formValuesToPayload(v)),
      });
      message.success('Đã lưu cuộc thi');
      load();
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in (e as object)) return;
      message.error(e instanceof Error ? e.message : 'Không lưu được');
    } finally {
      setSaving(false);
    }
  };

  const onPublish = async () => {
    if (!canPublish) return;
    try {
      await apiFetch(`/contests/${id}/publish`, { method: 'POST' });
      message.success('Đã publish');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không publish được');
    }
  };

  const onArchive = async () => {
    if (!canPublish) return;
    try {
      await apiFetch(`/contests/${id}/archive`, { method: 'POST' });
      message.success('Đã lưu trữ');
      load();
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Không lưu trữ được');
    }
  };

  const onDelete = () => {
    if (!canDelete) return;
    Modal.confirm({
      title: 'Xóa cuộc thi?',
      content: 'Thao tác không thể hoàn tác.',
      okText: 'Xóa',
      okType: 'danger',
      cancelText: 'Hủy',
      onOk: async () => {
        try {
          await apiFetch(`/contests/${id}`, { method: 'DELETE' });
          message.success('Đã xóa cuộc thi');
          router.push('/dashboard/contests');
        } catch (e) {
          message.error(e instanceof Error ? e.message : 'Không xóa được');
        }
      },
    });
  };

  if (loading) {
    return (
      <div style={{ padding: 32, textAlign: 'center' }}>
        <Spin />
      </div>
    );
  }

  return (
    <div style={{ padding: 16 }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 16,
          flexWrap: 'wrap',
        }}
      >
        <Space align="center" size={12}>
          <Link href="/dashboard/contests">
            <Button icon={<ArrowLeftOutlined />} shape="circle" />
          </Link>
          <TrophyTwoTone twoToneColor={C.amber} style={{ fontSize: 22 }} />
          <Typography.Title level={4} style={{ margin: 0, color: C.ink }}>
            {contest?.title ?? 'Cuộc thi'}
          </Typography.Title>
          {contest ? (
            <Tag color={statusColor(contest.status)} style={{ margin: 0, borderRadius: 999, fontWeight: 600 }}>
              {contestStatusLabel(contest.status)}
            </Tag>
          ) : null}
        </Space>
        <Space wrap>
          <Link href={`/dashboard/contests/${id}/questions`}>
            <Button icon={<QuestionCircleOutlined />}>
              Câu hỏi ({contest?.questionCount ?? 0})
            </Button>
          </Link>
          {contest?.allowPreRegister ? (
            <Link href={`/dashboard/contests/${id}/registrations`}>
              <Button icon={<TeamOutlined />}>Ghi danh</Button>
            </Link>
          ) : null}
          {canPublish && contest?.status === 'DRAFT' ? (
            <Button icon={<RocketOutlined />} onClick={onPublish} type="primary" ghost>
              Publish
            </Button>
          ) : null}
          {canPublish && contest?.status === 'PUBLISHED' ? (
            <Button icon={<InboxOutlined />} onClick={onArchive}>
              Lưu trữ
            </Button>
          ) : null}
          {canDelete && contest?.status !== 'PUBLISHED' ? (
            <Button icon={<DeleteOutlined />} onClick={onDelete} danger>
              Xóa
            </Button>
          ) : null}
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={saving}
            disabled={!canUpdate}
            onClick={onSave}
            style={{
              borderRadius: 10,
              fontWeight: 700,
              background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
              border: 'none',
            }}
          >
            Lưu thay đổi
          </Button>
        </Space>
      </div>

      <ContestForm form={form} disabled={!canUpdate} />
    </div>
  );
}
