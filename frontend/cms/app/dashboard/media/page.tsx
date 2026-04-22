"use client";

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  App, Button, Card, Empty, Input, List, Breadcrumb,
  Modal, Upload, Space, Typography, Checkbox, Dropdown, Tooltip, Drawer, Avatar, Skeleton,
} from 'antd';
import {
  AppstoreOutlined,
  CloudUploadOutlined,
  CloseOutlined,
  DeleteOutlined,
  DownOutlined,
  DownloadOutlined,
  EditOutlined,
  FileImageOutlined,
  FileTextOutlined,
  FolderOutlined,
  HomeOutlined,
  InfoCircleOutlined,
  MenuOutlined,
  MoreOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import {
  createMedia,
  deleteMedia,
  listFolders,
  listMedia,
  presignUpload,
  getSessionUser,
  createFolder,
  renameFolder,
  deleteFolder,
} from '@/lib/api';
import { useSessionPermissions } from '@/hooks/use-session-permissions';

// --- TYPES & HELPERS ---
type FileItem = {
  id: string;
  storageKey: string;
  url: string;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  folderId?: string | null;
  createdAt: string;
};

type FolderItem = { id: string; name: string; parentId?: string | null; count?: number; path?: string };

/** URL lưu trữ MinIO S3 — luôn dùng cổng API :9000, không đổi sang :9001 (console). */
const getDisplayUrl = (url: string) => (url || '').trim();

const formatSize = (bytes?: number) => {
  if (!bytes) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export default function MediaPage() {
  const { message } = App.useApp();
  const [folderMap, setFolderMap] = useState<Record<string, FolderItem[]>>({});
  const [rootCount, setRootCount] = useState<number>(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selectedFolder, setSelectedFolder] = useState<FolderItem | null>(null);
  const [q, setQ] = useState('');
  const [items, setItems] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [folderSearch, setFolderSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [detailFile, setDetailFile] = useState<FileItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { hasPerms } = useSessionPermissions();
  const canRead = hasPerms(['media:read']);
  const canWrite = hasPerms(['media:write']);

  // --- API LOGIC ---
  const loadFolders = useCallback(async (parentId?: string | null) => {
    try {
      const res = await listFolders(parentId ?? undefined, folderSearch);
      const key = parentId ?? 'root';
      setFolderMap(m => ({ ...m, [key]: res?.folders ?? [] }));
      if (!parentId) setRootCount(res?.rootCount ?? 0);
    } catch (e) { message.error('Không tải được thư mục'); }
  }, [folderSearch, message]);

  const loadMedia = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const res = await listMedia({ folderId: selectedFolder?.id ?? undefined, q, page: 1, size: 200, sort: sortOrder });
      setItems(res.items || []);
      setSelectedIds([]);
    } catch (e) { message.error('Không tải được files'); }
    finally { setLoading(false); }
  }, [selectedFolder, q, sortOrder, canRead, message]);

  const handleRefreshAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await loadFolders();
      setFolderMap(prev => ({ root: prev.root || [] }));
      await loadMedia();
    } catch (err) {
      message.error('Làm mới thất bại');
    } finally {
      setIsRefreshing(false);
    }
  }, [loadFolders, loadMedia, message]);

  useEffect(() => { loadFolders(); }, [loadFolders]);
  useEffect(() => { loadMedia(); }, [loadMedia]);

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return sortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });
  }, [items, sortOrder]);

  // --- BREADCRUMB LOGIC ---
  const breadcrumbs = useMemo(() => {
    if (!selectedFolder || !selectedFolder.path) return [];
    const parts = selectedFolder.path.split('/');
    return parts.map((name, index) => {
      const currentPath = parts.slice(0, index + 1).join('/');
      return { name, path: currentPath, isLast: index === parts.length - 1 };
    });
  }, [selectedFolder]);

  const handleBreadcrumbClick = async (path: string) => {
    const allFolders = Object.values(folderMap).flat();
    const target = allFolders.find(f => f.path === path);
    if (target) setSelectedFolder(target);
    else setSelectedFolder(null);
  };

  // --- ACTIONS ---
  const handleOpenCreateFolder = () => {
    if (!canWrite) {
      message.error('Bạn không có quyền thao tác media.');
      return;
    }
    let folderName = '';
    Modal.confirm({
      title: 'Tạo thư mục mới',
      icon: <FolderOutlined style={{ fontSize: 20, color: '#1890ff', marginRight: 8 }} />,
      content: (
        <div style={{ marginTop: 16 }}>
          <Input placeholder="Nhập tên thư mục..." onChange={(e) => folderName = e.target.value} autoFocus />
        </div>
      ),
      okText: 'Tạo mới',
      onOk: async () => {
        if (!folderName.trim()) { message.warning('Vui lòng nhập tên'); return Promise.reject(); }
        try {
          await createFolder({ name: folderName.trim(), parentId: selectedFolder?.id ?? undefined });
          message.success(`Đã tạo "${folderName}"`);
          handleRefreshAll();
        } catch (error) { message.error('Không thể tạo thư mục'); }
      },
    });
  };

  const handleDownload = async (e: React.MouseEvent, item: FileItem) => {
    e.stopPropagation();
    try {
      const response = await fetch(getDisplayUrl(item.url));
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = item.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) { message.error("Không thể tải xuống"); }
  };

  const handleSingleDelete = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!canWrite) {
      message.error('Bạn không có quyền thao tác media.');
      return;
    }
    Modal.confirm({
      title: 'Xóa tệp này?',
      okType: 'danger',
      onOk: async () => {
        await deleteMedia(id);
        message.success('Đã xóa');
        handleRefreshAll();
      }
    });
  };

  const handleDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    if (!canWrite) {
      message.error('Bạn không có quyền thao tác media.');
      return;
    }
    Modal.confirm({
      title: `Xóa ${selectedIds.length} tệp tin?`,
      content: 'Hành động này không thể hoàn tác.',
      okText: 'Xóa',
      okType: 'danger',
      onOk: async () => {
        try {
          await Promise.all(selectedIds.map(id => deleteMedia(id)));
          message.success(`Đã xóa ${selectedIds.length} tệp`);
          setSelectedIds([]);
          handleRefreshAll();
        } catch (e) {
          message.error('Một số tệp không thể xóa');
        }
      }
    });
  };

  async function handleCustomRequest({ file, onError, onSuccess }: {
    file: File | string | Blob;
    onError?: (error: Error) => void;
    onSuccess?: (response: unknown) => void;
  }) {
    try {
      if (!canWrite) {
        message.error('Bạn không có quyền upload media.');
        return onError?.(new Error('Forbidden'));
      }
      const f = file as File;
      const MB = 1024 * 1024;
      if (f.size > 50 * MB) {
        message.error(`Tệp quá lớn! Giới hạn 50MB`);
        return onError?.(new Error('Too large'));
      }
      if (f.type === 'image/svg+xml' || /\.svg$/i.test(f.name)) {
        message.error('Không hỗ trợ file SVG (lý do: bảo mật). Hãy dùng PNG/JPG/WebP.');
        return onError?.(new Error('SVG rejected'));
      }

      const user = getSessionUser();
      const userId = user?.id ?? 'anonymous';
      const prefix = selectedFolder?.path ? `${userId}/${selectedFolder.path}` : `${userId}`;
      const key = `${prefix}/${Date.now()}_${f.name.replace(/\s+/g, '_')}`;
      const presign = await presignUpload(key, f.type || 'application/octet-stream');

      await fetch(getDisplayUrl(presign.uploadUrl), {
        method: 'PUT', body: f, headers: { 'Content-Type': f.type }
      });

      await createMedia({
        storageKey: key,
        url: getDisplayUrl(presign.downloadUrl ?? presign.publicUrl ?? ''),
        fileName: f.name, mimeType: f.type, sizeBytes: f.size, folderId: selectedFolder?.id ?? undefined
      });

      onSuccess?.(null);
      handleRefreshAll();
    } catch (err) { onError?.(err as Error); message.error('Upload thất bại'); }
  }

  // --- RENDER HELPERS ---
  const FolderNode = ({ folder, level }: { folder: FolderItem; level: number }) => {
    const children = (folderMap[folder.id] ?? []).filter(c => c.parentId === folder.id);
    const isExpanded = !!expanded[folder.id];
    const isSelected = selectedFolder?.id === folder.id;

    const handleMenuClick = async (key: string, e: any) => {
      e.domEvent.stopPropagation();
      if (!canWrite) {
        message.error('Bạn không có quyền thao tác media.');
        return;
      }
      if (key === 'r') {
        let newName = folder.name;
        Modal.confirm({
          title: 'Đổi tên thư mục',
          content: <Input style={{ marginTop: 10 }} defaultValue={folder.name} onChange={e => newName = e.target.value} />,
          onOk: async () => {
            await renameFolder(folder.id, newName);
            message.success('Đã đổi tên');
            handleRefreshAll();
          }
        });
      } else if (key === 'd') {
        Modal.confirm({
          title: 'Xóa thư mục?',
          content: 'Thư mục phải trống trước khi xóa.',
          okType: 'danger',
          onOk: async () => {
            try {
              await deleteFolder(folder.id);
              message.success('Đã xóa thư mục');
              handleRefreshAll();
            } catch (error: any) {
              const errorMsg = error.response?.data?.message || "Không thể xóa thư mục";
              message.error(errorMsg);
            }
          }
        });
      }
    };

    return (
      <div style={{ width: '100%' }}>
        <div
          className={`folder-row ${isSelected ? 'active' : ''}`}
          style={{ paddingLeft: level * 16 + 12 }}
          onClick={() => { setSelectedFolder(folder); setIsSidebarOpen(false); }}
        >
          <div className="folder-content">
            <span
              className="expand-icon"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded(s => ({ ...s, [folder.id]: !isExpanded }));
                if (!isExpanded && !folderMap[folder.id]) loadFolders(folder.id);
              }}
            >
              {isExpanded
                ? <DownOutlined style={{ fontSize: 12 }} />
                : <RightOutlined style={{ fontSize: 12 }} />}
            </span>
            <FolderOutlined className="folder-icon" style={{ fontSize: 15 }} />
            <span className="folder-name truncate">{folder.name}</span>
          </div>
          <div className="folder-actions-wrapper">
            <span className="folder-count">{folder.count ?? 0}</span>
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'r', icon: <EditOutlined style={{ fontSize: 13 }} />, label: 'Đổi tên' },
                  { key: 'd', danger: true, icon: <DeleteOutlined style={{ fontSize: 13 }} />, label: 'Xóa' },
                ],
                onClick: ({ key, domEvent }) => handleMenuClick(key, { domEvent }),
              }}
            >
              <Button type="text" size="small" icon={<MoreOutlined style={{ fontSize: 13 }} />} onClick={e => e.stopPropagation()} />
            </Dropdown>
          </div>
        </div>
        {isExpanded && children.length > 0 && (
          <div className="subfolder-container">
            {children.map(c => <FolderNode key={c.id} folder={c} level={level + 1} />)}
          </div>
        )}
      </div>
    );
  };

  // --- LOADING SKELETON ---
  const GridSkeleton = () => (
    <div className="skeleton-grid">
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <Skeleton.Image active className="skeleton-img" />
          <div style={{ padding: '10px 10px 8px' }}>
            <Skeleton active title={{ width: '80%' }} paragraph={false} />
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="media-wrapper">
      <div className="main-card-container">
        {isSidebarOpen && <div className="sidebar-blur-overlay" onClick={() => setIsSidebarOpen(false)} />}

        {/* ── Sidebar ── */}
        <div className={`media-sidebar ${isSidebarOpen ? 'open' : ''}`}>
          <div className="sidebar-header">
            <Input.Search
              placeholder="Tìm thư mục..."
              allowClear
              size="small"
              onChange={e => setFolderSearch(e.target.value)}
              onSearch={() => loadFolders()}
            />
            <Button
              type="text"
              size="small"
              icon={<CloseOutlined />}
              className="mobile-close"
              onClick={() => setIsSidebarOpen(false)}
            />
          </div>
          <div className="sidebar-scrollable">
            <div
              className={`folder-row root-item ${!selectedFolder ? 'active' : ''}`}
              onClick={() => { setSelectedFolder(null); setIsSidebarOpen(false); }}
            >
              <div className="folder-content">
                <AppstoreOutlined style={{ fontSize: 15, marginRight: 6 }} />
                <span className="folder-name">Tất cả tệp tin</span>
                <span className="folder-count" style={{ marginLeft: 4 }}>({rootCount})</span>
              </div>
              <Tooltip title="Làm mới">
                <Button
                  type="text"
                  size="small"
                  icon={<ReloadOutlined style={{ fontSize: 13 }} className={isRefreshing ? 'animate-spin' : ''} />}
                  onClick={(e) => { e.stopPropagation(); handleRefreshAll(); }}
                />
              </Tooltip>
            </div>
            <div className="divider" />
            {(folderMap['root'] ?? []).map(f => <FolderNode key={f.id} folder={f} level={0} />)}
          </div>
        </div>

        {/* ── Main content ── */}
        <div className="media-content">

          {/* ── Compact toolbar (replaces old page-header + content-header + breadcrumb-bar) ── */}
          <div className="media-toolbar">
            {/* Row 1: breadcrumb navigation + action buttons */}
            <div className="toolbar-top">
              <div className="toolbar-nav">
                {/* Mobile sidebar toggle — hidden on desktop */}
                <Button
                  type="text"
                  size="small"
                  className="sidebar-mobile-btn"
                  icon={<MenuOutlined style={{ fontSize: 16 }} />}
                  onClick={() => setIsSidebarOpen(true)}
                />
                <Breadcrumb
                  separator={<RightOutlined style={{ fontSize: 10, color: '#bfbfbf' }} />}
                  items={[
                    {
                      title: (
                        <span
                          className="breadcrumb-link"
                          onClick={() => setSelectedFolder(null)}
                          style={{ cursor: 'pointer' }}
                        >
                          <HomeOutlined style={{ fontSize: 13 }} />
                        </span>
                      ),
                    },
                    ...breadcrumbs.map((bc) => ({
                      title: bc.isLast ? (
                        <span style={{ fontWeight: 600, fontSize: 13, color: '#262626' }}>{bc.name}</span>
                      ) : (
                        <span
                          className="breadcrumb-link"
                          onClick={() => handleBreadcrumbClick(bc.path)}
                          style={{ cursor: 'pointer', fontSize: 13 }}
                        >
                          {bc.name}
                        </span>
                      ),
                    })),
                  ]}
                />
              </div>
              <div className="toolbar-actions">
                <Upload showUploadList={false} customRequest={handleCustomRequest}>
                  <Button type="primary" size="small" icon={<CloudUploadOutlined />}>
                    <span className="btn-label">Tải lên</span>
                  </Button>
                </Upload>
                <Button size="small" icon={<PlusOutlined />} onClick={handleOpenCreateFolder}>
                  <span className="btn-label">Thư mục</span>
                </Button>
              </div>
            </div>

            {/* Row 2: filter controls */}
            <div className="toolbar-bottom">
              <div className="filter-select">
                <Checkbox
                  checked={selectedIds.length === items.length && items.length > 0}
                  indeterminate={selectedIds.length > 0 && selectedIds.length < items.length}
                  onChange={(e) => setSelectedIds(e.target.checked ? items.map(i => i.id) : [])}
                />
                {selectedIds.length > 0 ? (
                  <Button
                    danger
                    type="text"
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={handleDeleteSelected}
                    style={{ fontSize: 13 }}
                  >
                    Xóa {selectedIds.length}
                  </Button>
                ) : (
                  <span className="item-count">{items.length} tệp</span>
                )}
              </div>
              <div className="filter-controls">
                <Input.Search
                  placeholder="Tìm file..."
                  size="small"
                  value={q}
                  onChange={e => setQ(e.target.value)}
                  allowClear
                  className="toolbar-search"
                />
                <Dropdown
                  menu={{
                    items: [
                      { key: 'newest', label: 'Mới nhất' },
                      { key: 'oldest', label: 'Cũ nhất' },
                    ],
                    onClick: ({ key }) => setSortOrder(key === 'oldest' ? 'oldest' : 'newest'),
                  }}
                  trigger={['click']}
                >
                  <Button size="small" style={{ minWidth: 86 }}>
                    {sortOrder === 'newest' ? 'Mới nhất' : 'Cũ nhất'}
                    <DownOutlined style={{ fontSize: 11, marginLeft: 4 }} />
                  </Button>
                </Dropdown>
                <Space.Compact>
                  <Button
                    size="small"
                    icon={<AppstoreOutlined style={{ fontSize: 13 }} />}
                    onClick={() => setViewMode('grid')}
                    type={viewMode === 'grid' ? 'primary' : 'default'}
                  />
                  <Button
                    size="small"
                    icon={<UnorderedListOutlined style={{ fontSize: 13 }} />}
                    onClick={() => setViewMode('list')}
                    type={viewMode === 'list' ? 'primary' : 'default'}
                  />
                </Space.Compact>
              </div>
            </div>
          </div>

          {/* ── File display area ── */}
          <div className="file-display-area">
            {loading ? (
              <GridSkeleton />
            ) : items.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={
                  <span style={{ color: '#8c8c8c', fontSize: 14 }}>
                    {q ? `Không tìm thấy kết quả cho "${q}"` : 'Chưa có tệp nào'}
                  </span>
                }
                style={{ marginTop: 80 }}
              >
                {canWrite && !q && (
                  <Upload showUploadList={false} customRequest={handleCustomRequest}>
                    <Button type="primary" icon={<CloudUploadOutlined />}>Tải lên tệp đầu tiên</Button>
                  </Upload>
                )}
              </Empty>
            ) : (
              <List
                grid={viewMode === 'grid'
                  ? { gutter: [14, 14], xs: 2, sm: 3, md: 4, lg: 4, xl: 5, xxl: 6 }
                  : undefined}
                dataSource={sortedItems}
                renderItem={(item) => (
                  viewMode === 'grid' ? (
                    <List.Item style={{ marginBottom: 0 }}>
                      <Card
                        hoverable
                        className={`modern-file-card ${selectedIds.includes(item.id) ? 'selected' : ''}`}
                        styles={{ body: { padding: '8px 10px 10px' } }}
                        cover={
                          <div className="card-media-wrapper">
                            <Checkbox
                              className="card-selection-check"
                              checked={selectedIds.includes(item.id)}
                              onClick={e => e.stopPropagation()}
                              onChange={(e) => setSelectedIds(s =>
                                e.target.checked ? [...s, item.id] : s.filter(id => id !== item.id)
                              )}
                            />
                            <div
                              className="media-preview"
                              onClick={() => { setDetailFile(item); setIsDetailOpen(true); }}
                            >
                              {item.mimeType?.startsWith('image')
                                ? <img src={getDisplayUrl(item.url)} alt="" loading="lazy" />
                                : <FileImageOutlined style={{ fontSize: 40, color: '#94a3b8' }} />}
                            </div>
                            <div className="card-hover-actions">
                              <Tooltip title="Chi tiết">
                                <Button
                                  shape="circle"
                                  size="small"
                                  icon={<InfoCircleOutlined style={{ fontSize: 13 }} />}
                                  onClick={() => { setDetailFile(item); setIsDetailOpen(true); }}
                                />
                              </Tooltip>
                              <Tooltip title="Tải xuống">
                                <Button
                                  shape="circle"
                                  size="small"
                                  icon={<DownloadOutlined style={{ fontSize: 13 }} />}
                                  onClick={(e) => handleDownload(e, item)}
                                />
                              </Tooltip>
                              <Tooltip title="Xóa">
                                <Button
                                  shape="circle"
                                  size="small"
                                  danger
                                  icon={<DeleteOutlined style={{ fontSize: 13 }} />}
                                  onClick={(e) => handleSingleDelete(e, item.id)}
                                />
                              </Tooltip>
                            </div>
                          </div>
                        }
                      >
                        <div
                          className="card-info"
                          onClick={() => { setDetailFile(item); setIsDetailOpen(true); }}
                        >
                          <div className="file-name truncate">{item.fileName}</div>
                          <div className="file-meta">
                            {formatSize(item.sizeBytes)} · {new Date(item.createdAt).toLocaleDateString('vi-VN')}
                          </div>
                        </div>
                      </Card>
                    </List.Item>
                  ) : (
                    <List.Item
                      className={`list-item-row ${selectedIds.includes(item.id) ? 'selected' : ''}`}
                      actions={[
                        <Button key="d" type="text" size="small" icon={<DownloadOutlined style={{ fontSize: 15 }} />} onClick={(e) => handleDownload(e, item)} />,
                        <Button key="i" type="text" size="small" icon={<InfoCircleOutlined style={{ fontSize: 15 }} />} onClick={() => { setDetailFile(item); setIsDetailOpen(true); }} />,
                        <Button key="del" type="text" size="small" danger icon={<DeleteOutlined style={{ fontSize: 15 }} />} onClick={(e) => handleSingleDelete(e, item.id)} />,
                      ]}
                    >
                      <List.Item.Meta
                        avatar={
                          <Space size={8}>
                            <Checkbox
                              checked={selectedIds.includes(item.id)}
                              onChange={(e) => setSelectedIds(s =>
                                e.target.checked ? [...s, item.id] : s.filter(id => id !== item.id)
                              )}
                            />
                            <Avatar
                              shape="square"
                              size={36}
                              src={item.mimeType?.startsWith('image') ? getDisplayUrl(item.url) : undefined}
                              icon={!item.mimeType?.startsWith('image') && <FileTextOutlined style={{ fontSize: 16 }} />}
                            />
                          </Space>
                        }
                        title={
                          <span
                            style={{ cursor: 'pointer', fontWeight: 500, fontSize: 13 }}
                            onClick={() => { setDetailFile(item); setIsDetailOpen(true); }}
                          >
                            {item.fileName}
                          </span>
                        }
                        description={
                          <span style={{ fontSize: 12, color: '#8c8c8c' }}>
                            {formatSize(item.sizeBytes)} · {new Date(item.createdAt).toLocaleString('vi-VN')}
                          </span>
                        }
                      />
                    </List.Item>
                  )
                )}
              />
            )}
          </div>
        </div>
      </div>

      {/* ── Detail Drawer ── */}
      <Drawer
        title="Chi tiết tệp"
        placement="right"
        onClose={() => setIsDetailOpen(false)}
        open={isDetailOpen}
        width={360}
      >
        {detailFile && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="detail-preview">
              {detailFile.mimeType?.startsWith('image')
                ? <img src={getDisplayUrl(detailFile.url)} alt="" />
                : <FileImageOutlined style={{ fontSize: 56, color: '#cbd5e1' }} />}
            </div>
            <div className="detail-info-grid">
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>Tên tệp</Typography.Text>
                <div className="val">{detailFile.fileName}</div>
              </div>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>Kích thước</Typography.Text>
                <div>{formatSize(detailFile.sizeBytes)}</div>
              </div>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>Loại</Typography.Text>
                <div>{detailFile.mimeType || '—'}</div>
              </div>
              <div>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>Ngày tạo</Typography.Text>
                <div>{new Date(detailFile.createdAt).toLocaleString('vi-VN')}</div>
              </div>
            </div>
            <Button
              block
              type="primary"
              icon={<DownloadOutlined />}
              onClick={(e) => handleDownload(e as any, detailFile)}
            >
              Tải xuống
            </Button>
          </div>
        )}
      </Drawer>

      <style jsx global>{`
        /* ── Wrapper ── */
        .media-wrapper {
          background: transparent;
          min-height: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
        }

        /* ── Card container ── */
        .main-card-container {
          flex: 1;
          display: flex;
          background: #fff;
          border-radius: 12px;
          border: 1px solid rgba(0, 0, 0, 0.06);
          box-shadow: 0 2px 12px rgba(0, 0, 0, 0.04);
          overflow: hidden;
          position: relative;
          min-height: 520px;
        }

        /* ── Sidebar ── */
        .media-sidebar {
          width: 240px;
          border-right: 1px solid #f0f0f0;
          background: #fafafa;
          display: flex;
          flex-direction: column;
          flex-shrink: 0;
        }
        .sidebar-header {
          padding: 10px 12px;
          border-bottom: 1px solid #f0f0f0;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .sidebar-scrollable {
          flex: 1;
          overflow-y: auto;
          padding: 6px 0;
        }
        .folder-row {
          padding: 8px 12px;
          cursor: pointer;
          display: flex;
          justify-content: space-between;
          align-items: center;
          transition: background 0.15s;
          font-size: 13px;
        }
        .folder-row:hover { background: #f0f0f0; }
        .folder-row.active {
          background: #e6f4ff;
          color: #1677ff;
          border-right: 3px solid #1677ff;
        }
        .folder-content {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          flex: 1;
        }
        .folder-count {
          font-size: 11px;
          color: #bfbfbf;
          flex-shrink: 0;
        }
        .folder-actions-wrapper {
          display: flex;
          align-items: center;
          gap: 2px;
        }
        .expand-icon {
          color: #bfbfbf;
          width: 16px;
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .folder-icon { color: #faad14; flex-shrink: 0; }
        .folder-name { flex: 1; min-width: 0; }
        .divider { height: 1px; background: #f0f0f0; margin: 4px 0; }
        .mobile-close { display: none; }

        /* ── Main content ── */
        .media-content {
          flex: 1;
          display: flex;
          flex-direction: column;
          min-width: 0;
        }

        /* ── Compact toolbar ── */
        .media-toolbar {
          border-bottom: 1px solid #f0f0f0;
          background: #fff;
          flex-shrink: 0;
        }
        .toolbar-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 16px;
          gap: 8px;
          min-height: 44px;
          border-bottom: 1px solid #f5f5f5;
        }
        .toolbar-nav {
          display: flex;
          align-items: center;
          gap: 6px;
          flex: 1;
          min-width: 0;
        }
        .toolbar-actions {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }
        .toolbar-bottom {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 7px 16px;
          background: #fafafa;
          gap: 8px;
          flex-wrap: wrap;
        }
        .filter-select {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .filter-controls {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .toolbar-search { width: 150px !important; }
        .item-count { font-size: 12px; color: #8c8c8c; }
        .btn-label { /* visible on desktop */ }
        .sidebar-mobile-btn { display: none !important; }

        .breadcrumb-link { color: inherit; transition: color 0.15s; }
        .breadcrumb-link:hover { color: #1677ff; }

        /* ── File display ── */
        .file-display-area {
          flex: 1;
          overflow-y: auto;
          padding: 16px;
        }

        /* ── Skeleton ── */
        .skeleton-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
          gap: 14px;
        }
        .skeleton-card {
          border-radius: 10px;
          overflow: hidden;
          border: 1px solid #f0f0f0;
          background: #fff;
        }
        .skeleton-img {
          width: 100% !important;
          height: 130px !important;
          border-radius: 0 !important;
        }

        /* ── File cards ── */
        .modern-file-card {
          border-radius: 10px;
          border: 1.5px solid #f0f0f0;
          overflow: hidden;
          transition: box-shadow 0.2s, transform 0.2s;
        }
        .modern-file-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08) !important;
          border-color: #d9d9d9;
        }
        .modern-file-card.selected {
          border-color: #1677ff;
          box-shadow: 0 0 0 2px rgba(22, 119, 255, 0.15) !important;
        }
        .card-media-wrapper {
          position: relative;
          height: 140px;
          background: #f5f7fa;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .card-selection-check {
          position: absolute;
          top: 8px;
          left: 8px;
          z-index: 10;
        }
        .media-preview {
          width: 100%;
          height: 100%;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .media-preview img { width: 100%; height: 100%; object-fit: cover; }
        .card-hover-actions {
          position: absolute;
          bottom: 8px;
          right: 8px;
          display: flex;
          gap: 4px;
          opacity: 0;
          transition: opacity 0.15s;
          z-index: 10;
        }
        .modern-file-card:hover .card-hover-actions { opacity: 1; }
        .card-info { cursor: pointer; }
        .file-name {
          font-size: 12.5px;
          font-weight: 500;
          color: #262626;
          line-height: 1.4;
          margin-bottom: 2px;
        }
        .file-meta { font-size: 11.5px; color: #8c8c8c; }
        .truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        /* ── List view ── */
        .list-item-row { padding: 8px 16px; transition: background 0.15s; }
        .list-item-row:hover { background: #fafafa; }
        .list-item-row.selected { background: #e6f4ff; }

        /* ── Detail drawer ── */
        .detail-preview {
          width: 100%;
          height: 180px;
          background: #f5f7fa;
          border-radius: 8px;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
        }
        .detail-preview img { max-width: 100%; max-height: 100%; object-fit: contain; }
        .detail-info-grid { display: grid; gap: 10px; }
        .val { font-weight: 600; word-break: break-all; margin-top: 2px; font-size: 13px; }

        /* ── Spinner ── */
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .animate-spin { animation: spin 1s linear infinite; }

        /* ── Mobile ── */
        @media (max-width: 768px) {
          .media-sidebar {
            position: absolute;
            left: 0; top: 0; bottom: 0;
            z-index: 1000;
            transform: translateX(-100%);
            transition: transform 0.25s ease;
            width: 260px;
            box-shadow: 4px 0 16px rgba(0, 0, 0, 0.12);
          }
          .media-sidebar.open { transform: translateX(0); }
          .sidebar-blur-overlay {
            position: absolute;
            inset: 0;
            background: rgba(0, 0, 0, 0.28);
            backdrop-filter: blur(2px);
            z-index: 999;
          }
          .mobile-close { display: inline-flex !important; }
          .sidebar-mobile-btn { display: inline-flex !important; }
          .btn-label { display: none; }
          .toolbar-search { width: 120px !important; }
          .toolbar-bottom { gap: 6px; }
          .file-display-area { padding: 10px; }
          .card-media-wrapper { height: 120px; }
          .card-hover-actions { opacity: 1; }
          .skeleton-grid { grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); }
          .skeleton-img { height: 110px !important; }
        }

        @media (max-width: 480px) {
          .toolbar-bottom { flex-direction: column; align-items: flex-start; }
          .filter-controls { width: 100%; justify-content: flex-end; }
          .toolbar-search { flex: 1 !important; width: auto !important; }
        }
      `}</style>
    </div>
  );
}
