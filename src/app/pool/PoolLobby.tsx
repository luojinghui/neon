'use client';

import { useEffect, useRef } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import type { AiDifficulty } from './ai';
import { CLOTH_THEMES, CUE_STYLES } from './cues';
import { drawLobbyTablePreview } from './renderer';
import styles from './pool.module.css';

export type PoolMode = 'ai' | 'pvp' | 'practice';

const MODE_OPTIONS: Array<{
  id: PoolMode;
  title: string;
  icon: IconName;
}> = [
  { id: 'ai', title: '人机对战', icon: 'rocket' },
  { id: 'pvp', title: '双人对战', icon: 'team' },
  { id: 'practice', title: '自由练习', icon: 'aim' }
];

const DIFFICULTY_OPTIONS: Array<{ id: AiDifficulty; label: string }> = [
  { id: 'easy', label: '轻松' },
  { id: 'medium', label: '标准' },
  { id: 'pro', label: '大师' }
];

export function PoolLobby({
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

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return undefined;
    const render = () => drawLobbyTablePreview(canvas, clothId, cueId);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [clothId, cueId]);

  return (
    <div className="app-page flex flex-col bg-background text-foreground">
      <TopBar middle="中式八球" backHref="/" backLabel="首页" right={<ThemeToggle />} />

      <main className={styles.lobbyMain}>
        <div className={styles.lobbyShell}>
          {/* Live Table Visual Stage */}
          <Card className={styles.previewCard} padding="none">
            <div className={styles.previewStage}>
              <canvas
                ref={previewRef}
                className={styles.previewCanvas}
                aria-label="中式八球球台预览"
              />
            </div>

            {/* Compact visual pickers: Cloth dots & Cue chips */}
            <div className={styles.pickerBar}>
              <div className={styles.pickerGroup} role="group" aria-label="台呢配色">
                <span className="text-caption text-foreground-muted">台呢</span>
                <div className={styles.pickerItems}>
                  {CLOTH_THEMES.map(theme => (
                    <Button
                      key={theme.id}
                      size="sm"
                      variant={theme.id === clothId ? 'primary' : 'ghost'}
                      iconOnly
                      aria-label={theme.name}
                      aria-pressed={theme.id === clothId}
                      title={theme.name}
                      onClick={() => onClothChange(theme.id)}
                    >
                      <span
                        className={styles.clothSwatch}
                        style={{
                          background: `radial-gradient(circle at 35% 35%, ${theme.feltCenter}, ${theme.feltEdge})`,
                          borderColor: theme.railLight
                        }}
                        aria-hidden="true"
                      />
                    </Button>
                  ))}
                </div>
              </div>

              <div className={styles.pickerGroup} role="group" aria-label="球杆款式">
                <span className="text-caption text-foreground-muted">球杆</span>
                <div className={styles.pickerItems}>
                  {CUE_STYLES.map(cue => (
                    <Button
                      key={cue.id}
                      size="sm"
                      variant={cue.id === cueId ? 'primary' : 'outline'}
                      aria-label={cue.name}
                      aria-pressed={cue.id === cueId}
                      title={cue.name}
                      onClick={() => onCueChange(cue.id)}
                    >
                      <span
                        className={styles.cueSwatchBar}
                        style={{
                          background: `linear-gradient(90deg, ${cue.butt} 0%, ${cue.wrap} 26%, ${cue.ring} 30%, ${cue.shaftMid} 58%, ${cue.shaft} 90%, ${cue.tip} 100%)`
                        }}
                        aria-hidden="true"
                      />
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          </Card>

          {/* Compact App-Game Mode & Start Dock */}
          <Card className={styles.actionCard}>
            <div className={styles.modeRow} role="group" aria-label="对局模式">
              {MODE_OPTIONS.map(item => {
                const selected = item.id === mode;
                return (
                  <Button
                    key={item.id}
                    variant={selected ? 'primary' : 'outline'}
                    size="lg"
                    className={styles.modeTile}
                    aria-pressed={selected}
                    icon={<Icon name={item.icon} size="md" />}
                    onClick={() => onModeChange(item.id)}
                  >
                    {item.title}
                  </Button>
                );
              })}
            </div>

            <div className={styles.launchRow}>
              {mode === 'ai' ? (
                <div className={styles.difficultyPills} role="group" aria-label="AI 难度">
                  {DIFFICULTY_OPTIONS.map(opt => (
                    <Button
                      key={opt.id}
                      size="sm"
                      variant={difficulty === opt.id ? 'primary' : 'ghost'}
                      aria-pressed={difficulty === opt.id}
                      onClick={() => onDifficultyChange(opt.id)}
                    >
                      {opt.label}
                    </Button>
                  ))}
                </div>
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
                开始游戏
              </Button>
            </div>
          </Card>
        </div>
      </main>
    </div>
  );
}
