import { characters } from '../../../lib/fireworksText';
import type { Backdrop } from './backdrop/choice';
import type { Look } from './card/model';
import { endingAge, stageFor, type Figure, type Kind } from './stage/score';

export type Point = [number, number];
// Legacy point lists and packed particle portraits can coexist in shared shows.
export type Outline = Point[] | string;
type Theme = 'birthday' | 'anniversary' | 'newyear';
export const showLengths = [30, 60, 90, 120] as const;
export const endings = {
  heart: '心动',
  rain: '金雨',
  stars: '流星',
  butterfly: '翩蝶',
  flower: '花开',
  rings: '双环',
  emoji: 'Emoji',
  none: '无'
};
export type Ending = keyof typeof endings;
export type Segment = number | 'text' | 'wish' | 'end' | { index: number };
export type Show = {
  theme?: Theme;
  voice?: boolean;
  text: string;
  color: string;
  outlines: Outline[];
  beats: number[];
  // Strings are captions, numbers reference the packed gallery. No source image is shared.
  sequence?: (string | number)[];
  duration?: (typeof showLengths)[number];
  ending?: Ending;
  sign?: string;
  emoji?: string;
  // Missing on works made before backdrops: the lake at dusk.
  backdrop?: Backdrop;
  // Works without a version keep the original score, renderer and scenery.
  version?: 2;
  light?: 'bright' | 'soft';
  // Take the colours from the card until one is picked by hand.
  match?: boolean;
  // Derived from the card for playback (stage/match.ts), never published.
  cast?: { motif: Figure; name: string; set: string[] };
};
export type Shot = { x: number; y: number; color: string; seed: number; at: number };
export type Shell = Shot & {
  size: number;
  style?: 0 | 1 | 2 | 3;
  formation?: 'image' | 'text' | 'willow' | 'ending';
  photo?: number;
  index?: number;
  // The rest only appears in the second score. Mines burst from the ground.
  kind?: Kind;
  colors?: string[];
  rise?: number;
  hero?: boolean;
  soft?: number;
  spin?: number;
  mute?: boolean;
  quiet?: boolean;
};
export type LinkRecord = { kind: 'room' | 'show'; expires: number; id: string; key: string; look?: Pick<Look, 'gift' | 'palette'> };
export const duration = 60;
export const showDuration = (show: Show): number => show.duration ?? duration;
export const palette = ['#ffc078', '#ff9eb0', '#be9aff', '#79ceff', '#82e9ce', '#fff6e6'];
export const presets = [
  {
    theme: 'birthday',
    name: '生日',
    words: ['今天的星光', '都来为你许愿', '生日快乐 🎂', '新的一岁', '平安喜乐', '愿你闪闪发光'],
    color: palette[0]
  },
  {
    theme: 'anniversary',
    name: '纪念日',
    words: ['遇见你以后', '所有平凡的夜晚', '都亮了起来 ✨', '和你一起', '慢慢走过四季', '再看无数次烟花'],
    color: palette[1]
  },
  {
    theme: 'newyear',
    name: '跨年',
    words: ['烟火向星辰', '所愿皆成真', '新年快乐 🎆', '新的一年', '万事顺遂', '我们一起出发'],
    color: palette[3]
  }
] as const;
export const initial: Show = {
  version: 2,
  light: 'bright',
  match: true,
  theme: presets[1].theme,
  text: presets[1].words[0],
  color: palette[1],
  outlines: [],
  beats: [],
  duration,
  sequence: presets[1].words.slice(0, 3),
  ending: 'butterfly',
  emoji: '💖',
  sign: '与你 · 岁岁年年'
};
/** 回赠的烟花：沿用收到的主题、配色和场景。对方的文字、人像和照片不带走。 */
export function replyShow({ theme = initial.theme, color, backdrop, version, match = false, light = initial.light }: Show): Show {
  const sequence = ['收到你的烟花', '也想让你看看', '这片夜空 ✨'];
  return { ...initial, theme, color, light, match: version ? match : false, text: sequence[0], sequence, ...(backdrop && backdrop.scene !== 'photo' && { backdrop }) };
}
const melody = Array.from({ length: Math.ceil((120 - 1) / 0.6) }, (_, i) => 1 + i * 0.6);

