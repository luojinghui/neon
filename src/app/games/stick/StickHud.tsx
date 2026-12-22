import { Icon } from '@/components/ui/icon';
import { ENERGY_MAX, STATION_LENGTH, type GamePhase, type GameState } from './engine';
import styles from './stick.module.css';

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  runCoins: number;
  combo: number;
  maxCombo: number;
  bridges: number;
  station: number;
  energy: number;
  shield: boolean;
  coinAhead: boolean;
  inverted: boolean;
  /** ahead：障碍还在前面；passed：已从桥下经过，该翻回来了。 */
  hazard: 'none' | 'ahead' | 'passed';
}

export function takeHudSnapshot(state: GameState): HudSnapshot {
  const hazard = state.hazards[0];
  const { inverted } = state.hero;
  return {
    phase: state.phase,
    score: state.score,
    runCoins: state.runCoins,
    combo: state.combo,
    maxCombo: state.maxCombo,
    bridges: state.bridges,
    station: state.station,
    energy: state.energy,
    shield: state.shield,
    coinAhead: state.coins.some(coin => !coin.collected && coin.x > state.hero.x - 10),
    inverted,
    hazard: !hazard ? 'none' : !hazard.cleared ? 'ahead' : inverted ? 'passed' : 'none'
  };
}

export function sameSnapshot(a: HudSnapshot, b: HudSnapshot) {
  return (Object.keys(a) as Array<keyof HudSnapshot>).every(key => a[key] === b[key]);
}

export function StickHud({ hud, best }: { hud: HudSnapshot; best: number }) {
  const done = hud.bridges % STATION_LENGTH;
  const beating = best > 0 && hud.score > best;

  return (
    <div className={styles.hud}>
      <div className={styles.side} data-align="start">
        <div
          className={styles.energy}
          data-ready={hud.shield || undefined}
          role="img"
          aria-label={hud.shield ? '护盾已就绪' : `星光 ${hud.energy}/${ENERGY_MAX}`}
        >
          <Icon name="safety-certificate" size="sm" />
          <span className={styles.energyBar}>
            {Array.from({ length: ENERGY_MAX }, (_, i) => (
              <span key={i} data-on={i < hud.energy || undefined} />
            ))}
          </span>
        </div>
        {hud.combo >= 2 ? (
          <span key={hud.combo} className={styles.combo}>
            <Icon name="heart-filled" size="sm" label="连击" />×{hud.combo}
          </span>
        ) : null}
      </div>

      <div className={styles.scoreBlock}>
        <span key={hud.score} className={`${styles.score} ${hud.score > 0 ? styles.scorePop : ''}`} aria-live="polite">
          {hud.score}
        </span>
        <span className={styles.route} role="img" aria-label={`第 ${hud.station} 站，已过 ${done}/${STATION_LENGTH} 座桥`}>
          <span className={styles.routeLabel}>第 {hud.station} 站</span>
          <span className={styles.routeDots}>
            {Array.from({ length: STATION_LENGTH }, (_, i) => (
              <span key={i} data-on={i < done || undefined} data-current={i === done || undefined} />
            ))}
          </span>
        </span>
      </div>

      <div className={styles.side}>
        {best > 0 ? (
          <span className={styles.pill} data-tone={beating ? 'primary' : undefined}>
            <Icon name="trophy" size="sm" label={beating ? '新纪录' : '最高'} />
            {Math.max(best, hud.score)}
          </span>
        ) : null}
        {hud.runCoins > 0 ? (
          <span key={hud.runCoins} className={`${styles.pill} ${styles.pillPop}`}>
            <Icon name="star-filled" size="sm" label="本局星币" className={styles.coinIcon} />
            {hud.runCoins}
          </span>
        ) : null}
      </div>
    </div>
  );
}
