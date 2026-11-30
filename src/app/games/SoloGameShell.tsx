'use client';

import { useState, type ReactNode } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { GameLeaderboardModal } from './components/GameLeaderboardModal';
import type { RankedGameId } from './types';
import styles from './games-hub.module.css';

export function SoloGameShell({
  title,
  gameId,
  wide = false,
  children
}: {
  title: string;
  gameId?: RankedGameId;
  wide?: boolean;
  children: ReactNode;
}) {
  const [boardOpen, setBoardOpen] = useState(false);

  return (
    <div className="app-page flex w-full flex-col bg-background text-foreground">
      <TopBar
        middle={title}
        backHref="/games"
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
      <main className={`app-content-width ${styles.soloMain}`}>
        <Card className={wide ? `${styles.soloCard} ${styles.soloCardWide}` : styles.soloCard}>
          {children}
        </Card>
      </main>
      {gameId ? (
        <GameLeaderboardModal open={boardOpen} gameId={gameId} onClose={() => setBoardOpen(false)} />
      ) : null}
    </div>
  );
}
