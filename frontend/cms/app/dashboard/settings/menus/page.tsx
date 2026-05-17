'use client';

import {
  DeleteOutlined,
  EditOutlined,
  LinkOutlined,
  MenuOutlined,
  PlusOutlined,
  DownOutlined,
  RightOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
} from '@ant-design/icons';
import {
  App,
  Badge,
  Button,
  Card,
  Col,
  Divider,
  Drawer,
  Form,
  Input,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { useCallback, useEffect, useState } from 'react';
import { DashboardListShell } from '@/components/DashboardListShell';
import { apiFetch } from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

const { Text, Paragraph } = Typography;

/* ─────────────── Types ─────────────────────────────────────────────────── */

type NavItem = {
  id: string;
  label: string;
  href: string;
  iconKey?: string | null;
  target: string;
  orderIndex: number;
  isActive: boolean;
  visibility: string;
  children: NavItem[];
};

type NavMenu = {
  id: string;
  code: string;
  label: string;
  isActive: boolean;
  items: NavItem[];
};

type ItemFormValues = {
  label: string;
  href: string;
  iconKey?: string;
  target: string;
  visibility: string;
  isActive: boolean;
  parentId?: string | null;
};

const VISIBILITY_OPTIONS = [
  { value: 'ALL', label: 'Tất cả người dùng' },
  { value: 'GUEST', label: 'Khách (chưa đăng nhập)' },
  { value: 'AUTH', label: 'Đã đăng nhập' },
  { value: 'ROLE:ADMIN', label: 'Admin only' },
];

const TARGET_OPTIONS = [
  { value: '_self', label: 'Cùng tab (_self)' },
  { value: '_blank', label: 'Tab mới (_blank)' },
];

/* ─────────────── NavItem row ───────────────────────────────────────────── */

function ItemRow({
  item,
  depth,
  onEdit,
  onDelete,
  onToggleActive,
  canWrite,
}: {
  item: NavItem;
  depth: number;
  onEdit: (item: NavItem, parentId?: string | null) => void;
  onDelete: (item: NavItem) => void;
  onToggleActive: (item: NavItem) => void;
  canWrite: boolean;
}) {
  const [open, setOpen] = useState(true);
  const hasChildren = item.children && item.children.length > 0;

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 12px',
          marginLeft: depth * 24,
          background: depth === 0 ? '#f8fafc' : '#fff',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          marginBottom: 4,
          opacity: item.isActive ? 1 : 0.55,
        }}
      >
        {/* Expand/collapse for children */}
        {hasChildren ? (
          <Button
            type="text"
            size="small"
            icon={open ? <DownOutlined /> : <RightOutlined />}
            onClick={() => setOpen((v) => !v)}
            style={{ width: 20, height: 20, padding: 0, flexShrink: 0 }}
          />
        ) : (
          <div style={{ width: 20, flexShrink: 0 }} />
        )}

        {/* Drag handle hint */}
        <MenuOutlined style={{ color: '#cbd5e1', fontSize: 12, flexShrink: 0 }} />

        {/* Label + href */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <Text strong style={{ fontSize: 13, display: 'block' }}>
            {item.label}
          </Text>
          <Text type="secondary" style={{ fontSize: 11, fontFamily: 'monospace' }}>
            <LinkOutlined style={{ marginRight: 3 }} />
            {item.href}
            {item.target === '_blank' && (
              <Text type="secondary" style={{ fontSize: 10, marginLeft: 4 }}>
                ↗
              </Text>
            )}
          </Text>
        </div>

        {/* Visibility badge */}
        {item.visibility !== 'ALL' && (
          <Tag color="purple" style={{ fontSize: 10 }}>
            {item.visibility}
          </Tag>
        )}

        {/* Actions */}
        <Space size={4}>
          <Tooltip title={item.isActive ? 'Ẩn' : 'Hiện'}>
            <Button
              size="small"
              type="text"
              icon={item.isActive ? <EyeOutlined /> : <EyeInvisibleOutlined />}
              onClick={() => onToggleActive(item)}
              disabled={!canWrite}
            />
          </Tooltip>
          {depth === 0 && (
            <Tooltip title="Thêm mục con">
              <Button
                size="small"
                type="text"
                icon={<PlusOutlined />}
                onClick={() => onEdit({ id: '', label: '', href: '', target: '_self', orderIndex: 0, isActive: true, visibility: 'ALL', children: [] }, item.id)}
                disabled={!canWrite}
              />
            </Tooltip>
          )}
          <Tooltip title="Sửa">
            <Button
              size="small"
              type="text"
              icon={<EditOutlined />}
              onClick={() => onEdit(item)}
              disabled={!canWrite}
            />
          </Tooltip>
          <Tooltip title="Xoá">
            <Button
              size="small"
              type="text"
              danger
              icon={<DeleteOutlined />}
              onClick={() => onDelete(item)}
              disabled={!canWrite}
            />
          </Tooltip>
        </Space>
      </div>

      {/* Children */}
      {hasChildren && open && (
        <div>
          {item.children.map((child) => (
            <ItemRow
              key={child.id}
              item={child}
              depth={depth + 1}
              onEdit={(c) => onEdit(c, item.id)}
              onDelete={onDelete}
              onToggleActive={onToggleActive}
              canWrite={canWrite}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ─────────────── Main page ─────────────────────────────────────────────── */

export default function NavMenusPage() {
  const { message, modal } = App.useApp();
  const [menus, setMenus] = useState<NavMenu[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeMenu, setActiveMenu] = useState<NavMenu | null>(null);
  const { hasPerms } = useSessionPermissions();
  const canWrite = hasPerms(['settings:write']);

  // Drawer state
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editItem, setEditItem] = useState<NavItem | null>(null);
  const [editParentId, setEditParentId] = useState<string | null>(null);
  const [form] = Form.useForm<ItemFormValues>();
  const [saving, setSaving] = useState(false);

  const loadMenu = useCallback(
    async (code: string) => {
      try {
        const data = await apiFetch<NavMenu>(`/settings/nav-menus/${code}`);
        setMenus((prev) => {
          const idx = prev.findIndex((m) => m.code === code);
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = data;
            return next;
          }
          return prev;
        });
        if (activeMenu?.code === code) setActiveMenu(data);
      } catch (e) {
        message.error(e instanceof Error ? e.message : 'Tải menu thất bại');
      }
    },
    [activeMenu?.code, message],
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch<NavMenu[]>('/settings/nav-menus');
      // Load full trees
      const trees = await Promise.all(
        list.map((m) => apiFetch<NavMenu>(`/settings/nav-menus/${m.code}`)),
      );
      setMenus(trees);
      if (trees.length > 0) setActiveMenu(trees[0]);
    } catch (e) {
      message.error(e instanceof Error ? e.message : 'Tải danh sách menu thất bại');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  /* ── Edit / add item ─────────────────────────────────────────────────── */

  const openEdit = (item: NavItem, parentId?: string | null) => {
    setEditItem(item.id ? item : null);
    setEditParentId(parentId ?? null);
    form.setFieldsValue({
      label: item.id ? item.label : '',
      href: item.id ? item.href : '',
      iconKey: item.iconKey ?? '',
      target: item.target ?? '_self',
      visibility: item.visibility ?? 'ALL',
      isActive: item.id ? item.isActive : true,
      parentId: parentId ?? null,
    });
    setDrawerOpen(true);
  };

  const onSaveItem = async () => {
    if (!activeMenu || !canWrite) return;
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload = {
        ...(editItem?.id ? { id: editItem.id } : {}),
        parentId: editParentId,
        label: values.label,
        href: values.href,
        iconKey: values.iconKey || null,
        target: values.target,
        visibility: values.visibility,
        isActive: values.isActive,
        orderIndex: editItem?.id ? editItem.orderIndex : 999,
      };
      await apiFetch(`/settings/nav-menus/${activeMenu.code}/items`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      message.success(editItem?.id ? 'Đã cập nhật mục' : 'Đã thêm mục mới');
      setDrawerOpen(false);
      await loadMenu(activeMenu.code);
    } catch (e) {
      if (e && typeof e === 'object' && 'errorFields' in e) return;
      message.error(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  /* ── Delete item ─────────────────────────────────────────────────────── */

  const onDeleteItem = (item: NavItem) => {
    modal.confirm({
      title: `Xoá mục "${item.label}"?`,
      content:
        item.children?.length > 0
          ? `Mục này có ${item.children.length} mục con — tất cả sẽ bị xoá theo.`
          : 'Thao tác không thể hoàn tác.',
      okText: 'Xoá',
      okButtonProps: { danger: true },
      onOk: async () => {
        if (!activeMenu) return;
        await apiFetch(`/settings/nav-menus/${activeMenu.code}/items/${item.id}`, {
          method: 'DELETE',
        });
        message.success('Đã xoá mục');
        await loadMenu(activeMenu.code);
      },
    });
  };

  /* ── Toggle active ───────────────────────────────────────────────────── */

  const onToggleActive = async (item: NavItem) => {
    if (!activeMenu || !canWrite) return;
    await apiFetch(`/settings/nav-menus/${activeMenu.code}/items`, {
      method: 'POST',
      body: JSON.stringify({ id: item.id, label: item.label, href: item.href, isActive: !item.isActive }),
    });
    await loadMenu(activeMenu.code);
  };

  /* ── Flatten item count ──────────────────────────────────────────────── */

  const countItems = (items: NavItem[]): number =>
    items.reduce((sum, item) => sum + 1 + countItems(item.children ?? []), 0);

  return (
    <DashboardListShell
      icon={<MenuOutlined />}
      title="Menu & Liên kết"
      description="Quản lý các menu điều hướng: header, footer và mobile. Hỗ trợ 1 cấp con (dropdown)."
      wrapTableCard={false}
    >
      <Spin spinning={loading}>
        <Row gutter={16}>
          {/* ── Menu list sidebar ──────────────────────────────────── */}
          <Col xs={24} md={6}>
            <Card
              style={{ borderRadius: 12, border: '1px solid #e2e8f0', marginBottom: 16 }}
              styles={{ body: { padding: 8 } }}
              title={<Text style={{ fontSize: 13 }}>Danh sách menu</Text>}
            >
              {menus.map((menu) => (
                <div
                  key={menu.id}
                  onClick={() => setActiveMenu(menu)}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    background: activeMenu?.code === menu.code ? '#eff6ff' : 'transparent',
                    border: activeMenu?.code === menu.code ? '1px solid #bfdbfe' : '1px solid transparent',
                    marginBottom: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text strong style={{ fontSize: 13 }}>{menu.label}</Text>
                    <Badge
                      count={countItems(menu.items)}
                      style={{ backgroundColor: '#64748b', fontSize: 10 }}
                    />
                  </div>
                  <Text type="secondary" style={{ fontSize: 11, fontFamily: 'monospace' }}>
                    {menu.code}
                  </Text>
                  {!menu.isActive && (
                    <Tag color="red" style={{ fontSize: 10, marginLeft: 4 }}>Ẩn</Tag>
                  )}
                </div>
              ))}
            </Card>
          </Col>

          {/* ── Menu tree editor ────────────────────────────────────── */}
          <Col xs={24} md={18}>
            {activeMenu ? (
              <Card
                style={{ borderRadius: 12, border: '1px solid #e2e8f0' }}
                title={
                  <Space>
                    <MenuOutlined style={{ color: '#3b82f6' }} />
                    <span>{activeMenu.label}</span>
                    <Tag style={{ fontFamily: 'monospace', fontSize: 11 }}>{activeMenu.code}</Tag>
                  </Space>
                }
                extra={
                  canWrite && (
                    <Button
                      type="primary"
                      size="small"
                      icon={<PlusOutlined />}
                      onClick={() =>
                        openEdit(
                          { id: '', label: '', href: '', target: '_self', orderIndex: 0, isActive: true, visibility: 'ALL', children: [] },
                          null,
                        )
                      }
                    >
                      Thêm mục
                    </Button>
                  )
                }
              >
                {activeMenu.items.length === 0 ? (
                  <div
                    style={{
                      textAlign: 'center',
                      padding: '32px 0',
                      color: '#94a3b8',
                    }}
                  >
                    <MenuOutlined style={{ fontSize: 32, marginBottom: 8 }} />
                    <Paragraph type="secondary">Menu chưa có mục nào.</Paragraph>
                    {canWrite && (
                      <Button
                        type="dashed"
                        icon={<PlusOutlined />}
                        onClick={() =>
                          openEdit(
                            { id: '', label: '', href: '', target: '_self', orderIndex: 0, isActive: true, visibility: 'ALL', children: [] },
                            null,
                          )
                        }
                      >
                        Thêm mục đầu tiên
                      </Button>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {activeMenu.items.map((item) => (
                      <ItemRow
                        key={item.id}
                        item={item}
                        depth={0}
                        onEdit={openEdit}
                        onDelete={onDeleteItem}
                        onToggleActive={onToggleActive}
                        canWrite={canWrite}
                      />
                    ))}
                  </div>
                )}

                <Divider style={{ margin: '12px 0' }} />
                <Text type="secondary" style={{ fontSize: 12 }}>
                  Thứ tự hiển thị theo orderIndex. Mỗi mục cấp 1 có thể có tối đa 1 cấp con (dropdown).
                </Text>
              </Card>
            ) : (
              <Card style={{ borderRadius: 12, border: '1px solid #e2e8f0', textAlign: 'center', padding: 48 }}>
                <Text type="secondary">Chọn menu bên trái để chỉnh sửa.</Text>
              </Card>
            )}
          </Col>
        </Row>
      </Spin>

      {/* ── Item edit drawer ─────────────────────────────────────────────── */}
      <Drawer
        title={editItem?.id ? `Sửa: ${editItem.label}` : 'Thêm mục mới'}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={420}
        footer={
          <Space style={{ width: '100%', justifyContent: 'flex-end' }}>
            <Button onClick={() => setDrawerOpen(false)}>Huỷ</Button>
            <Button type="primary" onClick={onSaveItem} loading={saving}>
              {editItem?.id ? 'Cập nhật' : 'Thêm mục'}
            </Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical" requiredMark={false}>
          <Form.Item
            name="label"
            label="Nhãn hiển thị"
            rules={[{ required: true, message: 'Nhập nhãn' }, { max: 120 }]}
          >
            <Input placeholder="Trang chủ" maxLength={120} />
          </Form.Item>
          <Form.Item
            name="href"
            label="Đường dẫn"
            rules={[{ required: true, message: 'Nhập URL hoặc path' }]}
            extra="Path nội bộ: /learn. URL ngoài: https://..."
          >
            <Input placeholder="/learn hoặc https://..." />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={12}>
              <Form.Item name="target" label="Mở tab">
                <Select options={TARGET_OPTIONS} />
              </Form.Item>
            </Col>
            <Col xs={12}>
              <Form.Item name="visibility" label="Hiện với">
                <Select options={VISIBILITY_OPTIONS} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="iconKey" label="Icon (tên Ant Design Icon)" extra="VD: HomeOutlined, BookOutlined, ...">
            <Input placeholder="HomeOutlined" allowClear />
          </Form.Item>
          <Form.Item name="isActive" label="Hiển thị" valuePropName="checked">
            <Switch checkedChildren="Hiện" unCheckedChildren="Ẩn" />
          </Form.Item>
          {editParentId && (
            <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
              Mục con của: {activeMenu?.items.find((i) => i.id === editParentId)?.label ?? editParentId}
            </Text>
          )}
        </Form>
      </Drawer>
    </DashboardListShell>
  );
}
