import { LANE_RADIUS, type OrbitEngine, type OrbitEvent } from './engine';
import { SPACE } from './palette';

// 画面反馈，坐标以圆环外缘为 1。只影响观感，不参与判定。

interface Spark { x: number; y: number; vx: number; vy: number; size: number; life: number; span: number; color: string; shard: boolean; turn: number }
interface Ripple { x: number; y: number; from: number; to: number; life: number; span: number; color: string }
interface Pop { x: number; y: number; text: string; life: number; color: string }
export interface TrailPoint { pos: number; radius: number }

const MAX_SPARKS = 130;
const TRAIL_LENGTH = 0.85;

export const angleOf = (pos: number) => pos - Math.PI / 2;
const at = (pos: number, radius: number) => ({ x: Math.cos(angleOf(pos)) * radius, y: Math.sin(angleOf(pos)) * radius });

export class OrbitFx {
  reduced = false;
  sparks: Spark[] = [];
  ripples: Ripple[] = [];
  pops: Pop[] = [];
  trail: TrailPoint[] = [];
  laneLight: [number, number] = [0, 0];
  shake = 0;
  flash = 0;
  flashColor: string = SPACE.burst;
  scoreBump = 0;
  energyBump = 0;
  /** 圆心短暂显示的提示，例如升速。 */
  note = '';
  noteLeft = 0;

  clear() {
    this.sparks = [];
    this.ripples = [];
    this.pops = [];
    this.trail = [];
    this.shake = this.flash = this.scoreBump = this.energyBump = this.noteLeft = 0;
  }

  handle(event: OrbitEvent, engine: OrbitEngine) {
    const here = at(engine.pos, engine.radius);
    switch (event.type) {
      case 'switch':
        this.laneLight[event.lane] = 1;
        this.burst(here, 5, SPACE.trail, 0.35, 0.28);
        break;
      case 'star': {
        const spot = at(event.item.pos, LANE_RADIUS[event.item.lane]);
        this.burst(spot, 9, SPACE.star, 0.55, 0.45);
        this.ripple(spot, 0.04, 0.14, 0.3, SPACE.star);
        this.pop(spot, `+${event.points}`, SPACE.starEdge);
        this.scoreBump = this.energyBump = 1;
        break;
      }
      case 'shield':
        this.burst(here, 14, SPACE.shield, 0.6, 0.5);
        this.ripple(here, 0.05, 0.26, 0.45, SPACE.shield);
        this.scoreBump = 1;
        break;
      case 'shield-break': {
        const spot = at(event.item.pos, LANE_RADIUS[event.item.lane]);
        this.burst(spot, 22, SPACE.shield, 0.95, 0.6, true);
        this.ripple(here, 0.06, 0.4, 0.5, SPACE.shield);
        this.hitScreen(0.7, 0.3, SPACE.shield);
        break;
      }
      case 'burst-start':
        this.ripple(here, 0.06, 0.6, 0.55, SPACE.burst);
        this.ripple({ x: 0, y: 0 }, 0.42, 1.05, 0.6, SPACE.burst);
        this.burst(here, 20, SPACE.burst, 0.9, 0.6);
        this.hitScreen(0.45, 0.4, SPACE.burst);
        break;
      case 'burst-end':
        this.ripple(here, 0.18, 0.05, 0.3, SPACE.trail);
        break;
      case 'shatter': {
        const spot = at(event.item.pos, LANE_RADIUS[event.item.lane]);
        this.burst(spot, 13, SPACE.smash, 1.15, 0.55, true);
        this.burst(spot, 4, SPACE.smashTop, 0.7, 0.4);
        this.pop(spot, `+${event.points}`, SPACE.smashTop);
        this.shake = Math.max(this.shake, 0.4);
        this.scoreBump = 1;
        break;
      }
      case 'tier':
        this.say(`速度 ${event.tier}`);
        this.ripple({ x: 0, y: 0 }, 0.42, 1, 0.7, SPACE.laneLit);
        break;
      case 'over':
        this.burst(here, 26, SPACE.ship, 0.95, 0.9, true);
        this.burst(here, 16, SPACE.block, 0.75, 0.75, true);
        this.ripple(here, 0.05, 0.5, 0.6, SPACE.block);
        this.hitScreen(1, 0.45, SPACE.block);
        break;
      default:
    }
  }

  say(text: string) {
    this.note = text;
    this.noteLeft = 1.5;
  }

  /** 引擎走了一步之后调用；停住时轨迹不再延长，粒子照常收尾。 */
  step(dt: number, engine: OrbitEngine) {
    const fade = (value: number, rate: number) => Math.max(0, value - dt * rate);
    this.shake = fade(this.shake, 3.2);
    this.flash = fade(this.flash, 1.6);
    this.scoreBump = fade(this.scoreBump, 5);
    this.energyBump = fade(this.energyBump, 3);
    this.noteLeft = fade(this.noteLeft, 1);
    for (const lane of [0, 1] as const) {
      const rest = engine.lane === lane && engine.phase !== 'over' ? 0.34 : 0;
      this.laneLight[lane] += (rest - this.laneLight[lane]) * Math.min(1, dt * 7);
    }

    if (engine.phase === 'over') this.trail.splice(0, Math.ceil(dt * 90));
    else {
      const last = this.trail[this.trail.length - 1];
      if (last && engine.pos < last.pos) this.trail = [];
      this.trail.push({ pos: engine.pos, radius: engine.radius });
      while (this.trail[0].pos < engine.pos - TRAIL_LENGTH) this.trail.shift();
      if (engine.bursting && !this.reduced && Math.random() < dt * 40) {
        this.burst(at(engine.pos - 0.08, engine.radius), 1, SPACE.burst, 0.3, 0.4);
      }
    }

    const drag = Math.exp(-dt * 2.6);
    for (const spark of this.sparks) {
      spark.life -= dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vx *= drag;
      spark.vy *= drag;
      spark.turn += dt * 7;
    }
    for (const ripple of this.ripples) ripple.life -= dt;
    for (const pop of this.pops) {
      pop.life -= dt;
      pop.y -= dt * 0.16;
    }
    this.sparks = this.sparks.filter(item => item.life > 0);
    this.ripples = this.ripples.filter(item => item.life > 0);
    this.pops = this.pops.filter(item => item.life > 0);
  }

  private hitScreen(shake: number, flash: number, color: string) {
    if (this.reduced) return;
    this.shake = Math.max(this.shake, shake);
    this.flash = flash;
    this.flashColor = color;
  }

  private burst(spot: { x: number; y: number }, count: number, color: string, speed: number, span: number, shard = false) {
    const total = this.reduced ? Math.ceil(count / 4) : count;
    for (let i = 0; i < total; i++) {
      const angle = Math.random() * Math.PI * 2;
      const pace = speed * (0.3 + Math.random() * 0.7);
      const life = span * (0.6 + Math.random() * 0.4);
      this.sparks.push({
        x: spot.x, y: spot.y, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace,
        size: (shard ? 0.022 : 0.012) * (0.6 + Math.random() * 0.7), life, span: life, color, shard, turn: angle
      });
    }
    if (this.sparks.length > MAX_SPARKS) this.sparks.splice(0, this.sparks.length - MAX_SPARKS);
  }

  private ripple(spot: { x: number; y: number }, from: number, to: number, span: number, color: string) {
    this.ripples.push({ ...spot, from, to, life: span, span, color });
  }

  private pop(spot: { x: number; y: number }, text: string, color: string) {
    this.pops.push({ x: spot.x, y: spot.y - 0.1, text, life: 0.7, color });
    if (this.pops.length > 5) this.pops.shift();
  }
}
