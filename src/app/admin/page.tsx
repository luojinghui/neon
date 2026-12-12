'use client';

import { Switch } from '@/components/ui/switch';

import { Select } from '@/components/ui/select';

import { Input } from '@/components/ui/input';

import { Tooltip } from '@/components/ui/tooltip';
import { Modal } from '@/components/ui/modal';
import { Popconfirm } from '@/components/ui/popconfirm';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';
import { buttonClassName } from '@/components/ui/button-styles';
import '@/styles/index.css';
import './admin.css';
import {
  CheckOutlined,
  BellOutlined,
  CloudOutlined,
  CloseOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  GlobalOutlined,
  LoadingOutlined,
  LockOutlined,
  LogoutOutlined,
  PictureOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SolutionOutlined,
  TeamOutlined,
  UserDeleteOutlined
} from '@ant-design/icons';
import { Table, type TableColumnsType } from '@/components/ui/table';
import { Tag } from '@/components/ui/display';
import { Alert } from '@/components/ui/alert';
import { ImagePreview } from '@/components/image-viewer/ImagePreview';
import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { AdminApiError, adminRequest } from './client';
import { BottleReports, DirectDataTable, DoodleShareTable, MomentDataTable } from './ContentTables';
import { IslandManagement } from './IslandManagement';
import { PushManagement } from './PushManagement';
import { Icon } from '@/components/ui/icon';
import type { AdminCloudItem, AdminDoodleItem, AdminIdentity, AdminProfileItem, AdminRoomAccessItem, AdminRoomItem } from './types';

type Notice = { type: 'error' | 'success'; text: string } | null;
type AdminTab = 'cloud' | 'rooms' | 'islands' | 'access' | 'users' | 'doodles' | 'bottles' | 'directs' | 'moments' | 'shares' | 'push';

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN', { hour12: false });
}

function formatBytes(value = 0): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(1)} MB`;
  return `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败，请重试';
}

function handleAuthError(error: unknown, onUnauthorized: () => void): void {
  if (error instanceof AdminApiError && error.status === 401) onUnauthorized();
}

function LoginScreen({ onLogin }: { onLogin: (admin: AdminIdentity) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const result = await adminRequest<{ admin: AdminIdentity }>('/login', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), password })
      });
      setPassword('');
      onLogin(result.admin);
    } catch (loginError) {
      setError(getErrorMessage(loginError));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="app-page relative flex items-center justify-center overflow-hidden bg-background px-4 py-10">
      <div className="pointer-events-none absolute -left-24 top-[-7rem] h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 right-[-5rem] h-80 w-80 rounded-full bg-accent/10 blur-3xl" />
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <Card as="section" padding="none" bodyWrap={false} className="relative w-full max-w-md overflow-hidden">
        <div className="px-6 py-8 sm:px-9 sm:py-10">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary-soft text-xl text-primary">
            <SafetyCertificateOutlined />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-foreground">管理控制台</h1>
          <p className="mt-2 text-sm leading-6 text-foreground-secondary">仅限授权管理员登录。登录后可访问用户隐私数据，请谨慎操作。</p>

          <form className="mt-7 grid gap-5" onSubmit={(event) => void submit(event)}>
            <label className="grid gap-1.5">
              <span className="text-sm font-medium text-foreground">管理员账号</span>
              <Input
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                autoFocus
                size="lg"
                placeholder="请输入管理员账号"
              />
            </label>
            <label className="grid gap-1.5">
              <span className="text-sm font-medium text-foreground">密码</span>
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                size="lg"
                placeholder="请输入密码"
              />
            </label>

            {error && <div className="rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger">{error}</div>}

            <Button variant="primary"
              type="submit"
              disabled={submitting || !username.trim() || !password} className="inline-flex items-center justify-center gap-2"
            >
              {submitting ? <LoadingOutlined /> : <LockOutlined />}
              {submitting ? '登录中...' : '安全登录'}
            </Button>
          </form>

          <div className="mt-7 pt-2 text-center">
            <Link href="/" className="text-sm text-foreground-muted transition-colors hover:text-primary">返回 Soul 首页</Link>
          </div>
        </div>
      </Card>
    </main>
  );
}

