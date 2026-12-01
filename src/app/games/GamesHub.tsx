'use client';

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Footer } from '@/components/footer';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Tabs } from '@/components/ui/tabs';
import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';
import {
  GAMES_CATALOG,
  PARTY_GAMES_CATALOG,
  getGameBadge,
  readLocalGameSummary,
  type LocalGameSummary,
  type PartyGameMeta
} from './catalog';
import { PickPlanetModal } from './components/PickPlanetModal';
import { GameCover } from './GameCovers';
import { readHubPosition, rememberHubPosition, type HubView } from './hubPosition';
import styles from './games-hub.module.css';

const views = [
  { key: 'arcade', label: <>小游戏 <span className={styles.count}>{GAMES_CATALOG.length}</span></> },
  { key: 'party', label: <>一起玩 <span className={styles.count}>{PARTY_GAMES_CATALOG.length}</span></> }
];

export function GamesHub() {
  const [view, setView] = useState<HubView>('arcade');
  const [summary, setSummary] = useState<LocalGameSummary>({});
  const [pickingParty, setPickingParty] = useState<PartyGameMeta | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const returning = useRef<ReturnType<typeof readHubPosition>>(null);

  useLayoutEffect(() => {
    setSummary(readLocalGameSummary());
    returning.current = readHubPosition();
    if (returning.current) setView(returning.current.view);
  }, []);

  useLayoutEffect(() => {
    const place = returning.current;
    const list = scroller.current;
    if (!place || place.view !== view || !list) return;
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
      returning.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [view]);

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
            <h1 className={styles.heading}>游戏库</h1>
            <Tabs id="games-view" aria-label="游戏分类" size="lg" items={views} activeKey={view}
              onChange={key => setView(key as HubView)} panelId="games-library" />
          </header>
          <section id="games-library" role="tabpanel" aria-labelledby={`games-view-tab-${view}`}>
            {view === 'arcade' ? (
              <div className={styles.grid}>
                {GAMES_CATALOG.map((game, index) => (
                  <Card key={game.id} id={`game-${game.id}`} href={game.href} padding="none" bodyWrap={false}
                    aria-labelledby={`title-${game.id}`} aria-describedby={`details-${game.id}`}
                    className={styles.gameCard} data-featured={index < 2 ? '' : undefined}
                    style={{ '--game-tone': `var(--${game.tone})` } as CSSProperties}
                    onClick={event => {
                      if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                        rememberHubPosition('arcade', event.currentTarget);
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
            ) : (
              <>
                <p className={styles.partyHint}>选一款游戏，去星球房间和大家一起玩。</p>
                <div className={styles.partyGrid}>
                  {PARTY_GAMES_CATALOG.map(game => (
                    <Button key={game.id} id={`party-${game.id}`} align="start" size="lg"
                      className={styles.partyCard} onClick={() => setPickingParty(game)}>
                      <span className={styles.partyEmoji} aria-hidden="true"
                        style={{ backgroundColor: `hsl(var(--${game.tone}-soft))` }}>{game.emoji}</span>
                      <span>{game.title}</span>
                      <Icon name="right" size="sm" className={styles.partyArrow} />
                    </Button>
                  ))}
                </div>
              </>
            )}
          </section>
        </main>
        <Footer />
      </div>
      <PickPlanetModal game={pickingParty} onClose={() => setPickingParty(null)} onEnterRoom={game => {
        const card = document.getElementById(`party-${game.id}`);
        if (card) rememberHubPosition('party', card);
      }} />
    </div>
  );
}
