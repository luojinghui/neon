/**
 * 霓虹特工的模拟核心：玩家只管移动和冲刺，瞄准、开火、技能全部自动。
 * 不依赖 DOM，也没有运行时导入，node --test 与 scoreRepository.test.js 会直接加载本文件。
 */

export const ARENA_SIZE = 1200;
export const PLAYER_RADIUS = 16;
/** 每章几关，最后一关是 Boss。引擎里的 wave 就是关卡号，存档字段沿用旧名。 */
export const BOSS_EVERY = 5;
/** 攒满多少光屑触发一次过载。 */
export const OVERDRIVE_COST = 28;
const OVERDRIVE_TIME = 5.5;
const COMBO_WINDOW = 3.2;

/** upgrade 为首次通关后的选卡，cleared 为重玩旧关后的结算。 */
export type GamePhase = 'idle' | 'playing' | 'upgrade' | 'cleared' | 'paused' | 'gameover';
export type ItemId = 'pulse' | 'slow' | 'beam' | 'turret';
export type EnemyKind = 'chaser' | 'sniper' | 'charger' | 'spinner' | 'splitter' | 'mini' | 'boss';
export type BossPattern = 'fan' | 'ring' | 'slam' | 'spiral' | 'charge' | 'summon';
export type Tone = 'player' | 'gold' | 'danger' | 'heal' | 'slow' | 'beam' | 'white' | Exclude<EnemyKind, 'mini'>;

/** 顺序固定，HUD 按此映射图标；冷却单位秒。 */
export const ITEM_COOLDOWN: Record<ItemId, number> = { pulse: 6, slow: 9, beam: 5.5, turret: 8.5 };

export type UpgradeId =
  | 'fire-rate' | 'damage-up' | 'move-dash' | 'item-cd' | 'multishot' | 'pierce' | 'repair'
  | 'equip-slow' | 'equip-beam' | 'equip-turret';

interface UpgradeMeta {
  title: string;
  /** 下一级会得到什么，level 从 1 开始。 */
  effect: (level: number) => string;
  maxLevel: number;
}

// id 与存档、服务端校验（lib/gameProgress.js）一一对应，不能改名或新增
export const UPGRADES: Record<UpgradeId, UpgradeMeta> = {
  'fire-rate': { title: '高频脉冲', effect: () => '射速 +19%', maxLevel: 5 },
  'damage-up': { title: '高能弹头', effect: () => '所有伤害 +25%', maxLevel: 999 },
  'move-dash': { title: '轻量引擎', effect: () => '移速 +8%，冲刺冷却 −18%', maxLevel: 4 },
  'item-cd': { title: '战术超频', effect: () => '技能冷却 −20%', maxLevel: 3 },
  multishot: { title: '扇形散射', effect: () => '子弹 +1 发，单发伤害略降', maxLevel: 2 },
  pierce: { title: '穿甲弹道', effect: () => '子弹多穿透 1 个敌人', maxLevel: 2 },
  repair: { title: '纳米修复', effect: () => '生命上限 +1', maxLevel: 3 },
  'equip-slow': {
    title: '时间力场', maxLevel: 3,
    effect: level => (level === 1 ? '被包围时展开，敌人和子弹变慢' : '力场更大，持续更久')
  },
  'equip-beam': {
    title: '贯穿光束', maxLevel: 3,
    effect: level => (level === 1 ? '定时轰穿一整排敌人' : '多轰出一道光束，伤害更高')
  },
  'equip-turret': {
    title: '全息炮台', maxLevel: 3,
    effect: level => (level === 1 ? '定时在身边放下炮台' : '多放一座炮台，伤害更高')
  }
};

export interface UpgradeOption {
  id: UpgradeId;
  title: string;
  effect: string;
  /** 选择后达到的等级。 */
  level: number;
}

export interface ItemSlot {
  id: ItemId;
  level: number;
  cooldown: number;
  maxCooldown: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number;
  hp: number;
  maxHp: number;
  invulnTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashMaxCooldown: number;
  dashDirX: number;
  dashDirY: number;
  fireCooldown: number;
  moveSpeed: number;
  fireInterval: number;
  bulletDamage: number;
  multishot: number;
  pierce: number;
  itemCdMult: number;
}

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  angle: number;
  hitFlash: number;
  state: 'move' | 'windup' | 'attack';
  stateTimer: number;
  attackAngle: number;
  shootTimer: number;
  stun: number;
}

export interface BossState {
  body: EnemyEntity;
  type: number;
  /** 第几个 Boss，从 1 开始，招式密度随它递增。 */
  tier: number;
  name: string;
  phase: 'rest' | 'windup' | 'act';
  pattern: BossPattern;
  /** 当前阶段剩余时间与总时长，预警用它们算进度。 */
  timer: number;
  duration: number;
  angle: number;
  shotTimer: number;
  shots: number;
  step: number;
  enraged: boolean;
}

export interface BulletEntity {
  id: number;
  friendly: boolean;
  tone: Tone;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  pierceLeft: number;
  hitIds: Set<number>;
}

/** 出生预警：圈收拢完才真正出现敌人。 */
export interface SpawnPortal {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  timer: number;
  duration: number;
}

/** 落点预警填满后只伤害一次。久留原地触发的干扰区会持续到玩家离开。 */
export interface DangerZone {
  x: number;
  y: number;
  radius: number;
  timer: number;
  duration: number;
}

export interface SlowField { x: number; y: number; radius: number; life: number; maxLife: number }
export interface Turret { x: number; y: number; angle: number; life: number; maxLife: number; shootTimer: number; level: number }
export interface BeamEffect { x: number; y: number; angle: number; length: number; width: number; life: number; maxLife: number }
export interface Shockwave { x: number; y: number; radius: number; maxRadius: number; life: number; maxLife: number; tone: Tone }
export interface Afterimage { x: number; y: number; angle: number; life: number; maxLife: number }
export interface Pickup { kind: 'heal' | 'shard'; x: number; y: number; vx: number; vy: number; life: number; phase: number }
export interface Particle { x: number; y: number; vx: number; vy: number; size: number; life: number; maxLife: number; tone: Tone }
export interface FloatingText { x: number; y: number; text: string; size: number; life: number; maxLife: number; tone: Tone }

export interface ArenaInput {
  moveX: number;
  moveY: number;
}

export interface ArenaCallbacks {
  onShoot?: () => void;
  onHit?: () => void;
  onKill?: (combo: number) => void;
  onDash?: () => void;
  onDashHit?: () => void;
  onPulse?: (reflected: number) => void;
  onSlowField?: () => void;
  onBeam?: () => void;
  onTurret?: () => void;
  onShard?: () => void;
  onHeal?: () => void;
  onOverdrive?: () => void;
  onBlast?: () => void;
  onHurt?: () => void;
  onBoss?: (defeated: boolean) => void;
  onWaveClear?: (wave: number, stars: number) => void;
  /** 收尾结束，进入选卡或结算。 */
  onWaveEnd?: () => void;
  onGameOver?: (score: number, wave: number, kills: number) => void;
}

export interface ArenaSnapshot {
  phase: GamePhase;
  score: number;
  wave: number;
  /** 本关已受伤次数。 */
  hits: number;
  /** 本关得星，通关前为 0。 */
  stars: number;
  /** 本关进度 0~1，Boss 关按血量算。 */
  progress: number;
  kills: number;
  streak: number;
  combo: number;
  /** 连击剩余时间 0~1。 */
  comboRatio: number;
  maxStreak: number;
  hp: number;
  maxHp: number;
  dashRatio: number;
  overdrive: number;
  overdriveOn: boolean;
  boss: { name: string; ratio: number; enraged: boolean } | null;
  items: Array<{ id: ItemId; level: number; ratio: number }>;
  choices: UpgradeOption[];
  /** 清场收尾中，HUD 用来提示本关结束。 */
  clearing: boolean;
  interference: 'warning' | 'active' | null;
}

export interface Checkpoint {
  /** 已解锁的最高关卡。 */
  bestWave: number;
  upgrades: string[];
}

/**
 * 存档只会前进：解锁更远的关卡，或同一关多补了升级才覆盖，规则与 mergeProgress 一致。
 * 重玩旧关时因此不会碰到原来的存档。
 */
export function saveCheckpoint<T extends Checkpoint>(record: T, wave: number, upgrades: readonly string[]): T {
  const further = wave > record.bestWave || (wave === record.bestWave && upgrades.length > record.upgrades.length);
  return further ? { ...record, bestWave: wave, upgrades: [...upgrades] } : record;
}

/** 三星最多受伤几次，两星最多几次，通关即一星。 */
export const STAR_HITS = [1, 3] as const;
export const starsForHits = (hits: number) => (hits <= STAR_HITS[0] ? 3 : hits <= STAR_HITS[1] ? 2 : 1);

