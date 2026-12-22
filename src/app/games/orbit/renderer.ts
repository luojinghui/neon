import { canvasFont } from '../canvasFont';
import { BLOCK_HALF, FADE_IN, HORIZON, LANE_RADIUS, TAU, type ItemKind, type OrbitEngine } from './engine';
import { angleOf, type OrbitFx } from './fx';
import { SPACE } from './palette';

const LANE_WIDTH = 0.225;
const PLANET = 0.385;
const METER = 0.44;
const GATE_CELLS = 6;

export interface View { x: number; y: number; unit: number }
export interface Caption { value: string; label: string; strong?: boolean }

/** 把圆环放进给定区域的正中。 */
export function fitView(left: number, top: number, width: number, height: number): View {
  return { x: left + width / 2, y: top + height / 2, unit: Math.max(40, Math.min(width, height) / 2 - 6) };
}

function layer(width: number, height: number, dpr: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  return { canvas, ctx };
}

function ring(ctx: CanvasRenderingContext2D, radius: number, from = 0, to = TAU) {
  ctx.beginPath();
  ctx.arc(0, 0, radius, from, to);
}

function starPath(ctx: CanvasRenderingContext2D, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? radius * 0.5 : radius;
    const a = (i / 10) * TAU - Math.PI / 2;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

function drawStar(ctx: CanvasRenderingContext2D, size: number) {
  starPath(ctx, size);
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.34;
  ctx.strokeStyle = SPACE.starEdge;
  ctx.stroke();
  ctx.fillStyle = SPACE.star;
  ctx.fill();
}

function shieldPath(ctx: CanvasRenderingContext2D, s: number) {
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.45, -s * 0.72, s * 0.86, -s * 0.7);
  ctx.quadraticCurveTo(s * 0.92, s * 0.5, 0, s);
  ctx.quadraticCurveTo(-s * 0.92, s * 0.5, -s * 0.86, -s * 0.7);
  ctx.quadraticCurveTo(-s * 0.45, -s * 0.72, 0, -s);
  ctx.closePath();
}

function drawShield(ctx: CanvasRenderingContext2D, size: number) {
  shieldPath(ctx, size * 1.12);
  ctx.fillStyle = SPACE.shield;
  ctx.fill();
  shieldPath(ctx, size * 0.78);
  ctx.fillStyle = SPACE.shieldMark;
  ctx.fill();
  ctx.fillStyle = SPACE.shield;
  const arm = size * 0.14;
  ctx.fillRect(-arm, -size * 0.42, arm * 2, size * 0.84);
  ctx.fillRect(-size * 0.42, -arm - size * 0.04, size * 0.84, arm * 2);
}

