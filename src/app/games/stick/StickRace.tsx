'use client';

import { useEffect, useRef, useState } from 'react';
import { stickAudio } from './audio';
import { Button } from '@/components/ui/button';
import { fetchChallenge } from '../client';
import { ShareGameModal } from '../components/ShareGameModal';
import { readGameValue, writeGameValue } from '../progress';
import type { EmbeddedGameProps } from '../types';
import { getHeroSkin, getStationTheme } from './themes';
import { hasTrail, journey, trails, type Trail } from './journey';
import { renderStickScene, StickFxLayer } from './renderer';
import { newRace, advance, raceInput, ended, centis, verifyRace, HZ, LIMIT, COURSE, type Replay } from './race';
import styles from './stick.module.css';

const saved = 'neon:stick-ten';
const seconds = (n: number) => (n / 100).toFixed(2) + ' 秒';
const difference = (n: number) => n ? (n < 0 ? '快 ' : '慢 ') + seconds(Math.abs(n)) : '平局';

function previous(): Replay | null {
  try { return verifyRace(JSON.parse(readGameValue(saved) || 'null')); } catch { return null; }
}

function highlight(splits: number[], rival: Replay) {
  const gaps = splits.map((time, i) => time - rival.splits[i]);
  const changes = gaps.map((gap, i) => gap - (gaps[i - 1] || 0));
  const best = Math.min(...changes);
  const value = best < 0 ? best : Math.max(...changes);
  return value ? '第 ' + (changes.indexOf(value) + 1) + ' 桥' + (value < 0 ? '追回 ' : '落后 ') + seconds(Math.abs(value)) : '每一桥都打平了';
}

type Target = { race: Replay; name: string; expires?: number };
type Props = EmbeddedGameProps & { onExit: () => void };

