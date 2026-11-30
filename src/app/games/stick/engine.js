/**
 * 星桥 (Star Bridge) — Pure deterministic Stick Hero game engine.
 *
 * Core 4 variables:
 *   - Platform width (`platform.w`)
 *   - Gap between platforms (`next.x - (current.x + current.w)`)
 *   - Stick length (`stick.length`)
 *   - Stick rotation angle (`stick.angle`, in radians: 0 = upright, PI/2 = flat, PI = fallen)
 *
 * Advanced mechanics:
 *   - Red Heart Bullseye (`bullseyeHalfWidth`): landing tip inside target platform center
 *     awards double points (+2) and increments combo streak.
 *   - Inverted Walk (`hero.inverted`): tap/press while crossing the gap to flip underneath
 *     the bridge and collect hanging star coins; hitting the next platform edge while
 *     inverted causes a wall-bonk fall!
 *   - Moving Platforms: after score >= 5, selected target platforms gently oscillate horizontally
 *     within a visible range so the player times the stick drop.
 */

export const WORLD = {
  /** Logical virtual height; width adapts dynamically to viewport aspect ratio. */
  height: 760,
  /** Y coordinate of the top surface of all platforms (measured from top). */
  platformTop: 515,
  /** Anchor X of the current platform's left edge after camera settles. */
  anchorLeft: 76,
  /** First platform width. */
  initialPlatformWidth: 108,
  /** Stick growth speed in logical px/sec. */
  stickGrowSpeed: 335,
  /** Maximum stick length to prevent infinite holding. */
  maxStickLength: 620,
  /** Stick angular acceleration when dropping (rad/sec^2). */
  stickFallGravity: 15.5,
  /** Hero walking speed across the bridge (px/sec). */
  walkSpeed: 295,
  /** Camera slide speed when advancing to the next platform (px/sec). */
  slideSpeed: 640,
  /** Hero fall gravity (px/sec^2). */
  heroFallGravity: 1950,
  /** Half-width of the red heart bullseye zone at platform center. */
  bullseyeHalfWidth: 7.5,
  /** Visual half-width of the hero body for collision checks. */
  heroHalfWidth: 11,
  /** Hero height above/below the bridge surface. */
  heroHeight: 28,
  /** Coin pickup radius (generous & snappy). */
  coinPickupRadius: 24,
  /** Grace margin at platform lip so last-millisecond upright flips feel heroic. */
  invertBonkGrace: 5
};

/**
 * Create a new platform.
 * @param {number} x
 * @param {number} w
 * @param {object} [opts]
 */
export function createPlatform(x, w, opts = {}) {
  const moveRange = opts.moveRange || 0;
  const moveSpeed = opts.moveSpeed || 0;
  const movePhase = opts.movePhase || 0;
  return {
    id: opts.id ?? 0,
    x,
    baseX: x,
    w,
    moveRange,
    moveSpeed,
    movePhase,
    bullseyeHit: false
  };
}

/**
 * Generate the next platform & hanging star coins based on current score.
 * @param {object} currentPlatform
 * @param {number} score
 * @param {number} nextId
 * @param {() => number} [rng]
 */
