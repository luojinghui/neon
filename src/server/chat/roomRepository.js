const fs = require('fs');
const path = require('path');
const { TTL, verifyRace } = require('../../app/games/stick/race.js');
const { Bottles } = require('./bottles');
const { PublicTopics } = require('./publicTopics');
const { randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual } = require('crypto');
const { ImposterError, createImposter, actImposter, peekImposter, publicImposter, summarizeImposter } = require('./imposterGame');

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 4;
const PASSWORD_PATTERN = /^[A-Za-z0-9]{2,4}$/;
const ROOM_ACCESS_MAX_ATTEMPTS = 5;
const CHAT_DATA_VERSION = 2;
const RPS_CHOICES = ['rock', 'paper', 'scissors'];
const GAME_CREATE_INTERVAL_MS = 700;
const GAME_GUESS_INTERVAL_MS = 800;
const SCORE_GAMES = ['meow', 'blocks', 'stick', 'orbit', 'arena', 'pool'];

class RoomRepositoryError extends Error {
  constructor(message, code, data) {
    super(message);
    this.name = 'RoomRepositoryError';
    this.code = code;
    if (data !== undefined) this.data = data;
  }
}

const DEFAULT_ROOMS = [
  {
    id: 'soul-harbor',
    code: 'LH01',
    name: '随便聊聊',
    description: '路过也好，常驻也好。聊聊近况，分享有趣的事，不必先想好主题。',
    tags: ['日常', '闲聊'],
    ownerId: 'planet-system',
    isPrivate: false,
    isFixed: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  },
  {
    id: 'starlight-camp',
    code: 'XL01',
    name: '灵感晾晒场',
    description: '把刚冒头的点子放这儿晒晒，半成品也值得一个回声。',
    tags: ['灵感', '脑洞', '创作'],
    ownerId: 'planet-system',
    isPrivate: false,
    isFixed: true,
    createdAt: '2026-01-01T00:01:00.000Z'
  }
];

const RETIRED_DEFAULT_ROOM_IDS = new Set(['inspiration-orbit']);

const DEFAULT_MESSAGES = DEFAULT_ROOMS.map((room, index) => ({
  id: `welcome-${room.id}`,
  roomId: room.id,
  senderId: 'planetguide',
  senderKey: 'planetguide',
  senderName: '星球向导',
  type: 'text',
  content: [
    '欢迎来坐坐。没有固定话题，想说什么就从什么开始。',
    '先把点子放下，不急着把它讲完整。'
  ][index],
  timestamp: Date.parse(room.createdAt) + 10_000
}));

const MAX_PINNED_MESSAGES = 3;
const ROOM_KICK_BAN_MS = 10 * 60 * 1000;

class RoomRepository {
  constructor(options = {}) {
    this.dataFile = options.dataFile || process.env.SOUL_CHAT_DATA_FILE || path.join(process.cwd(), '.data', 'soul-chat.json');
    this.uploadDirectory = options.uploadDirectory || path.join(process.cwd(), 'public', 'uploads', 'soul');
    this.resolveProfile = typeof options.resolveProfile === 'function' ? options.resolveProfile : null;
    this.rooms = new Map(DEFAULT_ROOMS.map((room) => [room.id, { ...room }]));
    this.messages = new Map(DEFAULT_ROOMS.map((room) => [room.id, DEFAULT_MESSAGES.filter((message) => message.roomId === room.id)]));
    this.roomAccess = new Map();
    this.passwordAccess = new Map();
    this.favorites = new Map();
    this.bottles = new Bottles(this);
    this.publicTopics = new PublicTopics(this);
    this.gameActivity = new Map();
    this.writeQueue = Promise.resolve();
    this.cleanupQueue = Promise.resolve();
    this.load();
  }

  load() {
    try {
      if (!fs.existsSync(this.dataFile)) return;
      const data = JSON.parse(fs.readFileSync(this.dataFile, 'utf8'));
      const storedMessages = Array.isArray(data.messages) ? data.messages : [];
      if (data.version !== CHAT_DATA_VERSION) {
        for (const message of storedMessages) this.deleteStoredAttachment(message);
        this.persist();
        return;
      }

      this.bottles.load(data.bottles);
      let migrated = false;
      if (Array.isArray(data.publicTopics)) this.publicTopics.items = data.publicTopics;
      for (const storedRoom of Array.isArray(data.rooms) ? data.rooms : []) {
        if (!storedRoom?.id) continue;
        if (RETIRED_DEFAULT_ROOM_IDS.has(storedRoom.id)) {
          migrated = true;
          continue;
        }
        const existing = this.rooms.get(storedRoom.id) || {};
        const room = existing.isFixed
          ? {
              ...storedRoom,
              ...existing,
              ...(storedRoom.lastMessageAt ? { lastMessageAt: storedRoom.lastMessageAt } : {}),
              ...(storedRoom.updatedAt ? { updatedAt: storedRoom.updatedAt } : {})
            }
          : { ...existing, ...storedRoom };
        if (
          existing.isFixed &&
          (storedRoom.name !== existing.name ||
            storedRoom.description !== existing.description ||
            storedRoom.code !== existing.code ||
            JSON.stringify(storedRoom.tags) !== JSON.stringify(existing.tags))
        ) {
          migrated = true;
        }
        if (!this.isRoomCode(room.code) || this.isCodeUsedByAnotherRoom(room.code, room.id)) {
          room.code = this.generateRoomCode();
          migrated = true;
        } else {
          room.code = room.code.toUpperCase();
        }
        if (!room.ownerId) {
          room.ownerId = room.isFixed ? 'planet-system' : 'legacy-owner';
          migrated = true;
        }
        if (typeof room.isPrivate !== 'boolean') {
          room.isPrivate = false;
          migrated = true;
        }
        if (room.isPrivate && (room.passwordHash || room.passwordSalt)) {
          delete room.passwordHash;
          delete room.passwordSalt;
          migrated = true;
        }
        if (room.kind === 'direct') {
          const count = room.scope === 'self' ? 1 : 2;
          if (!Array.isArray(room.participantKeys) || room.participantKeys.length !== count || new Set(room.participantKeys).size !== count ||
              (this.resolveProfile && room.participantKeys.some((publicKey) => !this.resolveProfile({ publicKey })))) {
            migrated = true;
            continue;
          }
          room.isPrivate = true;
          delete room.inviteToken;
        }
        if (room.kind !== 'direct' && room.isPrivate && !this.isInviteToken(room.inviteToken)) {
          room.inviteToken = this.generateInviteToken();
          migrated = true;
        }
        if (!room.isPrivate && room.inviteToken) {
          delete room.inviteToken;
          migrated = true;
        }
        if (!room.isFixed && this.resolveProfile && !this.resolveRoomOwner(room)) {
          migrated = true;
          continue;
        }
        this.rooms.set(room.id, room);
      }
      for (const storedAccess of Array.isArray(data.roomAccess) ? data.roomAccess : []) {
        const room = this.rooms.get(storedAccess?.roomId);
        if (!room?.isPrivate || room.kind === 'direct' || !storedAccess?.requesterId || room.ownerId === storedAccess.requesterId) {
          migrated = true;
          continue;
        }
        const profile = this.resolveAccessProfile(storedAccess);
        if (this.resolveProfile && !profile) {
          migrated = true;
          continue;
        }
        const record = this.normalizeStoredAccess(storedAccess, profile);
        if (!record) {
          migrated = true;
          continue;
        }
        if (JSON.stringify(record) !== JSON.stringify(storedAccess)) migrated = true;
        this.roomAccess.set(this.accessKey(record.roomId, record.requesterId), record);
      }
      for (const record of Array.isArray(data.passwordAccess) ? data.passwordAccess : []) {
        const room = this.rooms.get(record?.roomId);
        if (
          !room || room.isPrivate || !room.passwordHash || !room.passwordSalt ||
          typeof record?.requesterId !== 'string' || !record.requesterId ||
          record.passwordVersion !== room.passwordSalt ||
          (this.resolveProfile && !this.resolveAccessProfile(record))
        ) {
          migrated = true;
          continue;
        }
        this.passwordAccess.set(this.accessKey(record.roomId, record.requesterId), {
          roomId: room.id,
          requesterId: record.requesterId,
          passwordVersion: room.passwordSalt
        });
      }
      for (const message of storedMessages) {
        if (!message || !this.rooms.has(message.roomId)) {
          this.deleteStoredAttachment(message);
          migrated = true;
          continue;
        }
        const profile = this.resolveProfile ? this.resolveMessageProfile(message) : null;
        if (this.resolveProfile && !profile) {
          this.deleteStoredAttachment(message);
          migrated = true;
          continue;
        }
        const normalizedMessage = profile ? this.applyProfileToMessage(message, profile) : message;
        if (normalizedMessage !== message) migrated = true;
        const roomMessages = this.messages.get(message.roomId) || [];
        if (!roomMessages.some((item) => item.id === message.id)) roomMessages.push(normalizedMessage);
        this.messages.set(message.roomId, roomMessages);
      }
      for (const room of this.rooms.values()) {
        if (!room.isPrivate && !room.joinedKeys) {
          room.joinedKeys = [...new Set((this.messages.get(room.id) || []).map(message => message.senderKey)
            .filter(key => key && key !== 'planetguide'))];
        }
        const latestMessage = (this.messages.get(room.id) || []).reduce(
          (latest, message) => (!latest || Number(message.timestamp) > Number(latest.timestamp) ? message : latest),
          null
        );
        const lastMessageAt = latestMessage && !String(latestMessage.id).startsWith('welcome-') ? new Date(latestMessage.timestamp).toISOString() : null;
        if ((room.lastMessageAt || null) !== lastMessageAt) {
          this.rooms.set(room.id, { ...room, lastMessageAt });
          migrated = true;
        }
      }
      for (const record of Array.isArray(data.favorites) ? data.favorites : []) {
        if (typeof record.ownerKey === 'string' && Array.isArray(record.keys)) {
          this.favorites.set(record.ownerKey, new Set(record.keys.filter((key) => typeof key === 'string' && key !== record.ownerKey)));
        }
      }
      if (migrated) this.persist();
    } catch (error) {
      console.error('Soul chat data could not be loaded:', error.message);
    }
  }

  listRooms(user, options = {}) {
    return this.sortRooms([...this.rooms.values()].filter((room) => room.kind !== 'direct' && this.canViewRoom(room, user, options.isAdmin === true) && (!room.hidden || options.isAdmin || this.isMember(room, user))));
  }

