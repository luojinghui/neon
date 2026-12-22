/** 0 = 内轨，1 = 外轨 */
export type Lane = 0 | 1;
export type GamePhase = 'idle' | 'playing' | 'paused' | 'over';
export type ItemKind = 'block' | 'star' | 'shield';

export interface OrbitItem {
  id: number;
  kind: ItemKind;
  lane: Lane;
  /** 与 OrbitEngine.pos 同一坐标：从起点累计的弧度，不取模。 */
  pos: number;
}

export type OrbitEvent =
  | { type: 'switch'; lane: Lane }
  | { type: 'star'; item: OrbitItem; points: number; streak: number }
  | { type: 'miss'; streak: number }
  | { type: 'shield'; item: OrbitItem; points: number }
  | { type: 'shield-break'; item: OrbitItem }
  | { type: 'burst-start' }
  | { type: 'burst-warn'; left: number }
  | { type: 'burst-end' }
  | { type: 'shatter'; item: OrbitItem; points: number; count: number }
  | { type: 'tier'; tier: number }
  | { type: 'over'; item: OrbitItem };

export const TAU = Math.PI * 2;
export const MAX_TIER = 5;
export const TIER_SCORE = 320;
/** 两条轨道中心线的半径，以舞台单位 1 为外缘。 */
export const LANE_RADIUS: readonly [number, number] = [0.61, 0.865];
/** 生成物在前方这么远处开始淡入；不足一圈，刚经过的路段不会和前方混淆。 */
export const HORIZON = 4.7;
export const FADE_IN = 0.55;
export const BLOCK_HALF = 0.13;

const LANE_GAP = LANE_RADIUS[1] - LANE_RADIUS[0];
/** 各速度等级的角速度（弧度/秒）；5 级之后随路程缓慢加到上限。 */
export const TIER_SPEED: readonly number[] = [1.45, 1.75, 2.05, 2.35, 2.6];
export const MAX_SPEED = 3.1;
// 分数可能一次跳过几级，速度只能慢慢追，已经排好的障碍才不会变得来不及躲
const ACCEL = 0.03;
/** 两次必须换轨之间留给玩家的时间：起步宽松，最快时也不低于 MIN_REACT。 */
export const MIN_REACT = 0.45;
const EASY_REACT = 1;

const SWITCH_TIME = 0.1;
const HIT_HALF = BLOCK_HALF + 0.03;
const GRAB_HALF = 0.2;
const STEP = 1 / 120;

export const ENERGY_STARS = 18;
export const STREAK_STEP = 4;
export const MAX_MULT = 10;
export const BURST_SECONDS = 3.8;
const BURST_BOOST = 0.35;
/** 爆发结束前按剩余时间提示三次。 */
const BURST_WARN = 1.2;
/** 爆发结束后至少这么久没有障碍。 */
export const BURST_SAFE_SECONDS = 1.3;
const STAR_POINTS = 10;
const SHATTER_POINTS = 10;
const SHIELD_POINTS = 50;

const other = (lane: Lane): Lane => (lane === 0 ? 1 : 0);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const tierForScore = (score: number) => Math.min(MAX_TIER, 1 + Math.floor(Math.max(0, score) / TIER_SCORE));

/** 某个速度下，两次换轨之间至少隔多久。 */
export const reactTime = (speed: number) =>
  EASY_REACT + (MIN_REACT - EASY_REACT) * clamp01((speed - TIER_SPEED[0]) / (MAX_SPEED - TIER_SPEED[0]));

export class OrbitEngine {
  phase: GamePhase = 'idle';
  pos = 0;
  speed = TIER_SPEED[0];
  lane: Lane = 1;
  radius = LANE_RADIUS[1];
  /** 0..1，换轨进度；1 表示已经落在轨道上。 */
  switchProgress = 1;

  score = 0;
  streak = 0;
  shatters = 0;
  tier = 1;
  /** 0..1；爆发期间表示剩余路程。 */
  energy = 0;
  shielded = false;
  burstStart = 0;
  /** 大于 pos 时处于无敌爆发，终点按路程固定，画面可以提前标出来。 */
  burstEnd = 0;
  items: OrbitItem[] = [];

  onEvent: (event: OrbitEvent) => void = () => {};

  private rng: () => number;
  private nextId = 1;
  private startTier = 1;
  private switchFrom = LANE_RADIUS[1];
  private switchTime = SWITCH_TIME;
  private ramp = 1;
  private scoreRest = 0;
  private graceEnd = 0;
  private shieldAt = 0;
  private warned = 0;
  private boosted = 0;

