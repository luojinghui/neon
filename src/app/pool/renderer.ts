/** High-craft 2.5D top-down pool table renderer with true quaternion ball rotation and analytical aiming guides. */

import { poolAudio } from './audio';
import { ballColor, clothTheme, cueStyle, type ClothTheme } from './cues';
import { BALL_RADIUS, HALF_LENGTH, HALF_WIDTH, type Ball, type Simulation, type SoundEvent } from './physics';
import { canPlace, KITCHEN_LINE, type GameState } from './rules';

const R = BALL_RADIUS;
const CUSHION_W = 0.056;
const RAIL_W = 0.124;
const FRAME_W = CUSHION_W + RAIL_W; // 0.18m around playing surface
const OUTER_HALF_L = HALF_LENGTH + FRAME_W;
const OUTER_HALF_W = HALF_WIDTH + FRAME_W;

const CORNER_POCKET_R = 0.068;
const SIDE_POCKET_R = 0.06;

const POCKET_POSITIONS: ReadonlyArray<{ x: number; z: number; r: number; kind: 'corner' | 'side' }> = [
  { x: HALF_LENGTH + 0.016, z: HALF_WIDTH + 0.016, r: CORNER_POCKET_R, kind: 'corner' },
  { x: HALF_LENGTH + 0.016, z: -(HALF_WIDTH + 0.016), r: CORNER_POCKET_R, kind: 'corner' },
  { x: -(HALF_LENGTH + 0.016), z: HALF_WIDTH + 0.016, r: CORNER_POCKET_R, kind: 'corner' },
  { x: -(HALF_LENGTH + 0.016), z: -(HALF_WIDTH + 0.016), r: CORNER_POCKET_R, kind: 'corner' },
  { x: 0, z: HALF_WIDTH + 0.032, r: SIDE_POCKET_R, kind: 'side' },
  { x: 0, z: -(HALF_WIDTH + 0.032), r: SIDE_POCKET_R, kind: 'side' }
];

export interface RendererOptions {
  cueId: string;
  clothId: string;
  spinX: number;
  spinY: number;
  pullPower: number; // 0..1 visual cue pullback
  guideMode: 'long' | 'short';
  interactive: boolean;
}

export interface RendererHandlers {
  onPlace: (x: number, z: number) => void;
  onAimChange?: (angle: number) => void;
}

