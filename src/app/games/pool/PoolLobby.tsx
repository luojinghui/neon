'use client';

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Icon } from '@/components/ui/icon';
import type { AiDifficulty } from './ai';
import { poolAudio } from './audio';
import { CLOTH_THEMES, clothTheme, CUE_STYLES, cueStyle } from './cues';
import { ChoiceGroup, clothVars, GameKey, hallClass, PoolBall } from './parts';
import { loadRecord, type PoolRecord } from './record';
import { drawLobbyTablePreview } from './renderer';
import styles from './lobby.module.css';

export type PoolMode = 'ai' | 'pvp' | 'practice';

const MODE_OPTIONS: Array<{ id: PoolMode; name: string; ball: number; mark: ReactNode }> = [
  { id: 'ai', name: '人机', ball: 8, mark: 'AI' },
  { id: 'pvp', name: '双人', ball: 10, mark: '2P' },
  { id: 'practice', name: '练习', ball: 3, mark: <Icon name="aim" size={14} /> }
];

const DIFFICULTY_OPTIONS: Array<{ id: AiDifficulty; name: string }> = [
  { id: 'easy', name: '轻松' },
  { id: 'medium', name: '标准' },
  { id: 'pro', name: '大师' }
];

export function PoolLobby({
  embedded = false,
  mode,
  difficulty,
  cueId,
  clothId,
  onModeChange,
  onDifficultyChange,
  onCueChange,
  onClothChange,
  onStart
}: {
  embedded?: boolean;
  mode: PoolMode;
  difficulty: AiDifficulty;
  cueId: string;
  clothId: string;
  onModeChange: (mode: PoolMode) => void;
  onDifficultyChange: (diff: AiDifficulty) => void;
  onCueChange: (id: string) => void;
  onClothChange: (id: string) => void;
  onStart: () => void;
}) {
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [record, setRecord] = useState<PoolRecord | null>(null);

  useEffect(() => {
    setRecord(loadRecord());
  }, []);

  // Animated table hero: idle cue stroke, paused when offscreen or reduced motion is requested
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return undefined;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let visible = true;
    const render = (time = 0) => drawLobbyTablePreview(canvas, clothId, cueId, reduced ? 0 : time);
    const loop = (time: number) => {
      if (visible) render(time);
      raf = requestAnimationFrame(loop);
    };
    render();
    if (!reduced) raf = requestAnimationFrame(loop);
    const resize = new ResizeObserver(() => render(performance.now()));
    resize.observe(canvas);
    const intersection = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
    });
    intersection.observe(canvas);
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      intersection.disconnect();
    };
  }, [clothId, cueId]);

  const aiGames = record ? record.aiWins + record.aiLosses : 0;
  const winRate = record && aiGames > 0 ? `${Math.round((record.aiWins / aiGames) * 100)}%` : '–';
  const stats: Array<{ label: string; value: string | number }> = [
    { label: '人机胜场', value: record ? record.aiWins : '–' },
    { label: '胜率', value: winRate },
    { label: '最长连杆', value: record ? record.bestRun : '–' }
  ];

  return (
    <div
      className={`${hallClass} ${embedded ? styles.embedded : 'app-page'} ${styles.lobby}`}
      data-embedded={embedded || undefined}
      style={clothVars(clothId)}
    >
      {!embedded ? <TopBar middle="中式八球" backHref="/games?from=pool" backLabel="星游" primaryAction={<ThemeToggle />} /> : null}

      <main className={styles.room}>
        <section className={styles.stage}>
          <div className={styles.lamp} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <canvas ref={previewRef} className={styles.table} aria-label="中式八球球台预览" />
        </section>

        <section className={styles.console}>
          <dl className={styles.record} aria-label="我的战绩">
            {stats.map(item => (
              <div key={item.label}>
                <dt>{item.label}</dt>
                <dd>{item.value}</dd>
              </div>
            ))}
          </dl>

          <ChoiceGroup label="对局模式" className={styles.modes} value={mode} options={MODE_OPTIONS} onChange={onModeChange}>
            {(id, selected) => {
              const item = MODE_OPTIONS.find(option => option.id === id)!;
              return (
                <span className={styles.mode} data-selected={selected || undefined}>
                  <PoolBall id={item.ball} className={styles.modeBall}>{item.mark}</PoolBall>
                  <span className={styles.modeName}>{item.name}</span>
                </span>
              );
            }}
          </ChoiceGroup>

          <div className={styles.gear}>
            <div className={styles.gearLabel}>
              <span>台呢</span>
              <b>{clothTheme(clothId).name}</b>
            </div>
            <ChoiceGroup
              label="台呢配色"
              className={styles.slots}
              value={clothId}
              options={CLOTH_THEMES.map(theme => ({ id: theme.id, name: theme.name, title: theme.name }))}
              onChange={onClothChange}
            >
              {(id, selected) => {
                const theme = clothTheme(id);
                return (
                  <span
                    className={styles.clothSlot}
                    data-selected={selected || undefined}
                    style={{ ...clothVars(id), '--rail': theme.railLight, '--trim': theme.trim } as CSSProperties}
                  />
                );
              }}
            </ChoiceGroup>
          </div>

          <div className={styles.gear}>
            <div className={styles.gearLabel}>
              <span>球杆</span>
              <b>{cueStyle(cueId).name}</b>
            </div>
            <ChoiceGroup
              label="球杆款式"
              className={styles.slots}
              value={cueId}
              options={CUE_STYLES.map(cue => ({ id: cue.id, name: cue.name, title: `${cue.name} · ${cue.subtitle}` }))}
              onChange={onCueChange}
            >
              {(id, selected) => {
                const cue = cueStyle(id);
                return (
                  <span className={styles.cueSlot} data-selected={selected || undefined}>
                    <span
                      className={styles.cue}
                      style={{
                        background: `linear-gradient(180deg, rgb(255 255 255 / 0.4), transparent 45%, rgb(0 0 0 / 0.45)), linear-gradient(90deg, ${cue.ring} 0 2%, ${cue.butt} 2% 16%, ${cue.wrap} 16% 38%, ${cue.ring} 38% 41%, ${cue.shaftMid} 41%, ${cue.shaft} 92%, ${cue.ferrule} 92% 96%, ${cue.tip} 96%)`
                      }}
                    />
                  </span>
                );
              }}
            </ChoiceGroup>
          </div>

          {mode === 'ai' ? (
            <ChoiceGroup label="AI 难度" className={styles.levels} value={difficulty} options={DIFFICULTY_OPTIONS} onChange={onDifficultyChange}>
              {(id, selected) => {
                const index = DIFFICULTY_OPTIONS.findIndex(option => option.id === id);
                return (
                  <span className={styles.level} data-selected={selected || undefined}>
                    {DIFFICULTY_OPTIONS[index].name}
                    <span className={styles.pips} aria-hidden="true">
                      {DIFFICULTY_OPTIONS.map((option, pip) => <i key={option.id} data-on={pip <= index || undefined} />)}
                    </span>
                  </span>
                );
              }}
            </ChoiceGroup>
          ) : null}

          <GameKey
            tone="brass"
            className={styles.start}
            data-solo={mode !== 'ai' || undefined}
            icon={<PoolBall id={0} className={styles.startBall} />}
            onClick={() => {
              poolAudio.cueStrike(0.5);
              onStart();
            }}
          >
            开始对局
          </GameKey>
        </section>
      </main>
    </div>
  );
}
