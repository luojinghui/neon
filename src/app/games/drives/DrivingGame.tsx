'use client';

import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { EmbeddedGameProps } from '../types';
import { drives, type DriveId } from './collection';
import { Metrics, type Receipt } from './Cabinet';
import { Sling } from './Sling';
import { Rally } from './Rally';
import { Rover } from './Rover';
import { NightBus } from './NightBus';
import styles from './drives.module.css';

const games = { sling: Sling, rally: Rally, rover: Rover, nightbus: NightBus };
function readBest(id: DriveId) {
  try { return Math.max(0, Number(localStorage.getItem('neon:drives:' + id)) || 0); } catch { return 0; }
}

export default function DrivingGame({ id, paused: suspended = false, onStatusChange }: EmbeddedGameProps & { id: DriveId }) {
  const spec = drives[id], Game = games[id];
  const [phase, setPhase] = useState<'intro' | 'play' | 'pause' | 'end'>('intro');
  const [attempt, setAttempt] = useState(0);
  const [best, setBest] = useState(0);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const action = useRef<HTMLButtonElement>(null);
  useEffect(() => { setBest(readBest(id)); }, [id]);
  useEffect(() => {
    const hide = () => { if (document.hidden) setPhase(p => p === 'play' ? 'pause' : p); };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  useEffect(() => {
    onStatusChange?.(phase === 'intro' ? '候车中' : phase === 'end' ? receipt?.title || '已结束' : '行程中');
  }, [onStatusChange, phase, receipt]);
  useEffect(() => {
    if (phase === 'pause' || phase === 'end') action.current?.focus({ preventScroll: true });
  }, [phase]);
  const start = () => { setReceipt(null); setAttempt(n => n + 1); setPhase('play'); };
  const finish = useCallback((result: Receipt) => {
    if (result.won) {
      const record = Math.max(readBest(id), result.score);
      setBest(record);
      try { localStorage.setItem('neon:drives:' + id, String(record)); } catch { /* Private browsing. */ }
    }
    setReceipt(result); setPhase('end');
  }, [id]);
  const playing = phase === 'play' || phase === 'pause';
  return <section aria-label={spec.title} className={styles.cabinet}>
    {playing ? <>
      <header className={styles.toolbar}>
        <div className={styles.location}><Icon name="environment" tone="primary" />{spec.location}<span>{spec.english}</span></div>
        <Button size="sm" variant="ghost" icon={<Icon name="pause" />} disabled={phase === 'pause'} onClick={() => setPhase('pause')}>暂停</Button>
      </header>
      <div hidden={phase === 'pause'}><Game key={attempt} paused={suspended || phase === 'pause'} finish={finish} /></div>
      {phase === 'pause' && <div className={styles.pause}>
        <Icon name="pause" size={28} tone="primary" /><h2>中途停靠</h2><p>当前行程已保留。</p>
        <div className={styles.actions}><Button ref={action} variant="primary" onClick={() => setPhase('play')}>继续行程</Button>
          <Button onClick={() => setPhase('intro')}>返回出发点</Button></div>
      </div>}
    </> : <div className={styles.ticket}>
      <div className={styles.art}><Image src={`/drive-art/${id}.webp`} alt="" fill unoptimized priority style={{ objectFit: 'cover' }} /></div>
      <div className={styles.brief}>
        <div className={styles.location}><Icon name="environment" tone="primary" />{spec.location}<span>／ {spec.genre}</span></div>
        <div><span className={styles.english} lang="en">{spec.english}</span>
          <h1>{receipt ? receipt.title : spec.title}</h1></div>
        <p>{receipt ? receipt.detail : spec.briefing}</p>
        <Metrics items={receipt ? [['本局得分', receipt.score], ['个人最佳', best || '—']] : [['驾驶方式', spec.control], ['本趟目标', spec.goal]]} />
        <div className={styles.actions}>
          <Button size="lg" ref={action} variant="primary" icon={<Icon name={receipt ? 'redo' : 'caret-right-filled'} />} onClick={start}>
            {receipt ? '再玩一局' : '开始游戏'}</Button>
          {receipt ? <Button variant="ghost" onClick={() => { setReceipt(null); setPhase('intro'); }}>查看玩法</Button>
            : best > 0 && <span className={styles.record}><Icon name="trophy" />个人最佳 {best}</span>}
        </div>
      </div>
    </div>}
  </section>;
}
