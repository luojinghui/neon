export type TrackCount = 2 | 3;
export type Lane = 0 | 1 | 2; // 0 = inner, 1 = mid/outer, 2 = outer (in 3-track mode)
export type GamePhase = 'idle' | 'playing' | 'paused' | 'over';
export type EntityKind = 'solid' | 'fragile' | 'orb' | 'coin' | 'shield' | 'magnet' | 'comet';

export interface OrbitEntity {
  id: number;
  kind: EntityKind;
  lane: Lane;
  angle: number;
  /** Optional custom radial offset used when magnetized toward the player orb. */
  radiusOverride?: number;
  /** Angular velocity (rad/s) for moving bonus items like shooting comets. */
  angularVel: number;
  arcHalf: number; // angular half-width in radians
  spawnProgress: number; // 0..1 fade-in telegraph
  age: number;
  passed: boolean;
  nearMissed: boolean;
  collected: boolean;
  magnetized: boolean;
  spin: number;
}

export interface TrailPoint {
  angle: number;
  radius: number;
  dash: boolean;
}

export interface JumpBeam {
  angle: number;
  fromRadius: number;
  toRadius: number;
  alpha: number;
  wrap: boolean;
}

export interface Afterimage {
  angle: number;
  radius: number;
  alpha: number;
  scale: number;
  dash: boolean;
}

export interface TapRipple {
  x: number; // normalized (-1..1)
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export interface Particle {
  x: number; // normalized to canvas center (-1..1)
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  tone: 'primary' | 'accent' | 'danger' | 'foreground' | 'warning' | 'success' | 'info';
  shape: 'dot' | 'shard' | 'diamond' | 'star';
  rot: number;
  vrot: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  tone: 'primary' | 'accent' | 'danger' | 'foreground' | 'warning' | 'success' | 'info';
  lineWidth: number;
}

export interface FloatingPop {
  x: number;
  y: number;
  vy: number;
  text: string;
  alpha: number;
  life: number;
  maxLife: number;
  tone: 'primary' | 'accent' | 'danger' | 'foreground' | 'warning' | 'success' | 'info';
  scale: number;
}

export interface OrbitCallbacks {
  onSwitch?: (lane: Lane, trackCount: TrackCount, wrapped: boolean) => void;
  onCrystal?: (combo: number) => void;
  onCoin?: (combo: number) => void;
  onShieldGain?: () => void;
  onShieldBreak?: () => void;
  onMagnetGain?: () => void;
  onComet?: () => void;
  onDash?: () => void;
  onDashDenied?: () => void;
  onShatter?: (combo: number) => void;
  onNearMiss?: () => void;
  onPhaseUp?: (tier: number) => void;
  onGameOver?: (score: number, shatters: number, maxCombo: number, trackCount: TrackCount, coins: number) => void;
}

export interface OrbitSnapshot {
  phase: GamePhase;
  trackCount: TrackCount;
  score: number;
  coins: number;
  combo: number;
  maxCombo: number;
  shatters: number;
  tier: number; // 1..5
  lane: Lane;
  dashEnergy: number; // 0..1
  dashing: boolean;
  shielded: boolean;
  magnetRatio: number; // 0..1 remaining magnet time
  dashDeniedTick: number;
}

export const TRACK_RADII_2: readonly [number, number] = [0.56, 0.8];
export const TRACK_RADII_3: readonly [number, number, number] = [0.46, 0.65, 0.84];
export const PLAYER_RADIUS = 0.042;

export function getTrackRadii(trackCount: TrackCount): readonly number[] {
  return trackCount === 3 ? TRACK_RADII_3 : TRACK_RADII_2;
}

export function getLaneRadius(lane: Lane, trackCount: TrackCount): number {
  const radii = getTrackRadii(trackCount);
  const clamped = Math.min(radii.length - 1, Math.max(0, lane));
  return radii[clamped];
}

const BASE_SPEED = 1.66; // rad/s
const MAX_SPEED = 3.16;
const DASH_DURATION = 0.44;
const DASH_SPEED_MULT = 1.5;
const DASH_PASSIVE_RATE = 0.17; // ~5.9s passive full charge
const DASH_ORB_GAIN = 0.34;
const DASH_COIN_GAIN = 0.22;
const DASH_SHATTER_REFUND = 0.4;
const POST_DASH_GRACE = 0.14;
const MAGNET_DURATION = 5.5;
const SWITCH_DURATION = 0.092;
const SPAWN_TELEGRAPH = 0.46;
const TRAIL_MAX = 32;
const TAU = Math.PI * 2;

function normalizeAngle(a: number): number {
  const m = a % TAU;
  return m < 0 ? m + TAU : m;
}

/** Signed shortest angular distance from `from` to `to` in (-PI, PI]. */
function angleDiff(from: number, to: number): number {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d <= -Math.PI) d += TAU;
  return d;
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function isObstacle(kind: EntityKind): boolean {
  return kind === 'solid' || kind === 'fragile';
}

export class OrbitEngine {
  phase: GamePhase = 'idle';
  trackCount: TrackCount = 2;
  score = 0;
  coins = 0;
  combo = 1;
  maxCombo = 1;
  shatters = 0;
  tier = 1;

