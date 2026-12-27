import { useEffect, useRef, useState, useEffectEvent } from 'react';
import Image from 'next/image';
import QRCode from 'qrcode';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { alias, api, link, scoreText, uid, createSession } from './network';
import { Mark } from './branding';
import { Badge } from './sprites';
const ico = (name) => <Icon name={name} size={18} />;
export function Dialog({ title, close, children, wide = false, badge }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          let r = ref.current.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
        }
      }}
    >
      <div className="dhead">
        <div className="row">
          {badge && <Badge type={badge} />}
          <h2>{title}</h2>
        </div>
        <Button aria-label="关闭" variant="ghost" onClick={close} icon={ico('close')} />
      </div>
      {children}
    </dialog>
  );
}
async function copy(url) {
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    let el = document.createElement('textarea');
    el.value = url;
    let root = document.querySelector('dialog[open]') || document.body;
    root.appendChild(el);
    el.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    el.remove();
    return ok;
  }
}
function ShareBar({ url, file, title }) {
  const [message, setMessage] = useState('');
  const native = async () => {
    try {
      let payload = { url, title };
      if (file) {
        const pic = new File([file], 'Neon.png', { type: 'image/png' });
        if (navigator.canShare?.({ files: [pic] })) payload = { files: [pic], title };
      }
      await navigator.share(payload);
    } catch (e) {
      if (e.name !== 'AbortError') setMessage('请复制链接或下载图片');
    }
  };
  return (
    <>
      <div className="row equal">
        <Button icon={ico('link')} onClick={async () => setMessage((await copy(url)) ? '链接已复制' : url)}>
          复制链接
        </Button>
        {file && (
          <Button
            icon={ico('download')}
            onClick={() => {
              let a = document.createElement('a');
              a.href = URL.createObjectURL(file);
              a.download = title + '.png';
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 2000);
            }}
          >
            存图
          </Button>
        )}
        {typeof navigator.share === 'function' && (
          <Button variant="primary" onClick={native} icon={ico('share')}>
            分享
          </Button>
        )}
      </div>
      {message && (
        <small className="notice" role="status">
          {message}
        </small>
      )}
    </>
  );
}
function RoomQR({ url }) {
  const [src, set] = useState();
  useEffect(() => {
    QRCode.toDataURL(url, { width: 320, margin: 4, errorCorrectionLevel: 'M' }).then(set);
  }, [url]);
  return src ? <Image unoptimized width={320} height={320} className="qr" src={src} alt="扫码加入房间" /> : <Icon spin name="loading" />;
}
export function Room({ data, variant, code, close, enter }) {
  const [id, name, options] = data;
  const [room, setRoom] = useState(null),
    [typed, type] = useState(code || ''),
    [busy, setBusy] = useState(''),
    [error, err] = useState('');
  const [ticket] = useState(uid),
    ended = useRef(false);
  function update(r) {
    if (ended.current) return;
    if (r.start) {
      ended.current = true;
      enter(r, createSession(r, ticket));
      return;
    }
    setRoom(r);
  }
  async function perform(op) {
    if (busy) return;
    setBusy(op);
    err('');
    try {
      let r = await api(op, { game: id, variant, code: room?.code || typed, ticket });
      update(r);
    } catch (e) {
      err(e.message);
    } finally {
      setBusy('');
    }
  }
  const onPoll = useEffectEvent(update);
  useEffect(() => {
    if (!room?.code) return;
    let gone = false,
      t;
    async function poll() {
      try {
        const r = await api('sync', { ticket, code: room.code, ping: true }, 4500);
        if (!gone) {
          onPoll(r);
          err('');
        }
      } catch (e) {
        if (!gone) err(e.message);
      }
      if (!gone) t = setTimeout(poll, 970);
    }
    t = setTimeout(poll, 700);
    return () => {
      gone = true;
      clearTimeout(t);
      if (!ended.current) api('leave', { code: room.code, ticket }).catch(() => {});
    };
  }, [room?.code, ticket]);
  let url = room ? link(room.game, { join: room.code, v: room.variant }) : '';
  let guests = room?.players.filter((p) => p.owner || p.seen > room.now - 18000) || [];
  return (
    <Dialog title={room ? '房间 ' + room.code : name + ' · 好友局'} badge="room" close={close}>
      {!room ? (
        <div className="stack">
          <div className="team">
            {[0, 1, 2, 3].map((i) => (
              <div key={i}>
                <Mark id={['city', 'ink', 'road', 'merge'][i]} />
              </div>
            ))}
          </div>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              perform('join');
            }}
          >
            <input
              maxLength={7}
              placeholder="7 位房间码"
              aria-label="房间码"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck="false"
              value={typed}
              onChange={(e) => type(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ''))}
            />
            <Button
              type="submit"
              variant={typed ? 'primary' : 'outline'}
              disabled={!!busy || typed.length !== 7}
              loading={busy === 'join'}
            >
              加入房间
            </Button>
          </form>
          <Button
            size="lg"
            variant={typed ? 'outline' : 'primary'}
            disabled={!!busy}
            loading={busy === 'host'}
            onClick={() => perform('host')}
            icon={ico('plus')}
          >
            创建房间 · {options[variant]}
          </Button>
        </div>
      ) : (
        <div className="stack">
          <div className="party">
            <RoomQR url={url} />
            <div>
              <b>{guests.length} / 4</b>
              {guests.map((p) => (
                <div key={p.id} className="player">
                  <Mark id={['city', 'ink', 'road', 'merge'][room.players.indexOf(p)]} />
                  {alias(p.id)}
                  {p.id === room.players[room.self].id && <small>我</small>}
                </div>
              ))}
            </div>
          </div>
          <ShareBar url={url} title={name + ' · 加入 ' + room.code} />
          {room.self === 0 ? (
            <Button
              size="lg"
              variant="primary"
              icon={ico('caret-right-filled')}
              disabled={guests.length < 2 || !!busy}
              loading={busy === 'start'}
              onClick={() => perform('start')}
            >
              {guests.length < 2 ? '等待好友加入' : '开始对战'}
            </Button>
          ) : (
            <p>已入座，等待房主开局</p>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}
export function Ranks({ data, variant, online, close }) {
  const [period, change] = useState('day'),
    [rows, set] = useState(null),
    [error, err] = useState(''),
    [team, mode] = useState(online ? 1 : 0);
  const [game, name, options] = data;
  useEffect(() => {
    let live = true;
    err('');
    set(null);
    api('ranks', { game, variant, period, online: team })
      .then((r) => {
        if (live) set(r.rows);
      })
      .catch((e) => {
        if (live) err(e.message);
      });
    return () => {
      live = false;
    };
  }, [period, team, game, variant]);
  return (
    <Dialog title={name + ' · ' + options[variant]} close={close} badge="trophy" wide>
      <div className="rankTabs">
        <div className="row">
          {[
            ['day', '今日'],
            ['week', '七天'],
            ['all', '总榜']
          ].map(([k, s]) => (
            <Button key={k} variant="ghost" size="sm" aria-pressed={period === k} onClick={() => change(k)}>
              {s}
            </Button>
          ))}
        </div>
        {game !== 'merge' && (
          <Button size="sm" icon={ico('swap')} onClick={() => mode(1 - team)}>
            {team ? '好友局' : '单人局'}
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : !rows ? (
        <div className="wait">
          <Icon spin name="loading" />
        </div>
      ) : !rows.length ? (
        <div className="wait">
          <Badge type="trophy" />
          <b>首个冠军，等你来拿</b>
        </div>
      ) : (
        <>
          <div className="podium">
            {[1, 0, 2].map((i) => {
              const r = rows[i];
              return r ? (
                <div className={'place p' + i} key={i}>
                  <Mark id={['ink', 'road', 'merge', 'city'][parseInt(r.uid[0], 16) % 4]} />
                  <small>
                    {alias(r.uid)}
                    {r.mine ? ' · 我' : ''}
                  </small>
                  <strong>{scoreText(game, r.score)}</strong>
                  <div>{r.place}</div>
                </div>
              ) : (
                <div key={i} />
              );
            })}
          </div>
          <div className="rankList">
            {rows.map((r) => (
              <div className="ranking" data-mine={!!r.mine} key={r.uid}>
                <b>{r.place}</b>
                <span>
                  {alias(r.uid)}
                  {r.mine ? ' · 我' : ''}
                </span>
                <small>{r.place === 1 ? '擂主' : r.place <= 3 ? '王牌' : r.runs >= 10 ? '常胜客' : r.runs + ' 局'}</small>
                <b>{scoreText(game, r.score)}</b>
              </div>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}

// Share posters are flattened artwork, ready for the system share sheet or saving as a PNG.
async function poster({ url, img, name, option, score, game, person }) {
  const qr = await QRCode.toCanvas(url, { width: 222, margin: 4, errorCorrectionLevel: 'M' });
  const a = document.createElement('canvas');
  a.width = 720;
  a.height = 940;
  const c = a.getContext('2d');
  const color = { city: '#ff9051', ink: '#5eedde', merge: '#ffca57', road: '#a7ee6e' }[game];
  c.fillStyle = '#172039';
  c.fillRect(0, 0, 720, 940);
  if (img) {
    let k = Math.max(720 / img.width, 655 / img.height);
    c.drawImage(img, (720 - img.width * k) / 2, (655 - img.height * k) / 2, img.width * k, img.height * k);
  }
  let g = c.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, '#131b38ab');
  g.addColorStop(0.34, '#131b3800');
  g.addColorStop(0.91, '#131b38');
  c.fillStyle = g;
  c.fillRect(0, 0, 720, 940);
  const draw = (s, x, y, size, col = '#fff') => {
    c.font = '900 ' + size + 'px "Microsoft YaHei", sans-serif';
    c.fillStyle = col;
    c.fillText(s, x, y, 628);
  };
  draw('NEON  /  ' + name, 44, 77, 42);
  draw(option, 46, 126, 28);
  draw(scoreText(game, score), 40, 580, 106, color);
  draw(person + ' 的挑战', 48, 639, 33);
  c.fillStyle = color;
  c.fillRect(48, 703, 60, 8);
  draw('你能超过我吗？', 44, 800, 46);
  draw('扫码开一局', 49, 864, 28, '#dbe7ff');
  c.drawImage(qr, 456, 678);
  return await new Promise((resolve) => a.toBlob(resolve, 'image/png'));
}
export function Share({ data, variant, img, score, receipt, person, close }) {
  const [game, name, options] = data;
  const [src, set] = useState(null),
    [error, err] = useState('');
  const url = link(game, receipt ? { v: variant, beat: receipt } : { v: variant, goal: score });
  useEffect(() => {
    let alive = true,
      obj;
    poster({ url, img, name, option: options[variant], score, game, person })
      .then((file) => {
        if (alive) {
          obj = URL.createObjectURL(file);
          set({ obj, file });
        }
      })
      .catch(() => err('生成失败，请重新打开'));
    return () => {
      alive = false;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [url, img, name, options, variant, score, game, person]);
  return (
    <Dialog title="战绩海报" close={close} badge="share">
      <div className="stack">
        {src ? (
          <Image unoptimized width={720} height={940} alt="战绩与挑战二维码" className="poster" src={src.obj} />
        ) : error ? (
          <p role="alert">{error}</p>
        ) : (
          <Icon name="loading" spin />
        )}
        <ShareBar url={url} file={src?.file} title={name + ' · ' + scoreText(game, score)} />
      </div>
    </Dialog>
  );
}
