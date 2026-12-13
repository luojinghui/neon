export type Mode = 'video' | 'album' | 'audio' | 'online';
export const labels = { video: '一起看视频', album: '一起看相册', audio: '一起听音频', online: '一起听音乐' };
export interface Track {
  id: string;
  title: string;
  artist: string;
  url: string;
  source: string;
  download: string;
  license: string;
  link: string;
}
export interface FileInfo {
  name: string;
  type: string;
  size: number;
}
export interface Invitation {
  roomId: string;
  id: string;
  host: boolean;
  names: string[];
  mode: Mode;
  files: FileInfo[];
  queue: Track[];
}
export interface Mark {
  index: number;
  at: number;
  author: number;
}
export interface Stroke extends Mark {
  points: number[];
}
export type Signal = RTCSessionDescriptionInit | (RTCIceCandidateInit & { type: 'candidate' });
export type Playback = { time: number; at: number; playing: boolean };
export type TogetherEvent = { id: string; roomId: string } & (
  | ({ kind: 'invite' } & Invitation)
  | { kind: 'start'; time: number; config: RTCConfiguration }
  | { kind: 'waiting' }
  | { kind: 'repair'; config: RTCConfiguration }
  | { kind: 'resumed'; now: number; queue: Track[]; index: number; epoch: number; ready: number; marks: Mark[]; strokes: Stroke[]; playback: Playback }
  | { kind: 'signal'; signal: Signal }
  | { kind: 'ready'; count: number; epoch: number }
  | { kind: 'change'; index: number; epoch: number; at: number }
  | { kind: 'queue'; queue: Track[] }
  | ({ kind: 'playback' } & Playback)
  | ({ kind: 'mark' | 'undo' | 'clear' } & Mark)
  | ({ kind: 'stroke' } & Stroke)
  | { kind: 'reaction'; emoji: string }
  | { kind: 'end'; reason: string }
);
export const clock = (n: number) =>
  Math.floor(n / 60)
    .toString()
    .padStart(2, '0') +
  ':' +
  Math.floor(n % 60)
    .toString()
    .padStart(2, '0');
export const bytes = (n: number) => (n < 1024 * 1024 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');
export const total = (files: FileInfo[]) => files.reduce((n, f) => n + f.size, 0);
export const message = (error: unknown) => (error instanceof Error ? error.message : '操作失败，请重试');
export function download(url: string, name: string) {
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener noreferrer';
  if (url.startsWith('https:')) link.target = '_blank';
  link.click();
}
export function png(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (blob) {
      const url = URL.createObjectURL(blob);
      download(url, name + '.png');
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
  });
}
