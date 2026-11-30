/** AI opponent for Chinese 8-Ball (Easy / Medium / Pro). */

import { BALL_RADIUS, HALF_LENGTH, HALF_WIDTH, powerToSpeed, type Ball } from './physics';
import { canPlace, KITCHEN_LINE, type GameState } from './rules';

export type AiDifficulty = 'easy' | 'medium' | 'pro';

export interface AiShotPlan {
  angle: number;
  power: number;
  spinX: number;
  spinY: number;
  place?: { x: number; z: number };
}

const POCKETS: ReadonlyArray<{ x: number; z: number }> = [
  { x: HALF_LENGTH - 0.015, z: HALF_WIDTH - 0.015 },
  { x: HALF_LENGTH - 0.015, z: -(HALF_WIDTH - 0.015) },
  { x: -(HALF_LENGTH - 0.015), z: HALF_WIDTH - 0.015 },
  { x: -(HALF_LENGTH - 0.015), z: -(HALF_WIDTH - 0.015) },
  { x: 0, z: HALF_WIDTH - 0.008 },
  { x: 0, z: -(HALF_WIDTH - 0.008) }
];

function isSegmentClear(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  balls: Ball[],
  ignoreIds: Set<number>,
  clearance = BALL_RADIUS * 2.02
): boolean {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) return true;
  for (const ball of balls) {
    if (ball.pocketed || ignoreIds.has(ball.id)) continue;
    const t = Math.max(0, Math.min(1, ((ball.x - ax) * dx + (ball.z - az) * dz) / lenSq));
    const px = ax + dx * t;
    const pz = az + dz * t;
    if (Math.hypot(ball.x - px, ball.z - pz) < clearance) {
      return false;
    }
  }
  return true;
}

function legalTargets(state: GameState): Ball[] {
  const active = state.balls.filter(b => b.id !== 0 && !b.pocketed);
  if (state.open || state.groups[state.current] == null) {
    return active.filter(b => b.id !== 8);
  }
  const group = state.groups[state.current];
  const mine = active.filter(b => (group === 'solid' ? b.id >= 1 && b.id <= 7 : b.id >= 9 && b.id <= 15));
  if (mine.length === 0) {
    return active.filter(b => b.id === 8);
  }
  return mine;
}

function pickBestPlacement(state: GameState, targets: Ball[]): { x: number; z: number } | undefined {
  if (!state.ballInHand) return undefined;
  const minX = -HALF_LENGTH + BALL_RADIUS + 0.06;
  const maxX = state.ballInHand === 'kitchen' ? KITCHEN_LINE - 0.02 : HALF_LENGTH - BALL_RADIUS - 0.06;
  const minZ = -HALF_WIDTH + BALL_RADIUS + 0.06;
  const maxZ = HALF_WIDTH - BALL_RADIUS - 0.06;

  // Prefer placing behind a clean straight-in shot
  let best: { x: number; z: number; score: number } | null = null;
  for (const target of targets) {
    for (const pocket of POCKETS) {
      const toPocketX = pocket.x - target.x;
      const toPocketZ = pocket.z - target.z;
      const distP = Math.hypot(toPocketX, toPocketZ) || 1;
      const ux = toPocketX / distP;
      const uz = toPocketZ / distP;
      const ignore = new Set([0, target.id]);
      if (!isSegmentClear(target.x, target.z, pocket.x, pocket.z, state.balls, ignore, BALL_RADIUS * 1.92)) {
        continue;
      }
      for (const back of [0.36, 0.55, 0.78]) {
        const cx = target.x - ux * (BALL_RADIUS * 2 + back);
        const cz = target.z - uz * (BALL_RADIUS * 2 + back);
        if (cx < minX || cx > maxX || cz < minZ || cz > maxZ) continue;
        if (!canPlace(state, cx, cz)) continue;
        if (!isSegmentClear(cx, cz, target.x - ux * BALL_RADIUS * 2, target.z - uz * BALL_RADIUS * 2, state.balls, ignore)) {
          continue;
        }
        const score = 2.5 - distP - back * 0.4;
        if (!best || score > best.score) {
          best = { x: cx, z: cz, score };
        }
      }
    }
  }
  if (best) return { x: best.x, z: best.z };

  // Fallback grid search for a legal placement
  for (let gx = 0; gx < 6; gx += 1) {
    for (let gz = 0; gz < 5; gz += 1) {
      const x = minX + ((maxX - minX) * (gx + 0.5)) / 6;
      const z = minZ + ((maxZ - minZ) * (gz + 0.5)) / 5;
      if (canPlace(state, x, z)) return { x, z };
    }
  }
  return undefined;
}

