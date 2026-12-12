'use client';

import { Button } from '@/components/ui/button';
import '@/styles/index.css';
import { useEffect, useState } from 'react';
import { InfoCircleOutlined } from '@ant-design/icons';
import { Badge } from '@/components/ui/display';

import { useSearchParams } from 'next/navigation';
import { useParams, useRouter } from 'next/navigation';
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
  // A route change can render before the previous room's socket cleanup and store reset.
  const room = useSoulStore((s) => s.room?.id === params.roomId ? s.room : null);
  const roomName = room?.name || '';
  const access = useSoulStore((s) => s.accessState);
  const accessState = access === 'granted' && !room ? 'joining' : access;
  const connected = useSoulStore((s) => s.connectionState === 'connected');
  const [roomInfoOpen, setRoomInfoOpen] = useState(false);
  const pokeNotice = useSoulStore((state) => state.pokeNotice);
  const atmosphere = useAtmosphere();
  const direct = room?.kind === 'direct';
  const searchParams = useSearchParams();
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
      soulChat.destroy();
    };
  }, [params.roomId]);

  useEffect(() => {
    if (accessState === 'deleted') router.replace('/soul');
  }, [accessState, router, direct]);

  return (
    <RoomCallProvider roomId={params.roomId} roomName={roomName} ready={!room?.readOnly && connected && accessState === 'granted'}>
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
              <span className="flex min-w-0 flex-col items-center leading-tight"><span className="truncate">{roomName || '加载中...'}</span><span className="text-caption font-normal text-foreground-muted">{atmosphere.periodLabel}</span></span>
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
            href="/soul"
            label="聊天列表"
            className="lg:hidden"
          />
        }
      />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <Together key={params.roomId} roomId={params.roomId} connected={direct && !room?.readOnly && connected && accessState === 'granted'}>
          {accessState === 'granted' && <RoomNoticeBars />}
          {accessState === 'granted' ? <MessageList className={room?.announcement?.text || room?.pinnedMessages?.length ? '' : 'pt-[var(--app-page-top)]'} /> : accessState === 'joining' ? <div className="flex flex-1 flex-col items-center justify-center gap-2 text-caption text-foreground-muted" role="status"><Icon name="loading" />正在进入聊天…</div> : <div className="flex-1" />}

          {accessState === 'granted' && (
            <div className="app-content-width shrink-0 pb-3 pt-2">
              {room?.readOnly ? <p className="py-3 text-center text-foreground-muted">当前无法向对方发送消息</p> : <>
              <RoomCallNotice />
              <RoomGameHost roomId={params.roomId} />
              {pokeNotice && <p className="mb-2 text-center text-caption text-foreground-secondary" role="status">{pokeNotice}</p>}
              <Card as="div" padding="sm" bodyWrap={false}>
                <ChatInput />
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
