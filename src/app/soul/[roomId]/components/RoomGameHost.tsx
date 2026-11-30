'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GAMES_CATALOG, type GameId } from '@/app/games/catalog';
import { GameLeaderboardModal } from '@/app/games/components/GameLeaderboardModal';
import { GameMiniWindow, SuspendedGameDock } from '@/app/games/components/GameMiniWindow';
import type { RankedGameId } from '@/app/games/types';
import { useSoulStore } from '../../store';
import { openSoulGame, useOpenGameLeaderboard, useOpenSoulGame, type LaunchableGame } from '../../games/shared';

const ARCADE_IDS = new Set<string>(GAMES_CATALOG.map((item) => item.id));
const LAUNCHABLE_SET = new Set<string>([...ARCADE_IDS, 'imposter', 'draw', 'rps', 'dice']);

function isArcadeGame(kind: string): kind is GameId {
  return ARCADE_IDS.has(kind);
}

export function RoomGameHost({ roomId }: { roomId: string }) {
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [status, setStatus] = useState('');
  const [unreadChat, setUnreadChat] = useState(false);
  const [boardGame, setBoardGame] = useState<RankedGameId | null>(null);

  const messageCount = useSoulStore((state) => state.messages.length);
  const accessState = useSoulStore((state) => state.accessState);
  const prevCountRef = useRef(messageCount);
  const autoLaunchedRef = useRef(false);

  // Track unread chat messages arriving while the mini window is expanded
  useEffect(() => {
    if (messageCount > prevCountRef.current && activeGame && !minimized) {
      setUnreadChat(true);
    }
    prevCountRef.current = messageCount;
  }, [messageCount, activeGame, minimized]);

  // Clear unread dot when user returns to chat
  useEffect(() => {
    if (minimized || !activeGame) setUnreadChat(false);
  }, [minimized, activeGame]);

  // Reset on room switch
  useEffect(() => {
    setActiveGame(null);
    setMinimized(false);
    setStatus('');
    setUnreadChat(false);
    autoLaunchedRef.current = false;
  }, [roomId]);

  // Support launching a game directly via URL query ?game=... (e.g. from /games hub)
  useEffect(() => {
    if (accessState !== 'granted' || autoLaunchedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('game') || '';
    if (!requested || !LAUNCHABLE_SET.has(requested)) return;
    autoLaunchedRef.current = true;
    params.delete('game');
    const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
    window.history.replaceState(null, '', nextUrl);
    window.setTimeout(() => openSoulGame(requested as LaunchableGame), 60);
  }, [accessState]);

  const handleOpen = useCallback((kind: LaunchableGame) => {
    if (!isArcadeGame(kind)) return;
    setActiveGame((current) => {
      if (current !== kind) setStatus('');
      return kind;
    });
    setMinimized(false);
  }, []);

  useOpenSoulGame(handleOpen);
  useOpenGameLeaderboard((gameId) => setBoardGame(gameId));

  return (
    <>
      {activeGame && minimized ? (
        <SuspendedGameDock
          gameId={activeGame}
          status={status}
          onRestore={() => setMinimized(false)}
          onClose={() => {
            setActiveGame(null);
            setMinimized(false);
            setStatus('');
          }}
        />
      ) : null}

      {activeGame ? (
        <GameMiniWindow
          key={activeGame}
          gameId={activeGame}
          minimized={minimized}
          roomId={roomId}
          hasUnreadChat={unreadChat}
          onMinimize={() => setMinimized(true)}
          onClose={() => {
            setActiveGame(null);
            setMinimized(false);
            setStatus('');
          }}
          onStatusChange={setStatus}
        />
      ) : null}

      <GameLeaderboardModal
        open={Boolean(boardGame)}
        gameId={boardGame}
        onClose={() => setBoardGame(null)}
      />
    </>
  );
}