export function rhythm(show: Show) {
  const beats = show.beats.filter((t) => t < showDuration(show));
  const last = beats.at(-1);
  return [...beats, ...melody.filter((t) => t < showDuration(show) && (last === undefined || t > last + 1.2))];
}

function legacyScore(show: Show): Shell[] {
  const beats = rhythm(show);
  const photos = [8.8, 22, 35.2].slice(0, show.outlines.length);
  const textAt = show.text.trim() ? 46 : undefined;
  // Opening salvos, three portrait windows, a rising fan, then the
  // dedication and the closing willow. All times are in seconds.
  const times = [
    1, 1.6, 2.8, 4, 5.8, 7.6, 8.8, 10, 11.8, 13.6, 14.8, 16, 16.6, 17.2, 18.4, 19.6, 20.8, 22, 23.8, 25.6, 27.4, 28.6, 29.2, 30.4,
    31.6, 32.8, 34, 35.2, 37, 38.8, 40.6, 41.2, 41.8, 42.4, 43, 44.8, 46, 47.8, 49.6, 51.4, 53.2, 54.4, 55, 55.6, 56.2, 56.8,
    57.4, 58, 58.6, 59.2
  ];
  return times.map((time, i) => {
    const closest = beats.reduce((a, b) => (Math.abs(b - time) < Math.abs(a - time) ? b : a));
    const at = Math.abs(closest - time) < 0.26 ? closest : time;
    const seed = ((i + 1) * 0.043) % 1;
    const photo = photos.indexOf(time);
    const formation = photo >= 0 ? 'image' : time === textAt ? 'text' : time === 56.2 ? 'willow' : undefined;
    if (formation)
      return {
        at,
        seed,
        x: 0.5,
        y: formation === 'willow' ? 0.295 : 0.338,
        size: 1.16,
        color: show.color,
        formation,
        photo
      };
    const base = { at, seed, color: i % 4 === 3 ? palette[5] : show.color };
    // Move preceding trails aside before the next formation rises.
    if (photos.some((t) => time >= t - 1.25 && time < t + 5.6) || (textAt && time >= textAt - 1.25 && time < textAt + 6.8))
      return { ...base, x: i % 2 ? 0.87 : 0.13, y: typeof show.outlines[0] === 'string' ? 0.615 : 0.57, size: 0.26, style: 0 };
    // Keep legacy links on the original sequence. New scenes repeat an
    // opening motif in the empty photo slots, always on the snapped beat.
    if (show.theme && (time < 4 || [8.8, 22, 35.2].includes(time))) {
      if (show.theme === 'anniversary') {
        const side = i % 2 ? 1 : -1;
        return {
          ...base,
          style: 2,
          x: time === 2.8 ? 0.5 : 0.5 + side * 0.155,
          y: time === 2.8 ? 0.29 : 0.4,
          size: time === 2.8 ? 0.58 : 0.8,
          color: side > 0 ? palette[5] : show.color
        };
      }
      if (show.theme === 'birthday')
        return { ...base, style: i % 2 ? 2 : 3, x: i % 2 ? 0.68 : 0.34, y: i % 2 ? 0.42 : 0.31, size: i % 2 ? 0.7 : 0.97 };
      return { ...base, style: 1, x: [0.24, 0.76, 0.5][i % 3], y: 0.32, size: 0.86 };
    }
    if (time >= 53.2)
      return {
        ...base,
        color: i % 2 ? palette[5] : show.color,
        x: i % 2 ? 0.84 : 0.16,
        y: time < 56.8 ? 0.42 : 0.51,
        size: show.theme === 'newyear' ? 0.83 : time < 56.8 ? 0.72 : 0.53
      };
    if (time >= 40.6 && time <= 43) {
      const position = (time - 40.6) / 2.4;
      return { ...base, x: 0.16 + 0.68 * position, y: 0.44 - 0.18 * Math.sin(position * Math.PI), size: 0.72 };
    }
    return {
      ...base,
      x: [0.31, 0.68, 0.47, 0.2, 0.75, 0.41, 0.57][i % 7],
      y: [0.36, 0.42, 0.29, 0.45, 0.32][i % 5],
      size: i % 3 === 2 ? 1.16 : 0.81
    };
  });
}

