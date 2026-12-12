export type Point = [number, number];
export type Show = { text: string; color: string; outline: Point[]; beats: number[] };
export type Shot = { x: number; y: number; color: string; seed: number; at: number };
export type LinkRecord = { kind: 'room' | 'show'; expires: number; id: string; key: string };
export const missingGlyph = (text: string) => /[^\p{Script=Han}a-zA-Z0-9\p{P}\s~+♡♥]/u.test(text);
export const duration = 20;
export const palette = ['#ffc270', '#ff7094', '#bf96ff', '#70ddff', '#88f2bd', '#fff3d9'];
export const presets = [
  { name: '生日', text: '生日快乐，愿你闪闪发光', color: palette[0] },
  { name: '纪念日', text: '岁岁年年，与你共度', color: palette[1] },
  { name: '跨年', text: '新年快乐，万事胜意', color: palette[3] }
];
export const initial: Show = { text: presets[0].text, color: palette[0], outline: [], beats: [] };
export const melody = Array.from({ length: 32 }, (_, i) => 1 + i * 0.6);
export function score(show: Show) {
  const beats = show.beats.length ? show.beats : melody;
  return [1, 1.6, 2.8, 4, 5.2, 6.4, 7.6, 8.8, 10, 11.2, 13, 14.2, 15.4, 16, 16.6, 17.2, 17.8, 18.4].map((time, i) => {
    const closest = beats.reduce((a, b) => (Math.abs(b - time) < Math.abs(a - time) ? b : a));
    const at = Math.abs(closest - time) < 0.3 ? closest : time;
    const framing = (time >= 10 && time < 16) || (show.outline.length && time >= 5 && time < 10);
    const x = framing ? (i % 2 ? 0.87 : 0.13) : [0.31, 0.68, 0.47, 0.2, 0.75, 0.41, 0.57][i % 7];
    return {
      at,
      seed: (i + 1) * 0.043,
      color: i % 4 === 3 ? palette[5] : show.color,
      x,
      y: framing ? 0.52 : [0.36, 0.42, 0.29, 0.45, 0.32][i % 5],
      size: framing ? 0.39 : i % 3 === 2 ? 1.16 : 0.81
    };
  });
}
