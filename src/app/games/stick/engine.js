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
 *   - Moving Platforms: after a few bridges, selected target platforms gently oscillate horizontally
 *     within a visible range so the player times the stick drop.
 *   - Journey: every STATION_LENGTH bridges reach a station with a wide resting platform.
 *   - Starlight: coins (+1) and bullseyes (+2) fill one meter; full = one automatic rescue.
 *   - Hazards: from station 2 on, some wide gaps must be crossed underneath the bridge.
 */

/** 每站的桥数。 */
export const STATION_LENGTH = 10;
/** 星光能量上限，满了自动变成一次护盾。 */
export const ENERGY_MAX = 8;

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
  /** 松手时短于此长度（约 0.15 秒）按误触处理，见 releaseAction。须小于最窄间隙 62。 */
  minStickLength: 50,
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
  invertBonkGrace: 5,
  /** Half-range around a hazard where an upright hero is hit. */
  hazardReach: 18,
  /** 障碍前后各留出的安全距离，按 hazardWalkSpeed 折算约 0.36 秒，够翻下去再翻回来。 */
  hazardMargin: 78,
  /** Slower walk while a hazard is on this gap (px/sec). */
  hazardWalkSpeed: 218,
  /** Seconds of the starlight rescue flight. */
  rescueDuration: 0.85
};

/** 连击 1、2 为 +2，之后每多两次再加 1，封顶 +6。 */
export function bullseyePoints(combo) {
  return Math.min(6, 2 + Math.floor((Math.max(1, combo) - 1) / 2));
}

export function stationOf(bridges) {
  return Math.floor(bridges / STATION_LENGTH) + 1;
}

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
    /** 站台所属的站点序号，0 表示普通平台。 */
    station: opts.station || 0,
    bullseyeHit: false
  };
}

/**
 * Generate the next platform, hanging star coins and hazards.
 * @param {object} currentPlatform
 * @param {number} bridges 已走过的桥数。不用分数，否则连击加分会让难度跳得过快
 * @param {number} nextId
 * @param {() => number} [rng]
 */