export type Slot = { index: number; photo: boolean; at: number; start: number; end: number; fly: number; fall: number; still: number };
export type Finale = { at: number; start: number; end: number; style: Ending; sign: string; emoji: string };
/** The second score holds at `wish` until someone lets go, then opens fire at `blast`. */
export type Stage = {
  wish: number;
  blast: number;
  over: number;
  build: number;
  name?: { at: number; hold: number; text: string };
  set: string[];
  text: string[];
};
export type Plan = { slots: Slot[]; finale: Finale | null; duration: number; track: Shell[]; stage?: Stage };
const round = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// The particle simulation uses a fixed clock. Only compress the flight and
// release once a full-length effect would collide with the next cue.
export function waveAge(slot: Slot, time: number) {
  const age = time - slot.at;
  if (age <= 0) return age;
  const arrival = slot.photo ? 1.5 : 1.14,
    release = slot.photo ? 3.3 : 5.36,
    gone = slot.photo ? 5.1 : 7.32;
  if (age < slot.fly) return (arrival * age) / slot.fly;
  if (time < slot.fall) return arrival + (release - arrival) * clamp((age - slot.fly) / (slot.fall - slot.at - slot.fly));
  return release + (gone - release) * clamp((time - slot.fall) / (slot.end - slot.fall));
}

export function sequenceFor(show: Show): Plan {
  const duration = showDuration(show);
  if (!show.sequence) return { duration, slots: [], finale: null, track: legacyScore(show) };
  if (show.version === 2) return stageFor(show, duration);
  const { sequence, color, theme = 'anniversary', ending = 'none' } = show;
  const short = duration === 30,
    count = sequence.length;
  const tail = ending === 'none' ? 0 : short ? Math.max(4.9, 6.9 - count * 0.17) : 7.8;
  const last = round(duration - tail);
  const finale = tail
    ? {
        at: last,
        start: round(last - 0.95),
        end: duration,
        style: ending,
        sign: show.sign?.trim() ?? '',
        emoji: show.emoji ?? '💖'
      }
    : null;
  const intro = short && count >= 8 ? 1.55 : 3.4;
  const available = last - intro;
  const weights = sequence.map((item) => (typeof item === 'number' ? 1 : 1.03 + characters(item).length * 0.006));
  const total = weights.reduce((a, b) => a + b, 0);
  const scale = Math.min(8.6, available / (total || 1));
  const slack = Math.max(0, available - scale * total);
  const lead = Math.min(18, slack / (count + 1));
  const gap = (slack - lead) / (count || 1);
  let next = intro + lead;
  // Only snap when there's room on either side. Compute the actual slot ends
  // from those snapped times so two subjects can never be visible at once.
  const starts = weights.map((weight) => {
    const target = next;
    const margin = Math.min(0.23, Math.max(0, (scale - 2) * 0.1));
    const closest = show.beats.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a), Infinity);
    next += weight * scale + gap;
    return round(Math.abs(closest - target) < margin ? closest : target);
  });
  const slots = sequence.map((item, index) => {
    const at = starts[index],
      photo = typeof item === 'number';
    const span = Math.min((starts[index + 1] ?? last) - at - 0.075, photo ? 7.1 : 8.4);
    const fly = Math.min(photo ? 1.5 : 1.14, span * 0.207);
    const end = round(at + span);
    const fall = round(end - Math.min(1.82, span * 0.235));
    return {
      index,
      photo,
      at,
      start: round(at - Math.min(0.95, span * 0.245)),
      end,
      fly,
      fall,
      still: round(fall - Math.min(0.45, (fall - at - fly) * 0.5))
    };
  });
  const track: Shell[] = [];
  const accent = theme === 'birthday' ? '#b9caff' : theme === 'newyear' ? '#ffcb86' : '#dbbaff';
  const hues = [color, accent, '#ffe3af', color, '#ffe5da', '#a5dbff'];
  const motif = ({ anniversary: 2, birthday: 3, newyear: 1 } as const)[theme];
  function launch(
    at: number,
    x: number,
    y: number,
    size: number,
    style: Shell['style'],
    hue = color,
    formation?: Shell['formation'],
    index?: number
  ) {
    const photo = index === undefined ? undefined : sequence[index];
    track.push({
      at: round(at),
      x,
      y,
      size,
      style,
      color: hue,
      formation,
      index,
      photo: typeof photo === 'number' ? photo : undefined,
      seed: ((track.length + 1) * 0.137) % 1
    });
  }
  let passage = 0;
  function bridge(a: number, b: number) {
    const space = b - a;
    if (space < 1.6) return;
    const count = Math.max(1, Math.round(space / 1.24));
    const step = (space - 0.9) / count;
    for (let i = 0; i < count; i++) {
      const j = passage++,
        t = a + 0.23 + i * step,
        near = b - t < 3.15;
      const x = near ? (j % 2 ? 0.14 : 0.86) : [0.28, 0.62, 0.45, 0.79, 0.32, 0.53, 0.72, 0.19][j % 8];
      launch(
        t,
        x,
        near ? 0.49 : [0.29, 0.4, 0.31, 0.41, 0.36][j % 5],
        near ? 0.45 : [0.9, 0.77, 1.04, 0.82, 0.52, 0.74][j % 6],
        near ? 2 : ([1, motif, 3, 0, 2] as const)[j % 5],
        hues[j % 6]
      );
      if (j % 4 === 1 && !near && step > 0.7) launch(t + 0.37, 1 - x, 0.42, 0.56, 2, hues[(j + 2) % 6]);
    }
  }
  const first = slots[0]?.at ?? last;
  if (first > 2.4) {
    launch(0.92, 0.21, 0.395, 0.68, motif, color);
    launch(1.51, 0.8, 0.425, 0.61, 2, accent);
    launch(2.1, 0.14, 0.53, 0.28, 0, '#ffe3af');
    bridge(2.95, first);
  }
  for (const { photo, index, at, end } of slots) {
    launch(at, 0.5, 0.344, photo ? 0.98 : 0.91, 1, color, photo ? 'image' : 'text', index);
    const flipped = index % 2 === 0;
    if (end - at > 3.2) launch(at + 1.38, flipped ? 0.09 : 0.91, 0.61, 0.24, 0, accent);
    if (end - at > 5.3) launch(at + 2.36, flipped ? 0.88 : 0.12, 0.613, 0.24, 0, '#ffcf93');
    if (end - at > 6.2) launch(end - 1.15, flipped ? 0.8 : 0.2, 0.51, 0.37, 2, color);
    bridge(end - 0.12, slots[index + 1]?.at ?? last);
  }
  if (finale) {
    const rain = finale.style === 'rain';
    launch(last, 0.5, 0.3, rain ? 1.1 : 0.72, 1, rain ? '#ffce78' : color, rain ? 'willow' : 'ending');
    if (finale.style !== 'stars') {
      launch(last + 0.35, 0.135, 0.46, 0.39, 2, '#ffe2ae');
      launch(last + 0.64, 0.865, 0.455, 0.39, 2, rain ? '#ffba60' : accent);
    }
  }
  return { slots, finale, duration, track };
}

