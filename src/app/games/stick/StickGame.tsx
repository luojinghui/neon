'use client';

import { readGameValue, writeGameValue, syncProgress } from '@/app/games/progress';

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { TopBar } from '@/components/topbar';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Popover } from '@/components/ui/popover';
import { GameLeaderboardModal } from '../components/GameLeaderboardModal';
import type { EmbeddedGameProps } from '../types';
import { StickRace } from './StickRace';
import { hasTrail, journey, recordJourney, trails, type Trail } from './journey';
import { stickAudio } from './audio';
import {
  cancelGrowing,
  createInitialState,
  pressAction,
  releaseAction,
  stepGame,
  toggleInvert,
  WORLD,
  type GameState
} from './engine';
import { renderStickScene, StickFxLayer } from './renderer';
import { sameSnapshot, StickHud, takeHudSnapshot, type HudSnapshot } from './StickHud';
import { StickResult, type RunSummary } from './StickResult';
import { StickWardrobe } from './StickWardrobe';
import {
  getHeroSkin,
  getStationTheme,
  HERO_SKINS,
  isSkinUnlocked,
  STICK_THEMES,
  type HeroSkinId,
  type StickThemeChoice
} from './themes';
import styles from './stick.module.css';

const STORAGE_KEYS = {
  best: 'neon:stick-best',
  coins: 'neon:stick-coins',
  theme: 'neon:stick-theme',
  themePicked: 'neon:stick-theme-picked',
  skin: 'neon:stick-skin',
  muted: 'neon:stick-muted',
  hazardSeen: 'neon:stick-hazard-seen',
  flipLearned: 'neon:stick-flip-learned'
} as const;

function readInt(key: string, fallback = 0): number {
  try {
    const raw = readGameValue(key);
    const num = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(num) && num >= 0 ? num : fallback;
  } catch {
    return fallback;
  }
}