  angle = -Math.PI / 2;
  lane: Lane = 1;
  radius = getLaneRadius(1, 2);
  switchFrom = getLaneRadius(1, 2);
  switchTo = getLaneRadius(1, 2);
  switchProgress = 1;
  lastSwitchTime = -10;
  elapsed = 0;

  dashEnergy = 1;
  dashTimer = 0;
  graceTimer = 0;
  shielded = false;
  magnetTimer = 0;
  dashDeniedTick = 0;

  scorePop = 0; // 0..1 visual pop on center score
  hitstop = 0;
  shake = 0;
  ringPulse = 0;
  flashAlpha = 0;
  flashTone: 'accent' | 'warning' | 'success' | 'info' | 'danger' = 'accent';
  lanePulses: [number, number, number] = [0, 0, 0];
  idleTime = 0;

  entities: OrbitEntity[] = [];
  trail: TrailPoint[] = [];
  jumpBeams: JumpBeam[] = [];
  afterimages: Afterimage[] = [];
  tapRipples: TapRipple[] = [];
  particles: Particle[] = [];
  shockwaves: Shockwave[] = [];
  popups: FloatingPop[] = [];

  private nextId = 1;
  private spawnCooldown = 0;
  private specialCooldown = 6.5;
  private scoreAccum = 0;
  private lastSpawnAngle = 0;
  private lastSpawnLane: Lane = 1;
  private callbacks: OrbitCallbacks;

  constructor(callbacks: OrbitCallbacks = {}, initialTracks: TrackCount = 2) {
    this.callbacks = callbacks;
    this.trackCount = initialTracks;
    this.seedIdleDecor();
  }

  setCallbacks(callbacks: OrbitCallbacks) {
    this.callbacks = callbacks;
  }

  setTrackCount(count: TrackCount) {
    if (this.trackCount === count) return;
    this.trackCount = count;
    if (this.phase === 'playing' || this.phase === 'paused') {
      this.phase = 'idle';
    }
    this.seedIdleDecor();
    const radii = getTrackRadii(count);
    this.ringPulse = 0.85;
    this.addShockwave(0, 0, radii[0] * 0.7, radii[radii.length - 1] * 1.1, 'primary', 2.6);
  }

  private defaultStartLane(): Lane {
    return 1;
  }

  private seedIdleDecor() {
    this.entities = [];
    this.trail = [];
    this.jumpBeams = [];
    this.afterimages = [];
    this.particles = [];
    this.shockwaves = [];
    this.popups = [];
    this.angle = -Math.PI / 2;
    this.lane = this.defaultStartLane();
    const startR = getLaneRadius(this.lane, this.trackCount);
    this.radius = startR;
    this.switchFrom = startR;
    this.switchTo = startR;
    this.switchProgress = 1;
    this.dashEnergy = 1;
    this.dashTimer = 0;
    this.graceTimer = 0;
    this.shielded = false;
    this.magnetTimer = 0;
    this.score = 0;
    this.coins = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.shatters = 0;
    this.tier = 1;
    this.flashAlpha = 0;
    this.lanePulses = [0, 0, 0];
  }

  private tierOffset = 0;

  start(tier = 1) {
    this.seedIdleDecor();
    this.tier = tier;
    // Continue at the saved difficulty without crediting unearned leaderboard points.
    this.tierOffset = (tier - 1) * 320;
    this.phase = 'playing';
    this.elapsed = 0;
    this.lastSwitchTime = -10;
    this.scoreAccum = 0;
    this.spawnCooldown = 0.25;
    this.specialCooldown = 5.5;
    this.lastSpawnAngle = this.angle;
    this.hitstop = 0;
    this.shake = 0;
    this.ringPulse = 0.8;

    const radii = getTrackRadii(this.trackCount);

    if (this.trackCount === 3) {
      // Approachable 3-track opening with golden coins & clear obstacle intro
      this.spawnEntity('coin', 1, normalizeAngle(this.angle + 1.15));
      this.spawnEntity('coin', 1, normalizeAngle(this.angle + 1.42));
      this.spawnEntity('solid', 1, normalizeAngle(this.angle + 2.35));
      this.spawnEntity('orb', 2, normalizeAngle(this.angle + 2.48));
      this.spawnEntity('fragile', 2, normalizeAngle(this.angle + 3.55));
      this.spawnEntity('coin', 0, normalizeAngle(this.angle + 3.68));
      this.lastSpawnAngle = normalizeAngle(this.angle + 3.68);
      this.lastSpawnLane = 2;
    } else {
      this.spawnEntity('coin', 1, normalizeAngle(this.angle + 1.18));
      this.spawnEntity('orb', 1, normalizeAngle(this.angle + 1.52));
      this.spawnEntity('solid', 1, normalizeAngle(this.angle + 2.42));
      this.spawnEntity('coin', 0, normalizeAngle(this.angle + 2.55));
      this.spawnEntity('fragile', 0, normalizeAngle(this.angle + 3.55));
      this.lastSpawnAngle = normalizeAngle(this.angle + 3.55);
      this.lastSpawnLane = 0;
    }

    this.addShockwave(0, 0, radii[0] * 0.65, radii[radii.length - 1] * 1.12, 'primary', 2.6);
  }

