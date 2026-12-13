const { randomUUID, randomInt, createHash } = require('node:crypto');

const DAY = 86400000;
const LIMIT = 20;
const dayOf = (now) => Math.floor((now + 8 * 3600000) / DAY);
const blocked = (pairs, a, b) => pairs.some((pair) => pair.includes(a) && pair.includes(b));

function letter(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 300) throw new Error('请写下 1 至 300 字');
  return text;
}

// Bottle, consent and the direct-message card share the chat repository's atomic snapshot.
class Bottles {
  constructor(repository) {
    this.repository = repository;
    this.load({});
  }

  load({ items = [], blocks = [], reports = [], usage = [] } = {}) {
    this.data = { items, blocks, reports, usage };
  }

  sweep(now) {
    const data = this.data;
    const before = data.usage.length + data.items.length + data.reports.length;
    let changed = false;
    data.usage = data.usage.filter((u) => u.day === dayOf(now));
    data.items = data.items.filter((b) => now - b.created < 30 * DAY);
    data.reports = data.reports.filter((report) => now - report.at < 30 * DAY);
    for (const b of data.items) {
      if (b.state === 'held' && now >= b.until) {
        this.release(b, now);
        changed = true;
      }
      if ((b.state === 'sea' && now >= b.created + 7 * DAY) || (b.state === 'waiting' && now >= b.updated + 7 * DAY)) {
        this.close(b, now, 'expired');
        changed = true;
      }
    }
    if (changed || before !== data.usage.length + data.items.length + data.reports.length) this.repository.persist();
  }

  release(b, now) {
    const visit = b.visits.at(-1);
    visit.ended = now;
    b.state = 'sea';
    delete b.reader;
    delete b.until;
  }

  close(b, now, state = 'closed') {
    Object.assign(b, { state, updated: now, body: '', reply: '' });
  }

  removeUser(key) {
    const data = this.data;
    data.items = data.items.filter((b) => b.owner !== key && b.reader !== key);
    for (const b of data.items) b.visits = b.visits.filter((v) => v.key !== key);
    data.blocks = data.blocks.filter((pair) => !pair.includes(key));
    data.reports = data.reports.filter((r) => r.reporter !== key && r.target !== key);
    const before = data.usage.length + data.items.length + data.reports.length;
    let changed = false;
    data.usage = data.usage.filter((u) => u.key !== key);
  }

  // Only the owner and the current reader may see content. Never expose account IDs.
  present(b, key) {
    const out = b.owner === key;
    const visit = out ? null : b.visits.find((v) => v.key === key);
    if (!out && !visit) return null;
    if (visit?.ended) return { id: b.id, out, state: 'released', updated: visit.ended, created: visit.at, body: '' };
    const state = out && b.state === 'held' ? 'sea' : b.state;
    return {
      id: b.id,
      out,
      state,
      body: b.body,
      created: b.created,
      updated: state === 'held' ? visit.at : b.updated,
      until: state === 'held' ? b.until : undefined,
      reply: b.reply,
      unread: out && state === 'waiting' && !b.readAt,
      roomId: state === 'chat' ? b.roomId : undefined
    };
  }

  notifications(key, now = Date.now()) {
    this.sweep(now);
    return this.data.items
      .filter((b) => b.owner === key && b.state === 'waiting' && !b.dismissed)
      .map((b) => ({
        type: 'bottle.reply',
        id: b.id,
        time: b.updated,
        preview: b.reply.slice(0, 100),
        unread: !b.readAt
      }));
  }

  reports() {
    this.sweep(Date.now());
    return this.data.reports.map(({ id, at, body, reply, reason, reportedReply, resolved }) => ({ id, at, body, reply, reason, reportedReply, resolved })).reverse();
  }

  moderate(id, remove) {
    const report = this.data.reports.find((r) => r.id === id);
    if (!report || report.resolved) throw new Error('举报不存在或已处理');
    report.resolved = remove ? '已下架' : '已审阅';
    const b = this.data.items.find((item) => item.id === report.bottle);
    if (remove && b) this.close(b, Date.now(), 'removed');
    this.repository.persist();
  }

