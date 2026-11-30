'use client';

import { useState } from 'react';
import type { AiDifficulty } from './ai';
import { CLOTH_THEMES, CUE_STYLES } from './cues';
import { PoolLobby, type PoolMode } from './PoolLobby';
import { PoolTable } from './PoolTable';

const MODES: readonly PoolMode[] = ['ai', 'pvp', 'practice'];
const DIFFS: readonly AiDifficulty[] = ['easy', 'medium', 'pro'];
const GUIDES: readonly ('long' | 'short')[] = ['long', 'short'];

function stored<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const value = localStorage.getItem(key) || '';
    return allowed.includes(value as T) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 忽略隐私模式写入失败
  }
}

export function PoolGame() {
  const [screen, setScreen] = useState<'lobby' | 'table'>('lobby');
  const [mode, setMode] = useState<PoolMode>(() => stored('neon:pool-mode', 'ai', MODES));
  const [difficulty, setDifficulty] = useState<AiDifficulty>(() => stored('neon:pool-ai', 'medium', DIFFS));
  const [cueId, setCueId] = useState(() =>
    stored('neon:pool-cue', CUE_STYLES[0].id, CUE_STYLES.map(item => item.id))
  );
  const [clothId, setClothId] = useState(() =>
    stored('neon:pool-cloth', CLOTH_THEMES[0].id, CLOTH_THEMES.map(item => item.id))
  );
  const [guideMode, setGuideMode] = useState<'long' | 'short'>(() => stored('neon:pool-guide', 'long', GUIDES));
  const [muted, setMuted] = useState(() => stored('neon:pool-muted', '0', ['0', '1']) === '1');

  if (screen === 'table') {
    return (
      <PoolTable
        mode={mode}
        difficulty={difficulty}
        cueId={cueId}
        clothId={clothId}
        guideMode={guideMode}
        muted={muted}
        onClothChange={id => {
          setClothId(id);
          remember('neon:pool-cloth', id);
        }}
        onGuideChange={next => {
          setGuideMode(next);
          remember('neon:pool-guide', next);
        }}
        onMutedChange={next => {
          setMuted(next);
          remember('neon:pool-muted', next ? '1' : '0');
        }}
        onExit={() => setScreen('lobby')}
      />
    );
  }

  return (
    <PoolLobby
      mode={mode}
      difficulty={difficulty}
      cueId={cueId}
      clothId={clothId}
      onModeChange={next => {
        setMode(next);
        remember('neon:pool-mode', next);
      }}
      onDifficultyChange={next => {
        setDifficulty(next);
        remember('neon:pool-ai', next);
      }}
      onCueChange={id => {
        setCueId(id);
        remember('neon:pool-cue', id);
      }}
      onClothChange={id => {
        setClothId(id);
        remember('neon:pool-cloth', id);
      }}
      onStart={() => setScreen('table')}
    />
  );
}
