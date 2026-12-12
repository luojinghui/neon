import { useState, useRef, type RefObject, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { Command, State } from './useTogether';
import { png, type Stroke } from './types';
import styles from './together.module.css';

type Point = Pick<Stroke, 'points' | 'author'>;
function line(points: number[]) {
  const vertices = [];
  for (let i = 0; i < points.length; i += 2) vertices.push(`${points[i] * 1000},${points[i + 1] * 1000}`);
  if (vertices.length === 1) vertices.push(vertices[0]);
  return vertices.join(' ');
}
export function Canvas({
  s,
  at,
  send,
  media,
  drawing
}: {
  s: State;
  at: number;
  send: Command;
  media: RefObject<HTMLVideoElement | HTMLImageElement | null>;
  drawing: boolean;
}) {
  const [draft, set] = useState<number[]>([]);
  const pointer = useRef<number | null>(null);
  const lines = s.strokes.filter((item) => item.index === s.index && Math.abs(item.at - at) < 0.5);
  const all: Point[] = draft.length ? [...lines, { points: draft, author: s.host ? 0 : 1 }] : lines;
  const ref = useRef<SVGSVGElement>(null);
  const coord = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.min(1, Math.max(0, n));
    return [clamp((e.clientX - r.x) / r.width), clamp((e.clientY - r.y) / r.height)];
  };
  function capture() {
    const v = media.current,
      svg = ref.current;
    if (!v || !svg) return;
    const c = document.createElement('canvas');
    const w = v instanceof HTMLImageElement ? v.naturalWidth : v.videoWidth,
      h = v instanceof HTMLImageElement ? v.naturalHeight : v.videoHeight;
    if (!w || !h) return;
    const scale = Math.min(1, 4096 / Math.max(w, h));
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    const g = c.getContext('2d')!;
    g.drawImage(v, 0, 0, c.width, c.height);
    for (const item of lines) {
      const p = item.points;
      g.strokeStyle = getComputedStyle(svg)
        .getPropertyValue(item.author ? '--pen-b' : '--pen-a')
        .trim();
      g.lineWidth = Math.max(2, (4 * c.width) / svg.clientWidth);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(p[0] * c.width, p[1] * c.height);
      for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] * c.width, p[i + 1] * c.height);
      g.stroke();
    }
    png(c, '一起看-标记画面');
  }
  return (
    <>
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        ref={ref}
        className={styles.ink}
        data-drawing={drawing}
        onPointerDown={(e) => {
          if (pointer.current !== null || !drawing) return;
          pointer.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          set(coord(e));
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== pointer.current) return;
          const next = coord(e);
          set((p) => (p.length >= 512 ? p : [...p, ...next]));
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== pointer.current) return;
          pointer.current = null;
          if (draft.length) send('stroke', { points: draft, at });
          set([]);
        }}
        onPointerCancel={() => {
          pointer.current = null;
          set([]);
        }}
      >
        {all.map((item, i) => (
          <polyline
            key={i}
            fill="none"
            points={line(item.points)}
            stroke={item.author ? 'var(--pen-b)' : 'var(--pen-a)'}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      {drawing && (
        <div className={styles.paint}>
          <Button
            size="sm"
            icon={<Icon name="undo" />}
            disabled={!lines.some((item) => item.author === (s.host ? 0 : 1))}
            onClick={() => send('undo', { at })}
          >
            撤销
          </Button>
          <Button size="sm" disabled={!lines.length} onClick={() => send('clear', { at })}>
            清除
          </Button>
          <Button size="sm" onClick={capture}>
            存画面
          </Button>
        </div>
      )}
    </>
  );
}
