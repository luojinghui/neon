export type Point = [number, number];
export type Show = { text: string; color: string; outline: Point[]; beats: number[] };
export type Shot = { x: number; y: number; color: string; seed: number; at: number };
export type Shell = Shot & { size: number; formation?: 'image' | 'text' | 'willow' };
export type LinkRecord = { kind: 'room' | 'show'; expires: number; id: string; key: string };
export const duration = 20;
export const palette = ['#ffc270', '#ff7094', '#bf96ff', '#70ddff', '#88f2bd', '#fff3d9'];
export const presets = [
  { name: '生日', text: '生日快乐，愿你闪闪发光', color: palette[0] },
  { name: '纪念日', text: '岁岁年年，与你共度', color: palette[1] },
  { name: '跨年', text: '新年快乐，万事胜意', color: palette[3] }
];
export const initial: Show = { text: presets[0].text, color: palette[0], outline: [], beats: [] };
export const melody = Array.from({ length: 32 }, (_, i) => 1 + i * 0.6);
export function score(show: Show): Shell[] {
  const beats = show.beats.length ? show.beats : melody;
  return [1, 1.6, 2.8, 4, 5.2, 6.4, 7.6, 8.8, 10, 11.2, 13, 14.2, 15.4, 16, 16.6, 17.2, 17.8, 18.4].map((time, i) => {
    const closest = beats.reduce((a, b) => (Math.abs(b - time) < Math.abs(a - time) ? b : a));
    const at = Math.abs(closest - time) < 0.3 ? closest : time;
    // Formation shells share the same timing, light, reflection and sound cue.
    const formation =
      time === 5.2 && show.outline.length
        ? 'image'
        : time === 10 && show.text.trim()
          ? 'text'
          : time === 16.6
            ? 'willow'
            : undefined;
    if (formation)
      return {
        at,
        seed: (i + 1) * 0.043,
        x: 0.5,
        y: formation === 'willow' ? 0.295 : 0.338,
        size: 1.16,
        color: show.color,
        formation
      };
    // Move the preceding burst aside too. Its falling trails outlive the
    // next launch and would cross the first line of text on small screens.
    const framing = (show.text.trim() && time >= 8.8 && time < 15) || (show.outline.length && time >= 4 && time < 10);
    const x = framing ? (i % 2 ? 0.87 : 0.13) : [0.31, 0.68, 0.47, 0.2, 0.75, 0.41, 0.57][i % 7];
    if (time >= 15.4)
      return {
        at,
        seed: (i + 1) * 0.043,
        color: i % 2 ? palette[5] : show.color,
        x: i % 2 ? 0.84 : 0.16,
        y: time < 17 ? 0.42 : 0.51,
        size: time < 17 ? 0.72 : 0.53
      };
    return {
      at,
      seed: (i + 1) * 0.043,
      color: i % 4 === 3 ? palette[5] : show.color,
      x,
      y: framing ? 0.57 : [0.36, 0.42, 0.29, 0.45, 0.32][i % 5],
      size: framing ? 0.39 : i % 3 === 2 ? 1.16 : 0.81
    };
  });
}