function readChoice<T extends string>(key: string, fallback: T, allowed: readonly T[]): T {
  try {
    const raw = readGameValue(key) || '';
    return allowed.includes(raw as T) ? (raw as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key: string, value: string) {
  try {
    writeGameValue(key, value);
  } catch {
    // 忽略隐私模式写入失败
  }
}

/** 结束后这段时间内不响应重开，避免连点时跳过结算。 */
const RESTART_GUARD_MS = 500;

/** 旧版每次打开都会写入默认的 sunset，无法区分是否主动选过，这种情况改用新默认「旅途」。 */
function readTheme(): StickThemeChoice {
  const saved = readChoice<StickThemeChoice>(STORAGE_KEYS.theme, 'journey', ['journey', ...STICK_THEMES.map(t => t.id)]);
  return saved === 'sunset' && readInt(STORAGE_KEYS.themePicked) === 0 ? 'journey' : saved;
}

function readSkin(coins: number): HeroSkinId {
  const id = readChoice(STORAGE_KEYS.skin, 'wanderer', HERO_SKINS.map(s => s.id));
  return isSkinUnlocked(getHeroSkin(id), coins) ? id : 'wanderer';
}

/** 学会翻身之前，每局第一次遇到星币都停下来教。 */
function newRun() {
  return createInitialState(Math.random, { explore: true, teachFlip: readInt(STORAGE_KEYS.flipLearned) === 0 });
}

function buzz(pattern: number | number[]) {
  try { navigator.vibrate?.(pattern); } catch { /* 部分浏览器在无手势时会抛错 */ }
}

export function StickGame(props: EmbeddedGameProps = {}) {
  const [race, setRace] = useState(() => !props.mode || props.mode === 'standalone'
    ? new URLSearchParams(location.search).has('challenge') : false);
  if (race) return <StickRace {...props} onExit={() => {
    if (location.pathname === '/games/stick' && location.search) history.replaceState(history.state, '', location.pathname);
    setRace(false);
  }} />;
  return <Classic {...props} onRace={() => setRace(true)} />;
}

function Classic({ onRace, mode = 'standalone', paused = false, onShareScore, onStatusChange }: EmbeddedGameProps & { onRace: () => void }) {
  const embedded = mode === 'embedded';
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [initialState] = useState(newRun);
  const stateRef = useRef<GameState>(initialState);
  const [fx] = useState(() => new StickFxLayer());
  const pointerActiveRef = useRef(false);
  const lastFrameRef = useRef(0);
  /** 恢复后停顿片刻再继续走，给玩家看清局面的时间。 */
  const resumeHoldRef = useRef(0);
  const hazardPassedRef = useRef(false);
  const gameoverAtRef = useRef(0);

  const [boardOpen, setBoardOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [totalCoins, setTotalCoins] = useState(() => readInt(STORAGE_KEYS.coins, 0));
  const [bestScore, setBestScore] = useState(() => readInt(STORAGE_KEYS.best, 0));
  const [progress, setProgress] = useState(journey);
  const [weather, setWeather] = useState(() => readGameValue('neon:stick-weather') !== 'off');
  const [trail, setTrail] = useState<Trail>(() => {
    const choice = readGameValue('neon:stick-trail') as Trail;
    return hasTrail(choice, progress) && Object.hasOwn(trails, choice) ? choice : 'none';
  });
  const [note, setNote] = useState<{ label: string } | null>(null);
  const earned = useRef<Trail[]>([]);
  const chooseTrail = (id: Trail) => {
    setTrail(id);
    writeGameValue('neon:stick-trail', id);
  };
  useEffect(() => {
    fx.weather = weather;
    fx.footprint = trail;
  }, [fx, weather, trail]);
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(null), 1700);
    return () => window.clearTimeout(timer);
  }, [note]);
  const [themeId, setThemeId] = useState(readTheme);
  const [skinId, setSkinId] = useState<HeroSkinId>(() => readSkin(totalCoins));
  const [muted, setMuted] = useState(() => readChoice(STORAGE_KEYS.muted, '0', ['0', '1']) === '1');
  const [hud, setHud] = useState<HudSnapshot>(() => takeHudSnapshot(initialState));
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [banner, setBanner] = useState<{ station: number; name: string } | null>(null);
  const [climbNote, setClimbNote] = useState(false);
  const [hazardLearned, setHazardLearned] = useState(() => readInt(STORAGE_KEYS.hazardSeen) > 0);

  const theme = getStationTheme(themeId, hud.station);
  const pausedRef = useRef(paused);
  const heldRef = useRef(false);
  const skinRef = useRef(getHeroSkin(skinId));
  const themeIdRef = useRef(themeId);
  const bestRef = useRef(bestScore);
  const coinsRef = useRef(totalCoins);
  const unlockedRef = useRef<RunSummary['unlocked']>(null);

  useEffect(() => { fx.setTheme(theme); }, [fx, theme]);
  useEffect(() => { skinRef.current = getHeroSkin(skinId); }, [skinId]);
  useEffect(() => { themeIdRef.current = themeId; }, [themeId]);

  useEffect(() => {
    stickAudio.setMuted(muted);
    saveStorage(STORAGE_KEYS.muted, muted ? '1' : '0');
  }, [muted]);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => { fx.reducedMotion = query.matches; };
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [fx]);

  const chooseTheme = (id: StickThemeChoice) => {
    setThemeId(id);
    saveStorage(STORAGE_KEYS.theme, id);
    saveStorage(STORAGE_KEYS.themePicked, '1');
  };

  const chooseSkin = (id: HeroSkinId) => {
    setSkinId(id);
    saveStorage(STORAGE_KEYS.skin, id);
  };

  useEffect(() => {
    onStatusChange?.(hud.score > 0 ? `${hud.score} 分` : '');
  }, [hud.score, onStatusChange]);

  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(() => setBanner(null), 2200);
    return () => window.clearTimeout(timer);
  }, [banner]);

  useEffect(() => {
    if (!climbNote) return;
    const timer = window.setTimeout(() => setClimbNote(false), 2600);
    return () => window.clearTimeout(timer);
  }, [climbNote]);

  const syncHud = useCallback(() => {
    const next = takeHudSnapshot(stateRef.current);
    setHud(prev => (sameSnapshot(prev, next) ? prev : next));
  }, []);

  /** 中断输入：桥还在伸长就收回，不算失误。 */
  const interrupt = useCallback(() => {
    pointerActiveRef.current = false;
    lastFrameRef.current = 0;
    if (cancelGrowing(stateRef.current)) syncHud();
    stickAudio.stopGrow();
    resumeHoldRef.current = 0.5;
  }, [syncHud]);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) interrupt();
  }, [paused, interrupt]);

  const held = boardOpen || styleOpen;
  useEffect(() => {
    heldRef.current = held;
    if (held) interrupt();
  }, [held, interrupt]);

  useEffect(() => {
    const onHidden = () => { if (document.hidden) interrupt(); };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('blur', interrupt);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', interrupt);
    };
  }, [interrupt]);

  const restartGame = useCallback(() => {
    stickAudio.stopGrow();
    if (canvasRef.current) fx.captureFrame(canvasRef.current);
    stateRef.current = newRun();
    fx.reset();
    pointerActiveRef.current = false;
    hazardPassedRef.current = false;
    unlockedRef.current = null;
    resumeHoldRef.current = 0;
    setSummary(null);
    earned.current = [];
    setNote(null);
    setBanner(null);
    setClimbNote(false);
    syncHud();
  }, [fx, syncHud]);

  // Main animation loop
  useEffect(() => {
    let raf = 0;

    const addCoin = () => {
      // 联网同步可能已经写入更大的累计值，取较大者再加，保证只增不减
      const before = Math.max(coinsRef.current, readInt(STORAGE_KEYS.coins, 0));
      const next = before + 1;
      coinsRef.current = next;
      saveStorage(STORAGE_KEYS.coins, String(next));
      setTotalCoins(next);
      const unlocked = HERO_SKINS.find(skin => skin.unlockAt === next);
      if (unlocked) unlockedRef.current = unlocked;
    };

    const loop = (now: number) => {
      raf = window.requestAnimationFrame(loop);
      if (pausedRef.current) {
        lastFrameRef.current = 0;
        return;
      }
      if (!lastFrameRef.current) lastFrameRef.current = now;
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.05);
      lastFrameRef.current = now;

      const state = stateRef.current;
      let running = !heldRef.current;
      if (running && resumeHoldRef.current > 0) {
        resumeHoldRef.current -= dt;
        running = state.phase === 'idle' || resumeHoldRef.current <= 0;
      }
      const events = running ? stepGame(state, dt) : [];
      fx.step(dt);

      if (state.phase === 'growing') {
        stickAudio.updateGrow(state.stick.length / WORLD.maxStickLength);
      } else if (state.phase === 'rescuing' && running) {
        fx.trail(state.hero.x, state.hero.y - 14, fx.getScene().coinFill);
      }

      if (events.length > 0) {
        fx.consumeEvents(events, fx.getScene());

        for (const ev of events) {
          if (ev.type === 'bullseye' || ev.type === 'path') {
            const { data, unlock, celebrate } = recordJourney(ev);
            setProgress(data);
            if (unlock) earned.current.push(unlock);
            if (celebrate) fx.celebration = 1.25;
            if (ev.type === 'path' && ev.step === 3) fx.finish = 2;
            const meter = celebrate ? '★★★' : '★'.repeat(data.total % 3) + '☆'.repeat(3 - data.total % 3);
            const label = ev.type === 'path'
              ? ev.step === 3 ? '星鲸现身' : '星雨小径 · ' + ev.step + '/3'
              : (ev.combo === 2 ? '二连多亮一颗 ' : '') + meter;
            setNote({ label: unlock ? label + ' · 解锁' + trails[unlock] : label });
            if (unlock) void syncProgress();
          }
          switch (ev.type) {
            case 'grow-start':
              stickAudio.startGrow();
              break;
            case 'grow-end':
              stickAudio.stopGrow();
              break;
            case 'stick-land':
              stickAudio.stickLand(ev.landedOnPlatform);
              break;
            case 'bullseye':
              stickAudio.bullseye(ev.combo);
              buzz(14);
              break;
            case 'score':
              stickAudio.normalScore();
              break;
            case 'flip':
              stickAudio.flip(ev.inverted);
              break;
            case 'flip-learned':
              saveStorage(STORAGE_KEYS.flipLearned, '1');
              break;
            case 'climb':
              setClimbNote(true);
              break;
            case 'coin':
              stickAudio.coin();
              buzz(8);
              addCoin();
              break;
            case 'shield-ready':
              stickAudio.shieldReady();
              break;
            case 'rescue':
              stickAudio.rescue();
              buzz([12, 40, 24]);
              break;
            case 'hazard-pass':
              hazardPassedRef.current = true;
              break;
            case 'platform-reach':
              if (hazardPassedRef.current) {
                setHazardLearned(true);
                saveStorage(STORAGE_KEYS.hazardSeen, '1');
              }
              break;
            case 'station':
              stickAudio.station();
              setBanner({ station: ev.station, name: getStationTheme(themeIdRef.current, ev.station).name });
              break;
            case 'bonk':
            case 'hazard-hit':
              stickAudio.fall(true);
              buzz([18, 24, 18]);
              break;
            case 'fall':
              stickAudio.fall(false);
              break;
            case 'gameover': {
              gameoverAtRef.current = now;
              const previousBest = Math.max(bestRef.current, readInt(STORAGE_KEYS.best, 0));
              setSummary({ previousBest, unlocked: unlockedRef.current });
              bestRef.current = Math.max(previousBest, ev.score);
              setBestScore(bestRef.current);
              saveStorage(STORAGE_KEYS.best, String(bestRef.current));
              void syncProgress();
              break;
            }
          }
        }

        syncHud();
      }

      const canvas = canvasRef.current;
      if (canvas) renderStickScene(canvas, state, skinRef.current, fx, dt);
    };

    raf = window.requestAnimationFrame(loop);
    return () => {
      window.cancelAnimationFrame(raf);
      stickAudio.stopGrow();
    };
  }, [fx, syncHud]);

  // 单指操作：按住伸长、松手放下，走桥时点一下翻身
  const press = useCallback(() => {
    stickAudio.unlock();
    if (pressAction(stateRef.current)) syncHud();
  }, [syncHud]);

  const release = useCallback(() => {
    if (releaseAction(stateRef.current)) syncHud();
  }, [syncHud]);

  const restartFromResult = useCallback(() => {
    if (performance.now() - gameoverAtRef.current > RESTART_GUARD_MS) restartGame();
  }, [restartGame]);

  const onStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // 多指时只认第一根手指
    if (!e.isPrimary || (e.button !== 0 && e.pointerType === 'mouse')) return;
    if (stateRef.current.phase === 'gameover') {
      // 面板打开时，这一下只用来关面板
      if (!heldRef.current && !pausedRef.current) restartFromResult();
      return;
    }
    setStyleOpen(false);
    pointerActiveRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    press();
  };

  const onStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || !pointerActiveRef.current) return;
    pointerActiveRef.current = false;
    release();
  };

  // Keyboard support: Space / Enter / ArrowUp to grow/flip/restart; ArrowDown to flip
  useEffect(() => {
    const isAction = (e: KeyboardEvent) => e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowUp';

    const onKeyDown = (e: KeyboardEvent) => {
      if (pausedRef.current || heldRef.current || e.repeat) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.closest('button, a, input, textarea, [contenteditable="true"], [role="dialog"]')) return;

      if (isAction(e)) {
        e.preventDefault();
        if (stateRef.current.phase === 'gameover') {
          restartFromResult();
          return;
        }
        press();
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        if (toggleInvert(stateRef.current)) syncHud();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (isAction(e)) release();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [press, release, restartFromResult, syncHud]);

  let hint: { text: string; icon?: 'swap' } | null = null;
  if (!hazardLearned && hud.hazard !== 'none') {
    if (hud.hazard === 'passed') hint = { text: '再点翻回', icon: 'swap' };
    else if (hud.phase === 'walking') hint = hud.inverted ? null : { text: '点击翻身', icon: 'swap' };
    else if (hud.phase === 'idle' || hud.phase === 'growing') hint = { text: '前方障碍，过桥时翻到桥下' };
  }
  if (climbNote && hud.phase !== 'gameover') hint = { text: '撞墙只救一次，到对岸前要翻回来' };

  // 局部深浅范围会按默认皮肤重算，曜黑这类整套改色的皮肤要在同一层重新声明
  const siteSkin = document.documentElement.dataset.skin;

  const controls = (
    <>
      <Button
        size="sm"
        variant="ghost"
        iconOnly
        aria-label={muted ? '开启音效' : '静音'}
        aria-pressed={muted}
        title={muted ? '开启音效' : '静音'}
        onClick={() => setMuted(m => !m)}
      >
        <Icon name={muted ? 'sound-muted' : 'sound'} />
      </Button>
      <Popover
        trigger="click"
        placement="bottomRight"
        open={styleOpen}
        onOpenChange={setStyleOpen}
        fitViewport
        boundaryPadding={12}
        width="min(320px, calc(100vw - 24px))"
        content={
          <StickWardrobe progress={progress} weather={weather} onWeather={v => {
            setWeather(v);
            writeGameValue('neon:stick-weather', v ? 'on' : 'off');
          }} trail={trail} onTrail={chooseTrail} theme={themeId} skin={skinId} coins={totalCoins} onTheme={chooseTheme} onSkin={chooseSkin} />
        }
      >
        <Button size="sm" variant="ghost" iconOnly aria-label="场景与角色" aria-expanded={styleOpen} title="场景与角色">
          <Icon name="skin" />
        </Button>
      </Popover>
    </>
  );

  return (
    <>
      {/* 界面浮在天空上，深浅跟随场景而不是页面主题，否则浅色页面里的标题在夜空上看不清 */}
      <div data-skin={siteSkin} className={`${theme.hudInk === 'light' ? 'dark' : 'light'} ${embedded ? styles.embedded : 'app-screen'} ${styles.root}`}>
        {embedded ? (
          <div className={styles.embeddedControls}>{controls}</div>
        ) : (
          <TopBar
            className={styles.topBar}
            middle="星桥"
            backHref="/games?from=stick"
            backLabel="星游"
            primaryAction={
              <Button size="sm" variant="ghost" iconOnly aria-label="全站排行" title="排行" onClick={() => setBoardOpen(true)}>
                <Icon name="trophy" />
              </Button>
            }
            right={
              <div className={styles.topControls}>
                {controls}
                <ThemeToggle />
              </div>
            }
          />
        )}

        <main className={styles.stage} onPointerDown={onStagePointerDown} onPointerUp={onStagePointerUp} onPointerCancel={interrupt}>
          <canvas ref={canvasRef} className={styles.canvas} aria-label="星桥：按住搭桥，走桥时点击翻身" />

          <StickHud hud={hud} best={bestScore} summary={hud.phase === 'gameover' ? summary : null} />

          {hud.bridges === 0 && hud.phase === 'idle' && !hud.score ? (
            <div className={styles.raceEntry} onPointerDown={e => e.stopPropagation()}>
              <Button size="sm" onClick={onRace} icon={<Icon name="trophy" />}>好友竞速</Button>
            </div>
          ) : null}
          {note && !summary && !hint && !banner && hud.hazard === 'none' && !hud.teaching
            ? <div className={styles.journeyNote} role="status"><span className={styles.pill}>{note.label}</span></div> : null}
          {banner && hud.phase !== 'gameover' ? (
            <div key={banner.station} className={styles.banner} role="status">
              <span className={styles.bannerTitle}>第 {banner.station} 站</span>
              {themeId === 'journey' ? <span className={styles.bannerName}>{banner.name}</span> : null}
            </div>
          ) : null}

          {hint ? (
            <div className={styles.flipHint} role="status">
              <span className={styles.hintPill}>
                {hint.icon ? <Icon name={hint.icon} size="sm" /> : null}
                {hint.text}
              </span>
            </div>
          ) : null}

          {hud.phase === 'gameover' && summary ? (
            <StickResult
              progress={progress}
              earned={earned.current}
              trail={trail}
              onTrail={chooseTrail}
              onRace={onRace}
              hud={hud}
              summary={summary}
              skinId={skinId}
              onWear={skin => chooseSkin(skin.id)}
              onRestart={restartGame}
              onShareScore={onShareScore}
            />
          ) : null}
        </main>
      </div>
      {!embedded ? (
        <GameLeaderboardModal open={boardOpen} gameId="stick" onClose={() => setBoardOpen(false)} />
      ) : null}
    </>
  );
}
