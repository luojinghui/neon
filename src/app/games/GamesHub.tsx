'use client';

import { useEffect, useState, type CSSProperties, type PointerEvent } from 'react';
import { Footer } from '@/components/footer';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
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
import styles from './games-hub.module.css';

export function GamesHub() {
  const [summary, setSummary] = useState<LocalGameSummary>({});
  const [pickingParty, setPickingParty] = useState<PartyGameMeta | null>(null);

  useEffect(() => {
    setSummary(readLocalGameSummary());
  }, []);

  const trackSpot = (event: PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
  };

  return (
    <div className="app-page flex w-full flex-col bg-background text-foreground">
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

      <main className={`app-content-width flex-1 pb-12 pt-20 sm:pt-24 ${styles.main}`}>
        <section aria-label="全部星游" className={styles.grid}>
          {GAMES_CATALOG.map((game) => {
            const toneStyle = {
              '--game-tone': `var(--${game.tone})`,
              '--game-soft': `var(--${game.tone}-soft)`
            } as CSSProperties;

            return (
              <Card
                key={game.id}
                href={game.href}
                padding="none"
                bodyWrap={false}
                className={styles.gameCard}
                style={toneStyle}
                onPointerMove={trackSpot}
              >
                <GameCover id={game.id} />
                <div className={styles.cardBody}>
                  <div className={styles.cardHeader}>
                    <h2 className={styles.cardTitle}>{game.title}</h2>
                    <span className={styles.cardBadge}>{getGameBadge(game.id, summary)}</span>
                  </div>
                  <div className={styles.cardMeta}>
                    <p className={styles.cardTagline}>{game.tagline}</p>
                    <Icon name="arrow-right" size="sm" className={styles.cardArrow} />
                  </div>
                </div>
              </Card>
            );
          })}
        </section>

        <h2 className={styles.sectionHeading}>一起玩</h2>
        <section aria-label="星球一起玩" className={styles.partyGrid}>
          {PARTY_GAMES_CATALOG.map((game) => (
            <button
              key={game.id}
              type="button"
              className={styles.partyCard}
              onClick={() => setPickingParty(game)}
            >
              <span className={styles.partyLeft}>
                <span className={styles.partyEmoji} aria-hidden="true">{game.emoji}</span>
                <span className={styles.partyTitle}>{game.title}</span>
              </span>
              <Icon name="arrow-right" size="sm" className={styles.partyArrow} />
            </button>
          ))}
        </section>
      </main>

      <Footer />
      <PickPlanetModal game={pickingParty} onClose={() => setPickingParty(null)} />
    </div>
  );
}
