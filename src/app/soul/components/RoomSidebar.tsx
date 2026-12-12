'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Dropdown } from '@/components/ui/dropdown';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';
import { soulChat, type ChatRoom } from '../core';
import { useSoulStore } from '../store';
import { CreateRoomModal } from './CreateRoomModal';
import { SearchRoomModal } from './SearchRoomModal';

const TONES = ['primary', 'info', 'accent', 'success', 'warning'] as const;

function toneOf(room: ChatRoom) {
  const hash = Array.from(room.id).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return TONES[hash % TONES.length];
}

function activityLabel(room: ChatRoom): string {
  const stamp = Date.parse(room.lastMessageAt || '');
  if (!Number.isFinite(stamp)) return '';
  const now = new Date();
  const time = new Date(stamp);
  if (now.toDateString() === time.toDateString()) return time.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false });
  const days = Math.floor((now.setHours(0, 0, 0, 0) - new Date(stamp).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 1) return '昨天';
  if (days < 7) return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][time.getDay()];
  return time.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

function RoomAvatar({ room }: { room: ChatRoom }) {
  const tone = toneOf(room);
  return (
    <span
      aria-hidden="true"
      className="flex size-12 shrink-0 items-center justify-center rounded-full text-title font-semibold"
      style={{ background: `hsl(var(--${tone}-soft))`, color: `hsl(var(--${tone}))` }}
    >
      {Array.from(room.name.trim())[0] || '星'}
    </span>
  );
}

type Props = { activeId: string; className?: string };

