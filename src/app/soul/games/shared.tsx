'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameId } from '@/app/games/catalog';
import type { RankedGameId } from '@/app/games/types';
import { soulChat } from '../core';
import type { GameCreateInput } from '../core/types';
import { useSoulStore } from '../store';
import styles from './games.module.css';

export type SoloGameKind = 'meow' | 'blocks';
export type LaunchableGame = GameId | 'imposter' | 'dice' | 'rps' | 'draw';

const OPEN_EVENT = 'soul:open-game';
const LEADERBOARD_EVENT = 'soul:open-game-leaderboard';

/** 让聊天里的成绩卡、“重新发送”等入口打开星游小程序窗或房间互动游戏。 */
export function openSoulGame(kind: LaunchableGame) {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: { kind } }));
}

export function openGameLeaderboard(gameId: RankedGameId) {
  window.dispatchEvent(new CustomEvent(LEADERBOARD_EVENT, { detail: { gameId } }));
}

export function useOpenSoulGame(handler: (kind: LaunchableGame) => void) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    const listener = (event: Event) => {
      const kind = (event as CustomEvent<{ kind?: LaunchableGame }>).detail?.kind;
      if (kind) latest.current(kind);
    };
    window.addEventListener(OPEN_EVENT, listener);
    return () => window.removeEventListener(OPEN_EVENT, listener);
  }, []);
}

export function useOpenGameLeaderboard(handler: (gameId: RankedGameId) => void) {
  const latest = useRef(handler);
  latest.current = handler;
  useEffect(() => {
    const listener = (event: Event) => {
      const gameId = (event as CustomEvent<{ gameId?: RankedGameId }>).detail?.gameId;
      if (gameId) latest.current(gameId);
    };
    window.addEventListener(LEADERBOARD_EVENT, listener);
    return () => window.removeEventListener(LEADERBOARD_EVENT, listener);
  }, []);
}

export function formatTime(seconds: number) {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

/** 本机保存的小游戏进度；隐私模式无法写入时退回内存。 */
export function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setValue({ ...initial, ...JSON.parse(raw) } as T);
    } catch { /* 进度读取失败时从头开始 */ }
    setReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const update = useCallback((next: T | ((current: T) => T)) => {
    setValue((current) => {
      const resolved = typeof next === 'function' ? (next as (current: T) => T)(current) : next;
      try { localStorage.setItem(key, JSON.stringify(resolved)); } catch { /* 本机存储不可用 */ }
      return resolved;
    });
  }, [key]);
  return [value, update, ready] as const;
}

export function Stat({ label, value, highlight = false }: { label: string; value: ReactNode; highlight?: boolean }) {
  return <div className={styles.stat} data-highlight={highlight || undefined}>
    <span className={styles.statLabel}>{label}</span>
    <span className={styles.statValue}>{value}</span>
  </div>;
}

export function RulesPanel({ open, rules }: { open: boolean; rules: string[] }) {
  if (!open) return null;
  return <ol className={styles.rules} aria-label="玩法">
    {rules.map((rule, index) => <li key={rule}><span aria-hidden="true">{index + 1}</span>{rule}</li>)}
  </ol>;
}

export function RulesToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return <Button size="sm" variant="ghost" aria-pressed={open} aria-label="玩法说明" icon={<Icon name="info-circle" />} onClick={onToggle}>玩法</Button>;
}

/** 把成绩以小卡片发到当前星球。 */
export function ShareScoreButton({ input, label = '晒到聊天' }: { input: GameCreateInput; label?: string }) {
  const connected = useSoulStore((state) => state.connectionState === 'connected' && state.accessState === 'granted');
  const inRoom = useSoulStore((state) => !!state.roomId && state.room?.kind !== 'direct');
  const isSending = useSoulStore((state) => state.isSending);
  const [state, setState] = useState<'idle' | 'pending' | 'done' | 'error'>('idle');
  if (!inRoom) return null;
  const share = async () => {
    setState('pending');
    const ok = await soulChat.createGame(input).catch(() => false);
    setState(ok ? 'done' : 'error');
  };
  return <Button variant="outline" disabled={!connected || isSending || state === 'done'} loading={state === 'pending'}
    icon={<Icon name={state === 'done' ? 'check' : 'share-alt'} />} onClick={() => void share()}>
    {state === 'done' ? '已发送' : state === 'error' ? '重试' : label}
  </Button>;
}
