import { Icon } from '@/components/ui/icon';
import { ENERGY_MAX, STATION_LENGTH, type Failure, type GamePhase, type GameState } from './engine';
import type { RunSummary } from './StickResult';
import styles from './stick.module.css';

export interface HudSnapshot {
  phase: GamePhase;
  score: number;
  runCoins: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  missedGate: boolean;
  teaching: boolean;
  bridges: number;
  station: number;
  energy: number;
  shield: boolean;
  inverted: boolean;
  /** ahead：障碍还在前面；passed：已从桥下经过，该翻回来了。 */
  hazard: 'none' | 'ahead' | 'passed';
  failure: Failure | null;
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
    perfectCount: state.perfectCount,
    missedGate: state.missedGate,
    teaching: !!state.teachWait,
    bridges: state.bridges,
    station: state.station,
    energy: state.energy,
    shield: state.shield,
    inverted,
    hazard: !hazard ? 'none' : !hazard.cleared ? 'ahead' : inverted ? 'passed' : 'none',
    failure: state.failure
  };
}

export function sameSnapshot(a: HudSnapshot, b: HudSnapshot) {
  return (Object.keys(a) as Array<keyof HudSnapshot>).every(key => a[key] === b[key]);
}

/** 结算时接在分数下面的一行：新纪录，或离最高分还差多少。 */
function ScoreGoal({ score, previousBest }: { score: number; previousBest: number }) {
  if (score > previousBest) {
    return (
      <span className={styles.goal} data-record>
        <Icon name="trophy" size="sm" />
        {previousBest > 0 ? `新纪录 +${score - previousBest}` : '新纪录'}
      </span>
    );
  }
  if (previousBest === 0) return null;
  return (
    <span className={styles.goal}>
      {score === previousBest ? `追平最高 ${previousBest}` : `距最高 ${previousBest} 还差 ${previousBest - score}`}
    </span>
  );
}

export function StickHud({ hud, best, summary }: { hud: HudSnapshot; best: number; summary: RunSummary | null }) {
  const done = hud.bridges % STATION_LENGTH;
  const beating = best > 0 && hud.score > best;

  return (
    <div className={styles.hud} data-over={summary ? true : undefined}>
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
        {summary ? <ScoreGoal score={hud.score} previousBest={summary.previousBest} /> : null}
      </div>

      <div className={styles.side}>
        {best > 0 && !summary ? (
          <span className={styles.pill} data-tone={beating ? 'primary' : undefined}>
            <Icon name="trophy" size="sm" label={beating ? '新纪录' : '最高'} />
            {Math.max(best, hud.score)}
          </span>
        ) : null}
        {hud.runCoins > 0 && !summary ? (
          <span key={hud.runCoins} className={`${styles.pill} ${styles.pillPop}`}>
            <Icon name="star-filled" size="sm" label="本局星币" className={styles.coinIcon} />
            {hud.runCoins}
          </span>
        ) : null}
      </div>
    </div>
  );
}