  act(user, input, now = Date.now()) {
    const key = user.publicKey;
    const { action, id, token } = input || {};
    this.sweep(now);
    const data = this.data;
    const usage = data.usage.find((u) => u.key === key) || { day: dayOf(now), key, cast: [], pick: [] };
    const result = { changed: new Set() };
    const save = (b) => {
      result.changed.add(key);
      if (b.state !== 'held' && b.state !== 'sea') {
        result.changed.add(b.owner);
        if (b.reader) result.changed.add(b.reader);
      }
      if (!result.message) this.repository.persist();
    };
    let b = data.items.find((item) => item.id === id);
    if (action === 'cast' || action === 'pick') {
      if (typeof token !== 'string' || !/^[a-zA-Z0-9_-]{8,64}$/.test(token)) throw new Error('请求无效');
      const previous = usage[action].find((entry) => entry.token === token);
      if (previous) {
        b = data.items.find((item) => item.id === previous.id);
      } else {
        let digest;
        if (usage[action].length >= LIMIT) throw new Error('今天的次数已用完，明天再来吧');
        if (action === 'cast') {
          const body = letter(input.body);
          digest = createHash('sha256').update(body).digest('hex');
          if (usage.cast.some((entry) => entry.digest === digest)) throw new Error('今天已经寄过这封信了');
          b = { id: randomUUID(), owner: key, body, state: 'sea', created: now, updated: now, visits: [] };
          data.items.push(b);
        } else {
          const pool = data.items.filter((item) => item.state === 'sea' && item.owner !== key && !item.visits.some((v) => v.key === key) && !blocked(data.blocks, item.owner, key) && !this.repository.blocked(item.owner, key));
          if (!pool.length) throw Object.assign(new Error('暂时没有新瓶子'), { code: 'BOTTLE_EMPTY' });
          b = pool[randomInt(pool.length)];
          b.visits.push({ key, at: now });
          Object.assign(b, { reader: key, state: 'held', until: Math.min(now + DAY, b.created + 7 * DAY) });
        }
        usage[action].push({ token, id: b.id, ...(digest ? { digest } : {}) });
        if (!data.usage.includes(usage)) data.usage.push(usage);
        save(b);
      }
    } else if (action !== 'list' && action !== 'quota') {
      const unavailable = new Error('漂流瓶状态已更新，请重新查看记录');
      if (!b || (b.owner !== key && b.reader !== key)) throw unavailable;
      if (['reply', 'accept'].includes(action) && this.repository.blocked(b.owner, b.reader)) throw unavailable;
      const owner = b.owner === key;
      if ((action === 'read' || action === 'dismiss') && owner && b.state === 'waiting') {
        if (!b.readAt || (action === 'dismiss' && !b.dismissed)) {
          b.readAt ??= now;
          if (action === 'dismiss') b.dismissed = true;
          result.changed.add(key);
          this.repository.persist();
        }
      } else if (action === 'release' && !owner && b.state === 'held') {
        this.release(b, now);
        save(b);
      } else if (action === 'recall' && owner && ['sea', 'held'].includes(b.state)) {
        this.close(b, now, 'recalled');
        save(b);
      } else if (action === 'reply' && !owner && b.state === 'held') {
        Object.assign(b, { reply: letter(input.body), state: 'waiting', updated: now });
        save(b);
      } else if (action === 'cancel' && b.state === 'waiting') {
        this.close(b, now);
        save(b);
      } else if (action === 'accept' && owner && b.state === 'chat') {
        this.repository.requireDirectParticipant(b.roomId, user);
      } else if (action === 'accept' && owner && b.state === 'waiting' && !blocked(data.blocks, key, b.reader)) {
        const room = this.repository.openDirect(user, b.reader, { persist: false });
        Object.assign(b, { state: 'chat', updated: now, roomId: room.id });
        result.message = this.repository.storeMessage({
          id: 'msg-' + randomUUID(),
          roomId: room.id,
          type: 'text',
          timestamp: now,
          senderName: user.name,
          senderId: user.userId,
          senderKey: key,
          senderAvatar: user.avatarUrl,
          content: '已接受漂流瓶回信',
          bottle: { body: b.body, reply: b.reply }
        });
        save(b);
      } else if (action === 'report' && (b.state === 'waiting' || (!owner && b.state === 'held'))) {
        const target = owner ? b.reader : b.owner;
        const reason = letter(input.reason);
        data.reports.push({ id: randomUUID(), bottle: id, reporter: key, target, reportedReply: owner, body: b.body, reply: b.reply, at: now, reason });
        data.blocks.push([key, target]);
        for (const item of data.items) {
          if (['held', 'waiting'].includes(item.state) && blocked([[key, target]], item.owner, item.reader)) {
            this.close(item, now);
          }
        }
        save(b);
      } else throw unavailable;
    }
    result.data = {
      left: { cast: Math.max(0, LIMIT - usage.cast.length), pick: Math.max(0, LIMIT - usage.pick.length) },
      item: b ? this.present(b, key) : undefined
    };
    if (action === 'list') {
      result.data.items = data.items
        .map((item) => this.present(item, key))
        .filter(Boolean)
        .sort((a, b) => b.updated - a.updated);
    }
    return result;
  }
}
module.exports = { Bottles };
