'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { getGameMeta, type GameId } from '../catalog';
import { GameCover } from '../GameCovers';
import { GameSession } from '../GameSession';
import { GameStageRenderer } from '../GameStageRenderer';
import { isRankedGame } from '../client';
import type { GameScorePayload } from '../types';
import { GameLeaderboardPanel } from './GameLeaderboardModal';
import { ShareGameModal } from './ShareGameModal';
import styles from './game-mini-window.module.css';

interface GameMiniWindowProps {
  gameId: GameId;
  minimized: boolean;
  roomId?: string;
  hasUnreadChat?: boolean;
  onMinimize: () => void;
  onClose: () => void;
  onStatusChange?: (status: string) => void;
}

export function GameMiniWindow({
  gameId,
  minimized,
  roomId,
  hasUnreadChat = false,
  onMinimize,
  onClose,
  onStatusChange
}: GameMiniWindowProps) {
  const [mounted, setMounted] = useState(false);
  const [showBoard, setShowBoard] = useState(false);
  const [boardRefresh, setBoardRefresh] = useState(0);
  const [sharePayload, setSharePayload] = useState<GameScorePayload | null>(null);

  const meta = getGameMeta(gameId);
  const ranked = isRankedGame(gameId);
  const paddedBody = gameId !== 'pool' && gameId !== 'stick';

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setShowBoard(false);
  }, [gameId]);

  // Escape minimizes when window is active and no nested share modal is open
  useEffect(() => {
    if (minimized || sharePayload) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showBoard) setShowBoard(false);
        else onMinimize();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [minimized, sharePayload, showBoard, onMinimize]);

  if (!mounted) return null;

  return createPortal(
    <>
      <div
        className={styles.backdrop}
        data-minimized={minimized ? 'true' : undefined}
        onClick={(event) => {
          if (event.target === event.currentTarget) onMinimize();
        }}
      >
        <section
          role="dialog"
          aria-modal={!minimized}
          aria-label={meta.title}
          className={styles.window}
          data-layout={meta.layout}
          data-game={gameId}
        >
          <header className={styles.header}>
            <div className={styles.brand}>
              <span className={styles.coverThumb} aria-hidden="true">
                <GameCover id={gameId} />
              </span>
              <span className={styles.title}>{showBoard ? `${meta.title} · 排行` : meta.title}</span>
              {hasUnreadChat ? <span className={styles.unreadDot} title="聊天室有新消息" /> : null}
            </div>

            <div className={styles.actions}>
              {ranked ? (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    iconOnly
                    aria-label="全站排行"
                    aria-pressed={showBoard}
                    title="全站排行"
                    onClick={() => {
                      setShowBoard((prev) => {
                        if (!prev) setBoardRefresh((n) => n + 1);
                        return !prev;
                      });
                    }}
                  >
                    <Icon name="trophy" size="sm" tone={showBoard ? 'primary' : 'inherit'} />
                  </Button>
                  <span className={styles.actionDivider} aria-hidden="true" />
                </>
              ) : null}

              <Button
                size="sm"
                variant="ghost"
                iconOnly
                aria-label="最小化游戏"
                title="收起"
                onClick={onMinimize}
              >
                <Icon name="minus" size="sm" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                iconOnly
                aria-label="关闭游戏"
                title="关闭"
                onClick={onClose}
              >
                <Icon name="close" size="sm" />
              </Button>
            </div>
          </header>

          <div className={styles.body} data-padded={!showBoard && paddedBody ? 'true' : undefined}>
            <div className={styles.gameLayer} data-hidden={showBoard ? 'true' : undefined}>
              <GameSession key={gameId}><GameStageRenderer
                gameId={gameId}
                mode="embedded"
                paused={minimized || showBoard || Boolean(sharePayload)}
                roomId={roomId}
                onShareScore={(payload) => setSharePayload(payload)}
                onOpenLeaderboard={() => {
                  if (ranked) {
                    setBoardRefresh((n) => n + 1);
                    setShowBoard(true);
                  }
                }}
                onStatusChange={onStatusChange}
              /></GameSession>
            </div>

            {ranked && showBoard ? (
              <div className={styles.boardLayer}>
                <GameLeaderboardPanel gameId={gameId} refreshKey={boardRefresh} />
              </div>
            ) : null}
          </div>
        </section>
      </div>

      <ShareGameModal
        open={Boolean(sharePayload)}
        payload={sharePayload}
        defaultRoomId={roomId}
        onClose={() => setSharePayload(null)}
      />
    </>,
    document.body
  );
}

export function SuspendedGameDock({
  gameId,
  status,
  onRestore,
  onClose
}: {
  gameId: GameId;
  status: string;
  onRestore: () => void;
  onClose: () => void;
}) {
  const meta = getGameMeta(gameId);
  return (
    <div className={styles.dock} role="region" aria-label={`已暂停的星游 ${meta.title}`}>
      <Button variant="ghost" data-ui-surface className={styles.dockMain} onClick={onRestore}>
        <span className={styles.coverThumb} aria-hidden="true">
          <GameCover id={gameId} />
        </span>
        <span className={styles.dockTitle}>{meta.title}</span>
        {status ? <span className={styles.dockStatus}>{status}</span> : null}
      </Button>
      <div className={styles.dockActions}>
        <Button size="sm" variant="primary" onClick={onRestore}>
          恢复
        </Button>
        <Button
          size="sm"
          variant="ghost"
          iconOnly
          aria-label="关闭已暂停的游戏"
          onClick={onClose}
        >
          <Icon name="close" size="sm" />
        </Button>
      </div>
    </div>
  );
}