interface AimHit {
  kind: 'ball' | 'cushion';
  ghostX: number;
  ghostZ: number;
  targetId?: number;
  targetX?: number;
  targetZ?: number;
  normalX: number;
  normalZ: number;
  dist: number;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/** Rotate a 3D vector (vx, vy, vz) by unit quaternion (qx, qy, qz, qw). */
function rotateVecByQuat(
  vx: number,
  vy: number,
  vz: number,
  qx: number,
  qy: number,
  qz: number,
  qw: number
): [number, number, number] {
  const tx = 2 * (qy * vz - qz * vy);
  const ty = 2 * (qz * vx - qx * vz);
  const tz = 2 * (qx * vy - qy * vx);
  return [
    vx + qw * tx + (qy * tz - qz * ty),
    vy + qw * ty + (qz * tx - qx * tz),
    vz + qw * tz + (qx * ty - qy * tx)
  ];
}

function isLegalTarget(game: GameState, targetId: number): boolean {
  if (game.practice) return true;
  if (game.isBreak) return true;
  const group = game.groups[game.current];
  if (game.open || group == null) return targetId !== 8;
  const remainingOwn = game.balls.some(
    b => !b.pocketed && (group === 'solid' ? b.id >= 1 && b.id <= 7 : b.id >= 9 && b.id <= 15)
  );
  if (!remainingOwn) return targetId === 8;
  return group === 'solid' ? targetId >= 1 && targetId <= 7 : targetId >= 9 && targetId <= 15;
}

/** Analytical raycast for instant, razor-sharp 60fps aiming guide. */
function computeAimHit(balls: Ball[], cue: Ball, angle: number): AimHit {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  const minX = -HALF_LENGTH + R;
  const maxX = HALF_LENGTH - R;
  const minZ = -HALF_WIDTH + R;
  const maxZ = HALF_WIDTH - R;

  // Cushion intersection
  let bestT = Infinity;
  let normalX = 0;
  let normalZ = 0;

  if (Math.abs(dx) > 1e-6) {
    const t = ((dx > 0 ? maxX : minX) - cue.x) / dx;
    if (t > 0 && t < bestT) {
      bestT = t;
      normalX = dx > 0 ? -1 : 1;
      normalZ = 0;
    }
  }
  if (Math.abs(dz) > 1e-6) {
    const t = ((dz > 0 ? maxZ : minZ) - cue.z) / dz;
    if (t > 0 && t < bestT) {
      bestT = t;
      normalX = 0;
      normalZ = dz > 0 ? -1 : 1;
    }
  }

  let hit: AimHit = {
    kind: 'cushion',
    ghostX: cue.x + dx * bestT,
    ghostZ: cue.z + dz * bestT,
    normalX,
    normalZ,
    dist: bestT
  };

  // Ball intersections (sphere of radius 2R around each object ball)
  const radSum = R * 2;
  const radSumSq = radSum * radSum;
  for (const ball of balls) {
    if (ball.id === 0 || ball.pocketed) continue;
    const ox = ball.x - cue.x;
    const oz = ball.z - cue.z;
    const proj = ox * dx + oz * dz;
    if (proj <= 0) continue;
    const perpSq = ox * ox + oz * oz - proj * proj;
    if (perpSq >= radSumSq) continue;
    const t = proj - Math.sqrt(Math.max(0, radSumSq - perpSq));
    if (t >= 0 && t < hit.dist) {
      const gx = cue.x + dx * t;
      const gz = cue.z + dz * t;
      const nx = ball.x - gx;
      const nz = ball.z - gz;
      const len = Math.hypot(nx, nz) || 1;
      hit = {
        kind: 'ball',
        ghostX: gx,
        ghostZ: gz,
        targetId: ball.id,
        targetX: ball.x,
        targetZ: ball.z,
        normalX: nx / len,
        normalZ: nz / len,
        dist: t
      };
    }
  }

  return hit;
}

/** Find nearest legal cue placement to (tx, tz) when dragging ball-in-hand. */
function findNearestPlacement(game: GameState, tx: number, tz: number): { x: number; z: number } | null {
  const minX = -HALF_LENGTH + R + 0.002;
  const maxX = game.ballInHand === 'kitchen' ? KITCHEN_LINE - 0.002 : HALF_LENGTH - R - 0.002;
  const minZ = -HALF_WIDTH + R + 0.002;
  const maxZ = HALF_WIDTH - R - 0.002;
  const cx = clamp(tx, minX, maxX);
  const cz = clamp(tz, minZ, maxZ);
  if (canPlace(game, cx, cz)) return { x: cx, z: cz };

  // Spiral search out to avoid other balls smoothly
  for (let radius = R * 0.5; radius <= R * 5; radius += R * 0.45) {
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      const px = clamp(cx + Math.cos(a) * radius, minX, maxX);
      const pz = clamp(cz + Math.sin(a) * radius, minZ, maxZ);
      if (canPlace(game, px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}

export class PoolCanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private tableCache: HTMLCanvasElement | null = null;
  private cacheKey = '';
  private width = 1;
  private height = 1;
  private dpr = 1;
  private portrait = false;
  private scale = 200;
  private centerX = 0;
  private centerY = 0;

  private game: GameState | null = null;
  private options: RendererOptions = {
    cueId: 'maple',
    clothId: 'emerald',
    spinX: 0,
    spinY: 0,
    pullPower: 0,
    guideMode: 'long',
    interactive: true
  };
  private aim = 0;
  private displayedBalls: Array<{ id: number; x: number; z: number; pocketed: boolean; qx: number; qy: number; qz: number; qw: number; drop?: number }> = [];

  // Playback state
  private playing = false;
  private playStart = 0;
  private playPower = 0.6;
  private samples: Simulation['samples'] = [];
  private soundEvents: SoundEvent[] = [];
  private soundCursor = 0;
  private playDone: (() => void) | null = null;
  private strikeAnimMs = 110;

  // Pointer drag state
  private dragMode: 'none' | 'aim' | 'place' = 'none';
  private activePointerId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private rafId = 0;
  private disposed = false;

  constructor(private readonly host: HTMLElement, private readonly handlers: RendererHandlers) {
    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.touchAction = 'none';
    host.appendChild(this.canvas);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;

    this.bindEvents();
    this.resize();
    this.rafId = requestAnimationFrame(this.loop);
  }

  sync(game: GameState, options: RendererOptions) {
    this.game = game;
    this.options = options;
    if (!this.playing) {
      this.displayedBalls = game.balls.map(b => ({
        id: b.id,
        x: b.x,
        z: b.z,
        pocketed: b.pocketed,
        qx: b.qx || 0,
        qy: b.qy || 0,
        qz: b.qz || 0,
        qw: b.qw ?? 1,
        drop: b.pocketed ? 1 : 0
      }));
    }
  }

  getAim() {
    return this.aim;
  }

  setAim(angle: number) {
    this.aim = angle;
    this.handlers.onAimChange?.(angle);
  }

  nudgeAim(delta: number) {
    this.aim += delta;
    this.handlers.onAimChange?.(this.aim);
  }

  resetAim(angle = 0) {
    this.aim = angle;
    this.handlers.onAimChange?.(angle);
  }

  isPlaying() {
    return this.playing;
  }

  play(simulation: Simulation, power: number, onDone: () => void) {
    this.playing = true;
    this.playStart = 0; // Initialized on first rAF frame so elapsed is guaranteed >= 0
    this.playPower = power;
    this.samples = simulation.samples;
    this.soundEvents = simulation.soundEvents || [];
    this.soundCursor = 0;
    this.playDone = onDone;
    this.dragMode = 'none';
    poolAudio.cueStrike(power);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointercancel', this.onPointerUp);
    this.canvas.remove();
  }

  // --- Coordinate transforms ---

  private worldToScreen(wx: number, wz: number): [number, number] {
    if (this.portrait) {
      return [this.centerX + wz * this.scale, this.centerY - wx * this.scale];
    }
    return [this.centerX + wx * this.scale, this.centerY + wz * this.scale];
  }

  private screenToWorld(sx: number, sy: number): { x: number; z: number } {
    if (this.portrait) {
      return {
        x: -(sy - this.centerY) / this.scale,
        z: (sx - this.centerX) / this.scale
      };
    }
    return {
      x: (sx - this.centerX) / this.scale,
      z: (sy - this.centerY) / this.scale
    };
  }

  private bindEvents() {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerUp);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.host);
  }

  private resize() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.portrait = h > w * 1.06;

    // Guaranteed breathing margin on all edges so rails, brass corners & pockets never clip
    const padX = Math.max(12, Math.min(28, w * 0.025));
    const padY = Math.max(12, Math.min(28, h * 0.025));
    const availW = Math.max(80, w - padX * 2);
    const availH = Math.max(80, h - padY * 2);

    const tableW = this.portrait ? OUTER_HALF_W * 2 : OUTER_HALF_L * 2;
    const tableH = this.portrait ? OUTER_HALF_L * 2 : OUTER_HALF_W * 2;
    this.scale = Math.min(availW / tableW, availH / tableH);
    this.centerX = w / 2;
    this.centerY = h / 2;
    this.cacheKey = '';
  }