const CHAPTER_NAMES = ['霓虹街区', '极光高塔', '零号工厂', '深空码头', '数据深渊', '天穹之城'];

/** 章节从 0 开始；命名章节之后是无尽模式。 */
export const chapterOf = (wave: number) => Math.floor((Math.max(1, wave) - 1) / BOSS_EVERY);
export const chapterName = (chapter: number) => CHAPTER_NAMES[chapter] ?? `无尽 ${chapter - CHAPTER_NAMES.length + 1}`;
/** 命名章节全部展示，之后解锁到哪章就展示到哪章。 */
export const chapterCount = (unlocked: number) => Math.max(CHAPTER_NAMES.length, chapterOf(unlocked) + 1);

export const isBossWave = (wave: number) => wave % BOSS_EVERY === 0;

const BOSSES: ReadonlyArray<{ name: string; radius: number; patterns: BossPattern[] }> = [
  { name: '脉冲核心', radius: 46, patterns: ['fan', 'ring', 'slam'] },
  { name: '极光猎手', radius: 42, patterns: ['charge', 'spiral', 'fan'] },
  { name: '零号母体', radius: 52, patterns: ['spiral', 'slam', 'charge', 'summon', 'ring'] }
];

export const bossName = (wave: number) => BOSSES[(wave / BOSS_EVERY - 1) % BOSSES.length | 0].name;

const ENEMY_STATS: Record<Exclude<EnemyKind, 'boss'>, { radius: number; hp: number; score: number; shards: number }> = {
  chaser: { radius: 15, hp: 28, score: 25, shards: 1 },
  sniper: { radius: 16, hp: 34, score: 40, shards: 2 },
  charger: { radius: 19, hp: 62, score: 50, shards: 2 },
  spinner: { radius: 21, hp: 78, score: 60, shards: 3 },
  splitter: { radius: 20, hp: 62, score: 40, shards: 1 },
  mini: { radius: 11, hp: 20, score: 15, shards: 1 }
};

/** 弹幕形状由引擎和预警线共用，画出来的线就是子弹会走的路。 */
export const ringCount = (boss: BossState) => (boss.enraged ? 10 : 8) + (boss.tier > 1 ? 2 : 0);
export const fanAngles = (boss: BossState) => (boss.enraged ? [-0.38, 0, 0.38] : [-0.3, 0, 0.3]);
export const SPIRAL_ARMS = 2;
export const AIM_LOCK_TIME = 0.36;

const attackSpacing = (wave: number) => Math.max(0.42, 0.7 - (wave - 1) * 0.014);
const BOSS_UNIT_CAP = 4;
const HOLD_RADIUS = 72;
const HOLD_DELAY = 2.4;
const HOLD_WARNING = 1.1;

const BASE_DAMAGE = 22;
/** 第 28 次强化后其他升级都已满级，只剩伤害可选，血量从这里改按比例增长。 */
const LATE = 28;

/** 不靠选卡也会随关卡提升的基础火力，保证任何搭配都打得动。 */
export const firepower = (wave: number) => 1 + (wave - 1) * 0.06;
const toughness = (wave: number) => {
  const n = wave - 1, early = Math.min(n, LATE);
  return (1 + early * 0.09 + early * early * 0.013) * Math.pow(1.24, n - early);
};
/** 技能每升一级，单次伤害也提高四分之一。 */
const skillPower = (level: number) => 1 + (level - 1) * 0.25;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

function rayDistance(px: number, py: number, x: number, y: number, angle: number, length: number) {
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const t = clamp((px - x) * cos + (py - y) * sin, 0, length);
  return Math.hypot(px - x - cos * t, py - y - sin * t);
}

export class ArenaEngine {
  readonly arenaSize = ARENA_SIZE;
  phase: GamePhase = 'idle';
  time = 0;
  score = 0;
  wave = 1;
  kills = 0;
  streak = 0;
  maxStreak = 0;
  combo = 1;
  comboTimer = 0;
  hitstopTimer = 0;
  slowmoTimer = 0;
  shakeAmount = 0;
  hurtFlash = 0;

  camX = ARENA_SIZE / 2;
  camY = ARENA_SIZE / 2;
  viewW = 800;
  viewH = 500;
  /** 镜头可越过场地边缘的距离，给 HUD 和冲刺按钮留位置，角色走到墙角也不会被按钮盖住。 */
  private inset = { top: 60, bottom: 60, side: 30 };

  waveSpawned = 0;
  waveQuota = 12;
  waveKills = 0;
  hits = 0;
  stars = 0;
  spawnTimer = 0;
  private attackDelay = 0;
  private holdX = 0;
  private holdY = 0;
  private holdTime = 0;
  private holdZone: DangerZone | null = null;

  private get jammed() {
    return this.holdZone !== null && this.holdZone.timer <= 0;
  }
  /** 清场到弹出升级卡之间的收尾时间，光屑会在这段时间全部飞回来。 */
  clearTimer = 0;

  player: PlayerState;
  items: ItemSlot[];
  /** 本局生效的升级，等级即出现次数。 */
  upgrades: UpgradeId[] = [];
  choices: UpgradeOption[] = [];
  /** 弹出升级卡的时间，用来挡住连点冲刺时的误选。 */
  choicesAt = 0;
  overdriveCharge = 0;
  overdriveTimer = 0;
  boss: BossState | null = null;
  target: EnemyEntity | null = null;

  enemies: EnemyEntity[] = [];
  portals: SpawnPortal[] = [];
  zones: DangerZone[] = [];
  bullets: BulletEntity[] = [];
  slowFields: SlowField[] = [];
  turrets: Turret[] = [];
  beams: BeamEffect[] = [];
  shockwaves: Shockwave[] = [];
  afterimages: Afterimage[] = [];
  pickups: Pickup[] = [];
  particles: Particle[] = [];
  texts: FloatingText[] = [];

  /** 减弱动态效果时减少粒子并取消顿帧。 */
  reducedFx = false;
  /** 测试可替换成固定序列。 */
  random: () => number = Math.random;

  private nextId = 1;
  private dashHits = new Set<number>();
  private dashRefund = 0;
  private dashBuffer = 0;
  /** 上次停在选卡界面就离开的玩家，续玩时先补选，不推进关卡。 */
  private repick = false;
  private callbacks: ArenaCallbacks;

  constructor(callbacks: ArenaCallbacks = {}) {
    this.callbacks = callbacks;
    this.player = this.createPlayer();
    this.items = [this.createItem('pulse')];
  }

  setCallbacks(callbacks: ArenaCallbacks) {
    this.callbacks = callbacks;
  }

  setViewport(w: number, h: number, inset = this.inset) {
    this.viewW = w;
    this.viewH = h;
    this.inset = inset;
    this.moveCamera(1);
  }

  private createPlayer(): PlayerState {
    return {
      x: ARENA_SIZE / 2, y: ARENA_SIZE / 2, vx: 0, vy: 0, aimAngle: -Math.PI / 2,
      hp: 5, maxHp: 5, invulnTimer: 0,
      dashTimer: 0, dashCooldown: 0, dashMaxCooldown: 1.3, dashDirX: 0, dashDirY: -1,
      fireCooldown: 0, moveSpeed: 250, fireInterval: 0.19, bulletDamage: BASE_DAMAGE,
      multishot: 1, pierce: 0, itemCdMult: 1
    };
  }

  private createItem(id: ItemId): ItemSlot {
    return { id, level: 1, cooldown: 0.8, maxCooldown: ITEM_COOLDOWN[id] };
  }

  start(wave = 1, upgrades: readonly string[] = []) {
    this.phase = 'playing';
    this.score = this.kills = this.streak = this.maxStreak = 0;
    this.combo = 1;
    this.comboTimer = this.hitstopTimer = this.slowmoTimer = this.shakeAmount = this.hurtFlash = 0;
    this.overdriveCharge = this.overdriveTimer = this.clearTimer = this.dashBuffer = 0;
    this.player = this.createPlayer();
    this.items = [this.createItem('pulse')];
    this.upgrades = [];
    this.choices = [];
    this.repick = false;
    this.boss = null;
    this.target = null;
    this.enemies = [];
    this.portals = [];
    this.zones = [];
    this.bullets = [];
    this.slowFields = [];
    this.turrets = [];
    this.beams = [];
    this.shockwaves = [];
    this.afterimages = [];
    this.pickups = [];
    this.particles = [];
    this.texts = [];

    for (const id of upgrades) {
      if (Object.hasOwn(UPGRADES, id)) this.applyUpgrade(id as UpgradeId);
    }
    this.moveCamera(1);
    this.beginWave(wave);
    if (this.upgrades.length < wave - 1) {
      this.repick = true;
      this.offerUpgrades();
    }
  }

