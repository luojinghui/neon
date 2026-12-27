import { getOrCreateIdentity } from '@/app/profile/client';
// Only anonymous, deliberately generated aliases appear outside the device.
export function uid() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('');
}
export function alias(id) {
  let a = [
    '松果',
    '橘子',
    '奶油',
    '晴空',
    '闪电',
    '流星',
    '可乐',
    '薄荷',
    '海盐',
    '太空',
    '柚子',
    '奇奇',
    '焦糖',
    '泡泡',
    '月光',
    '西瓜'
  ];
  let b = ['熊', '猫', '鲸', '鹿', '兔', '龙', '蛙', '狐', '鸥', '鸭', '鱼', '狼', '虎', '狮', '鸟', '豹'];
  return a[parseInt(id[0], 16)] + b[parseInt(id[1], 16)] + String(parseInt(id.slice(2, 5), 16) % 100).padStart(2, '0');
}
export const get = (k) => {
  try {
    return localStorage.getItem('arcade:' + k);
  } catch {
    return null;
  }
};
export function save(k, v) {
  try {
    localStorage.setItem('arcade:' + k, v);
  } catch {}
}
let profile;
function player() {
  if (!profile) {
    try {
      profile = getOrCreateIdentity().uuid;
    } catch {
      profile = uid();
    }
  }
  return profile;
}
export async function api(path, data, timeout = 7500) {
  let t = Date.now(),
    resp;
  try {
    resp = await fetch('/api/games/arcade/' + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-neon-user-uuid': player() },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(timeout)
    });
  } catch {
    throw Error('连接中断，请重试');
  }
  const result = await resp.json().catch(() => ({ error: '游戏服务暂不可用' }));
  if (result.error) throw Error(result.error);
  if (result.now) result.offset = result.now - (Date.now() + t) / 2;
  return result;
}
export function link(game, params) {
  return location.origin + '/games/' + game + '?' + new URLSearchParams(params);
}
export function scoreText(game, n) {
  return n + (game === 'ink' ? '%' : game === 'road' ? ' 步' : ' 分');
}
export function createSession(room, ticket) {
  const { self, code, seed, start } = room;
  const players = room.players.map((p) => ({ id: p.id, name: alias(p.id) }));
  const mine = players[self];
  const known = {},
    seen = [],
    history = [];
  let stamp = 0,
    seq = room.players[self].seq,
    revision = 0,
    sent = -1,
    lastSnap = -Infinity,
    snapshot = null;
  let game,
    clock = room.offset || 0,
    closing = false,
    sessionEnded = 0,
    done,
    settle,
    latest,
    linkState,
    lastOK = Date.now(),
    lastPing = 0;
  let open = true,
    timer,
    errorState = false;
  let final = Array(players.length).fill(null);
  function send(cmd) {
    if (!open || sessionEnded) return;
    history.push([++stamp, cmd]);
    if (history.length > 12) history.shift();
    revision++;
  }
  function stop() {
    open = false;
    clearTimeout(timer);
  }
  function handle(r) {
    lastOK = Date.now();
    if (errorState) {
      errorState = false;
      linkState?.(false);
    }
    if (!game) return;
    const elapsed = Date.now() + clock - start;
    r.players.forEach((row, i) => {
      if (row.id !== players[i]?.id) return;
      if (typeof row.score === 'number') final[i] = row.score;
      const pkt = row.packet;
      if (!pkt || i === self || row.seq <= (known[row.id] || 0)) return;
      known[row.id] = row.seq;
      if (Array.isArray(pkt.cmds))
        for (let item of pkt.cmds) {
          if (!Array.isArray(item) || !Number.isSafeInteger(item[0]) || item[0] <= (seen[i] || 0)) continue;
          seen[i] = item[0];
          if (sessionEnded || elapsed < 0 || !item[1]) continue;
          game.receive?.(i, item[1]);
        }
      if (i === 0 && self !== 0 && pkt.snap && elapsed >= 0 && !sessionEnded) game.restore?.(pkt.snap);
      if (
        i === 0 &&
        Array.isArray(pkt.final) &&
        pkt.final.length === players.length &&
        pkt.final.every((x) => Number.isFinite(x) && x >= 0 && x < 1e8)
      )
        latest = pkt.final;
    });
  }
  function finishPoll() {
    const results = players.map((p, i) => ({
      ...p,
      slot: i,
      score: room.game === 'road' ? (final[i] ?? null) : (latest?.[i] ?? final[i] ?? null)
    }));
    settle?.(results);
    settle = null;
    stop();
  }
  async function exchange() {
    if (!open) return;
    let t = Date.now();
    const now = t + clock - start;
    let body = { code, ticket, known };
    if (!self && game?.snapshot && now >= 0 && t - lastSnap >= 360 && !sessionEnded) {
      lastSnap = t;
      snapshot = game.snapshot();
      revision++;
    }
    if (revision !== sent && now >= 0) {
      const rev = revision;
      body.packet = { cmds: history, snap: snapshot, final: !self ? latest : null };
      body.seq = ++seq;
      body.rev = rev;
    }
    if (t - lastPing > 3500) {
      body.ping = true;
      lastPing = t;
    }
    if (sessionEnded) body.score = done;
    try {
      const r = await api('sync', body, 3400);
      if (!open) return;
      if (body.packet) sent = body.rev;
      handle(r);
      if (sessionEnded && body.score != null && final.every((x) => x != null) && (latest || room.game === 'road'))
        return finishPoll();
    } catch (err) {
      if (Date.now() - lastOK > 3500 && !errorState) {
        errorState = true;
        linkState?.(true);
      }
    }
    if (sessionEnded && Date.now() - sessionEnded > 4800) return finishPoll();
    if (open) timer = setTimeout(exchange, Math.max(22, (now < -650 ? 510 : sessionEnded ? 320 : 160) - (Date.now() - t)));
  }
  return {
    self,
    code,
    ticket,
    seed,
    players,
    send,
    now: () => Date.now() + clock - start,
    start(gameInstance, showState) {
      game = gameInstance;
      linkState = showState;
      exchange();
    },
    finish(own) {
      if (!self && room.game !== 'road') {
        const results = game.results?.() || [];
        latest = players.map((p, i) => results.find((x) => x.slot === i)?.score ?? 0);
      }
      sessionEnded = Date.now();
      revision++;
      done = own;
      final[self] = own;
      return new Promise((resolve) => {
        settle = resolve;
        if (!open) finishPoll();
      });
    },
    stop
  };
}
