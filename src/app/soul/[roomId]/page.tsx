'use client';

import { Button } from '@/components/ui/button';
import '@/styles/index.css';
import { useEffect, useState } from 'react';
import { InfoCircleOutlined } from '@ant-design/icons';
import { Badge } from '@/components/ui/display';

import { createProfileHref } from '@/app/profile/navigation';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { TopBar, TopBarBack } from '@/components/topbar';
import { Card } from '@/components/ui/card';
import { ThemeToggle } from '@/components/theme/theme-toggle';

import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';

import { soulChat } from '../core';
import { useSoulStore } from '../store';
import { MessageList } from './components/MessageList';
import { ChatInput } from './components/ChatInput';
import { Together } from '../together/Together';
import { ChatToolbar } from './components/ChatToolbar';
import { Icon } from '@/components/ui/icon';
import { RoomAccessModal } from './components/RoomAccessModal';
import { RoomNoticeBars } from './components/RoomNoticeBars';
import { RoomInfoModal } from './components/RoomInfoModal';
import { RoomCallNotice, RoomCallProvider } from './components/RoomCall';
import { RoomGameHost } from './components/RoomGameHost';
import { ShareMomentDialog } from './components/ShareMomentDialog';
import { useAtmosphere } from '../useAtmosphere';
import './room-atmosphere.css';

function ChatRoomPage() {
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const room = useSoulStore((s) => s.room);
  const activeId = useSoulStore((s) => s.roomId);
  const roomName = useSoulStore((s) => s.roomName || s.rooms.find(item => item.id === params.roomId)?.name || '');
  const preview = useSoulStore((s) => s.accessState === 'joining' && s.messages.length > 0);
  const accessState = useSoulStore((s) => s.accessState);
  const connected = useSoulStore((s) => s.connectionState === 'connected');
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const pokeNotice = useSoulStore((state) => state.pokeNotice);
  const atmosphere = useAtmosphere();
  const direct = room?.kind === 'direct';
  const searchParams = useSearchParams();
  const via = searchParams.get('via');
  const profileHref = direct && via === 'profile' && room.peer
    ? createProfileHref(room.peer.userId, { publicKey: room.peer.publicKey, section: searchParams.get('section') || '' })
    : direct && via === 'messages' ? '/profile?section=messages' : null;
  useEffect(() => {
    if (searchParams.get('details')) {
      setRoomInfoOpen(true);
      window.history.replaceState(window.history.state,'',window.location.pathname);
    }
  },[searchParams]);

  useEffect(() => {
    const inviteToken = new URLSearchParams(window.location.search).get('invite') || '';
    void soulChat.initRoom(params.roomId, inviteToken);

    return () => {
      soulChat.deactivate();
    };
  }, [params.roomId]);

  useEffect(() => {
    if (activeId === params.roomId && accessState === 'deleted') router.replace('/soul');
  }, [accessState, router, activeId, params.roomId]);

  if (activeId !== params.roomId) return null;

  return (
    <RoomCallProvider roomId={params.roomId} roomName={roomName} ready={!room?.self && !room?.readOnly && accessState === 'granted'}>
    <div
      className="soul-page soul-room-page flex h-full min-w-0 flex-1 select-none flex-col"
      data-period={atmosphere.period}
      onContextMenu={(event) => {
        const target = event.target as HTMLElement;
        if (!target.closest('input, textarea, [contenteditable="true"]')) event.preventDefault();
      }}
    >
      <TopBar
        middle={
          <Button variant="ghost"
              type="button"
              onClick={() => setRoomInfoOpen(true)}
              disabled={!room || accessState !== 'granted'}
              className="pointer-events-auto inline-flex max-w-full items-center gap-1.5 px-2 py-1 text-base font-medium"
              aria-label={`查看${roomName || '聊天'}信息`}
            >
              {direct && room.peer ? (
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate text-body font-medium">{roomName}</span>
                  <span className="truncate text-caption font-normal text-foreground-muted">{room.self ? '仅自己可见' : '@' + room.peer.userId}</span>
                </span>
              ) : <span className="truncate">{roomName || '加载中...'}</span>}
              <Badge dot={Boolean(room?.pendingRequestCount)} offset={[2, -2]}>
                <InfoCircleOutlined className="block shrink-0 text-sm text-foreground-muted" aria-hidden />
              </Badge>
            </Button>
        }
        right={
          <div className="flex items-center gap-2">
            <ProfileShortcut returnTo={`/soul/${params.roomId}`} />
            <ThemeToggle />
          </div>
        }
        leading={
          <TopBarBack
            href={profileHref || '/soul'}
            label={profileHref ? '个人主页' : '聊天列表'}
            className={profileHref ? undefined : 'lg:hidden'}
          />
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <Together key={params.roomId} roomId={params.roomId} connected={direct && !room?.self && !room?.readOnly && accessState === 'granted'}>
          {accessState === 'granted' && <RoomNoticeBars />}
          {accessState === 'granted' ? <MessageList className={room?.announcement?.text || room?.pinnedMessages?.length ? '' : 'pt-[var(--app-page-top)]'} /> : preview ? (
            <>
              <div inert className="flex min-h-0 flex-1 flex-col">
                <MessageList className="pt-[var(--app-page-top)]" />
              </div>
              <div className="py-2 text-center text-caption text-foreground-muted" role="status">正在同步最新消息…</div>
            </>
          ) : accessState === 'joining' ? <div className="flex flex-1 flex-col items-center justify-center gap-2 text-caption text-foreground-muted" role="status"><Icon name="loading" />正在进入聊天…</div> : <div className="flex-1" />}

          {accessState === 'granted' && (
            <div className="app-content-width shrink-0 pb-3 pt-2">
              {room?.readOnly ? <p className="py-3 text-center text-foreground-muted">当前无法向对方发送消息</p> : <>
              {!connected && <p role="status" className="text-center text-caption text-foreground-muted">连接暂时中断，正在重连…</p>}
              {!room?.self && <RoomCallNotice />}
              {!room?.self && <RoomGameHost roomId={params.roomId} />}
              {pokeNotice && <p className="mb-2 text-center text-caption text-foreground-secondary" role="status">{pokeNotice}</p>}
              <Card as="div" padding="sm" bodyWrap={false}>
                <ChatInput key={params.roomId} />
                <ChatToolbar />
              </Card></>}
            </div>
          )}
        </Together>
      </div>

      <RoomAccessModal onBack={() => router.replace('/soul')} />
      {accessState === 'granted' && <RoomInfoModal room={room} open={roomInfoOpen} onClose={() => setRoomInfoOpen(false)} />}
      <ShareMomentDialog />
    </div>
    </RoomCallProvider>
  );
}

export default function RoomPage() {
  return <ChatRoomPage />;
}
