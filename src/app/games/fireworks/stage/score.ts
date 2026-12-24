import { characters } from '../../../../lib/fireworksText';
import type { Finale, Plan, Shell, Show, Slot } from '../show';
import { tints } from './tints';

/** 花型：前七种是球形或喷花，其余是线条图案。礼物的主角花型见 match.ts。 */
export const figures = [
  'heart', 'bow', 'butterfly', 'sakura', 'cat', 'star', 'spark', 'pixel', 'boba', 'moon', 'coin', 'cake', 'letter', 'flame', 'bell', 'tulip'
] as const;
export type Figure = (typeof figures)[number];
export type Kind = 'peony' | 'chrys' | 'core' | 'willow' | 'saturn' | 'palm' | 'mine' | Figure;
export const isFigure = (kind?: Kind): kind is Figure => figures.includes(kind as Figure);

export const BEAT = 0.6;
/** 长按到满需要的秒数，以及没人操作时自动完成的等待。 */
export const CHARGE = 1.6;
export const PATIENCE = 9;
// 中段陪衬每 8 发去掉 1 发。开场、名字和齐放不经过这里。
const SPARE = 8;

const round = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number) => Math.min(1, Math.max(0, n));
type Extra = Partial<Pick<Shell, 'rise' | 'hero' | 'soft' | 'spin' | 'mute' | 'quiet'>>;

