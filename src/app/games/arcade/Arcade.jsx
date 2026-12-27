import { useState, useRef, useEffect, useCallback } from 'react';
import { useTheme } from 'next-themes';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import './arcade.css';
import { directions } from './base.js';
import { Interface, Tool } from './surface';
import { Dialog, Room, Ranks, Share } from './social';
import { alias, get, save, uid, api } from './network';
const games = [
  [
    'city',
    '吞噬都市',
    ['经典 · 120 秒', '淘金 · 60 秒'],
    [
      ['drag', '拖动或用方向键移动，连吞加分。'],
      ['thunderbolt', '点闪电或按空格冲刺，扩大吸力。'],
      ['clock-circle', '最后 10 秒进入疯狂模式，大黑洞能吞掉小黑洞。']
    ]
  ],
  [
    'ink',
    '领地战争',
    ['经典圈地', '极速对决'],
    [
      ['drag', '滑动或用方向键转弯，回到领地完成占领。'],
      ['star', '圈住宝石扩大领地，截断对手尾迹。'],
      ['team', '好友局被截断后会重生。']
    ]
  ],
  [
    'merge',
    '合成乐园',
    ['水果', '星球', '萌宠'],
    [
      ['drag', '轻点居中投放，左右滑动调整落点，松手投放。'],
      ['swap', '交换下一颗，或摇晃场地解围。'],
      ['star', '相同元素碰撞合成，连击最高 4 倍得分。']
    ]
  ],
  [
    'road',
    '穿越小镇',
    ['春野', '金秋', '雪国'],
    [
      ['drag', '点按前跳，长按连跳，滑动转向。'],
      ['safety-certificate', '避开车辆，搭木筏过河。集齐 5 枚金币获得护盾。'],
      ['team', '好友局限时 60 秒，比一比谁跑得远。']
    ]
  ]
];
let sound,
  muted = get('silent') === '1';
