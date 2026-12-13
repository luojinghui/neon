'use client';

import { useSoulStore } from '../store';
import { isPublicPlanet } from '../core/roomListCache';
import { ContactAvatar } from '@/app/social/ContactAvatar';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BellOutlined, PushpinOutlined, TeamOutlined } from '@ant-design/icons';
import { TopBarActions, TopBarBack } from '@/components/topbar';
import { message } from '@/components/ui/message';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';
import { Dropdown, type DropdownEntry } from '@/components/ui/dropdown';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';
import { useCurrentProfile } from '@/app/profile/useCurrentProfile';
import { getProfileAvatar } from '@/app/profile/types';
import { createProfileHref } from '@/app/profile/navigation';
import { refreshSocial, useSocialStore, socialAction, openDirect } from '@/app/social/client';
import { AddUserModal } from './AddUserModal';
import { CreateRoomModal } from './CreateRoomModal';
import { ConversationActions } from './ConversationActions';

type Group = { id: string; name: string; description: string; joined: boolean; isPrivate: boolean; memberCount: number };
type Panel = 'create' | 'groups' | 'people' | 'add';
const filters = [
  { key: 'all', label: '全部' },
  { key: 'direct', label: '私信' },
  { key: 'planet', label: '群聊' }
];

function timestamp(time: number) {
  const date = new Date(time);
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleDateString('zh-CN', { month: 'numeric', day: 'numeric' });
}

