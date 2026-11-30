'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { planAiShot, type AiDifficulty } from './ai';
import { poolAudio } from './audio';
import { ballColor, CLOTH_THEMES, cueStyle } from './cues';
import { powerToSpeed } from './physics';
import type { PoolMode } from './PoolLobby';
import { PoolCanvasRenderer } from './renderer';
import {
  choose,
  createGame,
  createPractice,
  placeCue,
  playShot,
  playerName,
  type BallGroup,
  type GameState
} from './rules';
import styles from './pool.module.css';

function groupLabel(group: BallGroup) {
  if (group === 'solid') return '全色 1-7';
  if (group === 'stripe') return '花色 9-15';
  return '未定花色';
}

function spinLabel(x: number, y: number) {
  const v = y > 0.2 ? '高杆' : y < -0.2 ? '低杆' : '';
  const h = x > 0.2 ? '右塞' : x < -0.2 ? '左塞' : '';
  if (!v && !h) return '中心平击';
  return [v, h].filter(Boolean).join(' · ');
}

function remainingBallIds(game: GameState, group: BallGroup): number[] {
  if (!group) return [];
  const list = game.balls
    .filter(b => !b.pocketed && (group === 'solid' ? b.id >= 1 && b.id <= 7 : b.id >= 9 && b.id <= 15))
    .map(b => b.id)
    .sort((a, b) => a - b);
  if (list.length === 0) {
    const eight = game.balls.find(b => b.id === 8);
    if (eight && !eight.pocketed) return [8];
  }
  return list;
}