  sortRooms(rooms) {
    return rooms.sort((a, b) => {
      if (a.isFixed !== b.isFixed) return a.isFixed ? -1 : 1;
      if (a.isFixed) return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      const activityDiff = new Date(b.lastMessageAt || b.createdAt).getTime() - new Date(a.lastMessageAt || a.createdAt).getTime();
      return activityDiff || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }

  requirePlanetRoom(room) {
    if (room.kind === 'direct') throw new RoomRepositoryError('单聊仅限固定参与者，不支持成员、邀请或星球管理', 'DIRECT_MANAGEMENT_FORBIDDEN');
    return room;
  }

  requireDirectParticipant(roomId, user) {
    const room = this.getRoomOrThrow(roomId);
    if (room.kind !== 'direct' || !room.participantKeys.includes(user?.publicKey)) {
      throw new RoomRepositoryError('无权访问此单聊', 'DIRECT_FORBIDDEN');
    }
    return room;
  }

  publicPerson(publicKey) {
    const profile = this.resolveProfile?.({ publicKey });
    return profile ? { publicKey: profile.publicKey, userId: profile.userId, name: profile.name, avatarUrl: profile.avatarUrl || '' } : null;
  }

  requireContact(user, publicKey, { allowSelf = false } = {}) {
    const profile = typeof publicKey === 'string' ? this.resolveProfile?.({ publicKey }) : null;
    if (!profile || profile.isSystem) throw new RoomRepositoryError('该用户无法接收单聊或收藏', 'CONTACT_NOT_FOUND');
    if (!allowSelf && profile.publicKey === user.publicKey) throw new RoomRepositoryError('不能将自己添加到联系人', 'CONTACT_SELF');
    return profile;
  }

  openDirect(user, publicKey, { persist = true } = {}) {
    const target = this.requireContact(user, publicKey, { allowSelf: true });
    const self = target.publicKey === user.publicKey;
    const keys = self ? [user.publicKey] : [user.publicKey, target.publicKey].sort();
    const existing = this.relationship(user.publicKey, target.publicKey);
    if (existing?.removed?.length) throw new Error('当前无法向对方发送消息');
    if (existing) return existing;
    const room = {
      id: `dm-${randomUUID()}`, code: this.generateRoomCode(), kind: 'direct',
      name: self ? '给自己' : '单聊', ...(self ? { scope: 'self' } : {}), description: '', tags: [], isPrivate: true, isFixed: false,
      ownerId: user.id, participantKeys: keys, readCursors: {},
      createdAt: new Date().toISOString(), lastMessageAt: null
    };
    this.rooms.set(room.id, room);
    this.messages.set(room.id, []);
    if (persist) this.persist();
    return room;
  }

  directPeer(room, user) {
    const key = room.scope === 'self' ? room.participantKeys[0] : room.participantKeys.find(k => k !== user?.publicKey);
    return this.publicPerson(key);
  }

  listDirects(user, { isAdmin = false } = {}) {
    return this.sortRooms([...this.rooms.values()].filter((room) => room.kind === 'direct' && (isAdmin || this.canViewRoom(room, user))))
      .map((room) => {
        const messages = this.messages.get(room.id) || [];
        const last = messages.at(-1);
        return {
          id: room.id, createdAt: room.createdAt, lastMessageAt: room.lastMessageAt,
          participants: room.participantKeys.map((key) => this.publicPerson(key)).filter(Boolean),
          peer: this.directPeer(room, user), self: room.scope === 'self',
          messageCount: messages.length, fromBottle: messages.some(message => message.bottle),
          lastMessage: last ? this.toPublicMessage(last) : null,
          unreadCount: isAdmin ? 0 : messages.filter((message) => message.senderKey !== user.publicKey && message.timestamp > (room.readCursors?.[user.publicKey] || 0)).length
        };
      });
  }

  isMember(room, user) {
    if (!user || !room) return false;
    if (room.kind === 'direct') return room.participantKeys.includes(user.publicKey);
    return room.ownerId === user.id || (room.isPrivate ? this.hasApprovedAccess(room.id, user.id) : room.joinedKeys?.includes(user.publicKey));
  }

  relationship(a, b) {
    return [...this.rooms.values()].find(r => r.kind === 'direct' && (r.scope === 'self') === (a === b) && r.participantKeys.includes(a) && r.participantKeys.includes(b));
  }

  blocked(a, b) {
    return Boolean(this.relationship(a, b)?.removed?.length);
  }

  changeContact(user, roomId, remove) {
    const room = this.requireDirectParticipant(roomId, user);
    const key = user.publicKey;
    if (room.scope === 'self') throw new RoomRepositoryError('不能删除或恢复自己', 'CONTACT_SELF');
    const peer = room.participantKeys.find(k => k !== key);
    const removed = new Set(room.removed);
    if (remove) {
      removed.add(key);
      this.favorites.get(key)?.delete(peer);
      if (room.preferences) delete room.preferences[key];
      room.readCursors = { ...room.readCursors, [key]: this.messages.get(roomId)?.at(-1)?.timestamp || 0 };
    } else {
      removed.delete(key);
    }
    room.removed = [...removed];
    this.persist();
    return room;
  }

  setPreferences(room, user, input) {
    if (!this.isMember(room, user) || room.removed?.includes(user.publicKey)) throw new Error('会话不可用');
    const preferences = room.preferences ||= {};
    const current = preferences[user.publicKey] ||= {};
    for (const field of ['muted', 'pinned']) {
      if (typeof input[field] === 'boolean') current[field] = input[field];
    }
    this.persist();
  }

  conversationList(user) {
    const conversations = [], relationships = [];
    for (const room of this.rooms.values()) {
      if (!this.isMember(room, user)) continue;
      const key = user.publicKey;
      const direct = room.kind === 'direct';
      const self = direct && room.scope === 'self';
      const peer = direct ? this.directPeer(room, user) : null;
      const messages = this.messages.get(room.id) || [];
      const last = messages.at(-1);
      if (direct && room.removed?.length && peer) {
        relationships.push({ roomId: room.id, peer, removedByMe: room.removed.includes(key) });
      }
      if (direct ? !peer || room.removed?.includes(key) || !last : !this.canPostToRoom(room, user)) continue;
      const cursor = room.readCursors?.[key] || 0;
      let unreadCount = 0;
      for (let i = messages.length - 1; !self && i >= 0 && messages[i].timestamp > cursor; i--) {
        if (messages[i].senderKey !== key) unreadCount++;
      }
      conversations.push({
        id: room.id, kind: direct ? 'direct' : 'planet', name: self ? '给自己' : peer?.name || room.name, peer, self,
        code: direct ? '' : room.code, owner: !direct && room.ownerId === user.id,
        time: Math.max(room.joinedAt?.[key] || 0, last?.timestamp || Date.parse(room.createdAt)),
        preview: last ? (direct ? '' : last.senderName + '：') +
          (last.type === 'text' ? (last.content || '').slice(0, 120) : ({image:'[图片]',gif:'[表情]',game:'[游戏]',file:('[文件] ' + (last.attachment?.name || '')).trim(),poll:'[投票]'})[last.type] || '[消息]') : '',
        unreadCount, ...room.preferences?.[key]
      });
    }
    conversations.sort((a,b) => Number(!!b.pinned) - Number(!!a.pinned) || b.time - a.time);
    return { conversations, relationships };
  }

  accessInbox(user) {
    const items = [];
    for (const record of this.roomAccess.values()) {
      const room = this.rooms.get(record.roomId);
      if (!room || record.source !== 'request' || record.status === 'revoked') continue;
      const incoming = room.ownerId === user.id;
      if (!incoming && record.requesterId !== user.id) continue;
      if (incoming ? record.dismissedByOwner === user.id : record.applicantDismissed) continue;
      items.push({ id: record.id, roomId: room.id, name: room.name, incoming, applicant: record.requesterName,
        status: record.status, note: record.note, time: Date.parse(record.updatedAt),
        unread: incoming ? record.status === 'pending' && !record.ownerRead : record.status !== 'pending' && !record.applicantRead });
    }
    return items;
  }

  updateApplicationNotice(user, { roomId, id, time, status } = {}, dismiss = false) {
    const room = this.getRoomOrThrow(roomId);
    const record = this.getRoomAccessRecords(roomId).find(r => r.id === id);
    // A new attempt can reuse the same application ID.
    if (!record || record.source !== 'request' || record.status === 'revoked' ||
        ((dismiss || time !== undefined) && (Date.parse(record.updatedAt) !== time || record.status !== status))) {
      throw new Error('申请已更新，请刷新后重试');
    }
    if (room.ownerId === user.id) {
      record.ownerRead = true;
      if (dismiss) record.dismissedByOwner = user.id;
    } else if (record.requesterId === user.id) {
      record.applicantRead = true;
      if (dismiss) record.applicantDismissed = true;
    } else throw new Error('无法查看该申请');
    this.persist();
  }

  leaveGroup(roomId, user, withdraw) {
    const room = this.requirePlanetRoom(this.getRoomOrThrow(roomId));
    const key = this.accessKey(roomId, user.id);
    if (room.ownerId === user.id) throw new Error('群主请先转让或解散群组');
    if (withdraw ? this.roomAccess.get(key)?.status !== 'pending' : !this.isMember(room, user)) throw new Error('群组状态已更新');
    this.roomAccess.delete(key);
    room.joinedKeys = room.joinedKeys?.filter(k => k !== user.publicKey);
    if (room.preferences) delete room.preferences[user.publicKey];
    if (room.joinedAt) delete room.joinedAt[user.publicKey];
    this.persist();
    return room;
  }

  startMembership(room, key) {
    room.joinedAt = { ...room.joinedAt, [key]: Date.now() };
    room.readCursors = { ...room.readCursors, [key]: this.messages.get(room.id)?.at(-1)?.timestamp || 0 };
  }

  markDirectRead(roomId, user, messageId) {
    const room = this.getRoomOrThrow(roomId);
    if (!this.isMember(room, user)) throw new Error('会话不可用');
    const message = this.getStoredMessage(roomId, messageId);
    if (!message) return;
    const previous = room.readCursors?.[user.publicKey] || 0;
    if (message.timestamp <= previous) return;
    this.rooms.set(roomId, { ...room, readCursors: { ...room.readCursors, [user.publicKey]: message.timestamp } });
    this.persist();
  }

  listFavorites(user) {
    return [...(this.favorites.get(user.publicKey) || [])].map((key) => this.publicPerson(key)).filter(Boolean);
  }

  setFavorite(user, publicKey, favorite) {
    if (typeof favorite !== 'boolean') throw new RoomRepositoryError('收藏操作无效', 'CONTACT_INVALID');
    if (favorite && this.relationship(user.publicKey, publicKey)?.removed?.includes(user.publicKey)) throw new Error('请先恢复联系');
    if (favorite) this.requireContact(user, publicKey);
    const keys = this.favorites.get(user.publicKey) || new Set();
    if (favorite) keys.add(publicKey); else keys.delete(publicKey);
    this.favorites.set(user.publicKey, keys);
    this.persist();
    return this.listFavorites(user);
  }

  getRoom(roomId) {
    return this.rooms.get(roomId) || null;
  }

  searchRoom(query) {
    const normalized = this.requireText(query, '星球 ID', 80).toUpperCase();
    return [...this.rooms.values()].find((item) => item.kind !== 'direct' && (item.id.toUpperCase() === normalized || item.code.toUpperCase() === normalized)) || null;
  }

  createRoom(input, user, { persist = true } = {}) {
    const owner = this.normalizeUser(user);
    const code = this.generateRoomCode();
    const room = {
      id: code,
      code,
      name: this.requireText(input.name, '星球名', 32),
      description: this.optionalText(input.description, 200),
      tags: this.normalizeTags(input.tags),
      ownerId: owner.id,
      isPrivate: input.isPrivate === true,
      hidden: typeof input.hidden === 'boolean' ? input.hidden : input.isPrivate === true,
      ...(input.isPrivate === true ? { inviteToken: this.generateInviteToken() } : {}),
      isFixed: false,
      createdAt: new Date().toISOString(),
      lastMessageAt: null
    };
    this.applyPassword(room, !room.isPrivate && input.passwordEnabled === true, input.password);

    this.rooms.set(room.id, room);
    this.messages.set(room.id, []);
    if (persist) this.persist();
    return room;
  }

  updateRoom(roomId, input, user) {
    const room = this.requireOwnedRoom(roomId, user);
    return this.updateRoomRecord(room, input);
  }

  updateRoomAsAdmin(roomId, input) {
    const room = this.rooms.get(roomId);
    if (!room) throw new RoomRepositoryError('星球不存在', 'ROOM_NOT_FOUND');
    return this.updateRoomRecord(room, input);
  }

  updateRoomRecord(room, input) {
    this.requirePlanetRoom(room);
    const wasPrivate = room.isPrivate === true;
    const updated = {
      ...room,
      name: this.requireText(input.name, '星球名', 32),
      description: this.optionalText(input.description, 200),
      tags: this.normalizeTags(input.tags),
      isPrivate: input.isPrivate === true,
      hidden: typeof input.hidden === 'boolean' ? input.hidden : input.isPrivate === true,
      updatedAt: new Date().toISOString()
    };
    if (updated.isPrivate && !wasPrivate) updated.inviteToken = this.generateInviteToken();
    if (!updated.isPrivate) delete updated.inviteToken;
    this.applyPassword(updated, !updated.isPrivate && input.passwordEnabled === true, input.password);
    if (room.passwordSalt !== updated.passwordSalt) this.deletePasswordAccessRecords(room.id);
    if (wasPrivate && !updated.isPrivate) {
      updated.joinedKeys = this.getApprovedMemberRecords(room.id).map(r => r.requesterPublicKey);
      this.deleteRoomAccessRecords(room.id);
    }
    if (!wasPrivate && updated.isPrivate && !room.passwordHash) {
      for (const publicKey of room.joinedKeys || []) {
        const profile = this.resolveProfile?.({ publicKey });
        if (profile?.uuid && room.ownerId !== 'guest-' + profile.uuid) {
          this.grantRoomAccessByInvite(updated, { ...profile, id: 'guest-' + profile.uuid }, false);
        }
      }
      delete updated.joinedKeys;
    }
    this.rooms.set(room.id, updated);
    this.persist();
    return updated;
  }

  deleteRoom(roomId, user) {
    const room = this.requireOwnedRoom(roomId, user);
    return this.deleteRoomRecord(room);
  }

  deleteRoomAsAdmin(roomId) {
    const room = this.rooms.get(roomId);
    if (!room) throw new RoomRepositoryError('星球不存在', 'ROOM_NOT_FOUND');
    this.requirePlanetRoom(room);
    return this.deleteRoomRecord(room);
  }

  deleteRoomRecord(room) {
    this.publicTopics.detachRoom(room.id);
    for (const message of this.messages.get(room.id) || []) this.deleteStoredAttachment(message);
    this.rooms.delete(room.id);
    this.messages.delete(room.id);
    this.deleteRoomAccessRecords(room.id);
    this.deletePasswordAccessRecords(room.id);
    this.persist();
    return room;
  }

  verifyRoomAccess(roomId, password, options = {}) {
    const room = this.rooms.get(roomId);
    if (!room) throw new RoomRepositoryError('星球不存在', 'ROOM_NOT_FOUND');
    if (room.kind === 'direct') {
      this.requireDirectParticipant(roomId, options.user);
      if (room.removed?.includes(options.user.publicKey)) throw new Error('请先恢复联系');
      return room;
    }
    if (options.isAdmin !== true && room.ownerId !== options.user?.id) this.assertNotBanned(room, options.user);
    if (room.isPrivate) {
      if (!this.canViewRoom(room, options.user, options.isAdmin === true)) {
        const access = this.getRoomAccessState(room.id, options.user);
        const messages = {
          pending: ['访问申请正在等待创建人处理', 'ROOM_ACCESS_PENDING'],
          rejected: ['访问申请未通过，可以重新申请', 'ROOM_ACCESS_REJECTED'],
          exhausted: ['已达到 5 次申请上限', 'ROOM_ACCESS_EXHAUSTED']
        };
        const [message, code] = messages[access.status] || ['该私密星球需要申请后访问', 'ROOM_ACCESS_REQUIRED'];
        throw new RoomRepositoryError(message, code, { access });
      }
      return room;
    }
    if (options.isAdmin === true || room.ownerId === options.user?.id) return room;
    if (!room.passwordHash || !room.passwordSalt) return room;
    const requesterId = options.user?.id;
    const accessKey = requesterId ? this.accessKey(room.id, requesterId) : '';
    if (accessKey && this.passwordAccess.get(accessKey)?.passwordVersion === room.passwordSalt) return room;
    if (!password) throw new RoomRepositoryError('请输入星球密码', 'ROOM_PASSWORD_REQUIRED');
    if (!PASSWORD_PATTERN.test(password)) throw new RoomRepositoryError('密码必须是 2-4 位数字或字母', 'ROOM_PASSWORD_INVALID');
    const actual = scryptSync(password, room.passwordSalt, 32);
    const expected = Buffer.from(room.passwordHash, 'hex');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new RoomRepositoryError('星球密码错误', 'ROOM_PASSWORD_INVALID');
    }
    if (accessKey) {
      // Remember verification for this identity and password version, never the password itself.
      this.passwordAccess.set(accessKey, { roomId: room.id, requesterId, passwordVersion: room.passwordSalt });
      this.persist();
    }
    return room;
  }

  getRoomAccessState(roomId, user) {
    const record = user?.id ? this.roomAccess.get(this.accessKey(roomId, user.id)) : null;
    const attemptCount = Math.max(0, Math.min(ROOM_ACCESS_MAX_ATTEMPTS, Number(record?.attemptCount) || 0));
    let status = record?.status || 'none';
    if (status === 'rejected' && attemptCount >= ROOM_ACCESS_MAX_ATTEMPTS) status = 'exhausted';
    if (status === 'revoked') status = 'none';
    return { status, attemptCount, remainingAttempts: Math.max(0, ROOM_ACCESS_MAX_ATTEMPTS - attemptCount) };
  }

  requestRoomAccess(roomId, user, note = '') {
    const room = this.getRoomOrThrow(roomId);
    this.requirePlanetRoom(room);
    const requester = this.normalizeUser(user);
    if (!room.isPrivate) throw new RoomRepositoryError('公开星球无需申请', 'ROOM_ACCESS_NOT_REQUIRED');
    if (room.ownerId === requester.id || this.hasApprovedAccess(room.id, requester.id)) {
      throw new RoomRepositoryError('你已经拥有该星球的访问权限', 'ROOM_ACCESS_ALREADY_GRANTED');
    }

    const key = this.accessKey(room.id, requester.id);
    const current = this.roomAccess.get(key);
    if (current?.status === 'pending') throw new RoomRepositoryError('访问申请正在等待处理', 'ROOM_ACCESS_PENDING', { access: this.getRoomAccessState(room.id, requester) });
    const previousAttempts = current?.status === 'revoked' ? 0 : Number(current?.attemptCount) || 0;
    if (previousAttempts >= ROOM_ACCESS_MAX_ATTEMPTS) {
      throw new RoomRepositoryError('已达到 5 次申请上限', 'ROOM_ACCESS_EXHAUSTED', { access: this.getRoomAccessState(room.id, requester) });
    }

    const now = new Date().toISOString();
    const record = {
      id: current?.id || `access-${randomUUID()}`,
      roomId: room.id,
      requesterId: requester.id,
      requesterUserId: requester.userId,
      requesterPublicKey: requester.publicKey,
      requesterName: requester.name,
      requesterAvatarUrl: requester.avatarUrl,
      status: 'pending',
      source: 'request',
      attemptCount: previousAttempts + 1,
      createdAt: current?.createdAt || now,
      requestedAt: now,
      updatedAt: now
    };
    delete record.decidedAt;
    delete record.decidedBy;
    record.note = this.optionalText(note, 120);
    this.roomAccess.set(key, record);
    this.persist();
    return record;
  }

  decideRoomAccess(roomId, requesterId, decision, actor, options = {}) {
    const room = this.requireManagedRoom(roomId, actor, options.isAdmin === true);
    if (!['approved', 'rejected'].includes(decision)) throw new RoomRepositoryError('申请处理操作无效', 'ROOM_ACCESS_DECISION_INVALID');
    const key = this.managementAccessKey(room.id, requesterId);
    const current = this.roomAccess.get(key);
    if (!current || current.status !== 'pending') throw new RoomRepositoryError('待处理的申请不存在', 'ROOM_ACCESS_REQUEST_NOT_FOUND');
    const now = new Date().toISOString();
    const updated = {
      ...current,
      status: decision,
      source: 'request',
      decidedAt: now,
      decidedBy: options.isAdmin === true ? `admin:${options.adminId || 'super'}` : actor.id,
      updatedAt: now
    };
    if (decision === 'approved') this.startMembership(room, current.requesterPublicKey);
    updated.applicantRead = false;
    updated.applicantDismissed = false;
    this.roomAccess.set(key, updated);
    this.persist();
    return { room, record: updated };
  }

  revokeRoomAccess(roomId, requesterId, actor, options = {}) {
    const room = this.requireManagedRoom(roomId, actor, options.isAdmin === true);
    const key = this.managementAccessKey(room.id, requesterId);
    const current = this.roomAccess.get(key);
    if (!current || current.status !== 'approved') throw new RoomRepositoryError('已授权成员不存在', 'ROOM_ACCESS_MEMBER_NOT_FOUND');
    const now = new Date().toISOString();
    const updated = { ...current, status: 'revoked', attemptCount: 0, decidedAt: now, decidedBy: options.isAdmin === true ? `admin:${options.adminId || 'super'}` : actor.id, updatedAt: now };
    this.roomAccess.set(key, updated);
    this.persist();
    return { room, record: updated };
  }

  getRoomAccessManagement(roomId, actor, options = {}) {
    const room = this.requireManagedRoom(roomId, actor, options.isAdmin === true);
    const records = this.getRoomAccessRecords(room.id).map((record) => this.toPublicAccessRecord(record));
    return {
      roomId: room.id,
      ...(room.isPrivate ? { inviteToken: room.inviteToken } : {}),
      applications: records.filter((record) => record.status !== 'approved'),
      members: records.filter((record) => record.status === 'approved'),
      pendingCount: records.filter((record) => record.status === 'pending').length
    };
  }

  rotateInviteToken(roomId, user) {
    const room = this.requireOwnedRoom(roomId, user);
    if (!room.isPrivate) throw new RoomRepositoryError('只有私密星球需要邀请链接', 'ROOM_INVITE_NOT_REQUIRED');
    const updated = { ...room, inviteToken: this.generateInviteToken(), updatedAt: new Date().toISOString() };
    this.rooms.set(room.id, updated);
    this.persist();
    return updated.inviteToken;
  }

  updateAnnouncement(roomId, text, actor, options = {}) {
    return this.updateGovernanceText(roomId, 'announcement', text, 500, actor, options);
  }

  updateRules(roomId, text, actor, options = {}) {
    return this.updateGovernanceText(roomId, 'rules', text, 2000, actor, options);
  }

  updateGovernanceText(roomId, field, text, maxLength, actor, options = {}) {
    const room = this.requireManagedRoom(roomId, actor, options.isAdmin === true);
    if (typeof text !== 'string') throw new RoomRepositoryError('内容无效', 'ROOM_GOVERNANCE_INVALID');
    const value = text.replace(/\r\n/g, '\n').trim();
    if (value.length > maxLength) {
      throw new RoomRepositoryError(`${field === 'rules' ? '群规' : '公告'}不能超过 ${maxLength} 个字符`, 'ROOM_GOVERNANCE_TOO_LONG');
    }
    const now = new Date().toISOString();
    const updated = { ...room, updatedAt: now };
    if (value) updated[field] = { text: value, updatedAt: now, updatedBy: actor?.id || 'admin' };
    else delete updated[field];
    this.rooms.set(room.id, updated);
    this.persist();
    return updated;
  }

  getPinnedMessages(room) {
    const ids = Array.isArray(room.pinnedMessageIds) ? room.pinnedMessageIds : [];
    const roomMessages = this.messages.get(room.id) || [];
    return ids
      .map((id) => roomMessages.find((message) => message.id === id))
      .filter(Boolean)
      .map((message) => ({
        id: message.id,
        senderName: message.senderName,
        type: message.type,
        content: message.type === 'game' ? '[游戏]' : String(message.content || message.attachment?.name || '').slice(0, 80),
        timestamp: message.timestamp
      }));
  }

  pinMessage(roomId, messageId, actor, options = {}) {
    const room = this.requireManagedRoom(roomId, actor, options.isAdmin === true);
    const message = (this.messages.get(room.id) || []).find((item) => item.id === messageId);
    if (!message || String(message.id).startsWith('welcome-')) throw new RoomRepositoryError('消息不存在或已被删除', 'MESSAGE_NOT_FOUND');
    const current = Array.isArray(room.pinnedMessageIds) ? room.pinnedMessageIds : [];
    if (current.includes(messageId)) return room;
    if (current.length >= MAX_PINNED_MESSAGES) {
      throw new RoomRepositoryError(`最多置顶 ${MAX_PINNED_MESSAGES} 条消息，请先取消一条`, 'ROOM_PIN_LIMIT');
    }
    const updated = { ...room, pinnedMessageIds: [messageId, ...current], updatedAt: new Date().toISOString() };
    this.rooms.set(room.id, updated);
    this.persist();
    return updated;
  }

  unpinMessage(roomId, messageId, actor, options = {}) {
    const room = this.requireManagedRoom(roomId, actor, options.isAdmin === true);
    const current = Array.isArray(room.pinnedMessageIds) ? room.pinnedMessageIds : [];
    if (!current.includes(messageId)) return room;
    const updated = { ...room, pinnedMessageIds: current.filter((id) => id !== messageId), updatedAt: new Date().toISOString() };
    this.rooms.set(room.id, updated);
    this.persist();
    return updated;
  }

  assertNotBanned(room, user) {
    const bans = room.bans;
    if (!bans || !user?.id) return;
    const expiresAt = Number(bans[user.id]);
    if (!expiresAt) return;
    if (expiresAt <= Date.now()) {
      const rest = { ...bans };
      delete rest[user.id];
      this.rooms.set(room.id, { ...room, bans: rest });
      return;
    }
    throw new RoomRepositoryError('你已被移出该星球，请稍后再试', 'ROOM_BANNED', { expiresAt });
  }

  /**
   * Removes a member's right to stay in the room. Private rooms revoke the approval,
   * password rooms drop the remembered password verification, and plain public rooms
   * use a short ban because there is no membership record to revoke.
   */
  kickMember(roomId, targetId, actor, options = {}) {
    const room = this.requireManagedRoom(roomId, actor, options.isAdmin === true);
    if (!targetId || targetId === room.ownerId) throw new RoomRepositoryError('不能移出星球创建者', 'ROOM_KICK_FORBIDDEN');
    if (targetId === actor?.id) throw new RoomRepositoryError('不能移出自己', 'ROOM_KICK_FORBIDDEN');
    let mode;
    if (room.isPrivate) {
      const key = this.accessKey(room.id, targetId);
      const current = this.roomAccess.get(key);
      if (current?.status === 'approved') {
        const now = new Date().toISOString();
        this.roomAccess.set(key, { ...current, status: 'revoked', attemptCount: 0, decidedAt: now, decidedBy: options.isAdmin === true ? `admin:${options.adminId || 'super'}` : actor.id, updatedAt: now });
      }
      mode = 'revoked';
    } else {
      this.passwordAccess.delete(this.accessKey(room.id, targetId));
      const profile = this.resolveProfile?.({ uuid: targetId.replace(/^guest-/, '') });
      room.joinedKeys = room.joinedKeys?.filter(key => key !== profile?.publicKey);
      const expiresAt = Date.now() + ROOM_KICK_BAN_MS;
      this.rooms.set(room.id, { ...room, bans: { ...(room.bans || {}), [targetId]: expiresAt } });
      mode = 'banned';
    }
    this.persist();
    return { room: this.rooms.get(room.id), mode };
  }

  getApprovedMemberRecords(roomId) {
    return this.getRoomAccessRecords(roomId).filter((record) => record.status === 'approved');
  }

  listAllRoomAccess() {
    return [...this.roomAccess.values()]
      .filter((record) => this.rooms.has(record.roomId))
      .map((record) => ({ ...this.toPublicAccessRecord(record), room: this.toPublicRoom(this.rooms.get(record.roomId)) }))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }

  getHistory(roomId, options = {}) {
    if (!this.rooms.has(roomId)) throw new RoomRepositoryError('星球不存在', 'ROOM_NOT_FOUND');
    const limit = Math.max(1, Math.min(Number(options.limit) || 50, 50));
    const before = Number(options.before) || Number.POSITIVE_INFINITY;
    const all = (this.messages.get(roomId) || []).filter((message) => message.timestamp < before).sort((a, b) => a.timestamp - b.timestamp);
    const page = all.slice(-limit);
    return { messages: page.map((message) => this.toPublicMessage(message, options.user)), hasMore: all.length > page.length, before: page.length > 0 ? page[0].timestamp : null };
  }

  addMessage(roomId, user, input) {
    if (!this.rooms.has(roomId)) throw new RoomRepositoryError('星球不存在', 'ROOM_NOT_FOUND');
    if (this.rooms.get(roomId).kind === 'direct') this.requireDirectParticipant(roomId, user);
    if (input?.type === 'game') throw new RoomRepositoryError('请通过小游戏入口发起游戏', 'GAME_CREATE_REQUIRED');
    if (input?.type === 'poll' || input?.type === 'poll-result') throw new RoomRepositoryError('请通过投票入口发起投票', 'POLL_CREATE_REQUIRED');
    const sender = this.normalizeUser(user);
    const type = ['text', 'image', 'gif', 'file'].includes(input?.type) ? input.type : 'text';
    const content = type === 'text' ? this.requireText(input?.content, '消息', 4000) : this.optionalText(input?.content, 4000);
    const attachment = type === 'text' ? undefined : this.normalizeAttachment(input?.attachment, type);
    const replyTo = this.resolveReplyTo(roomId, sender, input?.replyToId);
    const clientMessageId = input?.clientMessageId;
    const trackRetry = this.rooms.get(roomId).kind === 'direct' && typeof clientMessageId === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(clientMessageId);
    const message = {
      id: `msg-${randomUUID()}`,
      roomId,
      senderId: sender.userId,
      senderKey: sender.publicKey,
      senderName: sender.name,
      ...(sender.avatarUrl ? { senderAvatar: sender.avatarUrl } : {}),
      type,
      content,
      ...(attachment ? { attachment } : {}),
      ...(replyTo ? { replyTo } : {}),
      ...(trackRetry ? { clientMessageId } : {}),
      timestamp: Date.now()
    };
    return this.storeMessage(message);
  }

  storeMessage(message) {
    const { roomId } = message;
    const roomMessages = this.messages.get(roomId) || [];
    // Strictly increasing timestamps keep pagination and read cursors lossless.
    const room = this.rooms.get(roomId);
    message.timestamp = Math.max(message.timestamp, (room.lastMessageTimestamp || roomMessages.at(-1)?.timestamp || 0) + 1);
    roomMessages.push(message);
    if (this.rooms.get(roomId)?.kind !== 'direct') this.trimRoomMessages(roomMessages, new Set([message.id]));
    this.messages.set(roomId, roomMessages);
    this.rooms.set(roomId, { ...room, lastMessageTimestamp: message.timestamp, lastMessageAt: new Date(message.timestamp).toISOString() });
    this.persist();
    return this.toPublicMessage(message);
  }

  trimRoomMessages(roomMessages, retainedIds = new Set()) {
    // 保留进行中的投票及刚写入的消息，避免历史截断导致投票失效或无法结算。
    // 其余消息按 5,000 条上限淘汰；活跃投票本身超过上限时允许暂时超出。
    let excess = roomMessages.length - 5000;
    if (excess <= 0) return;
    for (let index = 0; index < roomMessages.length && excess > 0;) {
      if (retainedIds.has(roomMessages[index].id) || (roomMessages[index].type === 'poll' && roomMessages[index].poll?.status === 'open')) {
        index += 1;
      } else {
        roomMessages.splice(index, 1);
        excess -= 1;
      }
    }
  }

  getStoredMessage(roomId, messageId) {
    return (this.messages.get(roomId) || []).find((message) => message.id === messageId) || null;
  }

  createPoll(roomId, user, input) {
    const room = this.getRoomOrThrow(roomId);
    if (room.kind === 'direct') this.requireDirectParticipant(roomId, user);
    const sender = this.normalizeUser(user);
    const question = this.requirePollText(input?.question, '问题', 200, 'POLL_QUESTION_INVALID');
    if (!Array.isArray(input?.options) || input.options.length < 2 || input.options.length > 10) {
      throw new RoomRepositoryError('请设置 2–10 个投票选项', 'POLL_OPTIONS_INVALID');
    }
    const texts = input.options.map((text) => this.requirePollText(text, '选项', 100, 'POLL_OPTIONS_INVALID'));
    if (new Set(texts).size !== texts.length) throw new RoomRepositoryError('投票选项不能重复', 'POLL_OPTIONS_INVALID');
    const now = Date.now();
    const deadlineAt = input.deadlineAt;
    if (deadlineAt !== undefined && (typeof deadlineAt !== 'number' || !Number.isSafeInteger(deadlineAt) || deadlineAt <= now || deadlineAt > 8.64e15)) {
      throw new RoomRepositoryError('截止时间必须是未来的有效时间', 'POLL_DEADLINE_INVALID');
    }
    const poll = {
      question,
      options: texts.map((text) => ({ id: `option-${randomUUID()}`, text, count: 0 })),
      status: 'open',
      totalVotes: 0,
      ...(deadlineAt !== undefined ? { deadlineAt } : {})
    };
    const message = {
      id: `msg-${randomUUID()}`,
      roomId,
      senderId: sender.userId,
      senderKey: sender.publicKey,
      senderName: sender.name,
      ...(sender.avatarUrl ? { senderAvatar: sender.avatarUrl } : {}),
      type: 'poll',
      content: this.summarizePoll(poll),
      poll,
      pollRevision: 0,
      _pollPrivate: { hostId: sender.id, votes: {} },
      timestamp: now
    };
    this.storeMessage(message);
    return this.toPublicMessage(message, sender);
  }

  requirePollText(value, fieldName, maxLength, code) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text || Array.from(text).length > maxLength || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) {
      throw new RoomRepositoryError(`${fieldName}需要 1–${maxLength} 个字符`, code);
    }
    return text;
  }

  requirePollMessage(roomId, messageId) {
    this.getRoomOrThrow(roomId);
    const message = this.getStoredMessage(roomId, messageId);
    if (!message || message.type !== 'poll' || !message.poll) throw new RoomRepositoryError('投票不存在或已被删除', 'POLL_NOT_FOUND');
    return message;
  }

  getPoll(roomId, messageId, user) {
    this.getRoomOrThrow(roomId);
    // 原卡片被历史截断后，仍可通过其 ID 打开群里的最终结果快照。
    const message = this.getStoredMessage(roomId, messageId) || (this.messages.get(roomId) || []).find((entry) => entry.type === 'poll-result' && entry.pollSourceId === messageId);
    if (message?.type === 'poll-result' && message.poll) {
      const source = this.getStoredMessage(roomId, message.pollSourceId);
      return this.toPublicMessage(source?.type === 'poll' ? source : message, user);
    }
    return this.toPublicMessage(this.requirePollMessage(roomId, messageId), user);
  }

  votePoll(roomId, messageId, user, input) {
    const actor = this.normalizeUser(user);
    const message = this.requirePollMessage(roomId, messageId);
    if (message.poll.status !== 'open' || (message.poll.deadlineAt !== undefined && message.poll.deadlineAt <= Date.now())) {
      throw new RoomRepositoryError('投票已结束，不能再修改答案', 'POLL_CLOSED');
    }
    const optionId = input?.optionId;
    if (typeof optionId !== 'string' || !message.poll.options.some((option) => option.id === optionId)) {
      throw new RoomRepositoryError('请选择有效的投票选项', 'POLL_OPTION_INVALID');
    }
    const previousVotes = message._pollPrivate?.votes || {};
    if (Object.hasOwn(previousVotes, actor.id) && previousVotes[actor.id] === optionId) return this.toPublicMessage(message, actor);
    const votes = { ...previousVotes, [actor.id]: optionId };
    const counts = new Map(message.poll.options.map((option) => [option.id, 0]));
    for (const selected of Object.values(votes)) {
      if (counts.has(selected)) counts.set(selected, counts.get(selected) + 1);
    }
    const updated = {
      ...message,
      poll: { ...message.poll, options: message.poll.options.map((option) => ({ ...option, count: counts.get(option.id) })), totalVotes: [...counts.values()].reduce((total, count) => total + count, 0) },
      pollRevision: (Number(message.pollRevision) || 0) + 1,
      _pollPrivate: { ...message._pollPrivate, votes }
    };
    const roomMessages = this.messages.get(roomId);
    roomMessages[roomMessages.indexOf(message)] = updated;
    this.persist();
    return this.toPublicMessage(updated, actor);
  }

  closePoll(roomId, messageId, user) {
    const actor = this.normalizeUser(user);
    const message = this.requirePollMessage(roomId, messageId);
    if (message._pollPrivate?.hostId !== actor.id) throw new RoomRepositoryError('只有发起人可以结束投票', 'POLL_HOST_REQUIRED');
    const now = Date.now();
    const reason = message.poll.deadlineAt !== undefined && message.poll.deadlineAt <= now ? 'deadline' : 'manual';
    return this.finishPoll(message, reason, now, actor);
  }

  closeExpiredPolls(now = Date.now()) {
    const candidates = [];
    const retainedIds = new Set();
    for (const roomMessages of this.messages.values()) {
      for (const message of roomMessages) {
        if (message.type === 'poll' && message.poll?.status === 'open' && message.poll.deadlineAt !== undefined && message.poll.deadlineAt <= now) {
          candidates.push(message);
          retainedIds.add(message.id);
          retainedIds.add(`poll-result-${message.id}`);
        }
      }
    }
    // 整轮结算共享保留集合，保证后续结算不会在广播前淘汰前面的原卡片或结果。
    return candidates.map((message) => this.finishPoll(message, 'deadline', now, undefined, retainedIds));
  }

  finishPoll(message, reason, now, user, retainedIds = new Set()) {
    const roomMessages = this.messages.get(message.roomId);
    const created = message.poll.status === 'open';
    const updated = created ? {
      ...message,
      poll: { ...message.poll, status: 'closed', closedAt: reason === 'deadline' ? message.poll.deadlineAt : now, closeReason: reason },
      pollRevision: (Number(message.pollRevision) || 0) + 1,
      _pollPrivate: { ...message._pollPrivate, resultTimestamp: now }
    } : message;
    updated.content = this.summarizePoll(updated.poll);
    const resultId = `poll-result-${message.id}`;
    const resultMessage = this.getStoredMessage(message.roomId, resultId) || {
      id: resultId,
      roomId: message.roomId,
      senderId: message.senderId,
      senderKey: message.senderKey,
      senderName: message.senderName,
      ...(message.senderAvatar ? { senderAvatar: message.senderAvatar } : {}),
      type: 'poll-result',
      content: this.summarizePoll(updated.poll, true),
      poll: { ...updated.poll, options: updated.poll.options.map((option) => ({ ...option })) },
      pollRevision: updated.pollRevision,
      pollSourceId: message.id,
      timestamp: updated._pollPrivate?.resultTimestamp ?? updated.poll.closedAt
    };
    if (created) {
      // 先同步更新原卡片并追加结果，再统一持久化，避免并发操作重复结算。
      roomMessages[roomMessages.indexOf(message)] = updated;
      if (!roomMessages.some((entry) => entry.id === resultId)) roomMessages.push(resultMessage);
      retainedIds.add(updated.id);
      retainedIds.add(resultId);
      this.trimRoomMessages(roomMessages, retainedIds);
      const room = this.rooms.get(message.roomId);
      this.rooms.set(message.roomId, { ...room, lastMessageAt: new Date(Math.max(Date.parse(room.lastMessageAt) || 0, resultMessage.timestamp)).toISOString() });
      this.persist();
    }
    return { message: this.toPublicMessage(updated, user), resultMessage: this.toPublicMessage(resultMessage, user), created };
  }

  summarizePoll(poll, isResult = false) {
    return `${isResult ? '📊 投票结果' : poll.status === 'closed' ? '📊 投票已结束' : '📊 发起投票'}：${poll.question}`;
  }

  resolveReplyTo(roomId, user, messageId) {
    if (messageId === undefined || messageId === null) return undefined;
    if (typeof messageId !== 'string' || !messageId || messageId.length > 100) {
      throw new RoomRepositoryError('要回复的消息无效', 'REPLY_INVALID');
    }
    const source = (this.messages.get(roomId) || []).find((message) => message.id === messageId);
    if (!source) throw new RoomRepositoryError('要回复的消息不存在或已被删除', 'REPLY_NOT_FOUND');
    if (source.senderKey === user.publicKey || (!source.senderKey && source.senderId === user.userId)) {
      throw new RoomRepositoryError('请选择其他人的消息进行快速回复', 'REPLY_SELF_NOT_ALLOWED');
    }
    const content = source.type === 'game'
      ? this.summarizeGame(source.game)
      : source.content || ({ image: '[图片]', gif: '[表情]', file: `[文件] ${source.attachment?.name || ''}` }[source.type] || '');
    return { id: source.id, senderName: source.senderName, content: Array.from(content).slice(0, 160).join(''), type: source.type };
  }

  expireStickRaces(now = Date.now()) {
    let changed = false;
    for (const messages of this.messages.values()) {
      for (const message of messages) {
        if (message._gamePrivate?.race && message.timestamp + TTL <= now) {
          delete message._gamePrivate.race;
          changed = true;
        }
      }
    }
    if (changed) this.persist();
  }

  readStickRace(roomId, id, user) {
    const room = this.requireDirectParticipant(roomId, user);
    const record = this.getStoredMessage(roomId, id);
    if (room.removed?.length || !record?._gamePrivate?.race || record.timestamp + TTL <= Date.now()) {
      throw new RoomRepositoryError('挑战已失效或被撤回', 'RACE_GONE');
    }
    return { race: record._gamePrivate.race, name: record.senderName, expires: record.timestamp + TTL };
  }

  createGame(roomId, user, input, options = {}) {
    const room = this.getRoomOrThrow(roomId);
    if (room.kind === 'direct') {
      this.requireDirectParticipant(roomId, user);
      if (input?.kind === 'imposter') throw new Error('此游戏需要更多参与者');
    }
    const sender = this.normalizeUser(user);
    let game;
    const privateState = { hostId: sender.id };
    switch (input?.kind) {
      case 'dice':
        game = { kind: 'dice', value: randomInt(1, 7) };
        break;
      case 'rps':
        privateState.hostChoice = this.requireRpsChoice(input.choice);
        game = { kind: 'rps', status: 'waiting' };
        break;
      case 'draw': {
        const answer = this.requireGameText(input.word, '答案', 12);
        if (Array.from(answer).length < 2) throw new RoomRepositoryError('答案需要 2–12 个字符', 'GAME_ANSWER_INVALID');
        privateState.answer = answer;
        game = { kind: 'draw', status: 'playing', strokes: this.normalizeDrawing(input.strokes), wordLength: Array.from(answer).length, guesses: [] };
        break;
      }
      case 'score':
        if (input.game === 'stick' && input.race) {
          if (room.kind !== 'direct' || room.removed?.length || room.scope === 'self') {
            throw new RoomRepositoryError('请选择好友单聊', 'RACE_DIRECT_ONLY');
          }
          const race = verifyRace(input.race);
          if (!race) throw new RoomRepositoryError('无法复现十桥成绩，请重新挑战', 'RACE_INVALID');
          privateState.race = race;
          game = { kind: 'score', game: 'stick', score: 0, raceTime: race.time };
        } else {
          game = this.normalizeScore(input);
        }
        break;
      case 'imposter': {
        const created = createImposter(sender, input);
        game = created.game;
        Object.assign(privateState, created.privateState);
        break;
      }
      default:
        throw new RoomRepositoryError('不支持的小游戏', 'GAME_KIND_INVALID');
    }
    if (!options.skipRateLimit) this.requireGameRate(sender.id, 'create', GAME_CREATE_INTERVAL_MS);
    return this.storeMessage({
      id: `msg-${randomUUID()}`,
      roomId,
      senderId: sender.userId,
      senderKey: sender.publicKey,
      senderName: sender.name,
      ...(sender.avatarUrl ? { senderAvatar: sender.avatarUrl } : {}),
      type: 'game',
      content: this.summarizeGame(game),
      game,
      gameRevision: 0,
      _gamePrivate: privateState,
      timestamp: Date.now()
    });
  }

  actOnGame(roomId, messageId, user, input) {
    this.getRoomOrThrow(roomId);
    const actor = this.normalizeUser(user);
    const roomMessages = this.messages.get(roomId) || [];
    const index = roomMessages.findIndex((message) => message.id === messageId && message.type === 'game');
    if (index < 0) throw new RoomRepositoryError('游戏不存在或已被删除', 'GAME_NOT_FOUND');
    const message = roomMessages[index];
    const privateState = message._gamePrivate || {};
    const isHost = privateState.hostId ? privateState.hostId === actor.id : message.senderKey === actor.publicKey;
    let game = { ...message.game };

    if (game.kind === 'rps') {
      if (game.status !== 'waiting') throw new RoomRepositoryError('这轮猜拳已经结束', 'GAME_ENDED');
      if (input?.action === 'finish') {
        if (!isHost) throw new RoomRepositoryError('只有发起人可以取消这轮猜拳', 'GAME_HOST_REQUIRED');
        game.status = 'cancelled';
      } else if (input?.action === 'join') {
        if (isHost) throw new RoomRepositoryError('等另一位星友来应战吧', 'GAME_SELF_JOIN');
        const hostChoice = this.requireRpsChoice(privateState.hostChoice);
        const choice = this.requireRpsChoice(input.choice);
        const winner = choice === hostChoice ? 'draw' : ({ rock: 'scissors', paper: 'rock', scissors: 'paper' }[hostChoice] === choice ? 'host' : 'guest');
        game = { ...game, status: 'completed', guest: { userId: actor.userId, publicKey: actor.publicKey, name: actor.name, choice }, winner };
      } else {
        throw new RoomRepositoryError('猜拳操作无效', 'GAME_ACTION_INVALID');
      }
    } else if (game.kind === 'draw') {
      if (game.status !== 'playing') throw new RoomRepositoryError('这轮你画我猜已经结束', 'GAME_ENDED');
      if (input?.action === 'finish') {
        if (!isHost) throw new RoomRepositoryError('只有画画的人可以揭晓答案', 'GAME_HOST_REQUIRED');
        game.status = 'completed';
      } else if (input?.action === 'guess') {
        if (isHost) throw new RoomRepositoryError('把答案留给其他星友来猜吧', 'GAME_SELF_GUESS');
        const guess = this.requireGameText(input.guess, '猜测', 40);
        this.requireGameRate(actor.id, 'guess', GAME_GUESS_INTERVAL_MS);
        const correct = this.normalizeGuess(guess) === this.normalizeGuess(privateState.answer);
        const entry = { userId: actor.userId, publicKey: actor.publicKey, name: actor.name, text: guess, correct, timestamp: Date.now() };
        game.guesses = [...(game.guesses || []), entry].slice(-20);
        if (correct) {
          game.status = 'completed';
          game.winnerName = actor.name;
        }
      } else {
        throw new RoomRepositoryError('你画我猜操作无效', 'GAME_ACTION_INVALID');
      }
    } else if (game.kind === 'imposter') {
      if (['clue', 'vote', 'guess'].includes(input?.action)) this.requireGameRate(actor.id, 'imposter', GAME_GUESS_INTERVAL_MS);
      let next;
      try {
        next = actImposter(game, privateState, actor, input || {});
      } catch (error) {
        if (error instanceof ImposterError) throw new RoomRepositoryError(error.message, error.code);
        throw error;
      }
      const updated = { ...message, game: next.game, _gamePrivate: next.privateState, gameRevision: (Number(message.gameRevision) || 0) + 1, content: this.summarizeGame(next.game) };
      roomMessages[index] = updated;
      this.persist();
      return this.toPublicMessage(updated);
    } else {
      throw new RoomRepositoryError('这个游戏没有可执行的操作', 'GAME_ACTION_INVALID');
    }

    // This synchronous replacement makes simultaneous socket actions observe the
    // latest status before they can claim the same game or reveal it twice.
    const updated = { ...message, game, gameRevision: (Number(message.gameRevision) || 0) + 1, content: this.summarizeGame(game) };
    roomMessages[index] = updated;
    this.persist();
    return this.toPublicMessage(updated);
  }

  /** 只回给请求者本人的卧底词身份牌，不广播。 */
  peekGame(roomId, messageId, user) {
    this.getRoomOrThrow(roomId);
    const actor = this.normalizeUser(user);
    const message = (this.messages.get(roomId) || []).find((item) => item.id === messageId && item.type === 'game');
    if (!message) throw new RoomRepositoryError('游戏不存在或已被删除', 'GAME_NOT_FOUND');
    if (message.game?.kind !== 'imposter') throw new RoomRepositoryError('这个游戏没有身份牌', 'GAME_ACTION_INVALID');
    try {
      return peekImposter(message.game, message._gamePrivate || {}, actor);
    } catch (error) {
      if (error instanceof ImposterError) throw new RoomRepositoryError(error.message, error.code);
      throw error;
    }
  }

  normalizeScore(input) {
    if (!SCORE_GAMES.includes(input?.game)) throw new RoomRepositoryError('不支持的成绩', 'GAME_SCORE_INVALID');
    const int = (value, min, max) => {
      if (!Number.isInteger(value) || value < min || value > max) throw new RoomRepositoryError('成绩数据无效', 'GAME_SCORE_INVALID');
      return value;
    };
    const optionalRank = Number.isInteger(input?.rank) && input.rank >= 1 && input.rank <= 999999 ? { rank: input.rank } : {};
    if (input.game === 'meow') {
      return { kind: 'score', game: 'meow', level: int(input.level, 1, 9999), seconds: int(input.seconds, 1, 86400), ...optionalRank };
    }
    if (input.game === 'pool') {
      const mode = input?.mode === 'pvp' ? 'pvp' : 'ai';
      const outcome = input?.outcome === 'loss' ? 'loss' : 'win';
      const winnerName = typeof input?.winnerName === 'string'
        ? input.winnerName.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24)
        : '';
      const scoreText = typeof input?.scoreText === 'string'
        ? input.scoreText.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 24)
        : '';
      return {
        kind: 'score',
        game: 'pool',
        mode,
        outcome,
        ...(winnerName ? { winnerName } : {}),
        ...(scoreText ? { scoreText } : {})
      };
    }
    return { kind: 'score', game: input.game, score: int(input.score, 0, 9999999), ...optionalRank };
  }

  requireRpsChoice(choice) {
    if (!RPS_CHOICES.includes(choice)) throw new RoomRepositoryError('请选择石头、剪刀或布', 'GAME_CHOICE_INVALID');
    return choice;
  }

  requireGameText(value, fieldName, maxLength) {
    const text = typeof value === 'string' ? value.trim().normalize('NFKC') : '';
    if (!text || Array.from(text).length > maxLength || /[\u0000-\u001f\u007f]/.test(text)) {
      throw new RoomRepositoryError(`${fieldName}需要 1–${maxLength} 个可见字符`, 'GAME_TEXT_INVALID');
    }
    return text;
  }

  normalizeGuess(value) {
    return typeof value === 'string' ? value.normalize('NFKC').replace(/\s+/gu, '').toLowerCase() : '';
  }

  normalizeDrawing(input) {
    if (!Array.isArray(input) || input.length === 0 || input.length > 120) {
      throw new RoomRepositoryError('请先画几笔，最多支持 120 条笔迹', 'GAME_DRAWING_INVALID');
    }
    let pointCount = 0;
    return input.map((stroke) => {
      if (!stroke || !/^#[0-9a-f]{6}$/i.test(stroke.color) || typeof stroke.width !== 'number' || !Number.isFinite(stroke.width) || stroke.width < 1 || stroke.width > 16 || !Array.isArray(stroke.points) || !stroke.points.length || stroke.points.length > 500) {
        throw new RoomRepositoryError('画笔信息无效，请重新绘制', 'GAME_DRAWING_INVALID');
      }
      pointCount += stroke.points.length;
      if (pointCount > 12000) throw new RoomRepositoryError('画面太复杂了，请简化后再发起', 'GAME_DRAWING_TOO_LARGE');
      return {
        color: stroke.color.toLowerCase(),
        width: stroke.width,
        points: stroke.points.map((point) => {
          if (!point || !['x', 'y'].every((key) => typeof point[key] === 'number' && Number.isFinite(point[key]) && point[key] >= 0 && point[key] <= 1)) {
            throw new RoomRepositoryError('笔迹坐标无效，请重新绘制', 'GAME_DRAWING_INVALID');
          }
          return { x: Math.round(point.x * 10000) / 10000, y: Math.round(point.y * 10000) / 10000 };
        })
      };
    });
  }

  requireGameRate(userId, action, interval) {
    const now = Date.now();
    const key = `${action}:${userId}`;
    if (now - (this.gameActivity.get(key) ?? Number.NEGATIVE_INFINITY) < interval) {
      throw new RoomRepositoryError(action === 'guess' ? '慢一点，再想想下一次猜测吧' : '稍等一下，再发起新游戏吧', 'GAME_RATE_LIMITED');
    }
    this.gameActivity.set(key, now);
    if (this.gameActivity.size > 10000) {
      for (const [entry, timestamp] of this.gameActivity) {
        if (now - timestamp > Math.max(GAME_CREATE_INTERVAL_MS, GAME_GUESS_INTERVAL_MS)) this.gameActivity.delete(entry);
      }
    }
  }

  summarizeGame(game) {
    if (game?.kind === 'dice') return `🎲 掷出了 ${game.value} 点`;
    if (game?.kind === 'rps') return game.status === 'waiting' ? '✊ 发起了猜拳挑战' : game.status === 'cancelled' ? '✊ 猜拳已取消' : '✊ 猜拳结果已揭晓';
    if (game?.kind === 'draw') return game.status === 'playing' ? '🎨 来猜猜我画的是什么' : '🎨 你画我猜答案已揭晓';
    if (game?.kind === 'score') {
      if (game.game === 'meow') return `🐱 一只猫一格 · 通关第 ${game.level} 关`;
      if (game.game === 'blocks') return `🧱 落一块 · ${game.score} 分`;
      if (game.game === 'stick' && game.raceTime) return `🌉 星桥追影 · 十桥 ${(game.raceTime / 100).toFixed(2)} 秒`;
      if (game.game === 'stick') return `🌉 星桥 · ${game.score} 分`;
      if (game.game === 'orbit') return `🪐 双轨跃迁 · ${game.score} 分`;
      if (game.game === 'arena') return `🎯 霓虹特工 · ${game.score} 分`;
      if (game.game === 'pool') return game.winnerName ? `🎱 中式八球 · ${game.winnerName} 获胜` : '🎱 中式八球 · 获胜';
      return '[战绩]';
    }
    if (game?.kind === 'imposter') return summarizeImposter(game);
    return '[小游戏]';
  }

  toPublicMessage(message, user) {
    // Use an allowlist for every response, including history and administrative
    // deletions. Private game choices and stable browser IDs stay on the server.
    const output = {
      id: message.id,
      roomId: message.roomId,
      senderId: message.senderId,
      senderKey: message.senderKey,
      senderName: message.senderName,
      ...(message.senderAvatar ? { senderAvatar: message.senderAvatar } : {}),
      type: message.type,
      content: message.type === 'game' ? this.summarizeGame(message.game) : message.content,
      timestamp: message.timestamp
    };
    if (message.bottle) output.bottle = { body: message.bottle.body, reply: message.bottle.reply };
    if (message.attachment) {
      const { url, name, size, mimeType } = message.attachment;
      output.attachment = { url, name, size, mimeType };
    }
    if (message.replyTo) {
      const { id, senderName, content, type } = message.replyTo;
      output.replyTo = { id, senderName, content, type };
    }
    if ((message.type === 'poll' || message.type === 'poll-result') && message.poll) {
      const poll = message.poll;
      output.pollRevision = Number(message.pollRevision) || 0;
      if (message.type === 'poll-result') output.pollSourceId = message.pollSourceId;
      output.poll = {
        question: poll.question,
        options: poll.options.map(({ id, text, count }) => ({ id, text, count })),
        status: poll.status,
        totalVotes: poll.totalVotes,
        ...(poll.deadlineAt !== undefined ? { deadlineAt: poll.deadlineAt } : {}),
        ...(poll.closedAt !== undefined ? { closedAt: poll.closedAt } : {}),
        ...(poll.closeReason ? { closeReason: poll.closeReason } : {})
      };
      const source = message.type === 'poll-result' ? this.getStoredMessage(message.roomId, message.pollSourceId) : message;
      const votes = source?._pollPrivate?.votes;
      if (user?.id && votes && Object.hasOwn(votes, user.id)) output.poll.selectedOptionId = votes[user.id];
    }
    const game = message.game;
    const privateState = message._gamePrivate || {};
    if (message.type === 'game' && game) {
      output.gameRevision = Number(message.gameRevision) || 0;
      if (game.kind === 'dice') output.game = { kind: 'dice', value: game.value };
      if (game.kind === 'score') {
        const rankField = Number.isInteger(game.rank) && game.rank > 0 ? { rank: game.rank } : {};
        if (game.game === 'meow') {
          output.game = { kind: 'score', game: 'meow', level: game.level, seconds: game.seconds, ...rankField };
        } else if (game.game === 'pool') {
          output.game = {
            kind: 'score',
            game: 'pool',
            mode: game.mode === 'pvp' ? 'pvp' : 'ai',
            outcome: game.outcome === 'loss' ? 'loss' : 'win',
            ...(game.winnerName ? { winnerName: game.winnerName } : {}),
            ...(game.scoreText ? { scoreText: game.scoreText } : {})
          };
        } else {
          output.game = { kind: 'score', game: game.game, score: game.score, ...rankField };
          if (game.game === 'stick' && game.raceTime) output.game.raceTime = game.raceTime;
        }
      }
      if (game.kind === 'imposter') output.game = publicImposter(game);
      if (game.kind === 'rps') {
        output.game = { kind: 'rps', status: game.status };
        if (game.status === 'completed') {
          output.game.hostChoice = privateState.hostChoice;
          if (game.guest) {
            const { userId, publicKey, name, choice } = game.guest;
            output.game.guest = { userId, publicKey, name, choice };
          }
          output.game.winner = game.winner;
        }
      }
      if (game.kind === 'draw') {
        output.game = {
          kind: 'draw', status: game.status, wordLength: game.wordLength,
          strokes: (game.strokes || []).map(({ color, width, points }) => ({ color, width, points: points.map(({ x, y }) => ({ x, y })) })),
          guesses: (game.guesses || []).map(({ userId, publicKey, name, text, correct, timestamp }) => ({ userId, publicKey, name, text, correct, timestamp }))
        };
        if (game.status === 'completed') {
          output.game.answer = privateState.answer;
          if (game.winnerName) output.game.winnerName = game.winnerName;
        }
      }
    }
    return output;
  }

  deleteMessage(roomId, messageId, user, options = {}) {
    const room = options.isAdmin === true ? this.getRoomOrThrow(roomId) : this.requireOwnedRoom(roomId, user);
    const roomMessages = this.messages.get(room.id) || [];
    const messageIndex = roomMessages.findIndex((message) => message.id === messageId);
    if (messageIndex < 0) throw new RoomRepositoryError('消息不存在或已被删除', 'MESSAGE_NOT_FOUND');
    return this.removeMessageAt(room, roomMessages, messageIndex);
  }

  recallMessage(roomId, messageId, user) {
    const room = this.getRoomOrThrow(roomId);
    const actor = this.normalizeUser(user);
    const roomMessages = this.messages.get(room.id) || [];
    const messageIndex = roomMessages.findIndex((message) => message.id === messageId);
    if (messageIndex < 0) throw new RoomRepositoryError('消息不存在或已被撤回', 'MESSAGE_NOT_FOUND');
    const message = roomMessages[messageIndex];
    const isSender = message.senderKey
      ? message.senderKey === actor.publicKey
      : message.senderId === actor.userId;
    if (!isSender) throw new RoomRepositoryError('只能撤回自己发送的消息', 'MESSAGE_SENDER_REQUIRED');
    return this.removeMessageAt(room, roomMessages, messageIndex);
  }

  removeMessageAt(room, roomMessages, messageIndex) {
    const [message] = roomMessages.splice(messageIndex, 1);
    const latestMessage = roomMessages[roomMessages.length - 1];
    this.messages.set(room.id, roomMessages);
    const pinned = Array.isArray(room.pinnedMessageIds) ? room.pinnedMessageIds.filter((id) => id !== message.id) : undefined;
    this.rooms.set(room.id, {
      ...room,
      lastMessageAt: latestMessage ? new Date(latestMessage.timestamp).toISOString() : null,
      ...(pinned ? { pinnedMessageIds: pinned } : {})
    });
    this.deleteStoredAttachment(message);
    this.persist();
    return this.toPublicMessage(message);
  }

  getAdminRooms() {
    return this.sortRooms([...this.rooms.values()].filter((room) => room.kind !== 'direct')).map((room) => {
      const messages = this.messages.get(room.id) || [];
      const attachments = messages.map((message) => message.attachment).filter(Boolean);
      return {
        ...this.toPublicRoom(room),
        ownerId: room.ownerId,
        messageCount: messages.length,
        attachmentCount: attachments.length,
        attachmentBytes: attachments.reduce((total, attachment) => total + (Number(attachment.size) || 0), 0),
        pendingRequestCount: this.getRoomAccessRecords(room.id).filter((record) => record.status === 'pending').length,
        authorizedMemberCount: this.getRoomAccessRecords(room.id).filter((record) => record.status === 'approved').length
      };
    });
  }

  deleteUserData(profile) {
    this.publicTopics.deleteUser(profile.publicKey);
    const deletedRooms = [];
    const deletedMessages = [];
    const ownerId = profile?.uuid ? `guest-${profile.uuid}` : '';
    let deletedAccessCount = 0;
    for (const room of [...this.rooms.values()]) {
      if (room.joinedKeys) room.joinedKeys = room.joinedKeys.filter(key => key !== profile.publicKey);
      if ((ownerId && room.ownerId === ownerId) || (room.kind === 'direct' && room.participantKeys.includes(profile?.publicKey))) {
        deletedRooms.push(this.deleteRoomRecord(room));
        continue;
      }
      const roomMessages = this.messages.get(room.id) || [];
      const retained = [];
      for (const message of roomMessages) {
        if (message.senderKey === profile?.publicKey || message.senderId === profile?.userId) {
          this.deleteStoredAttachment(message);
          deletedMessages.push(message);
        } else {
          retained.push(message);
        }
      }
      if (retained.length === roomMessages.length) continue;
      const latestMessage = retained[retained.length - 1];
      this.messages.set(room.id, retained);
      this.rooms.set(room.id, { ...room, lastMessageAt: latestMessage ? new Date(latestMessage.timestamp).toISOString() : null });
    }
    for (const [key, record] of this.roomAccess) {
      if ((ownerId && record.requesterId === ownerId) || record.requesterPublicKey === profile?.publicKey || record.requesterUserId === profile?.userId) {
        this.roomAccess.delete(key);
        deletedAccessCount += 1;
      }
    }
    for (const [key, record] of this.passwordAccess) {
      if (ownerId && record.requesterId === ownerId) {
        this.passwordAccess.delete(key);
        deletedAccessCount += 1;
      }
    }
    this.bottles.removeUser(profile?.publicKey);
    this.favorites.delete(profile?.publicKey);
    for (const keys of this.favorites.values()) keys.delete(profile?.publicKey);
    this.persist();
    return { deletedRooms, deletedMessages: deletedMessages.map((message) => this.toPublicMessage(message)), deletedAccessCount };
  }

  deleteStoredAttachment(message) {
    const match = /^\/uploads\/soul\/([a-f0-9-]+\.(?:png|jpg|webp|gif|pdf|doc|docx|txt|md|json|csv|xls|xlsx|ppt|pptx|bin))$/.exec(message?.attachment?.url || '');
    if (!match) return this.cleanupQueue;
    this.cleanupQueue = this.cleanupQueue.then(() => fs.promises.unlink(path.join(this.uploadDirectory, match[1]))).catch((error) => {
      if (error.code !== 'ENOENT') console.error('Soul chat attachment could not be deleted:', error.message);
    });
    return this.cleanupQueue;
  }

  toPublicRoom(room) {
    return {
      kind: room.kind === 'direct' ? 'direct' : 'planet',
      id: room.id,
      code: room.code,
      name: room.name,
      description: room.description,
      tags: room.tags,
      isPrivate: room.isPrivate === true,
      hidden: room.hidden ?? room.isPrivate,
      hasPassword: Boolean(room.passwordHash),
      isFixed: room.isFixed === true,
      createdAt: room.createdAt,
      lastMessageAt: room.lastMessageAt || null,
      updatedAt: room.updatedAt || null,
      announcement: room.announcement ? { text: room.announcement.text, updatedAt: room.announcement.updatedAt } : null,
      rules: room.rules ? { text: room.rules.text, updatedAt: room.rules.updatedAt } : null,
      pinnedMessages: this.getPinnedMessages(room)
    };
  }

  normalizeAttachment(input, type) {
    if (!input || typeof input !== 'object') throw new Error('附件信息不完整');
    const url = this.requireText(input.url, '附件地址', 500);
    const isLocalUpload = /^\/uploads\/soul\/[a-f0-9-]+\.(png|jpg|webp|gif|pdf|doc|docx|txt|md|json|csv|xls|xlsx|ppt|pptx|bin)$/.test(url);
    const isNotoGif = /^https:\/\/fonts\.gstatic\.com\/s\/e\/notoemoji\/latest\/[a-f0-9_-]+\/512\.gif$/.test(url);
    if (!isLocalUpload && !(type === 'gif' && isNotoGif)) throw new Error('附件地址不合法');

    const size = Number(input.size) || 0;
    if (!Number.isFinite(size) || size < 0) throw new Error('附件大小不合法');

    return {
      url,
      name: this.requireText(input.name, '附件名', 160),
      size,
      mimeType: this.optionalText(input.mimeType, 100) || 'application/octet-stream'
    };
  }

  normalizeUser(input) {
    return {
      id: this.requireText(input?.id, '用户身份', 80),
      userId: this.requireText(input?.userId || input?.id, '用户 ID', 20),
      publicKey: this.requireText(input?.publicKey || input?.userId || input?.id, '用户身份标识', 80),
      name: this.requireText(input?.name, '用户名', 32),
      avatarUrl: this.optionalText(input?.avatarUrl, 300)
    };
  }

  canViewRoom(room, user, isAdmin = false) {
    if (room?.kind === 'direct') return room.participantKeys.includes(user?.publicKey);
    return Boolean(room) && (!room.isPrivate || isAdmin || room.ownerId === user?.id || this.hasApprovedAccess(room.id, user?.id));
  }

  canPostToRoom(room, user, isAdmin = false) {
    if (!room || !user) return false;
    if (room.kind === 'direct') return !room.removed?.length && room.participantKeys.includes(user.publicKey);
    if (!this.canViewRoom(room, user, isAdmin)) return false;
    if (room.bans?.[user.id] && Number(room.bans[user.id]) > Date.now()) return false;
    if (isAdmin || room.ownerId === user.id) return true;
    if (room.passwordHash && room.passwordSalt) {
      const record = this.passwordAccess.get(this.accessKey(room.id, user.id));
      return Boolean(record && record.passwordVersion === room.passwordSalt);
    }
    return true;
  }

  hasApprovedAccess(roomId, requesterId) {
    return Boolean(requesterId) && this.roomAccess.get(this.accessKey(roomId, requesterId))?.status === 'approved';
  }

  rememberPublicJoin(room, user) {
    if (room.isPrivate || room.ownerId === user.id || room.joinedKeys?.includes(user.publicKey)) return;
    this.startMembership(room, user.publicKey);
    this.rooms.set(room.id, { ...room, joinedKeys: [...(room.joinedKeys || []), user.publicKey] });
    this.persist();
  }

  canHostTopic(room, user) {
    return Boolean(room && room.kind !== 'direct' && this.canPostToRoom(room, user) &&
      (room.ownerId === user.id || (room.isPrivate ? this.hasApprovedAccess(room.id, user.id) :
        room.joinedKeys?.includes(user.publicKey) || this.passwordAccess.has(this.accessKey(room.id, user.id)))));
  }

  getRoomAccessRecords(roomId) {
    return [...this.roomAccess.values()]
      .filter((record) => record.roomId === roomId)
      .sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (a.status !== 'pending' && b.status === 'pending') return 1;
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }

  accessKey(roomId, requesterId) {
    return `${roomId}:${requesterId}`;
  }

  managementAccessKey(roomId, reference) {
    // Older clients send an internal identity. New responses expose only an application ID.
    const legacy = this.accessKey(roomId, reference);
    if (this.roomAccess.has(legacy)) return legacy;
    for (const [key, record] of this.roomAccess) {
      if (record.roomId === roomId && record.id === reference) return key;
    }
    return null;
  }

  deleteRoomAccessRecords(roomId) {
    for (const [key, record] of this.roomAccess) {
      if (record.roomId === roomId) this.roomAccess.delete(key);
    }
  }

  deletePasswordAccessRecords(roomId) {
    for (const [key, record] of this.passwordAccess) {
      if (record.roomId === roomId) this.passwordAccess.delete(key);
    }
  }

  requireManagedRoom(roomId, actor, isAdmin = false) {
    const room = this.getRoomOrThrow(roomId);
    this.requirePlanetRoom(room);
    if (!isAdmin && (room.isFixed || room.ownerId !== actor?.id)) {
      throw new RoomRepositoryError('只有星球创建者或超管可以管理访问权限', 'ROOM_OWNER_REQUIRED');
    }
    return room;
  }

  grantRoomAccessByInvite(room, user, persist = true) {
    this.requirePlanetRoom(room);
    const requester = this.normalizeUser(user);
    const key = this.accessKey(room.id, requester.id);
    const current = this.roomAccess.get(key);
    const now = new Date().toISOString();
    const record = {
      id: current?.id || `access-${randomUUID()}`,
      roomId: room.id,
      requesterId: requester.id,
      requesterUserId: requester.userId,
      requesterPublicKey: requester.publicKey,
      requesterName: requester.name,
      requesterAvatarUrl: requester.avatarUrl,
      status: 'approved',
      source: 'invite',
      attemptCount: Number(current?.attemptCount) || 0,
      createdAt: current?.createdAt || now,
      requestedAt: current?.requestedAt || now,
      decidedAt: now,
      decidedBy: room.ownerId,
      updatedAt: now
    };
    this.roomAccess.set(key, record);
    if (persist) this.persist();
    return record;
  }

  toPublicAccessRecord(record) {
    return {
      id: record.id,
      roomId: record.roomId,
      requesterId: record.id,
      note: record.note,
      requesterUserId: record.requesterUserId,
      requesterName: record.requesterName,
      requesterAvatarUrl: record.requesterAvatarUrl || '',
      status: record.status,
      source: record.source,
      attemptCount: Number(record.attemptCount) || 0,
      createdAt: record.createdAt,
      requestedAt: record.requestedAt,
      decidedAt: record.decidedAt || null,
      updatedAt: record.updatedAt
    };
  }

  normalizeStoredAccess(input, profile) {
    if (!['pending', 'approved', 'rejected', 'revoked'].includes(input?.status)) return null;
    const requester = profile
      ? {
          id: input.requesterId,
          userId: profile.userId,
          publicKey: profile.publicKey,
          name: profile.name,
          avatarUrl: profile.avatarUrl || ''
        }
      : {
          id: input.requesterId,
          userId: input.requesterUserId,
          publicKey: input.requesterPublicKey,
          name: input.requesterName,
          avatarUrl: input.requesterAvatarUrl || ''
        };
    try {
      const normalized = this.normalizeUser(requester);
      const now = new Date().toISOString();
      return {
        id: typeof input.id === 'string' && input.id ? input.id : `access-${randomUUID()}`,
        roomId: input.roomId,
        requesterId: normalized.id,
        requesterUserId: normalized.userId,
        requesterPublicKey: normalized.publicKey,
        requesterName: normalized.name,
        requesterAvatarUrl: normalized.avatarUrl,
        note: input.note || '', ownerRead: !!input.ownerRead, applicantRead: !!input.applicantRead,
        dismissedByOwner: typeof input.dismissedByOwner === 'string' ? input.dismissedByOwner : undefined,
        applicantDismissed: !!input.applicantDismissed,
        status: input.status,
        source: input.source === 'invite' ? 'invite' : 'request',
        attemptCount: input.status === 'revoked' ? 0 : Math.max(0, Math.min(ROOM_ACCESS_MAX_ATTEMPTS, Number(input.attemptCount) || 0)),
        createdAt: input.createdAt || now,
        requestedAt: input.requestedAt || input.createdAt || now,
        ...(input.decidedAt ? { decidedAt: input.decidedAt } : {}),
        ...(input.decidedBy ? { decidedBy: input.decidedBy } : {}),
        updatedAt: input.updatedAt || input.requestedAt || input.createdAt || now
      };
    } catch {
      return null;
    }
  }

  resolveAccessProfile(record) {
    if (!this.resolveProfile) return null;
    const uuid = /^guest-([0-9a-f-]{36})$/i.exec(record?.requesterId || '')?.[1] || '';
    if (uuid) return this.resolveProfile({ uuid, publicKey: '', userId: '' });
    if (record?.requesterPublicKey) return this.resolveProfile({ uuid: '', publicKey: record.requesterPublicKey, userId: '' });
    if (record?.requesterUserId) return this.resolveProfile({ uuid: '', publicKey: '', userId: record.requesterUserId });
    return null;
  }

  generateInviteToken() {
    return randomBytes(24).toString('base64url');
  }

  isInviteToken(value) {
    return typeof value === 'string' && /^[A-Za-z0-9_-]{32}$/.test(value);
  }

  isValidInviteToken(room, candidate) {
    if (!this.isInviteToken(room?.inviteToken) || !this.isInviteToken(candidate)) return false;
    const actual = Buffer.from(candidate);
    const expected = Buffer.from(room.inviteToken);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  resolveRoomOwner(room) {
    const match = /^guest-([0-9a-f-]{36})$/i.exec(room?.ownerId || '');
    return match ? this.resolveProfile({ uuid: match[1], publicKey: '', userId: '' }) : null;
  }

  resolveMessageProfile(message) {
    return this.resolveProfile({ uuid: '', publicKey: message?.senderKey || '', userId: message?.senderId || '' });
  }

  applyProfileToMessage(message, profile) {
    const avatarUrl = profile.avatarUrl || '';
    if (
      message.senderId === profile.userId &&
      message.senderKey === profile.publicKey &&
      message.senderName === profile.name &&
      (message.senderAvatar || '') === avatarUrl
    ) {
      return message;
    }
    const normalized = {
      ...message,
      senderId: profile.userId,
      senderKey: profile.publicKey,
      senderName: profile.name
    };
    if (avatarUrl) normalized.senderAvatar = avatarUrl;
    else delete normalized.senderAvatar;
    return normalized;
  }

  requireOwnedRoom(roomId, user) {
    const room = this.rooms.get(roomId);
    if (!room) throw new RoomRepositoryError('星球不存在', 'ROOM_NOT_FOUND');
    this.requirePlanetRoom(room);
    if (room.isFixed || room.ownerId !== user?.id) throw new RoomRepositoryError('只有星球创建者可以执行此操作', 'ROOM_OWNER_REQUIRED');
    return room;
  }

  getRoomOrThrow(roomId) {
    const room = this.rooms.get(roomId);
    if (!room) throw new RoomRepositoryError('星球不存在', 'ROOM_NOT_FOUND');
    return room;
  }

  applyPassword(room, enabled, password) {
    if (!enabled) {
      delete room.passwordHash;
      delete room.passwordSalt;
      return;
    }
    if (!password && room.passwordHash && room.passwordSalt) return;
    if (!PASSWORD_PATTERN.test(password || '')) throw new RoomRepositoryError('密码必须是 2-4 位数字或字母', 'ROOM_PASSWORD_INVALID');
    const salt = randomBytes(16).toString('hex');
    room.passwordSalt = salt;
    room.passwordHash = scryptSync(password, salt, 32).toString('hex');
  }

  normalizeTags(input) {
    return [...new Set((Array.isArray(input) ? input : []).map((tag) => this.optionalText(tag, 12)).filter(Boolean))].slice(0, 5);
  }

  generateRoomCode() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const bytes = randomBytes(ROOM_CODE_LENGTH);
      let code = '';
      for (const byte of bytes) code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
      if (!this.rooms.has(code) && !this.isCodeUsedByAnotherRoom(code)) return code;
    }
    throw new Error('暂时无法生成星球 ID，请重试');
  }

  isRoomCode(value) {
    return typeof value === 'string' && /^[A-Za-z0-9]{2,4}$/.test(value);
  }

  isCodeUsedByAnotherRoom(code, roomId = '') {
    if (!code) return false;
    const normalized = code.toUpperCase();
    return [...this.rooms.values()].some((room) => room.id !== roomId && room.code?.toUpperCase() === normalized);
  }

  requireText(value, fieldName, maxLength) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) throw new Error(`${fieldName}不能为空`);
    if (text.length > maxLength) throw new Error(`${fieldName}不能超过 ${maxLength} 个字符`);
    return text;
  }

  optionalText(value, maxLength) {
    const text = typeof value === 'string' ? value.trim() : '';
    return text.slice(0, maxLength);
  }

  persist() {
    const snapshot = JSON.stringify(
      {
        version: CHAT_DATA_VERSION,
        publicTopics: this.publicTopics.items,
        bottles: this.bottles.data,
        rooms: this.sortRooms([...this.rooms.values()]),
        messages: [...this.messages.values()].flat(),
        roomAccess: [...this.roomAccess.values()],
        passwordAccess: [...this.passwordAccess.values()],
        favorites: [...this.favorites].map(([ownerKey, keys]) => ({ ownerKey, keys: [...keys] }))
      },
      null,
      2
    );
    const tempFile = `${this.dataFile}.tmp`;
    this.writeQueue = this.writeQueue
      .then(async () => {
        await fs.promises.mkdir(path.dirname(this.dataFile), { recursive: true });
        await fs.promises.writeFile(tempFile, snapshot, 'utf8');
        await fs.promises.rename(tempFile, this.dataFile);
      })
      .catch((error) => console.error('Soul chat data could not be saved:', error.message));
    return this.writeQueue;
  }
}

module.exports = { CHAT_DATA_VERSION, ROOM_ACCESS_MAX_ATTEMPTS, RoomRepository, RoomRepositoryError };