function tone(freq = 440, d = 0.08) {
  if (muted || !window.AudioContext) return;
  try {
    sound ??= new AudioContext();
    if (sound.state === 'suspended') sound.resume();
    let o = sound.createOscillator(),
      g = sound.createGain(),
      t = sound.currentTime;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 1.45, t + d);
    g.gain.setValueAtTime(0.042, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g);
    g.connect(sound.destination);
    o.start();
    o.stop(t + d);
  } catch {}
}
function bestRecord(key) {
  try {
    return JSON.parse(get('top-' + key)) || {};
  } catch {
    return {};
  }
}
function Game({ stage, make, data, variant, select, opening, net, enter, leave, settings }) {
  const [id, title, , help] = data,
    canvas = useRef(null),
    webgl = useRef(null),
    control = useRef(null);
  const router = useRouter();
  const [error, setError] = useState(false);
  const scoreKey =
    (id === 'merge' ? (variant === 1 ? id : id + '-theme-' + variant) : variant ? id + '-' + variant : id) +
    (net ? '-duel' : '');
  const [mode, setMode] = useState(net ? 'count' : 'ready'),
    [stats, setStats] = useState([]),
    [best, setBest] = useState(+get(scoreKey) || 0),
    [reason, setReason] = useState('');
  const [modal, show] = useState(opening.join || opening.room ? 'room' : null),
    [remaining, count] = useState(3);
  const [table, setTable] = useState(),
    [onlineError, warn] = useState(false),
    [challenge, target] = useState();
  const [record, setRecord] = useState(),
    [pending, loading] = useState(false);
  const image = useRef(null),
    round = useRef(null);
  useEffect(() => {
    let alive = true;
    target(
      !opening.beat && +opening.v === variant && Number.isFinite(+opening.goal) && +opening.goal >= 0 && +opening.goal <= 1e8
        ? { score: +opening.goal }
        : null
    );
    if (opening.beat && +opening.v === variant)
      api('challenge', { receipt: opening.beat })
        .then((r) => {
          if (alive && r.game === id && r.variant === variant) target(r);
        })
        .catch(() => {});
    return () => {
      alive = false;
    };
  }, [opening, variant, id]);
  const report = useCallback(async (result) => {
    loading(true);
    try {
      let r = await api('record', result);
      if (round.current === result) {
        const entry = { ...result, person: alias(r.uid) };
        setRecord(entry);
        if (!net && id === 'merge' && result.score >= Number(get(scoreKey) || 0))
          save('top-' + scoreKey, JSON.stringify(entry));
      }
    } catch {
      if (round.current === result) setRecord({ ...result, failed: true });
    } finally {
      if (round.current === result) loading(false);
    }
  }, [net, id, scoreKey]);
  useEffect(() => {
    const el = canvas.current,
      c = el.getContext('2d'),
      E = {
        c,
        variant,
        net,
        dt: 0,
        t: 0,
        w: 0,
        h: 0,
        keys: new Set(),
        tone,
        mode: net ? 'count' : 'ready',
        end(msg) {
          if (E.mode !== 'run') return;
          setReason(msg);
          change('end');
          tone(115, 0.35);
          ended = true;
        }
      };
    let game,
      frame,
      drawn = -200,
      prev = performance.now(),
      last = '',
      high = +get(scoreKey) || 0,
      active = null,
      ended = false,
      alive = true,
      steps = 0,
      bank = 0;
    function fit() {
      const r = el.getBoundingClientRect(),
        d = Math.min(devicePixelRatio, 2);
      E.w = r.width;
      E.h = r.height;
      el.width = Math.round(E.w * d);
      el.height = Math.round(E.h * d);
      c.setTransform(d, 0, 0, d, 0, 0);
    }
    function change(m) {
      prev = performance.now();
      E.mode = m;
      setMode(m);
      E.keys.clear();
      game?.cancel?.();
      active = null;
    }
    function go(reset = false) {
      if (net) return;
      if (reset || E.mode === 'end') {
        E.t = 0;
        bank = 0;
        game = make(E);
        round.current = null;
        setRecord(null);
        loading(false);
      }
      change('run');
      tone(430);
      el.focus({ preventScroll: true });
    }
    function pause() {
      if (net) return;
      if (E.mode === 'run') change('pause');
      else if (E.mode === 'pause') go();
    }
    control.current = {
      go,
      pause,
      back() {
        E.t = 0;
        bank = 0;
        game = make(E);
        change('ready');
      },
      action: (n) => {
        game.action?.(n);
        el.focus();
      }
    };
    function key(e) {
      if (
        document.querySelector('dialog[open],[role=dialog]') ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        e.target.closest('input, textarea, [contenteditable=true]')
      )
        return;
      let k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (e.target.closest('button') && (k === ' ' || k === 'Enter')) return;
      if (!(directions[k] || [' ', 'Enter', 'Escape', 'p', 'z', 'x'].includes(k))) return;
      e.preventDefault();
      if (k === 'Escape' || k === 'p') {
        if (!e.repeat) {
          if (net) show('quit');
          else pause();
        }
        return;
      }
      if (E.mode !== 'run') {
        if (!net && !e.repeat && (directions[k] || k === ' ' || k === 'Enter')) go();
        else return;
      }
      E.keys.add(k);
      game.key?.(k, e.repeat);
    }
    function up(e) {
      E.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    }
    function pointer(e) {
      const r = el.getBoundingClientRect(),
        p = { x: e.clientX - r.left, y: e.clientY - r.top, touch: e.pointerType === 'touch' };
      if (e.type === 'pointerdown') {
        if (active !== null || e.button !== 0) return;
        if (E.mode === 'ready') go();
        if (E.mode !== 'run') return;
        active = e.pointerId;
        el.setPointerCapture(active);
        el.focus({ preventScroll: true });
        game.down?.(p);
      } else if (e.type === 'pointermove' && E.mode === 'run' && (active === e.pointerId || active === null))
        game.move?.(p, active !== null);
      else if (active === e.pointerId) {
        active = null;
        if (e.type === 'pointerup') game.up?.(p);
        else game.cancel?.();
      }
    }
    function blur() {
      E.keys.clear();
      game.cancel?.();
      active = null;
      if (E.mode === 'run' && !net) pause();
    }
    function finish() {
      ended = false;
      let shot = document.createElement('canvas');
      let k = Math.min(1, 1400 / Math.max(el.width, el.height));
      shot.width = Math.round(el.width * k);
      shot.height = Math.round(el.height * k);
      const ctx = shot.getContext('2d');
      if (webgl.current) ctx.drawImage(webgl.current, 0, 0, shot.width, shot.height);
      ctx.drawImage(el, 0, 0, shot.width, shot.height);
      image.current = shot;
      let own = parseFloat(game.stats()[0][1]) || 0;
      const complete = (score) => {
        const result = { game: id, variant, score, receipt: uid(), online: +!!net, code: net?.code, ticket: net?.ticket };
        round.current = result;
        report(result);
      };
      if (net)
        net.finish(own).then((rows) => {
          if (!alive) return;
          const s = rows[net.self].score ?? own;
          setTable(rows.sort((a, b) => (b.score ?? -1) - (a.score ?? -1)));
          complete(s);
        });
      else complete(own);
    }
    function tick(t) {
      if (!alive) return;
      if (E.mode !== 'run' && !ended && t - drawn < (E.mode === 'ready' || E.mode === 'count' ? 32 : 200)) {
        frame = requestAnimationFrame(tick);
        return;
      }
      drawn = t;
      let dt = Math.min(0.09, Math.max(0, (t - prev) / 1000));
      prev = t;
      E.dt = dt;
      if (E.mode === 'count') {
        let ms = net.now();
        count(Math.max(0, Math.ceil(-ms / 1000)));
        if (ms >= 0) {
          change('run');
          tone(570);
          el.focus({ preventScroll: true });
        }
      }
      if (E.mode === 'run') {
        bank += dt;
        const n = net ? Math.min(90, Math.floor(net.now() * 0.06) - steps) : Math.floor(bank * 60);
        for (let i = 0; i < n && E.mode === 'run'; i++) {
          steps++;
          E.t += 1 / 60;
          game.step(1 / 60);
        }
        if (!net) bank -= n / 60;
      }
      c.clearRect(0, 0, E.w, E.h);
      c.save();
      game.draw(E.mode === 'ready' ? t / 1000 : E.t);
      c.restore();
      let a = game.stats(),
        s = JSON.stringify(a);
      if (s !== last) {
        last = s;
        setStats(a);
        let n = parseFloat(a[0][1]);
        if (['run', 'end'].includes(E.mode) && n > high) {
          high = n;
          save(scoreKey, n);
          setBest(n);
        }
      }
      if (ended) finish();
      if (E.mode === 'ready' && id === 'merge' && !image.current) {
        const tmp = document.createElement('canvas');
        tmp.width = el.width;
        tmp.height = el.height;
        tmp.getContext('2d').drawImage(el, 0, 0);
        image.current = tmp;
      }
      frame = requestAnimationFrame(tick);
    }
    image.current = null;
    fit();
    setBest(high);
    if (webgl.current) {
      try {
        E.view = stage(E, webgl.current);
      } catch (err) {
        console.error(err);
        setError(true);
        return;
      }
    }
    game = make(E);
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const ev = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'];
    ev.forEach((n) => el.addEventListener(n, pointer));
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    net?.start(game, warn);
    tick(prev);
    return () => {
      alive = false;
      net?.stop();
      E.view?.dispose();
      ro.disconnect();
      cancelAnimationFrame(frame);
      ev.forEach((n) => el.removeEventListener(n, pointer));
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, [id, variant, net, make, stage, scoreKey, report]);
  const close = () => show(null);
  return (
    <main className="neon-arcade" data-game={id} data-mode={mode}>
      {id !== 'merge' && <canvas ref={webgl} className="world" aria-hidden="true" />}
      <canvas className="screen" ref={canvas} tabIndex={0} aria-label={title + '。' + help[0][1]} />
      {error ? (
        <Dialog title="3D 场景加载失败" close={() => location.reload()}>
          <p>请在支持 WebGL 2 的浏览器中打开。</p>
          <Button onClick={() => location.reload()}>重试</Button>
        </Dialog>
      ) : (
        <Interface
          {...{
            control,
            data,
            stats,
            mode,
            reason,
            best,
            variant,
            select,
            show,
            net,
            leave,
            challenge,
            pending,
            table,
            onlineError,
            remaining
          }}
        />
      )}
      {mode === 'ready' && (
        <div className="leftMenu">
          <Button
            variant="ghost"
            aria-label="返回星游"
            icon={<Icon name="apps" />}
            onClick={() => router.push('/games?from=' + id)}
          >
            星游
          </Button>
        </div>
      )}
      {mode === 'ready' && (
        <div className="rightMenu">
          <Tool name="info-circle" label="玩法" act={() => show('info')} />
          {settings}
        </div>
      )}
      {modal === 'info' && (
        <Dialog title={title} close={close} badge="pad">
          <div className="stack">
            {help.map(([i, h]) => (
              <div key={i} className="how">
                <Icon name={i} tone="primary" size={24} />
                {h}
              </div>
            ))}
            <Button onClick={close} variant="primary">
              知道了
            </Button>
          </div>
        </Dialog>
      )}
      {modal === 'room' && <Room {...{ data, variant, close, enter }} code={opening.join} />}
      {modal === 'ranks' && <Ranks {...{ data, variant, close }} online={!!net} />}
      {modal === 'invite' && (
        <Share
          data={data}
          variant={variant}
          close={close}
          img={image.current}
          score={best}
          person="合成高手"
          {...bestRecord(scoreKey)}
        />
      )}
      {modal === 'share' &&
        (record?.failed ? (
          <Dialog title="战绩未同步" close={close}>
            <Button loading={pending} onClick={() => report(round.current)}>
              重试
            </Button>
          </Dialog>
        ) : (
          record && <Share {...{ data, variant, close, ...record }} img={image.current} />
        ))}
      {modal === 'quit' && (
        <Dialog title="退出本局？" close={close}>
          <div className="stack">
            <p>其他玩家将继续比赛。</p>
            <div className="row equal">
              <Button onClick={() => leave()}>退出</Button>
              <Button variant="primary" onClick={close}>
                继续比赛
              </Button>
            </div>
          </div>
        </Dialog>
      )}
    </main>
  );
}

export default function Arcade({ id, stage, make }) {
  const data = games.find((g) => g[0] === id);
  const search = useSearchParams();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === 'dark';
  const [silent, silence] = useState(muted),
    [full, expand] = useState(false);
  const [page, set] = useState(() => ({ opening: Object.fromEntries(search) }));
  const { opening, net } = page;
  const [choice, setChoice] = useState(() => +get(id + '-variant') || 0);
  const selected = opening.v == null ? choice : Number(opening.v);
  const variant = Number.isInteger(selected) && data[2][selected] ? selected : 0;
  useEffect(() => {
    const fs = () => expand(!!document.fullscreenElement);
    fs();
    document.addEventListener('fullscreenchange', fs);
    return () => document.removeEventListener('fullscreenchange', fs);
  }, []);
  function setVariant(j) {
    save(id + '-variant', j);
    setChoice(j);
  }
  function reset(next = {}) {
    window.history.replaceState(window.history.state, '', '/games/' + id);
    set({ opening: {}, ...next });
  }
  function choose(j) {
    setVariant(j);
    tone(410 + j * 78);
    reset();
  }
  function enter(room, session) {
    setVariant(room.variant);
    reset({ net: session });
  }
  function leave(replay) {
    reset({ opening: replay === true ? { room: 1 } : {} });
  }
  const settings = (
    <>
      <Tool
        name={silent ? 'sound-muted' : 'sound'}
        label={silent ? '开启音效' : '关闭音效'}
        act={() => {
          muted = !muted;
          silence(muted);
          save('silent', muted ? '1' : '0');
          tone();
        }}
      />
      <Tool
        name={dark ? 'sun' : 'moon'}
        label={dark ? '浅色模式' : '深色模式'}
        act={() => setTheme(dark ? 'light' : 'dark')}
      />
      {document.fullscreenEnabled && (
        <Tool
          name={full ? 'fullscreen-exit' : 'fullscreen'}
          label={full ? '退出全屏' : '全屏'}
          act={() => {
            (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(
              () => {}
            );
          }}
        />
      )}
    </>
  );
  return (
    <Game
      key={net?.code || 'solo'}
      {...{ data, stage, make, variant, settings, opening, enter, leave, net }}
      select={choose}
    />
  );
}
