'use client';

import { useEffect, useReducer, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import styles from './drives.module.css';

export interface Receipt { won: boolean; title: string; detail: string; score: number }
export interface SessionProps { paused: boolean; finish: (receipt: Receipt) => void }

export function Metrics({ items }: { items: [string, ReactNode][] }) {
  return <dl className={styles.metrics}>{items.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
export function Stage({ children, label }: { children: ReactNode; label: string }) {
  return <svg className={styles.stage} viewBox="0 0 480 240" role="img" aria-label={label}>{children}</svg>;
}
export function Message({ children }: { children: ReactNode }) {
  return <p className={styles.message} role="status">{children}</p>;
}

// Real-time scenes simulate at 60 Hz and repaint at 30 Hz. A suspended tab never
// accumulates a backlog of catch-up steps.
export function useDriveClock(active: boolean, step: (dt: number) => void) {
  const update = useRef(step);
  useEffect(() => { update.current = step; }, [step]);
  const [, paint] = useReducer(n => n + 1, 0);
  useEffect(() => {
    if (!active) return;
    let frame = 0, last = 0, pending = 0;
    const draw = (now: number) => {
      pending += last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      if (pending >= 1 / 30) {
        while (pending >= 1 / 60) { update.current(1 / 60); pending -= 1 / 60; }
        paint();
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [active]);
}
export function Pedal({ label, pressed, paused, change }: {
  label: string; pressed: boolean; paused: boolean; change: (on: boolean) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!paused) ref.current?.focus({ preventScroll: true }); }, [paused]);
  return <Button ref={ref} variant="primary" size="lg" className={styles.pedal}
    aria-pressed={pressed} disabled={paused} onPointerDown={e => {
      if (e.button !== 0 || !e.isPrimary) return;
      e.currentTarget.setPointerCapture(e.pointerId); change(true);
    }} onPointerUp={e => { if (e.isPrimary) change(false); }}
    onLostPointerCapture={() => change(false)} onPointerCancel={() => change(false)}
    onContextMenu={e => e.preventDefault()} onKeyDown={e => {
      if (e.key === ' ') { e.preventDefault(); if (!e.repeat) change(true); }
    }} onKeyUp={e => { if (e.key === ' ') { e.preventDefault(); change(false); } }}
    onClick={e => { if (e.detail === 0) change(!pressed); }}
    onBlur={() => change(false)}>{label}</Button>;
}
