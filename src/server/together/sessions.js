const { randomUUID } = require('node:crypto');
const { getIceConfiguration } = require('../webrtc/callSignaling');
const { uniqueTracks } = require('../../lib/togetherTracks');
const { lookup, browse } = require('./catalog');

function check(ok, error = '无效的一起请求') {
  if (!ok) throw new Error(error);
}
const formats = {
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  album: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  audio: ['audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/ogg', 'audio/webm']
};
function manifest(kind, files) {
  check(
    Object.hasOwn(formats, kind) &&
      Array.isArray(files) &&
      files.length > 0 &&
      files.length <= (kind === 'album' ? 30 : 1),
    '请检查文件类型和数量'
  );
  let total = 0;
  return files.map((f) => {
    check(formats[kind].includes(f.type) && Number.isSafeInteger(f.size) && f.size > 0, '文件格式不受支持');
    total += f.size;
    check(total <= 256 * 1024 * 1024, '每次最多 256 MiB');
    return {
      name: String(f.name)
        .replace(/[\\/\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '')
        .slice(0, 100),
      size: f.size,
      type: f.type
    };
  });
}
function validSignal(s, host) {
  check(s && JSON.stringify(s).length < 30000);
  if (s.type === 'candidate') {
    check(typeof s.candidate === 'string' && s.candidate.length < 2500);
    return {
      type: 'candidate',
      candidate: s.candidate,
      sdpMid: String(s.sdpMid).slice(0, 12),
      sdpMLineIndex: Number(s.sdpMLineIndex) || 0
    };
  }
  check(s.type === (host ? 'offer' : 'answer') && typeof s.sdp === 'string');
  return { type: s.type, sdp: s.sdp };
}
class TogetherSessions {
  constructor(requireJoinedRoom, members, env = process.env) {
    this.joined = requireJoinedRoom;
    this.members = members;
    this.env = env;
    this.bySocket = new Map();
    this.busy = new Set();
  }
  suspend(socket) {
    const s = this.bySocket.get(socket.id);
    if (!s?.started || this.env.SOUL_TOGETHER_RECOVERY === 'off' || !s.peers.every(p => p.data.token)) {
      this.leave(socket);
      return false;
    }
    s.offline.add(socket.id);
    if (s.playing) {
      s.position += Math.max(0, Date.now() - s.anchor) / 1000;
      s.playing = false;
      s.resumePlaying = true;
    }
    for (const peer of s.peers) if (!s.offline.has(peer.id)) {
      peer.emit('together:event', { kind: 'waiting', roomId: s.roomId, id: s.id });
    }
    return true;
  }

  resume(old, socket) {
    const s = this.bySocket.get(old.id);
    if (!s?.offline.delete(old.id)) return;
    this.bySocket.delete(old.id);
    s.peers[s.peers.indexOf(old)] = socket;
    this.bySocket.set(socket.id, s);
    if (s.ready.delete(old.id)) s.ready.add(socket.id);
    if (s.offline.size) {
      socket.emit('together:event', { kind: 'waiting', roomId: s.roomId, id: s.id });
      return;
    }
    s.playing = !!s.resumePlaying;
    s.resumePlaying = false;
    const now = Date.now();
    s.anchor = now + 350;
    for (const peer of s.peers) peer.emit('together:event', {
      kind: 'resumed', roomId: s.roomId, id: s.id, now, queue: s.queue, index: s.index,
      epoch: s.epoch, ready: s.ready.size, marks: s.markList, strokes: s.lines,
      playback: { playing: s.playing, time: s.anchor, at: s.position }
    });
  }

  leave(socket, reason = '对方已退出') {
    const session = this.bySocket.get(socket.id);
    if (!session) return;
    clearTimeout(session.timer);
    for (const peer of session.peers) {
      this.bySocket.delete(peer.id);
      this.busy.delete(peer.data.user?.id);
      peer.emit('together:event', {
        roomId: session.roomId,
        id: session.id,
        kind: 'end',
        reason: peer === socket ? '已结束' : reason
      });
    }
  }
  bind(socket, io) {
    let windowStart = 0,
      count = 0,
      lastInvite = 0,
      lastSearch = 0;
    socket.on('together', async (p, ack) => {
      if (typeof ack !== 'function') return;
      try {
        const now = Date.now();
        if (now - windowStart > 1000) {
          count = 0;
          windowStart = now;
        }
        check(++count < 90, '操作过快，请稍后重试');
        const user = this.joined(socket, p.roomId);
        let data;
        if (p.op === 'browse') {
          check(now - lastSearch >= 250, '搜索过快，请稍后重试');
          lastSearch = now;
          data = await browse(p);
        } else if (p.op === 'people') {
          data = this.people(socket, io, p.roomId).map((s) => ({ key: s.data.user.publicKey, name: s.data.user.name }));
        } else if (p.op === 'invite') {
          check(now - lastInvite >= 2000, '请稍后重试');
          lastInvite = now;
          check(!this.busy.has(user.id), '已有进行中的活动');
          const peer = this.people(socket, io, p.roomId).find((s) => s.data.user.publicKey === p.target);
          check(peer, '对方不在当前聊天或正在忙');
          this.joined(peer, p.roomId);
          this.invite(socket, peer, p);
        } else this.action(socket, p);
        ack({ ok: true, data: data ?? { time: now } });
      } catch (e) {
        ack({ ok: false, error: e.message || '一起请求失败' });
      }
    });
  }
  people(socket, io, room) {
    const people = new Map();
    for (const id of this.members.get(room) || []) {
      const peer = io.sockets.sockets.get(id);
      const u = peer?.data.user;
      if (u?.publicKey && u.id !== socket.data.user.id && !this.busy.has(u.id)) people.set(u.id, peer);
    }
    return [...people.values()];
  }
  invite(host, guest, p) {
    const peers = [host, guest],
      id = randomUUID(),
      roomId = p.roomId;
    const queue = p.mode === 'online' ? [lookup(p.track)] : [];
    const files = queue.length ? [] : manifest(p.mode, p.files);
    const session = {
      id,
      roomId,
      peers,
      mode: p.mode,
      queue,
      files,
      index: 0,
      epoch: 0,
      ready: new Set(),
      playing: false,
      strokes: 0,
      marks: 0, offline: new Set(), position: 0, anchor: 0, lines: [], markList: []
    };
    session.timer = setTimeout(() => this.leave(guest, '邀请已过期'), 120000);
    session.timer.unref();
    for (const peer of peers) {
      this.bySocket.set(peer.id, session);
      this.busy.add(peer.data.user.id);
      peer.emit('together:event', {
        kind: 'invite',
        id,
        roomId,
        mode: p.mode,
        queue,
        files,
        host: peer === host,
        names: peers.map((s) => s.data.user.name)
      });
    }
  }
  action(socket, p) {
    const s = this.bySocket.get(socket.id);
    check(s && p.id === s.id && p.roomId === s.roomId, '活动已失效');
    const host = socket === s.peers[0],
      peer = s.peers[host ? 1 : 0];
    if (p.op === 'leave') return this.leave(socket, s.started ? '对方结束了活动' : '邀请已取消或被婉拒');
    check(!s.offline.size, '等待对方重新连接');
    this.joined(peer, p.roomId);
    const emit = (kind, body = {}, targets = s.peers) => {
      for (const to of targets) to.emit('together:event', { kind, id: s.id, roomId: s.roomId, ...body });
    };
    if (p.op === 'accept') {
      check(!host && !s.started);
      const config = getIceConfiguration(this.env);
      s.started = Date.now();
      clearTimeout(s.timer);
      emit('start', { time: s.started, config });
      return;
    }
    check(s.started, '等待对方接受');
    const count = s.queue.length || s.files.length;
    const index = () => {
      check(Number.isInteger(p.index) && p.index >= 0 && p.index < count);
      return p.index;
    };
    const at = () => {
      check(Number.isFinite(p.at) && p.at >= 0 && p.at <= 86400);
      return p.at;
    };
    switch (p.op) {
      case 'clock':
        return;
      case 'repair': {
        if (s.lastRepair && Date.now() - s.lastRepair < 5000) return;
        s.lastRepair = Date.now();
        return emit('repair', { config: getIceConfiguration(this.env) });
      }
      case 'signal':
        return emit('signal', { signal: validSignal(p.signal, host) }, [peer]);
      case 'ready':
        check(s.epoch === p.epoch);
        s.ready.add(socket.id);
        emit('ready', { count: s.ready.size, epoch: s.epoch });
        if (s.ready.size === 2 && s.autoplay) {
          s.autoplay = false;
          s.playing = true;
          s.position = 0; s.anchor = Date.now() + 350;
          emit('playback', { at: 0, playing: true, time: s.anchor });
        }
        return;
      case 'enqueue': {
        check(s.mode === 'online' && s.queue.length < 30, '歌单已满');
        const track = lookup(p.track);
        check(uniqueTracks([track], s.queue).length > 0, '已在共同歌单中');
        s.queue.push(track);
        return emit('queue', { queue: s.queue });
      }
      case 'change': {
        check(s.mode === 'album' || s.mode === 'online');
        check(p.epoch === s.epoch && (s.ready.size === 2 || s.mode === 'online'));
        const position = p.at === undefined ? 0 : at();
        s.index = index();
        s.position = position;
        s.playing = false;
        s.autoplay = s.mode === 'online' && p.autoplay === true;
        if (s.mode === 'online') s.ready.clear();
        return emit('change', { index: s.index, epoch: ++s.epoch, at: position });
      }
      case 'reaction':
        check(['❤️', '😂', '👏', '✨', '🥹'].includes(p.emoji));
        return emit('reaction', { emoji: p.emoji });
    }
    check(s.ready.size === 2 && s.epoch === p.epoch, '请等待双方就绪');
    switch (p.op) {
      case 'playback': {
        check(s.mode !== 'album' && typeof p.playing === 'boolean');
        const time = at();
        s.playing = p.playing;
        s.position = time;
        s.anchor = Date.now() + (s.playing ? 350 : 0);
        return emit('playback', { at: time, playing: s.playing, time: s.anchor });
      }
      case 'mark': {
        const time = at();
        check(s.marks < 100, '本次标记已满');
        s.marks++;
        s.markList.push({ index: s.index, at: time, author: host ? 0 : 1 });
        return emit('mark', s.markList.at(-1));
      }
      case 'stroke': {
        check((s.mode === 'album' || s.mode === 'video') && !s.playing, '暂停后可以画线');
        const time = at();
        check(
          Array.isArray(p.points) &&
            p.points.length >= 2 &&
            p.points.length % 2 === 0 &&
            p.points.length <= 512 &&
            p.points.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
        );
        check(s.strokes < 300, '本次画线已满');
        s.strokes++;
        s.lines.push({ points: p.points, index: s.index, at: time, author: host ? 0 : 1 });
        return emit('stroke', s.lines.at(-1));
      }
      case 'undo':
      case 'clear': {
        const action = { index: s.index, at: at(), author: host ? 0 : 1 };
        const matches = s.lines.filter(line => line.index === s.index && Math.abs(line.at - action.at) < 0.5);
        const removed = p.op === 'clear' ? matches : matches.filter(line => line.author === action.author).slice(-1);
        s.lines = s.lines.filter(line => !removed.includes(line));
        return emit(p.op, action);
      }
      default:
        throw new Error('不支持的操作');
    }
  }
}
module.exports = { TogetherSessions, manifest };
