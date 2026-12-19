import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { defaultPen, inkLayer, type Stroke } from './ink';
import type { Point } from './image';

export function position(e: PointerEvent<HTMLCanvasElement>): Point {
  const rect = e.currentTarget.getBoundingClientRect();
  return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
}

// The live stroke is separate from the photo render and the undo stack.
// Only commit one immutable entry when the finger lifts.
export function useBrush(active: boolean, strokes: Stroke[], commit: (strokes: Stroke[]) => void) {
  const [pen, setPen] = useState(defaultPen);
  const layer = useRef<HTMLCanvasElement>(null);
  const pending = useRef<{ id: number; stroke: Stroke; frame?: number } | null>(null);
  useEffect(() => {
    const canvas = layer.current;
    if (!active || !canvas) return;
    inkLayer(canvas, strokes);
    return () => {
      if (pending.current?.frame !== undefined) cancelAnimationFrame(pending.current.frame);
      pending.current = null;
    };
  }, [active, strokes]);
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || !layer.current || pending.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const stroke = { ...pen, points: [position(e)] };
    pending.current = { id: e.pointerId, stroke };
    inkLayer(layer.current, [...strokes, stroke]);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const current = pending.current;
    if (!current || current.id !== e.pointerId) return;
    const p = position(e);
    const points = current.stroke.points;
    const last = points[points.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 0.002) return;
    points.push(p);
    if (current.frame === undefined)
      current.frame = requestAnimationFrame(() => {
        if (layer.current) inkLayer(layer.current, [...strokes, current.stroke]);
        current.frame = undefined;
      });
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    const current = pending.current;
    if (!current || current.id !== e.pointerId) return;
    if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    pending.current = null;
    commit([...strokes, current.stroke]);
  }
  return { layer, pen, setPen, start, move, end };
}
