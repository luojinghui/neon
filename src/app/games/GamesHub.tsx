'use client';

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Footer } from '@/components/footer';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Card } from '@/components/ui/card';
import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';
import {
  GAMES_CATALOG,
  getGameBadge,
  readLocalGameSummary,
  type LocalGameSummary
} from './catalog';
import { GameCover } from './GameCovers';
import { readHubPosition, rememberHubPosition } from './hubPosition';
import styles from './games-hub.module.css';

export function GamesHub() {
  const [summary, setSummary] = useState<LocalGameSummary>({});
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    setSummary(readLocalGameSummary());
    const place = readHubPosition();
    const list = scroller.current;
    if (!place || !list) return;
    const card = document.getElementById(place.id);
    if (!card) return;
    const frame = requestAnimationFrame(() => {
      // Keep the launch card visible even after rotating to a shorter viewport.
      const viewport = list.getBoundingClientRect();
      const offset = place.offset >= viewport.bottom || place.offset + card.offsetHeight <= viewport.top
        ? viewport.top + viewport.height / 2 - card.offsetHeight / 2
        : place.offset;
      list.scrollTop += card.getBoundingClientRect().top - offset;
      card.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div className="app-screen flex w-full flex-col bg-background text-foreground">
      <TopBar
        middle="星游"
        backHref="/"
        backLabel="首页"
        right={
          <div className="flex items-center gap-2">
            <ProfileShortcut returnTo="/games" />
            <ThemeToggle />
          </div>
        }
      />
      <div ref={scroller} className="app-scroll-main flex min-h-0 flex-1 flex-col overflow-y-auto">
        <main className={`app-content-width flex-1 ${styles.main}`}>
          <header className={styles.libraryHeader}>
            <h1 id="games-library-heading" className={styles.heading}>游戏库</h1>
          </header>
          <section id="games-library" aria-labelledby="games-library-heading">
            <div className={styles.grid}>
              {GAMES_CATALOG.map((game, index) => (
                <Card key={game.id} id={`game-${game.id}`} href={game.href} padding="none" bodyWrap={false}
                  aria-labelledby={`title-${game.id}`} aria-describedby={`details-${game.id}`}
                  className={styles.gameCard} data-featured={index < 2 ? '' : undefined}
                  style={{ '--game-tone': `var(--${game.tone})` } as CSSProperties}
                  onClick={event => {
                    if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                      rememberHubPosition(event.currentTarget);
                    }
                  }}>
                  <GameCover id={game.id} />
                  <div className={styles.cardBody}>
                    <h2 id={`title-${game.id}`} className={styles.cardTitle}>{game.title}</h2>
                    <div id={`details-${game.id}`} className={styles.details}>
                      <p className={styles.cardTagline}>{game.tagline}</p>
                      <span className={styles.cardBadge}>{getGameBadge(game.id, summary)}</span>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        </main>
        <Footer />
      </div>
    </div>
  );
}
