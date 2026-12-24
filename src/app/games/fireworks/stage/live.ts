import { shore } from '../landscape';
import type { Plan, Shell, Shot } from '../show';
import { createSparks, type Burst, type Mesh, type Sparks } from './gl';
import { BEAT, isFigure, type Kind } from './score';
import { breeds, letters, type Letters } from './shapes';

/** 许愿时的额外状态：停住了多少秒、蓄力 0–1、是否正停在许愿点。其余都由播放时间算出。 */
export type Wish = { held: number; charge: number; open: boolean };
export const noWish: Wish = { held: 0, charge: 0, open: false };
/** 传给会动的背景：靠近、牵手、雀跃、欢呼程度，以及照在画面上的光。 */
export type StageMood = { near: number; hold: number; joy: number; cheer: number; light: number; lit: string; jump: number; set: string[] };
type Flying = [shell: Shell, age: number];

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
/** 从 a 开始升起、到 b 开始回落的缓变。 */
const between = (t: number, a: number, b: number, rise = 1, leave = rise) => smooth((t - a) / rise) * (1 - smooth((t - b) / leave));
// 发光叠加会冲淡颜色，先加深再送进着色器，才能保住粉和紫。
const deep = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.1);
const plain = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export const lifeOf = (kind: Kind) => breeds[kind].life;

/** 待机时的零星烟花，沿用原有节奏，换成新的花型和配色。 */
const idle: Kind[] = ['chrys', 'saturn', 'peony', 'heart', 'chrys', 'peony', 'willow', 'saturn', 'peony'];
export function dressAmbient(ambient: Shell[], [a, b, d, e]: string[]) {
  const mixes = [[a, b, d], [b, a, e], [d, a, b]];
  return ambient.map((s, i): Shell => ({ ...s, kind: idle[i % idle.length], colors: mixes[i % 3], color: mixes[i % 3][0], rise: 0.9 }));
}
/** 观看时点放的烟花。 */
const picks: Kind[] = ['heart', 'peony', 'bow', 'saturn', 'sakura', 'chrys'];
export function dressShot(shot: Shot, [a, b, d, e]: string[]): Shell {
  const n = Math.floor(shot.seed * 997) % picks.length, kind = picks[n], colors = [[a, d, e], [b, a, d], [d, b, a]][n % 3];
  return { ...shot, kind, colors, color: colors[0], size: 0.66, rise: 0.9, spin: kind === 'heart' ? (shot.x - 0.5) * 0.4 : undefined };
}

