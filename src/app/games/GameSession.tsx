'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { syncProgress } from './progress';

export function GameSession({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void syncProgress().then(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  return ready ? children : <div className="flex min-h-[160px] items-center justify-center">
    <Icon name="loading" label="正在读取游戏进度" />
  </div>;
}
