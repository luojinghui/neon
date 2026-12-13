const { randomUUID } = require('node:crypto');

const recoverable = new Set(['ping timeout', 'transport close', 'transport error']);

function log(socket, event, reason, elapsed) {
  if (socket.data.trace) console.info(JSON.stringify({
    at: Date.now(), scope: 'soul', trace: socket.data.trace, event, reason, elapsed
  }));
}

// Only active calls and started activities hold a seat. Room membership itself
// is always removed, and must be granted again before a seat can be reclaimed.
class RoomRecovery {
  constructor(calls, together, ttl = 30000) {
    this.calls = calls;
    this.together = together;
    this.ttl = ttl;
    this.pending = new Map();
  }

  suspend(socket, io, reason) {
    const { token, roomId, user } = socket.data;
    log(socket, 'disconnect', reason);
    if (!token || !roomId || !user || !recoverable.has(reason)) return false;
    const call = this.calls.suspend(socket, io);
    const activity = this.together.suspend(socket);
    if (!call && !activity) return false;
    const since = socket.data.pendingSince || Date.now();
    const entry = { socket, io, roomId, user, since };
    this.pending.set(token, entry);
    // If the acknowledgement of the rotation was lost, the page may
    // already be using the offered token. Both aliases expire together.
    if (socket.data.nextToken) this.pending.set(socket.data.nextToken, entry);
    entry.timer = setTimeout(() => this.finish(token, entry, 'expired'), Math.max(0, this.ttl - (Date.now() - since)));
    entry.timer.unref?.();
    log(socket, 'suspended');
    return true;
  }

  take(token, entry) {
    if (this.pending.get(token) !== entry) return false;
    this.pending.delete(entry.socket.data.token);
    if (entry.socket.data.nextToken) this.pending.delete(entry.socket.data.nextToken);
    clearTimeout(entry.timer);
    return true;
  }

  finish(token, entry, reason) {
    if (!this.take(token, entry)) return;
    const { socket, io } = entry;
    this.calls.leave(socket, io, reason);
    this.together.leave(socket, '活动已结束');
    socket.data.roomId = null;
    log(socket, 'ended', reason, Date.now() - entry.since);
  }

  evict(roomId, filter = () => true) {
    for (const [token, entry] of this.pending) {
      if (entry.roomId === roomId && filter(entry.user)) this.finish(token, entry, 'revoked');
    }
  }

  open(socket, payload, allowed) {
    const data = socket.data;
    if (payload?.recovery !== true || process.env.SOUL_RECOVERY === 'off') return {};
    if (!data.trace) data.trace = randomUUID();
    const token = payload.resume;
    const entry = this.pending.get(token);
    if (!data.peerId && entry && entry.roomId === data.roomId && entry.user.id === data.user.id) {
      if (!allowed || Date.now() - entry.since >= this.ttl) {
        this.finish(token, entry, allowed ? 'expired' : 'revoked');
      } else if (this.take(token, entry)) {
        const old = entry.socket;
        data.peerId = old.data.peerId;
        data.pendingSince = entry.since;
        data.trace = old.data.trace;
        if (payload.dropCall) this.calls.leave(old, entry.io);
        else this.calls.resume(old, socket, entry.io);
        if (payload.dropActivity) this.together.leave(old);
        else this.together.resume(old, socket);
        old.data.roomId = null;
        // Keep the previous credential until the new client has acknowledged
        // the response. An interrupted room:open can then be retried safely.
        data.token = token;
        log(socket, 'resumed', undefined, Date.now() - entry.since);
      }
    }
    data.token ||= randomUUID();
    data.peerId ||= randomUUID();
    data.nextToken ||= randomUUID();
    log(socket, 'joined');
    return { resume: data.nextToken, trace: data.trace, activity: this.together.bySocket.get(socket.id)?.id };
  }
}

module.exports = { RoomRecovery, log };
