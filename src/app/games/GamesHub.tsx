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
import { syncProgress, type Ranks } from './progress';
import { arcadeGames } from './arcade/catalog';
import { ArcadeCover } from './arcade/ArcadeCover';
import { GameCover } from './GameCovers';
import { readHubPosition, rememberHubPosition } from './hubPosition';
import styles from './games-hub.module.css';

export function GamesHub() {
  const [summary, setSummary] = useState<LocalGameSummary>({});
  const [ranks, setRanks] = useState<Ranks>({});
  const scroller = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    setSummary(readLocalGameSummary());
    void syncProgress().then(next => {
      setRanks(next);
      setSummary(readLocalGameSummary());
    });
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
              <Card id="game-fireworks" href="/games/fireworks" padding="none" bodyWrap={false}
                aria-labelledby="title-fireworks" className={styles.gameCard} data-featured=""
                style={{ '--game-tone': 'var(--accent)' } as CSSProperties}
                onClick={event => rememberHubPosition(event.currentTarget)}>
                <div className={styles.coverStage} aria-hidden="true">
                  <svg viewBox="0 0 320 176" preserveAspectRatio="xMidYMid slice" className={styles.coverSvg}>
                    <defs><linearGradient id="lake" x2="0" y2="1"><stop stopColor="#080e28"/><stop offset="1" stopColor="#653962"/></linearGradient></defs>
                    <path fill="url(#lake)" d="M0 0h320v176H0z"/>
                    {['#ffcb83','#ff82a6','#b5b0ff'].map((stroke,i) =>
                      <g key={stroke} stroke={stroke} transform={['translate(116 70)','translate(211 89) scale(.75)','translate(167 120) scale(.36)'][i]}>
                        {Array.from({length:68},(_,n)=><path key={n} d="M0 5v55" opacity={n%3?.85:.45}
                          strokeDasharray="1 2 2 1 1 2 24 2 3 1" transform={`rotate(${n*137.5}) scale(${.45+n%7*.1})`}/>)}
                      </g>)}
                    <path d="M0 127l76 16 42 -6 73 14 73 -17 56 5v37H0z" fill="#11142e"/>
                  </svg>
                </div>
                <div className={styles.cardBody}>
                  <h2 id="title-fireworks" className={styles.cardTitle}>烟花</h2>
                  <p className={styles.cardTagline}>点亮夜空，把祝福送给你</p>
                  <span className={styles.cardBadge}>电子烟花</span>
                </div>
              </Card>
              {GAMES_CATALOG.map((game, index) => (
                <Card key={game.id} id={`game-${game.id}`} href={game.href} padding="none" bodyWrap={false}
                  aria-labelledby={`title-${game.id}`} aria-describedby={`details-${game.id}`}
                  className={styles.gameCard} data-featured={index < 1 ? '' : undefined}
                  style={{ '--game-tone': `var(--${game.tone})` } as CSSProperties}
                  onClick={event => {
                    if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                      rememberHubPosition(event.currentTarget);
                    }
                  }}>
                  <GameCover id={game.id} />
                  <div className={styles.cardBody}>
                    <h2 id={`title-${game.id}`} className={styles.cardTitle}>{game.title}</h2>
                    <div id={`details-${game.id}`}>
                      <p className={styles.cardTagline}>{game.tagline}</p>
                      <span className={styles.cardBadge}>{getGameBadge(game.id, summary)}{game.id !== 'pool' && ranks[game.id] ? ` · 第 ${ranks[game.id]} 名` : null}</span>
                    </div>
                  </div>
                </Card>
              ))}
              {arcadeGames.map(game => (
                <Card key={game.id} id={'game-' + game.id} href={'/games/' + game.id} padding="none" bodyWrap={false}
                  aria-labelledby={'title-' + game.id} aria-describedby={'details-' + game.id}
                  className={styles.gameCard} data-arcade=""
                  style={{ '--game-tone': 'var(--' + game.tone + ')' } as CSSProperties}
                  onClick={event => rememberHubPosition(event.currentTarget)}>
                  <ArcadeCover id={game.id} />
                  <div className={styles.cardBody}>
                    <h2 id={'title-' + game.id} className={styles.cardTitle}>{game.title}</h2>
                    <div id={'details-' + game.id}>
                      <p className={styles.cardTagline}>{game.tagline}</p>
                      <span className={styles.cardBadge}>{game.badge}</span>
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
