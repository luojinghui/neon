'use client';

import { GameSession } from '../GameSession';

import dynamic from 'next/dynamic';
import type { EmbeddedGameProps } from '../types';
import styles from './stick.module.css';

const StickGame = dynamic(() => import('./StickGame').then(module => module.StickGame), {
  ssr: false,
  loading: () => (
    <div className={styles.loading}>
      <span className="text-body text-foreground-secondary">星桥准备中…</span>
    </div>
  )
});

export function StickApp(props: EmbeddedGameProps) {
  return <GameSession><StickGame {...props} /></GameSession>;
}
