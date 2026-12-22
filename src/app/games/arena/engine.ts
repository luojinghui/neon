/**
 * Core simulation engine for Neon Striker (霓虹特工).
 * Top-down twin-stick / adaptive-portrait action arena with active items,
 * dash invulnerability, bullet reflection, telegraphed enemies, and wave upgrades.
 */

export const ARENA_SIZE = 1400;
export const PLAYER_RADIUS = 16;

export type GamePhase = 'idle' | 'playing' | 'upgrade' | 'paused' | 'gameover';
export type ItemId = 'pulse' | 'slow' | 'beam' | 'turret';
export type EnemyKind = 'chaser' | 'sniper' | 'charger' | 'spinner';

export interface ItemMeta {
  id: ItemId;
  name: string;
  shortName: string;
  description: string;
  cooldown: number;
  tone: 'primary' | 'info' | 'accent' | 'success';
}

export const ITEM_CATALOG: Record<ItemId, ItemMeta> = {
  pulse: {
    id: 'pulse',
    name: '震荡弹反波',
    shortName: '弹反波',
    description: '震退近身敌人，并将周围敌弹反弹为高伤友军弹',
    cooldown: 5.5,
    tone: 'primary'
  },
  slow: {
    id: 'slow',
    name: '时间力场',
    shortName: '时间场',
    description: '原地展开 5.5 秒力场，区域内敌人与弹幕大幅减速',
    cooldown: 8.5,
    tone: 'info'
  },
  beam: {
    id: 'beam',
    name: '贯穿光束',
    shortName: '光束炮',
    description: '沿当前朝向轰出穿透激光，清扫路径敌人与弹幕',
    cooldown: 6.5,
    tone: 'accent'
  },
  turret: {
    id: 'turret',
    name: '全息炮台',
    shortName: '炮台',
    description: '部署持续 8 秒的自动索敌炮台协助火力压制',
    cooldown: 9.5,
    tone: 'success'
  }
};

export interface ItemSlot {
  id: ItemId;
  cooldown: number;
  maxCooldown: number;
}

export interface UpgradeOption {
  id: string;
  title: string;
  description: string;
  badge: string;
  tone: 'primary' | 'accent' | 'info' | 'success' | 'warning';
  apply: (engine: ArenaEngine) => void;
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
  state: 'move' | 'windup' | 'attack' | 'stunned';
  stateTimer: number;
  attackAngle: number;
  shootTimer: number;
}

export interface BulletEntity {
  id: number;
  friendly: boolean;
  reflected: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  pierceLeft: number;
  grazed: boolean;
  hitIds: Set<number>;
}

export interface SlowFieldEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

export interface TurretEntity {
  id: number;
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  shootTimer: number;
}

export interface BeamEffect {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
  life: number;
  maxLife: number;
}

export interface ShockwaveEffect {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  tone: 'primary' | 'danger' | 'info' | 'accent';
}

export interface Afterimage {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
}

export interface PickupEntity {
  id: number;
  kind: 'heal' | 'energy';
  x: number;
  y: number;
  life: number;
  bobPhase: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  tone: 'primary' | 'accent' | 'danger' | 'info' | 'success' | 'warning' | 'foreground';
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  life: number;
  maxLife: number;
  tone: 'primary' | 'accent' | 'danger' | 'info' | 'success' | 'warning';
}

export interface ArenaInput {
  moveX: number;
  moveY: number;
  /** World-space aim target (used by desktop mouse). */
  aimWorldX: number | null;
  aimWorldY: number | null;
  /** Manual aim direction vector (optional right-stick / drag override). */
  aimDirX: number;
  aimDirY: number;
  useAutoAim: boolean;
  firing: boolean;
}

export interface ArenaCallbacks {
  onShoot?: (heavy?: boolean) => void;
  onHit?: () => void;
  onKill?: (combo: number) => void;
  onDash?: () => void;
  onPulse?: (reflectedCount: number) => void;
  onSlowField?: () => void;
  onBeam?: () => void;
  onTurret?: () => void;
  onGraze?: () => void;
  onPickup?: () => void;
  onHurt?: () => void;
  onWaveClear?: (wave: number) => void;
  onGameOver?: (score: number, wave: number, kills: number) => void;
}

