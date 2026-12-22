'use client';

import { GameSession } from '../GameSession';

import dynamic from 'next/dynamic';
import type { EmbeddedGameProps } from '../types';
import { hallClass, PoolBall } from './parts';
import styles from './pool.module.css';

const PoolGame = dynamic(() => import('./PoolGame').then(module => module.PoolGame), {
  ssr: false,
  loading: () => (
    <div className={`${hallClass} ${styles.loading}`}>
      <PoolBall id={8} className={styles.loadingBall} />
      <span className="text-body text-foreground-secondary">台球厅准备中…</span>
    </div>
  )
});

export function PoolApp(props: EmbeddedGameProps) {
  return <GameSession><PoolGame {...props} /></GameSession>;
}
