'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { ShareResultButton } from '../components/ShareResultButton';
import type { GameScorePayload } from '../types';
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

function groupShort(group: BallGroup) {
  if (group === 'solid') return '全色';
  if (group === 'stripe') return '花色';
  return '';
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

function shortEndReason(message: string): string {
  if (message.includes('获胜')) return '黑八进袋';
  if (message.includes('离台')) return '黑八离台';
  if (message.includes('再次开球')) return '二次开球犯规';
  if (message.includes('不合法')) return '黑八犯规';
  return '本局结束';
}

export function PoolTable({
  embedded = false,
  mode,
  difficulty,
  cueId,
  clothId,
  guideMode,
  muted,
  onShareScore,
  onClothChange,
  onGuideChange,
  onMutedChange,
  onExit
}: {
  embedded?: boolean;
  mode: PoolMode;
  difficulty: AiDifficulty;
  cueId: string;
  clothId: string;
  guideMode: 'long' | 'short';
  muted: boolean;
  onShareScore?: (payload: GameScorePayload) => void;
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

  useEffect(() => {
    const check = () => setIsPortrait(window.innerHeight > window.innerWidth * 1.06);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const renderer = new PoolCanvasRenderer(host, {
      onPlace: (x, z) => {
        setGame(current => {
          const next = placeCue(current, x, z);
          return next === current ? current : next;
        });
      }
    });
    rendererRef.current = renderer;
    return () => {
      renderer.dispose();
      rendererRef.current = null;
    };
  }, []);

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
      setSpin({ x: 0, y: 0 });
    });
  }, []);

  // AI Turn orchestration
  const gamePhase = game.phase;
  const gameCurrent = game.current;
  const gameChoiceKind = game.choice?.kind;
  useEffect(() => {
    if (mode !== 'ai' || rolling) return undefined;

    if (gamePhase === 'choice' && gameCurrent === 0) {
      setAiThinking(true);
      const timer = window.setTimeout(() => {
        setAiThinking(false);
        setGame(curr => choose(curr, curr.choice?.kind === 'break-eight' ? 'as-is' : 'take'));
      }, 800);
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

      const aimDuration = 500;
      const pullDuration = 360;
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
    }, 520);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
      cancelAnimationFrame(rafId);
    };
  }, [mode, difficulty, gamePhase, gameCurrent, gameChoiceKind, rolling, executeShot]);

  // Keyboard shortcuts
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
        if (canShoot) executeShot(0.66);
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
    setSettingsOpen(false);
    setGame(mode === 'practice' ? createPractice() : createGame());
    rendererRef.current?.resetAim(0);
  }, [mode]);

  // --- Pull-to-Shoot Power Gauge ---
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

  // --- Fine-Aim Wheel ---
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

  // --- Spin Pad ---
  const updateSpinFromPointer = (clientX: number, clientY: number, el: HTMLDivElement) => {
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const len = Math.hypot(x, y);
    const maxR = 0.84;
    const scale = len > maxR ? maxR / len : 1;
    setSpin({ x: x * scale, y: y * scale });
  };

  const p1Name = mode === 'ai' ? '你' : playerName(0);
  const p2Name = mode === 'ai' ? 'AI' : playerName(1);
  const p1Group = groupShort(game.groups[0]);
  const p2Group = groupShort(game.groups[1]);
  const p1Balls = useMemo(() => remainingBallIds(game, game.groups[0]), [game]);
  const p2Balls = useMemo(() => remainingBallIds(game, game.groups[1]), [game]);
  const practiceRemaining = useMemo(
    () => game.balls.filter(b => b.id !== 0 && !b.pocketed).length,
    [game]
  );

  // Ultra-concise badge only when needed (keeps table clean!)
  const statusBadge = useMemo(() => {
    if (rolling) return '';
    if (aiThinking) return 'AI 击球';
    if (game.practice) return game.ballInHand ? '摆母球' : '';
    if (game.isBreak) return '开球';
    if (game.ballInHand) return game.message.includes('犯规') ? '犯规 · 自由球' : '自由球';
    if (game.message.includes('选定全色')) return '选定全色';
    if (game.message.includes('选定花色')) return '选定花色';
    return '';
  }, [rolling, aiThinking, game]);

  const hasSpin = Math.hypot(spin.x, spin.y) > 0.04;
  const cueMeta = cueStyle(cueId);
  const powerPct = Math.round(pullPower * 100);
  const playerWon = game.winner === 0;

  const spinPopoverContent = (
    <div className={styles.spinPopover}>
      <div className={styles.spinCompass}>
        <span className={styles.spinDirTop} aria-hidden="true">高</span>
        <span className={styles.spinDirBottom} aria-hidden="true">低</span>
        <span className={styles.spinDirLeft} aria-hidden="true">左</span>
        <span className={styles.spinDirRight} aria-hidden="true">右</span>
        <div
          className={styles.spinPadLarge}
          role="application"
          aria-label="母球击点"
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
      </div>
      <Button
        size="sm"
        variant="outline"
        block
        disabled={!hasSpin}
        onClick={() => setSpin({ x: 0, y: 0 })}
      >
        归中
      </Button>
    </div>
  );

  const settingsPopoverContent = (
    <div className={styles.settingsPopover}>
      <div className={styles.settingsRow}>
        <span className="text-caption text-foreground-secondary">台呢</span>
        <div className="flex items-center gap-1.5">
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
                className={styles.clothDotSmall}
                style={{ background: theme.feltCenter }}
                aria-hidden="true"
              />
            </Button>
          ))}
        </div>
      </div>

      <div className={styles.settingsRow}>
        <span className="text-caption text-foreground-secondary">辅助线</span>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant={guideMode === 'long' ? 'primary' : 'outline'}
            aria-pressed={guideMode === 'long'}
            onClick={() => onGuideChange('long')}
          >
            长
          </Button>
          <Button
            size="sm"
            variant={guideMode === 'short' ? 'primary' : 'outline'}
            aria-pressed={guideMode === 'short'}
            onClick={() => onGuideChange('short')}
          >
            短
          </Button>
        </div>
      </div>

      {game.practice && (
        <Button
          size="sm"
          block
          onClick={() => {
            setGame(curr => ({ ...curr, ballInHand: 'table' }));
            setSettingsOpen(false);
          }}
        >
          摆母球
        </Button>
      )}
    </div>
  );

  return (
    <div className={`${styles.tableScreen} ${embedded ? styles.tableScreenEmbedded : ''}`}>
      {/* Compact Symmetric Top HUD */}
      <header className={styles.hudTop}>
        <div className={styles.hudGroup}>
          <Button
            variant="outline"
            size="sm"
            icon={<Icon name="left" size="sm" />}
            aria-label="返回大厅"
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
        </div>

        {/* Center Match Scoreboard */}
        {game.practice ? (
          <div className={styles.practicePill}>
            <span className="text-body font-semibold text-foreground">自由练习</span>
            <span className="text-caption text-foreground-secondary">余 {practiceRemaining} 球</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setGame(curr => ({ ...curr, ballInHand: 'table' }))}
            >
              摆母球
            </Button>
          </div>
        ) : (
          <div className={styles.scoreboard} aria-label="对局比分">
            {/* Player 1 (left-aligned) */}
            <div className={styles.playerSlot} data-active={game.current === 0 || undefined}>
              <div className={styles.playerHeader}>
                <span className={styles.turnDot} aria-hidden="true" />
                <span className="text-body font-semibold text-foreground">{p1Name}</span>
                {p1Group && <span className={styles.groupTag}>{p1Group}</span>}
              </div>
              {p1Balls.length > 0 && (
                <div className={styles.ballTray} aria-label={`${p1Name}目标球`}>
                  {p1Balls.map(id => (
                    <span
                      key={id}
                      className={styles.miniBall}
                      data-stripe={id >= 9 || undefined}
                      style={{ '--ball-color': ballColor(id) } as React.CSSProperties}
                    >
                      {id}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <span className={styles.vsDivider} aria-hidden="true">VS</span>

            {/* Player 2 (right-aligned mirror) */}
            <div className={styles.playerSlot} data-side="right" data-active={game.current === 1 || undefined}>
              <div className={styles.playerHeader}>
                {p2Group && <span className={styles.groupTag}>{p2Group}</span>}
                <span className="text-body font-semibold text-foreground">{p2Name}</span>
                <span className={styles.turnDot} aria-hidden="true" />
              </div>
              {p2Balls.length > 0 && (
                <div className={styles.ballTray} aria-label={`${p2Name}目标球`}>
                  {p2Balls.map(id => (
                    <span
                      key={id}
                      className={styles.miniBall}
                      data-stripe={id >= 9 || undefined}
                      style={{ '--ball-color': ballColor(id) } as React.CSSProperties}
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
          <Button
            variant="ghost"
            size="sm"
            icon={<Icon name="reload" size="sm" />}
            aria-label="重新开局"
            onClick={restart}
          />
          <Popover
            trigger="click"
            placement="bottomRight"
            open={settingsOpen}
            onOpenChange={setSettingsOpen}
            fitViewport
            boundaryPadding={12}
            width="min(232px, calc(100vw - 24px))"
            content={settingsPopoverContent}
          >
            <Button
              variant="outline"
              size="sm"
              icon={<Icon name="setting" size="sm" />}
              aria-label="设置"
              aria-expanded={settingsOpen}
            />
          </Popover>
        </div>
      </header>

      {/* Main Stage: Complete Table Canvas + Dedicated Controls Dock */}
      <div className={styles.tableBody} data-portrait={isPortrait || undefined}>
        <div className={styles.stageWrap}>
          {statusBadge && (
            <div className={styles.statusToast} role="status" aria-live="polite">
              <span className="text-caption font-semibold text-foreground">{statusBadge}</span>
            </div>
          )}
          <div ref={hostRef} className={styles.canvasStage} />
        </div>

        {/* Dedicated Controls Dock */}
        <aside className={styles.controlDock} data-portrait={isPortrait || undefined} aria-label="击球控制">
          <Popover
            trigger="click"
            placement={isPortrait ? 'topLeft' : 'leftTop'}
            open={spinOpen}
            onOpenChange={setSpinOpen}
            radius="lg"
            fitViewport
            boundaryPadding={12}
            width="min(216px, calc(100vw - 24px))"
            content={spinPopoverContent}
          >
            <Button
              variant="outline"
              iconOnly
              className={styles.spinTriggerBtn}
              aria-label="调整母球击点"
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

          <div
            className={styles.fineWheel}
            role="slider"
            tabIndex={0}
            aria-label="微调瞄准"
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

          <div
            className={styles.powerGauge}
            data-disabled={!canShoot || undefined}
            data-pulling={pulling || undefined}
            role="slider"
            tabIndex={0}
            aria-label="蓄力拉杆"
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
          <div className={styles.resultCard} role="dialog" aria-modal="true" aria-label="开球犯规">
            <h2 className="text-title font-semibold text-foreground">开球犯规</h2>
            <div className={styles.choiceActions}>
              {game.choice?.kind === 'break' && (
                <>
                  <Button variant="primary" block onClick={() => setGame(curr => choose(curr, 'take'))}>
                    自由球接打
                  </Button>
                  <Button block onClick={() => setGame(curr => choose(curr, 'self'))}>
                    我来重开
                  </Button>
                  <Button variant="ghost" block onClick={() => setGame(curr => choose(curr, 'again'))}>
                    对方重开
                  </Button>
                </>
              )}
              {game.choice?.kind === 'break-eight' && (
                <>
                  <Button variant="primary" block onClick={() => setGame(curr => choose(curr, 'as-is'))}>
                    原位继续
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
          <div className={styles.resultCard} role="dialog" aria-modal="true" aria-label="本局结果">
            <div className={styles.resultEmblem} data-win={playerWon || undefined} aria-hidden="true">
              <span className={styles.resultEightBall}>
                <span className={styles.resultEightNum}>8</span>
              </span>
            </div>
            <h2 className="text-heading font-semibold text-foreground">
              {mode === 'ai'
                ? playerWon ? '你赢了' : 'AI 获胜'
                : `${game.winner === 0 ? p1Name : p2Name}获胜`}
            </h2>
            <span className={styles.resultReason}>{shortEndReason(game.message)}</span>
            <div className={styles.resultActions}>
              <Button variant="primary" size="lg" block onClick={restart}>
                再来一局
              </Button>
              {mode === 'ai' || mode === 'pvp' ? (
                <ShareResultButton
                  payload={{
                    kind: 'score',
                    game: 'pool',
                    mode,
                    outcome: mode === 'ai' ? (playerWon ? 'win' : 'loss') : 'win',
                    winnerName: mode === 'ai' ? (playerWon ? undefined : 'AI') : (game.winner === 0 ? p1Name : p2Name),
                    scoreText: shortEndReason(game.message)
                  }}
                  onShareScore={onShareScore}
                  label="分享战报"
                  size="lg"
                />
              ) : null}
              <Button size="lg" block onClick={onExit}>
                返回大厅
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
