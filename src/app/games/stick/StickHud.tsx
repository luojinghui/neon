import type { Failure, GamePhase, GameState } from './engine';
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