export function planAiShot(state: GameState, difficulty: AiDifficulty = 'medium'): AiShotPlan {
  const jitterRad = difficulty === 'easy' ? 0.048 : difficulty === 'medium' ? 0.018 : 0.004;
  const targets = legalTargets(state);

  // Break shot
  if (state.isBreak) {
    const place = state.ballInHand ? { x: -0.92, z: (Math.random() - 0.5) * 0.12 } : undefined;
    const cueX = place?.x ?? (state.balls.find(b => b.id === 0)?.x ?? -0.95);
    const cueZ = place?.z ?? (state.balls.find(b => b.id === 0)?.z ?? 0);
    const apex = state.balls.find(b => b.id === 1 && !b.pocketed) || targets[0];
    const angle = apex ? Math.atan2(apex.z - cueZ, apex.x - cueX) + (Math.random() - 0.5) * 0.025 : 0;
    return {
      angle,
      power: 0.92,
      spinX: 0,
      spinY: 0.15,
      place: place && canPlace(state, place.x, place.z) ? place : undefined
    };
  }

  let cueBall = state.balls.find(b => b.id === 0);
  let place: { x: number; z: number } | undefined;
  if (state.ballInHand || !cueBall || cueBall.pocketed) {
    place = pickBestPlacement(state, targets);
  }
  const cueX = place?.x ?? cueBall?.x ?? -0.95;
  const cueZ = place?.z ?? cueBall?.z ?? 0;

  let bestShot: { angle: number; power: number; score: number } | null = null;

  for (const target of targets) {
    for (const pocket of POCKETS) {
      const toPocketX = pocket.x - target.x;
      const toPocketZ = pocket.z - target.z;
      const distPocket = Math.hypot(toPocketX, toPocketZ);
      if (distPocket < 0.03) continue;
      const ux = toPocketX / distPocket;
      const uz = toPocketZ / distPocket;

      // Ghost ball contact center
      const ghostX = target.x - ux * BALL_RADIUS * 2;
      const ghostZ = target.z - uz * BALL_RADIUS * 2;
      const toGhostX = ghostX - cueX;
      const toGhostZ = ghostZ - cueZ;
      const distCue = Math.hypot(toGhostX, toGhostZ);
      if (distCue < 0.01) continue;
      const gx = toGhostX / distCue;
      const gz = toGhostZ / distCue;

      const cosCut = gx * ux + gz * uz;
      if (cosCut < 0.22) continue; // Cut angle too extreme (> ~77 deg)

      const ignore = new Set([0, target.id]);
      const clearCue = isSegmentClear(cueX, cueZ, ghostX, ghostZ, state.balls, ignore, BALL_RADIUS * 1.98);
      const clearObj = isSegmentClear(target.x, target.z, pocket.x, pocket.z, state.balls, ignore, BALL_RADIUS * 1.92);
      if (!clearCue || !clearObj) continue;

      const cutScore = cosCut * 2.2;
      const distScore = 1.6 - (distCue + distPocket) * 0.45;
      const score = cutScore + distScore;
      if (!bestShot || score > bestShot.score) {
        const neededPower = Math.min(0.86, Math.max(0.32, 0.26 + (distCue + distPocket) * 0.24 + (1 - cosCut) * 0.22));
        bestShot = {
          angle: Math.atan2(toGhostZ, toGhostX),
          power: neededPower,
          score
        };
      }
    }
  }

  if (bestShot) {
    const noise = (Math.random() - 0.5) * 2 * jitterRad;
    return {
      angle: bestShot.angle + noise,
      power: bestShot.power,
      spinX: 0,
      spinY: difficulty === 'pro' ? 0.12 : 0,
      place
    };
  }

  // Fallback: hit closest unobstructed legal ball cleanly (safety / contact)
  let fallback: { angle: number; dist: number } | null = null;
  for (const target of targets) {
    const d = Math.hypot(target.x - cueX, target.z - cueZ);
    const ignore = new Set([0, target.id]);
    if (isSegmentClear(cueX, cueZ, target.x, target.z, state.balls, ignore, BALL_RADIUS * 1.9)) {
      if (!fallback || d < fallback.dist) {
        fallback = { angle: Math.atan2(target.z - cueZ, target.x - cueX), dist: d };
      }
    }
  }
  const chosenTarget = targets[0];
  const angle = fallback?.angle ?? (chosenTarget ? Math.atan2(chosenTarget.z - cueZ, chosenTarget.x - cueX) : 0);
  // Ensure enough speed to reach a rail
  const baseSpeed = powerToSpeed(0.55);
  const power = baseSpeed > 0 ? 0.52 : 0.5;
  return {
    angle: angle + (Math.random() - 0.5) * jitterRad,
    power,
    spinX: 0,
    spinY: 0,
    place
  };
}
