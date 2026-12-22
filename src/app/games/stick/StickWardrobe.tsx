import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { renderHeroPreview } from './renderer';
import { HERO_SKINS, isSkinUnlocked, STICK_THEMES, type HeroSkin, type HeroSkinId, type StickThemeChoice } from './themes';
import styles from './stick.module.css';

export function HeroPreview({ skin, locked = false }: { skin: HeroSkin; locked?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (canvas) renderHeroPreview(canvas, skin, locked ? getComputedStyle(canvas).color : null);
  }, [skin, locked]);
  return <canvas ref={ref} className={styles.heroPreview} aria-hidden="true" />;
}

const SCENES: ReadonlyArray<{ id: StickThemeChoice; name: string; background: string }> = [
  {
    id: 'journey',
    name: '旅途',
    background: `conic-gradient(${STICK_THEMES.map((item, i) => `${item.swatch[0]} ${i * 90}deg ${(i + 1) * 90}deg`).join(', ')})`
  },
  ...STICK_THEMES.map(item => ({
    id: item.id,
    name: item.name,
    background: `linear-gradient(135deg, ${item.swatch[0]}, ${item.swatch[1]})`
  }))
];

export function StickWardrobe({ theme, skin, coins, onTheme, onSkin }: {
  theme: StickThemeChoice;
  skin: HeroSkinId;
  coins: number;
  onTheme: (id: StickThemeChoice) => void;
  onSkin: (id: HeroSkinId) => void;
}) {
  return (
    <div className={styles.stylePanel}>
      <div className={styles.styleSection} role="group" aria-label="场景">
        <span className={styles.styleLabel}>
          场景<span>{SCENES.find(item => item.id === theme)?.name}</span>
        </span>
        <div className={styles.sceneRow}>
          {SCENES.map(item => (
            <Button
              key={item.id}
              variant="ghost"
              data-ui-surface
              className={styles.sceneBtn}
              aria-label={item.name}
              aria-pressed={item.id === theme}
              title={item.name}
              onClick={() => onTheme(item.id)}
            >
              <span className={styles.sceneDot} style={{ background: item.background }} aria-hidden="true" />
            </Button>
          ))}
        </div>
      </div>

      <div className={styles.styleSection} role="group" aria-label="角色">
        <span className={styles.styleLabel}>
          角色
          <span>
            <Icon name="star-filled" size="sm" label="累计星币" className={styles.coinIcon} />
            {coins}
          </span>
        </span>
        <div className={styles.skinGrid}>
          {HERO_SKINS.map(item => {
            const goal = item.unlockAt ?? 0;
            if (!isSkinUnlocked(item, coins)) {
              return (
                <div
                  key={item.id}
                  className={styles.skinTile}
                  data-locked
                  role="img"
                  aria-label={`${item.name}，未解锁，星币 ${coins}/${goal}`}
                >
                  <HeroPreview skin={item} locked />
                  <Icon name="lock" size="sm" className={styles.lockIcon} />
                  <span className={styles.skinBar}><span style={{ width: `${(coins / goal) * 100}%` }} /></span>
                  <span className={styles.skinName}>{coins}/{goal}</span>
                </div>
              );
            }
            return (
              <Button
                key={item.id}
                variant="ghost"
                data-ui-surface
                className={styles.skinBtn}
                aria-pressed={item.id === skin}
                onClick={() => onSkin(item.id)}
              >
                <span className={styles.skinTile}>
                  <HeroPreview skin={item} />
                  <span className={styles.skinName}>{item.name}</span>
                </span>
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