/** 这一刻的镜头与光线。time 为 null 表示还没开始，超过总长表示已经放完。 */
export function direct(plan: Plan, time: number | null, clock: number, wish: Wish, extra: Flying[], calm: boolean) {
  const stage = plan.stage!, { wish: ask, blast, over, build, name } = stage, { finale } = plan;
  const t = time ?? -9, done = t > plan.duration;
  const shells: Flying[] = [];
  if (time !== null)
    for (const s of plan.track) {
      if (!s.kind) continue;
      // 时间线停在许愿点时，之前的烟花继续落完。
      const age = t - s.at + (s.at < ask ? wish.held : 0);
      if (age > -(s.rise ?? 0.9) && age < lifeOf(s.kind)) shells.push([s, age]);
    }
  const own = shells.length;
  shells.push(...extra);

  const lamp = [0, 0, 0];
  let level = 0, side = 0, shake = 0, flash = 0, jump = 0, best = 0, hue = stage.set[0], flashColor = [1, 1, 1];
  for (const [s, age] of shells) {
    if (age < 0) continue;
    const color = plain(s.color), power = s.size ** 1.4 * Math.min(1, age * 14) * Math.exp(-age * 1.9) * (s.soft ?? 1);
    level += power;
    side += power * s.x;
    color.forEach((v, i) => (lamp[i] += v * power));
    if (power > best) {
      best = power;
      hue = s.color;
    }
    if (!s.hero || age > 1) continue;
    shake = Math.max(shake, Math.exp(-age * 5.5));
    jump = Math.max(jump, clamp(1 - age / 0.4));
    const k = 0.2 * Math.min(1, age * 20) * Math.exp(-age * 9);
    if (k > flash) {
      flash = k;
      flashColor = color.map((v) => 0.35 + 0.65 * v);
    }
  }
  const light = level ? 1 - Math.exp(-level * 0.75) : 0;
  const lit = level ? '#' + lamp.map((v) => Math.round(clamp(v / level) * 255).toString(16).padStart(2, '0')).join('') : hue;
  if (calm) shake = flash = 0;
  const joy = done ? 0 : Math.max(between(t, blast, over, 0.4, 1.2), 0.55 * between(t, 1.2, 4.6, 0.4, 1.2), 0.55 * between(t, build + 0.4, ask - 1.2, 0.4, 1.2));
  const quiet = name ? between(t, name.at - 2.4, name.at - 0.1, 1, 0.4) : 0;
  const wishing = between(t + wish.held, ask - 0.6, blast + wish.held, 1.2, 0.4);
  const charge = wish.open ? wish.charge : t > ask ? Math.max(wish.charge, smooth((t - ask) / 0.4)) : 0;
  const drift = calm ? 0 : 1;
  return {
    shells, own, side: level ? side / level : 0.5, flash, flashColor, light, lit, hue, charge,
    dim: 0.5 * quiet + (0.5 + 0.12 * charge) * wishing,
    zoom: 1 + 0.05 * (name ? between(t, name.at - 2.4, name.at + name.hold + 0.8, 1.6) : 0) + (0.05 + 0.05 * charge) * between(t, ask - 0.4, blast, 1.4, 1),
    shake: [Math.sin(clock * 61) * shake * 5, Math.cos(clock * 53) * shake * 6],
    drift: [0.012 * Math.sin(clock * 0.17) * drift, 0.02 * between(t, blast, over + 1.4, 1.6, 2) * drift + 0.004 * Math.sin(clock * 0.23) * drift],
    petals: done ? 0.3 : t > blast ? 0.5 : name && between(t, name.at, name.at + name.hold) > 0.5 ? 0.9 : time !== null && t > 5 && t < build ? 0.5 : 0.18,
    // 看之前两人隔着一点距离；名字亮起后走近；齐放时牵手，收回卡片后保持。
    mood: {
      near: smooth((t - (name ? name.at : ask - 3)) / 2.2),
      hold: smooth((t - blast - 0.7) / 1.6),
      joy: calm ? 0 : joy,
      cheer: done ? 0 : Math.max(joy, wish.open ? 0.8 * charge : 0, between(t, blast, (finale?.end ?? plan.duration) - 1.2, 0.5, 1)),
      light, lit, jump: calm ? 0 : 4 * jump * (1 - jump), set: stage.set
    } satisfies StageMood
  };
}
export type Direction = ReturnType<typeof direct>;

type Line = Letters & { mesh: Mesh };
export type Caption = { text: string; at: number; hold: number; end: number; name?: boolean; big?: boolean };
/** 这部作品里要写在天上的字：每段文字，加上名字。 */
export function captionsOf(plan: Plan, sequence: (string | number)[] = []): Caption[] {
  const texts = plan.slots.filter((slot) => typeof sequence[slot.index] === 'string');
  const list = texts.map((slot, i): Caption => ({ text: sequence[slot.index] as string, at: slot.at, hold: slot.fall - slot.at, end: slot.end - slot.at, big: i === texts.length - 1 }));
  const name = plan.stage?.name;
  if (name) list.push({ text: name.text, at: name.at, hold: name.hold, end: name.hold + 1.5, name: true });
  return list;
}

