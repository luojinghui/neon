import { useEffect, useRef, type PointerEvent } from 'react';
import type { Point } from './image';
import { position } from './useBrush';
import type { Nudge } from './warp';

type Options = {
  size: number;
  /** Map a normalized canvas position to the uncropped photo. */
  locate: (p: Point) => Point;
  /** Draw the drag in progress, or restore the committed photo. */
  preview: (nudge: Nudge | null) => void;
  commit: (nudge: Nudge) => void;
};

/** One undo entry per drag, committed when the finger lifts. */
export function useNudge({ size, locate, preview, commit }: Options) {
  const pending = useRef<{ id: number; nudge: Nudge; frame?: number } | null>(null);
  useEffect(
    () => () => {
      if (pending.current?.frame !== undefined) cancelAnimationFrame(pending.current.frame);
    },
    []
  );
  function start(e: PointerEvent<HTMLCanvasElement>) {
    if (!e.isPrimary || pending.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const nudge = { size, points: [locate(position(e))] };
    pending.current = { id: e.pointerId, nudge };
    preview(nudge);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const current = pending.current;
    if (!current || current.id !== e.pointerId) return;
    const { points } = current.nudge;
    const p = locate(position(e)),
      last = points[points.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 0.001) return;
    points.push(p);
    current.frame ??= requestAnimationFrame(() => {
      current.frame = undefined;
      preview(current.nudge);
    });
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    const current = pending.current;
    if (!current || current.id !== e.pointerId) return;
    if (current.frame !== undefined) cancelAnimationFrame(current.frame);
    pending.current = null;
    if (current.nudge.points.length > 1) commit(current.nudge);
    else preview(null);
  }
  return { start, move, end };
}