export function generateNextStage(currentPlatform, bridges, nextId, rng = Math.random) {
  const station = stationOf(bridges);
  const step = bridges % STATION_LENGTH;
  const reachesStation = step === STATION_LENGTH - 1;
  // 每站开头两座桥放松一下，形成起伏
  const ease = station > 1 && step < 2 ? 0.65 : 1;
  const difficulty = Math.min(1, bridges / 22) * ease;
  // 护盾会明显拉长熟练玩家的一局，主曲线到顶后继续收窄到第 80 座桥，保持张力
  const late = Math.min(1, Math.max(0, (bridges - 22) / 58)) * ease;
  // 每站第 4 座桥固定出现障碍，新规则能尽早且稳定地被看到
  const hazardStep = station > 1 && step === 3;

  const minW = Math.round(52 - difficulty * 22 - late * 10); // 52 -> 30 -> 20
  const maxW = Math.round(112 - difficulty * 34 - late * 34); // 112 -> 78 -> 44
  const w = reachesStation ? 104 : Math.round(minW + rng() * (maxW - minW));

  const hazardGap = (WORLD.hazardMargin + WORLD.hazardReach) * 2;
  const minGap = hazardStep ? hazardGap : Math.round(62 + difficulty * 18); // 62 -> 80
  const maxGap = reachesStation ? 180 : hazardStep ? hazardGap + 36 : Math.round(205 + difficulty * 65); // 205 -> 270
  const gap = Math.round(minGap + rng() * (maxGap - minGap));

  const gapStart = currentPlatform.x + currentPlatform.w;
  const x = gapStart + gap;

  const hazards = [];
  // 偶数站以障碍为主，奇数站以移动平台为主
  const hazardChance = station % 2 === 0 ? 0.6 : 0.35;
  if (station > 1 && !reachesStation && step >= 2 && gap >= hazardGap && (hazardStep || rng() < hazardChance)) {
    const inset = WORLD.hazardMargin + WORLD.hazardReach;
    hazards.push({
      id: `${nextId}-h0`,
      x: Math.round(gapStart + inset + rng() * (gap - inset * 2)),
      phase: rng() * Math.PI * 2,
      cleared: false
    });
  }

  let moveRange = 0;
  let moveSpeed = 0;
  let movePhase = 0;
  // 障碍桥的目标平台不移动，避免两种要求叠在一起
  const allowMoving = bridges >= 4 && gap >= 92 && hazards.length === 0 && !reachesStation;
  const moveChance = Math.min(0.6, 0.22 + difficulty * 0.22 + (station > 1 && station % 2 === 1 ? 0.16 : 0));
  if (allowMoving && rng() < moveChance) {
    const maxSafeRange = Math.min(34, Math.floor((gap - 64) * 0.45));
    if (maxSafeRange >= 12) {
      moveRange = Math.round(12 + rng() * (maxSafeRange - 12));
      moveSpeed = 1.25 + rng() * 0.95 + late * 0.4;
      movePhase = rng() * Math.PI * 2;
    }
  }

  const platform = createPlatform(x, w, {
    id: nextId,
    moveRange,
    moveSpeed,
    movePhase,
    station: reachesStation ? station + 1 : 0
  });

  const coins = [];
  const addCoin = coinX => coins.push({
    id: `${nextId}-c${coins.length}`,
    x: Math.round(coinX),
    y: WORLD.platformTop + 26,
    collected: false,
    bobPhase: rng() * Math.PI * 2 + coins.length * 1.4
  });
  const usableGap = gap - moveRange;

  if (hazards.length > 0) {
    // 金币贴着障碍下方：躲障碍的那段倒挂路程正好能吃到，不会互相冲突
    addCoin(hazards[0].x + (rng() - 0.5) * 32);
  } else if (usableGap >= 72 && (bridges === 0 || rng() < 0.82)) {
    // High spawn rate (82%) so inverted coin-grabbing is a core rhythmic joy
    if (usableGap >= 165 && rng() < 0.42) {
      addCoin(gapStart + usableGap * 0.34);
      addCoin(gapStart + usableGap * 0.66);
    } else {
      addCoin(gapStart + usableGap * (0.34 + rng() * 0.32));
    }
  }

  return { platform, coins, hazards };
}

/**
 * Create a fresh initial game state.
 * @param {() => number} [rng]
 */
