export type Point = [number, number];
// Legacy point lists and packed particle portraits can coexist in shared shows.
export type Outline = Point[] | string;
type Theme = 'birthday' | 'anniversary' | 'newyear';
export type Show = { theme?: Theme; voice?: boolean; text: string; color: string; outlines: Outline[]; beats: number[] };
export type Shot = { x: number; y: number; color: string; seed: number; at: number };
export type Shell = Shot & { size: number; style?: 0 | 1 | 2 | 3; formation?: 'image' | 'text' | 'willow'; photo?: number };
export type LinkRecord = { kind: 'room' | 'show'; expires: number; id: string; key: string };
export const duration = 60;
export const palette = ['#ffc270', '#ff7094', '#bf96ff', '#70ddff', '#88f2bd', '#fff3d9'];
export const presets = [
  { theme: 'birthday', name: '生日', text: '生日快乐，愿你闪闪发光', color: palette[0] },
  { theme: 'anniversary', name: '纪念日', text: '岁岁年年，与你共度', color: palette[1] },
  { theme: 'newyear', name: '跨年', text: '新年快乐，万事胜意', color: palette[3] }
] as const;
export const initial: Show = { theme: presets[0].theme, text: presets[0].text, color: palette[0], outlines: [], beats: [] };
const melody = Array.from({ length: Math.ceil((duration - 1) / 0.6) }, (_, i) => 1 + i * 0.6);

// Older links only carry beats from the first 20 seconds.
export function rhythm(show: Show) {
  const last = show.beats.at(-1);
  if (last === undefined) return melody;
  return [...show.beats, ...melody.filter((t) => t > last + 1.2)];
}

export function score(show: Show): Shell[] {
  const beats = rhythm(show);
  const photos = [8.8, 22, 35.2].slice(0, show.outlines.length);
  const textAt = show.text.trim() ? 46 : undefined;
  // Opening salvos, three portrait windows, a rising fan, then the
  // dedication and the closing willow. All times are in seconds.
  const times = [
    1, 1.6, 2.8, 4, 5.8, 7.6, 8.8, 10, 11.8, 13.6, 14.8, 16, 16.6, 17.2, 18.4, 19.6, 20.8, 22, 23.8, 25.6, 27.4, 28.6,
    29.2, 30.4, 31.6, 32.8, 34, 35.2, 37, 38.8, 40.6, 41.2, 41.8, 42.4, 43, 44.8, 46, 47.8, 49.6, 51.4, 53.2, 54.4, 55,
    55.6, 56.2, 56.8, 57.4, 58, 58.6, 59.2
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
    if (
      photos.some((t) => time >= t - 1.25 && time < t + 5.6) ||
      (textAt && time >= textAt - 1.25 && time < textAt + 6.8)
    )
      return { ...base, x: i % 2 ? 0.87 : 0.13, y: typeof show.outlines[0] === 'string' ? 0.615 : 0.57, size: 0.26, style: 0 };
    // Keep legacy links on the original sequence. New scenes repeat an
    // opening motif in the empty photo slots, always on the snapped beat.
    if (show.theme && (time < 4 || [8.8, 22, 35.2].includes(time))) {
      if (show.theme === 'anniversary') {
        const side = i % 2 ? 1 : -1;
        return { ...base, style: 2, x: time === 2.8 ? 0.5 : 0.5 + side * 0.155,
          y: time === 2.8 ? 0.29 : 0.4, size: time === 2.8 ? 0.58 : 0.8,
          color: side > 0 ? palette[5] : show.color };
      }
      if (show.theme === 'birthday')
        return { ...base, style: i % 2 ? 2 : 3, x: i % 2 ? 0.68 : 0.34,
          y: i % 2 ? 0.42 : 0.31, size: i % 2 ? 0.7 : 0.97 };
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

// Editing previews and the voice cue follow the same beat-snapped timeline.
export function clipRange(show: Show, segment: number | 'text') {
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
