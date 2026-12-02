'use client';

import { cloneElement, isValidElement, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { GameLeaderboardModal } from './components/GameLeaderboardModal';
import type { EmbeddedGameProps, RankedGameId } from './types';
import styles from './games-hub.module.css';

export function SoloGameShell({
  title,
  gameId,
  wide = false,
  playfield,
  children
}: {
  title: string;
  gameId?: RankedGameId;
  wide?: boolean;
  /** 独立页操作区：square 为正方形大舞台，arena 为横向战场 */
  playfield?: 'square' | 'arena';
  children: ReactNode;
}) {
  const [boardOpen, setBoardOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="app-page flex w-full flex-col bg-background text-foreground">
      <TopBar
        middle={title}
        backHref={`/games?from=${encodeURIComponent(pathname.split('/').pop() || '')}`}
        backLabel="星游"
        right={
          <div className="flex items-center gap-1.5">
            {gameId ? (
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
            ) : null}
            <ThemeToggle />
          </div>
        }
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
          {gameId && isValidElement<EmbeddedGameProps>(children) ? cloneElement(children, { paused: boardOpen }) : children}
        </div>
      </main>
      {gameId ? (
        <GameLeaderboardModal open={boardOpen} gameId={gameId} onClose={() => setBoardOpen(false)} />
      ) : null}
    </div>
  );
}