  private pointerToWorld(event: PointerEvent) {
    const rect = this.canvas.getBoundingClientRect();
    return this.screenToWorld(event.clientX - rect.left, event.clientY - rect.top);
  }

  private onPointerDown = (event: PointerEvent) => {
    if (this.playing || !this.game || this.game.phase !== 'aim' || !this.options.interactive) return;
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    this.canvas.setPointerCapture(event.pointerId);
    this.activePointerId = event.pointerId;
    const world = this.pointerToWorld(event);
    const cue = this.game.balls.find(b => b.id === 0);

    // If cue ball is pocketed and player has ball-in-hand, place immediately
    if (this.game.ballInHand && (!cue || cue.pocketed)) {
      const pos = findNearestPlacement(this.game, world.x, world.z);
      if (pos) this.handlers.onPlace(pos.x, pos.z);
      this.dragMode = 'place';
      return;
    }

    // If player has ball-in-hand and grabs near the cue ball, drag the cue ball!
    if (this.game.ballInHand && cue && !cue.pocketed) {
      const grabRadius = Math.max(R * 2.8, 30 / this.scale);
      if (Math.hypot(world.x - cue.x, world.z - cue.z) <= grabRadius) {
        this.dragMode = 'place';
        return;
      }
    }

    // Otherwise, smoothly aim toward pointer!
    this.dragMode = 'aim';
    this.aimToward(world.x, world.z);
  };

  private onPointerMove = (event: PointerEvent) => {
    if (this.activePointerId !== event.pointerId || this.dragMode === 'none') return;
    if (this.playing || !this.game || this.game.phase !== 'aim' || !this.options.interactive) return;
    const world = this.pointerToWorld(event);

    if (this.dragMode === 'place') {
      const pos = findNearestPlacement(this.game, world.x, world.z);
      if (pos) this.handlers.onPlace(pos.x, pos.z);
      return;
    }

    if (this.dragMode === 'aim') {
      this.aimToward(world.x, world.z);
    }
  };