export function createInitialState(rng = Math.random) {
  const first = createPlatform(WORLD.anchorLeft, WORLD.initialPlatformWidth, { id: 1 });
  const { platform: second, coins, hazards } = generateNextStage(first, 0, 2, rng);

  return {
    phase: 'idle', // 'idle' | 'growing' | 'falling' | 'walking' | 'sliding' | 'rescuing' | 'dying' | 'gameover'
    score: 0,
    runCoins: 0,
    combo: 0,
    maxCombo: 0,
    perfectCount: 0,
    /** 已走过的桥数，决定站点和难度。 */
    bridges: 0,
    station: 1,
    energy: 0,
    shield: false,
    /** 平台滑动期间就按住时记下，准备好后立即开始伸长。 */
    holdQueued: false,
    /** 还没走上桥时的翻身操作，走上桥后立即执行。 */
    flipQueued: false,
    rescue: null,
    nextPlatformId: 3,
    cameraX: 0,
    targetCameraX: 0,
    time: 0,
    shake: 0,
    platforms: [first, second],
    currentIndex: 0,
    coins,
    hazards,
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
    events: [],
    /** 两帧之间由输入产生的事件，下一次 step() 一并发出。 */
    pending: []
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
  state.pending.push({ type: 'grow-start' });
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
  state.pending.push({ type: 'grow-end', length: state.stick.length });
  return true;
}

/** 收回还没松手的桥。用于暂停、切走页面，避免回来时直接判失误。 */
export function cancelGrowing(state) {
  state.holdQueued = false;
  if (state.phase !== 'growing') return false;
  state.phase = 'idle';
  state.stick.length = 0;
  state.pending.push({ type: 'grow-end', length: 0 });
  return true;
}

function invertHero(state, events) {
  state.hero.inverted = !state.hero.inverted;
  events.push({ type: 'flip', inverted: state.hero.inverted, x: state.hero.x, y: state.hero.y });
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
  if (state.hero.x <= currentRight - 4) {
    state.flipQueued = !state.flipQueued;
    return true;
  }
  if (state.hero.x >= next.x - WORLD.invertBonkGrace) return false;

  invertHero(state, state.pending);
  return true;
}

/**
 * 单指操作入口：待机时伸长，走桥时翻身，过渡期间先记下按住状态。
 * @returns {'grow' | 'flip' | 'queue' | null}
 */
export function pressAction(state) {
  if (startGrowing(state)) return 'grow';
  if (state.phase === 'walking') {
    if (toggleInvert(state)) return 'flip';
    if (!state.stick.willSucceed) return null;
  } else if (state.phase !== 'sliding' && state.phase !== 'rescuing') {
    return null;
  }
  state.holdQueued = true;
  return 'queue';
}

export function releaseAction(state) {
  state.holdQueued = false;
  // 比最窄间隙还短的桥必然失败，多半是误触，直接收回
  if (state.phase === 'growing' && state.stick.length < WORLD.minStickLength) return cancelGrowing(state);
  return releaseStick(state);
}

function addEnergy(state, amount) {
  if (state.shield) return;
  state.energy = Math.min(ENERGY_MAX, state.energy + amount);
  if (state.energy >= ENERGY_MAX) {
    state.shield = true;
    state.events.push({ type: 'shield-ready', x: state.hero.x, y: state.hero.y });
  }
}

/** 失误：有护盾就被星光送到下一座平台，否则坠落。 */
function failRun(state, type, x, y, bonked) {
  state.events.push({ type, x, y });
  state.shake = Math.max(state.shake, bonked ? 7 : 0);
  state.hero.bonked = bonked;
  state.flipQueued = false;
  if (state.shield) {
    const next = state.platforms[state.currentIndex + 1];
    state.shield = false;
    state.energy = 0;
    state.combo = 0;
    state.hero.inverted = false;
    state.rescue = { t: 0, fromX: state.hero.x, toX: next.x + next.w - 22 };
    state.phase = 'rescuing';
    state.events.push({ type: 'rescue', x, y: WORLD.platformTop });
    return;
  }
  state.hero.vy = bonked ? -140 : -60;
  state.phase = 'dying';
}

function reachPlatform(state, rng) {
  state.hero.inverted = false;
  state.hero.bonked = false;
  state.hero.squash = 0.22;
  state.flipQueued = false;
  state.currentIndex += 1;
  state.bridges += 1;
  const landed = state.platforms[state.currentIndex];
  const upcoming = generateNextStage(landed, state.bridges, state.nextPlatformId++, rng);
  state.platforms.push(upcoming.platform);
  state.coins = upcoming.coins;
  state.hazards = upcoming.hazards;
  state.targetCameraX = landed.x - WORLD.anchorLeft;
  state.phase = 'sliding';
  state.events.push({ type: 'platform-reach', x: state.hero.x, y: WORLD.platformTop });
  const station = stationOf(state.bridges);
  if (station !== state.station) {
    state.station = station;
    state.events.push({ type: 'station', station, x: landed.x + landed.w / 2, y: WORLD.platformTop });
  }
}

function swingMissedStick(state, dt) {
  if (state.hero.bonked || state.stick.angle >= Math.PI) return;
  state.stick.angularVel = Math.max(state.stick.angularVel, 4.5) + WORLD.stickFallGravity * dt;
  state.stick.angle = Math.min(Math.PI, state.stick.angle + state.stick.angularVel * dt);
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
  state.events = state.pending;
  state.pending = [];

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
          const points = bullseyePoints(state.combo);
          state.score += points;
          state.events.push({
            type: 'bullseye',
            x: next.x + next.w / 2,
            y: WORLD.platformTop,
            combo: state.combo,
            points
          });
          addEnergy(state, 2);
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
    const { hero } = state;
    const current = state.platforms[state.currentIndex];
    const next = state.platforms[state.currentIndex + 1];
    const slow = state.hazards.length > 0 && hero.x < next.x;
    hero.x += (slow ? WORLD.hazardWalkSpeed : WORLD.walkSpeed) * clampedDt;
    hero.walkCycle += clampedDt * (slow ? 11 : 15);

    if (state.flipQueued && hero.x > current.x + current.w - 4) {
      state.flipQueued = false;
      invertHero(state, state.events);
    }

    for (const hazard of state.hazards) {
      if (hazard.cleared) continue;
      if (hero.x - hazard.x > WORLD.hazardReach) {
        hazard.cleared = true;
        state.events.push({ type: 'hazard-pass', x: hazard.x, y: WORLD.platformTop });
      } else if (!hero.inverted && hazard.x - hero.x < WORLD.hazardReach) {
        failRun(state, 'hazard-hit', hero.x, WORLD.platformTop - 14, true);
        return state.events;
      }
    }

    // Collect hanging coins if hero is inverted
    if (hero.inverted) {
      for (const coin of state.coins) {
        if (coin.collected) continue;
        const dx = hero.x - coin.x;
        const dy = WORLD.platformTop + 20 - coin.y;
        if (dx * dx + dy * dy <= WORLD.coinPickupRadius * WORLD.coinPickupRadius) {
          coin.collected = true;
          state.runCoins += 1;
          state.events.push({ type: 'coin', x: coin.x, y: coin.y, runCoins: state.runCoins });
          addEnergy(state, 1);
        }
      }

      // 倒挂撞上下一座平台的侧壁。搭桥时已得的分保留，与原版 Stick Hero 一致
      if (hero.x + WORLD.heroHalfWidth - WORLD.invertBonkGrace >= next.x) {
        hero.x = next.x - WORLD.heroHalfWidth;
        failRun(state, 'bonk', hero.x, WORLD.platformTop + 16, true);
        return state.events;
      }
    }

    // Reached destination
    if (hero.x >= hero.targetX) {
      hero.x = hero.targetX;
      if (state.stick.willSucceed) reachPlatform(state, rng);
      else failRun(state, 'fall', hero.x, WORLD.platformTop, false);
    }
    return state.events;
  }

  if (state.phase === 'rescuing') {
    const { rescue, hero } = state;
    rescue.t = Math.min(1, rescue.t + clampedDt / WORLD.rescueDuration);
    swingMissedStick(state, clampedDt);
    // 先明显下坠一小段，再被托起，玩家能看清这次是被救回来的
    const dip = Math.sin(Math.min(1, rescue.t / 0.3) * Math.PI) * 38;
    const u = Math.max(0, (rescue.t - 0.24) / 0.76);
    const eased = u * u * (3 - 2 * u);
    hero.x = rescue.fromX + (rescue.toX - rescue.fromX) * eased;
    hero.y = WORLD.platformTop + dip - Math.sin(u * Math.PI) * 92;
    hero.rotation = Math.sin(rescue.t * Math.PI * 2) * 0.32;
    if (rescue.t >= 1) {
      hero.y = WORLD.platformTop;
      hero.rotation = 0;
      state.rescue = null;
      reachPlatform(state, rng);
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
      if (state.holdQueued) {
        state.holdQueued = false;
        startGrowing(state);
      }
    } else {
      state.cameraX += Math.sign(diff) * step;
    }
    return state.events;
  }

  if (state.phase === 'dying') {
    swingMissedStick(state, clampedDt);

    state.hero.vy += WORLD.heroFallGravity * clampedDt;
    state.hero.y += state.hero.vy * clampedDt;
    state.hero.rotation += (state.hero.bonked ? -8.5 : 5.5) * clampedDt;

    if (state.hero.y > WORLD.height + 90) {
      state.phase = 'gameover';
      state.events.push({
        type: 'gameover',
        score: state.score,
        runCoins: state.runCoins,
        maxCombo: state.maxCombo,
        bridges: state.bridges,
        station: state.station
      });
    }
    return state.events;
  }

  return state.events;
}