/** 占满整条跑道的墙，原点是圆心，墙的中点朝向 0 弧度。 */
function drawBlock(ctx: CanvasRenderingContext2D, radius: number, width: number, half: number, smash: boolean) {
  const inner = radius - width / 2, outer = radius + width / 2;
  const trim = (width * 0.16) / radius;
  const wall = (pad: number) => {
    ctx.beginPath();
    ctx.arc(0, 0, outer - pad, -half + trim, half - trim);
    ctx.arc(0, 0, inner + pad, half - trim, -half + trim, true);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  wall(width * 0.16);
  ctx.lineWidth = width * 0.32;
  ctx.strokeStyle = ctx.fillStyle = smash ? SPACE.smash : SPACE.block;
  ctx.stroke();
  ctx.fill();
  ctx.lineCap = 'round';
  // 朝圆外一侧的亮边，让墙有厚度
  ctx.lineWidth = width * 0.09;
  ctx.strokeStyle = smash ? SPACE.smashTop : SPACE.blockTop;
  ring(ctx, outer - width * 0.09, -half + trim * 1.3, half - trim * 1.3);
  ctx.stroke();
  ctx.strokeStyle = smash ? SPACE.smashMark : SPACE.blockMark;
  ctx.lineWidth = width * 0.13;
  ctx.beginPath();
  if (smash) {
    // 裂纹：能撞碎
    ctx.moveTo(inner + width * 0.12, -half * radius * 0.42);
    ctx.lineTo(radius - width * 0.08, half * radius * 0.12);
    ctx.lineTo(radius + width * 0.06, -half * radius * 0.2);
    ctx.lineTo(outer - width * 0.22, half * radius * 0.42);
  } else {
    // 叉号：不能碰
    const arm = width * 0.19;
    ctx.moveTo(radius - arm, -arm);
    ctx.lineTo(radius + arm, arm);
    ctx.moveTo(radius - arm, arm);
    ctx.lineTo(radius + arm, -arm);
  }
  ctx.stroke();
}

/** 开始界面的图例，和场上用同一套画法。 */
export function drawGlyph(ctx: CanvasRenderingContext2D, kind: ItemKind, size: number) {
  ctx.save();
  ctx.translate(size / 2, size / 2);
  if (kind === 'star') drawStar(ctx, size * 0.4);
  else if (kind === 'shield') drawShield(ctx, size * 0.42);
  else {
    ctx.rotate(-Math.PI / 2);
    ctx.translate(-size * 3, 0);
    drawBlock(ctx, size * 3, size * 0.82, 0.16, false);
  }
  ctx.restore();
}

function drawShip(ctx: CanvasRenderingContext2D, s: number) {
  // 机头朝 +x
  ctx.beginPath();
  ctx.moveTo(-s * 0.5, 0);
  ctx.lineTo(-s * 0.95, -s * 0.86);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.72, s * 0.5, -s * 0.2);
  ctx.lineTo(s * 0.5, s * 0.2);
  ctx.quadraticCurveTo(-s * 0.1, s * 0.72, -s * 0.95, s * 0.86);
  ctx.closePath();
  ctx.fillStyle = SPACE.shipWing;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 1.15, 0);
  ctx.quadraticCurveTo(s * 0.5, -s * 0.5, -s * 0.72, -s * 0.32);
  ctx.quadraticCurveTo(-s * 0.5, 0, -s * 0.72, s * 0.32);
  ctx.quadraticCurveTo(s * 0.5, s * 0.5, s * 1.15, 0);
  ctx.fillStyle = SPACE.ship;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(s * 0.28, 0, s * 0.27, s * 0.15, 0, 0, TAU);
  ctx.fillStyle = SPACE.shipCore;
  ctx.fill();
}

export class OrbitRenderer {
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private sky: HTMLCanvasElement | null = null;
  private disc: HTMLCanvasElement | null = null;
  private discUnit = 0;
  private glows = new Map<string, HTMLCanvasElement>();
  private sprites = new Map<string, HTMLCanvasElement>();

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  /** 静止的画面先画成图层，每帧只贴图。 */
  resize(width: number, height: number, dpr: number, unit: number) {
    this.width = width;
    this.height = height;
    this.dpr = dpr;
    this.sky = this.paintSky();
    this.discUnit = unit;
    this.disc = this.paintDisc(unit);
    this.sprites.clear();
  }

  /** 图形由描边和填充叠成，直接带透明度画会露出叠层，先合成一张再整体淡入。 */
  private stamp(key: string, side: number, paint: (ctx: CanvasRenderingContext2D) => void) {
    let image = this.sprites.get(key);
    if (!image) {
      const made = layer(side, side, this.dpr);
      made.ctx.translate(side / 2, side / 2);
      paint(made.ctx);
      image = made.canvas;
      this.sprites.set(key, image);
    }
    return image;
  }

  private paintSky() {
    const { canvas, ctx } = layer(this.width, this.height, this.dpr);
    const fill = ctx.createLinearGradient(0, 0, this.width * 0.3, this.height);
    SPACE.sky.forEach((color, i) => fill.addColorStop(i / 2, color));
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.fillStyle = SPACE.dust;
    // 固定种子，换尺寸时星空不乱跳
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const count = Math.round((this.width * this.height) / 4200);
    for (let i = 0; i < count; i++) {
      ctx.globalAlpha = 0.12 + next() * 0.4;
      ctx.beginPath();
      ctx.arc(next() * this.width, next() * this.height, 0.4 + next() ** 3 * 1.3, 0, TAU);
      ctx.fill();
    }
    return canvas;
  }