export function StickRace({ mode, paused, roomId, onExit, onStatusChange }: Props) {
  const [muted, setMuted] = useState(() => readGameValue('neon:stick-muted') === '1');
  useEffect(() => {
    stickAudio.setMuted(muted);
    writeGameValue('neon:stick-muted', muted ? '1' : '0');
  }, [muted]);
  const [params] = useState(() => new URLSearchParams(mode === 'embedded' ? '' : location.search));
  const room = params.get('room') || '';
  const message = params.get('challenge') || '';
  const [target, setTarget] = useState<Target | null>(() => {
    const race = !message && previous();
    return race ? { race, name: '上次的我' } : null;
  });
  const [loading, setLoading] = useState(!!message);
  const [error, setError] = useState('');
  const [session, setSession] = useState(0);
  const [share, setShare] = useState(false);
  const [skin] = useState(() => getHeroSkin(readGameValue('neon:stick-skin') || 'wanderer'));
  const [trail] = useState<Trail>(() => {
    const id = readGameValue('neon:stick-trail') as Trail;
    return hasTrail(id, journey()) ? id : 'none';
  });
  const [clock, setClock] = useState({ time: 0, count: 0, bridges: 0, penalty: 0, practice: false, energy: 0, gap: '' });
  const [done, setDone] = useState(false);
  const [finish, setFinish] = useState<Replay | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef((_key: number) => {});
  const pausedRef = useRef(paused);
  const running = session > 0 && !done;

  useEffect(() => {
    if (!message) return;
    const controller = new AbortController();
    fetchChallenge(room, message, controller.signal).then(data => {
      if (!verifyRace(data.race)) throw new Error('赛道版本已更新');
      setTarget(data);
    }).catch(e => {
      if (!controller.signal.aborted) setError(e.message || '挑战暂不可用');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [room, message]);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) input.current(-1);
  }, [paused]);
  useEffect(() => { onStatusChange?.(running ? '追影 · ' + clock.bridges + '/10' : '十桥追影'); }, [onStatusChange, running, clock.bridges]);

  useEffect(() => {
    const run = newRace();
    const ghost = newRace();
    const fx = new StickFxLayer();
    fx.setTheme(getStationTheme('aurora', 1));
    fx.weather = false;
    fx.footprint = trail;
    fx.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rival = target?.race;
    if (rival && session) fx.ghost = { state: ghost.state, skin: getHeroSkin(rival.skin), trail: rival.trail };

    let frame = 0;
    let last = performance.now();
    let start = last + 3000;
    let practice = false;
    let reported = -Infinity;
    const update = (now: number) => {
      const tick = Math.floor((now - start) * HZ / 1000);
      if (!session || tick < 0 || ended(run)) return;
      advance(run, tick, undefined, events => {
        fx.consumeEvents(events.filter(e => e.type !== 'score' && e.type !== 'bullseye'), fx.getScene());
        for (const e of events) {
          if (e.type === 'bullseye') stickAudio.bullseye(e.combo);
          if (e.type === 'stick-land') stickAudio.stickLand(e.landedOnPlatform);
          if (e.type === 'flip') stickAudio.flip(e.inverted);
          if (e.type === 'coin') stickAudio.coin();
          if (e.type === 'rescue') stickAudio.rescue();
          if (e.type === 'station') stickAudio.station();
        }
      });
      if (rival) advance(ghost, tick, rival.inputs);
    };
    const action = (key: number) => {
      const now = performance.now();
      if (!session || ended(run)) return;
      if (key === -1) practice = true;
      if (now < start || (pausedRef.current && key !== -1)) return;
      update(now);
      raceInput(run, key);
      if (run.inputs.length > 600) practice = true;
    };
    input.current = action;
    const interrupt = () => action(-1);
    const hide = () => { if (document.hidden) interrupt(); };
    const keyboard = (e: KeyboardEvent) => {
      if (!session || ended(run) || e.repeat || !['Enter','Space','ArrowUp'].includes(e.code)) return;
      if (e.type === 'keydown' && e.target instanceof HTMLElement && e.target.closest('button, input, [contenteditable=true]')) return;
      e.preventDefault();
      action(e.type === 'keydown' ? 1 : 0);
    };
    const loop = () => {
      const now = performance.now();
      const delta = now - last;
      last = now;
      if (pausedRef.current || document.hidden) {
        start += delta;
        frame = requestAnimationFrame(loop);
        return;
      }
      update(now);
      fx.step(delta / 1000);
      if (canvas.current) renderStickScene(canvas.current, run.state, skin, fx, delta / 1000);
      const finished = ended(run);
      if (session && (now - reported >= 45 || finished)) {
        reported = now;
        const bridges = run.state.bridges;
        const gap = rival && bridges ? difference(run.splits[bridges - 1] - rival.splits[bridges - 1]) : '';
        setClock({ time: centis(run), count: Math.max(0, Math.ceil((start - now) / 1000)), bridges,
          penalty: run.penalties * 3, practice, gap, energy: run.state.energy });
      }
      if (!finished) {
        frame = requestAnimationFrame(loop);
        return;
      }
      if (run.state.bridges === 10 && !practice) {
        const race = { inputs: run.inputs, course: COURSE, tick: run.tick, time: centis(run), splits: run.splits, skin: skin.id, trail };
        writeGameValue(saved, JSON.stringify(race));
        setFinish(race);
      }
      setDone(true);
    };
    frame = requestAnimationFrame(loop);
    window.addEventListener('blur', interrupt);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', keyboard);
    window.addEventListener('keyup', keyboard);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('blur', interrupt);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', keyboard);
      window.removeEventListener('keyup', keyboard);
    };
  }, [session, target, skin, trail]);

  async function start() {
    stickAudio.unlock();
    if (target?.expires && target.expires <= Date.now()) {
      setError('挑战已过期');
      setTarget(null);
      return;
    }
    if (target && message) {
      // Recheck a previously opened card before each attempt, including retries.
      setLoading(true);
      try {
        await fetchChallenge(room, message, AbortSignal.timeout(6000));
      } catch {
        setError('挑战暂不可用');
        setTarget(null);
        return;
      } finally {
        setLoading(false);
      }
    }
    if (finish && !message) setTarget({ race: finish, name: '上次的我' });
    setDone(false);
    setFinish(null);
    setClock({ time: 0, bridges: 0, penalty: 0, count: 3, practice: false, energy: 0, gap: '' });
    setSession(v => v + 1);
    canvas.current?.focus({ preventScroll: true });
  }
  return <div className={['dark', mode === 'embedded' ? styles.embedded : 'app-screen', styles.root].join(' ')}>
    <main className={styles.stage}>
      <canvas className={styles.canvas} ref={canvas} tabIndex={-1} aria-label="十桥追影，按住搭桥，点击翻身"
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          input.current(1);
        }}
        onPointerUp={e => { if (e.isPrimary) input.current(0); }}
        onPointerCancel={() => input.current(-1)} />
      <div className={styles.raceBar}>
        <Button size="sm" variant="ghost" onClick={onExit}>返回经典</Button>
        <span>十桥追影</span>
        {!running && <Button size="sm" variant="ghost" onClick={() => setMuted(!muted)}>{muted ? '开启音效' : '静音'}</Button>}
        {running && <span>{clock.practice ? '练习' : clock.energy === 8 ? '护盾' : '星光 ' + clock.energy + '/8'}</span>}
      </div>
      {running ? <div className={styles.raceClock}>
        <strong>{clock.count || seconds(clock.time)}</strong>
        <span>{clock.count ? '倒数结束再按住' : clock.bridges + '/10 桥　' + clock.gap}</span>
        {clock.penalty > 0 && <span>含救援 +{clock.penalty} 秒</span>}
      </div> : <section className={styles.racePanel} aria-live="polite">
        <strong>{done ? clock.bridges === 10 ? seconds(clock.time) : clock.time >= LIMIT / HZ * 100 ? '已超时' : '止步第 ' + (clock.bridges + 1) + ' 桥'
          : target ? '追赶' + target.name : '留下你的影子'}</strong>
        {target && <span>{getHeroSkin(target.race.skin).name} · {trails[target.race.trail]} · 目标 {seconds(target.race.time)}</span>}
        {error && <span role="alert">{error}，可自行试跑</span>}
        {done && clock.practice && <span>本次为练习，不保存或分享</span>}
        {done && !!clock.penalty && <span>含救援 +{clock.penalty} 秒</span>}
        {finish && target && <span>{clock.gap} · {highlight(finish.splits, target.race)}</span>}
        {!done && <span>同图十桥 · 限时 3 分钟，不累计星币与足迹<br />每次救援加 3 秒，切后台转练习</span>}
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="primary" loading={loading} onClick={start}>{done ? '再跑一次' : target ? '开始追影' : '开始试跑'}</Button>
          {finish && <Button onClick={() => setShare(true)}>{message ? '回挑战' : '挑战好友'}</Button>}
        </div>
      </section>}
    </main>
    {finish && <ShareGameModal open={share} payload={{kind: 'score', game: 'stick', score: 0, race: finish}}
      defaultRoomId={room || roomId} onClose={() => setShare(false)} />}
  </div>;
}