  togglePause() {
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
  }

  pause() {
    if (this.phase === 'playing') this.phase = 'paused';
  }

  resume() {
    if (this.phase === 'paused') this.phase = 'playing';
  }

  resetToIdle() {
    this.phase = 'idle';
    this.seedIdleDecor();
  }

  /** Visual ripple at normalized canvas coordinates (-1..1) on pointer tap. */
  addTapRipple(nx: number, ny: number) {
    this.tapRipples.push({
      x: nx,
      y: ny,
      radius: 0.02,
      maxRadius: 0.24,
      alpha: 0.72
    });
  }

  /**
   * Cyclic lane jump:
   *   direction = +1 (default tap/Space): 0 -> 1 -> 0 (2-track) or 0 -> 1 -> 2 -> 0 (3-track)
   *   direction = -1 (ArrowDown): reverse cyclic step
   */
  switchLane(direction: 1 | -1 = 1): boolean {
    if (this.phase === 'idle') {
      this.start();
      return true;
    }
    if (this.phase !== 'playing') return false;

    const prevLane = this.lane;
    const nextLane = ((((prevLane + direction) % this.trackCount) + this.trackCount) % this.trackCount) as Lane;
    const wrapped = this.trackCount === 3 && Math.abs(nextLane - prevLane) > 1;

    const fromR = this.radius;
    const toR = getLaneRadius(nextLane, this.trackCount);

    this.lane = nextLane;
    this.switchFrom = fromR;
    this.switchTo = toR;
    this.switchProgress = 0;
    this.lastSwitchTime = this.elapsed;
    this.lanePulses[nextLane] = 1;

    this.jumpBeams.push({
      angle: this.angle,
      fromRadius: fromR,
      toRadius: toR,
      alpha: 1,
      wrap: wrapped
    });

    const ghostCount = wrapped ? 4 : 2;
    for (let i = 0; i < ghostCount; i++) {
      const frac = i / ghostCount;
      this.afterimages.push({
        angle: this.angle,
        radius: fromR + (toR - fromR) * frac,
        alpha: 0.7 - frac * 0.22,
        scale: 1 - frac * 0.16,
        dash: this.dashTimer > 0
      });
    }

    const px = Math.cos(this.angle) * fromR;
    const py = Math.sin(this.angle) * fromR;
    const tx = Math.cos(this.angle) * toR;
    const ty = Math.sin(this.angle) * toR;

    this.addShockwave(px, py, 0.02, wrapped ? 0.18 : 0.13, wrapped ? 'accent' : 'primary', wrapped ? 2.4 : 2);
    this.addShockwave(tx, ty, 0.015, 0.11, 'primary', 1.6);
    this.emitBurst(px, py, wrapped ? 10 : 6, wrapped ? 'accent' : 'primary', wrapped ? 'star' : 'dot', 0.26, 0.36);

    this.callbacks.onSwitch?.(nextLane, this.trackCount, wrapped);
    return true;
  }

  triggerDash(): boolean {
    if (this.phase !== 'playing') return false;
    if (this.dashTimer > 0) return false;
    if (this.dashEnergy < 0.999) {
      this.dashDeniedTick += 1;
      this.callbacks.onDashDenied?.();
      return false;
    }

    this.dashEnergy = 0;
    this.dashTimer = DASH_DURATION;
    this.graceTimer = 0;
    this.shake = Math.max(this.shake, 0.28);
    this.ringPulse = 0.95;
    this.flashAlpha = 0.35;
    this.flashTone = 'accent';

    const px = Math.cos(this.angle) * this.radius;
    const py = Math.sin(this.angle) * this.radius;
    this.addShockwave(px, py, 0.03, 0.3, 'accent', 3.2);
    this.addShockwave(px, py, 0.02, 0.18, 'primary', 2);
    this.emitBurst(px, py, 18, 'accent', 'star', 0.4, 0.6);
    this.callbacks.onDash?.();
    return true;
  }

  getAngularSpeed(): number {
    const progress = Math.min(1, (this.score + this.tierOffset) / 1850);
    const eased = 1 - Math.pow(1 - progress, 1.7);
    const base = BASE_SPEED + (MAX_SPEED - BASE_SPEED) * eased;
    return this.dashTimer > 0 ? base * DASH_SPEED_MULT : base;
  }

  getSnapshot(): OrbitSnapshot {
    return {
      phase: this.phase,
      trackCount: this.trackCount,
      score: this.score,
      coins: this.coins,
      combo: this.combo,
      maxCombo: this.maxCombo,
      shatters: this.shatters,
      tier: this.tier,
      lane: this.lane,
      dashEnergy: this.dashEnergy,
      dashing: this.dashTimer > 0,
      shielded: this.shielded,
      magnetRatio: Math.max(0, Math.min(1, this.magnetTimer / MAGNET_DURATION)),
      dashDeniedTick: this.dashDeniedTick
    };
  }