export interface ArenaSnapshot {
  phase: GamePhase;
  score: number;
  wave: number;
  waveRemaining: number;
  kills: number;
  combo: number;
  maxCombo: number;
  hp: number;
  maxHp: number;
  dashRatio: number; // 1 = ready
  items: [
    { id: ItemId; ratio: number; cooldown: number },
    { id: ItemId; ratio: number; cooldown: number }
  ];
  upgrades: Array<{
    id: string;
    title: string;
    description: string;
    badge: string;
    tone: UpgradeOption['tone'];
  }>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export class ArenaEngine {
  phase: GamePhase = 'idle';
  time = 0;
  score = 0;
  wave = 1;
  kills = 0;
  combo = 1;
  maxCombo = 1;
  comboTimer = 0;
  hitstopTimer = 0;
  shakeAmount = 0;

  // Camera in world coordinates (center of viewport)
  camX = ARENA_SIZE / 2;
  camY = ARENA_SIZE / 2;
  viewW = 800;
  viewH = 500;

  // Wave spawning state
  waveSpawned = 0;
  waveQuota = 10;
  spawnTimer = 0;

  player: PlayerState;
  items: [ItemSlot, ItemSlot];
  enemies: EnemyEntity[] = [];
  bullets: BulletEntity[] = [];
  slowFields: SlowFieldEntity[] = [];
  turrets: TurretEntity[] = [];
  beams: BeamEffect[] = [];
  shockwaves: ShockwaveEffect[] = [];
  afterimages: Afterimage[] = [];
  pickups: PickupEntity[] = [];
  particles: Particle[] = [];
  texts: FloatingText[] = [];
  upgradeChoices: UpgradeOption[] = [];

  private nextId = 1;
  private callbacks: ArenaCallbacks = {};

  constructor(callbacks: ArenaCallbacks = {}) {
    this.callbacks = callbacks;
    this.player = this.createInitialPlayer();
    this.items = [
      { id: 'pulse', cooldown: 0, maxCooldown: ITEM_CATALOG.pulse.cooldown },
      { id: 'slow', cooldown: 0, maxCooldown: ITEM_CATALOG.slow.cooldown }
    ];
  }

  setCallbacks(callbacks: ArenaCallbacks) {
    this.callbacks = callbacks;
  }

  setViewport(w: number, h: number) {
    this.viewW = Math.max(240, w);
    this.viewH = Math.max(240, h);
    this.clampCamera(true);
  }

  private createInitialPlayer(): PlayerState {
    return {
      x: ARENA_SIZE / 2,
      y: ARENA_SIZE / 2,
      vx: 0,
      vy: 0,
      aimAngle: -Math.PI / 2,
      hp: 5,
      maxHp: 5,
      invulnTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      dashMaxCooldown: 1.55,
      dashDirX: 0,
      dashDirY: -1,
      fireCooldown: 0,
      moveSpeed: 248,
      fireInterval: 0.21,
      bulletDamage: 14,
      multishot: 1,
      pierce: 0,
      itemCdMult: 1
    };
  }

  start(wave = 1, upgrades: string[] = []) {
    this.phase = 'playing';
    this.time = 0;
    this.score = 0;
    this.wave = 1;
    this.kills = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.comboTimer = 0;
    this.hitstopTimer = 0;
    this.shakeAmount = 0;

    this.player = this.createInitialPlayer();
    this.items = [
      { id: 'pulse', cooldown: 0, maxCooldown: ITEM_CATALOG.pulse.cooldown },
      { id: 'slow', cooldown: 0, maxCooldown: ITEM_CATALOG.slow.cooldown }
    ];
    this.enemies = [];
    this.bullets = [];
    this.slowFields = [];
    this.turrets = [];
    this.beams = [];
    this.shockwaves = [];
    this.afterimages = [];
    this.pickups = [];
    this.particles = [];
    this.texts = [];
    this.upgradeChoices = [];

    this.camX = this.player.x;
    this.camY = this.player.y;
    for (const id of upgrades) {
      this.availableUpgrades(true).find(option => option.id === id)?.apply(this);
    }
    this.beginWave(wave);
  }

  togglePause() {
    if (this.phase === 'playing') {
      this.phase = 'paused';
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  private beginWave(waveNum: number) {
    this.wave = waveNum;
    this.waveSpawned = 0;
    this.waveQuota = 8 + waveNum * 4;
    this.spawnTimer = 0.55;
    this.addText(this.player.x, this.player.y - 36, `WAVE ${waveNum}`, 'primary');
  }

  triggerDash(inputMoveX: number, inputMoveY: number): boolean {
    if (this.phase !== 'playing') return false;
    const p = this.player;
    if (p.dashCooldown > 0 || p.dashTimer > 0) return false;

    let dx = inputMoveX;
    let dy = inputMoveY;
    const len = Math.hypot(dx, dy);
    if (len > 0.15) {
      dx /= len;
      dy /= len;
    } else {
      dx = Math.cos(p.aimAngle);
      dy = Math.sin(p.aimAngle);
    }

    p.dashDirX = dx;
    p.dashDirY = dy;
    p.dashTimer = 0.17;
    p.invulnTimer = Math.max(p.invulnTimer, 0.25);
    p.dashCooldown = p.dashMaxCooldown;

    this.emitParticles(p.x, p.y, 10, 'primary', 180);
    this.callbacks.onDash?.();
    return true;
  }

  triggerItem(slotIndex: 0 | 1): boolean {
    if (this.phase !== 'playing') return false;
    const slot = this.items[slotIndex];
    if (!slot || slot.cooldown > 0) return false;

    const meta = ITEM_CATALOG[slot.id];
    slot.maxCooldown = meta.cooldown * this.player.itemCdMult;
    slot.cooldown = slot.maxCooldown;

    const p = this.player;

    if (slot.id === 'pulse') {
      const radius = 235;
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        radius: 18,
        maxRadius: radius,
        life: 0.34,
        maxLife: 0.34,
        tone: 'primary'
      });

      let reflectedCount = 0;
      for (const b of this.bullets) {
        if (!b.friendly && dist(b.x, b.y, p.x, p.y) <= radius) {
          b.friendly = true;
          b.reflected = true;
          b.damage = Math.max(32, p.bulletDamage * 2.4);
          b.pierceLeft = 1;
          b.life = 2.2;
          b.hitIds.clear();

          // Aim reflected bullet at nearest enemy if available
          const target = this.findNearestEnemy(b.x, b.y, 680);
          let angle = Math.atan2(b.y - p.y, b.x - p.x);
          if (target) {
            angle = Math.atan2(target.y - b.y, target.x - b.x);
          }
          const speed = 640;
          b.vx = Math.cos(angle) * speed;
          b.vy = Math.sin(angle) * speed;
          reflectedCount++;
          this.emitParticles(b.x, b.y, 5, 'primary', 140);
        }
      }

      for (const e of this.enemies) {
        const d = dist(e.x, e.y, p.x, p.y);
        if (d <= radius + e.radius) {
          const pushAngle = Math.atan2(e.y - p.y, e.x - p.x);
          const pushForce = (1 - d / (radius + e.radius + 40)) * 420 + 180;
          e.vx += Math.cos(pushAngle) * pushForce;
          e.vy += Math.sin(pushAngle) * pushForce;
          this.damageEnemy(e, Math.round(p.bulletDamage * 1.4), true);
        }
      }

      if (reflectedCount > 0) {
        this.score += reflectedCount * 40 * this.combo;
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
        this.addText(p.x, p.y - 30, `弹反 ×${reflectedCount}!`, 'primary');
      }
      this.shakeAmount = Math.max(this.shakeAmount, reflectedCount > 0 ? 9 : 6);
      this.callbacks.onPulse?.(reflectedCount);
    } else if (slot.id === 'slow') {
      this.slowFields.push({
        id: this.nextId++,
        x: p.x,
        y: p.y,
        radius: 225,
        life: 5.5,
        maxLife: 5.5
      });
      this.shockwaves.push({
        x: p.x,
        y: p.y,
        radius: 20,
        maxRadius: 225,
        life: 0.35,
        maxLife: 0.35,
        tone: 'info'
      });
      this.addText(p.x, p.y - 28, '时间减速', 'info');
      this.callbacks.onSlowField?.();
    } else if (slot.id === 'beam') {
      const length = 760;
      const width = 40;
      const x1 = p.x;
      const y1 = p.y;
      const x2 = p.x + Math.cos(p.aimAngle) * length;
      const y2 = p.y + Math.sin(p.aimAngle) * length;

      this.beams.push({
        x: x1,
        y: y1,
        angle: p.aimAngle,
        length,
        width,
        life: 0.34,
        maxLife: 0.34
      });

      // Vaporize enemy bullets along beam
      for (let i = this.bullets.length - 1; i >= 0; i--) {
        const b = this.bullets[i];
        if (!b.friendly && pointToSegmentDistance(b.x, b.y, x1, y1, x2, y2) <= width * 0.65 + b.radius) {
          this.emitParticles(b.x, b.y, 3, 'accent', 110);
          this.bullets.splice(i, 1);
        }
      }

      // Heavy piercing damage to enemies along beam
      const beamDamage = Math.round(p.bulletDamage * 4.5);
      let hits = 0;
      for (const e of [...this.enemies]) {
        if (pointToSegmentDistance(e.x, e.y, x1, y1, x2, y2) <= width * 0.55 + e.radius) {
          this.damageEnemy(e, beamDamage, true);
          hits++;
        }
      }
      if (hits > 0) {
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
      }
      this.shakeAmount = Math.max(this.shakeAmount, 10);
      this.callbacks.onBeam?.();
    } else if (slot.id === 'turret') {
      // Keep at most 2 turrets active
      if (this.turrets.length >= 2) {
        this.turrets.shift();
      }
      this.turrets.push({
        id: this.nextId++,
        x: p.x,
        y: p.y,
        angle: p.aimAngle,
        life: 8.0,
        maxLife: 8.0,
        shootTimer: 0.25
      });
      this.emitParticles(p.x, p.y, 12, 'success', 140);
      this.addText(p.x, p.y - 28, '炮台已部署', 'success');
      this.callbacks.onTurret?.();
    }

    return true;
  }

  selectUpgrade(upgradeId: string) {
    if (this.phase !== 'upgrade') return;
    const picked = this.upgradeChoices.find((u) => u.id === upgradeId);
    if (!picked) return;
    picked.apply(this);
    this.upgradeChoices = [];
    this.phase = 'playing';
    this.beginWave(this.wave + 1);
  }

  private availableUpgrades(restoring = false): UpgradeOption[] {
    const p = this.player;
    const pool: UpgradeOption[] = [
      {
        id: 'fire-rate',
        title: '高频脉冲',
        description: '射击频率 +18%，压制力大幅提升',
        badge: '射速',
        tone: 'primary',
        apply: (eng) => {
          eng.player.fireInterval = Math.max(0.095, eng.player.fireInterval * 0.84);
        }
      },
      {
        id: 'damage-up',
        title: '高能弹头',
        description: '子弹与技能基础伤害 +25%',
        badge: '伤害',
        tone: 'accent',
        apply: (eng) => {
          eng.player.bulletDamage = Math.round(eng.player.bulletDamage * 1.25);
        }
      },
      {
        id: 'move-dash',
        title: '轻量化引擎',
        description: '移动速度 +12%，冲刺冷却缩短 18%',
        badge: '机动',
        tone: 'info',
        apply: (eng) => {
          eng.player.moveSpeed = Math.min(350, eng.player.moveSpeed * 1.12);
          eng.player.dashMaxCooldown = Math.max(0.72, eng.player.dashMaxCooldown * 0.82);
        }
      },
      {
        id: 'item-cd',
        title: '战术超频',
        description: '所有主动道具冷却时间 -20%',
        badge: '冷却',
        tone: 'info',
        apply: (eng) => {
          eng.player.itemCdMult = Math.max(0.5, eng.player.itemCdMult * 0.8);
        }
      }
    ];

    if (p.multishot < 3) {
      pool.push({
        id: 'multishot',
        title: p.multishot === 1 ? '双发散射' : '三连扇形弹',
        description: '每次射击额外发射 1 发扇形子弹',
        badge: '武器',
        tone: 'warning',
        apply: (eng) => {
          eng.player.multishot = Math.min(3, eng.player.multishot + 1);
        }
      });
    }

    if (p.pierce < 2) {
      pool.push({
        id: 'pierce',
        title: '穿甲弹道',
        description: '普通子弹可额外穿透 1 名敌人',
        badge: '穿透',
        tone: 'accent',
        apply: (eng) => {
          eng.player.pierce = Math.min(2, eng.player.pierce + 1);
        }
      });
    }

    if (restoring || p.hp < p.maxHp) {
      pool.push({
        id: 'repair',
        title: '纳米修复',
        description: '立即恢复 2 点生命值，并提升 1 点上限',
        badge: '续航',
        tone: 'success',
        apply: (eng) => {
          eng.player.maxHp = Math.min(8, eng.player.maxHp + 1);
          eng.player.hp = Math.min(eng.player.maxHp, eng.player.hp + 2);
        }
      });
    }

    // Offer equipping an unequipped active item into slot 2 (E)
    const ownedIds = new Set(this.items.map((i) => i.id));
    const unowned = (Object.keys(ITEM_CATALOG) as ItemId[]).filter((id) => !ownedIds.has(id));
    for (const id of unowned) {
      const meta = ITEM_CATALOG[id];
      pool.push({
        id: `equip-${id}`,
        title: `装备：${meta.name}`,
        description: `${meta.description}（替换 2 号道具槽）`,
        badge: '新道具',
        tone: meta.tone,
        apply: (eng) => {
          eng.items[1] = {
            id,
            cooldown: 0,
            maxCooldown: meta.cooldown * eng.player.itemCdMult
          };
        }
      });
    }

    return pool;
  }

  private buildUpgradeChoices(): UpgradeOption[] {
    const pool = this.availableUpgrades();
    // Shuffle and take 3
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, 3);
  }

