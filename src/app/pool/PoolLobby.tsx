'use client';

import { useEffect, useRef } from 'react';
import { Footer } from '@/components/footer';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tag } from '@/components/ui/display';
import { Icon, type IconName } from '@/components/ui/icon';
import type { AiDifficulty } from './ai';
import { CLOTH_THEMES, CUE_STYLES } from './cues';
import { drawLobbyTablePreview } from './renderer';
import styles from './pool.module.css';

export type PoolMode = 'ai' | 'pvp' | 'practice';

const MODE_OPTIONS: Array<{
  id: PoolMode;
  title: string;
  desc: string;
  tag: string;
  icon: IconName;
}> = [
  {
    id: 'ai',
    title: '人机对战',
    desc: '与智能球手切磋中式八球，支持三档难度',
    tag: '推荐',
    icon: 'rocket'
  },
  {
    id: 'pvp',
    title: '双人同屏',
    desc: '甲方对乙方，完整中八开球、定组与自由球规则',
    tag: '经典',
    icon: 'team'
  },
  {
    id: 'practice',
    title: '自由练习',
    desc: '无犯规限制，随时拖动母球练习走位与加塞',
    tag: '练杆',
    icon: 'aim'
  }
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

  const activeMode = MODE_OPTIONS.find(item => item.id === mode) || MODE_OPTIONS[0];

  return (
    <div className="app-page flex flex-col bg-background text-foreground">
      <TopBar middle="中式八球" backHref="/" backLabel="首页" right={<ThemeToggle />} />

      <main className={styles.lobbyMain}>
        <div className="app-content-width">
          {/* Hero: Live Table Preview + Start Panel */}
          <section className={styles.lobbyHero}>
            <Card className={styles.previewCard} padding="none">
              <div className={styles.previewStage}>
                <canvas
                  ref={previewRef}
                  className={styles.previewCanvas}
                  aria-label="中式八球球台预览"
                />
              </div>
              <div className={styles.previewCaption}>
                <div className="flex items-center gap-2">
                  <Tag color="success">中式八球 · 标准台</Tag>
                  <span className="text-caption text-foreground-secondary">
                    实时物理 · 高低杆 · 左右加塞
                  </span>
                </div>
                <span className="text-caption text-foreground-muted">
                  横竖屏自适应完整球台
                </span>
              </div>
            </Card>

            <Card className={styles.startCard}>
              <div className="flex flex-col gap-1">
                <span className="text-caption font-medium text-primary">SOUL 台球厅</span>
                <h1 className="text-display font-semibold text-foreground">中式八球</h1>
                <p className="text-body text-foreground-secondary">
                  清亮细腻的球台视野，顺手精准的瞄准与拉杆手感。随时开一局，享受清台乐趣。
                </p>
              </div>

              <div className={styles.modeList} role="group" aria-label="对局模式">
                {MODE_OPTIONS.map(item => {
                  const selected = item.id === mode;
                  return (
                    <Button
                      key={item.id}
                      variant={selected ? 'primary' : 'outline'}
                      align="start"
                      className={styles.modeButton}
                      aria-pressed={selected}
                      onClick={() => onModeChange(item.id)}
                    >
                      <span className={styles.modeBtnInner}>
                        <span className="flex items-center gap-2 font-medium">
                          <Icon name={item.icon} size="md" />
                          {item.title}
                        </span>
                        <span className={styles.modeBtnDesc}>{item.desc}</span>
                      </span>
                    </Button>
                  );
                })}
              </div>

              {mode === 'ai' && (
                <div className={styles.difficultyRow}>
                  <span className="text-caption text-foreground-secondary">对手难度</span>
                  <div className="flex items-center gap-2">
                    {DIFFICULTY_OPTIONS.map(opt => (
                      <Button
                        key={opt.id}
                        size="sm"
                        variant={difficulty === opt.id ? 'primary' : 'outline'}
                        aria-pressed={difficulty === opt.id}
                        onClick={() => onDifficultyChange(opt.id)}
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <Button
                variant="primary"
                size="lg"
                block
                icon={<Icon name="play-circle-filled" size="md" />}
                onClick={onStart}
              >
                开始{activeMode.title}
              </Button>
            </Card>
          </section>

          {/* Customization: Cloth Themes & Cue Sticks */}
          <section className={styles.customGrid}>
            <Card title="台呢配色" description="明亮清透的赛级台呢，随时在局内也可切换">
              <div className={styles.swatchGrid}>
                {CLOTH_THEMES.map(theme => {
                  const active = theme.id === clothId;
                  return (
                    <Button
                      key={theme.id}
                      variant={active ? 'primary' : 'outline'}
                      align="start"
                      aria-pressed={active}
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
                      <span>{theme.name}</span>
                    </Button>
                  );
                })}
              </div>
            </Card>

            <Card title="球杆款式" description="挑选顺手球杆，实时呈现木纹与镶环细节">
              <div className={styles.swatchGrid}>
                {CUE_STYLES.map(cue => {
                  const active = cue.id === cueId;
                  return (
                    <Button
                      key={cue.id}
                      variant={active ? 'primary' : 'outline'}
                      align="start"
                      aria-pressed={active}
                      onClick={() => onCueChange(cue.id)}
                    >
                      <span
                        className={styles.cueSwatchBar}
                        style={{
                          background: `linear-gradient(90deg, ${cue.butt} 0%, ${cue.wrap} 26%, ${cue.ring} 30%, ${cue.shaftMid} 58%, ${cue.shaft} 90%, ${cue.tip} 100%)`
                        }}
                        aria-hidden="true"
                      />
                      <span>{cue.name}</span>
                    </Button>
                  );
                })}
              </div>
            </Card>
          </section>

          {/* Quick Controls Guide */}
          <Card className={styles.guideCard} title="操作说明">
            <div className={styles.guideGrid}>
              <div className={styles.guideItem}>
                <span className={styles.guideIcon}>
                  <Icon name="aim" size="md" tone="primary" />
                </span>
                <div>
                  <p className="text-body font-medium text-foreground">拖动台面瞄准</p>
                  <p className="text-caption text-foreground-secondary">
                    在台面任意处滑动对准目标球，可用微调滑轮精细修正薄球角度。
                  </p>
                </div>
              </div>
              <div className={styles.guideItem}>
                <span className={styles.guideIcon}>
                  <Icon name="thunderbolt" size="md" tone="primary" />
                </span>
                <div>
                  <p className="text-body font-medium text-foreground">拉动力度条出杆</p>
                  <p className="text-caption text-foreground-secondary">
                    下拉蓄力条控制击球力度，松手即出杆；拉回顶部可取消。桌面端也支持空格键。
                  </p>
                </div>
              </div>
              <div className={styles.guideItem}>
                <span className={styles.guideIcon}>
                  <Icon name="drag" size="md" tone="primary" />
                </span>
                <div>
                  <p className="text-body font-medium text-foreground">自由球与击点加塞</p>
                  <p className="text-caption text-foreground-secondary">
                    开球或自由球时直接拖动母球摆位；点击母球击点盘调整高低杆与左右塞。
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </main>

      <Footer />
    </div>
  );
}
