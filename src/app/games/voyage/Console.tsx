'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { plates, type VoyageId } from './Art';
import styles from './voyage.module.css';

export function Console({ game, station, children, display, meter }: { game: VoyageId; station: string; children: ReactNode; display: ReactNode; meter?: ReactNode }) {
  const [serial, band, name] = plates[game];
  return <section className={styles.deck} data-console={game} aria-label={name}>
    <header className={styles.rail}><span><i/>{band} · {serial}</span><span>{station}</span></header>
    <div className={styles.layout}><div className={styles.display}>{display}</div>
      <div className={styles.controls}>{meter}<div className={styles.instruments}>{children}</div></div>
    </div>
  </section>;
}

export function Steps({ current, total }: { current: number; total: number }) {
  return <span className={styles.steps} aria-label={`进度 ${current} / ${total}`}>
    {Array.from({ length: total }, (_, index) => <i key={index} data-lit={index < current}/>)}
  </span>;
}

export function ShareLink({ url, label = '复制邀请链接' }: { url: string; label?: string }) {
  const [sent, setSent] = useState('');
  const [fallback, setFallback] = useState('');
  return <div className={styles.share}><Button icon={<Icon name="link"/>} onClick={async () => {
    try { await navigator.clipboard.writeText(url); setSent(url); }
    catch { setFallback(url); }
  }}>{sent === url ? '已复制链接' : label}</Button>
    {fallback === url && <Input aria-label="手动复制链接" readOnly data-selectable value={url} onFocus={event => event.target.select()}/>}
  </div>;
}
