const { randomUUID } = require('node:crypto');

const openers = [
  ['soul-harbor', '今天有什么小事，你还想再聊两句？', '可以是一段偶遇、一顿饭，或者一句一直记着的话。'],
  ['starlight-camp', '最近哪个没做完的点子，想找个人聊聊？', '把半成品放在这里，也可以说说你卡在哪一步。']
];

function requiredText(value, limit, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) throw new Error(`请输入 1 至 ${limit} 字的${label}`);
  return value.trim();
}

function requestId(input) {
  if (typeof input !== 'string' || !/^[\w-]{12,80}$/.test(input)) throw new Error('提交标识无效，请重试');
  return input;
}

class PublicTopics {
  constructor(rooms) {
    this.rooms = rooms;
    this.items = openers.map(([roomId, title, body]) => ({
      id: `opening-${roomId}`, title, body, roomId, authorKey: '', authorName: '',
      createdAt: null, previousId: null, replies: [], invitations: []
    }));
  }

  requireTopic(id) {
    const topic = this.items.find(item => item.id === id);
    if (!topic) throw Object.assign(new Error('话题不存在'), { code: 'TOPIC_NOT_FOUND' });
    return topic;
  }

  summary(topic, user) {
    const room = this.rooms.getRoom(topic.roomId);
    return {
      id: topic.id, title: topic.title, body: topic.body, createdAt: topic.createdAt,
      authorName: topic.authorName, mine: Boolean(user && user.publicKey === topic.authorKey),
      room: room ? { id: room.id, label: room.isPrivate ? '私密星球' : room.name } : null,
      replyCount: topic.replies.length
    };
  }

  list(user, roomId) {
    return this.items.filter(item => !roomId || item.roomId === roomId)
      .map(item => this.summary(item, user));
  }

  detail(id, user) {
    const topic = this.requireTopic(id);
    const previous = this.items.find(item => item.id === topic.previousId);
    return { ...this.summary(topic, user),
      previous: previous ? { id: previous.id, title: previous.title } : null,
      replies: topic.replies.map(({ id, body, authorName, createdAt, parentId }) => ({ id, body, authorName, createdAt, parentId }))
    };
  }

  create(input, user) {
    const key = requestId(input.requestId);
    const existing = this.items.find(item => item.requestId === key && item.authorKey === user.publicKey);
    if (existing) return existing.id;
    if (input.roomId && !this.rooms.canHostTopic(this.rooms.getRoom(input.roomId), user)) throw new Error('请先加入星球，再以星球名义发起话题');
    const topic = {
      id: randomUUID(), requestId: key, title: requiredText(input.title, 80, '标题'),
      body: requiredText(input.body, 2000, '话题内容'), roomId: input.roomId || null,
      previousId: input.previousId ? this.requireTopic(input.previousId).id : null,
      authorKey: user.publicKey, authorName: user.name, createdAt: Date.now(), replies: [], invitations: []
    };
    this.items.unshift(topic);
    this.rooms.persist();
    return topic.id;
  }

  reply(input, user) {
    const topic = this.requireTopic(input.topicId);
    const key = requestId(input.requestId);
    if (topic.replies.some(item => item.requestId === key && item.authorKey === user.publicKey)) return null;
    const parent = input.parentId && topic.replies.find(item => item.id === input.parentId);
    if (input.parentId && !parent) throw new Error('找不到要回复的发言');
    const recipient = parent ? parent.authorKey : topic.authorKey;
    const recipientKey = recipient && recipient !== user.publicKey ? recipient : null;
    topic.replies.push({
      id: randomUUID(), requestId: key, body: requiredText(input.body, 2000, '回复'),
      authorKey: user.publicKey, authorName: user.name, parentId: parent?.id || null,
      createdAt: Date.now(), recipientKey, read: false
    });
    this.rooms.persist();
    return recipientKey;
  }

  createPlanet(input, user) {
    const topic = this.requireTopic(input.topicId);
    if (topic.authorKey !== user.publicKey) throw new Error('仅发起人可为话题创建星球');
    if (topic.roomId) throw new Error('这个话题已有关联星球');
    const room = this.rooms.createRoom(input, user, { persist: false });
    topic.roomId = room.id;
    const participants = new Set(topic.replies.map(reply => reply.authorKey));
    participants.delete(user.publicKey);
    topic.invitations = [...participants].map(recipientKey => ({ id: randomUUID(), recipientKey, read: false, createdAt: Date.now() }));
    this.rooms.persist();
    return { room, recipients: participants };
  }

  inbox(user) {
    const result = [];
    for (const topic of this.items) {
      const add = (entry, type, authorName) => {
        if (entry.recipientKey === user.publicKey && !entry.read) result.push({
          id: entry.id, type, topicId: topic.id, title: topic.title, authorName, createdAt: entry.createdAt
        });
      };
      for (const reply of topic.replies) add(reply, 'reply', reply.authorName);
      for (const invite of topic.invitations) add(invite, 'invite', topic.authorName);
    }
    return result.sort((a, b) => b.createdAt - a.createdAt);
  }

  markRead(topicId, id, user) {
    const topic = this.requireTopic(topicId);
    const entry = [...topic.replies, ...topic.invitations].find(item => item.id === id && item.recipientKey === user.publicKey);
    if (!entry) throw new Error('找不到提醒');
    entry.read = true;
    this.rooms.persist();
  }

  detachRoom(roomId) {
    for (const topic of this.items) {
      if (topic.roomId !== roomId) continue;
      topic.roomId = null;
      topic.invitations = [];
    }
  }

  deleteUser(key) {
    this.items = this.items.filter(topic => topic.authorKey !== key);
    for (const topic of this.items) {
      topic.invitations = topic.invitations.filter(invite => invite.recipientKey !== key);
      topic.replies = topic.replies.filter(reply => reply.authorKey !== key);
      for (const reply of topic.replies) if (reply.recipientKey === key) reply.recipientKey = null;
    }
  }
}

module.exports = { PublicTopics };