/** WebGL 2 的烟花、文字和许愿光点。上下文丢失时 paint 返回 null，由调用方改用 2D 画法；恢复后自动重建。 */
export function createLive() {
  let sparks: Sparks | null | undefined, lost = false, attempts = 0;
  let bursts = new Map<Kind, Burst>(), lines = new Map<string, Line>();
  let captions: Caption[] = [], broad = false, timer: ReturnType<typeof setTimeout> | undefined;
  const reset = () => {
    bursts = new Map();
    lines = new Map();
  };
  function ready() {
    if (sparks === undefined || (lost && attempts < 2)) {
      if (lost) {
        sparks?.dispose();
        attempts++;
      }
      lost = false;
      reset();
      sparks = createSparks(() => {
        lost = true;
        reset();
      });
    }
    return lost ? null : sparks;
  }
  function burst(fx: Sparks, kind: Kind) {
    let mesh = bursts.get(kind);
    if (!mesh) bursts.set(kind, (mesh = fx.burst(breeds[kind].stars(), breeds[kind].seg)));
    return mesh;
  }
  const keyOf = ({ text }: Caption) => (broad ? '!' : '') + text;
  function line(fx: Sparks, caption: Caption) {
    const key = keyOf(caption);
    let made = lines.get(key);
    if (!made) {
      const drawn = letters(caption.text, broad);
      lines.set(key, (made = { ...drawn, mesh: fx.glyphs(drawn.data) }));
    }
    return made;
  }
  /** 提前建好花型和文字的网格，每次只建一份，播放时不卡顿。 */
  function prepare(plan: Plan, sequence: (string | number)[] | undefined, wide: boolean) {
    broad = wide;
    captions = captionsOf(plan, sequence);
    clearTimeout(timer);
    const kinds = [...new Set(plan.track.flatMap((s) => s.kind ?? []))], jobs = [...captions];
    const keep = new Set(captions.map(keyOf));
    for (const [key, made] of lines)
      if (!keep.has(key)) {
        if (!lost) made.mesh.free();
        lines.delete(key);
      }
    const step = () => {
      const fx = ready(), kind = kinds.shift(), caption = kind ? undefined : jobs.shift();
      if (!fx || (!kind && !caption)) return;
      if (kind) burst(fx, kind);
      else line(fx, caption!);
      timer = setTimeout(step, 24);
    };
    timer = setTimeout(step, 80);
  }

  function paint(scene: Direction, plan: Plan, frame: { w: number; h: number; scale: number; ox: number; oy: number; time: number | null; clock: number; wish: Wish; soft: boolean; mirror: number; pool: number; petals: boolean }) {
    const fx = ready();
    if (!fx) return null;
    const { w, h, scale, ox, oy, time, clock, wish, soft } = frame, { stage, finale } = plan;
    fx.resize(w, h, scale);
    const px = scale, t = time ?? -9;
    const at = (x: number, y: number) => [(x * w + ox) * px, (y * h + oy) * px];
    const R = Math.min(w * 0.43, h * 0.27) * px, bright = soft ? 0.8 : 1;
    const [A, , C] = stage!.set.map(deep), [tA, tB, tC] = stage!.text.map(deep);
    fx.begin();
    if (frame.petals) fx.drift({ uAge: clock, uAmount: scene.petals, uMode: 0, uFloor: shore * h * px, uOrigin: [0, 0], uA: [1, 0.62, 0.8], uB: [1, 0.85, 0.93] });
    // 结尾图案出现前，齐放的余烬先退到看不见。
    const clear = finale && t < plan.duration ? clamp((finale.at + 0.4 - t) / 1.2) : 1;
    for (const [i, [s, age]] of scene.shells.entries()) {
      const kind = s.kind!, k = breeds[kind], ground = kind === 'mine', rise = s.rise ?? 0.9;
      const origin = at(s.x, ground ? shore + 0.005 : s.y), size = R * s.size;
      const power = bright * (s.soft ?? 1) * (i < scene.own ? clear : 1);
      if (power < 0.01) continue;
      const [ca, cb, cc] = (s.colors ?? [s.color, s.color, s.color]).map(deep);
      if (rise && age < 0.35) fx.rise({ uFrom: at(0.5 + (s.x - 0.5) * 0.86, shore), uTo: origin, uA: ca, uAge: age + rise, uDur: rise, uSize: 0.7 + s.size * 0.7, uSeed: s.seed });
      if (age < 0) continue;
      const fade = Math.exp(-age * 2.1) * Math.min(1, age * 16);
      if (!ground) {
        fx.halo({ uOrigin: origin, uRadius: size * (0.75 + age * 0.4), uA: ca, uAmount: 0.3 * fade * power });
        if (age < 0.4) fx.halo({ uOrigin: origin, uRadius: size * (0.12 + age * 0.5), uA: [1, 0.93, 0.82], uAmount: (soft ? 0.5 : 1.3) * (1 - age / 0.4) ** 2 });
        if (s.hero && age < 1.1) fx.halo({ uOrigin: origin, uRadius: size * (0.3 + 1.5 * (1 - (1 - age / 1.1) ** 3)), uA: ca, uAmount: 0.05 * (1 - age / 1.1) ** 2, uMode: 1 });
      }
      fx.star(burst(fx, kind), {
        uOrigin: origin, uRadius: size, uAge: age, uDrag: k.drag, uGrav: k.grav, uLife: k.life, uTrail: k.trail, uWidth: k.width * (0.75 + 0.35 * s.size),
        uSize: k.size * (0.78 + 0.28 * s.size), uSpin: k.shape ? (s.spin ?? 0) : s.seed * 6.28, uYaw: k.shape ? (s.seed - 0.5) * 0.3 : s.seed * 5, uShape: k.shape, uFlap: k.flap,
        uGlit: soft ? 0 : (k.glit ?? 0), uBright: power * (k.shape ? 1.25 : 1), uA: ca, uB: cb, uC: cc
      });
    }
    const wide = w > h;
    if (wide !== broad) broad = wide;
    if (time !== null) for (const item of captions) {
      // 停在许愿点时名字早已散尽，不受影响。
      const age = t - item.at;
      if (age < -0.8 || age > item.end) continue;
      const { width, height, homes, mesh } = line(fx, item);
      const room = Math.min(w * 0.88, h * 1.25), tall = h * (item.name ? (wide ? 0.3 : 0.25) : wide ? 0.14 : item.big ? 0.125 : 0.085);
      const zoom = item.name ? 0.07 : item.big ? 0.1 : 0.03;
      const em = Math.min(room / width / (1 + zoom), tall, (h * 0.36) / height) * px, origin = at(0.5, item.name ? 0.3 : 0.29);
      const step = item.name ? 0.12 : Math.min(0.2, 0.9 / homes.length, (item.hold * 0.3) / homes.length);
      homes.forEach(([x, y], i) => {
        const spot = [origin[0] + x * em, origin[1] + y * em], local = age - i * step;
        // 每个字从水面升上来一束光。字太多时隔几个字一束。
        if (!item.name && local > -0.7 && local < 0.35 && i % Math.ceil(homes.length / 9) === 0)
          fx.rise({ uFrom: at(0.5 + ((x * em) / w / px) * 0.35, shore), uTo: spot, uA: tA, uAge: local + 0.7, uDur: 0.7, uSize: 0.7, uSeed: i * 0.31 });
        if (local > 0 && local < 0.6) fx.halo({ uOrigin: spot, uRadius: em * (0.6 + local), uA: tA, uAmount: (item.name ? 0.9 : 0.55) * (1 - local / 0.6) ** 2 * (soft ? 0.6 : 1) });
      });
      if (age <= 0) continue;
      if (item.name) fx.halo({ uOrigin: origin, uRadius: em * 1.9, uA: tA, uAmount: 0.13 * clamp(age) * clamp((item.hold + 1 - age) / 1.4) });
      const thin = clamp(em / px / 90, 0.4, 1.5);
      fx.glyph(mesh, {
        uOrigin: origin, uScale: em, uAge: age, uHold: item.hold, uStep: step, uZoom: zoom, uSize: 3 + 3.4 * thin, uBright: (item.name ? 1.15 : 0.95) * (soft ? 0.85 : 1), uSoft: soft,
        uBeat: item.name ? Math.exp(-(age % BEAT) * 6) : 0, uRush: Math.max(1, 1.2 / (item.end - item.hold)), uA: tA, uB: tB, uC: tC
      });
    }
    // 许愿的光点：蓄力时变大，松手后升到半空，再开始齐放。
    const { wish: ask, blast } = stage!, orb = [w * 0.5 * px, h * 0.57 * px];
    const { charge } = scene;
    if (wish.open || (t > ask - 0.8 && t < ask)) {
      const show = smooth((t - ask + 0.8 + wish.held) / 0.9), pulse = soft ? 1 : 1 + 0.08 * Math.sin(clock * (4 + charge * 10));
      fx.drift({ uAge: clock * (1 + charge * 0.4), uAmount: show * (0.22 + 0.78 * charge), uMode: 1, uFloor: 0, uOrigin: orb, uA: A, uB: C });
      fx.halo({ uOrigin: orb, uRadius: (34 + 74 * charge) * pulse * px, uA: C, uAmount: show * (0.55 + 0.6 * charge), uMode: 2 });
      fx.halo({ uOrigin: orb, uRadius: (90 + 200 * charge) * px, uA: A, uAmount: show * (0.16 + 0.34 * charge) });
    } else if (t >= ask && t < blast + 0.35) {
      const up = Math.max(0.4, blast - ask - 0.5), age = t - ask;
      fx.rise({ uFrom: orb, uTo: at(0.5, 0.32), uA: C, uAge: age, uDur: up, uSize: 2.2, uSeed: 0.4 });
      if (age > up && t < blast) fx.halo({ uOrigin: at(0.5, 0.32), uRadius: (10 + 16 * (1 - (age - up) / 0.5)) * px, uA: C, uAmount: 0.9, uMode: 2 });
    }
    fx.end({ uHorizon: (shore * h + oy) / h, uMirror: frame.mirror, uPool: frame.pool, uTime: clock, uFlash: scene.flash, uFlashColor: scene.flashColor });
    // 丢失发生在这一帧中间时，画布内容不可信。
    return lost ? null : fx.canvas;
  }
  return {
    prepare,
    paint,
    dispose() {
      clearTimeout(timer);
      sparks?.dispose();
    }
  };
}