  step(rawDt: number) {
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.idleTime += dt;

    if (this.phase === 'paused') return;

    this.scorePop = Math.max(0, this.scorePop - dt * 4.5);
    this.shake = Math.max(0, this.shake - dt * 3.8);
    this.ringPulse = Math.max(0, this.ringPulse - dt * 2.1);
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * 2.8);
    for (let i = 0; i < 3; i++) {
      this.lanePulses[i] = Math.max(0, this.lanePulses[i] - dt * 3.2);
    }
    this.updateFX(dt);

    if (this.phase === 'idle') {
      this.angle = normalizeAngle(this.angle + dt * 0.72);
      this.pushTrail(false);
      return;
    }

    if (this.phase === 'over') {
      return;
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    this.elapsed += dt;

    // Dash, grace & magnet timers
    const wasDashing = this.dashTimer > 0;
    if (this.dashTimer > 0) {
      this.dashTimer = Math.max(0, this.dashTimer - dt);
      if (this.dashTimer === 0 && wasDashing) {
        this.graceTimer = POST_DASH_GRACE;
      }
    } else {
      this.dashEnergy = Math.min(1, this.dashEnergy + dt * DASH_PASSIVE_RATE);
    }
    if (this.graceTimer > 0) {
      this.graceTimer = Math.max(0, this.graceTimer - dt);
    }
    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    }

    // Smooth radial switch with spring overshoot
    if (this.switchProgress < 1) {
      this.switchProgress = Math.min(1, this.switchProgress + dt / SWITCH_DURATION);
      const t = easeOutBack(this.switchProgress);
      this.radius = this.switchFrom + (this.switchTo - this.switchFrom) * t;
      if (this.switchProgress >= 1) this.radius = this.switchTo;
    }

    const speed = this.getAngularSpeed();
    const prevAngle = this.angle;
    this.angle = normalizeAngle(this.angle + speed * dt);
    this.pushTrail(this.dashTimer > 0);

    if (this.dashTimer > 0 && Math.random() < 0.78) {
      const px = Math.cos(this.angle) * this.radius;
      const py = Math.sin(this.angle) * this.radius;
      this.emitBurst(px, py, 1, 'accent', 'star', 0.2, 0.3);
    } else if (this.combo >= 4 && Math.random() < 0.28) {
      const px = Math.cos(this.angle) * this.radius;
      const py = Math.sin(this.angle) * this.radius;
      this.emitBurst(px, py, 1, 'primary', 'dot', 0.1, 0.24);
    }

    // Distance survival score
    this.scoreAccum += speed * dt * 4.2;
    if (this.scoreAccum >= 1) {
      const gained = Math.floor(this.scoreAccum);
      this.scoreAccum -= gained;
      this.addScore(gained, false);
    }

    this.updateEntities(dt, prevAngle);

    this.spawnCooldown -= dt;
    if (this.spawnCooldown <= 0) {
      this.spawnWave();
    }

    this.specialCooldown -= dt;
    if (this.specialCooldown <= 0) {
      this.spawnSpecialItem();
    }
  }

  private addScore(points: number, pop = true) {
    this.score += points;
    if (pop) this.scorePop = 1;

    const nextTier = Math.min(5, 1 + Math.floor((this.score + this.tierOffset) / 320));
    if (nextTier > this.tier) {
      this.tier = nextTier;
      this.ringPulse = 1;
      this.flashAlpha = 0.25;
      this.flashTone = 'accent';
      const radii = getTrackRadii(this.trackCount);
      this.addShockwave(0, 0, radii[0] * 0.7, radii[radii.length - 1] * 1.16, 'primary', 3);
      this.callbacks.onPhaseUp?.(nextTier);
    }
  }

  private pushTrail(dash: boolean) {
    this.trail.push({ angle: this.angle, radius: this.radius, dash });
    if (this.trail.length > TRAIL_MAX) {
      this.trail.shift();
    }
  }

  private spawnEntity(kind: EntityKind, lane: Lane, angle: number, angularVel = 0) {
    const arcHalf =
      kind === 'solid'
        ? 0.132
        : kind === 'fragile'
          ? 0.118
          : kind === 'comet'
            ? 0.1
            : 0.088;

    this.entities.push({
      id: this.nextId++,
      kind,
      lane,
      angle: normalizeAngle(angle),
      angularVel,
      arcHalf,
      spawnProgress: 0,
      age: 0,
      passed: false,
      nearMissed: false,
      collected: false,
      magnetized: false,
      spin: Math.random() * TAU
    });
  }

  /** Spawn exciting special collectibles: Shield Bubble, Star Magnet, or Golden Shooting Comet! */
  private spawnSpecialItem() {
    const hasSpecialOnRing = this.entities.some(
      (e) => e.kind === 'shield' || e.kind === 'magnet' || e.kind === 'comet'
    );
    if (hasSpecialOnRing || this.entities.length >= 14) {
      this.specialCooldown = 2.5;
      return;
    }

    const lane = Math.floor(Math.random() * this.trackCount) as Lane;
    const angle = normalizeAngle(this.angle + 2.9 + Math.random() * 0.9);
    const roll = Math.random();

    if (roll < 0.36 && !this.shielded) {
      this.spawnEntity('shield', lane, angle);
    } else if (roll < 0.70 && this.magnetTimer <= 0) {
      this.spawnEntity('magnet', lane, angle);
    } else {
      // Golden shooting comet gliding counter-clockwise along the orbit!
      this.spawnEntity('comet', lane, normalizeAngle(this.angle + Math.PI * 0.95), -0.68);
    }

    this.specialCooldown = 7.5 + Math.random() * 4.5;
  }

