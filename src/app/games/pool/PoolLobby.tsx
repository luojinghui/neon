'use client';

import { useEffect, useRef, useState } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Tabs } from '@/components/ui/tabs';
import type { AiDifficulty } from './ai';
import { CLOTH_THEMES, CUE_STYLES } from './cues';
import { loadRecord, type PoolRecord } from './record';
import { drawLobbyTablePreview } from './renderer';
import styles from './pool.module.css';

export type PoolMode = 'ai' | 'pvp' | 'practice';

const MODE_OPTIONS: Array<{ id: PoolMode; title: string; icon: IconName }> = [
  { id: 'ai', title: '人机', icon: 'rocket' },
  { id: 'pvp', title: '双人', icon: 'team' },
  { id: 'practice', title: '练习', icon: 'aim' }
];

const DIFFICULTY_OPTIONS: Array<{ id: AiDifficulty; label: string }> = [
  { id: 'easy', label: '轻松' },
  { id: 'medium', label: '标准' },
  { id: 'pro', label: '大师' }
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
  const stats: Array<{ icon: IconName; label: string; value: string | number }> = [
    { icon: 'trophy', label: '人机胜场', value: record ? record.aiWins : '–' },
    { icon: 'bar-chart', label: '胜率', value: winRate },
    { icon: 'thunderbolt', label: '最长连杆', value: record ? record.bestRun : '–' }
  ];

  return (
    <div className={`${embedded ? styles.embeddedLobby : 'app-page'} flex flex-col bg-background text-foreground`}>
      {!embedded ? <TopBar middle="中式八球" backHref="/games?from=pool" backLabel="星游" primaryAction={<ThemeToggle />} /> : null}

      <main className={`${styles.lobbyMain} ${embedded ? styles.lobbyMainEmbedded : ''}`}>
        <div className={styles.lobbyShell}>
          <Card className={styles.previewCard} padding="none" bodyWrap={false}>
            <div className={styles.previewStage}>
              <canvas ref={previewRef} className={styles.previewCanvas} aria-label="中式八球球台预览" />
              {record ? (
                <div className={styles.statChips} aria-label="我的战绩">
                  {stats.map(item => (
                    <span key={item.label} className={styles.statChip} title={item.label} aria-label={`${item.label} ${item.value}`}>
                      <Icon name={item.icon} size={12} />
                      <b>{item.value}</b>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            <div className={styles.pickerBar}>
              <div className={styles.pickerGroup} role="group" aria-label="台呢配色">
                <span className={styles.pickerIcon} title="台呢" aria-hidden="true">
                  <Icon name="palette" size="sm" />
                </span>
                <div className={styles.pickerItems}>
                  {CLOTH_THEMES.map(theme => {
                    const selected = theme.id === clothId;
                    return (
                      <Button
                        key={theme.id}
                        size="sm"
                        variant="ghost"
                        iconOnly
                        aria-label={theme.name}
                        aria-pressed={selected}
                        title={theme.name}
                        onClick={() => onClothChange(theme.id)}
                      >
                        <span
                          className={styles.clothSwatch}
                          data-selected={selected || undefined}
                          style={{
                            background: `radial-gradient(circle at 35% 35%, ${theme.feltCenter}, ${theme.feltEdge})`,
                            borderColor: theme.railLight
                          }}
                          aria-hidden="true"
                        />
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className={styles.pickerGroup} role="group" aria-label="球杆款式">
                <span className={styles.pickerIcon} title="球杆" aria-hidden="true">
                  <Icon name="skin" size="sm" />
                </span>
                <div className={styles.pickerItems}>
                  {CUE_STYLES.map(cue => {
                    const selected = cue.id === cueId;
                    return (
                      <Button
                        key={cue.id}
                        size="sm"
                        variant="ghost"
                        aria-label={cue.name}
                        aria-pressed={selected}
                        title={`${cue.name} · ${cue.subtitle}`}
                        onClick={() => onCueChange(cue.id)}
                      >
                        <span
                          className={styles.cueSwatchBar}
                          data-selected={selected || undefined}
                          style={{
                            background: `linear-gradient(90deg, ${cue.butt} 0%, ${cue.wrap} 26%, ${cue.ring} 30%, ${cue.shaftMid} 58%, ${cue.shaft} 90%, ${cue.tip} 100%)`
                          }}
                          aria-hidden="true"
                        />
                      </Button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          <Card bodyClassName={styles.actionBody}>
            <div className={styles.modeGrid} role="radiogroup" aria-label="对局模式">
              {MODE_OPTIONS.map(item => {
                const selected = item.id === mode;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={styles.modeCard}
                    data-selected={selected || undefined}
                    onClick={() => onModeChange(item.id)}
                  >
                    <span className={styles.modeIcon} aria-hidden="true">
                      <Icon name={item.icon} size="md" />
                    </span>
                    <span className={styles.modeTitle}>{item.title}</span>
                  </button>
                );
              })}
            </div>

            <div className={styles.launchRow}>
              {mode === 'ai' ? (
                <Tabs
                  size="sm"
                  aria-label="AI 难度"
                  activeKey={difficulty}
                  onChange={key => onDifficultyChange(key as AiDifficulty)}
                  items={DIFFICULTY_OPTIONS.map(opt => ({ key: opt.id, label: opt.label }))}
                />
              ) : (
                <span />
              )}
              <Button
                variant="primary"
                size="lg"
                className={styles.startBtn}
                icon={<Icon name="play-circle-filled" size="md" />}
                onClick={onStart}
              >
                开始对局
              </Button>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
