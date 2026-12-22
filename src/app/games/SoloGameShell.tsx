'use client';

import { GameSession } from './GameSession';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { GameLeaderboardModal } from './components/GameLeaderboardModal';
import { GameStageRenderer } from './GameStageRenderer';
import type { RankedGameId } from './types';
import styles from './games-hub.module.css';

export function SoloGameShell({
  title,
  gameId,
  wide = false,
  playfield
}: {
  title: string;
  gameId: RankedGameId;
  wide?: boolean;
  /** 独立页操作区：square 为正方形大舞台，arena 为横向战场 */
  playfield?: 'square' | 'arena';
}) {
  const [boardOpen, setBoardOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="app-page flex w-full flex-col bg-background text-foreground">
      <TopBar
        middle={title}
        backHref={`/games?from=${encodeURIComponent(pathname.split('/').pop() || '')}`}
        backLabel="星游"
        primaryAction={
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label="全站排行"
            title="排行"
            onClick={() => setBoardOpen(true)}
          >
            <Icon name="trophy" />
          </Button>
        }
        right={<ThemeToggle />}
      />
      <main className={`app-content-width ${playfield ? styles.soloMainPlayfield : styles.soloMain}`}>
        <div
          className={
            playfield === 'square'
              ? `${styles.soloCard} ${styles.soloCardSquare}`
              : playfield === 'arena'
                ? `${styles.soloCard} ${styles.soloCardArena}`
                : wide
                  ? `${styles.soloCard} ${styles.soloCardWide}`
                  : styles.soloCard
          }
        >
          {/* 由外壳直接渲染游戏：页面是服务端组件，经 children 传进来的元素注入不了 paused */}
          <GameSession><GameStageRenderer gameId={gameId} paused={boardOpen} /></GameSession>
        </div>
      </main>
      <GameLeaderboardModal open={boardOpen} gameId={gameId} onClose={() => setBoardOpen(false)} />
    </div>
  );
}