  private spawnWave() {
    const speed = this.getAngularSpeed();
    const minGap = 0.64 + (speed - BASE_SPEED) * 0.24;
    const aheadOffset = 2.65 + Math.random() * 1.05;
    let targetAngle = normalizeAngle(this.angle + aheadOffset);

    const gapFromLast = angleDiff(this.lastSpawnAngle, targetAngle);
    if (Math.abs(gapFromLast) < minGap) {
      targetAngle = normalizeAngle(this.lastSpawnAngle + minGap);
    }

    const maxEntities = this.trackCount === 3 ? 14 : 11;
    if (this.entities.length >= maxEntities) {
      this.spawnCooldown = 0.28;
      return;
    }

    const roll = Math.random();

    if (this.trackCount === 3) {
      const lanes: Lane[] = [0, 1, 2];
      for (let i = lanes.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
      }
      const [l0, l1, l2] = lanes;

      if (roll < 0.26) {
        // Double-wall gate + golden coin or star orb in the open lane
        this.spawnEntity('solid', l0, targetAngle);
        this.spawnEntity('solid', l1, targetAngle);
        this.spawnEntity(Math.random() < 0.55 ? 'coin' : 'orb', l2, normalizeAngle(targetAngle + 0.05));
      } else if (roll < 0.52) {
        // Mixed triad: solid + breakable crimson crystal + reward on 3rd lane
        this.spawnEntity('solid', l0, targetAngle);
        this.spawnEntity('fragile', l1, targetAngle);
        if (Math.random() < 0.78) {
          this.spawnEntity(Math.random() < 0.5 ? 'coin' : 'orb', l2, normalizeAngle(targetAngle + 0.08));
        }
      } else if (roll < 0.72) {
        // Cyclic staircase
        const startLane = Math.floor(Math.random() * 3) as Lane;
        const midLane = ((startLane + 1) % 3) as Lane;
        const endLane = ((startLane + 2) % 3) as Lane;
        this.spawnEntity('solid', startLane, targetAngle);
        const a2 = normalizeAngle(targetAngle + minGap * 0.9);
        this.spawnEntity('fragile', midLane, a2);
        this.spawnEntity('coin', endLane, a2);
        targetAngle = a2;
      } else if (roll < 0.88) {
        // Golden Coin Arc (3 sparkling coins along a lane!)
        this.spawnEntity('coin', l0, targetAngle);
        this.spawnEntity('coin', l0, normalizeAngle(targetAngle + 0.24));
        this.spawnEntity('coin', l0, normalizeAngle(targetAngle + 0.48));
        this.spawnEntity('solid', l1, normalizeAngle(targetAngle + 0.24));
        targetAngle = normalizeAngle(targetAngle + 0.48);
      } else {
        // Starlight stepping ribbon
        this.spawnEntity('orb', l0, targetAngle);
        const a2 = normalizeAngle(targetAngle + 0.32);
        this.spawnEntity('coin', ((l0 + 1) % 3) as Lane, a2);
        targetAngle = a2;
      }
      this.lastSpawnLane = l0;
    } else {
      const lane: Lane = Math.random() < 0.56 ? (this.lastSpawnLane === 1 ? 0 : 1) : this.lastSpawnLane;
      const otherLane: Lane = lane === 1 ? 0 : 1;

      if (roll < 0.30) {
        this.spawnEntity('fragile', lane, targetAngle);
        if (Math.random() < 0.65) {
          this.spawnEntity(Math.random() < 0.55 ? 'coin' : 'orb', otherLane, normalizeAngle(targetAngle + 0.14));
        }
      } else if (roll < 0.64) {
        this.spawnEntity('solid', lane, targetAngle);
        if (Math.random() < 0.72) {
          this.spawnEntity(Math.random() < 0.5 ? 'coin' : 'orb', otherLane, normalizeAngle(targetAngle + 0.06));
        }
      } else if (roll < 0.82) {
        this.spawnEntity('solid', lane, targetAngle);
        const secondAngle = normalizeAngle(targetAngle + minGap * 0.92);
        this.spawnEntity('fragile', otherLane, secondAngle);
        targetAngle = secondAngle;
      } else {
        // Golden Coin Arc (2–3 sparkling coins!)
        this.spawnEntity('coin', lane, targetAngle);
        this.spawnEntity('coin', lane, normalizeAngle(targetAngle + 0.24));
        this.spawnEntity('orb', lane, normalizeAngle(targetAngle + 0.48));
        targetAngle = normalizeAngle(targetAngle + 0.48);
      }
      this.lastSpawnLane = lane;
    }

    this.lastSpawnAngle = targetAngle;

    const baseInterval = Math.max(0.46, (this.trackCount === 3 ? 0.98 : 0.94) - (this.tier - 1) * 0.092);
    this.spawnCooldown = baseInterval * (0.85 + Math.random() * 0.32);
  }