  private onPointerUp = (event: PointerEvent) => {
    if (this.activePointerId !== event.pointerId) return;
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId);
    }
    this.activePointerId = null;
    this.dragMode = 'none';
  };

  private aimToward(wx: number, wz: number) {
    const cue = this.game?.balls.find(b => b.id === 0);
    if (!cue || cue.pocketed) return;
    const dx = wx - cue.x;
    const dz = wz - cue.z;
    if (Math.hypot(dx, dz) < R * 0.45) return;
    this.aim = Math.atan2(dz, dx);
    this.handlers.onAimChange?.(this.aim);
  }

  // --- Animation Loop ---

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);
    if (this.playing) {
      this.advancePlayback(now);
    }
    this.render(now);
  };

  private advancePlayback(now: number) {
    if (this.playStart === 0) {
      this.playStart = now;
    }
    const elapsed = Math.max(0, now - this.playStart);
    if (elapsed < this.strikeAnimMs) return;

    const simTime = (elapsed - this.strikeAnimMs) / 1000;

    // Trigger physics sound events on schedule
    while (this.soundCursor < this.soundEvents.length && this.soundEvents[this.soundCursor].t <= simTime) {
      const ev = this.soundEvents[this.soundCursor];
      this.soundCursor += 1;
      if (ev.kind === 'ball') poolAudio.ballHit(ev.intensity);
      else if (ev.kind === 'cushion') poolAudio.cushionHit(ev.intensity);
      else if (ev.kind === 'pocket') poolAudio.pocketDrop();
    }

    const samples = this.samples;
    if (!samples.length || simTime >= samples[samples.length - 1].t) {
      this.playing = false;
      const done = this.playDone;
      this.playDone = null;
      done?.();
      return;
    }

    let idx = 1;
    while (idx < samples.length - 1 && samples[idx].t < simTime) idx += 1;
    const next = samples[Math.min(idx, samples.length - 1)];
    const prev = samples[Math.max(0, idx - 1)];
    const span = Math.max(0.0001, next.t - prev.t);
    const mix = clamp((simTime - prev.t) / span, 0, 1);

    this.displayedBalls = next.balls.map(ball => {
      const from = prev.balls.find(b => b.id === ball.id) || ball;
      const prevDrop = this.displayedBalls.find(b => b.id === ball.id)?.drop || 0;
      const drop = ball.pocketed ? Math.min(1, prevDrop + 0.14) : 0;
      const qx = from.qx + (ball.qx - from.qx) * mix;
      const qy = from.qy + (ball.qy - from.qy) * mix;
      const qz = from.qz + (ball.qz - from.qz) * mix;
      const qw = from.qw + (ball.qw - from.qw) * mix;
      const qLen = Math.hypot(qx, qy, qz, qw) || 1;
      return {
        id: ball.id,
        x: from.x + (ball.x - from.x) * mix,
        z: from.z + (ball.z - from.z) * mix,
        pocketed: ball.pocketed,
        qx: qx / qLen,
        qy: qy / qLen,
        qz: qz / qLen,
        qw: qw / qLen,
        drop
      };
    });
  }

  // --- Static Table Cache ---

  private ensureTableCache(theme: ClothTheme) {
    const key = `${this.width}x${this.height}@${this.dpr}|${this.portrait ? 'P' : 'L'}|${theme.id}`;
    if (this.tableCache && this.cacheKey === key) return;
    this.cacheKey = key;

    const off = document.createElement('canvas');
    off.width = Math.round(this.width * this.dpr);
    off.height = Math.round(this.height * this.dpr);
    const ctx = off.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    this.drawStaticTable(ctx, theme);
    ctx.restore();
    this.tableCache = off;
  }

  private drawStaticTable(ctx: CanvasRenderingContext2D, theme: ClothTheme) {
    const s = this.scale;
    const feltW = HALF_LENGTH * 2 * s;
    const feltH = HALF_WIDTH * 2 * s;
    const outerW = OUTER_HALF_L * 2 * s;
    const outerH = OUTER_HALF_W * 2 * s;
    const cushionPx = CUSHION_W * s;
    const cornerRadius = Math.max(14, RAIL_W * s * 0.92);

    ctx.save();
    ctx.translate(this.centerX, this.centerY);
    if (this.portrait) {
      ctx.rotate(-Math.PI / 2);
    }

    // 1. Soft studio drop shadow under the entire table
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 32, 0.28)';
    ctx.shadowBlur = Math.max(24, s * 0.14);
    ctx.shadowOffsetY = Math.max(8, s * 0.045);
    this.roundRect(ctx, -outerW / 2, -outerH / 2, outerW, outerH, cornerRadius);
    ctx.fillStyle = theme.railDark;
    ctx.fill();
    ctx.restore();

    // 2. Outer beveled hardwood frame
    const railGrad = ctx.createLinearGradient(-outerW / 2, -outerH / 2, outerW / 2, outerH / 2);
    railGrad.addColorStop(0, theme.railLight);
    railGrad.addColorStop(0.5, theme.railDark);
    railGrad.addColorStop(1, theme.railLight);
    this.roundRect(ctx, -outerW / 2, -outerH / 2, outerW, outerH, cornerRadius);
    ctx.fillStyle = railGrad;
    ctx.fill();

    // Subtle top bevel highlight on wood frame
    ctx.save();
    this.roundRect(ctx, -outerW / 2 + 1.5, -outerH / 2 + 1.5, outerW - 3, outerH - 3, Math.max(10, cornerRadius - 1.5));
    ctx.strokeStyle = 'rgba(255, 248, 235, 0.28)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Inner rail trim groove
    const innerRailW = feltW + cushionPx * 2 + 4;
    const innerRailH = feltH + cushionPx * 2 + 4;
    this.roundRect(ctx, -innerRailW / 2, -innerRailH / 2, innerRailW, innerRailH, Math.max(6, cushionPx * 0.5));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fill();

    // 3. Cushion bed (slightly darker than center felt)
    const cushW = feltW + cushionPx * 2;
    const cushH = feltH + cushionPx * 2;
    this.roundRect(ctx, -cushW / 2, -cushH / 2, cushW, cushH, Math.max(5, cushionPx * 0.35));
    ctx.fillStyle = theme.cushion;
    ctx.fill();

    // 4. Main bright playing felt with overhead studio lamp radial glow
    const feltGrad = ctx.createRadialGradient(0, -feltH * 0.04, feltH * 0.08, 0, 0, feltW * 0.65);
    feltGrad.addColorStop(0, theme.feltCenter);
    feltGrad.addColorStop(0.7, theme.feltCenter);
    feltGrad.addColorStop(1, theme.feltEdge);
    ctx.fillStyle = feltGrad;
    ctx.fillRect(-feltW / 2, -feltH / 2, feltW, feltH);

    // Subtle inner cushion shadow cast onto felt perimeter
    ctx.save();
    ctx.beginPath();
    ctx.rect(-feltW / 2, -feltH / 2, feltW, feltH);
    ctx.clip();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = Math.max(6, s * 0.032);
    ctx.strokeRect(-feltW / 2, -feltH / 2, feltW, feltH);

    // Subtle crisp felt edge highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(-feltW / 2 + 1, -feltH / 2 + 1, feltW - 2, feltH - 2);
    ctx.restore();

    // 5. Felt markings: Head-string (baulk/kitchen line), center spot, foot spot
    const kitchenX = KITCHEN_LINE * s;
    ctx.strokeStyle = theme.line;
    ctx.lineWidth = Math.max(1.2, s * 0.005);
    ctx.beginPath();
    ctx.moveTo(kitchenX, -feltH / 2 + 2);
    ctx.lineTo(kitchenX, feltH / 2 - 2);
    ctx.stroke();

    // Foot spot (rack apex) & Head spot
    ctx.fillStyle = theme.line;
    for (const spotX of [HALF_LENGTH - 0.635, 0, KITCHEN_LINE]) {
      ctx.beginPath();
      ctx.arc(spotX * s, 0, Math.max(2.5, s * 0.011), 0, Math.PI * 2);
      ctx.fill();
    }

    // 6. Metallic corner & side pocket plates (brushed champagne brass / silver)
    const plateSize = RAIL_W * s * 1.15;
    for (const p of POCKET_POSITIONS) {
      const px = p.x * s;
      const pz = p.z * s;
      const pr = p.r * s;

      // Outer metallic collar
      ctx.save();
      const plateGrad = ctx.createRadialGradient(px - pr * 0.3, pz - pr * 0.3, pr * 0.2, px, pz, pr * 1.55);
      plateGrad.addColorStop(0, '#ffffff');
      plateGrad.addColorStop(0.28, theme.trim);
      plateGrad.addColorStop(1, 'rgba(60, 44, 24, 0.85)');
      ctx.beginPath();
      ctx.arc(px, pz, pr * (p.kind === 'corner' ? 1.38 : 1.32), 0, Math.PI * 2);
      ctx.fillStyle = plateGrad;
      ctx.fill();
      ctx.restore();

      // Recessed pocket leather rim & deep dark well
      ctx.beginPath();
      ctx.arc(px, pz, pr * 1.05, 0, Math.PI * 2);
      ctx.fillStyle = theme.pocket;
      ctx.fill();

      const wellGrad = ctx.createRadialGradient(px, pz, pr * 0.15, px, pz, pr);
      wellGrad.addColorStop(0, '#070908');
      wellGrad.addColorStop(0.78, theme.pocket);
      wellGrad.addColorStop(1, 'rgba(255, 255, 255, 0.14)');
      ctx.beginPath();
      ctx.arc(px, pz, pr * 0.94, 0, Math.PI * 2);
      ctx.fillStyle = wellGrad;
      ctx.fill();
    }

    // 7. Inlaid mother-of-pearl diamond sights on the wood rails
    const sightRailZ = (HALF_WIDTH + CUSHION_W + RAIL_W * 0.5) * s;
    const sightRailX = (HALF_LENGTH + CUSHION_W + RAIL_W * 0.5) * s;
    const sightR = Math.max(2.4, s * 0.011);
    ctx.fillStyle = 'rgba(255, 251, 240, 0.86)';
    for (const dx of [-0.9525, -0.635, -0.3175, 0.3175, 0.635, 0.9525]) {
      for (const side of [-1, 1]) {
        this.drawDiamond(ctx, dx * s, side * sightRailZ, sightR);
      }
    }
    for (const dz of [-0.3175, 0, 0.3175]) {
      for (const side of [-1, 1]) {
        this.drawDiamond(ctx, side * sightRailX, dz * s, sightR);
      }
    }

    // Prevent unused warning
    void plateSize;

    ctx.restore();
  }

  private drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.85, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.85, y);
    ctx.closePath();
    ctx.fill();
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  // --- Frame Render ---

  private render(now: number) {
    const ctx = this.ctx;
    const theme = clothTheme(this.options.clothId);
    this.ensureTableCache(theme);

    // Always reset transform cleanly at frame start so a transform can never leak across frames
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Draw cached static table
    if (this.tableCache) {
      ctx.drawImage(this.tableCache, 0, 0, this.width, this.height);
    }

    const game = this.game;
    if (!game) return;

    // 2. Ball-in-hand placement highlight zone
    if (!this.playing && game.phase === 'aim' && game.ballInHand && this.options.interactive) {
      this.drawPlacementZone(ctx, game, now);
    }

    // 3. Aiming state
    const cueBall = this.displayedBalls.find(b => b.id === 0);
    const showAim = !this.playing && game.phase === 'aim' && cueBall && !cueBall.pocketed;

    // 4. Draw all balls (shadows first, then spheres)
    const activeBalls = this.displayedBalls.filter(b => !b.pocketed || (b.drop ?? 1) < 1);
    for (const ball of activeBalls) {
      if (!ball.pocketed) this.drawBallShadow(ctx, ball);
    }
    for (const ball of activeBalls) {
      this.drawBall(ctx, ball);
    }

    // 5. Ball-in-hand pulsing halo around cue ball
    if (!this.playing && game.phase === 'aim' && game.ballInHand && cueBall && !cueBall.pocketed && this.options.interactive) {
      const [cx, cy] = this.worldToScreen(cueBall.x, cueBall.z);
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R * this.scale * (1.42 + pulse * 0.25), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.55 + pulse * 0.35})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // 6. Aiming laser, ghost ball & trajectory vectors
    if (showAim && cueBall) {
      this.drawAimGuides(ctx, game, cueBall);
    }

    // 7. Cue stick (during aim or strike follow-through animation)
    if (cueBall && !cueBall.pocketed) {
      if (showAim) {
        this.drawCueStick(ctx, cueBall, this.options.pullPower);
      } else if (this.playing) {
        const elapsed = this.playStart === 0 ? 0 : Math.max(0, now - this.playStart);
        if (elapsed < this.strikeAnimMs) {
          const t = clamp(elapsed / this.strikeAnimMs, 0, 1);
          const ease = 1 - Math.pow(t, 2.2);
          this.drawCueStick(ctx, cueBall, this.playPower * ease - (1 - ease) * 0.08);
        }
      }
    }
  }

  private drawPlacementZone(ctx: CanvasRenderingContext2D, game: GameState, now: number) {
    const pulse = 0.08 + 0.04 * Math.sin(now * 0.004);
    const minX = -HALF_LENGTH;
    const maxX = game.ballInHand === 'kitchen' ? KITCHEN_LINE : HALF_LENGTH;
    const minZ = -HALF_WIDTH;
    const maxZ = HALF_WIDTH;

    const [x1, y1] = this.worldToScreen(minX, minZ);
    const [x2, y2] = this.worldToScreen(maxX, maxZ);
    const rx = Math.min(x1, x2);
    const ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1);
    const rh = Math.abs(y2 - y1);

    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);
    ctx.restore();
  }

  private drawBallShadow(ctx: CanvasRenderingContext2D, ball: { x: number; z: number }) {
    const [sx, sy] = this.worldToScreen(ball.x, ball.z);
    const rPx = R * this.scale;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(sx + rPx * 0.16, sy + rPx * 0.22, rPx * 1.04, rPx * 0.96, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(8, 16, 12, 0.34)';
    ctx.fill();
    ctx.restore();
  }

  private drawBall(
    ctx: CanvasRenderingContext2D,
    ball: { id: number; x: number; z: number; pocketed: boolean; qx: number; qy: number; qz: number; qw: number; drop?: number }
  ) {
    const [sx, sy] = this.worldToScreen(ball.x, ball.z);
    const drop = ball.pocketed ? (ball.drop ?? 1) : 0;
    const scaleDrop = 1 - drop * 0.45;
    const rPx = Math.max(3, R * this.scale * scaleDrop);
    const color = ballColor(ball.id);
    const isStripe = ball.id >= 9 && ball.id <= 15;

    ctx.save();
    if (drop > 0) {
      ctx.globalAlpha = Math.max(0, 1 - drop);
    }

    // Clip to sphere
    ctx.beginPath();
    ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
    ctx.clip();

    // Base coat (ivory for cue & stripes, ball color for solids & 8)
    ctx.fillStyle = isStripe || ball.id === 0 ? '#fbfaf5' : color;
    ctx.fillRect(sx - rPx, sy - rPx, rPx * 2, rPx * 2);

    // 3D quaternion projection for stripe band & number badge
    // Physics world: x=right (or up in portrait), y=up (towards viewer!), z=down (or right in portrait)
    const { qx, qy, qz, qw } = ball;

    const toLocal2D = (vx: number, vy: number, vz: number): [number, number, number] => {
      // Returns [screenOffsetX_unit, screenOffsetY_unit, facingViewer_unit]
      if (this.portrait) {
        return [vz, -vx, vy];
      }
      return [vx, vz, vy];
    };

    if (isStripe) {
      // Draw colored equatorial band perpendicular to rotated pole axis (0, 0, 1)
      const [px, py, pz] = rotateVecByQuat(0, 0, 1, qx, qy, qz, qw);
      const [u2x, u2y, uz] = toLocal2D(px, py, pz);
      const bandAngle = Math.atan2(u2y, u2x);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(bandAngle);
      // Band thickness narrows slightly as pole tilts toward viewer
      const bandHalf = rPx * (0.58 + 0.14 * (1 - Math.abs(uz)));
      ctx.fillStyle = color;
      ctx.fillRect(-bandHalf, -rPx * 1.2, bandHalf * 2, rPx * 2.4);
      ctx.restore();
    }

    if (ball.id === 0) {
      // Cue ball training red dot (projected on +Y / -Y poles so spin is visibly readable)
      for (const sign of [1, -1]) {
        const [rx, ry, rz] = rotateVecByQuat(0, sign, 0, qx, qy, qz, qw);
        const [u2x, u2y, facing] = toLocal2D(rx, ry, rz);
        if (facing > 0.1) {
          ctx.beginPath();
          ctx.arc(sx + u2x * rPx * 0.72, sy + u2y * rPx * 0.72, Math.max(1.5, rPx * 0.16 * facing), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(220, 48, 48, 0.78)';
          ctx.fill();
        }
      }
    } else {
      // Two opposite number medallions on +Y and -Y local poles (so top-down always shows crisp numbers at rest!)
      for (const sign of [1, -1]) {
        const [rx, ry, rz] = rotateVecByQuat(0, sign, 0, qx, qy, qz, qw);
        const [u2x, u2y, facing] = toLocal2D(rx, ry, rz);
        if (facing > 0.15) {
          const cx = sx + u2x * rPx * 0.74;
          const cy = sy + u2y * rPx * 0.74;
          const tiltAngle = Math.atan2(u2y, u2x);
          const badgeR = rPx * 0.45;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(tiltAngle);
          ctx.scale(Math.max(0.25, facing), 1);
          ctx.rotate(-tiltAngle);
          ctx.beginPath();
          ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
          ctx.fillStyle = '#fcfbf7';
          ctx.fill();
          if (rPx >= 8) {
            ctx.fillStyle = '#181a1e';
            ctx.font = `700 ${Math.max(7, Math.round(rPx * 0.62))}px system-ui, -apple-system, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(ball.id), 0, 0.5);
          }
          ctx.restore();
        }
      }
    }

    // 3D Spherical shading (overhead studio light from top-left)
    const shadeGrad = ctx.createRadialGradient(
      sx - rPx * 0.34,
      sy - rPx * 0.34,
      rPx * 0.06,
      sx,
      sy,
      rPx * 1.05
    );
    shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0.32)');
    shadeGrad.addColorStop(0.38, 'rgba(255, 255, 255, 0.02)');
    shadeGrad.addColorStop(0.78, 'rgba(0, 0, 0, 0.14)');
    shadeGrad.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
    ctx.fillStyle = shadeGrad;
    ctx.fillRect(sx - rPx, sy - rPx, rPx * 2, rPx * 2);

    // Glossy specular highlight
    ctx.beginPath();
    ctx.ellipse(sx - rPx * 0.32, sy - rPx * 0.34, rPx * 0.28, rPx * 0.17, -Math.PI / 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fill();

    ctx.restore();

    // Subtle crisp anti-aliased edge ring
    ctx.save();
    if (drop > 0) ctx.globalAlpha = Math.max(0, 1 - drop);
    ctx.beginPath();
    ctx.arc(sx, sy, rPx, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  private drawAimGuides(
    ctx: CanvasRenderingContext2D,
    game: GameState,
    cue: { x: number; z: number }
  ) {
    const hit = computeAimHit(game.balls, cue as Ball, this.aim);
    const [cx, cy] = this.worldToScreen(cue.x, cue.z);
    const [gx, gy] = this.worldToScreen(hit.ghostX, hit.ghostZ);
    const rPx = R * this.scale;
    const legal = hit.kind === 'ball' && hit.targetId != null ? isLegalTarget(game, hit.targetId) : true;
    const guideColor = legal ? 'rgba(255, 255, 255, 0.92)' : 'rgba(248, 113, 113, 0.92)';

    ctx.save();

    // Main cue-to-ghost aiming line
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(gx, gy);
    ctx.strokeStyle = guideColor;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ghost ball impact circle
    ctx.beginPath();
    ctx.arc(gx, gy, rPx, 0, Math.PI * 2);
    ctx.fillStyle = legal ? 'rgba(255, 255, 255, 0.16)' : 'rgba(248, 113, 113, 0.2)';
    ctx.fill();
    ctx.strokeStyle = guideColor;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    if (!legal) {
      // Warning cross on illegal target
      const cross = rPx * 0.42;
      ctx.beginPath();
      ctx.moveTo(gx - cross, gy - cross);
      ctx.lineTo(gx + cross, gy + cross);
      ctx.moveTo(gx + cross, gy - cross);
      ctx.lineTo(gx - cross, gy + cross);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
      return;
    }

    const guideScale = this.options.guideMode === 'long' ? 1 : 0.48;

    if (hit.kind === 'ball' && hit.targetX != null && hit.targetZ != null) {
      // Target ball trajectory line
      const [tx, ty] = this.worldToScreen(hit.targetX, hit.targetZ);
      const objLen = 0.56 * guideScale;
      const [ox2, oy2] = this.worldToScreen(hit.targetX + hit.normalX * objLen, hit.targetZ + hit.normalZ * objLen);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(ox2, oy2);
      ctx.strokeStyle = 'rgba(255, 245, 200, 0.95)';
      ctx.lineWidth = 2.4;
      ctx.stroke();

      // Cue ball post-contact deflection vector (tangent line + subtle high/low spin hint)
      const dx = Math.cos(this.aim);
      const dz = Math.sin(this.aim);
      const dot = dx * hit.normalX + dz * hit.normalZ;
      let defX = dx - dot * hit.normalX;
      let defZ = dz - dot * hit.normalZ;
      const defLen = Math.hypot(defX, defZ);
      if (defLen > 0.04) {
        defX /= defLen;
        defZ /= defLen;
        // Blend slightly with forward/backward spin for visual intuition
        const spinBias = this.options.spinY * 0.35;
        const bx = defX + dx * spinBias;
        const bz = defZ + dz * spinBias;
        const blen = Math.hypot(bx, bz) || 1;
        const cueOutLen = 0.24 * guideScale * Math.min(1, defLen * 1.35 + Math.abs(spinBias));
        const [cx2, cy2] = this.worldToScreen(hit.ghostX + (bx / blen) * cueOutLen, hit.ghostZ + (bz / blen) * cueOutLen);
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(cx2, cy2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else {
      // Cushion rebound reflection hint
      const dx = Math.cos(this.aim);
      const dz = Math.sin(this.aim);
      const dot = dx * hit.normalX + dz * hit.normalZ;
      const rx = dx - 2 * dot * hit.normalX;
      const rz = dz - 2 * dot * hit.normalZ;
      const reboundLen = 0.26 * guideScale;
      const [rx2, ry2] = this.worldToScreen(hit.ghostX + rx * reboundLen, hit.ghostZ + rz * reboundLen);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(rx2, ry2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  private drawCueStick(ctx: CanvasRenderingContext2D, cueBall: { x: number; z: number }, pullPower: number) {
    const safePower = Number.isFinite(pullPower) ? pullPower : 0;
    const style = cueStyle(this.options.cueId);
    const [cx, cy] = this.worldToScreen(cueBall.x, cueBall.z);
    // Compute screen-space aim angle
    const [ax, ay] = this.worldToScreen(cueBall.x + Math.cos(this.aim), cueBall.z + Math.sin(this.aim));
    const screenAngle = Math.atan2(ay - cy, ax - cx);

    const s = this.scale;
    const gap = (R + 0.022 + Math.max(-0.02, safePower) * 0.26) * s;
    const cueLen = 1.18 * s;
    const tipHalf = Math.max(2.2, 0.0068 * s);
    const buttHalf = Math.max(5.2, 0.0155 * s);
    const tipLen = Math.max(5, 0.016 * s);
    const ferruleLen = Math.max(7, 0.024 * s);
    const shaftLen = cueLen * 0.56;
    const wrapLen = cueLen * 0.24;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(screenAngle + Math.PI); // +X now points away from cue ball along the cue stick

    // Drop shadow under cue stick
    ctx.save();
    ctx.translate(4, 6);
    ctx.beginPath();
    ctx.moveTo(gap, -tipHalf);
    ctx.lineTo(gap + cueLen, -buttHalf);
    ctx.lineTo(gap + cueLen, buttHalf);
    ctx.lineTo(gap, tipHalf);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fill();
    ctx.restore();

    const widthAt = (d: number) => tipHalf + (buttHalf - tipHalf) * clamp(d / cueLen, 0, 1);

    const drawSegment = (d0: number, d1: number, fill: string | CanvasGradient) => {
      const w0 = widthAt(d0);
      const w1 = widthAt(d1);
      ctx.beginPath();
      ctx.moveTo(gap + d0, -w0);
      ctx.lineTo(gap + d1, -w1);
      ctx.lineTo(gap + d1, w1);
      ctx.lineTo(gap + d0, w0);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    // 1. Chalked blue leather tip
    drawSegment(0, tipLen, style.tip);
    // 2. Ivory ferrule
    drawSegment(tipLen, tipLen + ferruleLen, style.ferrule);
    // 3. Tapered wood shaft
    const shaftStart = tipLen + ferruleLen;
    const shaftEnd = shaftStart + shaftLen;
    const shaftGrad = ctx.createLinearGradient(gap + shaftStart, 0, gap + shaftEnd, 0);
    shaftGrad.addColorStop(0, style.shaft);
    shaftGrad.addColorStop(1, style.shaftMid);
    drawSegment(shaftStart, shaftEnd, shaftGrad);

    // 4. Decorative metallic joint ring
    const ringLen = Math.max(4, 0.012 * s);
    drawSegment(shaftEnd, shaftEnd + ringLen, style.ring);

    // 5. Textured wrap grip
    const wrapStart = shaftEnd + ringLen;
    const wrapEnd = wrapStart + wrapLen;
    drawSegment(wrapStart, wrapEnd, style.wrap);

    // 6. Butt sleeve & cap
    drawSegment(wrapEnd, cueLen, style.butt);
    drawSegment(cueLen - Math.max(5, 0.016 * s), cueLen, style.ring);

    // Subtle cylindrical top highlight along entire cue length
    ctx.beginPath();
    ctx.moveTo(gap + tipLen, -tipHalf * 0.42);
    ctx.lineTo(gap + cueLen, -buttHalf * 0.42);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = Math.max(1, tipHalf * 0.42);
    ctx.stroke();

    ctx.restore();
  }
}

/** Lightweight miniature pool table preview for the Lobby hero card. */
export function drawLobbyTablePreview(
  canvas: HTMLCanvasElement,
  clothId: string,
  cueId: string
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth || 480;
  const h = canvas.clientHeight || 270;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);

  const theme = clothTheme(clothId);
  const cue = cueStyle(cueId);

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = 16;
  const scale = Math.min((w - pad * 2) / (OUTER_HALF_L * 2), (h - pad * 2) / (OUTER_HALF_W * 2));
  const cx = w / 2;
  const cy = h / 2;
  const feltW = HALF_LENGTH * 2 * scale;
  const feltH = HALF_WIDTH * 2 * scale;
  const outerW = OUTER_HALF_L * 2 * scale;
  const outerH = OUTER_HALF_W * 2 * scale;
  const cushionPx = CUSHION_W * scale;
  const cornerR = Math.max(10, RAIL_W * scale * 0.9);

  ctx.save();
  ctx.translate(cx, cy);

  // Drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 32, 0.24)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.roundRect(-outerW / 2, -outerH / 2, outerW, outerH, cornerR);
  ctx.fillStyle = theme.railDark;
  ctx.fill();
  ctx.restore();

  // Hardwood frame
  const railGrad = ctx.createLinearGradient(-outerW / 2, -outerH / 2, outerW / 2, outerH / 2);
  railGrad.addColorStop(0, theme.railLight);
  railGrad.addColorStop(0.5, theme.railDark);
  railGrad.addColorStop(1, theme.railLight);
  ctx.beginPath();
  ctx.roundRect(-outerW / 2, -outerH / 2, outerW, outerH, cornerR);
  ctx.fillStyle = railGrad;
  ctx.fill();

  // Cushion & bright felt
  ctx.beginPath();
  ctx.roundRect(-feltW / 2 - cushionPx, -feltH / 2 - cushionPx, feltW + cushionPx * 2, feltH + cushionPx * 2, 6);
  ctx.fillStyle = theme.cushion;
  ctx.fill();

  const feltGrad = ctx.createRadialGradient(0, -feltH * 0.05, feltH * 0.08, 0, 0, feltW * 0.65);
  feltGrad.addColorStop(0, theme.feltCenter);
  feltGrad.addColorStop(1, theme.feltEdge);
  ctx.fillStyle = feltGrad;
  ctx.fillRect(-feltW / 2, -feltH / 2, feltW, feltH);

  // Kitchen line
  ctx.strokeStyle = theme.line;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(KITCHEN_LINE * scale, -feltH / 2 + 2);
  ctx.lineTo(KITCHEN_LINE * scale, feltH / 2 - 2);
  ctx.stroke();

  // Pockets
  for (const p of POCKET_POSITIONS) {
    const px = p.x * scale;
    const pz = p.z * scale;
    const pr = p.r * scale;
    ctx.beginPath();
    ctx.arc(px, pz, pr * 1.28, 0, Math.PI * 2);
    ctx.fillStyle = theme.trim;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(px, pz, pr * 0.96, 0, Math.PI * 2);
    ctx.fillStyle = theme.pocket;
    ctx.fill();
  }

  // Cue ball & 15-ball triangle preview
  const rPx = Math.max(4, R * scale);
  const drawMiniBall = (wx: number, wz: number, id: number) => {
    const bx = wx * scale;
    const by = wz * scale;
    ctx.beginPath();
    ctx.arc(bx + 1.5, by + 2, rPx, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bx, by, rPx, 0, Math.PI * 2);
    ctx.fillStyle = id >= 9 ? '#fbfaf5' : ballColor(id);
    ctx.fill();
    if (id >= 9) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(bx, by, rPx, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = ballColor(id);
      ctx.fillRect(bx - rPx, by - rPx * 0.48, rPx * 2, rPx * 0.96);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(bx - rPx * 0.28, by - rPx * 0.3, rPx * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fill();
  };

  // Dotted aim preview line
  const cueX = -0.82;
  const apexX = 0.56;
  ctx.beginPath();
  ctx.moveTo(cueX * scale, 0);
  ctx.lineTo((apexX - R * 2) * scale, 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawMiniBall(cueX, 0, 0);

  const rackIds = [[1], [9, 2], [10, 8, 3], [11, 4, 12, 5], [7, 13, 6, 14, 15]];
  const rowGap = Math.sqrt(3) * R * 1.04;
  rackIds.forEach((row, ri) => {
    row.forEach((id, ci) => {
      drawMiniBall(apexX + ri * rowGap, (ci - (row.length - 1) / 2) * R * 2.06, id);
    });
  });

  // Preview cue stick angled cleanly behind cue ball
  const tipX = (cueX - R - 0.05) * scale;
  const cueLen = 0.72 * scale;
  const shaftGrad = ctx.createLinearGradient(tipX, 0, tipX - cueLen, 0);
  shaftGrad.addColorStop(0, cue.tip);
  shaftGrad.addColorStop(0.06, cue.ferrule);
  shaftGrad.addColorStop(0.1, cue.shaft);
  shaftGrad.addColorStop(0.65, cue.shaftMid);
  shaftGrad.addColorStop(0.7, cue.ring);
  shaftGrad.addColorStop(0.88, cue.wrap);
  shaftGrad.addColorStop(1, cue.butt);
  ctx.beginPath();
  ctx.moveTo(tipX, -2);
  ctx.lineTo(tipX - cueLen, -4.5);
  ctx.lineTo(tipX - cueLen, 4.5);
  ctx.lineTo(tipX, 2);
  ctx.closePath();
  ctx.fillStyle = shaftGrad;
  ctx.fill();

  ctx.restore();
  ctx.restore();
}