  togglePause() {
    if (this.phase === 'playing') this.phase = 'paused';
    else if (this.phase === 'paused') this.phase = 'playing';
  }

  toTitle() {
    this.phase = 'idle';
  }

  private beginWave(wave: number) {
    this.wave = wave;
    this.waveSpawned = this.waveKills = this.hits = this.stars = 0;
    this.waveQuota = isBossWave(wave) ? Math.min(20, 4 + wave) : Math.min(160, Math.floor(8 + wave * 3 + wave * wave * 0.25));
    this.spawnTimer = 0.7;
    this.attackDelay = this.holdTime = 0;
    this.holdZone = null;
    this.holdX = this.player.x;
    this.holdY = this.player.y;
    // 每一关都满血开始，难度只看这一关本身
    this.player.hp = this.player.maxHp;
    this.updateDamage();
    if (isBossWave(wave)) {
      const p = this.player;
      const away = p.y > ARENA_SIZE / 2 ? -1 : 1;
      this.portals.push({
        id: this.nextId++, kind: 'boss', x: ARENA_SIZE / 2, y: clamp(p.y + away * 300, 160, ARENA_SIZE - 160),
        timer: 1.9, duration: 1.9
      });
      this.spawnTimer = 6;
      this.callbacks.onBoss?.(false);
    }
  }

  /** 冷却将好时提前按下会缓存一下，手感上不会“吞键”。 */
  triggerDash(dirX: number, dirY: number): boolean {
    if (this.phase !== 'playing') return false;
    const p = this.player;
    if (p.dashTimer > 0) return false;
    const len = Math.hypot(dirX, dirY);
    if (len > 0.15) {
      p.dashDirX = dirX / len;
      p.dashDirY = dirY / len;
    } else {
      // 没有移动方向时往远离目标的一侧躲，而不是撞进敌人堆
      p.dashDirX = -Math.cos(p.aimAngle);
      p.dashDirY = -Math.sin(p.aimAngle);
    }
    if (p.dashCooldown > 0) {
      this.dashBuffer = 0.22;
      return false;
    }
    this.dashBuffer = 0;
    this.dashHits.clear();
    this.dashRefund = 0;
    p.dashTimer = 0.2;
    p.invulnTimer = Math.max(p.invulnTimer, 0.34);
    p.dashCooldown = p.dashMaxCooldown;
    this.burst(p.x, p.y, 10, 'player', 190);
    this.callbacks.onDash?.();
    return true;
  }

  levelOf(id: UpgradeId) {
    let level = 0;
    for (const owned of this.upgrades) if (owned === id) level++;
    return level;
  }

  private updateDamage() {
    this.player.bulletDamage = BASE_DAMAGE * firepower(this.wave) * Math.pow(1.25, this.levelOf('damage-up'));
  }

  private applyUpgrade(id: UpgradeId) {
    const p = this.player;
    this.upgrades.push(id);
    if (id === 'fire-rate') p.fireInterval = Math.max(0.079, p.fireInterval * 0.84);
    else if (id === 'damage-up') this.updateDamage();
    else if (id === 'move-dash') {
      p.moveSpeed = Math.min(340, p.moveSpeed * 1.08);
      p.dashMaxCooldown = Math.max(0.58, p.dashMaxCooldown * 0.82);
    } else if (id === 'item-cd') p.itemCdMult = Math.max(0.51, p.itemCdMult * 0.8);
    else if (id === 'multishot') p.multishot = Math.min(3, p.multishot + 1);
    else if (id === 'pierce') p.pierce = Math.min(2, p.pierce + 1);
    else if (id === 'repair') {
      p.maxHp = Math.min(8, p.maxHp + 1);
      p.hp = Math.min(p.maxHp, p.hp + 1);
    } else {
      const item = id.slice('equip-'.length) as ItemId;
      const owned = this.items.find(slot => slot.id === item);
      if (owned) owned.level = Math.min(3, owned.level + 1);
      else this.items.push(this.createItem(item));
    }
  }

  private offerUpgrades() {
    const p = this.player;
    const pool = (Object.keys(UPGRADES) as UpgradeId[]).filter(id =>
      this.levelOf(id) < UPGRADES[id].maxLevel);
    const picked: UpgradeId[] = [];
    const take = (filter: (id: UpgradeId) => boolean) => {
      const options = pool.filter(id => !picked.includes(id) && filter(id));
      if (options.length) picked.push(options[Math.floor(this.random() * options.length)]);
    };
    // 第一次升级必给一个新技能，残血过关必给修复，其余随机
    if (this.items.length === 1) take(id => id.startsWith('equip-'));
    if (p.hp <= 2) take(id => id === 'repair');
    while (picked.length < 3 && picked.length < pool.length) take(() => true);
    for (let i = picked.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [picked[i], picked[j]] = [picked[j], picked[i]];
    }
    this.choices = picked.map(id => {
      const level = this.levelOf(id) + 1;
      return { id, level, title: UPGRADES[id].title, effect: UPGRADES[id].effect(level) };
    });
    this.choicesAt = this.time;
    this.phase = 'upgrade';
    this.callbacks.onWaveEnd?.();
  }

  selectUpgrade(id: string): boolean {
    const picked = this.phase === 'upgrade' && this.choices.find(option => option.id === id);
    if (!picked) return false;
    this.applyUpgrade(picked.id);
    this.choices = [];
    this.phase = 'playing';
    this.beginWaveAfterPick();
    return true;
  }

  private beginWaveAfterPick() {
    if (this.repick) {
      this.repick = false;
      return;
    }
    this.beginWave(this.wave + 1);
  }

  /** 重玩旧关后接着打下一关，得分和连击保留。 */
  nextWave() {
    if (this.phase !== 'cleared') return;
    this.phase = 'playing';
    this.beginWave(this.wave + 1);
  }

  /** 每关只能领一次强化，重玩已经领过的关卡直接结算。 */
  private endWave() {
    if (this.upgrades.length < this.wave) {
      this.offerUpgrades();
      return;
    }
    this.phase = 'cleared';
    this.callbacks.onWaveEnd?.();
  }

  step(rawDt: number, input: ArenaInput) {
    let left = clamp(rawDt, 0, 0.05);
    // 低帧率时拆成小步，避免高速子弹和冲刺穿过敌人
    while (left > 1e-4) {
      const dt = Math.min(left, 1 / 45);
      this.tick(dt, input);
      left -= dt;
    }
  }

  private tick(realDt: number, input: ArenaInput) {
    if (this.phase === 'paused') return;
    this.time += realDt;
    this.shakeAmount = Math.max(0, this.shakeAmount - realDt * 26);
    this.hurtFlash = Math.max(0, this.hurtFlash - realDt * 2.4);
    if (this.phase !== 'playing') {
      this.updateEffects(realDt);
      return;
    }
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= realDt;
      this.updateEffects(realDt * 0.25);
      return;
    }
    let dt = realDt;
    if (this.slowmoTimer > 0) {
      this.slowmoTimer -= realDt;
      dt *= 0.35;
    }

    this.updatePlayer(dt, input);
    this.updateItems(dt);
    this.updateSpawning(dt);
    this.updateZones(dt);
    this.updatePressure(dt);
    this.updateTurrets(dt);
    this.updateEnemies(dt);
    this.updateBoss(dt);
    this.updateBullets(dt);
    this.updatePickups(dt);
    this.updateEffects(dt);
    this.moveCamera(1 - Math.exp(-9 * dt));
    if (this.phase !== 'playing') return;

