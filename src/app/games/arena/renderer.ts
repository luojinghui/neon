import { canvasFont } from '../canvasFont';
import { ARENA_SIZE, PLAYER_RADIUS, fanAngles, ringCount, type ArenaEngine, type BossState, type EnemyKind, type Tone } from './engine';
import { SCENE, TONES, sceneFor } from './palette';

const TAU = Math.PI * 2;
/** 不论屏幕多大，可见的战场面积大致相同，手机和桌面难度才一致。 */
const VIEW_AREA = 440000;
const TILE = 100;
const CLIFF = 90;
/** 主角画得比判定圈大一点，小屏更醒目，擦弹也更宽容。 */
const AGENT_ZOOM = 1.2;

export interface JoystickVisual {
  active: boolean;
  originX: number;
  originY: number;
  knobX: number;
  knobY: number;
  radius: number;
}

type Ctx = CanvasRenderingContext2D;

interface Sprite { image: HTMLCanvasElement; size: number }

function layer(w: number, h: number, draw: (ctx: Ctx) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w));
  canvas.height = Math.max(1, Math.round(h));
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  return canvas;
}

function polygon(ctx: Ctx, points: ReadonlyArray<readonly [number, number]>) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function star(ctx: Ctx, count: number, outer: number, inner: number, turn = 0) {
  polygon(ctx, Array.from({ length: count * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer, a = turn + (i * Math.PI) / count;
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  }));
}

/** 每种敌人一个独立轮廓，去掉颜色也认得出来。朝向 +x。 */
function traceEnemy(ctx: Ctx, kind: Exclude<EnemyKind, 'boss'>, r: number) {
  if (kind === 'chaser') polygon(ctx, [[r * 1.25, 0], [-r * 0.75, r * 0.95], [-r * 0.3, 0], [-r * 0.75, -r * 0.95]]);
  else if (kind === 'sniper') polygon(ctx, [[r * 1.45, 0], [0, r * 0.55], [-r * 1.05, 0], [0, -r * 0.55]]);
  else if (kind === 'charger') polygon(ctx, [[r * 1.05, r * 0.6], [r * 0.7, 0], [r * 1.05, -r * 0.6], [0, -r], [-r * 0.95, -r * 0.55], [-r * 0.95, r * 0.55], [0, r]]);
  else if (kind === 'spinner') star(ctx, 6, r * 1.1, r * 0.58);
  else if (kind === 'splitter') polygon(ctx, [[r * 0.85, r * 0.85], [-r * 0.85, r * 0.85], [-r * 0.85, -r * 0.85], [r * 0.85, -r * 0.85]]);
  else polygon(ctx, [[r * 1.1, 0], [-r * 0.8, r * 0.85], [-r * 0.8, -r * 0.85]]);
}

function drawEnemyBody(ctx: Ctx, kind: Exclude<EnemyKind, 'boss'>, r: number, tone: string, flash: boolean) {
  ctx.lineJoin = 'round';
  traceEnemy(ctx, kind, r);
  // 发光只在预渲染时算一次，运行时直接贴图
  ctx.shadowColor = tone;
  ctx.shadowBlur = 16 * ctx.getTransform().a;
  ctx.fillStyle = flash ? TONES.white : SCENE.hull;
  ctx.fill();
  ctx.shadowBlur = 0;
  if (flash) return;
  ctx.save();
  ctx.clip();
  const shade = ctx.createLinearGradient(-r, -r, r, r);
  shade.addColorStop(0, tone);
  shade.addColorStop(1, SCENE.hullLight);
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = shade;
  ctx.fillRect(-r * 2, -r * 2, r * 4, r * 4);
  ctx.restore();
  ctx.strokeStyle = tone;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.fillStyle = TONES.white;
  ctx.strokeStyle = TONES.white;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (kind === 'chaser') ctx.arc(r * 0.35, 0, 2.8, 0, TAU);
  else if (kind === 'sniper') {
    ctx.arc(0, 0, r * 0.24, 0, TAU);
    ctx.fillRect(r * 0.5, -1.2, r * 0.9, 2.4);
  } else if (kind === 'charger') {
    ctx.fillRect(r * 0.05, -r * 0.42, r * 0.2, r * 0.84);
    ctx.fillRect(-r * 0.45, -r * 0.3, r * 0.2, r * 0.6);
  } else if (kind === 'spinner') ctx.arc(0, 0, r * 0.3, 0, TAU);
  else if (kind === 'splitter') {
    ctx.fillRect(-r * 0.85, -1.4, r * 1.7, 2.8);
    ctx.arc(r * 0.3, r * 0.45, 2.6, 0, TAU);
    ctx.arc(r * 0.3, -r * 0.45, 2.6, 0, TAU);
  } else ctx.arc(0, 0, 2.4, 0, TAU);
  ctx.fill();
}

