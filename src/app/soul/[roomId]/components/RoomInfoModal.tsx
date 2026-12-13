'use client';

import { ConversationActions } from '../../components/ConversationActions';
import { CreateRoomModal } from '../../components/CreateRoomModal';
import { ContactActions } from '@/app/social/ContactActions';

import { Button } from '@/components/ui/button';
import { createProfileHref } from '@/app/profile/navigation';
import Link from 'next/link';
import { ContactAvatar } from '@/app/social/ContactAvatar';
import { Icon } from '@/components/ui/icon';
import { PlanetIllustration } from '@/components/ui/planet-illustration';
import { message } from '@/components/ui/message';
import {
  CheckOutlined,
  CloseOutlined,
  CopyOutlined,
  LoadingOutlined,
  ReloadOutlined,
  ShareAltOutlined,
  UserDeleteOutlined
} from '@ant-design/icons';
import { Tag } from '@/components/ui/display';
import { Modal } from '@/components/ui/modal';
import { Popconfirm } from '@/components/ui/popconfirm';
import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
import { soulChat } from '../../core';
import { RoomMembersSection, RoomNoticeSection } from './RoomGovernancePanel';
import { Tabs } from '@/components/ui/tabs';
import type { ChatRoom, RoomAccessManagement, RoomAccessRecord } from '../../core/types';

type Props = {
  room: ChatRoom | null;
  open: boolean;
  onClose: () => void;
};

type ShareState = 'idle' | 'shared' | 'copied' | 'error';

function formatCreatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '未知';
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString('zh-CN', { hour12: false });
}