function CloudDataTable({ refreshToken, onUnauthorized, setNotice }: DataTableProps) {
  const [items, setItems] = useState<AdminCloudItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [viewing, setViewing] = useState<AdminCloudItem | null>(null);
  const [editing, setEditing] = useState<AdminCloudItem | null>(null);
  const [draftContent, setDraftContent] = useState('');
  const [draftPassword, setDraftPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [stats, setStats] = useState({ fileCount: 0, fileBytes: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ page: String(page), pageSize: '50' });
      if (search) query.set('search', search);
      const result = await adminRequest<{ items: AdminCloudItem[]; total: number; stats: { fileCount?: number; fileBytes?: number } }>(`/cloud?${query}`);
      setItems(result.items);
      setTotal(result.total);
      setStats({ fileCount: result.stats.fileCount || 0, fileBytes: result.stats.fileBytes || 0 });
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized, page, search, setNotice]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const remove = async (item: AdminCloudItem) => {
    try {
      await adminRequest<void>(`/cloud/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      setNotice({ type: 'success', text: `云传数据 ${item.password} 已删除` });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  };

  const openEdit = (item: AdminCloudItem) => {
    setEditing(item);
    setDraftContent(item.content);
    setDraftPassword(item.password);
  };

  const save = async () => {
    if (!editing || saving) return;
    setSaving(true);
    try {
      await adminRequest(`/cloud/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ content: draftContent, password: draftPassword.trim() })
      });
      setEditing(null);
      setNotice({ type: 'success', text: '云传基本信息已更新' });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const columns: TableColumnsType<AdminCloudItem> = [
    { title: '提取码', dataIndex: 'password', width: 92, render: (value) => <span className="font-mono font-semibold text-primary">{value}</span> },
    { title: '类型', dataIndex: 'messageType', width: 90, render: (value) => <Tag>{value === 'mixed' ? '混合' : value === 'file' ? '文件' : '文本'}</Tag> },
    {
      title: '内容',
      dataIndex: 'content',
      ellipsis: true,
      render: (value: string, item) => <span className="text-foreground-secondary">{value || (item.files.length > 0 ? `${item.files.length} 个文件` : '—')}</span>
    },
    { title: '文件', width: 120, render: (_, item) => `${item.files.length} / ${formatBytes(item.files.reduce((sum, file) => sum + file.fileSize, 0))}` },
    { title: '创建时间', dataIndex: 'createdAt', width: 174, render: formatDate },
    { title: '过期时间', dataIndex: 'expireAt', width: 174, render: formatDate },
    {
      title: '操作',
      fixed: 'right',
      width: 156,
      render: (_, item) => (
        <div className="flex items-center gap-1">
          <Tooltip title="查看隐私数据"><Button variant="ghost" size="sm" iconOnly aria-label="查看隐私数据" type="button" onClick={() => setViewing(item)}><EyeOutlined /></Button></Tooltip>
          <Tooltip title="编辑"><Button variant="ghost" size="sm" iconOnly aria-label="编辑" type="button" onClick={() => openEdit(item)}><EditOutlined /></Button></Tooltip>
          <Popconfirm title="删除这条云传数据？" description="数据库记录及对应文件都会被删除。" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => void remove(item)}>
            <Tooltip title="删除"><Button variant="ghost" size="sm" iconOnly aria-label="删除" type="button"><DeleteOutlined /></Button></Tooltip>
          </Popconfirm>
        </div>
      )
    }
  ];

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">有效云传数据</h2>
          <p className="mt-1 text-xs text-foreground-muted">共 {total} 条 · {stats.fileCount} 个文件 · {formatBytes(stats.fileBytes)}</p>
        </div>
        <form
          className="flex w-full gap-2 sm:w-auto"
          onSubmit={(event) => {
            event.preventDefault();
            setPage(1);
            setSearch(searchInput.trim());
          }}
        >
          <Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} allowClear placeholder="提取码、正文或文件名" className="min-w-0 sm:w-64" />
          <Button variant="outline" type="submit">查询</Button>
        </form>
      </div>

      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={items}
        scroll={{ x: 1120 }}
        pagination={{ current: page, pageSize: 50, total, onChange: setPage, showTotal: (count) => `共 ${count} 条` }}
      />

      <Modal title="云传隐私数据" open={Boolean(viewing)} onCancel={() => setViewing(null)} footer={null} centered width={720} destroyOnHidden>
        {viewing && (
          <div className="grid gap-5">
            <div className="grid grid-cols-2 gap-3 rounded-lg bg-surface-inset p-4 text-sm sm:grid-cols-4">
              <div><div className="text-xs text-foreground-muted">提取码</div><div className="mt-1 font-mono font-semibold">{viewing.password}</div></div>
              <div><div className="text-xs text-foreground-muted">类型</div><div className="mt-1">{viewing.messageType}</div></div>
              <div className="col-span-2"><div className="text-xs text-foreground-muted">消息 ID</div><div className="mt-1 truncate font-mono text-xs">{viewing.messageId}</div></div>
            </div>
            <div>
              <div className="mb-2 text-sm font-medium text-foreground">文本内容</div>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-surface-inset p-3 text-sm leading-6 text-foreground">{viewing.content || '（无文本内容）'}</pre>
            </div>
            <div>
              <div className="mb-2 text-sm font-medium text-foreground">文件</div>
              {viewing.files.length === 0 ? <div className="text-sm text-foreground-muted">无文件</div> : (
                <div className="grid gap-2">
                  {viewing.files.map((file) => (
                    <a key={file.fileId} href={file.downloadUrl} target="_blank" rel="noreferrer" className={buttonClassName({ block: true, className: 'justify-between gap-4' })}>
                      <span className="min-w-0 truncate text-foreground">{file.relativePath || file.fileName}</span>
                      <span className="shrink-0 text-xs text-foreground-muted">{formatBytes(file.fileSize)}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal title="编辑云传信息" open={Boolean(editing)} onCancel={() => setEditing(null)} onOk={() => void save()} okText="保存" cancelText="取消" confirmLoading={saving} centered destroyOnHidden>
        <div className="grid gap-4">
          <label className="grid gap-1.5"><span className="text-sm font-medium">提取码</span><Input value={draftPassword} maxLength={4} onChange={(event) => setDraftPassword(event.target.value.replace(/[^A-Za-z0-9]/g, ''))} /></label>
          <label className="grid gap-1.5"><span className="text-sm font-medium">文本内容</span><Input.TextArea value={draftContent} rows={7} maxLength={200000} showCount onChange={(event) => setDraftContent(event.target.value)} /></label>
          <p className="text-xs text-foreground-muted">文件列表和原过期时间保持不变。</p>
        </div>
      </Modal>
    </section>
  );
}

type DataTableProps = {
  refreshToken: number;
  onUnauthorized: () => void;
  setNotice: (notice: Notice) => void;
};

function RoomAccessTable({ refreshToken, onUnauthorized, setNotice }: DataTableProps) {
  const [items, setItems] = useState<AdminRoomAccessItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await adminRequest<{ items: AdminRoomAccessItem[] }>('/room-access');
      setItems(result.items);
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized, setNotice]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const changeAccess = async (item: AdminRoomAccessItem, action: 'approved' | 'rejected' | 'revoked') => {
    setActingId(item.id);
    try {
      await adminRequest(`/rooms/${encodeURIComponent(item.roomId)}/access/${encodeURIComponent(item.requesterId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action })
      });
      setNotice({ type: 'success', text: action === 'approved' ? '已同意访问申请' : action === 'rejected' ? '已拒绝访问申请' : '已删除访问授权' });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setActingId('');
    }
  };

  const columns: TableColumnsType<AdminRoomAccessItem> = [
    { title: '星球', width: 190, render: (_, item) => <div><div className="font-medium text-foreground">{item.roomName}</div><div className="font-mono text-[11px] text-foreground-muted">#{item.roomCode}</div></div> },
    { title: '申请人', width: 190, render: (_, item) => <div><div className="text-sm text-foreground">{item.requesterName}</div><div className="font-mono text-[11px] text-foreground-muted">@{item.requesterUserId}</div></div> },
    {
      title: '状态', dataIndex: 'status', width: 110,
      render: (status, item) => status === 'pending' ? <Tag color="gold">待处理</Tag> : status === 'approved' ? <Tag color={item.source === 'invite' ? 'blue' : 'green'}>{item.source === 'invite' ? '邀请加入' : '已同意'}</Tag> : status === 'rejected' ? <Tag color="red">{item.attemptCount >= 5 ? '已达上限' : '已拒绝'}</Tag> : <Tag>已撤权</Tag>
    },
    { title: '申请次数', dataIndex: 'attemptCount', width: 96, render: (value) => `${value} / 5` },
    { title: '更新时间', dataIndex: 'updatedAt', width: 174, render: formatDate },
    {
      title: '操作', fixed: 'right', width: 140,
      render: (_, item) => (
        <div className="flex items-center gap-1">
          {item.status === 'pending' && <><Tooltip title="同意"><Button variant="ghost" size="sm" iconOnly aria-label="同意" type="button" disabled={actingId === item.id} onClick={() => void changeAccess(item, 'approved')}><CheckOutlined /></Button></Tooltip><Tooltip title="拒绝"><Button variant="ghost" size="sm" iconOnly aria-label="拒绝" type="button" disabled={actingId === item.id} onClick={() => void changeAccess(item, 'rejected')}><CloseOutlined /></Button></Tooltip></>}
          {item.status === 'approved' && <Popconfirm disabled={actingId === item.id} title="删除该用户的访问权限？" description="用户如果正在聊天室中将被立即移出。" okText="删除授权" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => void changeAccess(item, 'revoked')}><Tooltip title="删除授权"><Button variant="ghost" size="sm" iconOnly aria-label="删除" type="button" disabled={actingId === item.id}><UserDeleteOutlined /></Button></Tooltip></Popconfirm>}
          {!['pending', 'approved'].includes(item.status) && <span className="px-2 text-xs text-foreground-muted">无操作</span>}
        </div>
      )
    }
  ];

  const pendingCount = items.filter((item) => item.status === 'pending').length;
  const memberCount = items.filter((item) => item.status === 'approved').length;
  return (
    <section>
      <div className="mb-4"><h2 className="text-lg font-semibold text-foreground">私密星球访问</h2><p className="mt-1 text-xs text-foreground-muted">待处理 {pendingCount} 条 · 已授权 {memberCount} 人 · 共 {items.length} 条记录</p></div>
      <Table rowKey="id" loading={loading} columns={columns} dataSource={items} scroll={{ x: 900 }} pagination={{ pageSize: 20, showTotal: (count) => `共 ${count} 条` }} />
    </section>
  );
}

type RoomDraft = {
  name: string;
  description: string;
  tags: string;
  isPrivate: boolean;
  passwordEnabled: boolean;
  password: string;
};

function RoomDataTable({ refreshToken, onUnauthorized, setNotice }: DataTableProps) {
  const [items, setItems] = useState<AdminRoomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<AdminRoomItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<RoomDraft>({ name: '', description: '', tags: '', isPrivate: false, passwordEnabled: false, password: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await adminRequest<{ items: AdminRoomItem[] }>('/rooms');
      setItems(result.items);
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized, setNotice]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const openEdit = (item: AdminRoomItem) => {
    setEditing(item);
    setDraft({ name: item.name, description: item.description, tags: item.tags.join(', '), isPrivate: item.isPrivate, passwordEnabled: item.hasPassword, password: '' });
  };

  const save = async () => {
    if (!editing || saving) return;
    setSaving(true);
    try {
      await adminRequest(`/rooms/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...draft, tags: draft.tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean) })
      });
      setEditing(null);
      setNotice({ type: 'success', text: '星球信息已更新' });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (item: AdminRoomItem) => {
    try {
      await adminRequest<void>(`/rooms/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      setNotice({ type: 'success', text: `星球“${item.name}”已删除` });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  };

  const columns: TableColumnsType<AdminRoomItem> = [
    { title: '星球', dataIndex: 'name', width: 180, render: (value, item) => <div><div className="font-medium text-foreground">{value}</div><div className="mt-0.5 font-mono text-[11px] text-foreground-muted">#{item.code}</div></div> },
    { title: '类型', width: 110, render: (_, item) => <div className="flex flex-wrap gap-1">{item.isPrivate ? <Tag color="purple">私密</Tag> : <Tag color="green">公开</Tag>}{item.hasPassword && <Tag icon={<LockOutlined />}>密码</Tag>}</div> },
    { title: '拥有者', width: 190, ellipsis: true, render: (_, item) => <div><div className="truncate text-sm text-foreground-secondary">{item.ownerName}</div><div className="truncate font-mono text-[11px] text-foreground-muted">{item.ownerUserId ? `@${item.ownerUserId}` : item.ownerId}</div></div> },
    { title: '消息', dataIndex: 'messageCount', width: 88 },
    { title: '附件', width: 125, render: (_, item) => `${item.attachmentCount} / ${formatBytes(item.attachmentBytes)}` },
    { title: '在线', dataIndex: 'onlineCount', width: 74, render: (value) => <span className={value > 0 ? 'font-medium text-success' : 'text-foreground-muted'}>{value}</span> },
    { title: '最后活跃', dataIndex: 'lastMessageAt', width: 174, render: formatDate },
    {
      title: '操作',
      fixed: 'right',
      width: 156,
      render: (_, item) => (
        <div className="flex items-center gap-1">
          <Tooltip title="以超管身份进入"><Link href={`/soul/${encodeURIComponent(item.id)}`} target="_blank" aria-label="以超管身份进入" className={buttonClassName({ variant: 'ghost', size: 'sm', iconOnly: true })}><GlobalOutlined /></Link></Tooltip>
          <Tooltip title={item.isFixed ? '内置星球由代码维护' : '编辑'}><Button variant="ghost" size="sm" iconOnly aria-label="编辑" type="button" disabled={item.isFixed} onClick={() => openEdit(item)}><EditOutlined /></Button></Tooltip>
          <Popconfirm disabled={item.isFixed} title="删除这个星球？" description="全部消息和附件都将永久删除。" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => void remove(item)}>
            <Tooltip title={item.isFixed ? '内置星球不可删除' : '删除'}><Button variant="ghost" size="sm" iconOnly aria-label="删除" type="button" disabled={item.isFixed}><DeleteOutlined /></Button></Tooltip>
          </Popconfirm>
        </div>
      )
    }
  ];

  const totals = useMemo(() => items.reduce((result, item) => ({ messages: result.messages + item.messageCount, bytes: result.bytes + item.attachmentBytes }), { messages: 0, bytes: 0 }), [items]);

  return (
    <section>
      <div className="mb-4">
        <h2 className="text-lg font-semibold text-foreground">全部聊天室</h2>
        <p className="mt-1 text-xs text-foreground-muted">公开及私密星球共 {items.length} 个 · {totals.messages} 条消息 · 附件 {formatBytes(totals.bytes)}</p>
      </div>
      <Table rowKey="id" loading={loading} columns={columns} dataSource={items} scroll={{ x: 1180 }} pagination={{ pageSize: 20, showTotal: (count) => `共 ${count} 个` }} />

      <Modal title="编辑星球信息" open={Boolean(editing)} onCancel={() => setEditing(null)} onOk={() => void save()} okText="保存" cancelText="取消" confirmLoading={saving} centered destroyOnHidden>
        <div className="grid gap-4">
          <label className="grid gap-1.5"><span className="text-sm font-medium">星球名称</span><Input value={draft.name} maxLength={32} onChange={(event) => setDraft((value) => ({ ...value, name: event.target.value }))} /></label>
          <label className="grid gap-1.5"><span className="text-sm font-medium">描述</span><Input.TextArea value={draft.description} rows={3} maxLength={200} showCount onChange={(event) => setDraft((value) => ({ ...value, description: event.target.value }))} /></label>
          <label className="grid gap-1.5"><span className="text-sm font-medium">标签（逗号分隔）</span><Input value={draft.tags} onChange={(event) => setDraft((value) => ({ ...value, tags: event.target.value }))} /></label>
          <div className="flex items-center justify-between rounded-md bg-surface-inset px-3 py-2.5"><span className="text-sm">私密星球</span><Switch aria-label="私密星球" checked={draft.isPrivate} onChange={(checked) => setDraft((value) => ({ ...value, isPrivate: checked, passwordEnabled: checked ? false : value.passwordEnabled, password: checked ? '' : value.password }))} /></div>
          {!draft.isPrivate && <div className="flex items-center justify-between rounded-md bg-surface-inset px-3 py-2.5"><span className="text-sm">启用密码</span><Switch aria-label="启用密码" checked={draft.passwordEnabled} onChange={(checked) => setDraft((value) => ({ ...value, passwordEnabled: checked, password: checked ? value.password : '' }))} /></div>}
          {!draft.isPrivate && draft.passwordEnabled && <label className="grid gap-1.5"><span className="text-sm font-medium">新密码</span><Input.Password value={draft.password} maxLength={4} placeholder="留空则保留原密码" onChange={(event) => setDraft((value) => ({ ...value, password: event.target.value.replace(/[^A-Za-z0-9]/g, '') }))} /></label>}
          {draft.isPrivate && <p className="rounded-md bg-primary-soft px-3 py-2 text-xs text-primary">私密星球仅创建者、已授权成员和超管可进入，无需密码。</p>}
        </div>
      </Modal>
    </section>
  );
}

type ProfileDraft = {
  userId: string;
  name: string;
  bio: string;
  avatarUrl: string;
  bannerPreset: string;
};

const emptyProfileDraft: ProfileDraft = { userId: '', name: '', bio: '', avatarUrl: '', bannerPreset: 'sunrise' };

function UserDataTable({ refreshToken, onUnauthorized, setNotice }: DataTableProps) {
  const [items, setItems] = useState<AdminProfileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<AdminProfileItem | 'new' | null>(null);
  const [draft, setDraft] = useState<ProfileDraft>(emptyProfileDraft);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await adminRequest<{ items: AdminProfileItem[] }>('/users');
      setItems(result.items);
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized, setNotice]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const openCreate = () => {
    setEditing('new');
    setDraft(emptyProfileDraft);
  };

  const openEdit = (profile: AdminProfileItem) => {
    setEditing(profile);
    setDraft({
      userId: profile.userId,
      name: profile.name,
      bio: profile.bio,
      avatarUrl: profile.avatarUrl,
      bannerPreset: profile.banner.type === 'preset' ? profile.banner.value : '__keep_image'
    });
  };

  const save = async () => {
    if (!editing || saving) return;
    setSaving(true);
    try {
      const banner = editing !== 'new' && draft.bannerPreset === '__keep_image' ? editing.banner : { type: 'preset', value: draft.bannerPreset };
      const body = JSON.stringify({ ...draft, banner });
      if (editing === 'new') await adminRequest('/users', { method: 'POST', body });
      else await adminRequest(`/users/${encodeURIComponent(editing.uuid)}`, { method: 'PATCH', body });
      setEditing(null);
      setNotice({ type: 'success', text: editing === 'new' ? '人员已创建' : '人员信息已更新' });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (profile: AdminProfileItem) => {
    try {
      await adminRequest<void>(`/users/${encodeURIComponent(profile.uuid)}`, { method: 'DELETE' });
      setNotice({ type: 'success', text: `人员“${profile.name}”及关联数据已删除` });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  };

  const columns: TableColumnsType<AdminProfileItem> = [
    { title: '人员', width: 180, render: (_, profile) => <div><div className="font-medium text-foreground">{profile.name} {profile.isSystem && <Tag className="ml-1">系统</Tag>}</div><div className="mt-0.5 font-mono text-xs text-foreground-muted">@{profile.userId}</div></div> },
    { title: 'UUID', dataIndex: 'uuid', width: 285, ellipsis: true, render: (value) => <span className="font-mono text-xs text-foreground-secondary">{value || '系统账户'}</span> },
    { title: '注册 User-Agent', dataIndex: 'userAgent', width: 280, ellipsis: true, render: (value: string) => <Tooltip title={value || '未记录（历史资料或后台创建）'}><span tabIndex={0} className="font-mono text-xs text-foreground-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-2">{value || '未记录'}</span></Tooltip> },
    { title: '个人描述', dataIndex: 'bio', ellipsis: true, render: (value) => <span className="text-foreground-secondary">{value || '—'}</span> },
    { title: '创建时间', dataIndex: 'createdAt', width: 174, render: formatDate },
    { title: '更新时间', dataIndex: 'updatedAt', width: 174, render: formatDate },
    {
      title: '操作',
      fixed: 'right',
      width: 112,
      render: (_, profile) => (
        <div className="flex items-center gap-1">
          <Tooltip title={profile.isSystem ? '系统账户不可编辑' : '编辑'}><Button variant="ghost" size="sm" iconOnly aria-label="编辑" type="button" disabled={profile.isSystem} onClick={() => openEdit(profile)}><EditOutlined /></Button></Tooltip>
          <Popconfirm disabled={profile.isSystem} title="删除这个人员？" description="其创建的星球、星语、评论和媒体文件也会被删除。" okText="删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => void remove(profile)}>
            <Tooltip title={profile.isSystem ? '系统账户不可删除' : '删除'}><Button variant="ghost" size="sm" iconOnly aria-label="删除" type="button" disabled={profile.isSystem}><DeleteOutlined /></Button></Tooltip>
          </Popconfirm>
        </div>
      )
    }
  ];

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-lg font-semibold text-foreground">全部人员</h2><p className="mt-1 text-xs text-foreground-muted">共 {items.length} 个资料账户，包含系统账户</p></div>
        <Button variant="primary" type="button" onClick={openCreate}><PlusOutlined /> 新增人员</Button>
      </div>
      <Table rowKey={(profile) => profile.uuid || profile.userId} loading={loading} columns={columns} dataSource={items} scroll={{ x: 1400 }} pagination={{ pageSize: 20, showTotal: (count) => `共 ${count} 人` }} />

      <Modal title={editing === 'new' ? '新增人员' : '编辑人员信息'} open={Boolean(editing)} onCancel={() => setEditing(null)} onOk={() => void save()} okText="保存" cancelText="取消" confirmLoading={saving} centered destroyOnHidden>
        <div className="grid gap-4">
          <label className="grid gap-1.5"><span className="text-sm font-medium">个人名称</span><Input value={draft.name} maxLength={32} onChange={(event) => setDraft((value) => ({ ...value, name: event.target.value }))} /></label>
          <label className="grid gap-1.5"><span className="text-sm font-medium">专属 ID</span><Input value={draft.userId} maxLength={20} prefix="@" onChange={(event) => setDraft((value) => ({ ...value, userId: event.target.value.replace(/[^A-Za-z0-9]/g, '') }))} /></label>
          <label className="grid gap-1.5"><span className="text-sm font-medium">个人描述</span><Input.TextArea value={draft.bio} rows={3} maxLength={160} showCount onChange={(event) => setDraft((value) => ({ ...value, bio: event.target.value }))} /></label>
          <label className="grid gap-1.5"><span className="text-sm font-medium">头像地址</span><Input value={draft.avatarUrl} placeholder="留空使用默认头像，或填写已有 /uploads/profile/... 地址" onChange={(event) => setDraft((value) => ({ ...value, avatarUrl: event.target.value }))} /></label>
          <div className="grid gap-1.5"><label htmlFor="admin-banner-preset" className="text-body font-medium">背景预设</label><Select id="admin-banner-preset" aria-label="背景预设" value={draft.bannerPreset} onChange={(value) => setDraft((current) => ({ ...current, bannerPreset: value }))} options={[...(draft.bannerPreset === '__keep_image' ? [{ value: '__keep_image', label: '保留现有自定义背景' }] : []), ...([['sunrise', '日出'], ['coral', '珊瑚'], ['aurora', '极光'], ['lagoon', '海湾'], ['violet', '暮紫'], ['midnight', '夜航']] as const).map(([value, label]) => ({ value, label }))]} /></div>
        </div>
      </Modal>
    </section>
  );
}

const doodleTemplateNames: Record<string, string> = {
  'comic-cover': '气泡漫画',
  'instant-film': '斜拍胶片',
  'hero-poster': '主角海报',
  'sticker-book': '贴纸派对',
  'magazine-pop': '潮流杂志',
  'split-zine': '拼贴小志',
  'orbit-badge': '星轨徽章',
  'arcade-ticket': '电玩票根'
};

const doodleThemeNames: Record<string, string> = {
  'sun-pop': '日光波普',
  'berry-zap': '莓果闪电',
  'blue-hour': '蓝调出逃',
  'mint-party': '薄荷派对',
  'lemon-soda': '柠檬汽水',
  'grape-dream': '葡萄梦境',
  'peach-fizz': '蜜桃气泡',
  'night-neon': '霓虹夜游'
};

function DoodleDataTable({ refreshToken, onUnauthorized, setNotice }: DataTableProps) {
  const [items, setItems] = useState<AdminDoodleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ total: 0, pending: 0 });
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await adminRequest<{ items: AdminDoodleItem[]; stats: { total: number; pending: number } }>('/doodles');
      setItems(result.items);
      setStats(result.stats);
      setLoadError('');
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      const message = getErrorMessage(error);
      setLoadError(message);
      setNotice({ type: 'error', text: message });
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized, setNotice]);

  useEffect(() => {
    void load();
  }, [load, refreshToken]);

  const remove = async (item: AdminDoodleItem) => {
    try {
      await adminRequest<void>(`/doodles/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      setNotice({ type: 'success', text: `画镜作品“${item.title}”的原图、成品、审核记录及公开分享已删除` });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  };

  const moderate = async (item: AdminDoodleItem, action: 'approved' | 'rejected') => {
    try {
      await adminRequest(`/doodles/${encodeURIComponent(item.id)}`, { method: 'PATCH', body: JSON.stringify({ action }) });
      setNotice({ type: 'success', text: action === 'approved' ? `画镜作品“${item.title}”已审核通过` : `画镜作品“${item.title}”已驳回，原图、成品及公开分享已撤销` });
      await load();
    } catch (error) {
      handleAuthError(error, onUnauthorized);
      setNotice({ type: 'error', text: getErrorMessage(error) });
    }
  };

  const columns: TableColumnsType<AdminDoodleItem> = [
    {
      title: '原图 / 加工成品',
      width: 190,
      render: (_, item) => {
        if (item.imageState !== 'ready') return <div className={`flex h-[86px] w-[136px] items-center justify-center rounded-lg px-2 text-center text-xs ${item.imageState === 'missing' ? 'bg-warning/10 text-warning' : 'bg-surface-hover text-foreground-muted'}`}>{item.imageState === 'missing' ? '图片文件缺失，请检查存储' : '图片已清理'}</div>;
        const images = [{ id: 'original', url: item.originalUrl, name: `${item.title}原图` }, { id: 'processed', url: item.processedUrl, name: `${item.title}成品` }];
        return <div className="flex gap-2">{images.map((image) => <ImagePreview key={image.id} images={images} imageId={image.id} title="图片审核" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.url} alt={image.name} width={64} height={86} className="h-[86px] w-16 rounded-lg object-cover" />
        </ImagePreview>)}</div>;
      }
    },
    {
      title: '角色卡',
      width: 220,
      render: (_, item) => (
        <div>
          <div className="font-medium text-foreground">{item.title}</div>
          <div className="mt-1 text-xs text-foreground-muted">{doodleTemplateNames[item.template] || item.template} · {doodleThemeNames[item.style] || item.style}</div>
          {item.shares?.map((share) => <a key={share.id} href={share.url} target="_blank" rel="noreferrer" className="mt-1 block break-all text-[11px] text-primary">查看分享链接 · {share.state === 'active' ? '有效' : share.state === 'expired' ? '已过期' : '已删除'}</a>)}
        </div>
      )
    },
    {
      title: '创建者',
      width: 180,
      render: (_, item) => <div><div className="text-foreground">{item.ownerName}</div><div className="font-mono text-xs text-foreground-muted">{item.ownerUserId ? `@${item.ownerUserId}` : item.ownerUuid}</div></div>
    },
    { title: '创建时间', dataIndex: 'createdAt', width: 174, render: formatDate },
    { title: '有效期至', dataIndex: 'expiresAt', width: 174, render: formatDate },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      render: (status: AdminDoodleItem['status'], item) => <div className="flex flex-col items-start gap-1">{status === 'pending' ? <Tag color="processing">待审核</Tag> : status === 'approved' ? <Tag color="success">已通过</Tag> : status === 'rejected' ? <Tag color="error">已驳回</Tag> : status === 'expired' ? <Tag>已过期</Tag> : <Tag>已删除</Tag>}{item.imageState === 'missing' && <Tag color="warning">存储异常</Tag>}</div>
    },
    {
      title: '操作',
      fixed: 'right',
      width: 150,
      render: (_, item) => (
        <div className="flex items-center gap-1">
          <Tooltip title={item.status === 'approved' ? '已审核通过' : '审核通过'}><Button variant="ghost" size="sm" iconOnly aria-label="同意" type="button" disabled={!['pending'].includes(item.status)} onClick={() => void moderate(item, 'approved')}><CheckOutlined /></Button></Tooltip>
          <Popconfirm disabled={!['pending', 'approved'].includes(item.status)} title="驳回并删除这组图片？" description="原图、加工成品及关联的公开分享会立即删除。" okText="驳回删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => void moderate(item, 'rejected')}>
            <Tooltip title={['pending', 'approved'].includes(item.status) ? '驳回并删除图片' : '图片已清理'}><Button variant="ghost" size="sm" iconOnly aria-label="驳回并删除图片" type="button" disabled={!['pending', 'approved'].includes(item.status)}><CloseOutlined /></Button></Tooltip>
          </Popconfirm>
          <Popconfirm title="永久删除这条审核记录？" description="原图、成品及关联的公开分享会同时删除。" okText="永久删除" cancelText="取消" okButtonProps={{ danger: true }} onConfirm={() => void remove(item)}>
            <Tooltip title="永久删除"><Button variant="ghost" size="sm" iconOnly aria-label="删除" type="button"><DeleteOutlined /></Button></Tooltip>
          </Popconfirm>
        </div>
      )
    }
  ];

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-foreground">画镜作品审核</h2>
          <p className="mt-1 text-xs text-foreground-muted">展示每次拍摄的原始图片与当前加工成品，默认保留 30 天，可审核通过、驳回删除或永久删除。</p>
        </div>
        <div className="flex gap-2 text-xs"><Tag color="processing">待审核 {stats.pending}</Tag><Tag>记录 {stats.total}</Tag></div>
      </div>
      {loadError && <Alert className="mb-4" type="error" showIcon message="审核数据加载失败" description={loadError} action={<Button variant="ghost" size="sm" iconOnly type="button" aria-label="重新加载审核数据" title="重新加载" onClick={() => void load()}><ReloadOutlined /></Button>} />}
      <Table rowKey="id" loading={loading} columns={columns} dataSource={items} locale={{ emptyText: loadError ? '审核数据暂时不可用' : '暂无审核记录' }} scroll={{ x: 1050 }} pagination={{ pageSize: 20, showTotal: (count) => `共 ${count} 条` }} />
    </section>
  );
}

function Dashboard({ admin, onLogout, onUnauthorized }: { admin: AdminIdentity; onLogout: () => Promise<void>; onUnauthorized: () => void }) {
  const [tab, setTab] = useState<AdminTab>('cloud');
  const [refreshToken, setRefreshToken] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const tabs: Array<{ key: AdminTab; label: string; icon: React.ReactNode }> = [
    { key: 'cloud', label: '云传数据', icon: <CloudOutlined /> },
    { key: 'rooms', label: '聊天室', icon: <GlobalOutlined /> },
    { key: 'islands', label: '浮岛数据', icon: <Icon name="compass" size="sm" /> },
    { key: 'bottles', label: '漂流瓶举报', icon: <SolutionOutlined /> },
    { key: 'directs', label: '全部私信', icon: <SolutionOutlined /> },
    { key: 'moments', label: '星语管理', icon: <PictureOutlined /> },
    { key: 'access', label: '访问申请', icon: <SolutionOutlined /> },
    { key: 'users', label: '人员数据', icon: <TeamOutlined /> },
    { key: 'push', label: '消息推送', icon: <BellOutlined /> },
    { key: 'doodles', label: '画镜作品', icon: <PictureOutlined /> },
    { key: 'shares', label: '画镜分享链接', icon: <PictureOutlined /> }
  ];

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const verify = () => {
      adminRequest('/session').catch((error) => handleAuthError(error, onUnauthorized));
    };
    const timer = window.setInterval(verify, 30_000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') verify();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [onUnauthorized]);

  return (
    <div className="app-page bg-background">
      <header className="app-sticky-header app-glass-header sticky z-20">
        <div className="app-content-width app-header-row flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary"><SafetyCertificateOutlined /></div>
            <div className="min-w-0"><div className="truncate text-sm font-semibold text-foreground">Soul 管理控制台</div><div className="truncate text-[11px] text-foreground-muted">{admin.displayName} · {admin.username}</div></div>
          </div>
          <div className="flex items-center gap-2">
            <Tooltip title="刷新当前数据"><Button variant="ghost" iconOnly aria-label="刷新" type="button" onClick={() => setRefreshToken((value) => value + 1)}><ReloadOutlined /></Button></Tooltip>
            <ThemeToggle />
            <Button variant="ghost"
              type="button"
              disabled={loggingOut}
              onClick={() => {
                setLoggingOut(true);
                void onLogout().finally(() => setLoggingOut(false));
              }}
            >
              {loggingOut ? <LoadingOutlined /> : <LogoutOutlined />}<span className="hidden sm:inline">退出</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="app-content-width py-5 sm:py-6">
        <Tabs id="admin-content-tabs" panelId="admin-content-panel" className="mb-6" aria-label="后台管理分类" activeKey={tab} onChange={key => setTab(key as AdminTab)}
          items={tabs.map(item => ({ key: item.key, label: <>{item.icon}{item.label}</> }))} />

        {notice && <div className={`mb-5 rounded-md px-4 py-3 text-sm ${notice.type === 'error' ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success'}`}>{notice.text}</div>}

        <Card as="div" padding="none" bodyWrap={false} id="admin-content-panel" role="tabpanel" aria-labelledby={`admin-content-tabs-tab-${tab}`} className="min-w-0 p-4 sm:p-5">
          {tab === 'cloud' && <CloudDataTable refreshToken={refreshToken} onUnauthorized={onUnauthorized} setNotice={setNotice} />}
          {tab === 'bottles' && <BottleReports refreshToken={refreshToken} onUnauthorized={onUnauthorized} />}
          {tab === 'directs' && <DirectDataTable refreshToken={refreshToken} onUnauthorized={onUnauthorized} />}
          {tab === 'moments' && <MomentDataTable refreshToken={refreshToken} onUnauthorized={onUnauthorized} />}
          {tab === 'shares' && <DoodleShareTable refreshToken={refreshToken} onUnauthorized={onUnauthorized} />}
          {tab === 'rooms' && <RoomDataTable refreshToken={refreshToken} onUnauthorized={onUnauthorized} setNotice={setNotice} />}
          {tab === 'islands' && <IslandManagement refreshToken={refreshToken} onUnauthorized={onUnauthorized} setNotice={setNotice} />}
          {tab === 'access' && <RoomAccessTable refreshToken={refreshToken} onUnauthorized={onUnauthorized} setNotice={setNotice} />}
          {tab === 'users' && <UserDataTable refreshToken={refreshToken} onUnauthorized={onUnauthorized} setNotice={setNotice} />}
          {tab === 'push' && <PushManagement refreshToken={refreshToken} onUnauthorized={onUnauthorized} />}
          {tab === 'doodles' && <DoodleDataTable refreshToken={refreshToken} onUnauthorized={onUnauthorized} setNotice={setNotice} />}
        </Card>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const [admin, setAdmin] = useState<AdminIdentity | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    adminRequest<{ admin: AdminIdentity }>('/session')
      .then((result) => setAdmin(result.admin))
      .catch(() => setAdmin(null))
      .finally(() => setChecking(false));
  }, []);

  const logout = async () => {
    try {
      await adminRequest<void>('/session', { method: 'DELETE' });
    } finally {
      setAdmin(null);
    }
  };

  if (checking) {
    return <main className="app-page flex items-center justify-center bg-background text-foreground-secondary"><div className="inline-flex items-center gap-2 text-sm"><LoadingOutlined className="text-primary" /> 正在验证管理员身份...</div></main>;
  }

  if (!admin) return <LoginScreen onLogin={setAdmin} />;
  return <Dashboard admin={admin} onLogout={logout} onUnauthorized={() => setAdmin(null)} />;
}