export class ArenaRenderer {
  scale = 1;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private spritePx = 0;
  private floor: HTMLCanvasElement | null = null;
  private city: HTMLCanvasElement | null = null;
  private vignette: HTMLCanvasElement | null = null;
  private hurt: HTMLCanvasElement | null = null;
  private glows = new Map<Tone, HTMLCanvasElement>();
  private enemies = new Map<string, Sprite>();
  private shots = new Map<string, Sprite>();
  private agent: Sprite | null = null;

  private chapter = 0;
  private scene = sceneFor(0);

  constructor(private ctx: Ctx) {}

  /** 每章一套地板配色，换章时重画一次地板贴图。 */
  setChapter(chapter: number) {
    if (chapter === this.chapter) return;
    this.chapter = chapter;
    this.scene = sceneFor(chapter);
    if (this.floor) this.floor = this.makeFloor(Math.min(1.5, this.spritePx));
  }

  resize(width: number, height: number, dpr: number) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.scale = Math.min(2, Math.max(0.55, Math.sqrt((width * height) / VIEW_AREA)));
    this.vignette = this.makeVignette(SCENE.shadow, 0.72, 0.5);
    this.hurt = this.makeVignette(TONES.danger, 0.6, 0.36);
    // 拖动窗口会连续触发 resize，倍率变化明显时才重画贴图
    const px = Math.min(3, this.scale * dpr);
    if (this.floor && Math.abs(px - this.spritePx) / px < 0.12) return;
    this.spritePx = px;
    this.enemies.clear();
    this.shots.clear();
    this.agent = null;
    this.floor = this.makeFloor(Math.min(1.5, px));
    this.city ??= this.makeCity();
  }

  private makeVignette(color: string, alpha: number, from: number) {
    // 暗角本来就是渐变，用四分之一尺寸放大即可
    const w = this.width / 4, h = this.height / 4;
    return layer(w, h, ctx => {
      ctx.setTransform(w, 0, 0, h, 0, 0);
      const g = ctx.createRadialGradient(0.5, 0.5, from * 0.75, 0.5, 0.5, 0.78);
      g.addColorStop(0, 'transparent');
      g.addColorStop(1, color);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 1, 1);
    });
  }

  private makeCity() {
    // 固定种子，缩放窗口时远景不会跳变
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return layer(480, 480, ctx => {
      for (let y = 0; y < 480; y += 80) for (let x = 0; x < 480; x += 80) {
        const inset = 6 + random() * 12;
        ctx.fillStyle = SCENE.city[Math.floor(random() * 3)];
        ctx.fillRect(x + inset, y + inset, 80 - inset * 2, 80 - inset * 2);
        for (let i = 0; i < 7; i++) {
          ctx.globalAlpha = 0.12 + random() * 0.4;
          ctx.fillStyle = SCENE.windows[Math.floor(random() * 4)];
          ctx.fillRect(x + 16 + Math.floor(random() * 6) * 8, y + 16 + Math.floor(random() * 6) * 8, 3, 3);
        }
        ctx.globalAlpha = 1;
      }
    });
  }

  private makeFloor(px: number) {
    const mid = ARENA_SIZE / 2;
    return layer(ARENA_SIZE * px, ARENA_SIZE * px, ctx => {
      ctx.scale(px, px);
      for (let y = 0; y < ARENA_SIZE; y += TILE) for (let x = 0; x < ARENA_SIZE; x += TILE) {
        ctx.fillStyle = this.scene.floor[(x / TILE * 7 + y / TILE * 3) % 3];
        ctx.fillRect(x, y, TILE, TILE);
        // 上沿受光、下沿落影，地板看起来是一块块拼起来的
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = this.scene.floorLight;
        ctx.fillRect(x + 3, y + 3, TILE - 6, 1.5);
        ctx.fillRect(x + 3, y + 3, 1.5, TILE - 6);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = this.scene.seam;
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, TILE, TILE);
      }
      // 少量格栅与灯条打破重复感，位置由坐标算出，每次重画都一样
      for (let y = 0; y < ARENA_SIZE; y += TILE) for (let x = 0; x < ARENA_SIZE; x += TILE) {
        const kind = (x * 13 + y * 29) / TILE % 17;
        ctx.save();
        ctx.translate(x + TILE / 2, y + TILE / 2);
        if (kind === 3) {
          ctx.fillStyle = this.scene.seam;
          for (let i = -28; i <= 28; i += 11) ctx.fillRect(-30, i - 2.5, 60, 5);
        } else if (kind === 8 || kind === 12) {
          if (kind === 12) ctx.rotate(Math.PI / 2);
          ctx.fillStyle = kind === 8 ? this.scene.railA : this.scene.railB;
          for (const [grow, alpha] of [[8, 0.05], [3, 0.09], [0, 0.26]]) {
            ctx.globalAlpha = alpha;
            ctx.fillRect(-26 - grow, -1.5 - grow, 52 + grow * 2, 3 + grow * 2);
          }
        } else if (kind === 15) {
          ctx.strokeStyle = this.scene.floorLight;
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 2;
          ctx.strokeRect(-24, -24, 48, 48);
          ctx.strokeRect(-14, -14, 28, 28);
        }
        ctx.restore();
      }
      ctx.globalCompositeOperation = 'lighter';
      const light = ctx.createRadialGradient(mid, mid, 40, mid, mid, mid * 1.15);
      light.addColorStop(0, this.scene.centerLight);
      light.addColorStop(1, 'transparent');
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, ARENA_SIZE, ARENA_SIZE);

      ctx.strokeStyle = this.scene.grid;
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = TILE; i < ARENA_SIZE; i += TILE) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i, ARENA_SIZE);
        ctx.moveTo(0, i);
        ctx.lineTo(ARENA_SIZE, i);
      }
      ctx.stroke();

      // 中心徽记
      ctx.strokeStyle = this.scene.railA;
      ctx.globalAlpha = 0.26;
      ctx.lineWidth = 3;
      for (const [radius, dash] of [[168, []], [150, [26, 14]], [84, []]] as Array<[number, number[]]>) {
        ctx.setLineDash(dash);
        ctx.beginPath();
        ctx.arc(mid, mid, radius, 0, TAU);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.strokeStyle = this.scene.railB;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(mid - 30, mid + 38);
      ctx.lineTo(mid - 30, mid - 38);
      ctx.lineTo(mid + 30, mid + 38);
      ctx.lineTo(mid + 30, mid - 38);
      ctx.stroke();

      // 四角警示斜纹，靠近边界时有感知
      ctx.lineWidth = 9;
      ctx.globalAlpha = 0.2;
      for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        ctx.save();
        ctx.translate(sx * ARENA_SIZE, sy * ARENA_SIZE);
        ctx.scale(sx ? -1 : 1, sy ? -1 : 1);
        ctx.beginPath();
        for (let i = 3; i < 8; i++) {
          ctx.moveTo(i * 22, 14);
          ctx.lineTo(14, i * 22);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 边缘向内的反光
      ctx.globalAlpha = 0.5;
      for (let side = 0; side < 4; side++) {
        ctx.save();
        ctx.translate(mid, mid);
        ctx.rotate((side * Math.PI) / 2);
        const edge = ctx.createLinearGradient(0, -mid, 0, -mid + 90);
        edge.addColorStop(0, side % 2 ? this.scene.edgeB : this.scene.edgeA);
        edge.addColorStop(1, 'transparent');
        ctx.fillStyle = edge;
        ctx.fillRect(-mid, -mid, ARENA_SIZE, 90);
        ctx.restore();
      }
    });
  }

  private glow(tone: Tone) {
    let image = this.glows.get(tone);
    if (!image) {
      image = layer(96, 96, ctx => {
        const g = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
        g.addColorStop(0, TONES[tone]);
        g.addColorStop(0.35, `${TONES[tone]}66`);
        g.addColorStop(1, `${TONES[tone]}00`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 96, 96);
      });
      this.glows.set(tone, image);
    }
    return image;
  }

  private drawGlow(tone: Tone, x: number, y: number, radius: number, alpha: number) {
    const { ctx } = this;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha;
    ctx.drawImage(this.glow(tone), x - radius, y - radius, radius * 2, radius * 2);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  private sprite(size: number, draw: (ctx: Ctx) => void): Sprite {
    const px = this.spritePx;
    return {
      size,
      image: layer(size * px, size * px, ctx => {
        ctx.setTransform(px, 0, 0, px, (size * px) / 2, (size * px) / 2);
        draw(ctx);
      })
    };
  }

  private enemySprite(kind: Exclude<EnemyKind, 'boss'>, radius: number, flash: boolean) {
    const key = kind + flash;
    let sprite = this.enemies.get(key);
    if (!sprite) {
      const tone = TONES[kind === 'mini' ? 'splitter' : kind];
      sprite = this.sprite(radius * 3 + 36, ctx => drawEnemyBody(ctx, kind, radius, tone, flash));
      this.enemies.set(key, sprite);
    }
    return sprite;
  }

  private shotSprite(tone: Tone, friendly: boolean) {
    const key = tone + friendly;
    let sprite = this.shots.get(key);
    if (!sprite) {
      sprite = this.sprite(48, ctx => {
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, friendly ? 18 : 17);
        g.addColorStop(0, TONES[tone]);
        g.addColorStop(1, `${TONES[tone]}00`);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = g;
        ctx.fillRect(-24, -24, 48, 48);
        ctx.globalAlpha = 1;
        if (friendly) {
          ctx.lineCap = 'round';
          for (const [color, width] of [[TONES[tone], 6], [TONES.white, 2.6]] as const) {
            ctx.strokeStyle = color;
            ctx.lineWidth = width;
            ctx.beginPath();
            ctx.moveTo(-9, 0);
            ctx.lineTo(7, 0);
            ctx.stroke();
          }
          return;
        }
        // 敌弹是白心红环的圆球，和细长的己方子弹一眼分开
        for (const [color, r] of [[SCENE.shadow, 8.5], [TONES[tone], 7.5], [TONES.white, 3.6]] as const) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, TAU);
          ctx.fill();
        }
      });
      this.shots.set(key, sprite);
    }
    return sprite;
  }

  private agentSprite() {
    this.agent ??= this.sprite(80, ctx => {
      const tone = TONES.player;
      ctx.lineJoin = ctx.lineCap = 'round';
      // 枪与双臂
      ctx.strokeStyle = tone;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-1, 14);
      ctx.lineTo(12, 7);
      ctx.moveTo(-1, -14);
      ctx.lineTo(15, 3);
      ctx.stroke();
      ctx.strokeStyle = TONES.white;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(9, 5);
      ctx.lineTo(27, 5);
      ctx.stroke();
      ctx.strokeStyle = SCENE.hullLight;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(13, 5);
      ctx.lineTo(24, 5);
      ctx.stroke();
      // 背后推进器
      ctx.fillStyle = TONES.chaser;
      for (const side of [-1, 1]) ctx.fillRect(-17, side * 6 - 2.5, 7, 5);
      // 躯干与肩甲
      ctx.shadowColor = tone;
      ctx.shadowBlur = 12 * ctx.getTransform().a;
      ctx.fillStyle = SCENE.hullLight;
      ctx.strokeStyle = tone;
      ctx.lineWidth = 2.4;
      polygon(ctx, [[5, -11], [8, 0], [5, 11], [-10, 9], [-12, 0], [-10, -9]]);
      ctx.fill();
      ctx.stroke();
      for (const side of [-1, 1]) {
        polygon(ctx, [[7, side * 10], [4, side * 19], [-8, side * 18], [-9, side * 9]]);
        ctx.fillStyle = tone;
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      // 头盔用深色，只有前方一条面罩发亮，不会看成一只眼睛
      polygon(ctx, [[9, -4], [9, 4], [3, 8], [-6, 7], [-8, 0], [-6, -7], [3, -8]]);
      ctx.fillStyle = SCENE.hull;
      ctx.fill();
      ctx.strokeStyle = TONES.white;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.strokeStyle = tone;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(3.5, -5);
      ctx.lineTo(6, 0);
      ctx.lineTo(3.5, 5);
      ctx.stroke();
    });
    return this.agent;
  }

  private stamp(sprite: Sprite, x: number, y: number, angle: number, alpha = 1, zoom = 1) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;
    const size = sprite.size * zoom;
    ctx.drawImage(sprite.image, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  private shadow(x: number, y: number, r: number) {
    const { ctx } = this;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = SCENE.shadow;
    ctx.beginPath();
    ctx.ellipse(x + 3, y + r * 0.72, r * 1.02, r * 0.66, 0, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  private ring(x: number, y: number, r: number, color: string, width: number, alpha: number, from = 0, to = TAU) {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), from, to);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** 冲撞通道：整条会被撞到的范围，进度填满即出手。 */
  private lane(x: number, y: number, angle: number, length: number, half: number, progress: number, color: string) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(0, -half, length, half * 2);
    ctx.globalAlpha = 0.3;
    ctx.fillRect(0, -half, length * progress, half * 2);
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -half);
    ctx.lineTo(length, -half);
    ctx.moveTo(0, half);
    ctx.lineTo(length, half);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let d = 50; d < length - 10; d += 46) {
      ctx.moveTo(d, -half * 0.45);
      ctx.lineTo(d + 13, 0);
      ctx.lineTo(d, half * 0.45);
    }
    ctx.stroke();
    ctx.restore();
  }

  draw(engine: ArenaEngine, options: { reducedMotion: boolean; joystick: JoystickVisual | null }) {
    const { ctx, scale, width, height, dpr } = this;
    const shake = options.reducedMotion ? 0 : engine.shakeAmount * 0.7;
    // 用两条不同频率的正弦代替随机抖动，晃得干脆又不糊
    const camX = engine.camX + Math.sin(engine.time * 71) * shake;
    const camY = engine.camY + Math.cos(engine.time * 57) * shake;
    const viewW = width / scale, viewH = height / scale;
    const left = camX - viewW / 2, top = camY - viewH / 2;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = SCENE.sky;
    ctx.fillRect(0, 0, width, height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, -left * dpr * scale, -top * dpr * scale);
    const inView = (x: number, y: number, r: number) => x > left - r && x < left + viewW + r && y > top - r && y < top + viewH + r;

    this.drawGround(left, top, viewW, viewH);

    for (const f of engine.slowFields) this.drawSlowField(f, engine.time);
    for (const z of engine.zones) {
      const progress = 1 - z.timer / z.duration;
      ctx.fillStyle = TONES.danger;
      ctx.globalAlpha = 0.14;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 0.34;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius * progress, 0, TAU);
      ctx.fill();
      this.ring(z.x, z.y, z.radius, TONES.danger, 3, 0.95);
      this.ring(z.x, z.y, z.radius - 8, TONES.white, 1.5, 0.35);
    }
    for (const portal of engine.portals) if (inView(portal.x, portal.y, 120)) this.drawPortal(portal, engine.time);
    this.drawTelegraphs(engine);

    // 影子统一画在实体下面，角色和敌人像是悬在地板上
    for (const t of engine.turrets) this.shadow(t.x, t.y, 14);
    for (const e of engine.enemies) if (inView(e.x, e.y, 80)) this.shadow(e.x, e.y, e.radius);
    if (engine.phase !== 'gameover') this.shadow(engine.player.x, engine.player.y, PLAYER_RADIUS);

    for (const pk of engine.pickups) this.drawPickup(pk);
    for (const t of engine.turrets) this.drawTurret(t);
    this.drawPlayer(engine, options.reducedMotion);
    for (const e of engine.enemies) {
      if (!inView(e.x, e.y, 80)) continue;
      if (e.kind === 'boss') {
        if (engine.boss) this.drawBoss(engine.boss, engine.time);
        continue;
      }
      const lift = Math.sin(engine.time * 5 + e.id) * 1.5 - 3;
      if (e.state === 'windup') this.drawGlow(e.kind as Tone, e.x, e.y, e.radius * 2.6, 0.55);
      this.stamp(this.enemySprite(e.kind, e.radius, e.hitFlash > 0.45), e.x, e.y + lift, e.angle, e.stun > 0 ? 0.65 : 1);
      if (e.hp < e.maxHp) {
        const w = e.radius * 1.7;
        ctx.fillStyle = SCENE.shadow;
        ctx.fillRect(e.x - w / 2 - 1, e.y - e.radius - 16, w + 2, 5);
        ctx.fillStyle = TONES[e.kind === 'mini' ? 'splitter' : e.kind];
        ctx.fillRect(e.x - w / 2, e.y - e.radius - 15, w * Math.max(0, e.hp / e.maxHp), 3);
      }
    }
    if (engine.target && engine.phase === 'playing') this.drawLock(engine.target.x, engine.target.y - 3, engine.target.radius + 9);
    for (const beam of engine.beams) this.drawBeam(beam);
    for (const b of engine.bullets) {
      if (inView(b.x, b.y, 24)) this.stamp(this.shotSprite(b.tone, b.friendly), b.x, b.y, Math.atan2(b.vy, b.vx), 1, b.radius / (b.friendly ? 5 : 6));
    }

    ctx.globalCompositeOperation = 'lighter';
    for (const wave of engine.shockwaves) {
      const alpha = Math.max(0, wave.life / wave.maxLife);
      this.ring(wave.x, wave.y, wave.radius, TONES[wave.tone], 2 + alpha * 9, alpha * 0.75);
    }
    ctx.lineCap = 'round';
    for (const pt of engine.particles) {
      const alpha = pt.life / pt.maxLife;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = TONES[pt.tone];
      ctx.lineWidth = pt.size * (0.5 + alpha * 0.7);
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.045 - 0.1, pt.y - pt.vy * 0.045);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const text of engine.texts) {
      const age = 1 - text.life / text.maxLife;
      ctx.globalAlpha = Math.min(1, (1 - age) * 2.2);
      // 小屏整体缩小，字号要反向补偿才读得清
      ctx.font = canvasFont((text.size * (age < 0.12 ? 0.7 + age * 3.4 : 1)) / Math.min(1, scale), 700);
      ctx.strokeStyle = SCENE.shadow;
      ctx.lineWidth = 4;
      ctx.strokeText(text.text, text.x, text.y);
      ctx.fillStyle = TONES[text.tone];
      ctx.fillText(text.text, text.x, text.y);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    if (this.vignette) ctx.drawImage(this.vignette, 0, 0, width, height);
    if (this.hurt) {
      const low = engine.phase === 'playing' && engine.player.hp === 1 ? 0.45 : 0;
      ctx.globalAlpha = Math.max(engine.hurtFlash * 0.9, low);
      if (ctx.globalAlpha > 0) ctx.drawImage(this.hurt, 0, 0, width, height);
      ctx.globalAlpha = 1;
    }
    if (engine.phase === 'playing') this.drawEdgeArrows(engine, left, top);
    if (options.joystick?.active) this.drawJoystick(options.joystick);
  }

  private drawGround(left: number, top: number, viewW: number, viewH: number) {
    const { ctx } = this;
    if (left < 0 || top < 0 || left + viewW > ARENA_SIZE || top + viewH > ARENA_SIZE) {
      // 场地外是远处的城市，移动得更慢，平台像悬在高空
      if (this.city) {
        const size = 480, shiftX = left * 0.62, shiftY = top * 0.62;
        const startX = Math.floor((left - shiftX) / size) * size + shiftX;
        const startY = Math.floor((top - shiftY) / size) * size + shiftY;
        for (let y = startY; y < top + viewH; y += size) for (let x = startX; x < left + viewW; x += size) ctx.drawImage(this.city, x, y, size, size);
      }
      const cliff = ctx.createLinearGradient(0, ARENA_SIZE, 0, ARENA_SIZE + CLIFF);
      cliff.addColorStop(0, this.scene.cliff);
      cliff.addColorStop(1, `${this.scene.sky}00`);
      ctx.fillStyle = cliff;
      ctx.fillRect(0, ARENA_SIZE, ARENA_SIZE, CLIFF);
      ctx.fillStyle = this.scene.railA;
      for (let x = 30; x < ARENA_SIZE; x += 60) {
        ctx.globalAlpha = x % 120 === 30 ? 0.55 : 0.2;
        ctx.fillRect(x, ARENA_SIZE + 12, 26, 3);
        ctx.globalAlpha *= 0.4;
        ctx.fillRect(x + 11, ARENA_SIZE + 20, 4, 44);
      }
      ctx.globalAlpha = 1;
    }
    if (this.floor) {
      const x = Math.max(0, left), y = Math.max(0, top);
      const w = Math.min(ARENA_SIZE, left + viewW) - x, h = Math.min(ARENA_SIZE, top + viewH) - y;
      const px = this.floor.width / ARENA_SIZE;
      if (w > 0 && h > 0) ctx.drawImage(this.floor, x * px, y * px, w * px, h * px, x, y, w, h);
    }

    // 上沿护栏立起来，下沿露出侧面，形成俯视的高低差
    if (top < 4) {
      const wall = ctx.createLinearGradient(0, -46, 0, 0);
      wall.addColorStop(0, `${this.scene.railA}00`);
      wall.addColorStop(1, `${this.scene.railA}55`);
      ctx.fillStyle = wall;
      ctx.fillRect(0, -46, ARENA_SIZE, 46);
      ctx.fillStyle = this.scene.railA;
      ctx.globalAlpha = 0.6;
      for (let x = 0; x <= ARENA_SIZE; x += TILE) ctx.fillRect(x - 1.5, -44, 3, 44);
      ctx.globalAlpha = 1;
    }
    // 发光边线用三层不同粗细叠出来，不用 shadowBlur
    for (const [w, alpha] of [[16, 0.12], [8, 0.25], [3, 1]]) {
      ctx.globalAlpha = alpha;
      ctx.lineWidth = w;
      ctx.lineCap = 'square';
      for (const [color, x1, y1, x2, y2] of [
        [this.scene.railA, 0, 0, ARENA_SIZE, 0], [this.scene.railA, 0, ARENA_SIZE, ARENA_SIZE, ARENA_SIZE],
        [this.scene.railB, 0, 0, 0, ARENA_SIZE], [this.scene.railB, ARENA_SIZE, 0, ARENA_SIZE, ARENA_SIZE]
      ] as const) {
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawSlowField(f: ArenaEngine['slowFields'][number], time: number) {
    const { ctx } = this;
    const fade = Math.min(1, f.life / 0.6, (f.maxLife - f.life) / 0.2);
    this.drawGlow('slow', f.x, f.y, f.radius * 1.15, 0.16 * fade);
    ctx.globalAlpha = 0.13 * fade;
    ctx.fillStyle = TONES.slow;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.radius, 0, TAU);
    ctx.fill();
    this.ring(f.x, f.y, f.radius, TONES.slow, 3, 0.9 * fade);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      this.ring(f.x, f.y, f.radius - 10, TONES.white, 3, 0.4 * fade, a, a + 0.03);
    }
    ctx.globalAlpha = 0.6 * fade;
    ctx.strokeStyle = TONES.slow;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [speed, length] of [[0.4, 0.42], [2.6, 0.66]]) {
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x + Math.cos(time * speed) * f.radius * length, f.y + Math.sin(time * speed) * f.radius * length);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawPortal(portal: ArenaEngine['portals'][number], time: number) {
    const progress = 1 - portal.timer / portal.duration;
    const boss = portal.kind === 'boss';
    const tone: Tone = portal.kind === 'mini' ? 'splitter' : portal.kind;
    const r = boss ? 74 : 26;
    this.drawGlow(tone, portal.x, portal.y, r * 1.9, 0.25 + progress * 0.45);
    this.ring(portal.x, portal.y, r, TONES[tone], 2.5, 0.8);
    this.ring(portal.x, portal.y, r * (2.1 - progress * 1.1), TONES[tone], 2, progress);
    for (let i = 0; i < 4; i++) {
      const a = time * 3 + (i * TAU) / 4;
      this.ring(portal.x, portal.y, r + 7, TONES[tone], 4, 0.9, a, a + 0.5);
    }
    if (portal.kind !== 'boss') this.stamp(this.enemySprite(portal.kind, 16, false), portal.x, portal.y, -Math.PI / 2, 0.2 + progress * 0.5, 0.4 + progress * 0.5);
  }

  private drawTelegraphs(engine: ArenaEngine) {
    const { ctx } = this;
    for (const e of engine.enemies) {
      if (e.state !== 'windup') continue;
      if (e.kind === 'charger') this.lane(e.x, e.y, e.attackAngle, 320, e.radius, 1 - e.stateTimer / 0.7, TONES.danger);
      else if (e.kind === 'sniper') {
        const locked = e.stateTimer <= 0.22;
        const x2 = e.x + Math.cos(e.attackAngle) * 720, y2 = e.y + Math.sin(e.attackAngle) * 720;
        ctx.strokeStyle = TONES.danger;
        if (locked) this.line(e.x, e.y, x2, y2, 12, 0.22);
        this.line(e.x, e.y, x2, y2, locked ? 3 : 1.6, locked ? 1 : 0.6);
      }
    }
    const boss = engine.boss;
    if (!boss || boss.phase !== 'windup') return;
    const { x, y, radius } = boss.body;
    const progress = 1 - boss.timer / boss.duration;
    ctx.strokeStyle = TONES.danger;
    if (boss.pattern === 'charge') this.lane(x, y, boss.angle, 470, radius, progress, TONES.danger);
    else if (boss.pattern === 'fan') {
      ctx.fillStyle = TONES.danger;
      ctx.globalAlpha = 0.1 + progress * 0.12;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, 420, boss.angle - 0.6, boss.angle + 0.6);
      ctx.fill();
      for (const a of fanAngles(boss)) this.ray(x, y, boss.angle + a, radius, 420, 2, 0.45 + progress * 0.5);
    } else if (boss.pattern === 'ring') {
      const count = ringCount(boss);
      for (let k = 0; k < count; k++) this.ray(x, y, boss.angle + (k * TAU) / count, radius, radius + 60 + progress * 190, 2, 0.35 + progress * 0.6);
    } else if (boss.pattern === 'spiral') {
      const arms = boss.enraged ? 3 : 2;
      ctx.lineWidth = 4;
      ctx.globalAlpha = 0.35 + progress * 0.6;
      for (let k = 0; k < arms; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 26; i++) {
          const a = boss.angle + (k * TAU) / arms - i * 0.09, r = radius + i * 9 * progress;
          ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    this.ring(x, y, radius + 14, TONES.danger, 5, 0.9, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
  }

  private line(x1: number, y1: number, x2: number, y2: number, width: number, alpha: number) {
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private ray(x: number, y: number, angle: number, from: number, to: number, width: number, alpha: number) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    this.line(x + cos * from, y + sin * from, x + cos * to, y + sin * to, width, alpha);
  }

  private drawPickup(pk: ArenaEngine['pickups'][number]) {
    const { ctx } = this;
    const heal = pk.kind === 'heal';
    const alpha = pk.life < 2 ? 0.4 + 0.6 * Math.abs(Math.sin(pk.life * 9)) : 1;
    const y = pk.y + Math.sin(pk.phase) * 3;
    this.drawGlow(heal ? 'heal' : 'gold', pk.x, y, heal ? 34 : 16, 0.6 * alpha);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = heal ? TONES.heal : TONES.gold;
    if (heal) {
      ctx.fillRect(pk.x - 4, y - 11, 8, 22);
      ctx.fillRect(pk.x - 11, y - 4, 22, 8);
    } else {
      polygon(ctx, [[pk.x, y - 6], [pk.x + 4.5, y], [pk.x, y + 6], [pk.x - 4.5, y]]);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawTurret(t: ArenaEngine['turrets'][number]) {
    const { ctx } = this;
    this.drawGlow('heal', t.x, t.y, 36, 0.3);
    this.ring(t.x, t.y, 19, TONES.heal, 2.5, 0.8, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0, t.life / t.maxLife));
    ctx.save();
    ctx.translate(t.x, t.y - 3);
    ctx.fillStyle = SCENE.hull;
    ctx.strokeStyle = TONES.heal;
    ctx.lineWidth = 2.4;
    star(ctx, 3, 13, 12, 0);
    ctx.fill();
    ctx.stroke();
    ctx.rotate(t.angle);
    ctx.fillStyle = TONES.heal;
    ctx.fillRect(2, -3, 17, 6);
    ctx.fillStyle = TONES.white;
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  private drawPlayer(engine: ArenaEngine, still: boolean) {
    const { ctx } = this;
    const p = engine.player;
    if (engine.phase === 'gameover') return;
    const sprite = this.agentSprite();
    const over = engine.overdriveTimer > 0;
    this.drawGlow(over ? 'gold' : 'player', p.x, p.y, over ? 190 : 150, over ? 0.3 : 0.2);
    for (const image of engine.afterimages) this.stamp(sprite, image.x, image.y - 3, image.angle, (image.life / image.maxLife) * 0.4, AGENT_ZOOM);

    // 脚下的环就是冲刺冷却，不用挪开视线看按钮
    const ready = p.dashCooldown <= 0;
    this.ring(p.x, p.y + 4, 25, TONES.player, 2, 0.2);
    this.ring(p.x, p.y + 4, 25, over ? TONES.gold : TONES.player, ready ? 2.6 : 2, ready ? 0.85 : 0.55, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - p.dashCooldown / p.dashMaxCooldown));

    const blink = p.invulnTimer > 0 && p.dashTimer <= 0 && engine.clearTimer <= 0;
    const alpha = blink ? (still ? 0.6 : 0.45 + 0.4 * Math.sin(engine.time * 30)) : 1;
    if (p.dashTimer > 0) {
      const a = Math.atan2(p.dashDirY, p.dashDirX);
      this.drawGlow('player', p.x, p.y, 60, 0.8);
      ctx.lineCap = 'round';
      this.ring(p.x, p.y, 34, TONES.white, 4, 0.8, a - 0.8, a + 0.8);
    }
    this.stamp(sprite, p.x, p.y - 3, p.aimAngle, alpha, AGENT_ZOOM);
  }

  private drawLock(x: number, y: number, r: number) {
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      this.ring(x, y, r, TONES.player, 2, 0.75, a - 0.22, a + 0.22);
    }
  }

  private drawBeam(beam: ArenaEngine['beams'][number]) {
    const { ctx } = this;
    const alpha = Math.max(0, beam.life / beam.maxLife);
    ctx.save();
    ctx.translate(beam.x, beam.y);
    ctx.rotate(beam.angle);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const [color, w, a] of [[TONES.beam, 1.5, 0.2], [TONES.beam, 0.8, 0.5], [TONES.white, 0.3, 0.95]] as const) {
      ctx.globalAlpha = a * alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = beam.width * w * (0.35 + alpha * 0.65);
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(beam.length, 0);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBoss(boss: BossState, time: number) {
    const { ctx } = this;
    const { x, y, radius: r, angle, hitFlash } = boss.body;
    const tone = boss.enraged ? TONES.danger : TONES.boss;
    this.drawGlow(boss.enraged ? 'danger' : 'boss', x, y, r * 2.7, 0.42 + Math.sin(time * 5) * 0.08);
    ctx.save();
    ctx.translate(x, y - 6);
    ctx.lineJoin = 'round';
    const plate = (fill: string, width: number) => {
      ctx.fillStyle = hitFlash > 0.6 ? TONES.boss : fill;
      ctx.fill();
      ctx.strokeStyle = tone;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    ctx.rotate(angle);
    // 三个 Boss 外壳不同：齿轮、三刃、花瓣
    if (boss.type === 0) star(ctx, 8, r * 1.12, r * 0.86);
    else if (boss.type === 1) star(ctx, 3, r * 1.4, r * 0.62);
    else star(ctx, 5, r * 1.18, r * 0.7);
    plate(SCENE.hull, 4);
    ctx.rotate(-angle * 2.4);
    star(ctx, boss.type === 1 ? 3 : 4, r * 0.72, r * 0.5);
    plate(SCENE.hullLight, 2.5);
    ctx.restore();

    // 眼睛始终盯着蓄力方向
    const look = boss.phase === 'windup' ? boss.angle : Math.atan2(boss.body.vy, boss.body.vx);
    ctx.fillStyle = SCENE.shadow;
    ctx.beginPath();
    ctx.arc(x, y - 6, r * 0.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(x + Math.cos(look) * r * 0.12, y - 6 + Math.sin(look) * r * 0.12, r * 0.26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = TONES.white;
    ctx.beginPath();
    ctx.arc(x + Math.cos(look) * r * 0.17, y - 6 + Math.sin(look) * r * 0.17, r * 0.12, 0, TAU);
    ctx.fill();
  }

  private drawEdgeArrows(engine: ArenaEngine, left: number, top: number) {
    const { ctx, width, height, scale } = this;
    const pad = 14, padTop = 70, midX = width / 2, midY = (padTop + height - pad) / 2;
    const halfW = midX - pad, halfH = (height - pad - padTop) / 2;
    let shown = 0;
    for (const e of engine.enemies) {
      const sx = (e.x - left) * scale, sy = (e.y - top) * scale;
      if (sx > -6 && sx < width + 6 && sy > -6 && sy < height + 6) continue;
      if (++shown > 8) break;
      const angle = Math.atan2(sy - midY, sx - midX);
      const reach = Math.min(halfW / Math.max(1e-4, Math.abs(Math.cos(angle))), halfH / Math.max(1e-4, Math.abs(Math.sin(angle))));
      ctx.save();
      ctx.translate(midX + Math.cos(angle) * reach, midY + Math.sin(angle) * reach);
      ctx.rotate(angle);
      ctx.fillStyle = TONES[e.kind === 'mini' ? 'splitter' : e.kind];
      ctx.globalAlpha = 0.9;
      polygon(ctx, [[9, 0], [-5, 7], [-1, 0], [-5, -7]]);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawJoystick(j: JoystickVisual) {
    const { ctx } = this;
    ctx.fillStyle = SCENE.shadow;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(j.originX, j.originY, j.radius, 0, TAU);
    ctx.fill();
    this.ring(j.originX, j.originY, j.radius, TONES.player, 2, 0.55);
    this.drawGlow('player', j.knobX, j.knobY, 40, 0.5);
    ctx.fillStyle = TONES.player;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(j.knobX, j.knobY, 20, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}
