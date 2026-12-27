'use client';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent
} from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { readGameValue, writeGameValue, syncProgress } from '../progress';
import type { EmbeddedGameProps } from '../types';
import { ShareGameModal } from '../components/ShareGameModal';
import { StickRace } from './StickRace';
import { StickBoard } from './StickBoard';
import { StickResult } from './StickResult';
import { StickWardrobe } from './StickWardrobe';
import { Dialog, I, Nav, Portrait, Tool } from './Controls';
import { DuelLobby, Comparison, Pair, Settings } from './Duel';
import { places, invitation, lastRoundKey, randomSeed, sequence, type ScoreCard, type Duel } from './challenge';
import { sceneReward, labels, lock, readOutfit, saveOutfit, selection, type Outfit } from './collection';
import { journey, recordJourney, trails } from './journey';
import { stickAudio } from './audio';
import {
  cancelGrowing,
  createInitialState,
  pressAction,
  releaseAction,
  stepGame,
  toggleInvert,
  WORLD,
  ENERGY_MAX,
  type GameState
} from './engine';
import { failureLabel, renderStickScene, StickFxLayer } from './renderer';
import { sameSnapshot, takeHudSnapshot } from './StickHud';
import { getHeroSkin, getStationTheme, HERO_SKINS } from './themes';
import styles from './bridge.module.css';
import layout from './stick.module.css';
const STORAGE_KEYS = {
  best: 'neon:stick-best',
  coins: 'neon:stick-coins',
  muted: 'neon:stick-muted',
  hazardSeen: 'neon:stick-hazard-seen',
  flipLearned: 'neon:stick-flip-learned',
  played: 'neon:stick-played'
} as const;

function readInt(key: string, fallback = 0) {
  const n = Number(readGameValue(key));
  return Number.isSafeInteger(n) && n >= 0 ? n : fallback;
}
function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}