    if (this.comboTimer > 0 && this.clearTimer <= 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
        this.streak = 0;
      }
    }

    if (this.clearTimer > 0) {
      this.clearTimer -= dt;
      if (this.clearTimer <= 0) this.endWave();
    } else if (this.waveSpawned >= this.waveQuota && !this.enemies.length && !this.portals.length) {
      this.clearWave();
    }
  }

  private clearWave() {
    this.bullets = this.bullets.filter(b => b.friendly);
    this.zones = [];
    this.holdZone = null;
    this.score += this.wave * 150;
    this.clearTimer = 1.1;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 1.3);
    this.stars = starsForHits(this.hits);
    this.callbacks.onWaveClear?.(this.wave, this.stars);
  }

  private updatePlayer(dt: number, input: ArenaInput) {
    const p = this.player;
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.dashBuffer > 0) {
      this.dashBuffer -= dt;
      if (p.dashCooldown <= 0) this.triggerDash(input.moveX || p.dashDirX, input.moveX || input.moveY ? input.moveY : p.dashDirY);
    }

    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      p.vx = p.dashDirX * 780;
      p.vy = p.dashDirY * 780;
      this.afterimages.push({ x: p.x, y: p.y, angle: p.aimAngle, life: 0.24, maxLife: 0.24 });
      this.dashStrike();
    } else {
      const len = Math.max(1, Math.hypot(input.moveX, input.moveY));
      const smooth = 1 - Math.exp(-18 * dt);
      p.vx += ((input.moveX / len) * p.moveSpeed - p.vx) * smooth;
      p.vy += ((input.moveY / len) * p.moveSpeed - p.vy) * smooth;
    }
    p.x = clamp(p.x + p.vx * dt, PLAYER_RADIUS + 6, ARENA_SIZE - PLAYER_RADIUS - 6);
    p.y = clamp(p.y + p.vy * dt, PLAYER_RADIUS + 6, ARENA_SIZE - PLAYER_RADIUS - 6);

    const target = this.target = this.findNearestEnemy(p.x, p.y, 540);
    if (target) {
      p.aimAngle = this.leadAngle(p.x, p.y, target, 680);
      if (p.fireCooldown <= 0 && !this.jammed) this.fire();
    } else if (Math.hypot(p.vx, p.vy) > 25) {
      p.aimAngle = Math.atan2(p.vy, p.vx);
    }
  }

  /** 按子弹飞行时间预判一点位置，自动开火才打得中横向移动的敌人。 */
  private leadAngle(x: number, y: number, e: EnemyEntity, speed: number) {
    const t = Math.min(0.4, dist(x, y, e.x, e.y) / speed) * 0.8;
    return Math.atan2(e.y + e.vy * t - y, e.x + e.vx * t - x);
  }

  private dashStrike() {
    const p = this.player;
    for (const e of [...this.enemies]) {
      if (this.dashHits.has(e.id) || dist(e.x, e.y, p.x, p.y) > e.radius + PLAYER_RADIUS + 10) continue;
      this.dashHits.add(e.id);
      if (e.kind !== 'boss') {
        const side = Math.sign(p.dashDirX * (e.y - p.y) - p.dashDirY * (e.x - p.x)) || 1;
        e.vx = p.dashDirX * 260 - p.dashDirY * 200 * side;
        e.vy = p.dashDirY * 260 + p.dashDirX * 200 * side;
        e.stun = 0.45;
        e.state = 'move';
        e.stateTimer = Math.max(e.stateTimer, 0.9);
      }
      this.shakeAmount = Math.max(this.shakeAmount, 5);
      this.damageEnemy(e, p.bulletDamage * 4, true);
      this.callbacks.onDashHit?.();
      if (e.hp <= 0) this.refundDash(0.3);
    }
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (b.friendly || dist(b.x, b.y, p.x, p.y) > PLAYER_RADIUS + b.radius + 14) continue;
      this.bullets.splice(i, 1);
      this.score += 20 * this.combo;
      this.burst(b.x, b.y, 4, 'player', 130);
      this.refundDash(0.15);
    }
  }

  private refundDash(amount: number) {
    const p = this.player;
    const gain = Math.min(amount, 0.6 - this.dashRefund);
    if (gain <= 0) return;
    this.dashRefund += gain;
    p.dashCooldown = Math.max(0, p.dashCooldown - gain);
  }

  private shoot(x: number, y: number, angle: number, speed: number, options: Partial<BulletEntity> & { friendly: boolean; tone: Tone }) {
    if (!options.friendly && this.enemyBullets() >= this.bulletCap()) return;
    this.bullets.push({
      id: this.nextId++, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      radius: options.friendly ? 5 : 6, damage: 1, life: options.friendly ? 1 : 5, pierceLeft: 0, hitIds: new Set(),
      ...options
    });
  }

  private enemyBullets() {
    let count = 0;
    for (const b of this.bullets) if (!b.friendly) count++;
    return count;
  }

  private bulletCap() {
    return this.boss ? 32 : Math.min(24, 8 + this.wave);
  }

  /** 狙击、冲锋和旋转兵共用出手间隔，冲锋结束前仍占用名额。 */
  private canAttack() {
    if (this.attackDelay > 0 || this.boss) return false;
    if (!this.jammed && (this.holdZone || this.holdTime >= HOLD_DELAY)) return false;
    const limit = this.wave < 5 ? 1 : this.wave < 16 ? 2 : 3;
    let count = 0;
    for (const e of this.enemies) if (e.state !== 'move') count++;
    return count < limit;
  }

  /** 久留原地才出现定点预警。落点不追人，移动和冲刺都能躲开。 */
  private updatePressure(dt: number) {
    this.attackDelay = Math.max(0, this.attackDelay - dt);
    if (this.clearTimer > 0) return;
    const p = this.player;
    if (dist(p.x, p.y, this.holdX, this.holdY) >= HOLD_RADIUS) {
      this.holdX = p.x;
      this.holdY = p.y;
      this.holdTime = 0;
    }
    this.holdTime += dt;
    if (this.holdTime < HOLD_DELAY || this.zones.length || this.attackDelay > 0) return;
    if (!this.enemies.length && !this.portals.length && this.waveSpawned >= this.waveQuota) return;
    if (this.boss && this.boss.phase !== 'rest') return;
    if (this.enemies.some(e => e.state !== 'move')) return;
    this.holdZone = { x: p.x, y: p.y, radius: HOLD_RADIUS, timer: HOLD_WARNING, duration: HOLD_WARNING };
    this.zones.push(this.holdZone);
    this.holdX = p.x;
    this.holdY = p.y;
    this.attackDelay = HOLD_WARNING + 0.45;
    if (this.boss) {
      // 每个休息阶段最多一次，不能一直推迟 Boss 的下一招。
      this.holdTime = 0;
      this.boss.timer = Math.max(this.boss.timer, this.attackDelay);
    }
  }

  private fire() {
    const p = this.player;
    const over = this.overdriveTimer > 0;
    // 多发时单发降伤，否则散射一项就让火力翻倍，其他升级没有意义
    const damage = p.bulletDamage * [1, 0.75, 0.62][p.multishot - 1];
    for (let i = 0; i < p.multishot; i++) {
      const angle = p.aimAngle + (i - (p.multishot - 1) / 2) * 0.13;
      this.shoot(p.x + Math.cos(angle) * 22, p.y + Math.sin(angle) * 22, angle, 680, {
        friendly: true, tone: over ? 'beam' : 'player', damage, pierceLeft: p.pierce + (over ? 1 : 0)
      });
    }
    p.fireCooldown = p.fireInterval * (over ? 0.55 : 1);
    this.callbacks.onShoot?.();
  }

  // ---- 自动技能 ----

  private updateItems(dt: number) {
    if (this.clearTimer > 0) return;
    for (const slot of this.items) {
      slot.cooldown = Math.max(0, slot.cooldown - dt);
      if (slot.cooldown > 0 || this.jammed || !this.useItem(slot)) continue;
      slot.maxCooldown = ITEM_COOLDOWN[slot.id] * this.player.itemCdMult;
      slot.cooldown = slot.maxCooldown;
    }
  }

  private countNear(radius: number) {
    const p = this.player;
    let enemies = 0, bullets = 0;
    for (const e of this.enemies) if (dist(e.x, e.y, p.x, p.y) < radius + e.radius) enemies++;
    for (const b of this.bullets) if (!b.friendly && dist(b.x, b.y, p.x, p.y) < radius) bullets++;
    return { enemies, bullets };
  }

  /** 只在真正有用的时候放，返回是否已释放。 */
  private useItem(slot: ItemSlot): boolean {
    const p = this.player;
    if (slot.id === 'pulse') {
      const near = this.countNear(82);
      if (near.enemies < 1 && near.bullets < 2) return false;
      this.firePulse();
    } else if (slot.id === 'slow') {
      const near = this.countNear(210);
      if (near.enemies + near.bullets * 0.5 < 4) return false;
      const life = 2.5 + slot.level * 0.6;
      this.slowFields.push({ x: p.x, y: p.y, radius: 180 + slot.level * 30, life, maxLife: life });
      this.wavefront(p.x, p.y, 180 + slot.level * 30, 0.4, 'slow');
      this.callbacks.onSlowField?.();
    } else if (slot.id === 'beam') {
      return this.fireBeams(slot.level);
    } else {
      if (!this.findNearestEnemy(p.x, p.y, 420)) return false;
      for (let i = 0; i < slot.level; i++) {
        const a = p.aimAngle + Math.PI + (i - (slot.level - 1) / 2) * 1.3;
        const x = clamp(p.x + Math.cos(a) * 46, 30, ARENA_SIZE - 30), y = clamp(p.y + Math.sin(a) * 46, 30, ARENA_SIZE - 30);
        this.turrets.push({ x, y, angle: p.aimAngle, life: 7, maxLife: 7, shootTimer: 0.2 + i * 0.1, level: slot.level });
        this.burst(x, y, 6, 'beam', 120);
      }
      this.callbacks.onTurret?.();
    }
    return true;
  }

  private firePulse() {
    const p = this.player, radius = 144;
    this.wavefront(p.x, p.y, radius, 0.36, 'player');
    let reflected = 0;
    for (const b of this.bullets) {
      if (b.friendly || dist(b.x, b.y, p.x, p.y) > radius) continue;
      const target = this.findNearestEnemy(b.x, b.y, 640);
      const angle = target ? Math.atan2(target.y - b.y, target.x - b.x) : Math.atan2(b.y - p.y, b.x - p.x);
      b.friendly = true;
      b.tone = 'beam';
      b.damage = p.bulletDamage * 2.5;
      b.pierceLeft = 1;
      b.life = 1.6;
      b.vx = Math.cos(angle) * 640;
      b.vy = Math.sin(angle) * 640;
      reflected++;
    }
    for (const e of [...this.enemies]) {
      const d = dist(e.x, e.y, p.x, p.y);
      if (d > radius + e.radius) continue;
      if (e.kind !== 'boss') {
        const force = 230 + (1 - d / (radius + e.radius)) * 330;
        e.vx = ((e.x - p.x) / (d || 1)) * force;
        e.vy = ((e.y - p.y) / (d || 1)) * force;
        e.stun = 0.24;
      }
      this.damageEnemy(e, p.bulletDamage * 1.5, true);
    }
    this.score += reflected * 20 * this.combo;
    this.shakeAmount = Math.max(this.shakeAmount, 5);
    this.callbacks.onPulse?.(reflected);
  }

  private fireBeams(count: number): boolean {
    const p = this.player, length = 640, width = 40;
    const angles: number[] = [];
    for (let i = 0; i < count; i++) {
      let best = 0, bestAngle = 0;
      for (const e of this.enemies) {
        if (dist(e.x, e.y, p.x, p.y) > 520) continue;
        const angle = Math.atan2(e.y - p.y, e.x - p.x);
        if (angles.some(a => Math.abs(Math.atan2(Math.sin(a - angle), Math.cos(a - angle))) < 0.2)) continue;
        let hits = 0;
        for (const o of this.enemies) {
          if (rayDistance(o.x, o.y, p.x, p.y, angle, length) < width * 0.5 + o.radius) hits += o.kind === 'boss' ? 4 : 1;
        }
        if (hits > best) [best, bestAngle] = [hits, angle];
      }
      if (!best) break;
      angles.push(bestAngle);
    }
    if (!angles.length) return false;
    for (const angle of angles) {
      this.beams.push({ x: p.x, y: p.y, angle, length, width, life: 0.4, maxLife: 0.4 });
      for (const e of [...this.enemies]) {
        if (rayDistance(e.x, e.y, p.x, p.y, angle, length) < width * 0.5 + e.radius) this.damageEnemy(e, p.bulletDamage * 6 * skillPower(count), true);
      }
    }
    this.shakeAmount = Math.max(this.shakeAmount, 6);
    this.callbacks.onBeam?.();
    return true;
  }

  private updateTurrets(dt: number) {
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.turrets.splice(i, 1);
        continue;
      }
      t.shootTimer -= dt;
      const target = this.findNearestEnemy(t.x, t.y, 420);
      if (!target) continue;
      t.angle = this.leadAngle(t.x, t.y, target, 620);
      if (t.shootTimer > 0 || this.jammed) continue;
      t.shootTimer = 0.34 - t.level * 0.04;
      this.shoot(t.x + Math.cos(t.angle) * 16, t.y + Math.sin(t.angle) * 16, t.angle, 620, {
        friendly: true, tone: 'beam', radius: 4.5, damage: this.player.bulletDamage * 0.7 * skillPower(t.level)
      });
    }
  }

  // ---- 出生 ----

  private updateSpawning(dt: number) {
    for (let i = this.portals.length - 1; i >= 0; i--) {
      const portal = this.portals[i];
      portal.timer -= dt;
      if (portal.timer > 0) continue;
      this.portals.splice(i, 1);
      if (portal.kind === 'boss') this.spawnBoss(portal);
      else this.spawnEnemy(portal.kind, portal.x, portal.y);
    }
    if (this.waveSpawned >= this.waveQuota || this.clearTimer > 0) return;
    this.spawnTimer -= dt;
    // 场上清空就立刻补下一批，不让玩家干等
    if (!this.enemies.length && !this.portals.length) this.spawnTimer = Math.min(this.spawnTimer, 0.25);
    if (this.spawnTimer > 0) return;
    const bossWave = isBossWave(this.wave);
    // 分裂兵死亡后会变成两只小怪，生成时就为它们预留位置。
    const cap = bossWave ? BOSS_UNIT_CAP : Math.min(20, 4 + Math.floor(this.wave * 0.8));
    let free = cap - this.enemies.length - this.portals.length;
    for (const e of this.enemies) if (e.kind === 'splitter') free--;
    for (const portal of this.portals) if (portal.kind === 'splitter') free--;
    if (free <= 0) {
      this.spawnTimer = 0.25;
      return;
    }
    const batch = bossWave || this.wave === 1 ? 1 : this.wave < 8 ? 2 : this.wave < 18 ? 3 : 4;
    const group = Math.min(batch, this.waveQuota - this.waveSpawned);
    const heading = this.random() * Math.PI * 2;
    for (let i = 0; i < group && free > 0; i++) {
      // Boss 战只补追击兵，场上只需要读一种远程预警。
      let kind: EnemyKind = bossWave ? 'chaser' : this.rollKind();
      if (kind === 'splitter' && free < 2) kind = 'chaser';
      this.openPortal(kind, heading + i * 0.45);
      free -= kind === 'splitter' ? 2 : 1;
      this.waveSpawned++;
    }
    this.spawnTimer = bossWave ? 3.5 : Math.max(0.46, 1.55 - this.wave * 0.063) * (0.9 + this.random() * 0.2);
  }

  private rollKind(): EnemyKind {
    const r = this.random(), w = this.wave;
    // 每隔一两关只引入一种新敌人，玩家有时间认识它
    if (w >= 6 && r < 0.14) return 'splitter';
    if (w >= 4 && r < 0.3) return 'spinner';
    if (w >= 3 && r < 0.5) return 'charger';
    if (w >= 2 && r < 0.68) return 'sniper';
    return 'chaser';
  }

  private openPortal(kind: EnemyKind, heading: number) {
    const p = this.player;
    let x = p.x, y = p.y;
    for (let i = 0; i < 14; i++) {
      const angle = heading + i * 0.7;
      const d = 250 + this.random() * 170;
      x = clamp(p.x + Math.cos(angle) * d, 44, ARENA_SIZE - 44);
      y = clamp(p.y + Math.sin(angle) * d, 44, ARENA_SIZE - 44);
      if (dist(x, y, p.x, p.y) >= 220) break;
    }
    this.portals.push({ id: this.nextId++, kind, x, y, timer: 0.85, duration: 0.85 });
  }

  private spawnEnemy(kind: EnemyKind, x: number, y: number, vx = 0, vy = 0) {
    const stats = ENEMY_STATS[kind as Exclude<EnemyKind, 'boss'>];
    const hp = stats.hp * toughness(this.wave);
    this.enemies.push({
      id: this.nextId++, kind, x, y, vx, vy, radius: stats.radius, hp, maxHp: hp,
      angle: Math.atan2(this.player.y - y, this.player.x - x), hitFlash: 0, state: 'move',
      stateTimer: 0.7 + this.random() * 0.6, attackAngle: 0, shootTimer: 1 + this.random() * 0.8, stun: 0
    });
    this.burst(x, y, 6, kind === 'mini' ? 'splitter' : kind as Tone, 130);
  }

  private spawnBoss(portal: SpawnPortal) {
    const tier = this.wave / BOSS_EVERY, type = (tier - 1) % BOSSES.length;
    // 技能和射速也在成长，Boss 要比小怪多涨一截，才撑得住几轮招式
    const hp = 3800 * toughness(this.wave) * (1 + (tier - 1) * 0.4);
    const body: EnemyEntity = {
      id: this.nextId++, kind: 'boss', x: portal.x, y: portal.y, vx: 0, vy: 0, radius: BOSSES[type].radius, hp, maxHp: hp,
      angle: 0, hitFlash: 0, state: 'move', stateTimer: 0, attackAngle: 0, shootTimer: 0, stun: 0
    };
    this.enemies.push(body);
    this.boss = {
      body, type, tier, name: BOSSES[type].name, phase: 'rest', pattern: BOSSES[type].patterns[0],
      timer: 1.2, duration: 1.2, angle: 0, shotTimer: 0, shots: 0, step: 0, enraged: false
    };
    this.wavefront(portal.x, portal.y, 260, 0.6, 'boss');
    this.shakeAmount = 9;
  }

  // ---- 敌人 ----

  private slowAt(x: number, y: number) {
    for (const f of this.slowFields) if (dist(x, y, f.x, f.y) <= f.radius) return 0.55;
    return 1;
  }

  private steer(e: EnemyEntity, vx: number, vy: number, rate: number) {
    e.vx += (vx - e.vx) * Math.min(1, rate);
    e.vy += (vy - e.vy) * Math.min(1, rate);
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e) continue;
      const edt = dt * (e.kind === 'boss' ? 1 : this.slowAt(e.x, e.y));
      e.hitFlash = Math.max(0, e.hitFlash - dt * 7);
      if (e.stun > 0) {
        e.stun -= dt;
        this.steer(e, 0, 0, edt * 5);
      } else if (e.kind !== 'boss') {
        this.think(e, edt);
      }

      for (let j = i - 1; j >= 0; j--) {
        const o = this.enemies[j];
        const sx = e.x - o.x, sy = e.y - o.y, sd = Math.hypot(sx, sy), min = e.radius + o.radius + 4;
        if (sd < 0.01 || sd >= min) continue;
        const push = ((min - sd) / min) * 150 * edt;
        // Boss 不会被小怪推走
        const heavyE = e.kind === 'boss' ? 0 : o.kind === 'boss' ? 2 : 1;
        const heavyO = o.kind === 'boss' ? 0 : e.kind === 'boss' ? 2 : 1;
        e.x += (sx / sd) * push * heavyE;
        e.y += (sy / sd) * push * heavyE;
        o.x -= (sx / sd) * push * heavyO;
        o.y -= (sy / sd) * push * heavyO;
      }

      e.x += e.vx * edt;
      e.y += e.vy * edt;
      const min = e.radius + 6, max = ARENA_SIZE - e.radius - 6;
      if (e.x < min || e.x > max || e.y < min || e.y > max) {
        e.x = clamp(e.x, min, max);
        e.y = clamp(e.y, min, max);
        if (e.kind === 'charger' && e.state === 'attack') {
          e.state = 'move';
          e.stateTimer = 1;
          e.stun = 1.2;
          e.vx = e.vy = 0;
          this.shakeAmount = Math.max(this.shakeAmount, 4);
          this.burst(e.x, e.y, 10, 'charger', 160);
        }
      }
      if (e.stun <= 0 && dist(e.x, e.y, p.x, p.y) < e.radius + PLAYER_RADIUS - 3) this.hurtPlayer(e.x, e.y);
    }
  }

  private think(e: EnemyEntity, edt: number) {
    const p = this.player;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const toPlayer = Math.atan2(dy, dx);
    if (e.kind === 'chaser' || e.kind === 'splitter' || e.kind === 'mini') {
      const base = e.kind === 'chaser' ? 135 : e.kind === 'mini' ? 165 : 92;
      const speed = base + Math.min(85, this.wave * 5);
      // 后期多放一只近战兵进来，仍让其余敌人留在外围。
      if (d < 200) {
        let ahead = 0;
        for (const other of this.enemies) {
          if (other !== e && dist(other.x, other.y, p.x, p.y) < d) ahead++;
        }
        if (ahead >= (this.wave >= 18 ? 3 : 2)) {
          const approach = clamp((d - 160) * 4, -speed, speed);
          const side = e.id % 2 ? 64 : -64;
          e.angle = toPlayer;
          this.steer(e, (dx * approach - dy * side) / d, (dy * approach + dx * side) / d, edt * 7);
          return;
        }
      }
      // 追踪者各自偏一点角度包抄，不会叠成一条直线
      const bend = d > 90 ? Math.sin(this.time * 1.4 + e.id * 2.1) * 0.5 : 0;
      e.angle = toPlayer;
      this.steer(e, Math.cos(toPlayer + bend) * speed, Math.sin(toPlayer + bend) * speed, edt * 6);
      return;
    }
    if (e.kind === 'spinner') {
      e.angle += edt * 1.9;
      const approach = clamp(d - 210, -85, 62);
      this.steer(e, (dx / d) * approach, (dy / d) * approach, edt * 3);
      e.shootTimer -= edt;
      if (e.shootTimer > 0) return;
      const count = this.wave < 9 ? 4 : this.wave < 18 ? 5 : 6;
      // 弹幕已经够密就晚点再放，整圈一起出，不会缺一块
      if (d > 420 || !this.canAttack() || this.enemyBullets() + count > this.bulletCap()) {
        e.shootTimer = 0.4;
        return;
      }
      this.attackDelay = attackSpacing(this.wave);
      e.shootTimer = 2.7;
      for (let k = 0; k < count; k++) {
        const a = toPlayer + (k * Math.PI * 2) / count;
        this.shoot(e.x + Math.cos(a) * 24, e.y + Math.sin(a) * 24, a, Math.min(200, 160 + this.wave * 3), { friendly: false, tone: 'danger', life: 3 });
      }
      return;
    }

    e.stateTimer -= edt;
    if (e.state === 'attack') {
      if (e.stateTimer <= 0) {
        e.state = 'move';
        e.stateTimer = 1.4;
      }
      return;
    }
    if (e.state === 'windup') {
      this.steer(e, 0, 0, edt * 5);
      // 提前锁定方向，此时预警线变实，横移就能躲开
      if (e.stateTimer > AIM_LOCK_TIME) e.attackAngle = toPlayer;
      e.angle = e.attackAngle;
      if (e.stateTimer > 0) return;
      if (e.kind === 'sniper') {
        this.shoot(e.x + Math.cos(e.angle) * 22, e.y + Math.sin(e.angle) * 22, e.angle, Math.min(560, 430 + this.wave * 8), { friendly: false, tone: 'danger', life: 2.2 });
        e.state = 'move';
        e.stateTimer = Math.max(1.6, 2.5 - this.wave * 0.05) + this.random() * 0.7;
      } else {
        e.state = 'attack';
        e.stateTimer = 0.56;
        const speed = Math.min(560, 450 + this.wave * 7);
        e.vx = Math.cos(e.angle) * speed;
        e.vy = Math.sin(e.angle) * speed;
      }
      return;
    }
    e.angle = toPlayer;
    if (e.kind === 'sniper') {
      const dir = d < 260 ? -1 : d > 340 ? 1 : 0;
      this.steer(e, (dx / d) * 115 * dir, (dy / d) * 115 * dir, edt * 5);
    } else {
      const approach = clamp((d - 185) * 3, -112, 112);
      this.steer(e, (dx / d) * approach, (dy / d) * approach, edt * 5);
    }
    if (e.stateTimer <= 0 && d < (e.kind === 'sniper' ? 460 : 300) && this.canAttack()) {
      this.attackDelay = attackSpacing(this.wave);
      e.state = 'windup';
      e.stateTimer = e.kind === 'sniper' ? 0.95 : 0.7;
      e.attackAngle = toPlayer;
    }
  }

  // ---- Boss ----

  private updateBoss(dt: number) {
    const boss = this.boss;
    if (!boss) return;
    const b = boss.body, p = this.player;
    const toPlayer = Math.atan2(p.y - b.y, p.x - b.x), d = dist(p.x, p.y, b.x, b.y);
    b.angle += dt * (boss.enraged ? 1.6 : 0.8);
    if (!boss.enraged && b.hp < b.maxHp * 0.4) {
      boss.enraged = true;
      this.wavefront(b.x, b.y, 220, 0.5, 'boss');
      this.shakeAmount = Math.max(this.shakeAmount, 7);
    }
    boss.timer -= dt;

    if (boss.phase === 'rest') {
      const speed = d > 260 ? 78 : d < 170 ? -50 : 0;
      this.steer(b, Math.cos(toPlayer) * speed + Math.cos(toPlayer + 1.57) * 36, Math.sin(toPlayer) * speed + Math.sin(toPlayer + 1.57) * 36, dt * 3);
      if (boss.timer > 0) return;
      const patterns = BOSSES[boss.type].patterns;
      boss.pattern = patterns[boss.step++ % patterns.length];
      boss.phase = 'windup';
      boss.duration = boss.timer = { fan: 0.8, ring: 0.95, slam: 0.5, spiral: 0.95, charge: boss.tier > 2 ? 0.9 : 1.1, summon: 0.6 }[boss.pattern];
      boss.angle = boss.pattern === 'ring' || boss.pattern === 'spiral' ? this.random() * Math.PI * 2 : toPlayer;
      return;
    }
    if (boss.phase === 'windup') {
      this.steer(b, 0, 0, dt * 6);
      // 前两个 Boss 更早锁定方向，看清预警线再横移也来得及
      if ((boss.pattern === 'fan' || boss.pattern === 'charge') && boss.timer > (boss.tier > 2 ? 0.28 : 0.5)) boss.angle = toPlayer;
      if (boss.timer > 0) return;
      boss.phase = 'act';
      boss.shotTimer = 0;
      boss.shots = 0;
      boss.duration = boss.timer = { fan: 1.1, ring: 0.6, slam: 1.7, spiral: 2.3, charge: 0.72, summon: 0.1 }[boss.pattern];
      if (boss.pattern === 'charge') {
        const speed = Math.min(600, 480 + boss.tier * 30);
        b.vx = Math.cos(boss.angle) * speed;
        b.vy = Math.sin(boss.angle) * speed;
        this.shakeAmount = Math.max(this.shakeAmount, 5);
      }
      return;
    }

    boss.shotTimer -= dt;
    const fire = (angle: number, speed: number) =>
      this.shoot(b.x + Math.cos(angle) * b.radius, b.y + Math.sin(angle) * b.radius, angle, speed, { friendly: false, tone: 'danger', radius: 7, life: 2.8 });
    if (boss.shotTimer <= 0) {
      if (boss.pattern === 'fan' && boss.shots < (boss.enraged || boss.tier > 1 ? 2 : 1)) {
        // 隔发错开半格，站定不动躲不掉全部，但缝隙始终够一个身位
        for (const a of fanAngles(boss)) fire(boss.angle + a + (boss.shots % 2 ? 0.13 : 0), 270);
        boss.shotTimer = 0.38;
      } else if (boss.pattern === 'ring' && !boss.shots) {
        const count = ringCount(boss);
        for (let k = 0; k < count; k++) fire(boss.angle + (k * Math.PI * 2) / count, 175);
        boss.shotTimer = 0.45;
      } else if (boss.pattern === 'spiral') {
        const arms = SPIRAL_ARMS;
        for (let k = 0; k < arms; k++) fire(boss.angle + boss.shots * 0.27 + (k * Math.PI * 2) / arms, 165);
        boss.shotTimer = boss.enraged ? 0.2 : 0.27;
      } else if (boss.pattern === 'slam' && boss.shots < (boss.enraged ? 3 : 2)) {
        const lead = boss.shots % 2 ? 0.45 : 0;
        this.zones.push({
          x: clamp(p.x + p.vx * lead, 40, ARENA_SIZE - 40), y: clamp(p.y + p.vy * lead, 40, ARENA_SIZE - 40),
          radius: 84, timer: 0.95, duration: 0.95
        });
        boss.shotTimer = 0.8;
      } else if (boss.pattern === 'summon' && !boss.shots) {
        const free = BOSS_UNIT_CAP - this.enemies.length - this.portals.length;
        for (let k = 0; k < free; k++) this.openPortal('chaser', toPlayer + k * 0.6);
        boss.shotTimer = 9;
      }
      boss.shots++;
    }
    if (boss.pattern !== 'charge') this.steer(b, 0, 0, dt * 4);
    if (boss.timer > 0) return;
    if (boss.pattern === 'charge') this.shakeAmount = Math.max(this.shakeAmount, 4);
    boss.phase = 'rest';
    boss.duration = boss.timer = (boss.enraged ? 0.55 : 1) + Math.max(0, 0.75 - boss.tier * 0.15);
  }

  private insideZone(z: DangerZone) {
    return dist(z.x, z.y, this.player.x, this.player.y) < z.radius + PLAYER_RADIUS * 0.4;
  }

  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      const active = z.timer <= 0;
      z.timer = Math.max(0, z.timer - dt);
      if (z.timer > 0) continue;
      const inside = this.insideZone(z);
      // 固定在原地，既不追踪玩家，也不反复爆炸。离开后自动武器立即恢复。
      if (z !== this.holdZone || !inside || this.player.dashTimer > 0) {
        this.zones.splice(i, 1);
        if (z === this.holdZone) {
          this.holdZone = null;
          this.holdTime = 0;
        }
      }
      if (active) continue;
      this.wavefront(z.x, z.y, z.radius, 0.3, 'danger');
      this.burst(z.x, z.y, 14, 'danger', 240);
      this.shakeAmount = Math.max(this.shakeAmount, 4);
      this.callbacks.onBlast?.();
      if (inside) this.hurtPlayer(z.x, z.y);
    }
  }

  // ---- 命中 ----

  private updateBullets(dt: number) {
    const p = this.player;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!b) continue;
      const bdt = dt * (b.friendly ? 1 : this.slowAt(b.x, b.y));
      b.x += b.vx * bdt;
      b.y += b.vy * bdt;
      b.life -= bdt;
      if (b.life <= 0 || b.x < 4 || b.x > ARENA_SIZE - 4 || b.y < 4 || b.y > ARENA_SIZE - 4) {
        if (b.life > 0) this.burst(b.x, b.y, 2, b.tone, 80);
        this.bullets.splice(i, 1);
        continue;
      }
      if (!b.friendly) {
        // 判定圈比画面略小，擦身而过不算中
        if (dist(b.x, b.y, p.x, p.y) < PLAYER_RADIUS + b.radius - 5 && p.dashTimer <= 0) {
          this.bullets.splice(i, 1);
          this.hurtPlayer(b.x, b.y);
        }
        continue;
      }
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (!e || b.hitIds.has(e.id) || dist(b.x, b.y, e.x, e.y) > b.radius + e.radius + 2) continue;
        b.hitIds.add(e.id);
        this.burst(b.x, b.y, 2, b.tone, 150);
        const spent = b.pierceLeft-- <= 0;
        if (spent) this.bullets.splice(i, 1);
        this.damageEnemy(e, b.damage, false);
        if (spent) break;
      }
    }
  }

  private damageEnemy(e: EnemyEntity, amount: number, heavy: boolean) {
    if (e.hp <= 0) return;
    e.hp -= amount;
    e.hitFlash = 1;
    if (heavy) this.burst(e.x, e.y, 5, 'white', 170);
    if (e.hp > 0) {
      this.callbacks.onHit?.();
      return;
    }
    this.killEnemy(e);
  }

  private killEnemy(e: EnemyEntity) {
    const index = this.enemies.indexOf(e);
    if (index >= 0) this.enemies.splice(index, 1);
    this.kills++;
    // 分裂出的小体不在配额内，不计入关卡进度
    if (e.kind !== 'mini') this.waveKills++;
    this.streak++;
    this.maxStreak = Math.max(this.maxStreak, this.streak);
    // 倍率沿用旧规则（首杀 ×2、封顶 ×12），旧纪录才有可比性
    this.combo = Math.min(12, this.streak + 1);
    this.comboTimer = COMBO_WINDOW;

    if (e.kind === 'boss') {
      this.killBoss(e);
      return;
    }
    const stats = ENEMY_STATS[e.kind];
    const gained = stats.score * this.combo;
    const tone: Tone = e.kind === 'mini' ? 'splitter' : e.kind;
    this.score += gained;
    this.burst(e.x, e.y, 14, tone, 260);
    this.dropShards(e.x, e.y, stats.shards);
    // 按本关人数折算，敌人再多也平均只掉一两颗，站着不动耗不过去
    if (this.player.hp < this.player.maxHp && this.random() < Math.min(0.07, 1.5 / this.waveQuota)) {
      this.pickups.push({ kind: 'heal', x: e.x, y: e.y, vx: 0, vy: 0, life: 12, phase: 0 });
    }
    if (e.kind === 'splitter') {
      for (const side of [-1, 1]) {
        const a = e.angle + side * 1.4;
        this.spawnEnemy('mini', e.x + Math.cos(a) * 14, e.y + Math.sin(a) * 14, Math.cos(a) * 240, Math.sin(a) * 240);
      }
    }
    if (!this.reducedFx) this.hitstopTimer = Math.max(this.hitstopTimer, 0.012);
    this.callbacks.onKill?.(this.combo);
  }

  private killBoss(e: EnemyEntity) {
    const gained = 400 * this.combo;
    this.score += gained;
    this.boss = null;
    this.bullets = this.bullets.filter(b => b.friendly);
    this.zones = [];
    this.holdZone = null;
    this.portals = [];
    this.waveSpawned = this.waveQuota;
    this.say(e.x, e.y - 20, `+${gained}`, 'gold', 26);
    for (let i = 0; i < 3; i++) this.wavefront(e.x, e.y, 150 + i * 110, 0.5 + i * 0.16, i === 1 ? 'gold' : 'boss');
    this.burst(e.x, e.y, 60, 'boss', 460);
    this.burst(e.x, e.y, 30, 'gold', 320);
    this.dropShards(e.x, e.y, 24);
    this.pickups.push({ kind: 'heal', x: e.x, y: e.y, vx: 0, vy: 0, life: 12, phase: 0 });
    this.shakeAmount = 12;
    if (!this.reducedFx) this.slowmoTimer = 0.7;
    // Boss 倒下时小怪一起殉爆，不留收尾清场
    for (const other of [...this.enemies]) {
      const index = this.enemies.indexOf(other);
      if (index >= 0) this.enemies.splice(index, 1);
      this.burst(other.x, other.y, 12, other.kind === 'mini' ? 'splitter' : other.kind, 240);
      this.dropShards(other.x, other.y, 1);
    }
    this.callbacks.onBoss?.(true);
  }

  private hurtPlayer(fromX: number, fromY: number) {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dashTimer > 0 || this.clearTimer > 0 || this.phase !== 'playing') return;
    p.hp--;
    this.hits++;
    p.invulnTimer = 0.95;
    this.combo = 1;
    this.streak = 0;
    this.comboTimer = 0;
    this.shakeAmount = 10;
    this.hurtFlash = 1;
    if (!this.reducedFx) this.hitstopTimer = 0.06;
    const angle = Math.atan2(p.y - fromY, p.x - fromX);
    p.vx = Math.cos(angle) * 280;
    p.vy = Math.sin(angle) * 280;
    this.wavefront(p.x, p.y, 120, 0.3, 'danger');
    this.burst(p.x, p.y, 18, 'danger', 240);
    if (p.hp > 0) {
      this.callbacks.onHurt?.();
      return;
    }
    this.burst(p.x, p.y, 40, 'player', 380);
    this.phase = 'gameover';
    this.callbacks.onGameOver?.(this.score, this.wave, this.kills);
  }

  // ---- 掉落 ----

  private dropShards(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const a = this.random() * Math.PI * 2, speed = 70 + this.random() * (60 + count * 8);
      this.pickups.push({ kind: 'shard', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, life: 10, phase: this.random() * 6 });
    }
  }

  private updatePickups(dt: number) {
    const p = this.player;
    const pullAll = this.clearTimer > 0 || this.overdriveTimer > 0;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.life -= dt;
      item.phase += dt * 4.5;
      const d = dist(item.x, item.y, p.x, p.y) || 1;
      // 过载只吸附光屑，补血需要主动靠近。
      const collectAll = pullAll && item.kind === 'shard';
      const reach = item.kind === 'heal' ? 88 : 150;
      if (collectAll || d < reach) {
        const speed = collectAll ? 900 : 260 + (reach - d) * 3.4;
        const rate = Math.min(1, dt * 9);
        item.vx += (((p.x - item.x) / d) * speed - item.vx) * rate;
        item.vy += (((p.y - item.y) / d) * speed - item.vy) * rate;
      } else {
        const drag = Math.exp(-4 * dt);
        item.vx *= drag;
        item.vy *= drag;
      }
      item.x = clamp(item.x + item.vx * dt, 12, ARENA_SIZE - 12);
      item.y = clamp(item.y + item.vy * dt, 12, ARENA_SIZE - 12);
      if (d < PLAYER_RADIUS + 14) {
        this.pickups.splice(i, 1);
        if (item.kind === 'heal') {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          this.say(p.x, p.y - 55, '+1 生命', 'heal', 14);
          this.burst(p.x, p.y, 10, 'heal', 150);
          this.callbacks.onHeal?.();
        } else {
          this.score += 5;
          this.chargeOverdrive();
          this.callbacks.onShard?.();
        }
      } else if (item.life <= 0) {
        this.pickups.splice(i, 1);
      }
    }
  }

  private chargeOverdrive() {
    if (this.overdriveTimer > 0) return;
    this.overdriveCharge++;
    // 收尾阶段攒满先留着，等下一关开打再触发，免得白白浪费
    if (this.overdriveCharge < OVERDRIVE_COST || this.clearTimer > 0) return;
    this.overdriveCharge = 0;
    this.overdriveTimer = OVERDRIVE_TIME;
    this.wavefront(this.player.x, this.player.y, 170, 0.4, 'player');
    this.callbacks.onOverdrive?.();
  }

  // ---- 表现 ----

  private updateEffects(dt: number) {
    const drag = Math.pow(0.06, dt);
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= drag;
      pt.vy *= drag;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (const wave of this.shockwaves) {
      wave.life -= dt;
      wave.radius = wave.maxRadius * (1 - Math.pow(Math.max(0, wave.life / wave.maxLife), 3));
    }
    for (const list of [this.beams, this.afterimages, this.slowFields]) for (const item of list) item.life -= dt;
    for (const text of this.texts) {
      text.life -= dt;
      text.y -= 46 * dt * Math.max(0, text.life / text.maxLife);
    }
    const alive = (item: { life: number }) => item.life > 0;
    this.shockwaves = this.shockwaves.filter(alive);
    this.beams = this.beams.filter(alive);
    this.afterimages = this.afterimages.filter(alive);
    this.slowFields = this.slowFields.filter(alive);
    this.texts = this.texts.filter(alive);
  }

  private moveCamera(rate: number) {
    const { top, bottom, side } = this.inset;
    const axis = (player: number, view: number, before: number, after: number) => {
      const min = view / 2 - before, max = ARENA_SIZE - view / 2 + after;
      return min > max ? (min + max) / 2 : clamp(player, min, max);
    };
    const x = axis(this.player.x, this.viewW, side, side);
    // 上下留白不同，角色略偏离正中，让出底部按钮的高度
    const y = axis(this.player.y + (bottom - top) * 0.5, this.viewH, top, bottom);
    this.camX += (x - this.camX) * rate;
    this.camY += (y - this.camY) * rate;
  }

  private findNearestEnemy(x: number, y: number, range: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    for (const e of this.enemies) {
      const d = dist(x, y, e.x, e.y) - e.radius;
      if (d < range) {
        range = d;
        best = e;
      }
    }
    return best;
  }

  private burst(x: number, y: number, count: number, tone: Tone, speed: number) {
    const limit = this.reducedFx ? 32 : 96;
    const amount = Math.ceil(count * (this.reducedFx ? 0.15 : 0.4));
    for (let i = 0; i < amount && this.particles.length < limit; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.8), life = 0.14 + Math.random() * 0.2;
      this.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: 1.6 + Math.random() * 2.2, life, maxLife: life, tone });
    }
  }

  private wavefront(x: number, y: number, maxRadius: number, life: number, tone: Tone) {
    this.shockwaves.push({ x, y, radius: 4, maxRadius, life, maxLife: life, tone });
  }

  private say(x: number, y: number, text: string, tone: Tone, size: number) {
    if (this.texts.length > 18) this.texts.shift();
    this.texts.push({ x, y, text, tone, size, life: 0.8, maxLife: 0.8 });
  }

  getSnapshot(): ArenaSnapshot {
    const p = this.player, boss = this.boss;
    return {
      phase: this.phase,
      score: this.score,
      wave: this.wave,
      hits: this.hits,
      stars: this.stars,
      progress: this.stars ? 1 : isBossWave(this.wave) ? (boss ? clamp(1 - boss.body.hp / boss.body.maxHp, 0, 1) : 0) : clamp(this.waveKills / this.waveQuota, 0, 1),
      kills: this.kills,
      streak: this.streak,
      combo: this.combo,
      comboRatio: clamp(this.comboTimer / COMBO_WINDOW, 0, 1),
      maxStreak: this.maxStreak,
      hp: p.hp,
      maxHp: p.maxHp,
      dashRatio: clamp(1 - p.dashCooldown / p.dashMaxCooldown, 0, 1),
      overdrive: this.overdriveTimer > 0 ? this.overdriveTimer / OVERDRIVE_TIME : Math.min(1, this.overdriveCharge / OVERDRIVE_COST),
      overdriveOn: this.overdriveTimer > 0,
      boss: boss && { name: boss.name, ratio: clamp(boss.body.hp / boss.body.maxHp, 0, 1), enraged: boss.enraged },
      items: this.items.map(slot => ({ id: slot.id, level: slot.level, ratio: clamp(1 - slot.cooldown / slot.maxCooldown, 0, 1) })),
      choices: this.choices,
      interference: this.jammed ? 'active' : this.holdZone && this.insideZone(this.holdZone) ? 'warning' : null,
      clearing: this.phase === 'playing' && this.clearTimer > 0
    };
  }
}