export function RoomSidebar({ activeId, className }: { activeId: string; className?: string }) {
  const router = useRouter();
  const profile = useCurrentProfile();
  const { conversations, favorites, error, ready } = useSocialStore();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [unread, setUnread] = useState(false);
  const [panel, setPanel] = useState<Panel>();
  const [lookup, setLookup] = useState('');
  const [groups, setGroups] = useState<Group[]>([]);
  const [failure, setFailure] = useState('');
  const [loading, setLoading] = useState(false);
  const [selected, select] = useState('');
  const item = conversations.find((c) => c.id === selected);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pressed = useRef(false);
  const stop = () => clearTimeout(timer.current);
  const origin = useRef({ x: 0, y: 0 });
  useEffect(() => stop, []);
  const key = query.toLowerCase().trim();
  const rooms = useSoulStore(state => state.rooms);
  // Until social:list arrives, show only the user's cached public groups.
  const source: typeof conversations = ready || conversations.length ? conversations : rooms.filter(isPublicPlanet).map(room => ({
    id: room.id, kind: 'planet', name: room.name, code: room.code, peer: null, owner: room.isCreator,
    time: Date.parse(room.lastMessageAt || room.createdAt), preview: room.description, unreadCount: 0
  }));
  const visible = source.filter(
    (c) => (filter === 'all' || c.kind === filter) && (!unread || c.unreadCount) && [c.name, c.code, c.peer?.userId, c.preview].join(' ').toLowerCase().includes(key)
  );
  const open = (next: Panel) => {
    setFailure('');
    setLookup(query);
    setPanel(next);
  };
  useEffect(() => {
    if (panel !== 'groups' || !ready) return;
    let active = true;
    const delay = setTimeout(async () => {
      setLoading(true);
      try {
        const query = lookup.trim().match(/\/soul\/([\w-]+)/)?.[1] || lookup.trim();
        const result = await socialAction<Group[]>('rooms:discover', { query });
        if (active) {
          setGroups(result);
          setFailure('');
        }
      } catch (e) {
        if (active) setFailure((e as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(delay);
    };
  }, [lookup, panel, ready]);
  const enter = (id: string) => {
    setPanel(undefined);
    router.push('/soul/' + encodeURIComponent(id));
  };
  const choices: DropdownEntry[] = [
    { key: 'people', label: '发起聊天', onClick: () => open('people') },
    { key: 'add', label: '添加用户', onClick: () => open('add') },
    { key: 'groups', label: '加入群组', onClick: () => open('groups') },
    { key: 'create', label: '创建群组', onClick: () => open('create') },
    { type: 'group', key: 'discover', items: [{ key: 'bottle', label: '漂流瓶', href: '/bottle' }] }
  ];
  return (
    <aside className={'min-h-0 w-full shrink-0 flex-col border-border bg-background lg:w-[22rem] lg:border-r xl:w-[24rem] ' + className} aria-label="聊天列表">
      <header className="app-header-row flex shrink-0 items-center gap-2 px-3">
        <TopBarBack />
        <h1 className="text-title font-semibold">星球</h1>
        <div className="min-w-0 flex-1">
          <TopBarActions
            primaryAction={
              <Dropdown items={choices} placement="bottomRight" aria-label="新建">
                <Button variant="ghost" iconOnly aria-label="新建聊天或群组" icon={<Icon name="plus" />} />
              </Dropdown>
            }
            right={<><ProfileShortcut returnTo="/soul" /><ThemeToggle /></>}
          />
        </div>
      </header>
      <div className="px-3 pb-2">
        <Input prefix={<Icon name="search" />} allowClear value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索聊天、用户 ID 或群号" aria-label="搜索聊天" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <Tabs size="sm" items={filters} activeKey={filter} onChange={setFilter} aria-label="聊天类型" />
          <Checkbox size="sm" checked={unread} onChange={(e) => setUnread(e.target.checked)}>
            只看未读
          </Checkbox>
        </div>
      </div>
      <nav className="chat-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-4" aria-label="会话">
        {error && (
          <p role="alert">
            {error} <Button onClick={() => void refreshSocial()}>重试</Button>
          </p>
        )}
        {!ready && !source.length && !error && <p className="p-4 text-foreground-muted">正在连接…</p>}
        {visible.map((c) => (
          <div
            key={c.id}
            className={'group flex items-center rounded-lg ' + (activeId === c.id ? 'bg-sidebar-active text-foreground' : 'hover:bg-surface-hover')}
            onContextMenu={(e) => {
              e.preventDefault();
              select(c.id);
            }}
          >
            <Link
              href={'/soul/' + c.id}
              prefetch={false}
              aria-current={activeId === c.id ? 'page' : undefined}
              onPointerDown={(e) => {
                pressed.current = false;
                origin.current = { x: e.clientX, y: e.clientY };
                if (e.pointerType === 'touch')
                  timer.current = setTimeout(() => {
                    pressed.current = true;
                    select(c.id);
                  }, 550);
              }}
              onPointerUp={stop}
              onPointerCancel={stop}
              onPointerMove={(e) => {
                if (Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 10) stop();
              }}
              onClick={(e) => {
                if (pressed.current) e.preventDefault();
              }}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-3"
            >
              {c.peer ? (
                <ContactAvatar name={c.name} src={getProfileAvatar(c.peer)} size={48} />
              ) : (
                <span className="grid size-12 shrink-0 place-items-center rounded-lg bg-primary-soft text-title font-semibold text-primary">{Array.from(c.name)[0]}</span>
              )}
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  {!c.peer && <TeamOutlined aria-label="群组" />}
                  <span className="truncate font-semibold">{c.name}</span>
                  {c.self && <Icon name="lock" size="sm" label="仅自己可见" />}
                  {c.pinned && <PushpinOutlined aria-label="已置顶" />}
                  {c.muted && (
                    <span className={'text-caption ' + (activeId === c.id ? 'text-foreground-secondary' : 'text-foreground-muted')}>
                      <BellOutlined />
                      静音
                    </span>
                  )}
                  <time className={'ml-auto shrink-0 text-caption ' + (activeId === c.id ? 'text-foreground-secondary' : 'text-foreground-muted')}>{timestamp(c.time)}</time>
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className="flex-1 truncate text-body text-foreground-secondary">{c.preview || '开始聊天吧'}</span>
                  {c.unreadCount > 0 && (
                    <span className={'rounded-full px-2 text-caption ' + (c.muted ? 'bg-surface-active text-foreground-secondary' : 'bg-primary text-primary-foreground')}>
                      {c.unreadCount > 99 ? '99+' : c.unreadCount}
                    </span>
                  )}
                </span>
              </span>
            </Link>
            <Button iconOnly variant="ghost" size="sm" aria-label={c.name + '的聊天操作'} onClick={() => select(c.id)} icon={<Icon name="more" />} />
          </div>
        ))}
        {ready && !visible.length && <p className="px-3 pt-10 text-center text-foreground-secondary">{key ? '没有匹配的聊天' : unread ? '暂无未读' : '还没有聊天'}</p>}
        {(key || !visible.length) && ready && (
          <div className="my-4 flex justify-center gap-2">
            <Button size="sm" onClick={() => open('people')}>
              找人聊天
            </Button>
            {filter === 'direct' && profile && !key && !unread ? (
              <Button size="sm" loading={loading} onClick={async () => {
                setLoading(true);
                try { router.push(await openDirect(profile.publicKey)); }
                catch (e) { message.error((e as Error).message); }
                finally { setLoading(false); }
              }}>给自己发消息</Button>
            ) : <Button size="sm" onClick={() => open('groups')}>加入群组</Button>}
          </div>
        )}
      </nav>
      {item && (
        <Modal open title={item.name} footer={null} onCancel={() => select('')}>
          <ConversationActions id={item.id} name={item.name} owner={item.owner} direct={!!item.peer} self={item.self} active={activeId === item.id} close={() => select('')} menu />
        </Modal>
      )}
      <CreateRoomModal open={panel === 'create'} onClose={() => setPanel(undefined)} onSaved={(room) => enter(room.id)} />
      {panel === 'add' && <AddUserModal initial={query} onClose={() => setPanel(undefined)} />}
      {(panel === 'groups' || panel === 'people') && (
        <Modal open title={panel === 'people' ? '发起聊天' : '加入群组'} footer={null} onCancel={() => setPanel(undefined)}>
          <Input
            autoFocus
            allowClear
            value={lookup}
            onChange={(e) => setLookup(e.target.value)}
            aria-label="查找"
            placeholder={panel === 'people' ? '联系人或用户 ID' : '群名、群号或邀请链接'}
          />
          {failure && (
            <p className="my-2 text-danger" role="alert">
              {failure}
            </p>
          )}
          <div className="mt-3 grid max-h-[55dvh] gap-2 overflow-auto">
            {panel === 'groups' ? (
              <>
                {loading && <p role="status">正在查找…</p>}
                {!loading && !groups.length && <p>未找到群组</p>}
                {groups.map((g) => (
                  <Button key={g.id} variant="ghost" align="start" onClick={() => enter(g.id)}>
                    <span className="truncate">{g.name}</span>
                    <span className="text-caption text-foreground-muted">
                      {g.memberCount} 人 · {g.joined ? '打开聊天' : g.isPrivate ? '申请加入' : '直接加入'}
                    </span>
                  </Button>
                ))}
              </>
            ) : (
              <>
                {lookup.trim() && (
                  <Link href={createProfileHref(lookup.trim(), { returnTo: '/soul' })} className="break-all p-2 text-primary" onClick={() => setPanel(undefined)}>
                    查找用户 @{lookup.trim()}
                  </Link>
                )}
                {favorites
                  .filter((f) => (f.name + ' ' + f.userId).toLowerCase().includes(lookup.trim().toLowerCase()))
                  .map((f) => (
                    <Button
                      key={f.publicKey}
                      align="start"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          const url = await openDirect(f.publicKey);
                          setPanel(undefined);
                          router.push(url);
                        } catch (e) {
                          setFailure((e as Error).message);
                        }
                      }}
                    >
                      {f.name} · @{f.userId}
                    </Button>
                  ))}
              </>
            )}
          </div>
        </Modal>
      )}
    </aside>
  );
}