  private paintDisc(unit: number) {
    const { canvas, ctx } = layer(unit * 2, unit * 2, this.dpr);
    ctx.translate(unit, unit);
    LANE_RADIUS.forEach(lane => {
      ring(ctx, lane * unit);
      ctx.lineWidth = LANE_WIDTH * unit;
      ctx.strokeStyle = SPACE.lane;
      ctx.stroke();
      // 路面刻度，跑动时给出速度感
      ctx.lineWidth = LANE_WIDTH * unit * 0.12;
      ctx.strokeStyle = SPACE.laneEdge;
      ctx.globalAlpha = 0.5;
      const dash = (TAU * lane * unit) / 48;
      ctx.setLineDash([dash * 0.4, dash * 0.6]);
      ring(ctx, lane * unit);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.lineWidth = Math.max(1.5, unit * 0.009);
      for (const side of [-1, 1]) {
        ring(ctx, (lane + (side * LANE_WIDTH) / 2) * unit - side * ctx.lineWidth * 0.5);
        ctx.stroke();
      }
    });
    const fill = ctx.createRadialGradient(-unit * 0.14, -unit * 0.18, unit * 0.04, 0, 0, PLANET * unit);
    SPACE.planet.forEach((color, i) => fill.addColorStop(i / 2, color));
    ctx.save();
    ring(ctx, PLANET * unit);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.clip();
    ctx.rotate(-0.35);
    ctx.strokeStyle = SPACE.planetBand;
    ctx.globalAlpha = 0.13;
    [[-0.24, 0.05], [-0.13, 0.02], [0.2, 0.07], [0.31, 0.02]].forEach(([y, w]) => {
      ctx.lineWidth = w * unit;
      ctx.beginPath();
      ctx.ellipse(0, y * unit - unit * 0.1, unit * 0.55, unit * 0.1, 0, 0, Math.PI);
      ctx.stroke();
    });
    ctx.restore();
    return canvas;
  }

  private glow(color: string) {
    let image = this.glows.get(color);
    if (!image) {
      const made = layer(64, 64, 1);
      const fill = made.ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      fill.addColorStop(0, color);
      fill.addColorStop(1, `${color}00`);
      made.ctx.fillStyle = fill;
      made.ctx.fillRect(0, 0, 64, 64);
      image = made.canvas;
      this.glows.set(color, image);
    }
    return image;
  }

  private shine(color: string, x: number, y: number, radius: number, alpha: number) {
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(this.glow(color), x - radius, y - radius, radius * 2, radius * 2);
    this.ctx.globalAlpha = 1;
  }

  draw(engine: OrbitEngine, fx: OrbitFx, view: View, caption: Caption, time: number) {
    const { ctx } = this;
    if (!this.sky || !this.disc) return;
    const u = view.unit;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.sky, 0, 0, this.width, this.height);

    ctx.save();
    const shake = fx.reduced ? 0 : fx.shake ** 2 * u * 0.03;
    ctx.translate(view.x + Math.sin(time * 71) * shake, view.y + Math.cos(time * 83) * shake);
    ctx.drawImage(this.disc, -u, -u, u * 2, u * 2);

    LANE_RADIUS.forEach((lane, i) => {
      ctx.globalAlpha = fx.laneLight[i] * 0.42;
      ctx.strokeStyle = SPACE.laneLit;
      ctx.lineWidth = LANE_WIDTH * u;
      ring(ctx, lane * u);
      ctx.stroke();
    });
    ctx.globalAlpha = 1;

    this.drawBurstRoad(engine, u, time, fx.reduced);
    this.drawTrail(engine, fx, u);
    this.drawItems(engine, u, time, fx.reduced);
    if (engine.phase !== 'over') this.drawPlayer(engine, u, time, fx.reduced);
    this.drawMeter(engine, fx, u, time);
    this.drawCaption(engine, fx, u, caption);
    this.drawFx(fx, u);
    ctx.restore();

