'use client';

import { useEffect, useRef } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon, type IconName } from '@/components/ui/icon';
import { Tabs } from '@/components/ui/tabs';
import type { AiDifficulty } from './ai';
import { CLOTH_THEMES, CUE_STYLES, clothTheme, cueStyle } from './cues';
import { drawLobbyTablePreview } from './renderer';
import styles from './pool.module.css';

export type PoolMode = 'ai' | 'pvp' | 'practice';

const MODE_OPTIONS: Array<{
  id: PoolMode;
  title: string;
  desc: string;
  icon: IconName;
}> = [
  { id: 'ai', title: '人机对战', desc: '与 AI 切磋中式八球，三档难度循序进阶', icon: 'rocket' },
  { id: 'pvp', title: '双人对战', desc: '同屏轮流击球，完整中式八球开球与自由球规则', icon: 'team' },
  { id: 'practice', title: '自由练习', desc: '随时重摆母球，专注练准度、高低杆与加塞走位', icon: 'aim' }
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

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas) return undefined;
    const render = () => drawLobbyTablePreview(canvas, clothId, cueId);
    render();
    const observer = new ResizeObserver(render);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [clothId, cueId]);

  const activeCloth = clothTheme(clothId);
  const activeCue = cueStyle(cueId);
  const activeMode = MODE_OPTIONS.find(item => item.id === mode) ?? MODE_OPTIONS[0];

  return (
    <div className={`${embedded ? styles.embeddedLobby : 'app-page'} flex flex-col bg-background text-foreground`}>
      {!embedded ? <TopBar middle="中式八球" backHref="/games?from=pool" backLabel="星游" right={<ThemeToggle />} /> : null}

      <main className={`${styles.lobbyMain} ${embedded ? styles.lobbyMainEmbedded : ''}`}>
        <div className={styles.lobbyShell}>
          {/* Live Table Visual Stage */}
          <Card className={styles.previewCard} padding="none" bodyWrap={false}>
            <div className={styles.previewStage}>
              <canvas
                ref={previewRef}
                className={styles.previewCanvas}
                aria-label="中式八球球台预览"
              />
              <div className={styles.previewBadge} aria-hidden="true">
                <span>{activeCloth.name}</span>
                <span className={styles.previewBadgeDot} />
                <span>{activeCue.name}</span>
              </div>
            </div>

            {/* Compact visual pickers: Cloth dots & Cue chips */}
            <div className={styles.pickerBar}>
              <div className={styles.pickerGroup} role="group" aria-label="台呢配色">
                <span className="text-caption text-foreground-muted">台呢</span>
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
                <span className="text-caption text-foreground-muted">球杆</span>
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

          {/* Unified Mode & Launch Dock */}
          <Card bodyClassName={styles.actionBody}>
            <Tabs
              size="lg"
              block
              aria-label="对局模式"
              activeKey={mode}
              onChange={key => onModeChange(key as PoolMode)}
              items={MODE_OPTIONS.map(item => ({
                key: item.id,
                label: (
                  <span className={styles.modeTabLabel}>
                    <Icon name={item.icon} size="sm" />
                    <span>{item.title}</span>
                  </span>
                )
              }))}
            />

            <div className={styles.launchRow}>
              <div className={styles.modeMeta}>
                {mode === 'ai' ? (
                  <div className={styles.difficultyRow}>
                    <span className="text-caption font-medium text-foreground-secondary">难度</span>
                    <Tabs
                      size="sm"
                      aria-label="AI 难度"
                      activeKey={difficulty}
                      onChange={key => onDifficultyChange(key as AiDifficulty)}
                      items={DIFFICULTY_OPTIONS.map(opt => ({ key: opt.id, label: opt.label }))}
                    />
                  </div>
                ) : (
                  <p className="text-body text-foreground-secondary">{activeMode.desc}</p>
                )}
                {mode === 'ai' ? (
                  <p className="text-caption text-foreground-muted">{activeMode.desc}</p>
                ) : null}
              </div>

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