/** Where the ending's own 7.8 second clock stands. */
export function finaleAge(show: Show, finale: Finale, time: number) {
  return show.version === 2 ? endingAge(finale, time) : ((time - finale.at) * 7.8) / (finale.end - finale.at);
}
export function score(show: Show) {
  return sequenceFor(show).track;
}

// Editing previews and the voice cue follow the same beat-snapped timeline.
export function clipRange(show: Show, segment: Segment) {
  if (show.sequence) {
    const { slots, finale } = sequenceFor(show);
    if (segment === 'end') return finale ?? undefined;
    if (segment === 'wish') {
      const { stage } = sequenceFor(show);
      return stage && { start: stage.wish - 0.4, end: finale?.start ?? showDuration(show) };
    }
    const slot = slots.find((s) =>
      typeof segment === 'object'
        ? s.index === segment.index
        : segment === 'text'
          ? !s.photo
          : show.sequence![s.index] === segment
    );
    if (!slot) return;
    const firstWords = show.sequence.findIndex((item) => typeof item === 'string');
    return { start: show.voice && firstWords === slot.index ? Math.max(0, slot.at - 2.8) : slot.start, end: slot.end };
  }
  const shell = score(show).find((s) =>
    segment === 'text' ? s.formation === 'text' : s.formation === 'image' && s.photo === segment
  );
  if (!shell) return;
  return {
    start: shell.at - (segment === 'text' && show.voice ? 2.8 : 1),
    end: shell.at + (segment === 'text' ? 7.1 : 5.9)
  };
}

export const dedication = '抬头，这一朵送给你。';