export function RoomSidebar({ activeId, className = '' }: Props) {
  const router = useRouter();
  const rooms = useSoulStore((state) => state.rooms);
  const state = useSoulStore((store) => store.roomsState);
  const error = useSoulStore((store) => store.roomsError);
  const connected = useSoulStore((store) => store.connectionState === 'connected');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState(false);
  const [form, setForm] = useState<ChatRoom | 'new' | null>(null);
  const [menuId, setMenuId] = useState('');
  const [deleting, setDeleting] = useState<ChatRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');

  const visible = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return rooms;
    return rooms.filter((room) => `${room.name} ${room.description} ${room.code}`.toLowerCase().includes(keyword));
  }, [rooms, query]);

  const enter = (room: ChatRoom) => router.push(`/soul/${encodeURIComponent(room.id)}`);

  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    setFailure('');
    try {
      const id = deleting.id;
      await soulChat.deleteRoom(id);
      setDeleting(null);
      if (id === activeId) router.replace('/soul');
    } catch (reason) { setFailure(reason instanceof Error ? reason.message : '删除失败，请重试'); }
    finally { setBusy(false); }
  }

  return (
    <aside className={`min-h-0 w-full shrink-0 flex-col border-border bg-background lg:w-[21rem] lg:border-r xl:w-[23rem] ${className}`} aria-label="星球列表">
      <header className="app-header-row flex shrink-0 items-center gap-2 px-3">
        <Link href="/" replace className="inline-flex size-9 items-center justify-center rounded-full text-foreground-secondary hover:bg-surface-hover" aria-label="返回首页">
          <Icon name="left" />
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-body-lg font-semibold">星球</h1>
        <Button size="sm" variant="ghost" iconOnly icon={<Icon name="search" />} disabled={!connected} aria-label="通过代码加入星球" onClick={() => setSearch(true)} />
        <Button size="sm" variant="ghost" iconOnly icon={<Icon name="plus" />} disabled={!connected} aria-label="创建星球" onClick={() => setForm('new')} />
        <ProfileShortcut returnTo="/soul" />
        <ThemeToggle />
      </header>

      <div className="shrink-0 px-3 pb-2">
        <Input prefix={<Icon name="search" />} allowClear value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索星球" aria-label="筛选星球" />
      </div>

      <Link href="/bottle" className="mx-3 mb-3 flex items-center gap-3 rounded-lg bg-gradient-to-r from-info/10 to-primary-soft px-4 py-2 text-foreground hover:bg-surface-hover">
        <Image unoptimized src="/bottle.svg" alt="" width={32} height={50} className="rotate-[28deg]" />
        <span className="flex-1 font-medium">漂流瓶<span className="block text-caption text-foreground-secondary">向陌生人寄一封匿名信</span></span>
        <Icon name="right" />
      </Link>
      <nav className="chat-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-4" aria-label="星球会话">
        {error && state !== 'ready' && (
          <div role="status" className="flex items-center gap-3 px-2 py-4 text-body text-foreground-secondary">
            {error}<Button size="sm" onClick={() => void soulChat.initList()}>重试</Button>
          </div>
        )}
        {(state === 'idle' || state === 'loading') && rooms.length === 0 && !error && (
          <ul aria-hidden="true" className="grid gap-1">
            {[0, 1, 2, 3, 4].map((index) => (
              <li key={index} className="flex items-center gap-3 rounded-lg px-2 py-2">
                <span className="size-12 shrink-0 animate-pulse rounded-full bg-surface-hover" />
                <span className="grid flex-1 gap-2"><span className="h-3 w-1/2 animate-pulse rounded bg-surface-hover" /><span className="h-3 w-3/4 animate-pulse rounded bg-surface-hover" /></span>
              </li>
            ))}
          </ul>
        )}
        {state === 'ready' && visible.length === 0 && (
          <p className="px-3 py-8 text-center text-body text-foreground-secondary">
            {query ? '没有匹配的星球' : '还没有星球，点右上角创建一个吧。'}
          </p>
        )}
        <ul className="grid gap-0.5">
          {visible.map((room) => {
            const active = room.id === activeId;
            const time = activityLabel(room);
            const online = room.onlineCount || 0;
            return (
              <li key={room.id} className="group relative">
                <Link
                  href={`/soul/${encodeURIComponent(room.id)}`}
                  prefetch={false}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-3 rounded-lg px-2 py-2 transition-colors ${active ? 'bg-primary-soft' : 'hover:bg-surface-hover'}`}
                >
                  <RoomAvatar room={room} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-body font-medium text-foreground">{room.name}</span>
                      {room.isPrivate && <Icon name="lock" size="sm" label="私密" className="shrink-0 text-foreground-muted" />}
                      {time && <time className="ml-auto shrink-0 text-caption text-foreground-muted">{time}</time>}
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-caption text-foreground-secondary">{room.description || (room.isPrivate ? '私密星球' : '公共星球')}</span>
                      {room.isOwner && room.pendingRequestCount > 0 && (
                        <span className="shrink-0 rounded-full bg-primary px-1.5 text-caption text-primary-foreground" aria-label={`${room.pendingRequestCount} 条加入申请`}>{room.pendingRequestCount}</span>
                      )}
                      {online > 0 && <span className="flex shrink-0 items-center gap-1 text-caption text-success"><span className="size-1.5 rounded-full bg-success" aria-hidden="true" />{online}</span>}
                    </span>
                  </span>
                </Link>
                {room.isOwner && (
                  <div className="absolute right-2 top-1/2 hidden -translate-y-1/2 group-focus-within:block group-hover:block">
                    <Dropdown placement="bottomRight" open={menuId === room.id} onOpenChange={(open) => setMenuId(open ? room.id : '')} aria-label="星球管理" items={[
                      { key: 'edit', icon: <Icon name="edit" />, label: '编辑星球', onClick: () => setForm(room) },
                      { key: 'delete', icon: <Icon name="trash" />, label: '删除星球', danger: true, onClick: () => { setFailure(''); setDeleting(room); } }
                    ]}>
                      <Button size="sm" variant="outline" iconOnly icon={<Icon name="more" />} aria-label={`管理星球：${room.name}`} aria-expanded={menuId === room.id} />
                    </Dropdown>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <CreateRoomModal open={form !== null} room={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={(room) => { setForm(null); if (form === 'new') enter(room); }} />
      <SearchRoomModal open={search} onClose={() => setSearch(false)} onJoin={enter} />
      <Modal title="删除星球" open={Boolean(deleting)} onCancel={() => { if (!busy) setDeleting(null); }} footer={null} width={420}>
        <p className="text-body text-foreground-secondary">确定删除“{deleting?.name}”吗？星球和全部聊天记录都会被永久移除。</p>
        {failure && <p role="alert" className="mt-2 text-body text-danger">{failure}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <Button disabled={busy} onClick={() => setDeleting(null)}>取消</Button>
          <Button variant="primary" loading={busy} onClick={remove}>确认删除</Button>
        </div>
      </Modal>
    </aside>
  );
}
