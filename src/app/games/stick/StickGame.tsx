'use client';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { submitGameScore } from '../client';
import { GameLeaderboardModal } from '../components/GameLeaderboardModal';
import { ShareResultButton } from '../components/ShareResultButton';
import type { EmbeddedGameProps } from '../types';
import { stickAudio } from './audio';
import {
  createInitialState,
  releaseStick,
  startGrowing,
  stepGame,
  toggleInvert,
  WORLD,
  type GamePhase,
  type GameState
} from './engine';
import { renderStickScene, StickFxLayer } from './renderer';
import {
  getHeroSkin,
  getStickTheme,
  HERO_SKINS,
  STICK_THEMES,
  type HeroSkinId,
  type StickThemeId
} from './themes';
import styles from './stick.module.css';

const STORAGE_KEYS = {
  best: 'neon:stick-best',
  coins: 'neon:stick-coins',
  theme: 'neon:stick-theme',
  skin: 'neon:stick-skin',
  muted: 'neon:stick-muted'
} as const;

function readInt(key: string, fallback = 0): number {
  try {
    const raw = localStorage.getItem(key);
    const num = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(num) && num >= 0 ? num : fallback;
  } catch {
    return fallback;
  }
}

function readChoice<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const raw = localStorage.getItem(key) || '';
    return allowed.includes(raw as T) ? (raw as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 忽略隐私模式写入失败
  }
}

interface HudSnapshot {
  phase: GamePhase;
  score: number;
  runCoins: number;
  combo: number;
  maxCombo: number;
  hasCoinAhead: boolean;
}

