'use client';

import dynamic from 'next/dynamic';
import styles from './pool.module.css';

const PoolGame = dynamic(() => import('./PoolGame').then(module => module.PoolGame), {
  ssr: false,
  loading: () => (
    <div className={styles.loading}>
      <span className="text-body text-foreground-secondary">台球厅准备中…</span>
    </div>
  )
});

export function PoolApp() {
  return <PoolGame />;
}
