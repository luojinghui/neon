'use client';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { readGameValue, syncProgress, writeGameValue } from '@/app/games/progress';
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

// GameSession hydrates this player's cache before mounting the game.
export function useStoredState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try { return { ...initial, ...JSON.parse(readGameValue(key) || '{}') }; }
    catch { return initial; }
  });
  const latest = useRef(value);
  const update = useCallback((next: T | ((current: T) => T)) => {
    const resolved = typeof next === 'function' ? (next as (current: T) => T)(latest.current) : next;
    latest.current = resolved;
    writeGameValue(key, JSON.stringify(resolved));
    setValue(resolved);
    if (!key.endsWith('-prefs')) void syncProgress();
  }, [key]);
  return [value, update] as const;
}

export function Stat({ label, value, highlight = false }: { label: string; value: ReactNode; highlight?: boolean }) {
  return <div className={styles.stat} data-highlight={highlight || undefined}>
    <span className={styles.statLabel}>{label}</span>
    <span className={styles.statValue}>{value}</span>
  </div>;
}

export function RulesPanel({ rules }: { rules: string[] }) {
  return <ol className={styles.rules} aria-label="玩法">
    {rules.map((rule, index) => <li key={rule}><span aria-hidden="true">{index + 1}</span>{rule}</li>)}
  </ol>;
}

/** 玩法以气泡展开，不占布局，棋盘不会被顶开。 */
export function RulesButton({ rules, children, onOpenChange }: { rules?: string[]; children?: ReactNode; onOpenChange?: (open: boolean) => void }) {
  return <Popover trigger="click" placement="bottomRight" width={300} fitViewport boundaryPadding={12} onOpenChange={onOpenChange}
    content={children ?? <RulesPanel rules={rules ?? []} />}>
    <Button size="sm" variant="ghost" aria-label="玩法说明" icon={<Icon name="info-circle" />}>玩法</Button>
  </Popover>;
}

/** 把成绩以小卡片发到当前星球。 */
export function ShareScoreButton({ input, label = '晒到聊天' }: { input: GameCreateInput; label?: string }) {
  const connected = useSoulStore((state) => state.connectionState === 'connected' && state.accessState === 'granted');
  const inRoom = useSoulStore((state) => !!state.roomId && !state.room?.readOnly);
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