  private nearestLaneForRadius(r: number): Lane {
    const radii = getTrackRadii(this.trackCount);
    let best: Lane = 0;
    let bestDist = Infinity;
    for (let i = 0; i < radii.length; i++) {
      const d = Math.abs(r - radii[i]);
      if (d < bestDist) {
        bestDist = d;
        best = i as Lane;
      }
    }
    return best;
  }

  private updateEntities(dt: number, prevAngle: number) {
    const activeLane: Lane = this.switchProgress >= 0.35 ? this.lane : this.nearestLaneForRadius(this.switchFrom);
    const isDashing = this.dashTimer > 0;
    const hasGrace = this.graceTimer > 0;
    const magnetActive = this.magnetTimer > 0;

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      e.age += dt;
      e.spin += dt * 3.2;
      e.spawnProgress = Math.min(1, e.spawnProgress + dt / SPAWN_TELEGRAPH);

      if (e.angularVel !== 0) {
        e.angle = normalizeAngle(e.angle + e.angularVel * dt);
        if (e.kind === 'comet' && Math.random() < 0.65) {
          const r = e.radiusOverride ?? getLaneRadius(e.lane, this.trackCount);
          this.emitBurst(Math.cos(e.angle) * r, Math.sin(e.angle) * r, 1, 'warning', 'star', 0.12, 0.25);
        }
        if (e.age > 7.5) {
          this.entities.splice(i, 1);
          continue;
        }
      }

      const diff = angleDiff(this.angle, e.angle);
      const prevDiff = angleDiff(prevAngle, e.angle);

      // Magnet homing: pull nearby orbs & coins from ANY track straight into the player!
      if (magnetActive && (e.kind === 'orb' || e.kind === 'coin') && e.spawnProgress >= 0.5) {
        if (e.magnetized || Math.abs(diff) < 0.92) {
          e.magnetized = true;
          const curR = e.radiusOverride ?? getLaneRadius(e.lane, this.trackCount);
          const pull = Math.min(1, dt * 11);
          e.radiusOverride = curR + (this.radius - curR) * pull;
          e.angle = normalizeAngle(e.angle - diff * Math.min(1, dt * 13));

          const px = Math.cos(this.angle) * this.radius;
          const py = Math.sin(this.angle) * this.radius;
          const ex = Math.cos(e.angle) * e.radiusOverride;
          const ey = Math.sin(e.angle) * e.radiusOverride;
          if (Math.hypot(px - ex, py - ey) < PLAYER_RADIUS * 2.1) {
            e.collected = true;
            if (e.kind === 'coin') this.collectCoin(e);
            else this.collectOrb(e);
            this.entities.splice(i, 1);
            continue;
          }
        }
      }

      if (e.passed && diff < -1.1 && e.kind !== 'comet') {
        this.entities.splice(i, 1);
        continue;
      }

      const hitRadius = isObstacle(e.kind) ? e.arcHalf + 0.025 : e.arcHalf + 0.072;
      const crossed =
        e.angularVel === 0
          ? prevDiff > 0 && diff <= 0 && Math.abs(prevDiff - diff) < 1.2
          : Math.abs(diff) <= hitRadius;
      const inAngularRange = Math.abs(diff) <= hitRadius || crossed;

      if (e.spawnProgress >= 0.7 && !e.collected && inAngularRange) {
        if (e.lane === activeLane) {
          if (e.kind === 'orb') {
            e.collected = true;
            this.collectOrb(e);
            this.entities.splice(i, 1);
            continue;
          }
          if (e.kind === 'coin') {
            e.collected = true;
            this.collectCoin(e);
            this.entities.splice(i, 1);
            continue;
          }
          if (e.kind === 'shield') {
            e.collected = true;
            this.collectShield(e);
            this.entities.splice(i, 1);
            continue;
          }
          if (e.kind === 'magnet') {
            e.collected = true;
            this.collectMagnet(e);
            this.entities.splice(i, 1);
            continue;
          }
          if (e.kind === 'comet') {
            e.collected = true;
            this.collectComet(e);
            this.entities.splice(i, 1);
            continue;
          }

          if (e.kind === 'fragile' && (isDashing || hasGrace)) {
            e.collected = true;
            this.shatterFragile(e);
            this.entities.splice(i, 1);
            continue;
          }

          // Shield absorbs ANY obstacle impact & blasts it away!
          if (this.shielded) {
            e.collected = true;
            this.consumeShieldOnHit(e);
            this.entities.splice(i, 1);
            continue;
          }

          if (!hasGrace) {
            this.triggerGameOver(e);
            return;
          }
        } else if (!e.nearMissed && isObstacle(e.kind) && this.elapsed - this.lastSwitchTime < 0.25) {
          e.nearMissed = true;
          this.triggerNearMiss(e);
        }
      }

      if (diff < -e.arcHalf - 0.14) {
        e.passed = true;
      }
    }
  }

  private collectOrb(e: OrbitEntity) {
    const r = e.radiusOverride ?? getLaneRadius(e.lane, this.trackCount);
    const x = Math.cos(e.angle) * r;
    const y = Math.sin(e.angle) * r;

    this.combo = Math.min(12, this.combo + 1);
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.dashEnergy = Math.min(1, this.dashEnergy + DASH_ORB_GAIN);
    this.lanePulses[e.lane] = Math.max(this.lanePulses[e.lane], 0.75);

    const pts = 10 * this.combo;
    this.addScore(pts, true);

    this.emitBurst(x, y, 12, 'primary', 'star', 0.3, 0.46);
    this.addShockwave(x, y, 0.02, 0.16, 'primary', 2);
    this.addPopup(x, y, `+${pts}`, 'primary', 1.04);
    this.callbacks.onCrystal?.(this.combo);
  }

  private collectCoin(e: OrbitEntity) {
    const r = e.radiusOverride ?? getLaneRadius(e.lane, this.trackCount);
    const x = Math.cos(e.angle) * r;
    const y = Math.sin(e.angle) * r;

    this.coins += 1;
    this.combo = Math.min(12, this.combo + 1);
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.dashEnergy = Math.min(1, this.dashEnergy + DASH_COIN_GAIN);
    this.lanePulses[e.lane] = Math.max(this.lanePulses[e.lane], 0.8);

    const pts = 30 * this.combo;
    this.addScore(pts, true);

    this.emitBurst(x, y, 14, 'warning', 'star', 0.34, 0.5);
    this.addShockwave(x, y, 0.02, 0.19, 'warning', 2.2);
    this.addPopup(x, y, `+${pts}`, 'warning', 1.12);
    this.callbacks.onCoin?.(this.combo);
  }

  private collectShield(e: OrbitEntity) {
    const r = getLaneRadius(e.lane, this.trackCount);
    const x = Math.cos(e.angle) * r;
    const y = Math.sin(e.angle) * r;

    this.flashAlpha = 0.28;
    this.flashTone = 'success';
    this.ringPulse = 0.85;

    if (this.shielded) {
      this.dashEnergy = 1;
      this.addScore(80, true);
      this.addPopup(x, y, '+80', 'success', 1.18);
    } else {
      this.shielded = true;
      this.addScore(40, true);
      this.addPopup(x, y, '护盾', 'success', 1.15);
    }

    this.emitBurst(x, y, 18, 'success', 'diamond', 0.38, 0.55);
    this.addShockwave(x, y, 0.02, 0.28, 'success', 2.8);
    this.callbacks.onShieldGain?.();
  }

  private consumeShieldOnHit(e: OrbitEntity) {
    const r = getLaneRadius(e.lane, this.trackCount);
    const x = Math.cos(e.angle) * r;
    const y = Math.sin(e.angle) * r;

    this.shielded = false;
    this.graceTimer = 0.45;
    this.hitstop = 0.045;
    this.shake = 0.65;
    this.flashAlpha = 0.42;
    this.flashTone = 'success';
    this.addScore(50, true);

    this.emitBurst(x, y, 24, 'success', 'shard', 0.48, 0.68);
    this.emitBurst(x, y, 12, 'foreground', 'shard', 0.36, 0.5);
    this.addShockwave(x, y, 0.03, 0.38, 'success', 3.4);
    this.addPopup(x, y, '护盾抵挡', 'success', 1.2);
    this.callbacks.onShieldBreak?.();
  }

  private collectMagnet(e: OrbitEntity) {
    const r = getLaneRadius(e.lane, this.trackCount);
    const x = Math.cos(e.angle) * r;
    const y = Math.sin(e.angle) * r;

    this.magnetTimer = MAGNET_DURATION;
    this.flashAlpha = 0.3;
    this.flashTone = 'info';
    this.ringPulse = 0.9;
    this.addScore(40, true);

    this.emitBurst(x, y, 18, 'info', 'star', 0.4, 0.56);
    this.addShockwave(x, y, 0.02, 0.32, 'info', 2.8);
    this.addPopup(x, y, '星磁', 'info', 1.15);
    this.callbacks.onMagnetGain?.();
  }

  private collectComet(e: OrbitEntity) {
    const r = getLaneRadius(e.lane, this.trackCount);
    const x = Math.cos(e.angle) * r;
    const y = Math.sin(e.angle) * r;

    this.coins += 3;
    this.combo = Math.min(12, this.combo + 2);
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.dashEnergy = 1;
    this.hitstop = 0.035;
    this.shake = 0.55;
    this.flashAlpha = 0.45;
    this.flashTone = 'warning';
    this.ringPulse = 1;

    const pts = 100 * this.combo;
    this.addScore(pts, true);

    this.emitBurst(x, y, 28, 'warning', 'star', 0.55, 0.78);
    this.emitBurst(x, y, 14, 'accent', 'diamond', 0.42, 0.62);
    this.addShockwave(x, y, 0.03, 0.42, 'warning', 3.4);
    this.addPopup(x, y, `+${pts}`, 'warning', 1.35);
    this.callbacks.onComet?.();
  }

  private shatterFragile(e: OrbitEntity) {
    const r = getLaneRadius(e.lane, this.trackCount);
    const x = Math.cos(e.angle) * r;
    const y = Math.sin(e.angle) * r;

    this.shatters += 1;
    this.combo = Math.min(12, this.combo + 1);
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.dashEnergy = Math.min(1, this.dashEnergy + DASH_SHATTER_REFUND);

    const pts = 25 * this.combo * 2;
    this.addScore(pts, true);

    this.hitstop = 0.04;
    this.shake = 0.72;
    this.ringPulse = 1;
    this.flashAlpha = 0.42;
    this.flashTone = 'danger';
    this.lanePulses[e.lane] = 1;

    this.emitBurst(x, y, 26, 'danger', 'shard', 0.52, 0.72);
    this.emitBurst(x, y, 12, 'accent', 'star', 0.38, 0.56);
    this.addShockwave(x, y, 0.03, 0.38, 'danger', 3.4);
    this.addShockwave(x, y, 0.02, 0.24, 'accent', 2);
    this.addPopup(x, y, `+${pts}`, 'danger', 1.28);
    this.callbacks.onShatter?.(this.combo);
  }

  private triggerNearMiss(e: OrbitEntity) {
    const r = this.radius;
    const x = Math.cos(e.angle) * r;
    const y = Math.sin(e.angle) * r;
    const pts = 15;
    this.addScore(pts, true);
    this.emitBurst(x, y, 9, 'accent', 'star', 0.26, 0.36);
    this.addPopup(x, y, `+${pts}`, 'accent', 0.96);
    this.callbacks.onNearMiss?.();
  }

  private triggerGameOver(e: OrbitEntity) {
    this.phase = 'over';
    this.shake = 0.95;
    this.flashAlpha = 0.45;
    this.flashTone = 'danger';
    this.dashTimer = 0;
    this.magnetTimer = 0;

    const px = Math.cos(this.angle) * this.radius;
    const py = Math.sin(this.angle) * this.radius;
    this.emitBurst(px, py, 32, e.kind === 'fragile' ? 'danger' : 'foreground', 'shard', 0.58, 0.88);
    this.emitBurst(px, py, 16, 'primary', 'star', 0.42, 0.68);
    this.addShockwave(px, py, 0.03, 0.46, 'danger', 3.6);

    this.callbacks.onGameOver?.(this.score, this.shatters, this.maxCombo, this.trackCount, this.coins);
  }

  private emitBurst(
    x: number,
    y: number,
    count: number,
    tone: Particle['tone'],
    shape: Particle['shape'],
    speedScale: number,
    maxLife: number
  ) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU;
      const spd = (0.35 + Math.random() * 0.9) * speedScale;
      const life = maxLife * (0.65 + Math.random() * 0.55);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: shape === 'shard' ? 0.014 + Math.random() * 0.016 : 0.009 + Math.random() * 0.011,
        alpha: 1,
        life,
        maxLife: life,
        tone,
        shape,
        rot: Math.random() * TAU,
        vrot: (Math.random() - 0.5) * 11
      });
    }
  }

  private addShockwave(
    x: number,
    y: number,
    radius: number,
    maxRadius: number,
    tone: Shockwave['tone'],
    lineWidth: number
  ) {
    this.shockwaves.push({ x, y, radius, maxRadius, alpha: 0.92, tone, lineWidth });
  }

  private addPopup(x: number, y: number, text: string, tone: FloatingPop['tone'], scale: number) {
    this.popups.push({
      x,
      y,
      vy: -0.24,
      text,
      alpha: 1,
      life: 0.78,
      maxLife: 0.78,
      tone,
      scale
    });
  }

  private updateFX(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2.8;
      p.vy *= 1 - dt * 2.8;
      p.rot += p.vrot * dt;
      p.alpha = p.life / p.maxLife;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.radius += (s.maxRadius - s.radius) * Math.min(1, dt * 8.5);
      s.alpha -= dt * 2.25;
      if (s.alpha <= 0.02) {
        this.shockwaves.splice(i, 1);
      }
    }

    for (let i = this.jumpBeams.length - 1; i >= 0; i--) {
      const b = this.jumpBeams[i];
      b.alpha -= dt * 4.4;
      if (b.alpha <= 0.02) this.jumpBeams.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const g = this.afterimages[i];
      g.alpha -= dt * 3.8;
      g.scale *= 1 - dt * 1.4;
      if (g.alpha <= 0.02) this.afterimages.splice(i, 1);
    }

    for (let i = this.tapRipples.length - 1; i >= 0; i--) {
      const tr = this.tapRipples[i];
      tr.radius += (tr.maxRadius - tr.radius) * Math.min(1, dt * 9);
      tr.alpha -= dt * 2.8;
      if (tr.alpha <= 0.02) this.tapRipples.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      if (pop.life <= 0) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 1 - dt * 2.5;
      pop.alpha = Math.min(1, (pop.life / pop.maxLife) * 1.4);
    }
  }
}
