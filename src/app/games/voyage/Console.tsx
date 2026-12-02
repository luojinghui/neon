'use client';

import type { ReactNode } from 'react';
import styles from './voyage.module.css';

export function Console({ station, children, display, meter }: { station: string; children: ReactNode; display: ReactNode; meter?: ReactNode }) {
  return <section className={styles.deck} data-console="beacon" aria-label="守住最后一盏灯">
    <header className={styles.rail}><span>{station}</span>{meter}</header>
    <div className={styles.layout}>
      <div className={styles.display}>{display}</div>
      <div className={styles.instruments}>{children}</div>
    </div>
  </section>;
}

export function Steps({ current, total }: { current: number; total: number }) {
  return <span className={styles.steps} aria-label={`进度 ${current} / ${total}`}>
    {Array.from({ length: total }, (_, index) => <i key={index} data-lit={index < current}/>)}
  </span>;
}
