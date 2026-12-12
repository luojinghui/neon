'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { BottleDialog } from '../bottle/BottleDialog';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Button, buttonClassName } from '@/components/ui/button';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { MessageOutlined, ReloadOutlined, SearchOutlined, StarOutlined, UserAddOutlined } from '@ant-design/icons';
import { Badge, Tag } from '@/components/ui/display';
import { useRef, useState } from 'react';
import { createProfileHref } from '../profile/navigation';
import { getProfileAvatar } from '../profile/types';
import { ContactActions } from './ContactActions';
import { refreshSocial, useSocialStore } from './client';

export function SocialPanel({ section }: { section: 'messages' | 'friends' }) {
  const router = useRouter();
  const { conversations, notifications, favorites, error, ready } = useSocialStore();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [dialog, setDialog] = useState<string>();
  const [queries, setQueries] = useState({ messages: '', friends: '' });
  const [userId, setUserId] = useState('');
  const [findUserOpen, setFindUserOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const userIdInput = useRef<HTMLInputElement>(null);
  const isFriends = section === 'friends';
  const query = queries[section];
  const search = query.trim().toLowerCase();
  const today = new Date().toDateString();
  const items = [
    ...conversations.filter(c => c.peer).map(c => ({
      id: c.id, direct: c, unread: c.unreadCount, time: Date.parse(c.lastMessageAt || c.createdAt),
      tag: c.fromBottle ? '瓶友私信' : '私信', title: c.peer.name,
      preview: !c.lastMessage ? '开始聊天吧' : c.lastMessage.type === 'text' ? c.lastMessage.content :
        `[${c.lastMessage.type === 'file' ? '文件' : '图片'}] ${c.lastMessage.content}`
    })),
    ...notifications.map(n => ({
      id: n.id, direct: null, unread: Number(n.unread), time: n.time,
      tag: '漂流瓶', title: '收到回信', preview: n.preview
    }))
  ].filter(item => (!unreadOnly || item.unread)
    && `${item.tag} ${item.title} ${item.direct?.peer.userId || ''} ${item.preview}`.toLowerCase().includes(search))
    .sort((a, b) => b.time - a.time);
  const friends = favorites.filter((item) => `${item.name} ${item.userId}`.toLowerCase().includes(search));
  const handleRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try { await refreshSocial(); }
    finally { setRefreshing(false); }
  };

  return <section className="pt-5" aria-label={section === 'messages' ? '我的消息列表' : '我的好友收藏'}>
    {!isFriends && dialog !== undefined && <BottleDialog initialId={dialog || undefined} close={() => setDialog(undefined)} />}
    <div className="mb-2 flex items-center gap-1 min-[360px]:gap-2 sm:gap-4">
      <div className="min-w-0 flex-1 sm:max-w-72">
        <Input prefix={isFriends ? <SearchOutlined aria-hidden="true" /> : undefined} allowClear
          type="search"
          aria-label={isFriends ? '搜索好友昵称或 ID' : '搜索类型、昵称、ID 或最近消息'}
          placeholder={isFriends ? '搜索好友' : '搜索消息'}
          value={query}
          onChange={(event) => setQueries((current) => ({ ...current, [section]: event.target.value }))}
        />
      </div>
      {!isFriends && <Checkbox size="sm" checked={unreadOnly} onChange={e => setUnreadOnly(e.target.checked)}>只看未读</Checkbox>}
      <div className="ml-auto flex shrink-0 items-center gap-1">
        {!isFriends && <Button variant="ghost" size="sm" aria-label="漂流记录" title="漂流记录" aria-haspopup="dialog"
          icon={<Icon name="history" />} onClick={() => setDialog('')}>
          <span className="hidden sm:inline">漂流记录</span>
        </Button>}
        {isFriends && <Button variant="primary"
          type="button"
          aria-haspopup="dialog"
          onClick={() => { setUserId(''); setFindUserOpen(true); }} className="inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <UserAddOutlined aria-hidden="true" />找朋友
        </Button>}
        <Button variant="ghost" iconOnly
          type="button"
          aria-label={isFriends ? '刷新好友收藏' : '刷新消息'}
          title="刷新"
          disabled={refreshing}
          onClick={() => void handleRefresh()} className="inline-flex w-9 items-center justify-center"
        >
          <ReloadOutlined spin={refreshing} aria-hidden="true" />
        </Button>
      </div>
    </div>
    {isFriends && <Modal
      title="找朋友"
      open={findUserOpen}
      onCancel={() => setFindUserOpen(false)}
      afterOpenChange={(open) => { if (open) userIdInput.current?.focus(); }}
      footer={null}
      centered
      destroyOnHidden
      width={400}
    >
      <p className="mb-4 text-sm text-foreground-muted">输入对方的用户 ID，前往主页收藏或发私信。</p>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!userId.trim()) return;
        setFindUserOpen(false);
        router.push(createProfileHref(userId.trim(), { returnTo: '/profile' }));
      }}>
        <label htmlFor="social-user-id" className="mb-2 block text-sm font-medium text-foreground">用户 ID</label>
        <Input
          ref={userIdInput}
          id="social-user-id"
          placeholder="输入用户 ID"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
        />
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={() => setFindUserOpen(false)}>取消</Button>
          <Button variant="primary" type="submit" disabled={!userId.trim()}>查看主页</Button>
        </div>
      </form>
    </Modal>}
    {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
    {!ready && !error && <p role="status" className="py-6 text-sm text-foreground-muted">正在加载…</p>}
    {section === 'messages' ? <div className="divide-y divide-border">
      {items.map(item => {
        const date = new Date(item.time);
        const timestamp = date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const row = <span className="flex min-w-0 flex-1 items-center gap-2 py-2 text-left sm:gap-3">
          {item.direct ? <Image src={getProfileAvatar(item.direct.peer)} alt="" width={44} height={44} unoptimized className="size-10 shrink-0 rounded-full bg-surface-inset object-cover sm:size-11" />
            : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-soft text-primary sm:size-11"><Icon name="inbox" size="lg" /></span>}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-body font-medium text-foreground">{item.title}</span>
              <Tag className="shrink-0" color={item.direct ? 'default' : 'processing'}>{item.tag}</Tag>
              <time className="ml-auto shrink-0 text-caption font-normal text-foreground-muted" title={timestamp}>
                <span className="hidden sm:inline">{timestamp}</span>
                <span className="sm:hidden">{date.toDateString() === today
                  ? date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
                  : date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' })}</span>
              </time>
            </span>
            <span className="mt-1 flex items-center gap-2">
              <span className="flex-1 truncate text-body font-normal text-foreground-muted">{item.preview}</span>
              {item.unread > 0 && <Badge count={item.unread} />}
            </span>
          </span>
        </span>;
        return <div key={`${item.direct ? 'direct' : 'bottle'}:${item.id}`}>
          {item.direct
            ? <Link href={`/soul/${encodeURIComponent(item.id)}`} className={buttonClassName({ block: true, variant: 'ghost' })}>{row}</Link>
            : <Button block variant="ghost" aria-haspopup="dialog" onClick={() => setDialog(item.id)}>{row}</Button>}
        </div>;
      })}
      {ready && items.length === 0 && <div className="flex flex-col items-center py-10 text-center">
        <MessageOutlined className="mb-3 text-2xl text-foreground-muted/60" aria-hidden="true" />
        <p className="text-body text-foreground-secondary">{search ? '没有匹配的消息' : unreadOnly ? '没有未读消息' : '暂无消息'}</p>
        <p className="mt-2 text-caption text-foreground-muted">{unreadOnly ? '取消“只看未读”可查看已读消息。' : search ? '换个关键词试试。' : '可以在对方主页发私信，或去海边扔个漂流瓶。'}</p>
      </div>}
    </div> : <div className="divide-y divide-border">
      {friends.map((contact) => <div key={contact.publicKey} className="flex items-center gap-3 py-4">
        <Link href={createProfileHref(contact.userId, { publicKey: contact.publicKey, returnTo: '/profile' })} className="flex min-w-0 flex-1 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Image src={getProfileAvatar(contact)} alt="" width={44} height={44} unoptimized className="h-11 w-11 shrink-0 rounded-full bg-surface-inset object-cover" />
          <div className="min-w-0"><p className="truncate text-sm font-medium">{contact.name}</p><p className="mt-1 truncate text-xs text-foreground-muted">@{contact.userId}</p></div>
        </Link>
        <ContactActions contact={contact} compact />
      </div>)}
      {ready && friends.length === 0 && <div className="flex flex-col items-center py-10 text-center">
        <StarOutlined className="mb-3 text-2xl text-foreground-muted/60" aria-hidden="true" />
        <p className="text-sm text-foreground-secondary">{search ? '没有匹配的好友' : '把同频的人，留在身边'}</p>
        <p className="mt-2 text-xs text-foreground-muted">{search ? '试试好友的昵称或 ID。' : '在对方主页点亮收藏，下次相遇更容易。'}</p>
      </div>}
    </div>}
  </section>;
}