type Session = { duel?: Duel; home: boolean; invite?: ScoreCard | null };
const titles = {
  closet: '装扮',
  pause: '暂停',
  settings: '设置',
  guide: '玩法',
  race: '好友挑战',
  invite: '好友挑战',
  rank: '排行榜',
  stats: '战绩'
};
type Panel = keyof typeof titles;
export function StickGame(props: EmbeddedGameProps = {}) {
  const [params] = useState(() => new URLSearchParams(props.mode === 'embedded' ? '' : location.search));
  const [legacy, setLegacy] = useState(() => params.has('challenge'));
  const [session, setSession] = useState<Session & { count: number }>(() => ({
    count: 0,
    home: true,
    invite: invitation(params.toString())
  }));
  const start = useCallback((s: Session) => setSession(prev => ({ ...s, count: prev.count + 1 })), []);
  if (legacy)
    return (
      <StickRace
        {...props}
        onExit={() => {
          history.replaceState(history.state, '', location.pathname);
          setLegacy(false);
        }}
      />
    );
  return <Classic key={session.count} {...props} session={session} start={start} />;
}
function Classic({
  session,
  start,
  mode = 'standalone',
  paused = false,
  onStatusChange,
  onShareScore
}: EmbeddedGameProps & { session: Session; start: (s: Session) => void }) {
  const router = useRouter();
  const { duel, invite } = session;
  const target = duel?.target,
    local = duel?.kind === 'local',
    guest = local && !!target,
    handover = local && !target;
  const [home, setHome] = useState(session.home);
  const [panel, open] = useState<Panel | null>(invite ? 'invite' : null);
  const [card, setCard] = useState<ScoreCard | null>(null);
  const [share, setShare] = useState<ScoreCard | null>(null);
  const [room, setRoom] = useState<ScoreCard | null>(null);
  const [totalCoins, setTotalCoins] = useState(() => readInt(STORAGE_KEYS.coins));
  const [bestScore, setBestScore] = useState(() => readInt(STORAGE_KEYS.best));
  const [progress, setProgress] = useState(journey);
  const [outfit, equip] = useState(() => readOutfit(totalCoins, progress));
  const [draft, setDraft] = useState(outfit);
  const [category, setCategory] = useState(0);
  const preview = panel === 'closet',
    look = preview ? draft : outfit;
  const [initial] = useState(() => {
    const seed = target?.seed ?? randomSeed(),
      rng = sequence(seed);
    return {
      seed,
      rng,
      state: createInitialState(rng, { explore: true, teachFlip: !readInt(STORAGE_KEYS.flipLearned) }),
      coins: totalCoins,
      progress
    };
  });
  const stateRef = useRef<GameState>(initial.state);
  const [hud, setHud] = useState(() => takeHudSnapshot(initial.state));
  const [fx] = useState(() => new StickFxLayer());
  const [muted, setMuted] = useState(() => !!readInt(STORAGE_KEYS.muted));
  const [weather, setWeather] = useState(() => readGameValue('neon:stick-weather') !== 'off');
  const [note, setNote] = useState<{ label: string } | null>(null);
  const [hazardLearned, setHazardLearned] = useState(() => !!readInt(STORAGE_KEYS.hazardSeen));
  const [demo, setDemo] = useState(() => !readInt(STORAGE_KEYS.played));
  const place = target?.place ?? look.place;
  const skinId = guest && duel?.other ? duel.other : look.skin;
  const theme = getStationTheme(place, hud.station);
  const skinRef = useRef(getHeroSkin(skinId));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<HTMLDivElement>(null);
  const pausedRef = useRef(paused),
    heldRef = useRef(!!panel),
    pointerActiveRef = useRef(false),
    lastFrameRef = useRef(0),
    resumeHoldRef = useRef(0),
    hazardPassedRef = useRef(false),
    gameoverAtRef = useRef(0);
  const coinsRef = useRef(totalCoins),
    bestRef = useRef(bestScore);
  const current = useRef({ skinId, place, column: look.column });
  const held = !!panel || !!room;
  useLayoutEffect(() => {
    current.current = { skinId, place, column: look.column };
    skinRef.current = getHeroSkin(skinId);
    fx.weather = weather;
    fx.footprint = look.trail;
    fx.column = look.column;
    fx.demo = demo;
    fx.friend = target ? { bridges: target.bridges, skin: getHeroSkin(target.skin) } : null;
    fx.walk = category === 1;
    fx.look = category >= 2;
    fx.setTheme(theme);
    const box = preview ? gameRef.current?.querySelector('dialog') : null;
    if (!box) {
      fx.closet = 0;
      return;
    }
    const measure = () => {
      fx.closet = Math.min(box.clientHeight, gameRef.current?.clientHeight ?? 0);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, [fx, look, skinId, place, theme, preview, category, weather, demo, target]);
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 1500);
    return () => clearTimeout(t);
  }, [note]);
  useEffect(() => {
    stickAudio.setMuted(muted);
    writeGameValue(STORAGE_KEYS.muted, muted ? '1' : '0');
  }, [muted]);
  useEffect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => {
      fx.reducedMotion = q.matches;
    };
    apply();
    q.addEventListener('change', apply);
    return () => q.removeEventListener('change', apply);
  }, [fx]);
  useEffect(() => {
    onStatusChange?.(hud.score ? hud.score + ' 分' : '');
  }, [hud.score, onStatusChange]);
  const syncHud = useCallback(() => {
    const next = takeHudSnapshot(stateRef.current);
    setHud(prev => (sameSnapshot(prev, next) ? prev : next));
  }, []);
  const actionKey = useRef('');
  const interrupt = useCallback(() => {
    actionKey.current = '';
    pointerActiveRef.current = false;
    lastFrameRef.current = 0;
    if (cancelGrowing(stateRef.current)) syncHud();
    stickAudio.stopGrow();
    resumeHoldRef.current = 0.35;
  }, [syncHud]);
  useLayoutEffect(() => {
    pausedRef.current = paused;
    heldRef.current = held;
    if (held || paused) interrupt();
  }, [paused, held, interrupt]);
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) {
        interrupt();
        if (!held && !home && !card) open('pause');
      }
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('blur', interrupt);
    return () => {
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('blur', interrupt);
    };
  }, [interrupt, home, held, card]);
  // Main animation loop
  useEffect(() => {
    let raf = 0;

    const addCoin = () => {
      if (guest) return;
      // 联网同步可能已经写入更大的累计值，取较大者再加，保证只增不减
      const before = Math.max(coinsRef.current, readInt(STORAGE_KEYS.coins, 0));
      const next = before + 1;
      coinsRef.current = next;
      writeGameValue(STORAGE_KEYS.coins, String(next));
      setTotalCoins(next);
      const unlocked = HERO_SKINS.find(skin => skin.unlockAt === next);
      if (unlocked) setNote({ label: '解锁 ' + unlocked.name });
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
      if (!running && fx.closet) state.time += dt;
      const events = running ? stepGame(state, dt, initial.rng) : [];
      fx.step(dt);

      if (state.phase === 'growing') {
        stickAudio.updateGrow(state.stick.length / WORLD.maxStickLength);
      } else if (state.phase === 'rescuing' && running) {
        fx.trail(state.hero.x, state.hero.y - 14, fx.getScene().coinFill);
      }

      if (events.length > 0) {
        fx.consumeEvents(events, fx.getScene());

        for (const ev of events) {
          if (!guest && (ev.type === 'bullseye' || ev.type === 'path')) {
            const { data, before, unlock, celebrate } = recordJourney(ev);
            setProgress(data);

            if (celebrate) fx.celebration = 1.25;
            if (ev.type === 'path' && ev.step === 3) fx.finish = 2;
            const meter = celebrate ? '★★★' : '★'.repeat(data.total % 3) + '☆'.repeat(3 - (data.total % 3));
            const newScene = sceneReward(before, data.total);
            if (newScene) setNote({ label: '解锁 ' + newScene.name + ' 与配套柱子' });
            else if (unlock) setNote({ label: '解锁足迹 · ' + trails[unlock] });
            else if (ev.type === 'bullseye') setNote({ label: (ev.combo === 2 ? '二连赠星　' : '') + meter });
            else if (ev.step === 0) setNote({ label: '星雨小径' });
            if (unlock || newScene) void syncProgress();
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
              if (!guest) writeGameValue(STORAGE_KEYS.flipLearned, '1');
              break;
            case 'climb':
              setNote({ label: '获救' });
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
              if (fx.demo) {
                setDemo(false);
                if (!guest) writeGameValue(STORAGE_KEYS.played, '1');
              }
              if (hazardPassedRef.current) {
                setHazardLearned(true);
                if (!guest) writeGameValue(STORAGE_KEYS.hazardSeen, '1');
              }
              break;
            case 'station':
              stickAudio.station();
              setNote({
                label: '第 ' + ev.station + ' 站　' + getStationTheme(current.current.place, ev.station).name
              });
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
              const { place, skinId, column } = current.current;
              const result: ScoreCard = {
                seed: initial.seed,
                place,
                skin: skinId,
                column,
                score: ev.score,
                bridges: ev.bridges,
                perfect: state.perfectCount,
                coins: ev.runCoins,
                record: ev.score > previousBest && !guest
              };
              setCard(result);
              if (guest) break;
              writeGameValue(lastRoundKey, JSON.stringify(result));
              bestRef.current = Math.max(previousBest, ev.score);
              setBestScore(bestRef.current);
              writeGameValue(STORAGE_KEYS.best, String(bestRef.current));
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
  }, [fx, syncHud, initial, guest]);

  const again = useCallback(() => {
    if (handover && card) {
      start({ home: false, duel: { ...duel!, target: card } });
      return;
    }
    start({ home: false, duel: local ? { kind: 'local', other: duel?.other } : duel });
  }, [start, handover, local, card, duel]);
  const press = useCallback(() => {
    if (pausedRef.current || heldRef.current) return;
    if (stateRef.current.phase === 'gameover') {
      if (!handover && performance.now() - gameoverAtRef.current > 500) again();
      return;
    }
    stickAudio.unlock();
    setHome(false);
    if (pressAction(stateRef.current)) syncHud();
  }, [again, handover, syncHud]);
  const release = useCallback(() => {
    if (pausedRef.current || heldRef.current) return;
    const state = stateRef.current;
    if (releaseAction(state)) syncHud();
    if (session.home && state.phase === 'idle' && !state.bridges && !state.score) setHome(true);
  }, [syncHud, session.home]);
  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary || e.button !== 0 || held || paused || actionKey.current) return;
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointerActiveRef.current = true;
    press();
  };
  useEffect(() => {
    function keyDown(e: KeyboardEvent) {
      if (pausedRef.current || heldRef.current || e.repeat) return;
      if (e.code === 'Escape' && !card) {
        open(home ? 'settings' : 'pause');
        return;
      }
      if (
        e.target instanceof Element &&
        e.target.closest('button,a,input,textarea,[contenteditable="true"],[role="dialog"],dialog')
      )
        return;
      if (['Space', 'Enter', 'ArrowUp'].includes(e.code) && !actionKey.current && !pointerActiveRef.current) {
        e.preventDefault();
        actionKey.current = e.code;
        press();
      }
      if (e.code === 'ArrowDown' && toggleInvert(stateRef.current)) syncHud();
    }
    function keyUp(e: KeyboardEvent) {
      if (actionKey.current === e.code) {
        actionKey.current = '';
        release();
      }
    }
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    return () => {
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
    };
  }, [release, press, syncHud, home, card]);
  const close = () => {
    if (panel === 'invite') history.replaceState(history.state, '', location.pathname);
    open(null);
    canvasRef.current?.focus({ preventScroll: true });
  };
  const wear = (o: Outfit) => {
    if (selection(o).some((i, tab) => lock(tab, i, totalCoins, progress))) return;
    saveOutfit(o);
    equip(o);
    close();
  };
  const showCard = (d: ScoreCard) => {
    setShare(d);
    open('stats');
  };
  const goHome = () => start({ home: true });
  const toggle = (key: 'audio' | 'weather') => {
    if (key === 'audio') {
      stickAudio.unlock();
      setMuted(!muted);
    } else {
      writeGameValue('neon:stick-weather', weather ? 'off' : 'on');
      setWeather(!weather);
    }
  };
  const settings = <Settings settings={{ audio: !muted, weather }} toggle={toggle} />;
  const hint =
    !hazardLearned && hud.hazard !== 'none'
      ? hud.hazard === 'passed'
        ? '翻回'
        : hud.inverted
          ? ''
          : hud.phase === 'walking'
            ? '轻点翻身'
            : '翻身躲避'
      : '';
  const tone = theme.hudInk === 'light' ? 'dark' : 'light';
  const skin = document.documentElement.dataset.skin;
  const slots = selection(draft);
  const unlocked =
    card && !guest
      ? labels
          .slice(0, 3)
          .flatMap((items, tab) =>
            items.filter((_, i) => lock(tab, i, initial.coins, initial.progress) && !lock(tab, i, totalCoins, progress))
          )
      : [];
  return (
    <div ref={gameRef} className={styles.game + ' ' + (mode === 'embedded' ? layout.embedded : 'app-screen')}>
      <canvas
        ref={canvasRef}
        tabIndex={-1}
        className={styles.sky}
        aria-label="星桥，按住搭桥，松手落下，过桥时轻点翻身"
        onPointerDown={down}
        onPointerUp={e => {
          if (e.isPrimary && pointerActiveRef.current) {
            pointerActiveRef.current = false;
            release();
          }
        }}
        onPointerCancel={interrupt}
        onContextMenu={e => e.preventDefault()}
      />
      {preview ? (
        <div data-skin={skin} className={styles.caption + ' ' + tone}>
          <h2>{labels[category][slots[category]]}</h2>
          {category === 0 && <span>✦　{totalCoins}</span>}
        </div>
      ) : (
        <div data-skin={skin} className={styles.layer + ' ' + tone} inert={held}>
          <div className={styles.corners}>
            {home ? (
              mode === 'embedded' ? (
                <span />
              ) : (
                <Tool icon="back" name="返回星游" go={() => router.push('/games?from=stick')} />
              )
            ) : card ? (
              <Tool icon="home" name="回首页" go={goHome} />
            ) : (
              <div
                className={styles.energy}
                aria-label={hud.shield ? '护盾已就绪' : '护盾 ' + hud.energy + '/' + ENERGY_MAX}
              >
                <I id="shield" size={18} />
                {Array.from({ length: ENERGY_MAX }, (_, i) => (
                  <b key={i} className={i < hud.energy || hud.shield ? styles.lit : ''} />
                ))}
              </div>
            )}
            {home ? (
              panel !== 'settings' && <Tool icon="gear" name="设置" go={() => open('settings')} />
            ) : card ? (
              <Tool icon="trophy" name="排行" go={() => open('rank')} />
            ) : (
              <Tool icon="pause" name="暂停游戏" go={() => open('pause')} />
            )}
          </div>
          {home ? (
            <div className={styles.brand + ' ' + styles.enter}>
              <div className={styles.mark}>✦</div>
              <h1>星桥</h1>
              {bestScore > 0 && (
                <div className={styles.best}>
                  <I id="trophy" size={16} />
                  最佳　{bestScore}
                </div>
              )}
            </div>
          ) : card ? (
            target ? (
              <Comparison local={!!local} target={target} skin={skinId} score={card.score} />
            ) : (
              <div className={styles.result + ' ' + styles.enter} aria-live="polite">
                <strong>{card.score}</strong>
                <span>{handover ? '玩家一 · 交给玩家二' : card.record ? '✦　新纪录　✦' : '最佳　' + bestScore}</span>
                {!!unlocked.length && <div className={styles.gift + ' dark'}>解锁 {unlocked.join('、')}</div>}
              </div>
            )
          ) : (
            <div className={styles.hud}>
              <strong key={hud.score} className={styles.pop}>
                {hud.score}
              </strong>
              {!hud.teaching && (hint || note) ? (
                <div className={styles.note} role="status">
                  {hint || note?.label}
                </div>
              ) : target ? (
                <div className={styles['rival-line']}>
                  <Portrait id={target.skin} />
                  {local ? '玩家一' : '好友'} {target.score}
                  {hud.score > target.score ? '　已超越' : ''}
                </div>
              ) : local ? (
                <div>玩家一</div>
              ) : null}
            </div>
          )}
          {hud.failure && card && <span className="sr-only">{failureLabel(hud.failure.cause, hud.failure.miss)}</span>}
          {demo && !card && hud.phase === 'idle' && !hud.bridges && (
            <div
              className={styles.tip + ' dark ' + ((look.column || places.indexOf(place)) > 1 ? styles.contrast : '')}
            >
              <I id="hand" size={19} />
              按住搭桥，松手落下
            </div>
          )}
          {(home || card) && (
            <div className={styles.dock + ' dark ' + styles.enter}>
              {home ? (
                <>
                  <Nav
                    icon="shirt"
                    name="装扮"
                    go={() => {
                      setCategory(0);
                      setDraft(outfit);
                      open('closet');
                    }}
                  />
                  <Nav icon="race" name="好友挑战" go={() => open('race')} />
                  <Nav icon="trophy" name="排行" go={() => open('rank')} />
                </>
              ) : (
                card &&
                (handover ? (
                  <Button size="lg" variant="primary" onClick={again}>
                    玩家二接棒
                  </Button>
                ) : duel ? (
                  <>
                    <Button variant="ghost" size="lg" onClick={again}>
                      {local ? '再比一场' : '再来一局'}
                    </Button>
                    <Button
                      size="lg"
                      variant="primary"
                      onClick={() => showCard(local && target && target.score > card.score ? target : card)}
                    >
                      {local ? '分享战绩' : target ? '回敬好友' : '发起挑战'}
                    </Button>
                  </>
                ) : (
                  <>
                    <Nav icon="stats" name="战绩" go={() => showCard(card)} />
                    <Button variant="primary" icon={<I id="retry" size={19} />} size="lg" onClick={again}>
                      再来一局
                    </Button>
                    <Nav icon="race" name="挑战" go={() => open('race')} />
                  </>
                ))
              )}
            </div>
          )}
        </div>
      )}
      {panel && (
        <Dialog key={panel} name={panel} title={titles[panel]} close={close}>
          {panel === 'closet' && (
            <StickWardrobe
              saved={outfit}
              draft={draft}
              category={category}
              coins={totalCoins}
              progress={progress}
              onTab={setCategory}
              onDraft={setDraft}
              close={close}
              wear={() => wear(draft)}
            />
          )}
          {panel === 'settings' && (
            <>
              {settings}
              <Nav icon="hand" name="玩法" go={() => open('guide')} />
            </>
          )}
          {panel === 'guide' && (
            <div className={styles.list}>
              {[
                ['搭桥', '按住蓄力，松手放下'],
                ['翻身', '过桥时轻点，再点翻回'],
                ['红心', '命中得分并点亮星星'],
                ['护盾', '集满八格，自动救援'],
                ['装扮', '累计星币和星星解锁']
              ].map(([title, text]) => (
                <div key={title}>
                  <strong>{title}</strong>
                  {text}
                </div>
              ))}
            </div>
          )}
          {panel === 'rank' && <StickBoard skin={outfit.skin} />}
          {panel === 'pause' && (
            <>
              <p>
                第 {hud.station} 站　{hud.bridges % 10} / 10 桥
              </p>
              {settings}
              <footer>
                <Button variant="ghost" onClick={goHome}>
                  回首页
                </Button>
                <Button variant="primary" onClick={close}>
                  继续游戏
                </Button>
              </footer>
            </>
          )}
          {panel === 'race' && (
            <DuelLobby
              skin={outfit.skin}
              coins={totalCoins}
              start={d => start({ home: false, duel: d })}
              share={showCard}
            />
          )}
          {panel === 'invite' && invite && (
            <>
              <Pair a={invite.skin} b={outfit.skin} left={'好友　' + invite.score + ' 分'} right="你" />
              <p>
                过桥 {invite.bridges}　·　完美 {invite.perfect}
              </p>
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  close();
                  start({ home: false, duel: { kind: 'reply', target: invite } });
                }}
              >
                接受挑战
              </Button>
            </>
          )}
          {panel === 'stats' && share && (
            <StickResult
              d={share}
              room={() => {
                close();
                if (onShareScore) onShareScore({ game: 'stick', kind: 'score', score: share.score });
                else setRoom(share);
              }}
            />
          )}
        </Dialog>
      )}
      {room && (
        <ShareGameModal
          open
          payload={{ kind: 'score', game: 'stick', score: room.score }}
          onClose={() => setRoom(null)}
        />
      )}
    </div>
  );
}