// 没有 WebGL 2 时：球形花型交给原来的 2D 画法，图案由取点直接画出。
export const flatStyles: Partial<Record<Kind, 0 | 1 | 2 | 3>> = { peony: 0, chrys: 1, core: 3, willow: 1, saturn: 2, palm: 1, mine: 0 };
const dots = new Map<Kind, ReturnType<(typeof breeds)[Kind]['stars']>>();
export function drawFigure(c: CanvasRenderingContext2D, w: number, h: number, shell: Shell, age: number, sprite: (color: string) => HTMLCanvasElement) {
  const kind = shell.kind!;
  if (!isFigure(kind) || age <= 0) return;
  let stars = dots.get(kind);
  if (!stars) dots.set(kind, (stars = breeds[kind].stars()));
  const { drag, life } = breeds[kind], R = Math.min(w * 0.43, h * 0.27) * shell.size * (1 - Math.exp(-drag * age));
  const cos = Math.cos(shell.spin ?? 0), sin = Math.sin(shell.spin ?? 0), size = 2.6 + 2.4 * shell.size;
  const images = (shell.colors ?? [shell.color]).map(sprite);
  for (const { dir: [x, y], rnd, group } of stars) {
    const span = life * (0.62 + 0.38 * rnd[0]);
    if (age > span) continue;
    const alpha = Math.min(1, age * 8) * (1 - age / span) ** 0.7 * (shell.soft ?? 1), r = size * (0.7 + 0.6 * rnd[1]);
    c.globalAlpha = alpha;
    c.drawImage(images[group] ?? images[0], shell.x * w + R * (x * cos - y * sin) - r, shell.y * h + R * (x * sin + y * cos) + 0.014 * R * age * age - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
}