function Applicant({ record, actions }: { record: RoomAccessRecord; actions?: React.ReactNode }) {
  const status =
    record.status === 'pending' ? <Tag color="gold">待处理</Tag>
      : record.status === 'rejected' ? <Tag color="red">{record.attemptCount >= 5 ? '已达上限' : '已拒绝'}</Tag>
        : record.status === 'revoked' ? <Tag>已撤权</Tag>
          : record.source === 'invite' ? <Tag color="blue">邀请加入</Tag>
            : <Tag color="green">已同意</Tag>;
  return (
    <div className="flex flex-wrap items-center gap-3 py-3">
      {record.requesterAvatarUrl ? (
        <Image src={record.requesterAvatarUrl} alt="" width={36} height={36} className="h-9 w-9 rounded-full object-cover" />
      ) : (
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">{record.requesterName.slice(0, 1)}</div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5"><span className="truncate text-sm font-medium text-foreground">{record.requesterName}</span>{status}</div>
        {record.note && <p className="break-words text-body">{record.note}</p>}
        <div className="mt-0.5 truncate text-xs text-foreground-muted">@{record.requesterUserId} · 申请 {record.attemptCount} 次 · {formatDateTime(record.updatedAt)}</div>
      </div>
      {actions && <div className="flex shrink-0 gap-1.5">{actions}</div>}
    </div>
  );
}

export function RoomInfoModal({ room, open, onClose }: Props) {
  const [shareState, setShareState] = useState<ShareState>('idle');
  const [idCopied, setIdCopied] = useState(false);
  const [management, setManagement] = useState<RoomAccessManagement | null>(null);
  const [managementLoading, setManagementLoading] = useState(false);
  const [managementError, setManagementError] = useState('');
  const [actingId, setActingId] = useState('');
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState('overview');

  const loadManagement = useCallback(async () => {
    if (!room?.isPrivate || !room.isCreator) return;
    setManagementLoading(true);
    setManagementError('');
    try {
      setManagement(await soulChat.getRoomAccessManagement());
    } catch (error) {
      setManagementError(error instanceof Error ? error.message : '访问数据加载失败');
    } finally {
      setManagementLoading(false);
    }
  }, [room?.isCreator, room?.isPrivate]);

  useEffect(() => {
    if (!open) return;
    setShareState('idle');
    setIdCopied(false);
    setManagement(null);
    setManagementError('');
    void loadManagement();
  }, [loadManagement, open, room?.id, room?.pendingRequestCount]);

  useEffect(() => {
    setTab('overview');
  }, [open, room?.id]);

  const buildShareUrl = () => {
    if (!room) return '';
    const url = new URL(`/soul/${encodeURIComponent(room.id)}`, window.location.origin);
    return url.href;
  };

  const handleShare = async () => {
    if (!room) return;
    const url = buildShareUrl();
    try {
      if (navigator.share) {
        await navigator.share({ title: room.name, text: room.description || `邀请你加入群组“${room.name}”`, url });
        setShareState('shared');
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareState('copied');
      } else {
        setShareState('error');
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setShareState('error');
    }
  };

  const copyRoomId = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setIdCopied(true);
    } catch {
      message.error('无法复制群号，请手动复制');
    }
  };

  const decide = async (record: RoomAccessRecord, decision: 'approved' | 'rejected') => {
    setActingId(record.id);
    setManagementError('');
    try {
      setManagement(await soulChat.decideRoomAccess(record.requesterId, decision));
    } catch (error) {
      setManagementError(error instanceof Error ? error.message : '申请处理失败');
    } finally {
      setActingId('');
    }
  };

  const revoke = async (record: RoomAccessRecord) => {
    setActingId(record.id);
    setManagementError('');
    try {
      setManagement(await soulChat.revokeRoomAccess(record.requesterId));
    } catch (error) {
      setManagementError(error instanceof Error ? error.message : '撤销授权失败');
    } finally {
      setActingId('');
    }
  };

  if (room?.kind === 'direct' && room.peer) {
    const { peer } = room;
    return (
      <Modal open={open} title="聊天详情" centered width={480} footer={null} onCancel={onClose}>
        <div className="mb-4 flex items-center gap-3 rounded-lg bg-surface-inset p-3">
          <Link className="flex min-w-0 flex-1 items-center gap-3" aria-label={'查看' + peer.name + '的个人主页'}
            href={createProfileHref(peer.userId, { publicKey: peer.publicKey, returnTo: '/soul/' + room.id })}>
            <ContactAvatar name={peer.name} src={peer.avatarUrl} size={48} />
            <span className="grid min-w-0 gap-0.5">
              <span className="truncate text-body-lg font-semibold">{peer.name}</span>
              <span className="truncate text-caption text-foreground-muted">@{peer.userId}</span>
            </span>
            <Icon name="right" size="sm" className="text-foreground-muted" />
          </Link>
          <ContactActions contact={peer} showMessage={false} compact />
        </div>
        <ConversationActions id={room.id} name={room.name} direct owner={false} active close={onClose} />
      </Modal>
    );
  }
  const manageable = room?.isCreator === true;
  const tabs = room ? [
    { key: 'overview', label: '概览' },
    { key: 'members', label: '成员' },
    ...(manageable ? [{ key: 'manage', label: <span className="inline-flex items-center gap-1.5">管理{(management?.pendingCount ?? room.pendingRequestCount) > 0 && <span className="h-1.5 w-1.5 rounded-full bg-danger" aria-label="有待处理申请" />}</span> }] : [])
  ] : [];

  const title = room && (
    <div className="flex items-center gap-3">
      <PlanetIllustration variant={room.isPrivate ? 'satellite' : 'planet'} />
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-title font-semibold">{room.name}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 text-caption font-normal text-foreground-muted">
          {room.memberCount != null && <span>{room.memberCount} 人</span>}
          <span>{room.hidden ? '仅链接或群号' : '公开可搜'}</span>
          <span>{room.isPrivate ? '申请加入' : '直接加入'}</span>
        </div>
      </div>
    </div>
  );

  return (
    <Modal title={title} open={open && Boolean(room)} onCancel={onClose} footer={null} centered destroyOnHidden width={520}>
      {room && (
        <>
          <div className="sticky top-0 z-10 bg-surface pb-4">
            <Tabs block items={tabs} activeKey={tab} onChange={setTab} aria-label="群组信息分类" />
          </div>
          <div key={tab} className="min-w-0 min-h-[min(540px,calc(var(--dialog-viewport-height,100dvh)-12rem))]">
            {tab === 'overview' && (
              <ConversationActions id={room.id} name={room.name} direct={false} owner={room.isCreator} active close={onClose}>
                <section className="grid gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-body font-semibold">群组资料</h3>
                    <Button variant="ghost" size="sm" onClick={() => void handleShare()} icon={<ShareAltOutlined />}>
                      {shareState === 'shared' ? '已分享' : shareState === 'copied' ? '链接已复制' : '分享群组'}
                    </Button>
                  </div>
                  {shareState === 'error' && <p role="alert" className="text-caption text-danger">分享失败，请稍后重试。</p>}
                  {room.description && <p className="whitespace-pre-wrap break-words text-body text-foreground-secondary">{room.description}</p>}
                  <div className="flex flex-wrap items-center gap-1 text-caption text-foreground-secondary">
                    <span data-selectable>群号 {room.code}</span>
                    <Button variant="ghost" size="sm" onClick={() => void copyRoomId()} aria-label={idCopied ? '已复制群号' : '复制群号'}
                      icon={idCopied ? <CheckOutlined /> : <CopyOutlined />} />
                  </div>
                  <p className="break-words text-caption text-foreground-muted">{room.owner.name} 创建于 {formatCreatedAt(room.createdAt)}</p>
                </section>
                <RoomNoticeSection room={room} />
              </ConversationActions>
            )}
            {tab === 'members' && <RoomMembersSection room={room} open={open} />}
            {tab === 'manage' && manageable && (
              <>
                <Button block align="start" size="lg" icon={<Icon name="edit" />} onClick={() => setEditing(true)}>编辑群组</Button>
                <CreateRoomModal open={editing} room={room} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} />
                {room.isPrivate && room.isCreator && (
                  <section className="mt-6 border-t border-border pt-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><h3 className="text-sm font-semibold text-foreground">访问申请与成员</h3><p className="mt-0.5 text-xs text-foreground-muted">待处理 {management?.pendingCount ?? room.pendingRequestCount} 人 · 已授权 {management?.members.length ?? 0} 人</p></div>
                      <Button size="sm" variant="outline" type="button" disabled={managementLoading} onClick={() => void loadManagement()} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"><ReloadOutlined className={managementLoading ? 'animate-spin' : ''} />刷新</Button>
                    </div>
                    {managementLoading && !management ? <div className="py-8 text-center text-sm text-foreground-muted"><LoadingOutlined className="mr-2" />加载中...</div> : (
                      <>
                        <div className="mt-4"><div className="mb-2 text-xs font-medium text-foreground-muted">申请记录</div><div className="grid gap-2">
                          {management?.applications.length ? management.applications.map((record) => <Applicant key={record.id} record={record} actions={record.status === 'pending' ? <><Button size="sm" aria-label="同意" variant="ghost" iconOnly type="button" disabled={actingId === record.id} onClick={() => void decide(record, 'approved')} className="inline-flex h-8 w-8 items-center justify-center" title="同意"><CheckOutlined /></Button><Button size="sm" aria-label="拒绝" variant="ghost" iconOnly type="button" disabled={actingId === record.id} onClick={() => void decide(record, 'rejected')} className="inline-flex h-8 w-8 items-center justify-center" title="拒绝"><CloseOutlined /></Button></> : undefined} />) : <div className="rounded-md bg-surface-inset px-3 py-5 text-center text-sm text-foreground-muted">暂无申请记录</div>}
                        </div></div>
                        <div className="mt-4"><div className="mb-2 text-xs font-medium text-foreground-muted">已授权成员</div><div className="grid gap-2">
                          {management?.members.length ? management.members.map((record) => <Applicant key={record.id} record={record} actions={<Popconfirm title="删除该成员的访问权限？" description="如果对方正在聊天室，将被立即移出。" okText="删除授权" cancelText="取消" onConfirm={() => void revoke(record)}><Button size="sm" aria-label="删除授权" variant="ghost" iconOnly type="button" disabled={actingId === record.id} className="inline-flex h-8 w-8 items-center justify-center" title="删除授权"><UserDeleteOutlined /></Button></Popconfirm>} />) : <div className="rounded-md bg-surface-inset px-3 py-5 text-center text-sm text-foreground-muted">暂无已授权成员</div>}
                        </div></div>
                      </>
                    )}
                    {managementError && <p className="mt-3 text-xs text-danger">{managementError}</p>}
                  </section>
                )}
              </>
            )}
          </div>
        </>
      )}
    </Modal>
  );
}