export function generateNextStage(currentPlatform, score, nextId, rng = Math.random) {
  const difficulty = Math.min(1, score / 28);
  const minW = Math.round(52 - difficulty * 22); // 52 -> 30
  const maxW = Math.round(112 - difficulty * 34); // 112 -> 78
  const w = Math.round(minW + rng() * (maxW - minW));

  const minGap = Math.round(62 + difficulty * 18); // 62 -> 80
  const maxGap = Math.round(205 + difficulty * 65); // 205 -> 270
  const gap = Math.round(minGap + rng() * (maxGap - minGap));

  const x = currentPlatform.x + currentPlatform.w + gap;

  // Moving platforms appear occasionally starting at score >= 5
  let moveRange = 0;
  let moveSpeed = 0;
  let movePhase = 0;
  const allowMoving = score >= 5 && gap >= 92;
  if (allowMoving && rng() < Math.min(0.45, 0.22 + difficulty * 0.22)) {
    const maxSafeRange = Math.min(34, Math.floor((gap - 64) * 0.45));
    if (maxSafeRange >= 12) {
      moveRange = Math.round(12 + rng() * (maxSafeRange - 12));
      moveSpeed = 1.25 + rng() * 0.95;
      movePhase = rng() * Math.PI * 2;
    }
  }

  const platform = createPlatform(x, w, {
    id: nextId,
    moveRange,
    moveSpeed,
    movePhase
  });

  // Spawn 1 (or 2 on wide gaps) hanging star coins under the bridge in the gap
  const coins = [];
  const gapStart = currentPlatform.x + currentPlatform.w;
  const gapEnd = x - moveRange;
  const usableGap = gapEnd - gapStart;

  if (usableGap >= 72) {
    // High spawn rate (82%) so inverted coin-grabbing is a core rhythmic joy
    if (score === 0 || rng() < 0.82) {
      const count = usableGap >= 165 && rng() < 0.42 ? 2 : 1;
      if (count === 1) {
        const t = 0.34 + rng() * 0.32;
        coins.push({
          id: `${nextId}-c0`,
          x: Math.round(gapStart + usableGap * t),
          y: WORLD.platformTop + 26,
          collected: false,
          bobPhase: rng() * Math.PI * 2
        });
      } else {
        coins.push({
          id: `${nextId}-c0`,
          x: Math.round(gapStart + usableGap * 0.34),
          y: WORLD.platformTop + 26,
          collected: false,
          bobPhase: rng() * Math.PI * 2
        });
        coins.push({
          id: `${nextId}-c1`,
          x: Math.round(gapStart + usableGap * 0.66),
          y: WORLD.platformTop + 26,
          collected: false,
          bobPhase: rng() * Math.PI * 2 + 1.4
        });
      }
    }
  }

  return { platform, coins };
}

/**
 * Create a fresh initial game state.
 * @param {() => number} [rng]
 */
export function createInitialState(rng = Math.random) {
  const first = createPlatform(WORLD.anchorLeft, WORLD.initialPlatformWidth, { id: 1 });
  const { platform: second, coins } = generateNextStage(first, 0, 2, rng);

  return {
    phase: 'idle', // 'idle' | 'growing' | 'falling' | 'walking' | 'sliding' | 'dying' | 'gameover'
    score: 0,
    runCoins: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    nextPlatformId: 3,
    cameraX: 0,
    targetCameraX: 0,
    time: 0,
    shake: 0,
    platforms: [first, second],
    currentIndex: 0,
    coins,
    stick: {
      originX: first.x + first.w,
      length: 0,
      angle: 0, // radians: 0 = straight up, PI/2 = flat right, PI = hanging down
      angularVel: 0,
      landed: false,
      willSucceed: false,
      willBullseye: false
    },
    hero: {
      x: first.x + first.w - 22,
      y: WORLD.platformTop,
      vy: 0,
      inverted: false,
      walkCycle: 0,
      targetX: first.x + first.w - 22,
      flipAnim: 1, // 1 = upright, -1 = inverted (interpolated for springy flip)
      squash: 0, // positive = squashed down, negative = stretched up
      bonked: false,
      rotation: 0
    },
    /** Ephemeral events emitted during step() for audio/particles/floating text. */
    events: []
  };
}

/**
 * Evaluate where the dropped stick tip lands relative to the next platform.
 * @param {object} state
 */
export function evaluateStickLanding(state) {
  const next = state.platforms[state.currentIndex + 1];
  const tipX = state.stick.originX + state.stick.length;
  const landedOnPlatform = tipX >= next.x && tipX <= next.x + next.w;
  const center = next.x + next.w / 2;
  const isBullseye = landedOnPlatform && Math.abs(tipX - center) <= WORLD.bullseyeHalfWidth;
  return { tipX, landedOnPlatform, isBullseye };
}

/**
 * Start growing the stick (pointer down / key down).
 * Returns true if action was accepted.
 */
export function startGrowing(state) {
  if (state.phase !== 'idle') return false;
  const current = state.platforms[state.currentIndex];
  state.phase = 'growing';
  state.stick = {
    originX: current.x + current.w,
    length: 0,
    angle: 0,
    angularVel: 0,
    landed: false,
    willSucceed: false,
    willBullseye: false
  };
  state.events.push({ type: 'grow-start' });
  return true;
}

/**
 * Release the stick so it falls forward.
 * Returns true if action was accepted.
 */
export function releaseStick(state) {
  if (state.phase !== 'growing') return false;
  state.phase = 'falling';
  state.stick.angularVel = 0.6;
  state.events.push({ type: 'grow-end', length: state.stick.length });
  return true;
}