    if (fx.flash > 0) {
      ctx.globalAlpha = fx.flash * 0.6;
      ctx.fillStyle = fx.flashColor;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.globalAlpha = 1;
    }
  }

  /** 爆发路段铺成金色，终点画一道格子线，无敌到哪里为止一眼可见。 */
  private drawBurstRoad(engine: OrbitEngine, u: number, time: number, reduced: boolean) {
    if (!engine.bursting) return;
    const { ctx } = this;
    const left = engine.burstEnd - engine.pos;
    const from = angleOf(engine.pos);
    const ending = left < engine.speed * 1.2;
    ctx.globalAlpha = ending && !reduced ? 0.55 + 0.35 * Math.sin(time * 26) : 0.88;
    ctx.strokeStyle = SPACE.burstRoad;
    ctx.lineWidth = LANE_WIDTH * u;
    LANE_RADIUS.forEach(lane => {
      ring(ctx, lane * u, from, from + Math.min(left, HORIZON));
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    if (left > HORIZON) return;
    const end = from + left;
    const inner = LANE_RADIUS[0] - LANE_WIDTH / 2, outer = LANE_RADIUS[1] + LANE_WIDTH / 2;
    const cell = ((outer - inner) / GATE_CELLS) * u;
    ctx.save();
    ctx.rotate(end);
    ctx.globalAlpha = Math.min(1, (HORIZON - left) / FADE_IN);
    for (let i = 0; i < GATE_CELLS; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = (i + j) % 2 ? SPACE.meter : SPACE.text;
        ctx.fillRect(inner * u + i * cell, (j - 1) * cell * 0.6, cell, cell * 0.6);
      }
    }
    ctx.restore();
  }

  private drawTrail(engine: OrbitEngine, fx: OrbitFx, u: number) {
    const { ctx } = this;
    const { trail } = fx;
    const count = trail.length;
    if (count < 2) return;
    const head = trail[count - 1].pos;
    const span = Math.max(0.3, head - trail[0].pos);
    const burst = engine.bursting;
    ctx.fillStyle = burst ? SPACE.burst : SPACE.trail;
    ctx.globalAlpha = 0.3;
    // 三条长短不一的尾焰叠起来，越靠近飞船越亮，没有分段接缝
    for (const reach of [1, 0.62, 0.32]) {
      const from = trail.findIndex(point => head - point.pos <= span * reach);
      if (count - from < 2) continue;
      ctx.beginPath();
      for (const side of [1, -1]) {
        for (let n = from; n < count; n++) {
          const point = trail[side === 1 ? n : count - 1 - (n - from)];
          const near = 1 - (head - point.pos) / (span * reach);
          const radius = (point.radius + side * near * (burst ? 0.056 : 0.036)) * u;
          const angle = angleOf(point.pos);
          ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        }
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawItems(engine: OrbitEngine, u: number, time: number, reduced: boolean) {
    const { ctx } = this;
    // 远的先画，近的压在上面
    for (let i = engine.items.length - 1; i >= 0; i--) {
      const item = engine.items[i];
      const ahead = item.pos - engine.pos;
      if (ahead > HORIZON || ahead < -0.42) continue;
      const shown = Math.min(1, (HORIZON - ahead) / FADE_IN, (ahead + 0.42) / 0.26);
      const lane = LANE_RADIUS[item.lane] * u;
      const angle = angleOf(item.pos);
      const base = this.discUnit;
      const side = base * 0.32;
      const smash = item.kind === 'block' && engine.bursting && item.pos < engine.burstEnd;
      const image = this.stamp(`${item.kind}${item.kind === 'block' ? item.lane : ''}${smash}`, side, art => {
        if (item.kind === 'star') drawStar(art, base * 0.07);
        else if (item.kind === 'shield') drawShield(art, base * 0.08);
        else {
          art.translate(-LANE_RADIUS[item.lane] * base, 0);
          drawBlock(art, LANE_RADIUS[item.lane] * base, LANE_WIDTH * base * 0.86, BLOCK_HALF, smash);
        }
      });
      ctx.save();
      ctx.translate(Math.cos(angle) * lane, Math.sin(angle) * lane);
      let scale = (u / base) * (0.5 + shown * 0.5);
      if (item.kind === 'block') ctx.rotate(angle);
      // 星星和护盾保持正立，转到哪里都认得出
      else if (!reduced) scale *= 1 + Math.sin(time * 5 + item.id) * 0.06;
      if (item.kind === 'shield') this.shine(SPACE.shield, 0, 0, u * 0.16, shown * 0.5);
      ctx.globalAlpha = shown;
      ctx.scale(scale, scale);
      ctx.drawImage(image, -side / 2, -side / 2, side, side);
      ctx.restore();
    }
  }

  private drawPlayer(engine: OrbitEngine, u: number, time: number, reduced: boolean) {
    const { ctx } = this;
    const angle = angleOf(engine.pos);
    const x = Math.cos(angle) * engine.radius * u, y = Math.sin(angle) * engine.radius * u;
    const burst = engine.bursting;
    const ending = burst && engine.burstEnd - engine.pos < engine.speed * 1.2;
    const blink = ending && !reduced ? 0.5 + 0.5 * Math.sin(time * 26) : 1;
    this.shine(burst ? SPACE.burst : SPACE.trail, x, y, u * (burst ? 0.26 : 0.17), burst ? 0.35 + blink * 0.5 : 0.55);
    ctx.save();
    ctx.translate(x, y);
    // 换轨时机头偏向要去的一侧
    ctx.rotate(angle + Math.PI / 2 - (engine.lane === 1 ? 1 : -1) * (1 - engine.switchProgress) * 0.75);
    drawShip(ctx, u * (burst ? 0.094 : 0.08));
    ctx.restore();
    if (burst) {
      ctx.strokeStyle = SPACE.burst;
      ctx.globalAlpha = blink;
      ctx.lineWidth = u * 0.014;
      ctx.beginPath();
      ctx.arc(x, y, u * 0.125, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (engine.shielded) {
      ctx.strokeStyle = SPACE.shield;
      ctx.lineWidth = u * 0.016;
      const spin = reduced ? 0 : time * 2.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(x, y, u * 0.11, spin + (i * TAU) / 3, spin + (i * TAU) / 3 + 1.6);
        ctx.stroke();
      }
    }
  }

  private drawMeter(engine: OrbitEngine, fx: OrbitFx, u: number, time: number) {
    const { ctx } = this;
    ctx.lineCap = 'round';
    ctx.lineWidth = u * 0.036;
    ctx.strokeStyle = SPACE.meter;
    ring(ctx, METER * u);
    ctx.stroke();
    if (engine.energy > 0.005) {
      const ending = engine.bursting && engine.burstEnd - engine.pos < engine.speed * 1.2;
      ctx.globalAlpha = ending && !fx.reduced ? 0.6 + 0.4 * Math.sin(time * 26) : 1;
      ctx.lineWidth = u * (0.036 + fx.energyBump * 0.016);
      ctx.strokeStyle = SPACE.burst;
      ring(ctx, METER * u, -Math.PI / 2, -Math.PI / 2 + TAU * engine.energy);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.lineCap = 'butt';
  }

  private drawCaption(engine: OrbitEngine, fx: OrbitFx, u: number, caption: Caption) {
    const { ctx } = this;
    if (!caption.value) return;
    const label = fx.noteLeft > 0 && engine.phase === 'playing' ? fx.note : caption.label;
    let size = u * 0.29;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = canvasFont(size, 700);
    const width = ctx.measureText(caption.value).width;
    size *= Math.min(1, (u * 0.62) / width);
    ctx.font = canvasFont(size * (1 + (fx.reduced ? 0 : fx.scoreBump * 0.09)), 700);
    ctx.fillStyle = SPACE.text;
    ctx.fillText(caption.value, 0, label ? -u * 0.05 : 0);
    if (!label) return;
    ctx.font = canvasFont(Math.max(12, u * 0.095), 600);
    ctx.fillStyle = caption.strong || fx.noteLeft > 0 ? SPACE.star : SPACE.textSoft;
    ctx.fillText(label, 0, u * 0.17);
  }

  private drawFx(fx: OrbitFx, u: number) {
    const { ctx } = this;
    for (const ripple of fx.ripples) {
      const t = 1 - ripple.life / ripple.span;
      const eased = 1 - (1 - t) ** 3;
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.strokeStyle = ripple.color;
      ctx.lineWidth = u * 0.022 * (1 - t * 0.7);
      ctx.beginPath();
      ctx.arc(ripple.x * u, ripple.y * u, (ripple.from + (ripple.to - ripple.from) * eased) * u, 0, TAU);
      ctx.stroke();
    }
    for (const spark of fx.sparks) {
      ctx.globalAlpha = spark.life / spark.span;
      ctx.fillStyle = spark.color;
      const s = spark.size * u;
      const x = spark.x * u, y = spark.y * u;
      ctx.beginPath();
      if (spark.shard) {
        for (let i = 0; i < 3; i++) {
          const a = spark.turn + (i * TAU) / 3;
          ctx.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s * 1.4);
        }
      } else ctx.arc(x, y, s, 0, TAU);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = canvasFont(Math.max(13, u * 0.085), 700);
    for (const pop of fx.pops) {
      ctx.globalAlpha = Math.min(1, pop.life / 0.35);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x * u, pop.y * u);
    }
    ctx.globalAlpha = 1;
  }
}