export function StickGame({ mode = 'standalone', paused = false, onShareScore, onStatusChange }: EmbeddedGameProps = {}) {
  const embedded = mode === 'embedded';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(createInitialState());
  const fxRef = useRef<StickFxLayer>(new StickFxLayer());
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const pointerActiveRef = useRef<boolean>(false);
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;
  const [boardOpen, setBoardOpen] = useState(false);

  const [themeId, setThemeId] = useState<StickThemeId>(() =>
    readChoice(
      STORAGE_KEYS.theme,
      'sunset',
      STICK_THEMES.map(t => t.id)
    )
  );
  const [skinId, setSkinId] = useState<HeroSkinId>(() =>
    readChoice(
      STORAGE_KEYS.skin,
      'wanderer',
      HERO_SKINS.map(s => s.id)
    )
  );
  const [muted, setMuted] = useState<boolean>(() => readChoice(STORAGE_KEYS.muted, '0', ['0', '1']) === '1');
  const [bestScore, setBestScore] = useState<number>(() => readInt(STORAGE_KEYS.best, 0));
  const [totalCoins, setTotalCoins] = useState<number>(() => readInt(STORAGE_KEYS.coins, 0));
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const [hasFlippedOnce, setHasFlippedOnce] = useState<boolean>(false);
  const [styleOpen, setStyleOpen] = useState<boolean>(false);
  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'idle',
    score: 0,
    runCoins: 0,
    combo: 0,
    maxCombo: 0,
    hasCoinAhead: true
  });

  const themeRef = useRef(getStickTheme(themeId));
  const skinRef = useRef(getHeroSkin(skinId));
  const bestRef = useRef(bestScore);

  useEffect(() => {
    themeRef.current = getStickTheme(themeId);
    saveStorage(STORAGE_KEYS.theme, themeId);
  }, [themeId]);

  useEffect(() => {
    skinRef.current = getHeroSkin(skinId);
    saveStorage(STORAGE_KEYS.skin, skinId);
  }, [skinId]);

  useEffect(() => {
    stickAudio.setMuted(muted);
    saveStorage(STORAGE_KEYS.muted, muted ? '1' : '0');
  }, [muted]);

  useEffect(() => {
    bestRef.current = bestScore;
  }, [bestScore]);

  useEffect(() => {
    if (paused) {
      stickAudio.stopGrow();
      pointerActiveRef.current = false;
      lastFrameRef.current = 0;
    }
  }, [paused]);

  useEffect(() => {
    onStatusChange?.(hud.score > 0 ? `${hud.score} 分` : '');
  }, [hud.score, onStatusChange]);

  const syncHud = useCallback((st: GameState) => {
    const hasCoinAhead = st.coins.some(c => !c.collected);
    setHud(prev => {
      if (
        prev.phase === st.phase &&
        prev.score === st.score &&
        prev.runCoins === st.runCoins &&
        prev.combo === st.combo &&
        prev.maxCombo === st.maxCombo &&
        prev.hasCoinAhead === hasCoinAhead
      ) {
        return prev;
      }
      return {
        phase: st.phase,
        score: st.score,
        runCoins: st.runCoins,
        combo: st.combo,
        maxCombo: st.maxCombo,
        hasCoinAhead
      };
    });
  }, []);

  const restartGame = useCallback(() => {
    stickAudio.stopGrow();
    const fresh = createInitialState();
    stateRef.current = fresh;
    fxRef.current.reset();
    pointerActiveRef.current = false;
    setIsNewRecord(false);
    syncHud(fresh);
  }, [syncHud]);

  // Main animation loop
  useEffect(() => {
    const loop = (now: number) => {
      if (pausedRef.current) {
        lastFrameRef.current = 0;
        rafRef.current = window.requestAnimationFrame(loop);
        return;
      }
      if (!lastFrameRef.current) lastFrameRef.current = now;
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.05);
      lastFrameRef.current = now;

      const state = stateRef.current;
      const fx = fxRef.current;
      const theme = themeRef.current;
      const skin = skinRef.current;

      const events = stepGame(state, dt);
      fx.step(dt);

      if (state.phase === 'growing') {
        stickAudio.updateGrow(state.stick.length / WORLD.maxStickLength);
      }

      if (events.length > 0) {
        fx.consumeEvents(events, theme);

        for (const ev of events) {
          if (ev.type === 'grow-end') {
            stickAudio.stopGrow();
          } else if (ev.type === 'stick-land') {
            stickAudio.stickLand(ev.landedOnPlatform);
          } else if (ev.type === 'bullseye') {
            stickAudio.bullseye(ev.combo);
            try { navigator.vibrate?.(14); } catch {}
          } else if (ev.type === 'score') {
            stickAudio.normalScore();
          } else if (ev.type === 'flip') {
            stickAudio.flip(ev.inverted);
          } else if (ev.type === 'coin') {
            stickAudio.coin();
            try { navigator.vibrate?.(8); } catch {}
            setTotalCoins(prev => {
              const next = prev + 1;
              saveStorage(STORAGE_KEYS.coins, String(next));
              return next;
            });
          } else if (ev.type === 'bonk') {
            stickAudio.fall(true);
            try { navigator.vibrate?.([18, 24, 18]); } catch {}
          } else if (ev.type === 'fall') {
            stickAudio.fall(false);
          } else if (ev.type === 'gameover') {
            if (ev.score > bestRef.current) {
              bestRef.current = ev.score;
              setBestScore(ev.score);
              setIsNewRecord(true);
              saveStorage(STORAGE_KEYS.best, String(ev.score));
            }
            if (ev.score > 0) {
              void submitGameScore('stick', { score: ev.score });
            }
          }
        }

        syncHud(state);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        renderStickScene(canvas, state, theme, skin, fx);
      }

      rafRef.current = window.requestAnimationFrame(loop);
    };

    rafRef.current = window.requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      stickAudio.stopGrow();
    };
  }, [syncHud]);

  // Unified primary press action (Hold to grow | Tap to flip while walking)
  const handlePressStart = useCallback(() => {
    const state = stateRef.current;
    if (state.phase === 'idle') {
      if (startGrowing(state)) {
        stickAudio.startGrow();
        syncHud(state);
      }
    } else if (state.phase === 'walking') {
      if (toggleInvert(state)) {
        setHasFlippedOnce(true);
        syncHud(state);
      }
    }
  }, [syncHud]);

  const handlePressEnd = useCallback(() => {
    const state = stateRef.current;
    if (state.phase === 'growing') {
      if (releaseStick(state)) {
        stickAudio.stopGrow();
        syncHud(state);
      }
    }
  }, [syncHud]);

  // Pointer handlers on the interactive game stage
  const onStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (stateRef.current.phase === 'gameover') return;
    setStyleOpen(false);
    pointerActiveRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    handlePressStart();
  };

  const onStagePointerUp = () => {
    if (!pointerActiveRef.current) return;
    pointerActiveRef.current = false;
    handlePressEnd();
  };

  // Keyboard support: Space / Enter / ArrowUp to grow/flip/restart; ArrowDown to flip
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'BUTTON' || target.tagName === 'A' || target.tagName === 'INPUT')) {
        return;
      }

      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (stateRef.current.phase === 'gameover') {
          restartGame();
          return;
        }
        setStyleOpen(false);
        handlePressStart();
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        if (stateRef.current.phase === 'walking') {
          if (toggleInvert(stateRef.current)) {
            setHasFlippedOnce(true);
            syncHud(stateRef.current);
          }
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp') {
        handlePressEnd();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handlePressStart, handlePressEnd, restartGame, syncHud]);

  const stylePickerContent = (
    <div className={styles.stylePanel}>
      <div className={styles.styleSection} role="group" aria-label="场景主题">
        <span className={styles.styleLabel}>氛围</span>
        <div className={styles.swatchRow}>
          {STICK_THEMES.map(item => (
            <Button
              key={item.id}
              size="sm"
              variant={item.id === themeId ? 'primary' : 'ghost'}
              iconOnly
              className={styles.swatchBtn}
              aria-label={item.name}
              aria-pressed={item.id === themeId}
              title={item.name}
              onClick={() => setThemeId(item.id)}
            >
              <span
                className={styles.themeDot}
                style={{
                  background: `linear-gradient(135deg, ${item.swatch[0]}, ${item.swatch[1]})`
                }}
                aria-hidden="true"
              />
            </Button>
          ))}
        </div>
      </div>

      <div className={styles.styleSection} role="group" aria-label="角色外观">
        <span className={styles.styleLabel}>角色</span>
        <div className={styles.skinGrid}>
          {HERO_SKINS.map(skin => (
            <Button
              key={skin.id}
              size="sm"
              variant={skin.id === skinId ? 'primary' : 'outline'}
              className={styles.skinBtn}
              aria-pressed={skin.id === skinId}
              onClick={() => setSkinId(skin.id)}
            >
              <span
                className={styles.skinDot}
                style={{ backgroundColor: skin.body, borderColor: skin.accent }}
                aria-hidden="true"
              />
              <span>{skin.name}</span>
            </Button>
          ))}
        </div>
      </div>
    </div>
  );

  const showHoldHint = hud.phase === 'idle' && hud.score === 0;
  const showFlipHint = hud.phase === 'walking' && hud.hasCoinAhead && !hasFlippedOnce;

  return (
    <div className={`${embedded ? styles.embedded : 'app-screen'} ${styles.root}`}>
      {embedded ? (
        <div className={styles.embeddedControls} onPointerDown={(e) => e.stopPropagation()}>
          <Button
            size="sm"
            variant="ghost"
            iconOnly
            aria-label={muted ? '开启音效' : '静音'}
            aria-pressed={muted}
            title={muted ? '开启音效' : '静音'}
            onClick={() => setMuted(m => !m)}
          >
            <Icon name={muted ? 'audio-muted' : 'audio'} />
          </Button>
          <Popover
            trigger="click"
            placement="bottomRight"
            open={styleOpen}
            onOpenChange={setStyleOpen}
            fitViewport
            boundaryPadding={12}
            width="min(256px, calc(100vw - 24px))"
            content={stylePickerContent}
          >
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label="切换氛围与角色"
              aria-expanded={styleOpen}
              title="氛围与角色"
            >
              <Icon name="palette" />
            </Button>
          </Popover>
        </div>
      ) : (
        <TopBar
          className={styles.topBar}
          middle="星桥"
          backHref="/games?from=stick"
          backLabel="星游"
          primaryAction={
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label="全站排行"
              title="排行"
              onClick={() => setBoardOpen(true)}
            >
              <Icon name="trophy" />
            </Button>
          }
          right={
            <div className={styles.topControls}>
              <span className={styles.coinPill} aria-label={`星币 ${totalCoins}`}>
                <Icon name="star-filled" size="sm" className={styles.coinIcon} />
                <span>{totalCoins}</span>
              </span>

              <Button
                size="sm"
                variant="ghost"
                iconOnly
                aria-label={muted ? '开启音效' : '静音'}
                aria-pressed={muted}
                title={muted ? '开启音效' : '静音'}
                onClick={() => setMuted(m => !m)}
              >
                <Icon name={muted ? 'audio-muted' : 'audio'} />
              </Button>

              <Popover
                trigger="click"
                placement="bottomRight"
                open={styleOpen}
                onOpenChange={setStyleOpen}
                fitViewport
                boundaryPadding={12}
                width="min(256px, calc(100vw - 24px))"
                content={stylePickerContent}
              >
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  aria-label="切换氛围与角色"
                  aria-expanded={styleOpen}
                  title="氛围与角色"
                >
                  <Icon name="palette" />
                </Button>
              </Popover>

              <ThemeToggle />
            </div>
          }
        />
      )}

      <main className={styles.stage} onPointerDown={onStagePointerDown} onPointerUp={onStagePointerUp} onPointerCancel={onStagePointerUp}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          aria-label="星桥游戏画布：按住搭桥，走桥时点击倒挂收集星币"
        />

        {/* Floating Minimalist Score HUD */}
        <div className={styles.hud} aria-live="polite">
          <div key={hud.score} className={`${styles.scoreBadge} ${hud.score > 0 ? styles.scorePop : ''}`}>
            {hud.score}
          </div>

          <div className={styles.metaRow}>
            {bestScore > 0 ? (
              <span className={styles.bestPill}>
                <Icon name="thunderbolt-filled" size="sm" />
                <span>{bestScore}</span>
              </span>
            ) : null}

            {hud.combo >= 1 ? (
              <span key={hud.combo} className={styles.comboPill}>
                <Icon name="heart-filled" size="sm" />
                <span>×{hud.combo}</span>
              </span>
            ) : null}
          </div>
        </div>

        {/* Ultra-minimalist initial hold cue */}
        {showHoldHint ? (
          <div className={styles.hintDock} aria-hidden="true">
            <span className={styles.pulseRing}>
              <span className={styles.pulseDot} />
            </span>
            <span className={styles.hintPill}>按住搭桥</span>
          </div>
        ) : null}

        {/* One-time flip cue when walking over the first star coin */}
        {showFlipHint ? (
          <div className={styles.flipHint} aria-hidden="true">
            <span className={styles.hintPill}>
              <Icon name="swap" size="sm" />
              <span>点击倒挂</span>
            </span>
          </div>
        ) : null}

        {/* Sleek Game Over Overlay */}
        {hud.phase === 'gameover' ? (
          <div
            className={styles.overlay}
            onPointerDown={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="本局结算"
          >
            <Card className={styles.resultCard} padding="none" bodyWrap={false}>
              <div className={styles.resultHeader}>
                {isNewRecord ? <span className={styles.recordTag}>新纪录</span> : null}
                <div className={styles.resultScore}>{hud.score}</div>
              </div>

              <div className={styles.statsGrid}>
                <div className={styles.statBox}>
                  <span className={styles.statValue}>{bestScore}</span>
                  <span className={styles.statLabel}>最高</span>
                </div>
                <div className={styles.statBox}>
                  <span className={styles.statValue}>
                    <Icon name="star-filled" size="sm" className={styles.coinIcon} />
                    {hud.runCoins}
                  </span>
                  <span className={styles.statLabel}>星币</span>
                </div>
                <div className={styles.statBox}>
                  <span className={styles.statValue}>
                    {hud.maxCombo > 0 ? `×${hud.maxCombo}` : '—'}
                  </span>
                  <span className={styles.statLabel}>连击</span>
                </div>
              </div>

              <div className={styles.resultActions}>
                <Button
                  variant="primary"
                  size="lg"
                  className={styles.restartBtn}
                  icon={<Icon name="reload" />}
                  onClick={restartGame}
                >
                  再来一局
                </Button>
                <ShareResultButton
                  payload={{ kind: 'score', game: 'stick', score: hud.score }}
                  onShareScore={onShareScore}
                  size="lg"
                />
              </div>
            </Card>
          </div>
        ) : null}
      </main>
      {!embedded ? (
        <GameLeaderboardModal open={boardOpen} gameId="stick" onClose={() => setBoardOpen(false)} />
      ) : null}
    </div>
  );
}