/**
 * Toggle hero upside-down while walking over the gap!
 * Returns true if flipped.
 */
export function toggleInvert(state) {
  if (state.phase !== 'walking') return false;
  const current = state.platforms[state.currentIndex];
  const next = state.platforms[state.currentIndex + 1];
  const currentRight = current.x + current.w;

  // Can only flip once hero has stepped onto the bridge gap and before stepping onto next platform
  if (state.hero.x <= currentRight - 4) return false;
  if (state.hero.x >= next.x - WORLD.invertBonkGrace) return false;

  state.hero.inverted = !state.hero.inverted;
  state.events.push({
    type: 'flip',
    inverted: state.hero.inverted,
    x: state.hero.x,
    y: state.hero.y
  });
  return true;
}

/**
 * Advance the game simulation by `dt` seconds.
 * @param {object} state
 * @param {number} dt
 * @param {() => number} [rng]
 */
export function stepGame(state, dt, rng = Math.random) {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  state.time += clampedDt;
  state.events = [];

  // Decay screen shake
  if (state.shake > 0) {
    state.shake = Math.max(0, state.shake - clampedDt * 28);
  }

  // Smoothly interpolate hero flip spring & squash recovery
  const targetFlip = state.hero.inverted ? -1 : 1;
  state.hero.flipAnim += (targetFlip - state.hero.flipAnim) * Math.min(1, clampedDt * 24);
  state.hero.squash *= Math.max(0, 1 - clampedDt * 14);

  // Update moving platform (only while idle or growing; once stick drops, platform locks so walk is fair!)
  const nextPlatform = state.platforms[state.currentIndex + 1];
  if (nextPlatform && nextPlatform.moveRange > 0 && (state.phase === 'idle' || state.phase === 'growing')) {
    nextPlatform.x =
      nextPlatform.baseX + Math.sin(state.time * nextPlatform.moveSpeed + nextPlatform.movePhase) * nextPlatform.moveRange;
  }

  if (state.phase === 'growing') {
    state.stick.length = Math.min(WORLD.maxStickLength, state.stick.length + WORLD.stickGrowSpeed * clampedDt);
    state.hero.squash = Math.min(0.18, state.hero.squash + clampedDt * 0.6);
    if (state.stick.length >= WORLD.maxStickLength) {
      releaseStick(state);
    }
    return state.events;
  }

  if (state.phase === 'falling') {
    state.stick.angularVel += WORLD.stickFallGravity * clampedDt;
    state.stick.angle += state.stick.angularVel * clampedDt;

    if (state.stick.angle >= Math.PI / 2) {
      state.stick.angle = Math.PI / 2;
      state.stick.landed = true;
      const { tipX, landedOnPlatform, isBullseye } = evaluateStickLanding(state);
      state.stick.willSucceed = landedOnPlatform;
      state.stick.willBullseye = isBullseye;

      state.shake = isBullseye ? 5.5 : 3;
      state.events.push({
        type: 'stick-land',
        x: tipX,
        y: WORLD.platformTop,
        landedOnPlatform,
        isBullseye
      });

      if (landedOnPlatform) {
        const next = state.platforms[state.currentIndex + 1];
        // Award bullseye feedback immediately on stick touch for crisp rhythm!
        if (isBullseye) {
          next.bullseyeHit = true;
          state.combo += 1;
          if (state.combo > state.maxCombo) state.maxCombo = state.combo;
          state.perfectCount += 1;
          state.score += 2;
          state.events.push({
            type: 'bullseye',
            x: next.x + next.w / 2,
            y: WORLD.platformTop,
            combo: state.combo,
            points: 2
          });
        } else {
          state.combo = 0;
          state.score += 1;
          state.events.push({
            type: 'score',
            x: next.x + next.w / 2,
            y: WORLD.platformTop,
            points: 1
          });
        }
        state.hero.targetX = next.x + next.w - 22;
      } else {
        // Hero walks to the tip of the stick, then plunges
        state.hero.targetX = tipX;
      }

      state.phase = 'walking';
    }
    return state.events;
  }

  if (state.phase === 'walking') {
    const next = state.platforms[state.currentIndex + 1];
    state.hero.x += WORLD.walkSpeed * clampedDt;
    state.hero.walkCycle += clampedDt * 15;

    // Collect hanging coins if hero is inverted
    if (state.hero.inverted) {
      for (const coin of state.coins) {
        if (coin.collected) continue;
        const dx = state.hero.x - coin.x;
        const heroCenterY = WORLD.platformTop + 20;
        const dy = heroCenterY - coin.y;
        if (dx * dx + dy * dy <= WORLD.coinPickupRadius * WORLD.coinPickupRadius) {
          coin.collected = true;
          state.runCoins += 1;
          state.events.push({
            type: 'coin',
            x: coin.x,
            y: coin.y,
            runCoins: state.runCoins
          });
        }
      }

      // Check wall-bonk against the left wall of the next platform!
      if (state.hero.x + WORLD.heroHalfWidth - WORLD.invertBonkGrace >= next.x) {
        state.hero.x = next.x - WORLD.heroHalfWidth;
        state.hero.bonked = true;
        state.hero.vy = -140;
        state.shake = 7;
        state.phase = 'dying';
        // Revert the score that was tentatively awarded on stick land if bonked!
        // Wait: better to award score when safely reaching the platform OR revert here.
        // Actually, let's check: if the player bonks while upside down, they didn't survive!
        // Reverting tentative score feels awkward if the HUD already ticked up.
        // Wait: let's keep bullseye chime on stick-land, or even better:
        // Bullseye bonus (+2) triggers on stick land as a reward for precision, OR only if safe?
        // Wait: in original Stick Hero, if you hit the red dot AND die by bonking upside down,
        // the +1 bonus was already scored when the stick landed, and the run ends on bonk.
        // That's actually super satisfying & authentic to Stick Hero!
        state.events.push({
          type: 'bonk',
          x: state.hero.x,
          y: WORLD.platformTop + 16
        });
        return state.events;
      }
    }

    // Reached destination
    if (state.hero.x >= state.hero.targetX) {
      state.hero.x = state.hero.targetX;

      if (state.stick.willSucceed) {
        state.hero.inverted = false;
        state.hero.squash = 0.22;
        state.currentIndex += 1;
        const landed = state.platforms[state.currentIndex];
        const { platform: upcoming, coins } = generateNextStage(
          landed,
          state.score,
          state.nextPlatformId++,
          rng
        );
        state.platforms.push(upcoming);
        state.coins = coins;
        state.targetCameraX = landed.x - WORLD.anchorLeft;
        state.phase = 'sliding';
        state.events.push({
          type: 'platform-reach',
          x: state.hero.x,
          y: WORLD.platformTop
        });
      } else {
        // Missed the platform: stick swings down to 180 deg and hero falls
        state.hero.vy = -60;
        state.phase = 'dying';
        state.events.push({
          type: 'fall',
          x: state.hero.x,
          y: WORLD.platformTop
        });
      }
    }
    return state.events;
  }

  if (state.phase === 'sliding') {
    const diff = state.targetCameraX - state.cameraX;
    const step = Math.max(WORLD.slideSpeed * clampedDt, Math.abs(diff) * Math.min(1, clampedDt * 10));
    if (Math.abs(diff) <= step + 0.5) {
      state.cameraX = state.targetCameraX;
      // Prune old platforms far off-screen to keep array tiny
      if (state.currentIndex > 2) {
        const drop = state.currentIndex - 1;
        state.platforms.splice(0, drop);
        state.currentIndex -= drop;
      }
      state.phase = 'idle';
      state.events.push({ type: 'ready' });
    } else {
      state.cameraX += Math.sign(diff) * step;
    }
    return state.events;
  }

  if (state.phase === 'dying') {
    // Swing the missed stick down to PI (if hero didn't bonk on a valid bridge)
    if (!state.hero.bonked && state.stick.angle < Math.PI) {
      state.stick.angularVel = Math.max(state.stick.angularVel, 4.5) + WORLD.stickFallGravity * clampedDt;
      state.stick.angle = Math.min(Math.PI, state.stick.angle + state.stick.angularVel * clampedDt);
    }

    state.hero.vy += WORLD.heroFallGravity * clampedDt;
    state.hero.y += state.hero.vy * clampedDt;
    state.hero.rotation += (state.hero.bonked ? -8.5 : 5.5) * clampedDt;

    if (state.hero.y > WORLD.height + 90) {
      state.phase = 'gameover';
      state.events.push({
        type: 'gameover',
        score: state.score,
        runCoins: state.runCoins,
        maxCombo: state.maxCombo
      });
    }
    return state.events;
  }

  return state.events;
}