  step(rawDt: number, input: ArenaInput) {
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;

    // Visual effects decay even during hitstop/upgrade
    if (this.shakeAmount > 0) {
      this.shakeAmount = Math.max(0, this.shakeAmount - dt * 28);
    }

    if (this.phase !== 'playing') {
      this.updateVisualsOnly(dt);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      this.updateVisualsOnly(dt * 0.25);
      return;
    }

    this.updatePlayer(dt, input);
    this.updateSpawning(dt);
    this.updateSlowFields(dt);
    this.updateTurrets(dt);
    this.updateEnemies(dt);
    this.updateBullets(dt);
    this.updatePickups(dt);
    this.updateVisualsOnly(dt);
    this.clampCamera(false, dt);

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 1;
      }
    }

    // Wave clear check
    if (this.waveSpawned >= this.waveQuota && this.enemies.length === 0) {
      // Clear lingering enemy bullets cleanly on wave end
      this.bullets = this.bullets.filter((b) => b.friendly);
      this.score += this.wave * 150;
      this.upgradeChoices = this.buildUpgradeChoices();
      this.phase = 'upgrade';
      this.callbacks.onWaveClear?.(this.wave);
    }
  }

  private updatePlayer(dt: number, input: ArenaInput) {
    const p = this.player;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);

    for (const slot of this.items) {
      if (slot.cooldown > 0) slot.cooldown = Math.max(0, slot.cooldown - dt);
    }

    // Movement
    if (p.dashTimer > 0) {
      p.dashTimer = Math.max(0, p.dashTimer - dt);
      const dashSpeed = 700;
      p.vx = p.dashDirX * dashSpeed;
      p.vy = p.dashDirY * dashSpeed;
      if (Math.random() < 0.7) {
        this.afterimages.push({
          x: p.x,
          y: p.y,
          angle: p.aimAngle,
          life: 0.2,
          maxLife: 0.2
        });
      }
    } else {
      let mx = input.moveX;
      let my = input.moveY;
      const len = Math.hypot(mx, my);
      if (len > 1) {
        mx /= len;
        my /= len;
      }
      const targetVx = mx * p.moveSpeed;
      const targetVy = my * p.moveSpeed;
      const smooth = 1 - Math.exp(-18 * dt);
      p.vx += (targetVx - p.vx) * smooth;
      p.vy += (targetVy - p.vy) * smooth;
    }

    p.x = clamp(p.x + p.vx * dt, PLAYER_RADIUS + 8, ARENA_SIZE - PLAYER_RADIUS - 8);
    p.y = clamp(p.y + p.vy * dt, PLAYER_RADIUS + 8, ARENA_SIZE - PLAYER_RADIUS - 8);

    // Aiming: manual vector > mouse world coords > auto-aim nearest enemy > move direction
    const manualAimLen = Math.hypot(input.aimDirX, input.aimDirY);
    if (manualAimLen > 0.2) {
      p.aimAngle = Math.atan2(input.aimDirY, input.aimDirX);
    } else if (!input.useAutoAim && input.aimWorldX !== null && input.aimWorldY !== null) {
      p.aimAngle = Math.atan2(input.aimWorldY - p.y, input.aimWorldX - p.x);
    } else {
      const nearest = this.findNearestEnemy(p.x, p.y, 580);
      if (nearest) {
        p.aimAngle = Math.atan2(nearest.y - p.y, nearest.x - p.x);
      } else if (Math.hypot(p.vx, p.vy) > 25) {
        p.aimAngle = Math.atan2(p.vy, p.vx);
      }
    }

    // Firing
    const shouldFire = input.firing && (input.useAutoAim ? this.enemies.length > 0 : true);
    if (shouldFire && p.fireCooldown <= 0) {
      this.firePlayerWeapon();
      p.fireCooldown = p.fireInterval;
    }
  }

  private firePlayerWeapon() {
    const p = this.player;
    const count = p.multishot;
    const spread = count === 1 ? 0 : count === 2 ? 0.14 : 0.24;
    const speed = 640;

    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : -spread / 2 + (spread * i) / (count - 1);
      const angle = p.aimAngle + offset;
      const muzzleX = p.x + Math.cos(angle) * (PLAYER_RADIUS + 6);
      const muzzleY = p.y + Math.sin(angle) * (PLAYER_RADIUS + 6);

      this.bullets.push({
        id: this.nextId++,
        friendly: true,
        reflected: false,
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 5,
        damage: p.bulletDamage,
        life: 1.35,
        pierceLeft: p.pierce,
        grazed: false,
        hitIds: new Set()
      });
    }
    this.callbacks.onShoot?.(count > 1);
  }

  private updateSpawning(dt: number) {
    if (this.waveSpawned >= this.waveQuota) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    const maxAlive = Math.min(20, 6 + this.wave * 2);
    if (this.enemies.length >= maxAlive) {
      this.spawnTimer = 0.4;
      return;
    }

    this.spawnEnemy();
    this.waveSpawned++;
    const baseDelay = Math.max(0.42, 1.35 - this.wave * 0.11);
    this.spawnTimer = baseDelay * (0.75 + Math.random() * 0.5);
  }

  private spawnEnemy() {
    const p = this.player;
    // Choose kind weighted by wave
    const r = Math.random();
    let kind: EnemyKind = 'chaser';
    if (this.wave >= 3 && r < 0.22) {
      kind = 'spinner';
    } else if (this.wave >= 2 && r < 0.46) {
      kind = 'charger';
    } else if (r < 0.68 && (this.wave >= 2 || this.waveSpawned >= 3)) {
      kind = 'sniper';
    }

    // Spawn at safe distance from player (260~440px away, inside arena)
    let sx = p.x;
    let sy = p.y;
    for (let tries = 0; tries < 12; tries++) {
      const angle = Math.random() * Math.PI * 2;
      const d = 280 + Math.random() * 190;
      const cx = clamp(p.x + Math.cos(angle) * d, 42, ARENA_SIZE - 42);
      const cy = clamp(p.y + Math.sin(angle) * d, 42, ARENA_SIZE - 42);
      if (dist(cx, cy, p.x, p.y) >= 220) {
        sx = cx;
        sy = cy;
        break;
      }
    }

    const hpScale = 1 + (this.wave - 1) * 0.16;
    const stats: Record<EnemyKind, { radius: number; hp: number }> = {
      chaser: { radius: 14, hp: Math.round(24 * hpScale) },
      sniper: { radius: 15, hp: Math.round(28 * hpScale) },
      charger: { radius: 18, hp: Math.round(44 * hpScale) },
      spinner: { radius: 20, hp: Math.round(52 * hpScale) }
    };

    const st = stats[kind];
    this.enemies.push({
      id: this.nextId++,
      kind,
      x: sx,
      y: sy,
      vx: 0,
      vy: 0,
      radius: st.radius,
      hp: st.hp,
      maxHp: st.hp,
      angle: Math.atan2(p.y - sy, p.x - sx),
      hitFlash: 0,
      state: 'move',
      stateTimer: 0.7 + Math.random() * 0.6,
      attackAngle: 0,
      shootTimer: 1.4 + Math.random() * 0.9
    });
    this.emitParticles(sx, sy, 6, 'danger', 90);
  }

  private getSlowMultiplier(x: number, y: number): number {
    for (const f of this.slowFields) {
      if (dist(x, y, f.x, f.y) <= f.radius) {
        return 0.24;
      }
    }
    return 1;
  }

  private updateSlowFields(dt: number) {
    for (let i = this.slowFields.length - 1; i >= 0; i--) {
      this.slowFields[i].life -= dt;
      if (this.slowFields[i].life <= 0) {
        this.slowFields.splice(i, 1);
      }
    }
  }

  private updateTurrets(dt: number) {
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.emitParticles(t.x, t.y, 8, 'success', 100);
        this.turrets.splice(i, 1);
        continue;
      }
      t.shootTimer -= dt;
      const target = this.findNearestEnemy(t.x, t.y, 440);
      if (target) {
        t.angle = Math.atan2(target.y - t.y, target.x - t.x);
        if (t.shootTimer <= 0) {
          t.shootTimer = 0.28;
          const speed = 580;
          this.bullets.push({
            id: this.nextId++,
            friendly: true,
            reflected: false,
            x: t.x + Math.cos(t.angle) * 16,
            y: t.y + Math.sin(t.angle) * 16,
            vx: Math.cos(t.angle) * speed,
            vy: Math.sin(t.angle) * speed,
            radius: 4.5,
            damage: Math.max(10, Math.round(this.player.bulletDamage * 0.75)),
            life: 1.1,
            pierceLeft: 0,
            grazed: false,
            hitIds: new Set()
          });
          this.callbacks.onShoot?.(false);
        }
      }
    }
  }

  private updateEnemies(dt: number) {
    const p = this.player;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      const slow = this.getSlowMultiplier(e.x, e.y);
      const edt = dt * slow;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 5);

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const toPlayerAngle = Math.atan2(dy, dx);

      if (e.kind === 'chaser') {
        e.angle = toPlayerAngle;
        const speed = 138 + Math.min(55, this.wave * 6);
        e.vx += ((dx / d) * speed - e.vx) * Math.min(1, edt * 6);
        e.vy += ((dy / d) * speed - e.vy) * Math.min(1, edt * 6);
      } else if (e.kind === 'sniper') {
        if (e.state === 'move') {
          e.angle = toPlayerAngle;
          const desired = 310;
          const dir = d < desired - 40 ? -1 : d > desired + 40 ? 1 : 0;
          const speed = 115;
          e.vx += ((dx / d) * speed * dir - e.vx) * Math.min(1, edt * 5);
          e.vy += ((dy / d) * speed * dir - e.vy) * Math.min(1, edt * 5);
          e.stateTimer -= edt;
          if (e.stateTimer <= 0 && d < 520) {
            e.state = 'windup';
            e.stateTimer = 0.92;
            e.attackAngle = toPlayerAngle;
          }
        } else if (e.state === 'windup') {
          e.vx *= Math.pow(0.05, edt);
          e.vy *= Math.pow(0.05, edt);
          // Track player smoothly during first 75% of windup, then lock
          if (e.stateTimer > 0.2) {
            e.attackAngle = toPlayerAngle;
            e.angle = toPlayerAngle;
          }
          e.stateTimer -= edt;
          if (e.stateTimer <= 0) {
            const speed = 620;
            this.bullets.push({
              id: this.nextId++,
              friendly: false,
              reflected: false,
              x: e.x + Math.cos(e.attackAngle) * (e.radius + 6),
              y: e.y + Math.sin(e.attackAngle) * (e.radius + 6),
              vx: Math.cos(e.attackAngle) * speed,
              vy: Math.sin(e.attackAngle) * speed,
              radius: 5.5,
              damage: 1,
              life: 2.2,
              pierceLeft: 0,
              grazed: false,
              hitIds: new Set()
            });
            e.state = 'move';
            e.stateTimer = 1.9 + Math.random() * 0.6;
          }
        }
      } else if (e.kind === 'charger') {
        if (e.state === 'move') {
          e.angle = toPlayerAngle;
          const speed = 110;
          e.vx += ((dx / d) * speed - e.vx) * Math.min(1, edt * 5);
          e.vy += ((dy / d) * speed - e.vy) * Math.min(1, edt * 5);
          e.stateTimer -= edt;
          if (e.stateTimer <= 0 && d < 320) {
            e.state = 'windup';
            e.stateTimer = 0.62;
            e.attackAngle = toPlayerAngle;
          }
        } else if (e.state === 'windup') {
          e.vx *= Math.pow(0.02, edt);
          e.vy *= Math.pow(0.02, edt);
          e.attackAngle = toPlayerAngle;
          e.angle = toPlayerAngle;
          e.stateTimer -= edt;
          if (e.stateTimer <= 0) {
            e.state = 'attack';
            e.stateTimer = 0.56;
            const chargeSpeed = 540;
            e.vx = Math.cos(e.attackAngle) * chargeSpeed;
            e.vy = Math.sin(e.attackAngle) * chargeSpeed;
          }
        } else if (e.state === 'attack') {
          e.stateTimer -= edt;
          if (e.stateTimer <= 0) {
            e.state = 'move';
            e.stateTimer = 1.5;
          }
        } else if (e.state === 'stunned') {
          e.vx *= Math.pow(0.05, edt);
          e.vy *= Math.pow(0.05, edt);
          e.stateTimer -= edt;
          if (e.stateTimer <= 0) {
            e.state = 'move';
            e.stateTimer = 1.2;
          }
        }
      } else if (e.kind === 'spinner') {
        e.angle += edt * 1.9;
        const speed = 64;
        e.vx += ((dx / d) * speed - e.vx) * Math.min(1, edt * 3);
        e.vy += ((dy / d) * speed - e.vy) * Math.min(1, edt * 3);
        e.shootTimer -= edt;
        if (e.shootTimer <= 0) {
          e.shootTimer = Math.max(1.35, 2.2 - this.wave * 0.08);
          const count = this.wave >= 5 ? 8 : 6;
          const bSpeed = 205;
          for (let k = 0; k < count; k++) {
            const a = e.angle + (k * Math.PI * 2) / count;
            this.bullets.push({
              id: this.nextId++,
              friendly: false,
              reflected: false,
              x: e.x + Math.cos(a) * (e.radius + 4),
              y: e.y + Math.sin(a) * (e.radius + 4),
              vx: Math.cos(a) * bSpeed,
              vy: Math.sin(a) * bSpeed,
              radius: 5.5,
              damage: 1,
              life: 3.8,
              pierceLeft: 0,
              grazed: false,
              hitIds: new Set()
            });
          }
        }
      }

      // Soft separation between enemies
      for (let j = i + 1; j < this.enemies.length; j++) {
        const o = this.enemies[j];
        const sx = e.x - o.x;
        const sy = e.y - o.y;
        const sd = Math.hypot(sx, sy);
        const minD = e.radius + o.radius + 4;
        if (sd > 0.01 && sd < minD) {
          const push = ((minD - sd) / minD) * 140 * edt;
          const nx = sx / sd;
          const ny = sy / sd;
          e.x += nx * push;
          e.y += ny * push;
          o.x -= nx * push;
          o.y -= ny * push;
        }
      }

      e.x += e.vx * edt;
      e.y += e.vy * edt;

      // Wall bounce / charger stun
      const hitWall =
        e.x < e.radius + 8 ||
        e.x > ARENA_SIZE - e.radius - 8 ||
        e.y < e.radius + 8 ||
        e.y > ARENA_SIZE - e.radius - 8;
      if (hitWall) {
        e.x = clamp(e.x, e.radius + 8, ARENA_SIZE - e.radius - 8);
        e.y = clamp(e.y, e.radius + 8, ARENA_SIZE - e.radius - 8);
        if (e.kind === 'charger' && e.state === 'attack') {
          e.state = 'stunned';
          e.stateTimer = 1.25;
          e.vx = 0;
          e.vy = 0;
          this.shakeAmount = Math.max(this.shakeAmount, 5);
          this.emitParticles(e.x, e.y, 10, 'warning', 150);
          this.addText(e.x, e.y - 22, '眩晕!', 'warning');
        }
      }

      // Collision with player
      if (dist(e.x, e.y, p.x, p.y) < e.radius + PLAYER_RADIUS - 2) {
        this.hurtPlayer(e.x, e.y);
      }
    }
  }

  private updateBullets(dt: number) {
    const p = this.player;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      const slow = b.friendly ? 1 : this.getSlowMultiplier(b.x, b.y);
      const bdt = dt * slow;
      b.x += b.vx * bdt;
      b.y += b.vy * bdt;
      b.life -= bdt;

      // Arena wall check
      if (b.life <= 0 || b.x < 6 || b.x > ARENA_SIZE - 6 || b.y < 6 || b.y > ARENA_SIZE - 6) {
        this.emitParticles(
          clamp(b.x, 8, ARENA_SIZE - 8),
          clamp(b.y, 8, ARENA_SIZE - 8),
          3,
          b.friendly ? 'primary' : 'danger',
          70
        );
        this.bullets.splice(i, 1);
        continue;
      }

      if (b.friendly) {
        let removed = false;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (b.hitIds.has(e.id)) continue;
          if (dist(b.x, b.y, e.x, e.y) <= b.radius + e.radius) {
            b.hitIds.add(e.id);
            this.damageEnemy(e, b.damage, b.reflected);
            if (b.pierceLeft > 0) {
              b.pierceLeft--;
            } else {
              this.bullets.splice(i, 1);
              removed = true;
              break;
            }
          }
        }
        if (removed) continue;
      } else {
        const dToPlayer = dist(b.x, b.y, p.x, p.y);
        // Graze detection during dash
        if (!b.grazed && p.dashTimer > 0 && dToPlayer < PLAYER_RADIUS + b.radius + 26) {
          b.grazed = true;
          this.score += 35 * this.combo;
          p.dashCooldown = Math.max(0, p.dashCooldown - 0.35);
          this.emitParticles(b.x, b.y, 6, 'info', 130);
          this.addText(p.x, p.y - 26, '擦弹!', 'info');
          this.callbacks.onGraze?.();
        }
        if (dToPlayer < PLAYER_RADIUS + b.radius - 2) {
          this.bullets.splice(i, 1);
          this.hurtPlayer(b.x, b.y);
        }
      }
    }
  }

  private damageEnemy(e: EnemyEntity, amount: number, isHeavy: boolean) {
    e.hp -= amount;
    e.hitFlash = 1;
    this.emitParticles(e.x, e.y, isHeavy ? 7 : 4, isHeavy ? 'accent' : 'primary', 140);

    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e);
      if (idx !== -1) this.enemies.splice(idx, 1);

      this.kills++;
      this.combo = Math.min(12, this.combo + 1);
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.comboTimer = 3.2;

      const basePts = e.kind === 'spinner' ? 60 : e.kind === 'charger' ? 50 : e.kind === 'sniper' ? 40 : 25;
      const gained = basePts * this.combo;
      this.score += gained;

      this.emitParticles(e.x, e.y, 14, 'danger', 210);
      this.addText(e.x, e.y - 10, `+${gained}`, this.combo >= 4 ? 'warning' : 'primary');

      // Chance to drop heal or cooldown orb
      if (this.player.hp < this.player.maxHp && Math.random() < 0.085) {
        this.pickups.push({
          id: this.nextId++,
          kind: 'heal',
          x: e.x,
          y: e.y,
          life: 11,
          bobPhase: Math.random() * Math.PI * 2
        });
      } else if (Math.random() < 0.1) {
        this.pickups.push({
          id: this.nextId++,
          kind: 'energy',
          x: e.x,
          y: e.y,
          life: 9,
          bobPhase: Math.random() * Math.PI * 2
        });
      }

      this.callbacks.onKill?.(this.combo);
    } else {
      this.callbacks.onHit?.();
    }
  }

  private hurtPlayer(sourceX: number, sourceY: number) {
    const p = this.player;
    if (p.invulnTimer > 0 || p.dashTimer > 0) return;

    p.hp = Math.max(0, p.hp - 1);
    p.invulnTimer = 1.05;
    this.combo = 1;
    this.comboTimer = 0;
    this.shakeAmount = 13;
    this.hitstopTimer = 0.065;

    // Knockback away from source
    const angle = Math.atan2(p.y - sourceY, p.x - sourceX);
    p.vx = Math.cos(angle) * 280;
    p.vy = Math.sin(angle) * 280;

    this.shockwaves.push({
      x: p.x,
      y: p.y,
      radius: 14,
      maxRadius: 110,
      life: 0.28,
      maxLife: 0.28,
      tone: 'danger'
    });
    this.emitParticles(p.x, p.y, 16, 'danger', 220);

    if (p.hp <= 0) {
      this.phase = 'gameover';
      this.callbacks.onGameOver?.(this.score, this.wave, this.kills);
    } else {
      this.callbacks.onHurt?.();
    }
  }

  private updatePickups(dt: number) {
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.life -= dt;
      pk.bobPhase += dt * 4.5;
      if (pk.life <= 0) {
        this.pickups.splice(i, 1);
        continue;
      }
      const d = dist(pk.x, pk.y, p.x, p.y);
      // Gentle magnetic pull when nearby
      if (d < 110) {
        pk.x += ((p.x - pk.x) / (d || 1)) * 220 * dt;
        pk.y += ((p.y - pk.y) / (d || 1)) * 220 * dt;
      }
      if (d < PLAYER_RADIUS + 14) {
        if (pk.kind === 'heal') {
          p.hp = Math.min(p.maxHp, p.hp + 1);
          this.addText(p.x, p.y - 26, '+1 HP', 'success');
        } else {
          for (const slot of this.items) {
            slot.cooldown = Math.max(0, slot.cooldown - 2.4);
          }
          this.score += 50;
          this.addText(p.x, p.y - 26, '道具充能!', 'info');
        }
        this.emitParticles(pk.x, pk.y, 10, pk.kind === 'heal' ? 'success' : 'info', 140);
        this.callbacks.onPickup?.();
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateVisualsOnly(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.08, dt);
      pt.vy *= Math.pow(0.08, dt);
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const progress = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.radius = sw.maxRadius * (1 - Math.pow(1 - progress, 3));
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) this.beams.splice(i, 1);
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.y += t.vy * dt;
      t.life -= dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }

  private clampCamera(instant: boolean, dt = 0.016) {
    const halfW = this.viewW / 2;
    const halfH = this.viewH / 2;
    const targetX =
      this.viewW >= ARENA_SIZE
        ? ARENA_SIZE / 2
        : clamp(this.player.x, halfW - 24, ARENA_SIZE - halfW + 24);
    const targetY =
      this.viewH >= ARENA_SIZE
        ? ARENA_SIZE / 2
        : clamp(this.player.y, halfH - 24, ARENA_SIZE - halfH + 24);

    if (instant) {
      this.camX = targetX;
      this.camY = targetY;
    } else {
      const smooth = 1 - Math.exp(-10 * dt);
      this.camX += (targetX - this.camX) * smooth;
      this.camY += (targetY - this.camY) * smooth;
    }
  }

  private findNearestEnemy(x: number, y: number, maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = maxRange;
    for (const e of this.enemies) {
      const d = dist(x, y, e.x, e.y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private emitParticles(
    x: number,
    y: number,
    count: number,
    tone: Particle['tone'],
    speed: number
  ) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.75);
      const life = 0.22 + Math.random() * 0.25;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * 2.8,
        life,
        maxLife: life,
        tone
      });
    }
  }

  private addText(x: number, y: number, text: string, tone: FloatingText['tone']) {
    this.texts.push({
      x,
      y,
      vy: -42,
      text,
      life: 0.75,
      maxLife: 0.75,
      tone
    });
  }

  getSnapshot(): ArenaSnapshot {
    const p = this.player;
    const remaining = Math.max(0, this.waveQuota - this.waveSpawned) + this.enemies.length;
    return {
      phase: this.phase,
      score: this.score,
      wave: this.wave,
      waveRemaining: remaining,
      kills: this.kills,
      combo: this.combo,
      maxCombo: this.maxCombo,
      hp: p.hp,
      maxHp: p.maxHp,
      dashRatio: p.dashMaxCooldown > 0 ? clamp(1 - p.dashCooldown / p.dashMaxCooldown, 0, 1) : 1,
      items: [
        {
          id: this.items[0].id,
          ratio:
            this.items[0].maxCooldown > 0
              ? clamp(1 - this.items[0].cooldown / this.items[0].maxCooldown, 0, 1)
              : 1,
          cooldown: this.items[0].cooldown
        },
        {
          id: this.items[1].id,
          ratio:
            this.items[1].maxCooldown > 0
              ? clamp(1 - this.items[1].cooldown / this.items[1].maxCooldown, 0, 1)
              : 1,
          cooldown: this.items[1].cooldown
        }
      ],
      upgrades: this.upgradeChoices.map(({ id, title, description, badge, tone }) => ({
        id,
        title,
        description,
        badge,
        tone
      }))
    };
  }
}