  // 排布状态：安全路线此刻所在的轨道，以及它上一次被锁定的位置
  private safeLane: Lane = 1;
  private anchor = 0;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    this.idle();
  }

  get mult() {
    return Math.min(MAX_MULT, 1 + Math.floor(this.streak / STREAK_STEP));
  }

  get bursting() {
    return this.burstEnd > this.pos;
  }

  /** 待机时自动跑，给开始界面当演示。 */
  idle() {
    this.reset(1);
    this.phase = 'idle';
  }

  /** 开始界面选速度时，演示跟着变快变慢。 */
  setDemoTier(tier: number) {
    if (this.phase === 'idle') this.speed = TIER_SPEED[Math.min(MAX_TIER, Math.max(1, tier)) - 1];
  }

  start(tier = 1) {
    this.reset(Math.min(MAX_TIER, Math.max(1, Math.floor(tier) || 1)));
    this.phase = 'playing';
    this.ramp = 0.45;
  }

  pause() {
    if (this.phase === 'playing') this.phase = 'paused';
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    // 从静止画面接回来，先慢后快，给眼睛一点时间
    this.ramp = 0.15;
  }

  toggleLane() {
    this.setLane(other(this.lane));
  }

  /** 随时可改向：换轨途中再次输入会从当前位置立即折返。 */
  setLane(lane: Lane) {
    if (this.phase !== 'playing' || lane === this.lane) return;
    this.moveTo(lane);
    this.onEvent({ type: 'switch', lane });
  }

  step(dt: number) {
    if (this.phase !== 'playing' && this.phase !== 'idle') return;
    let rest = Math.min(0.1, Math.max(0, dt));
    while (rest > 1e-9 && (this.phase === 'playing' || this.phase === 'idle')) {
      const h = Math.min(STEP, rest);
      rest -= h;
      this.tick(h);
    }
  }

  private reset(tier: number) {
    this.pos = 0;
    this.startTier = tier;
    this.tier = tier;
    this.speed = TIER_SPEED[tier - 1];
    this.lane = 1;
    this.radius = LANE_RADIUS[1];
    this.switchProgress = 1;
    this.score = 0;
    this.streak = 0;
    this.shatters = 0;
    this.energy = 0;
    this.shielded = false;
    this.burstStart = 0;
    this.burstEnd = 0;
    this.items = [];
    this.ramp = 1;
    this.scoreRest = 0;
    this.graceEnd = 0;
    this.shieldAt = 34;
    this.warned = 0;
    this.boosted = 0;
    this.safeLane = 1;
    this.anchor = Math.max(1.1, this.speed * 0.6);
    // 开局固定：两颗星、一个挡在脚下的障碍，先学会换一次轨
    this.star(this.anchor);
    this.star(this.anchor + 0.4);
    this.turn(this.anchor + 0.4 + this.gap(), true);
    this.plan();
  }

  private moveTo(lane: Lane) {
    this.lane = lane;
    this.switchFrom = this.radius;
    // 中途折返的路程更短，用时也按比例缩短
    this.switchTime = SWITCH_TIME * Math.max(0.35, Math.abs(LANE_RADIUS[lane] - this.radius) / LANE_GAP);
    this.switchProgress = 0;
  }

  private tick(h: number) {
    if (this.switchProgress < 1) {
      this.switchProgress = Math.min(1, this.switchProgress + h / this.switchTime);
      const eased = 1 - (1 - this.switchProgress) ** 3;
      this.radius = this.switchFrom + (LANE_RADIUS[this.lane] - this.switchFrom) * eased;
    }

    if (this.phase === 'playing') {
      const target = this.tier < MAX_TIER ? TIER_SPEED[this.tier - 1] : MAX_SPEED;
      // 5 级之后只剩最后一小段，放得更慢
      const accel = this.speed < TIER_SPEED[MAX_TIER - 1] ? ACCEL : ACCEL / 3;
      this.speed = Math.max(this.speed, Math.min(target, this.speed + accel * h));
    }
    this.ramp = Math.min(1, this.ramp + h * 1.2);

    const move = this.speed * this.ramp * this.boost() * h;
    this.pos += move;

    if (this.phase === 'idle') {
      this.autopilot();
    } else {
      this.scoreRest += move * 4.2;
      const gained = Math.floor(this.scoreRest);
      if (gained) {
        this.scoreRest -= gained;
        this.addScore(gained);
      }
      this.updateBurst();
    }
    this.collide();
    if (this.phase !== 'over') this.plan();
  }

  private boost() {
    if (!this.bursting) return 1;
    return 1 + BURST_BOOST * clamp01(Math.min((this.pos - this.burstStart) / 0.6, (this.burstEnd - this.pos) / 1.8));
  }

  private updateBurst() {
    if (!this.boosted) return;
    const left = this.burstEnd - this.pos;
    if (left <= 0) {
      this.boosted = 0;
      this.energy = 0;
      this.onEvent({ type: 'burst-end' });
      return;
    }
    this.energy = left / (this.burstEnd - this.burstStart);
    const beats = Math.ceil((left / this.speed / BURST_WARN) * 3);
    if (beats <= 3 && beats < this.warned) {
      this.warned = beats;
      this.onEvent({ type: 'burst-warn', left: beats });
    }
  }

  private autopilot() {
    const ahead = this.items.find(item => item.pos > this.pos - 0.05);
    if (!ahead || ahead.pos - this.pos > this.speed * 0.42) return;
    const lane = ahead.kind === 'block' ? other(ahead.lane) : ahead.lane;
    if (lane !== this.lane) this.moveTo(lane);
  }

  private near(lane: Lane, reach: number) {
    return Math.abs(this.radius - LANE_RADIUS[lane]) < LANE_GAP * reach;
  }

  private collide() {
    const keep: OrbitItem[] = [];
    for (const item of this.items) {
      const ahead = item.pos - this.pos;
      if (ahead > GRAB_HALF || this.phase === 'over') {
        keep.push(item);
        continue;
      }
      if (item.kind === 'block') {
        // 半径离开原轨三分之一就算脱离，贴到新轨才算进入，换轨途中两边都不判撞
        if (Math.abs(ahead) <= HIT_HALF && this.pos >= this.graceEnd && this.near(item.lane, 0.34) && this.hit(item)) continue;
        if (ahead > -1) keep.push(item);
        continue;
      }
      if (ahead >= -GRAB_HALF && this.near(item.lane, 0.6)) {
        this.take(item);
        continue;
      }
      if (ahead >= -GRAB_HALF) keep.push(item);
      else if (item.kind === 'star' && !this.bursting && this.streak && this.phase === 'playing') {
        const { streak } = this;
        this.streak = 0;
        this.onEvent({ type: 'miss', streak });
      }
    }
    this.items = keep;
    // 触发爆发会重排 items，要等这一轮遍历结束
    if (this.energy > 0.999 && !this.boosted && this.phase === 'playing') this.startBurst();
  }

  /** 返回 true 表示障碍被消掉。 */
  private hit(item: OrbitItem) {
    if (this.phase !== 'playing') return false;
    if (this.bursting) {
      this.shatters += 1;
      const points = SHATTER_POINTS * this.mult;
      this.addScore(points);
      this.onEvent({ type: 'shatter', item, points, count: this.shatters });
      return true;
    }
    if (this.shielded) {
      this.shielded = false;
      this.graceEnd = this.pos + this.speed * 0.5;
      this.shieldAt = Math.max(this.shieldAt, this.pos + 50);
      this.onEvent({ type: 'shield-break', item });
      return true;
    }
    this.phase = 'over';
    this.onEvent({ type: 'over', item });
    return false;
  }

  private take(item: OrbitItem) {
    if (this.phase !== 'playing') return;
    if (item.kind === 'shield') {
      this.shielded = true;
      this.addScore(SHIELD_POINTS);
      this.onEvent({ type: 'shield', item, points: SHIELD_POINTS });
      return;
    }
    this.streak += 1;
    const points = STAR_POINTS * this.mult;
    this.addScore(points);
    this.onEvent({ type: 'star', item, points, streak: this.streak });
    if (this.bursting) return;
    this.energy = Math.min(1, this.energy + 1 / ENERGY_STARS);
  }

  private addScore(points: number) {
    this.score += points;
    const tier = tierForScore(this.score + (this.startTier - 1) * TIER_SCORE);
    if (tier > this.tier) {
      this.tier = tier;
      this.onEvent({ type: 'tier', tier });
    }
  }

  private startBurst() {
    this.burstStart = this.pos;
    // 比可见范围长，终点之后的路段此刻还没露面，可以放心重排
    this.burstEnd = this.pos + Math.max(HORIZON + 2, this.speed * (1 + BURST_BOOST) * BURST_SECONDS);
    this.boosted = 1;
    this.warned = 4;
    this.energy = 1;

    const seen = this.pos + HORIZON;
    if (this.items.some(item => item.kind === 'shield' && item.pos >= seen)) this.shieldAt = this.burstEnd;
    this.items = this.items.filter(item => item.pos < seen);
    let at = this.pos + 0.9;
    for (const item of this.items) at = Math.max(at, item.pos + 0.5);
    // 可撞的障碍成串排，跟着换轨能多撞一些
    let lane = other(this.safeLane);
    while (at < this.burstEnd - 0.6) {
      const run = 2 + Math.floor(this.rng() * 3);
      for (let i = 0; i < run && at < this.burstEnd - 0.6; i++, at += 0.58) this.add('block', lane, at);
      lane = other(lane);
      at += 0.2;
    }
    // 缓冲区只放星星，把玩家接回安全路线
    const calm = this.burstEnd + (this.speed + 0.1) * BURST_SAFE_SECONDS;
    this.star(this.burstEnd + 0.75);
    this.star(this.burstEnd + 1.15);
    this.turn(Math.max(this.anchor + this.gap(), calm + HIT_HALF), true);
    this.onEvent({ type: 'burst-start' });
  }

  // ---- 排布 ----
  // 安全路线是一串锚点：障碍要求走对面，星星和护盾要求走所在轨道。
  // 路线换边时与上一个锚点至少隔 gap()，所以任何速度下都有解，星星也总在能走的一侧。

  private gap() {
    // 障碍到达前速度还会涨一点，按涨后的速度留距离
    const speed = Math.min(MAX_SPEED, this.speed + 0.12);
    return speed * reactTime(speed) + HIT_HALF * 2;
  }

  private add(kind: ItemKind, lane: Lane, pos: number) {
    this.items.push({ id: this.nextId++, kind, lane, pos });
  }

  private star(pos: number) {
    this.add('star', this.safeLane, pos);
    this.anchor = pos;
  }

  /** 在安全路线上放障碍，逼一次换轨。 */
  private turn(pos: number, star: boolean) {
    this.add('block', this.safeLane, pos);
    this.safeLane = other(this.safeLane);
    this.anchor = pos;
    if (star) this.star(pos);
  }

  private plan() {
    while (this.anchor < this.pos + HORIZON + 0.4) this.pattern();
  }

  private pattern() {
    const gap = this.gap();
    const heat = clamp01((this.speed - TIER_SPEED[0]) / (MAX_SPEED - TIER_SPEED[0]));
    const loose = gap * (1 + this.rng() * (0.5 - heat * 0.3));

    if (!this.shielded && this.anchor > this.shieldAt && !this.items.some(item => item.kind === 'shield')) {
      const at = this.anchor + 0.7;
      this.add('shield', this.safeLane, at);
      this.anchor = at;
      this.shieldAt = at + 70 + this.rng() * 30;
      return;
    }

    const roll = this.rng();
    if (roll < 0.36) {
      // 换轨：障碍旁边就是星星
      this.turn(this.anchor + loose, true);
    } else if (roll < 0.52) {
      // 长墙：对面连排障碍，这边连排星星
      this.turn(this.anchor + loose, true);
      const wall = other(this.safeLane);
      const length = 1 + Math.floor(this.rng() * 2);
      for (let i = 0; i < length; i++) {
        const at = this.anchor + 0.4;
        this.add('block', wall, at);
        this.star(at);
      }
    } else if (roll < 0.66 + heat * 0.14) {
      // 连续折返：按最短间隔，越快串越长
      const count = 2 + Math.floor(this.rng() * (1.6 + heat * 2));
      for (let i = 0; i < count; i++) this.turn(this.anchor + gap, true);
    } else if (roll < 0.88) {
      // 留在原轨：障碍在对面，考验忍住不按
      const at = this.anchor + Math.max(0.8, gap * 0.7);
      this.add('block', other(this.safeLane), at);
      this.anchor = at;
      if (this.rng() < 0.6) this.star(at);
    } else {
      // 喘口气：一小串星星
      this.star(this.anchor + 0.6);
      this.star(this.anchor + 0.36);
      this.star(this.anchor + 0.36);
    }
  }
}
