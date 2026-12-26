import { useEffect, useRef, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { hasTrail, trails, type Journey, type Trail } from './journey';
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

export function StickWardrobe({ progress, weather, trail, onTrail, onWeather, theme, skin, coins, onTheme, onSkin }: {
  weather: boolean;
  onWeather: (v: boolean) => void;
  progress: Journey;
  trail: Trail;
  onTrail: (id: Trail) => void;
  theme: StickThemeChoice;
  skin: HeroSkinId;
  coins: number;
  onTheme: (id: StickThemeChoice) => void;
  onSkin: (id: HeroSkinId) => void;
}) {
  const [preview, setPreview] = useState(trail);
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
      <section className={styles.styleSection} aria-label="足迹">
        <div className={styles.styleLabel}>足迹<span>最长连击 {progress.combo}</span></div>
        <div className="flex gap-2">
          {(Object.keys(trails) as Trail[]).map(id => <Button key={id} size="sm" className="flex-1"
            variant={preview === id ? 'primary' : 'outline'} aria-pressed={preview === id}
            onClick={() => setPreview(id)}>
            {!hasTrail(id, progress) && <Icon name="lock" size="sm" />}{trails[id]}
          </Button>)}
        </div>
        <div className="flex min-h-8 items-center justify-between gap-2 text-caption">
          {hasTrail(preview, progress) ? <>
            <span>{preview === 'whale' ? '≈ 淡蓝鲸尾' : preview === 'sand' ? '✦ 暖金星砂' : '不显示足迹'}</span>
            {preview === trail ? '使用中' : <Button size="sm" onClick={() => onTrail(preview)}>换上</Button>}
          </> : preview === 'sand' ? '完美点星 ' + progress.total + '/3 · 跨局保留，二连多亮一颗'
            : progress.path ? '走完星雨小径的三座桥' : '翻到桥下，接住双环星币'}
        </div>
      </section>
      <div className={styles.styleLabel}>动态天气<Switch checked={weather} aria-label="动态天气" onChange={onWeather} /></div>
    </div>
  );
}