export function PoolTable({
  mode,
  difficulty,
  cueId,
  clothId,
  guideMode,
  muted,
  onClothChange,
  onGuideChange,
  onMutedChange,
  onExit
}: {
  mode: PoolMode;
  difficulty: AiDifficulty;
  cueId: string;
  clothId: string;
  guideMode: 'long' | 'short';
  muted: boolean;
  onClothChange: (id: string) => void;
  onGuideChange: (mode: 'long' | 'short') => void;
  onMutedChange: (muted: boolean) => void;
  onExit: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<PoolCanvasRenderer | null>(null);
  const [game, setGame] = useState<GameState>(() => (mode === 'practice' ? createPractice() : createGame()));
  const [rolling, setRolling] = useState(false);
  const [pullPower, setPullPower] = useState(0);
  const [pulling, setPulling] = useState(false);
  const [spin, setSpin] = useState({ x: 0, y: 0 });
  const [spinOpen, setSpinOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [aiThinking, setAiThinking] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);

  const rollingRef = useRef(false);
  const latestRef = useRef({ game, spin, cueId, clothId, guideMode, pullPower });
  latestRef.current = { game, spin, cueId, clothId, guideMode, pullPower };

  const isAiTurn = mode === 'ai' && game.current === 1 && !game.practice;
  const cueBall = game.balls.find(b => b.id === 0);
  const canInteract = game.phase === 'aim' && !rolling && !isAiTurn;
  const canShoot = canInteract && !!cueBall && !cueBall.pocketed;

  useEffect(() => {
    poolAudio.setMuted(muted);
  }, [muted]);

  // Track viewport orientation for control dock layout
  useEffect(() => {
    const check = () => setIsPortrait(window.innerHeight > window.innerWidth * 1.06);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Mount high-craft 2.5D Canvas renderer
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const renderer = new PoolCanvasRenderer(host, {
      onPlace: (x, z) => {
        setGame(current => {
          const next = placeCue(current, x, z);
          if (next === current) return next;
          return next;
        });
      }
    });
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Sync game state & visual options into renderer
  useEffect(() => {
    rendererRef.current?.sync(game, {
      cueId,
      clothId,
      spinX: spin.x,
      spinY: spin.y,
      pullPower,
      guideMode,
      interactive: canInteract
    });
  }, [game, cueId, clothId, spin, pullPower, guideMode, canInteract]);

  const executeShot = useCallback((powerValue: number, override?: { angle?: number; spinX?: number; spinY?: number }) => {
    const renderer = rendererRef.current;
    const current = latestRef.current;
    if (!renderer || rollingRef.current || current.game.phase !== 'aim') return;
    const cue = current.game.balls.find(b => b.id === 0);
    if (!cue || cue.pocketed) return;

    const clampedPower = Math.max(0.05, Math.min(1, powerValue));
    const angle = override?.angle ?? renderer.getAim();
    const spinX = override?.spinX ?? current.spin.x;
    const spinY = override?.spinY ?? current.spin.y;

    const result = playShot(current.game, {
      angle,
      speed: powerToSpeed(clampedPower),
      offsetX: spinX,
      offsetY: spinY,
      elevation: 0
    });
    if (!result.simulation) return;

    rollingRef.current = true;
    setRolling(true);
    setPullPower(0);
    setPulling(false);
    setSpinOpen(false);
    setSettingsOpen(false);

    renderer.play(result.simulation, clampedPower, () => {
      rollingRef.current = false;
      setGame(result.state);
      setRolling(false);
      // Reset spin after each shot like mainstream pool games
      setSpin({ x: 0, y: 0 });
    });
  }, []);

  // AI Turn orchestration
  const gamePhase = game.phase;
  const gameCurrent = game.current;
  const gameChoiceKind = game.choice?.kind;
  useEffect(() => {
    if (mode !== 'ai' || rolling) return undefined;

    // If player fouled on break, AI is the opponent making the choice
    if (gamePhase === 'choice' && gameCurrent === 0) {
      setAiThinking(true);
      const timer = window.setTimeout(() => {
        setAiThinking(false);
        setGame(curr => choose(curr, curr.choice?.kind === 'break-eight' ? 'as-is' : 'take'));
      }, 900);
      return () => window.clearTimeout(timer);
    }

    if (gamePhase !== 'aim' || gameCurrent !== 1) {
      setAiThinking(false);
      return undefined;
    }

    setAiThinking(true);
    let cancelled = false;
    let rafId = 0;

    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      const plan = planAiShot(latestRef.current.game, difficulty);

      if (plan.place) {
        setGame(curr => placeCue(curr, plan.place!.x, plan.place!.z));
      }

      const renderer = rendererRef.current;
      if (!renderer) return;

      const startAngle = renderer.getAim();
      let diff = plan.angle - startAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      const aimDuration = 520;
      const pullDuration = 380;
      const t0 = performance.now();

      const animateAi = (now: number) => {
        if (cancelled) return;
        const dt = now - t0;
        if (dt < aimDuration) {
          const k = 1 - Math.pow(1 - dt / aimDuration, 3);
          renderer.setAim(startAngle + diff * k);
          rafId = requestAnimationFrame(animateAi);
          return;
        }
        renderer.setAim(plan.angle);
        const pt = dt - aimDuration;
        if (pt < pullDuration) {
          const k = pt / pullDuration;
          setPullPower(plan.power * k);
          rafId = requestAnimationFrame(animateAi);
          return;
        }
        setAiThinking(false);
        executeShot(plan.power, { angle: plan.angle, spinX: plan.spinX, spinY: plan.spinY });
      };

      rafId = requestAnimationFrame(animateAi);
    }, 550);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      cancelAnimationFrame(rafId);
    };
  }, [mode, difficulty, gamePhase, gameCurrent, gameChoiceKind, rolling, executeShot]);

  // Keyboard controls for desktop players
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'BUTTON')) return;
      if (!canInteract) return;
      const renderer = rendererRef.current;
      if (!renderer) return;
      const step = event.shiftKey ? 0.002 : 0.012;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        renderer.nudgeAim(-step);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        renderer.nudgeAim(step);
      } else if (event.key === ' ') {
        event.preventDefault();
        if (canShoot) executeShot(0.68);
      } else if (event.key === 'Escape') {
        setSpinOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canInteract, canShoot, executeShot]);

  const restart = useCallback(() => {
    rollingRef.current = false;
    setRolling(false);
    setPullPower(0);
    setPulling(false);
    setSpin({ x: 0, y: 0 });
    setAiThinking(false);
    setGame(mode === 'practice' ? createPractice() : createGame());
    rendererRef.current?.resetAim(0);
  }, [mode]);

  // --- Pull-to-Shoot Power Gauge Pointer Handling ---
  const powerDragRef = useRef<{ pointerId: number; startPos: number; span: number } | null>(null);

  const onPowerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canShoot) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const span = isPortrait ? Math.max(120, rect.width - 36) : Math.max(140, rect.height - 36);
    const startPos = isPortrait ? event.clientX : event.clientY;
    powerDragRef.current = { pointerId: event.pointerId, startPos, span };
    setPulling(true);
    setPullPower(0.02);
  };

  const onPowerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = powerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    // Vertical: pull down to charge. Horizontal (portrait): pull left-to-right or right-to-left? Pull right to charge!
    const delta = isPortrait ? event.clientX - drag.startPos : event.clientY - drag.startPos;
    const ratio = Math.max(0, Math.min(1, delta / drag.span));
    setPullPower(ratio);
  };

  const onPowerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = powerDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    powerDragRef.current = null;
    const finalPower = latestRef.current.pullPower;
    setPulling(false);
    if (finalPower >= 0.06) {
      executeShot(finalPower);
    } else {
      setPullPower(0);
    }
  };

  // --- Fine-Aim Wheel Pointer Handling ---
  const fineDragRef = useRef<{ pointerId: number; lastPos: number } | null>(null);

  const onFineDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!canInteract) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    fineDragRef.current = {
      pointerId: event.pointerId,
      lastPos: isPortrait ? event.clientX : event.clientY
    };
  };

  const onFineMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = fineDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pos = isPortrait ? event.clientX : event.clientY;
    const delta = pos - drag.lastPos;
    drag.lastPos = pos;
    rendererRef.current?.nudgeAim(delta * 0.0014);
  };

  const onFineUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = fineDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    fineDragRef.current = null;
  };

  // --- Spin Pad Pointer Handling ---
  const updateSpinFromPointer = (clientX: number, clientY: number, el: HTMLDivElement) => {
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const len = Math.hypot(x, y);
    const maxR = 0.85;
    const scale = len > maxR ? maxR / len : 1;
    setSpin({ x: x * scale, y: y * scale });
  };

  const p1Name = mode === 'ai' ? '你' : playerName(0);
  const p2Name = mode === 'ai' ? `AI · ${difficulty === 'easy' ? '轻松' : difficulty === 'pro' ? '大师' : '标准'}` : playerName(1);
  const p1Balls = useMemo(() => remainingBallIds(game, game.groups[0]), [game]);
  const p2Balls = useMemo(() => remainingBallIds(game, game.groups[1]), [game]);
  const practiceRemaining = useMemo(
    () => game.balls.filter(b => b.id !== 0 && !b.pocketed).length,
    [game]
  );

  const statusText = useMemo(() => {
    if (rolling) return '';
    if (aiThinking) return 'AI 正在瞄准出杆…';
    if (game.practice) {
      if (game.ballInHand) return '点击或拖动台面摆放母球';
      return '自由练习 · 拖动台面瞄准，拉动力度条出杆';
    }
    if (game.isBreak) {
      return `${game.current === 0 ? p1Name : p2Name}开球 · 可拖动母球调整开球线内位置`;
    }
    if (game.ballInHand) {
      return `${game.current === 0 ? p1Name : p2Name}自由球 · 拖动母球摆位，拖动空白处瞄准`;
    }
    return game.message
      .replace(/甲方/g, p1Name)
      .replace(/乙方/g, p2Name);
  }, [rolling, aiThinking, game, p1Name, p2Name]);

  const cueMeta = cueStyle(cueId);
  const powerPct = Math.round(pullPower * 100);

  const spinPopoverContent = (
    <div className={styles.spinPopover}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-body font-medium text-foreground">母球击点</span>
        <span className="text-caption text-primary">{spinLabel(spin.x, spin.y)}</span>
      </div>
      <div
        className={styles.spinPadLarge}
        role="application"
        aria-label="母球击点调整，上下为高低杆，左右为加塞"
        onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId);
          updateSpinFromPointer(event.clientX, event.clientY, event.currentTarget);
        }}
        onPointerMove={event => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            updateSpinFromPointer(event.clientX, event.clientY, event.currentTarget);
          }
        }}
      >
        <span className={styles.spinAxisH} aria-hidden="true" />
        <span className={styles.spinAxisV} aria-hidden="true" />
        <span
          className={styles.spinDotLarge}
          style={{
            left: `${(spin.x + 1) * 50}%`,
            top: `${(-spin.y + 1) * 50}%`
          }}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-caption text-foreground-muted">上高杆 · 下低杆 · 左右塞</span>
        <Button size="sm" variant="ghost" onClick={() => setSpin({ x: 0, y: 0 })}>
          归中
        </Button>
      </div>
    </div>
  );

  const settingsPopoverContent = (
    <div className={styles.settingsPopover}>
      <div className="flex flex-col gap-2">
        <span className="text-caption font-medium text-foreground-secondary">台呢配色</span>
        <div className={styles.settingsClothGrid}>
          {CLOTH_THEMES.map(theme => (
            <Button
              key={theme.id}
              size="sm"
              variant={theme.id === clothId ? 'primary' : 'outline'}
              align="start"
              aria-pressed={theme.id === clothId}
              onClick={() => onClothChange(theme.id)}
            >
              <span
                className={styles.clothDotSmall}
                style={{ background: theme.feltCenter }}
                aria-hidden="true"
              />
              {theme.name}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-caption font-medium text-foreground-secondary">瞄准辅助线</span>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={guideMode === 'long' ? 'primary' : 'outline'}
            aria-pressed={guideMode === 'long'}
            onClick={() => onGuideChange('long')}
          >
            标准长线
          </Button>
          <Button
            size="sm"
            variant={guideMode === 'short' ? 'primary' : 'outline'}
            aria-pressed={guideMode === 'short'}
            onClick={() => onGuideChange('short')}
          >
            竞技短线
          </Button>
        </div>
      </div>

      {game.practice && (
        <Button
          size="sm"
          block
          onClick={() => {
            setGame(curr => ({ ...curr, ballInHand: 'table', message: '自由练习 · 拖动母球调整位置' }));
            setSettingsOpen(false);
          }}
        >
          手动摆母球
        </Button>
      )}

      <div className={styles.settingsMeta}>
        <span className="text-caption text-foreground-muted">当前球杆：{cueMeta.name}</span>
        <span className="text-caption text-foreground-muted">桌面快捷键：←/→ 瞄准，Shift 微调，空格出杆</span>
      </div>
    </div>
  );

  return (
    <div className={styles.tableScreen}>
      {/* Top HUD Bar */}
      <header className={styles.hudTop}>
        <div className={styles.hudGroup}>
          <Button
            variant="outline"
            size="sm"
            icon={<Icon name="left" size="sm" />}
            aria-label="返回台球厅首页"
            onClick={onExit}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={<Icon name={muted ? 'audio-muted' : 'audio'} size="sm" />}
            aria-label={muted ? '开启音效' : '静音'}
            aria-pressed={muted}
            onClick={() => onMutedChange(!muted)}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={<Icon name="reload" size="sm" />}
            aria-label="重新开局"
            onClick={restart}
          />
        </div>

        {/* Center Match Scoreboard */}
        {game.practice ? (
          <div className={styles.practicePill}>
            <span className="text-body font-medium text-foreground">自由练习</span>
            <span className="text-caption text-foreground-secondary">台面余球 {practiceRemaining} 颗</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setGame(curr => ({ ...curr, ballInHand: 'table' }))}
            >
              摆母球
            </Button>
          </div>
        ) : (
          <div className={styles.scoreboard} aria-label="对局比分栏">
            {/* Player 1 */}
            <div className={styles.playerSlot} data-active={game.current === 0 || undefined}>
              <div className={styles.playerHeader}>
                <span className={styles.turnDot} aria-hidden="true" />
                <span className="text-body font-semibold text-foreground">{p1Name}</span>
                <span className="text-caption text-foreground-secondary">{groupLabel(game.groups[0])}</span>
              </div>
              {p1Balls.length > 0 && (
                <div className={styles.ballTray} aria-label={`${p1Name}剩余目标球`}>
                  {p1Balls.map(id => (
                    <span
                      key={id}
                      className={styles.miniBall}
                      data-stripe={id >= 9 || undefined}
                      style={{ '--ball-color': ballColor(id) } as React.CSSProperties}
                      title={`${id}号球`}
                    >
                      {id}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <span className={styles.vsBadge} aria-hidden="true">VS</span>

            {/* Player 2 */}
            <div className={styles.playerSlot} data-active={game.current === 1 || undefined}>
              <div className={styles.playerHeader}>
                <span className={styles.turnDot} aria-hidden="true" />
                <span className="text-body font-semibold text-foreground">{p2Name}</span>
                <span className="text-caption text-foreground-secondary">{groupLabel(game.groups[1])}</span>
              </div>
              {p2Balls.length > 0 && (
                <div className={styles.ballTray} aria-label={`${p2Name}剩余目标球`}>
                  {p2Balls.map(id => (
                    <span
                      key={id}
                      className={styles.miniBall}
                      data-stripe={id >= 9 || undefined}
                      style={{ '--ball-color': ballColor(id) } as React.CSSProperties}
                      title={`${id}号球`}
                    >
                      {id}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className={styles.hudGroup}>
          <Popover
            trigger="click"
            placement="bottomRight"
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            fitViewport
            boundaryPadding={12}
            width="min(272px, calc(100vw - 24px))"
            content={settingsPopoverContent}
          >
            <Button
              variant="outline"
              size="sm"
              icon={<Icon name="setting" size="sm" />}
              aria-label="台球设置"
              aria-expanded={settingsOpen}
            />
          </Popover>
        </div>
      </header>

      {/* Main Stage: Complete Table Canvas + Dedicated Controls Dock */}
      <div className={styles.tableBody} data-portrait={isPortrait || undefined}>
        <div className={styles.stageWrap}>
          {statusText && (
            <div className={styles.statusToast} role="status" aria-live="polite">
              <span className="text-caption font-medium text-foreground">{statusText}</span>
            </div>
          )}
          <div ref={hostRef} className={styles.canvasStage} />
        </div>

        {/* Dedicated Controls Dock: Spin + Fine Aim + Pull-to-Shoot Power Gauge */}
        <aside className={styles.controlDock} data-portrait={isPortrait || undefined} aria-label="击球控制区">
          {/* 1. Cue Ball Spin Selector */}
          <Popover
            trigger="click"
            placement={isPortrait ? 'topLeft' : 'leftTop'}
            open={spinOpen}
            onOpenChange={setSpinOpen}
            fitViewport
            boundaryPadding={12}
            width="min(236px, calc(100vw - 24px))"
            content={spinPopoverContent}
          >
            <Button
              variant="outline"
              iconOnly
              className={styles.spinTriggerBtn}
              aria-label={`母球击点：${spinLabel(spin.x, spin.y)}`}
              aria-expanded={spinOpen}
              disabled={!canInteract}
            >
              <span className={styles.spinBallMini}>
                <span
                  className={styles.spinDotMini}
                  style={{
                    left: `${(spin.x + 1) * 50}%`,
                    top: `${(-spin.y + 1) * 50}%`
                  }}
                />
              </span>
            </Button>
          </Popover>

          {/* 2. Precision Fine-Aim Wheel */}
          <div
            className={styles.fineWheel}
            role="slider"
            tabIndex={0}
            aria-label="精细微调瞄准"
            aria-valuemin={-180}
            aria-valuemax={180}
            aria-valuenow={0}
            aria-disabled={!canInteract}
            onPointerDown={onFineDown}
            onPointerMove={onFineMove}
            onPointerUp={onFineUp}
            onPointerCancel={onFineUp}
          >
            <span className={styles.fineLabel}>微调</span>
            <div className={styles.fineNotches} aria-hidden="true">
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
          </div>

          {/* 3. Pull-to-Shoot Power Gauge */}
          <div
            className={styles.powerGauge}
            data-disabled={!canShoot || undefined}
            data-pulling={pulling || undefined}
            role="slider"
            tabIndex={0}
            aria-label="蓄力拉杆条：向下或向右拉动蓄力，松手出杆"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={powerPct}
            aria-disabled={!canShoot}
            onPointerDown={onPowerDown}
            onPointerMove={onPowerMove}
            onPointerUp={onPowerUp}
            onPointerCancel={onPowerUp}
          >
            <div className={styles.powerTrackBg}>
              <div
                className={styles.powerMeterFill}
                style={
                  isPortrait
                    ? { width: `${powerPct}%`, height: '100%' }
                    : { height: `${powerPct}%`, width: '100%' }
                }
              />
            </div>
            <div
              className={styles.powerCueHandle}
              style={
                isPortrait
                  ? { left: `calc(${powerPct}% * 0.72 + 12px)` }
                  : { top: `calc(${powerPct}% * 0.72 + 12px)` }
              }
            >
              <span className={styles.powerCueTip} style={{ background: cueMeta.tip }} />
              <span className={styles.powerCueShaft} style={{ background: cueMeta.shaft }} />
            </div>
            <span className={styles.powerBadge}>
              {pulling ? (powerPct < 6 ? '取消' : `${powerPct}%`) : '拉杆'}
            </span>
          </div>
        </aside>
      </div>

      {/* Break Foul Choice Modal */}
      {game.phase === 'choice' && !(mode === 'ai' && game.current === 0) && (
        <div className={styles.overlay}>
          <div className={styles.overlayCard} role="dialog" aria-modal="true" aria-label="开球犯规选择">
            <h2 className="text-title font-semibold text-foreground">开球犯规处理</h2>
            <p className="text-body text-foreground-secondary">
              {game.message.replace(/甲方/g, p1Name).replace(/乙方/g, p2Name)}
            </p>
            <div className="flex flex-col gap-2">
              {game.choice?.kind === 'break' && (
                <>
                  <Button variant="primary" block onClick={() => setGame(curr => choose(curr, 'take'))}>
                    自由球接打这一台
                  </Button>
                  <Button block onClick={() => setGame(curr => choose(curr, 'self'))}>
                    我来重新开球
                  </Button>
                  <Button variant="ghost" block onClick={() => setGame(curr => choose(curr, 'again'))}>
                    让对方重新开球
                  </Button>
                </>
              )}
              {game.choice?.kind === 'break-eight' && (
                <>
                  <Button variant="primary" block onClick={() => setGame(curr => choose(curr, 'as-is'))}>
                    按母球原位继续打
                  </Button>
                  <Button block onClick={() => setGame(curr => choose(curr, 'kitchen'))}>
                    线后自由球
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {game.phase === 'over' && (
        <div className={styles.overlay}>
          <div className={styles.overlayCard} role="dialog" aria-modal="true" aria-label="本局结束">
            <span className="text-caption font-medium text-primary">本局结束</span>
            <h2 className="text-heading font-semibold text-foreground">
              {game.winner === 0 ? `${p1Name} 获胜` : `${p2Name} 获胜`}
            </h2>
            <p className="text-body text-foreground-secondary">
              {game.message.replace(/甲方/g, p1Name).replace(/乙方/g, p2Name)}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <Button variant="primary" block onClick={restart}>
                再来一局
              </Button>
              <Button block onClick={onExit}>
                返回大厅
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