/** 新编排：开场 → 文字与照片 → 名字 → 渐强 → 许愿 → 齐放 → 原有结尾。时间单位为秒。 */
export function stageFor(show: Show, duration: number): Plan {
  const { sequence = [], ending = 'none', beats } = show;
  const { motif = 'heart', name: to = '' } = show.cast ?? {};
  const { set, text } = tints(show);
  const [a, b, d, e] = set;
  const tail = ending !== 'none';

  // 每段内容先留 4.6 秒，其余分给前后各段；装不下时各段一起收紧，最后才压缩内容。
  const full = { open: 6.6, build: 6, quiet: 1.8, salvo: 7.2, gap: tail ? 1.7 : 4.2, tail: tail ? 9.2 : 0 };
  const tight = { open: 1.5, build: 1.5, quiet: 0.9, salvo: 2.4, gap: tail ? 0.8 : 1.6, tail: tail ? 4.9 : 0 };
  const sum = (parts: typeof full) => Object.values(parts).reduce((x, y) => x + y, 0);
  const need = sequence.length * 4.6;
  const most = sum(full), least = sum(tight), greeting = 6.6;
  const named = !!to.trim() && duration - greeting - need >= least + (most - least) * 0.45;
  const ease = clamp((duration - (named ? greeting : 0) - need - least) / (most - least));
  const part = Object.fromEntries(Object.entries(tight).map(([key, low]) => [key, low + (full[key as keyof typeof full] - low) * ease])) as typeof full;

  const last = round(duration - part.tail);
  const blast = round(last - part.gap - part.salvo);
  const wish = round(blast - part.quiet);
  const build = wish - part.build;
  const lull = build - (named ? greeting : 0);
  const open = part.open;

  // 有本机音乐时贴近它的节拍，否则沿用烟花的 0.6 秒节拍。
  const snap = (t: number, reach = 0.24) => {
    const near = beats.reduce((x, y) => (Math.abs(y - t) < Math.abs(x - t) ? y : x), Infinity);
    if (Math.abs(near - t) < reach) return round(near);
    return beats.length ? round(t) : round(Math.round(t / BEAT) * BEAT);
  };

  const mixes = [[a, b, d], [b, a, e], [d, a, b], [a, d, e], [e, a, b]];
  const guests = [...mixes, ['#59cdff', '#8c96ff', '#b9fff0'], ['#ff7f86', '#ffb35c', '#ff9fc6'], ['#a98bff', '#ff6fbd', '#ffc2e6']];
  const gold = ['#ffd38a', '#ffb35c', '#ff8f5a'];
  const dress: Partial<Record<Kind, string[]>> = {
    heart: [a, d, e], bow: [a, d, e], cat: ['#ffd9b8', a, '#fff3c9'], butterfly: [b, a, e], sakura: ['#ff9fce', '#ffd3e8', '#ffd27a'],
    star: [e, a, d], spark: [e, b, d], pixel: [a, d, '#ffffff'], boba: ['#ffcf9a', a, '#b98bff'], moon: ['#ffe6a8', b, '#ffffff'], coin: ['#ffcf6b', a, '#fff0b8'],
    cake: ['#ffc2d6', '#fff0d0', '#ffcf6b'], letter: [d, a, e], flame: ['#ffa24d', '#ffd66b', a], bell: ['#ffd06b', a, '#fff0b8'], tulip: [a, '#8be0a4', d]
  };
  const track: Shell[] = [];
  let n = 0;
  function put(at: number, kind: Kind, x: number, y: number, size: number, colors = mixes[(n + 1) % mixes.length], extra: Extra = {}) {
    n++;
    const paint = dress[kind] ?? colors;
    track.push({ at: round(at), kind, x, y, size, color: paint[0], colors: paint, seed: (n * 0.6180339) % 1, rise: kind === 'mine' ? 0 : 0.95, ...extra });
  }
  let company = 0;
  const beside = (...shell: Parameters<typeof put>) => {
    if (company++ % SPARE !== SPARE - 3) put(...shell);
  };

  // 开场：第一朵就铺满画面，三秒内出现爱心。
  const first = Math.min(1.2, open * 0.6);
  const early = (at: number, ...rest: Parameters<typeof put> extends [number, ...infer R] ? R : never) => {
    if (at < open - 0.8) put(at, ...rest);
  };
  put(first, 'chrys', 0.5, 0.33, 1.75, [a, b, d], { rise: first, hero: true });
  put(first, 'peony', 0.5, 0.33, 0.95, [e, d, a], { rise: 0, mute: true });
  put(first + 0.75, 'peony', 0.17, 0.45, 0.72, mixes[1]);
  put(first + 0.75, 'peony', 0.83, 0.45, 0.72, mixes[2]);
  early(2.7, 'heart', 0.5, 0.2, 0.72);
  early(2.85, 'heart', 0.2, 0.31, 0.56, undefined, { spin: -0.2 });
  early(2.85, 'heart', 0.8, 0.31, 0.56, undefined, { spin: 0.2 });
  early(3.6, 'saturn', 0.32, 0.36, 1, mixes[3]);
  early(3.9, 'saturn', 0.72, 0.27, 1, mixes[1]);
  early(4.2, 'mine', 0.12, 0, 1.2, mixes[0]);
  early(4.2, 'mine', 0.88, 0, 1.2, mixes[1]);
  early(4.8, 'willow', 0.5, 0.25, 1.25, gold);
  early(5.4, 'sakura', 0.24, 0.4, 0.66);
  early(5.7, 'sakura', 0.77, 0.36, 0.72);

  // 文字和照片。每段之间留出主角图案的时间，时间宽裕时再加一组过场。
  const share = (lull - open) / (sequence.length || 1);
  const starts = sequence.map((_, i) => snap(open + i * share, Math.min(0.24, share * 0.05)));
  const slots: Slot[] = sequence.map((item, index) => {
    const at = starts[index], photo = typeof item === 'number';
    const room = (starts[index + 1] ?? lull) - at;
    const span = room < 6 ? room - 0.1 : Math.min(7.1, room - 1.8, (photo ? 6.4 : 5.1) + (room - 6) * 0.12);
    const fly = Math.min(photo ? 1.5 : 1.14, span * 0.207);
    const end = round(at + span);
    const fall = round(end - Math.min(photo ? 1.82 : 1.3, span * 0.25));
    return { index, photo, at, start: round(at - Math.min(0.95, span * 0.245)), end, fly, fall, still: round(fall - Math.min(0.45, (fall - at - fly) * 0.5)) };
  });
  const leads = (['bow', 'butterfly', 'sakura', 'star', 'heart'] as Kind[]).filter((kind) => kind !== motif);
  let shown = 0;
  const lead = () => (shown++ ? leads[(shown - 2) % leads.length] : motif);
  const flank = [
    (t: number) => {
      beside(t + 0.45, 'peony', 0.15, 0.45, 0.6);
      beside(t + 0.45, 'peony', 0.85, 0.45, 0.6);
      beside(t + 0.9, 'core', 0.3, 0.17, 0.5);
      beside(t + 0.9, 'core', 0.7, 0.17, 0.5);
    },
    (t: number) => {
      beside(t + 0.45, 'heart', 0.14, 0.42, 0.36, undefined, { spin: -0.25 });
      beside(t + 0.45, 'heart', 0.86, 0.42, 0.36, undefined, { spin: 0.25 });
      beside(t + 0.9, 'sakura', 0.24, 0.16, 0.4);
      beside(t + 0.9, 'sakura', 0.76, 0.16, 0.4);
    },
    (t: number) => {
      beside(t + 0.45, 'saturn', 0.14, 0.46, 0.6);
      beside(t + 0.45, 'saturn', 0.86, 0.46, 0.6);
    }
  ];
  const scenes = [
    (t: number) => {
      beside(t, 'mine', 0.08, 0, 1.15, mixes[0]);
      beside(t, 'mine', 0.92, 0, 1.15, mixes[1]);
      beside(t + 0.6, 'palm', 0.5, 0.26, 1.15, guests[5]);
      beside(t + 1.5, 'peony', 0.26, 0.38, 0.7);
      beside(t + 1.8, 'peony', 0.74, 0.34, 0.7);
    },
    (t: number) => {
      beside(t, 'saturn', 0.28, 0.36, 0.95, mixes[3]);
      beside(t + 0.6, 'saturn', 0.72, 0.28, 0.95, mixes[1]);
      beside(t + 1.2, 'core', 0.5, 0.14, 0.6);
      beside(t + 1.8, 'chrys', 0.5, 0.4, 0.9, mixes[0]);
    },
    (t: number) => {
      beside(t, 'willow', 0.5, 0.23, 1.2, [d, a, b]);
      beside(t + 0.9, 'peony', 0.16, 0.42, 0.6);
      beside(t + 1.5, 'peony', 0.84, 0.42, 0.6);
    },
    (t: number) => {
      beside(t, 'chrys', 0.3, 0.32, 1, mixes[0]);
      beside(t + 0.6, 'chrys', 0.72, 0.36, 1, guests[7]);
      beside(t + 1.5, 'heart', 0.5, 0.18, 0.55);
      beside(t + 1.8, 'sakura', 0.2, 0.5, 0.45);
    }
  ];
  let passage = 0;
  function between(from: number, to: number) {
    if (to - from < 1.5) return;
    const at = snap(from + 0.15);
    put(at, lead(), 0.5, 0.28, 1.12);
    flank[(shown - 1) % flank.length](at);
    for (let t = at + 2.4; t < to - 2.7; t += 2.4) {
      if (passage % 3 === 2) {
        put(t, lead(), 0.5, 0.28, 1.05);
        flank[shown % flank.length](t);
      } else scenes[(passage - Math.floor(passage / 3)) % scenes.length](t);
      passage++;
    }
  }
  if (!slots.length) between(open, lull);
  for (const { index, photo, at, end, fall } of slots) {
    track.push({ at, x: 0.5, y: 0.344, size: photo ? 0.98 : 0.91, style: 1, color: a, formation: photo ? 'image' : 'text', index, photo: photo ? (sequence[index] as number) : undefined, seed: ((index + 1) * 0.137) % 1 });
    // 两侧和上方的陪衬按拍点左右呼应，照片上方留空。
    for (let i = 0, t = at + 0.9; t < fall; i++, t += BEAT) {
      const side = i % 2 ? 1 : -1, ground = i % 3 === 2;
      beside(t, ground ? 'mine' : 'peony', 0.5 + side * 0.41, ground ? 0 : 0.53 + 0.04 * (i % 3), ground ? 0.75 : 0.42, undefined, { soft: 0.75 });
      if (!photo && i % 2) beside(t + 0.3, 'core', 0.5 - side * (0.2 + 0.1 * (i % 3)), 0.12, 0.4, undefined, { soft: 0.7 });
    }
    between(end - 0.1, starts[index + 1] ?? lull);
  }

  // 名字：先静下来，一束金光慢慢升空，再炸成全场最亮的字。
  const words = named ? { at: snap(lull + 2), hold: 3.8, text: to.trim() } : undefined;
  if (words) {
    const { at } = words;
    put(at, 'chrys', 0.5, 0.3, 1.45, [e, a, b], { rise: 1.9, hero: true, soft: 0.6 });
    for (const [i, x] of [0.14, 0.86, 0.26, 0.74].entries()) put(at + 1.5 + i * 0.6, 'heart', x, i < 2 ? 0.5 : 0.12, i < 2 ? 0.44 : 0.36, undefined, { spin: (x - 0.5) * 0.6 });
    put(at + 3, 'mine', 0.06, 0, 1.1, mixes[0]);
    put(at + 3, 'mine', 0.94, 0, 1.1, mixes[1]);
  }

  // 渐强：从左扫到右，再从两侧收向中间，间隔越来越短。
  const rush = (at: number, ...rest: Parameters<typeof put> extends [number, ...infer R] ? R : never) => {
    if (build + at < wish - 0.4) beside(build + at, ...rest);
  };
  if (!shown) put(build + 0.3, lead(), 0.5, 0.27, 1.05);
  for (let i = 0; i < 7; i++) rush(0.3 + i * 0.13, 'mine', 0.05 + i * 0.15, 0, 1.15 + 0.3 * Math.sin((i / 6) * Math.PI), guests[i], { quiet: i % 2 > 0 });
  rush(1.2, 'palm', 0.5, 0.27, 1.3, guests[7]);
  rush(1.8, 'chrys', 0.3, 0.3, 1.05, mixes[0]);
  rush(2.1, 'chrys', 0.73, 0.36, 1, mixes[1]);
  rush(2.7, 'bow', 0.5, 0.17, 0.6);
  rush(3.1, 'saturn', 0.2, 0.4, 0.85, guests[5]);
  rush(3.4, 'saturn', 0.8, 0.24, 0.9, guests[6]);
  rush(3.7, 'willow', 0.5, 0.22, 1.15, [d, a, b]);
  for (let i = 0; i < 6; i++)
    rush(4.1 + i * 0.27, i % 3 ? 'peony' : 'palm', [0.18, 0.82, 0.38, 0.64, 0.26, 0.76][i], [0.42, 0.34, 0.2, 0.44, 0.26, 0.17][i], [0.6, 0.62, 0.68, 0.6, 0.74, 0.7][i], guests[i]);

  // 齐放：先对称铺开，再全场爱心，最后越来越密，所有颜色一起上。
  const spread = [[0.5, 0.3], [0.22, 0.4], [0.78, 0.4], [0.35, 0.18], [0.65, 0.18], [0.1, 0.26], [0.9, 0.26], [0.5, 0.45], [0.28, 0.3], [0.72, 0.3], [0.14, 0.48], [0.86, 0.48], [0.5, 0.13]];
  const over = blast + part.salvo;
  put(blast, 'chrys', 0.5, 0.32, 2, [a, b, d], { rise: 0, hero: true });
  put(blast, 'palm', 0.5, 0.32, 1.35, [e, '#ffd38a', '#ff9f6a'], { rise: 0, mute: true });
  put(blast, 'core', 0.5, 0.32, 0.8, ['#ffffff', d, a], { rise: 0, mute: true });
  for (let t = blast + 0.6, i = 0; t < over - 0.75; i++) {
    const p = (t - blast) / part.salvo, [x, y] = spread[(i * 5) % spread.length];
    const hearts = p > 0.33 && p < 0.5;
    const kind: Kind = hearts ? 'heart' : (['chrys', 'peony', 'saturn', 'peony', 'palm', 'chrys', 'sakura', 'peony'] as const)[i % 8];
    put(t, kind, x + (((i * 0.37) % 1) - 0.5) * 0.08, y, hearts ? 0.62 + 0.2 * (i % 2) : 0.78 + 0.42 * ((i * 0.618) % 1), guests[i % guests.length], { spin: hearts ? (x - 0.5) * 0.5 : undefined, quiet: i % 2 > 0 });
    if (i % 9 === 4) for (const s of [-1, 0, 1]) put(t, 'mine', 0.5 + s * 0.42, 0, 1.3, guests[(i + s + 2) % guests.length], { quiet: true });
    t += 0.21 - 0.12 * p;
  }
  put(blast + part.salvo * 0.7, motif, 0.5, 0.27, 1.2);
  // 后面还有结尾图案时用一朵大菊收住，否则让金柳慢慢落尽。
  if (tail) put(over - 0.3, 'chrys', 0.5, 0.3, 1.8, [e, a, d], { hero: true });
  else for (const [i, x] of [0.5, 0.16, 0.84, 0.33, 0.67].entries()) put(over + i * 0.09, 'willow', x, [0.2, 0.3, 0.3, 0.13, 0.13][i], i ? 1.25 : 1.9, i % 2 ? gold : ['#ffe2ac', '#ffc06a', '#ff9a62'], { hero: !i, quiet: i > 2 });

  let finale: Finale | null = null;
  if (tail) {
    finale = { at: last, start: round(last - 0.95), end: duration, style: ending, sign: show.sign?.trim() ?? '', emoji: show.emoji ?? '💖' };
    // 结尾图案沿用原来的画法，它的弹体也由原来的渲染负责。
    const rain = ending === 'rain', seed = 0.731;
    track.push({ at: last, x: 0.5, y: 0.3, size: rain ? 1.1 : 0.72, style: 1, color: rain ? '#ffce78' : a, formation: rain ? 'willow' : 'ending', seed });
    if (ending !== 'stars')
      for (const [i, x] of [0.135, 0.865].entries())
        track.push({ at: round(last + 0.35 + i * 0.29), x, y: 0.46, size: 0.39, style: 2, color: i ? (rain ? '#ffba60' : b) : '#ffe2ae', seed: seed + i * 0.137 });
  }
  track.sort((p, q) => p.at - q.at);
  return { slots, finale, duration, track, stage: { wish, blast, over: round(over), build: round(build), name: words, set, text } };
}

