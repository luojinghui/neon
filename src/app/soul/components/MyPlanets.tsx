'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { soulChat, type ChatRoom } from '../core';
import { useSoulStore } from '../store';
import { ChatRoomGrid } from './ChatRoomGrid';
import { ChatRoomCardSkeleton } from './ChatRoomCardSkeleton';
import { CreateRoomModal } from './CreateRoomModal';
import { SearchRoomModal } from './SearchRoomModal';
import { TopicStatus } from './PublicDiscussions';

export function MyPlanets() {
  const router = useRouter();
  const rooms = useSoulStore(state => state.rooms);
  const state = useSoulStore(store => store.roomsState);
  const error = useSoulStore(store => store.roomsError);
  const connected = useSoulStore(store => store.connectionState === 'connected');
  const [search, setSearch] = useState(false);
  const [form, setForm] = useState<ChatRoom | 'new' | null>(null);
  const [deleting, setDeleting] = useState<ChatRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const mine = rooms.filter(room => room.isCreator || room.canHostTopic || room.isPrivate);
  const others = rooms.filter(room => !mine.includes(room));
  const enter = (room: ChatRoom) => router.push(`/soul/${encodeURIComponent(room.id)}`);
  const grid = (items: ChatRoom[]) => <ChatRoomGrid rooms={items} onRoomClick={enter} onRoomEdit={setForm} onRoomDelete={room => { setFailure(''); setDeleting(room); }} />;

  async function remove() {
    if (!deleting || busy) return;
    setBusy(true);
    try { await soulChat.deleteRoom(deleting.id); setDeleting(null); }
    catch (reason) { setFailure(reason instanceof Error ? reason.message : '删除失败，请重试'); }
    finally { setBusy(false); }
  }
  return <div className="grid gap-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-title font-semibold">我的星球</h1>
      <div className="flex gap-2">
        <Button disabled={!connected} onClick={() => setSearch(true)}>搜索星球</Button>
        <Button variant="primary" disabled={!connected} onClick={() => setForm('new')}>创建星球</Button>
      </div>
    </div>
    {error && <TopicStatus error={error} retry={() => void soulChat.initList()} />}
    {(state === 'idle' || state === 'loading') && <ChatRoomCardSkeleton count={3} />}
    {state === 'ready' && <>
      {mine.length ? grid(mine) : <p className="text-body text-foreground-secondary">还没有创建或加入星球。</p>}
      {others.length > 0 && <section className="grid gap-3"><h2 className="text-body font-medium text-foreground-secondary">公共星球</h2>{grid(others)}</section>}
    </>}
    <CreateRoomModal open={form !== null} room={form === 'new' ? null : form} onClose={() => setForm(null)} onSaved={() => setForm(null)} />
    <SearchRoomModal open={search} onClose={() => setSearch(false)} onJoin={enter} />
    <Modal title="删除星球" open={Boolean(deleting)} onCancel={() => { if (!busy) setDeleting(null); }} footer={null} width={420}>
      <p className="text-body text-foreground-secondary">确定删除“{deleting?.name}”吗？星球和全部聊天记录都会被永久移除。</p>
      {failure && <p role="alert" className="mt-2 text-body text-danger">{failure}</p>}
      <div className="mt-4 flex justify-end gap-2"><Button disabled={busy} onClick={() => setDeleting(null)}>取消</Button>
        <Button variant="primary" loading={busy} onClick={remove}>确认删除</Button></div>
    </Modal>
  </div>;
}