/** 结尾图案的时钟。时间宽裕时，成形后的画面放慢，多停一会儿。 */
export function endingAge({ at, end }: Pick<Finale, 'at' | 'end'>, time: number) {
  const age = time - at, total = end - at;
  if (total <= 7.81) return (age * 7.8) / total;
  const settle = 3.4, leave = 4.9, rest = total - (7.8 - leave);
  if (age < settle) return age;
  if (age > rest) return leave + age - rest;
  return settle + ((age - settle) * (leave - settle)) / (rest - settle);
}

/** 双人同看时按服务器时间推算进度：到许愿点停住，第一次松手后继续。 */
export function pairedTime(now: number, start: number, wish?: number, wished = 0) {
  const time = (now - start) / 1000;
  if (wish === undefined || time < wish) return time;
  return wished ? wish + Math.max(0, now - Math.max(wished, start + wish * 1000)) / 1000 : wish;
}

/** 名字、文字分行：竖屏五个字以内一行，再长就均分成几行；横屏一行可以放到十四个字。 */
export function wrapText(value: string, wide = false) {
  const chars = characters(value.trim()).filter((c, i, all) => c.trim() || (i > 0 && !/\p{Extended_Pictographic}/u.test(all[i + 1] ?? '')));
  const count = wide ? Math.max(1, Math.ceil(chars.length / 14)) : chars.length <= 5 ? 1 : Math.min(4, Math.ceil(chars.length / 6));
  const rows: string[][] = [];
  for (let i = 0, left = chars.length; i < count && left > 0; i++) {
    const row = chars.splice(0, Math.ceil(left / (count - i)));
    left -= row.length;
    rows.push(row);
  }
  return rows.length ? rows : [[' ']];
}
