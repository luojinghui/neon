const { TogetherSessions } = require('../together/sessions');
const { RoomRepository, RoomRepositoryError } = require('../chat/roomRepository');
const { profileRepository } = require('../user/profileRepository');
const { CallSignaling } = require('../webrtc/callSignaling');

const resolveProfile = ({ uuid, publicKey, userId }) => {
  if (uuid) return profileRepository.getByUuid(uuid);
  if (publicKey) return profileRepository.getByPublicKey(publicKey);
  if (userId) return profileRepository.getByUserId(userId);
  return null;
};

const repository = new RoomRepository({ resolveProfile });
const roomMembers = new Map();
const together = new TogetherSessions((socket, roomId) => {
  const user = requireJoinedRoom(socket, roomId);
  repository.requireDirectParticipant(roomId, user);
  return user;
}, roomMembers);
const calls = new CallSignaling({ requireJoinedRoom });
const { RoomRecovery, log } = require('../chat/roomRecovery');
const recovery = new RoomRecovery(calls, together);
const pokeTimes = new Map();
let presenceIo = null;

function listOnlinePeople(roomId) {
  const seen = new Map();
  const io = presenceIo;
  if (!io || !roomId) return [];
  for (const socketId of roomMembers.get(roomId) || []) {
    const member = io.sockets.sockets.get(socketId)?.data.user;
    if (!member?.userId || seen.has(member.userId)) continue;
    seen.set(member.userId, { userId: member.userId, name: member.name, avatarUrl: member.avatarUrl || '' });
  }
  return [...seen.values()];
}

function normalizeSocketUser(input) {
  const uuid = typeof input?.uuid === 'string' ? input.uuid.trim().toLowerCase() : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(uuid)) throw new Error('浏览器身份无效，请刷新页面重试');
  const profile = profileRepository.getByUuid(uuid);
  if (!profile) throw new Error('个人资料不存在，请刷新页面重试');
  return {
    id: `guest-${uuid}`,
    userId: profile.userId,
    publicKey: profile.publicKey,
    name: profile.name,
    avatarUrl: profile.avatarUrl
  };
}

function respond(ack, action) {
  try {
    const data = action();
    if (typeof ack === 'function') ack({ ok: true, data });
  } catch (error) {
    if (typeof ack === 'function') {
      ack({
        ok: false,
        error: error instanceof Error ? error.message : '请求失败',
        ...(error?.code ? { code: error.code } : {}),
        ...(error?.data ? { data: error.data } : {})
      });
    }
  }
}

function requireUser(socket) {
  if (!socket.data.user) throw new Error(socket.data.identityError || '用户身份无效，请刷新页面重试');
  const uuid = /^guest-([0-9a-f-]{36})$/i.exec(socket.data.user.id)?.[1];
  const profile = uuid && profileRepository.getByUuid(uuid);
  if (!profile) throw new Error('个人资料不存在，请刷新页面重试');
  socket.data.user = { ...socket.data.user, userId: profile.userId, publicKey: profile.publicKey, name: profile.name, avatarUrl: profile.avatarUrl || '' };
  return socket.data.user;
}

function requireJoinedRoom(socket, roomId, readOnly = false) {
  const user = requireUser(socket);
  if (!roomId || socket.data.roomId !== roomId || !roomMembers.get(roomId)?.has(socket.id)) {
    throw new RoomRepositoryError('请先加入星球', 'ROOM_JOIN_REQUIRED');
  }
  const room = repository.getRoom(roomId);
  if (readOnly && room?.kind === 'direct' && !room.removed?.includes(user.publicKey)) {
    repository.requireDirectParticipant(roomId, user);
    return user;
  }
  if (!repository.canPostToRoom(room, user, isSuperAdmin(socket))) {
    throw new RoomRepositoryError('当前星球访问权限已失效，请重新加入', 'ROOM_JOIN_REQUIRED');
  }
  return user;
}

function isSuperAdmin(socket) {
  return socket.data.admin?.role === 'super_admin';
}

function getRoomOwner(room) {
  const ownerUuid = /^guest-([0-9a-f-]{36})$/i.exec(room?.ownerId || '')?.[1] || '';
  const owner = ownerUuid ? profileRepository.getByUuid(ownerUuid) : null;
  return owner
    ? { userId: owner.userId, name: owner.name, avatarUrl: owner.avatarUrl || '' }
    : { userId: '', name: room?.ownerId === 'planet-system' ? '星球系统' : '未知人员', avatarUrl: '' };
}

function getMembership(room, user, admin = false) {
  if (admin) return 'admin';
  if (!room.isPrivate) return 'public';
  if (room.ownerId === user?.id) return 'owner';
  if (repository.hasApprovedAccess(room.id, user?.id)) return 'approved';
  return 'none';
}

function presentRoom(room, user, admin = false) {
  if (room.kind !== 'direct' && !repository.canPostToRoom(room, user, admin)) return presentRoomPreview(room, user);
  const people = listOnlinePeople(room.id);
  const presence = { onlineCount: people.length, onlineUsers: people.slice(0, 5) };
  if (room.kind === 'direct') {
    const peer = repository.directPeer(room, user);
    const self = room.scope === 'self';
    return { ...repository.toPublicRoom(room), name: self ? '给自己' : peer?.name || '单聊', peer, self, readOnly: !!room.removed?.length,
      ...presence, status: 'online', isOwner: false,
      isCreator: false, membership: 'approved', owner: peer, pendingRequestCount: 0 };
  }
  const isCreator = !room.isFixed && room.ownerId === user?.id;
  return {
    ...repository.toPublicRoom(room),
    ...presence,
    status: 'online',
    isOwner: admin || isCreator,
    isCreator,
    canHostTopic: repository.canHostTopic(room, user),
    membership: getMembership(room, user, admin),
    owner: getRoomOwner(room),
    pendingRequestCount: isCreator || admin ? repository.getRoomAccessRecords(room.id).filter((record) => record.status === 'pending').length : 0
  };
}

function presentRoomPreview(room, user) {
  return {
    id: room.id, code: room.code, name: room.name, description: room.description, rules: room.rules,
    memberCount: new Set([...(room.isPrivate ? repository.getApprovedMemberRecords(room.id).map(r => r.requesterPublicKey) : room.joinedKeys || [])]).size + Number(!room.isFixed),
    isPrivate: room.isPrivate, hasPassword: Boolean(room.passwordHash), membership: 'none',
    access: repository.getRoomAccessState(room.id, user)
  };
}

function getRooms(user, admin = false) {
  return repository.listRooms(user, { isAdmin: admin }).filter(room => repository.isMember(room, user)).map((room) => presentRoom(room, user, admin));
}

function broadcastRoomsChanged(io, room) {
  if (!room) return io.emit('rooms:changed');
  const current = repository.getRoom(room.id) || room;
  for (const socket of io.sockets.sockets.values()) {
    if (repository.isMember(current, socket.data.user)) socket.emit('rooms:changed');
  }
}

function notifyDirectChanged(io, roomId) {
  const room = repository.getRoom(roomId);
  if (room?.kind !== 'direct') return;
  for (const socket of io.sockets.sockets.values()) {
    if (room.participantKeys.includes(socket.data.user?.publicKey)) socket.emit('social:changed');
  }
}

function broadcastPollMessage(io, message) {
  const stored = repository.getStoredMessage(message.roomId, message.id);
  if (!stored) return;
  const room = repository.getRoom(message.roomId);
  for (const socketId of roomMembers.get(message.roomId) || []) {
    const member = io.sockets.sockets.get(socketId);
    if (!member || !repository.canPostToRoom(room, member.data.user, isSuperAdmin(member))) continue;
    // 票数对所有成员实时共享，每个人只收到自己的已选项。
    member.emit('chat:message', repository.toPublicMessage(stored, member.data.user));
  }
}

function broadcastPollClosed(io, result) {
  broadcastPollMessage(io, result.message);
  if (result.created) {
    broadcastPollMessage(io, result.resultMessage);
    broadcastRoomsChanged(io, repository.getRoom(result.message.roomId));
  }
}

function expirePolls(io) {
  for (const result of repository.closeExpiredPolls()) broadcastPollClosed(io, result);
}

function startPollScheduler(io) {
  // 重启后补结算已到期的投票，无需等待成员上线。
  const settle = () => {
    try {
      expirePolls(io);
    } catch (error) {
      console.error('Soul polls could not be settled:', error.message);
    }
  };
  settle();
  const timer = setInterval(settle, 1000);
  timer.unref();
  return () => clearInterval(timer);
}

function emitToUser(io, userId, event, payload) {
  for (const targetSocket of io.sockets.sockets.values()) {
    if (targetSocket.data.user?.id === userId) targetSocket.emit(event, payload);
  }
}

function notifyTopicInbox(io, recipients) {
  for (const socket of io.sockets.sockets.values()) {
    if (recipients.has(socket.data.user?.publicKey)) socket.emit('topics:inbox-changed');
  }
}

function notifyRoomAccessChanged(io, room, requesterId, requested = false) {
  const access = repository.getRoomAccessState(room.id, { id: requesterId });
  const pendingRequestCount = repository.getRoomAccessRecords(room.id).filter((record) => record.status === 'pending').length;
  emitToUser(io, room.ownerId, 'social:changed');
  emitToUser(io, requesterId, 'social:changed');
  emitToUser(io, room.ownerId, requested ? 'room:access:requested' : 'room:access:changed', { roomId: room.id, pendingRequestCount });
  emitToUser(io, requesterId, 'room:access:changed', { roomId: room.id, access });
  emitToUser(io, requesterId, 'rooms:changed');
  broadcastRoomsChanged(io, room);
}

function evictRoomUser(io, roomId, userId) {
  recovery.evict(roomId, user => user.id === userId);
  const members = roomMembers.get(roomId);
  for (const targetSocket of io.sockets.sockets.values()) {
    if (targetSocket.data.user?.id !== userId || targetSocket.data.roomId !== roomId) continue;
    together.leave(targetSocket);
    calls.leave(targetSocket, io, 'access-revoked');
    targetSocket.leave(roomId);
    targetSocket.data.roomId = null;
    members?.delete(targetSocket.id);
  }
  if (members?.size === 0) roomMembers.delete(roomId);
}

function broadcastRoomUpdated(io, room) {
  recovery.evict(room.id, user => !repository.canPostToRoom(room, user, false));
  const members = roomMembers.get(room.id) || new Set();
  for (const socketId of members) {
    const memberSocket = io.sockets.sockets.get(socketId);
    if (!memberSocket) continue;
    const admin = isSuperAdmin(memberSocket);
    if (!repository.canPostToRoom(room, memberSocket.data.user, admin)) {
      together.leave(memberSocket);
      calls.leave(memberSocket, io, 'access-revoked');
      memberSocket.leave(room.id);
      memberSocket.data.roomId = null;
      members.delete(socketId);
      memberSocket.emit('room:access:changed', {
        roomId: room.id,
        access: repository.getRoomAccessState(room.id, memberSocket.data.user)
      });
      continue;
    }
    memberSocket.emit('room:updated', presentRoom(room, memberSocket.data.user, admin));
  }
  if (members.size === 0) roomMembers.delete(room.id);
}

function buildRoomMembers(io, room) {
  const byUser = new Map();
  const ids = roomMembers.get(room.id) || new Set();
  for (const socketId of ids) {
    const memberSocket = io.sockets.sockets.get(socketId);
    const user = memberSocket?.data.user;
    if (!user) continue;
    const role = room.ownerId === user.id ? 'owner' : isSuperAdmin(memberSocket) ? 'admin' : 'member';
    const existing = byUser.get(user.userId);
    if (existing && (existing.role === 'owner' || role === 'member')) continue;
    byUser.set(user.userId, { userId: user.userId, name: user.name, avatarUrl: user.avatarUrl || '', role, online: true });
  }
  if (room.isPrivate && room.kind !== 'direct') {
    for (const record of repository.getApprovedMemberRecords(room.id)) {
      if (byUser.has(record.requesterUserId)) continue;
      byUser.set(record.requesterUserId, { userId: record.requesterUserId, name: record.requesterName, avatarUrl: record.requesterAvatarUrl || '', role: 'member', online: false });
    }
  }
  if (!room.isPrivate) {
    for (const key of room.joinedKeys || []) {
      const peer = repository.publicPerson(key);
      if (peer && !byUser.has(peer.userId)) byUser.set(peer.userId, { ...peer, role: 'member', online: false });
    }
  }
  const owner = !room.isFixed ? getRoomOwner(room) : null;
  if (owner?.userId && !byUser.has(owner.userId)) byUser.set(owner.userId, { ...owner, role: 'owner', online: false });
  const rank = (member) => (member.role === 'owner' ? 0 : member.role === 'admin' ? 1 : member.online ? 2 : 3);
  return [...byUser.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'zh-CN'));
}

function emitMembersChanged(io, roomId) {
  io.to(roomId).emit('room:members:changed', { roomId });
}

function kickRoomUser(io, roomId, userId, mode) {
  recovery.evict(roomId, user => user.id === userId);
  const members = roomMembers.get(roomId);
  for (const targetSocket of io.sockets.sockets.values()) {
    if (targetSocket.data.user?.id !== userId || targetSocket.data.roomId !== roomId) continue;
    targetSocket.emit('room:kicked', { roomId, mode });
    together.leave(targetSocket);
    calls.leave(targetSocket, io, 'kicked');
    targetSocket.leave(roomId);
    targetSocket.data.roomId = null;
    members?.delete(targetSocket.id);
  }
  if (members?.size === 0) roomMembers.delete(roomId);
}

function leaveCurrentRoom(socket, io, reason) {
  const roomId = socket.data.roomId;
  if (!roomId) return;

  const suspended = reason && recovery.suspend(socket, io, reason);
  if (!suspended) {
    log(socket, 'leave', reason);
    together.leave(socket);
    calls.leave(socket, io);
    socket.data.peerId = socket.data.token = socket.data.nextToken = socket.data.pendingSince = null;
  }
  socket.leave(roomId);
  const members = roomMembers.get(roomId);
  members?.delete(socket.id);
  if (members?.size === 0) roomMembers.delete(roomId);
  if (!suspended) socket.data.roomId = null;
  emitMembersChanged(io, roomId);
  broadcastRoomsChanged(io, repository.getRoom(roomId));
}

function removeDeletedRoomMembers(roomId, io) {
  recovery.evict(roomId);
  const members = roomMembers.get(roomId) || new Set();
  for (const socketId of members) {
    const memberSocket = io.sockets.sockets.get(socketId);
    if (!memberSocket) continue;
    together.leave(memberSocket);
    calls.leave(memberSocket, io, 'room-deleted');
    memberSocket.leave(roomId);
    memberSocket.data.roomId = null;
  }
  roomMembers.delete(roomId);
}

const onSocket = (socket, io) => {
  presenceIo = io;
  try {
    socket.data.user = repository.normalizeUser(normalizeSocketUser(socket.handshake.auth?.user));
  } catch (error) {
    socket.data.user = null;
    socket.data.identityError = error instanceof Error ? error.message : '用户身份无效';
  }

  socket.on('rooms:list', (ack) => respond(ack, () => getRooms(requireUser(socket), isSuperAdmin(socket))));
  const topics = repository.publicTopics;
  socket.on('topics:list', (input, ack) => respond(ack, () => topics.list(requireUser(socket), input?.roomId)));
  socket.on('topics:detail', (input, ack) => respond(ack, () => topics.detail(input?.topicId, requireUser(socket))));
  socket.on('topics:inbox', ack => respond(ack, () => topics.inbox(requireUser(socket))));
  socket.on('topics:read', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    topics.markRead(input?.topicId, input?.id, user);
    emitToUser(io, user.id, 'topics:inbox-changed');
  }));
  socket.on('topics:create', (input, ack) => respond(ack, () => {
    const id = topics.create(input || {}, requireUser(socket));
    io.emit('topics:changed', id);
    return id;
  }));
  socket.on('topics:reply', (input, ack) => respond(ack, () => {
    const recipient = topics.reply(input || {}, requireUser(socket));
    io.emit('topics:changed', input.topicId);
    if (recipient) notifyTopicInbox(io, new Set([recipient]));
  }));
  socket.on('topics:create-planet', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    const { room, recipients } = topics.createPlanet(input || {}, user);
    notifyTopicInbox(io, recipients);
    io.emit('topics:changed', input.topicId);
    broadcastRoomsChanged(io);
    return presentRoom(room, user);
  }));
  socket.on('bottle:action', (input, ack) => respond(ack, () => {
    const result = repository.bottles.act(requireUser(socket), input);
    if (result.message) io.to(result.message.roomId).emit('chat:message', result.message);
    if (result.changed.size) {
      for (const client of io.sockets.sockets.values()) {
        if (result.changed.has(client.data.user?.publicKey)) client.emit('social:changed');
      }
    }
    return result.data;
  }));
  socket.on('social:list', (ack) => respond(ack, () => {
    const user = requireUser(socket);
    return { notifications: repository.bottles.notifications(user.publicKey), ...repository.conversationList(user), applications: repository.accessInbox(user), favorites: repository.listFavorites(user) };
  }));
  socket.on('conversation:preferences', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    repository.setPreferences(repository.getRoomOrThrow(input?.roomId), user, input);
    emitToUser(io, user.id, 'social:changed');
  }));
  socket.on('conversation:contact', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    if (typeof input?.remove !== 'boolean') throw new Error('操作无效');
    const room = repository.changeContact(user, input.roomId, input.remove);
    if (input.remove) recovery.evict(room.id);
    for (const id of [...(roomMembers.get(room.id) || [])]) {
      const member = io.sockets.sockets.get(id);
      if (!member) continue;
      if (input.remove) {
        together.leave(member);
        calls.leave(member, io, 'access-revoked');
      }
      if (room.removed.includes(member.data.user.publicKey)) {
        member.emit('room:deleted', { roomId: room.id });
        leaveCurrentRoom(member, io);
      } else member.emit('room:updated', presentRoom(room, member.data.user));
    }
    notifyDirectChanged(io, room.id);
    return { blocked: !!room.removed.length };
  }));
  socket.on('rooms:discover', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    const query = String(input?.query || '').trim().toLowerCase();
    const exact = query && repository.searchRoom(query);
    return [...repository.rooms.values()].filter(room => room.kind !== 'direct' &&
      (room === exact || (!(room.hidden ?? room.isPrivate) && room.name.toLowerCase().includes(query))))
      .slice(0, 100).map(room => ({ ...presentRoomPreview(room, user), joined: !!repository.isMember(room, user) }));
  }));
  socket.on('room:access:read', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    repository.updateApplicationNotice(user, input);
    emitToUser(io, user.id, 'social:changed');
  }));
  socket.on('room:access:dismiss', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    repository.updateApplicationNotice(user, input, true);
    emitToUser(io, user.id, 'social:changed');
  }));
  socket.on('room:exit', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    const room = repository.leaveGroup(input?.roomId, user, input?.withdraw === true);
    evictRoomUser(io, room.id, user.id);
    notifyRoomAccessChanged(io, room, user.id);
    emitMembersChanged(io, room.id);
  }));
  socket.on('conversation:search', (input, ack) => respond(ack, () => {
    const user = requireUser(socket);
    const room = repository.getRoomOrThrow(input?.roomId);
    if (!repository.isMember(room, user) || room.removed?.includes(user.publicKey) || (room.kind !== 'direct' && !repository.canPostToRoom(room, user))) throw new Error('无法查看此会话');
    const query = String(input?.query || '').trim().toLowerCase();
    const messages = repository.messages.get(room.id) || [];
    const matches = [];
    for (let i = messages.length - 1; i >= 0 && matches.length < 100; i--) {
      const m = messages[i];
      if (input.files && !m.attachment) continue;
      if (query && ![m.senderName, m.content, m.attachment?.name].join(' ').toLowerCase().includes(query)) continue;
      matches.push(repository.toPublicMessage(m, user));
    }
    return matches;
  }));
  socket.on('direct:open', (payload, ack) => respond(ack, () => {
    const room = repository.openDirect(requireUser(socket), payload?.publicKey);
    return { roomId: room.id };
  }));
  socket.on('direct:read', (payload, ack) => respond(ack, () => {
    const user = requireJoinedRoom(socket, payload?.roomId, true);
    repository.markDirectRead(payload.roomId, user, payload?.messageId);
    emitToUser(io, user.id, 'social:changed');
    return null;
  }));
  socket.on('favorite:set', (payload, ack) => respond(ack, () => {
    const user = requireUser(socket);
    const favorites = repository.setFavorite(user, payload?.publicKey, payload?.favorite);
    emitToUser(io, user.id, 'social:changed');
    return favorites;
  }));
  calls.bind(socket, io);
  together.bind(socket, io);

  socket.on('rooms:search', (payload, ack) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const admin = isSuperAdmin(socket);
      const room = repository.searchRoom(payload?.query);
      if (!room) return null;
      return repository.isMember(room, user) ? presentRoom(room, user, admin) : presentRoomPreview(room, user);
    });
  });

  socket.on('rooms:create', (payload, ack) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const room = repository.createRoom(payload || {}, user);
      broadcastRoomsChanged(io);
      return presentRoom(room, user, isSuperAdmin(socket));
    });
  });

  socket.on('rooms:update', (payload, ack) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const room = isSuperAdmin(socket)
        ? repository.updateRoomAsAdmin(payload?.roomId, payload || {})
        : repository.updateRoom(payload?.roomId, payload || {}, user);
      broadcastRoomUpdated(io, room);
      broadcastRoomsChanged(io);
      io.emit('topics:changed');
      return presentRoom(room, user, isSuperAdmin(socket));
    });
  });

  socket.on('rooms:delete', (payload, ack) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const room = isSuperAdmin(socket) ? repository.deleteRoomAsAdmin(payload?.roomId) : repository.deleteRoom(payload?.roomId, user);
      io.to(room.id).emit('room:deleted', { roomId: room.id });
      removeDeletedRoomMembers(room.id, io);
      broadcastRoomsChanged(io);
      io.emit('topics:changed');
      io.emit('topics:inbox-changed');
      return { roomId: room.id };
    });
  });

  socket.on('room:probe', ack => {
    if (typeof ack === 'function') ack({ ok: true, data: socket.data.roomId || null });
  });
  socket.on('room:confirmed', token => {
    if (token && token === socket.data.nextToken) {
      socket.data.token = token;
      socket.data.nextToken = socket.data.pendingSince = null;
    }
  });

  const openRoom = (payload, ack, preview) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const admin = isSuperAdmin(socket);
      const existingRoom = repository.getRoom(payload?.roomId);
      const hadAccess = repository.canViewRoom(existingRoom, user, admin);
      if (existingRoom?.removed?.includes(user.publicKey)) throw new Error('请先恢复联系');
      if (preview && existingRoom && existingRoom.kind !== 'direct' && !repository.isMember(existingRoom, user) && !existingRoom.isPrivate) {
        throw new RoomRepositoryError('请确认加入', 'ROOM_ACCESS_REQUIRED', { room: presentRoomPreview(existingRoom, user), access: repository.getRoomAccessState(existingRoom.id, user) });
      }
      let room;
      try {
        room = repository.verifyRoomAccess(payload?.roomId, payload?.password, {
          user,
          isAdmin: admin,
          inviteToken: undefined
        });
      } catch (error) {
        if (error?.code?.startsWith('ROOM_ACCESS_') && existingRoom) {
          error.data = { ...(error.data || {}), room: presentRoomPreview(existingRoom, user) };
        }
        throw error;
      }
      if (room.isPrivate && !hadAccess && repository.canViewRoom(room, user, admin)) {
        notifyRoomAccessChanged(io, room, user.id);
      }

      if (socket.data.roomId !== room.id) {
        leaveCurrentRoom(socket, io);
        socket.data.peerId = socket.data.token = socket.data.nextToken = socket.data.pendingSince = null;
      }
      // A device switching networks may reconnect before the old TCP connection times out.
      if (!socket.data.roomId && payload.recovery === true && typeof payload.resume === 'string' && payload.resume) {
        for (const id of roomMembers.get(room.id) || []) {
          const old = io.sockets.sockets.get(id);
          if (old && old !== socket && old.data.user?.id === user.id && (old.data.token === payload.resume || old.data.nextToken === payload.resume)) {
            leaveCurrentRoom(old, io, 'transport close');
            break;
          }
        }
      }
      socket.join(room.id);
      repository.rememberPublicJoin(room, user);
      socket.data.roomId = room.id;
      const members = roomMembers.get(room.id) || new Set();
      members.add(socket.id);
      roomMembers.set(room.id, members);
      expirePolls(io);
      const history = repository.getHistory(room.id, { limit: 50, user });
      emitMembersChanged(io, room.id);
      broadcastRoomsChanged(io, room);

      return { room: presentRoom(room, user, admin), ...history,
        ...recovery.open(socket, payload, repository.canPostToRoom(room, user, admin)) };
    });
  };
  socket.on('room:open', (payload, ack) => openRoom(payload, ack, true));
  socket.on('room:join', (payload, ack) => openRoom(payload, ack, false));

  socket.on('room:access:request', (payload, ack) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const record = repository.requestRoomAccess(payload?.roomId, user, payload?.note);
      const room = repository.getRoom(record.roomId);
      notifyRoomAccessChanged(io, room, record.requesterId, true);
      return { access: repository.getRoomAccessState(room.id, user) };
    });
  });

  socket.on('room:access:list', (payload, ack) => {
    respond(ack, () => repository.getRoomAccessManagement(payload?.roomId, requireUser(socket), { isAdmin: isSuperAdmin(socket) }));
  });

  socket.on('room:access:decide', (payload, ack) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const result = repository.decideRoomAccess(payload?.roomId, payload?.requesterId, payload?.decision, user, { isAdmin: isSuperAdmin(socket) });
      notifyRoomAccessChanged(io, result.room, result.record.requesterId);
      return repository.getRoomAccessManagement(result.room.id, user, { isAdmin: isSuperAdmin(socket) });
    });
  });

  socket.on('room:access:revoke', (payload, ack) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const result = repository.revokeRoomAccess(payload?.roomId, payload?.requesterId, user, { isAdmin: isSuperAdmin(socket) });
      evictRoomUser(io, result.room.id, result.record.requesterId);
      notifyRoomAccessChanged(io, result.room, result.record.requesterId);
      return repository.getRoomAccessManagement(result.room.id, user, { isAdmin: isSuperAdmin(socket) });
    });
  });

  socket.on('room:invite:rotate', (payload, ack) => {
    respond(ack, () => {
      const roomId = payload?.roomId;
      const inviteToken = repository.rotateInviteToken(roomId, requireUser(socket));
      return { roomId, inviteToken };
    });
  });

  socket.on('room:leave', (ack) => {
    leaveCurrentRoom(socket, io);
    if (typeof ack === 'function') ack({ ok: true, data: null });
  });

  socket.on('room:poke', (payload, ack) => respond(ack, () => {
    const user = requireUser(socket);
    const room = repository.getRoom(payload?.roomId);
    if (!repository.isMember(room,user) || !repository.canPostToRoom(room, user, isSuperAdmin(socket))) {
      throw new RoomRepositoryError('无法向这颗星球打招呼', 'ROOM_FORBIDDEN');
    }
    if (room.kind === 'direct') throw new Error('请使用聊天发送消息');
    const targetUserId = typeof payload?.targetUserId === 'string' ? payload.targetUserId.trim() : '';
    if (!targetUserId) throw new RoomRepositoryError('先选一个正在这颗星球上的人', 'POKE_TARGET_INVALID');
    if (targetUserId === user.userId) throw new RoomRepositoryError('不能戳自己', 'POKE_SELF');
    const target = listOnlinePeople(room.id).find((person) => person.userId === targetUserId);
    if (!target) throw new RoomRepositoryError('对方现在不在这颗星球上', 'POKE_OFFLINE');
    const now = Date.now();
    const key = `${user.userId}:${room.id}:${targetUserId}`;
    if (now - (pokeTimes.get(key) || 0) < 3000) throw new RoomRepositoryError('轻轻等一下，再戳一次', 'POKE_RATE_LIMITED');
    pokeTimes.set(key, now);
    if (pokeTimes.size > 1000) {
      for (const [entry, at] of pokeTimes) if (now - at > 3000) pokeTimes.delete(entry);
    }
    const event = { roomId: room.id, roomName: room.name, from: { userId: user.userId, name: user.name, avatarUrl: user.avatarUrl || '' } };
    for (const targetSocket of io.sockets.sockets.values()) {
      if (targetSocket.data.user?.userId === targetUserId && !room.preferences?.[targetSocket.data.user.publicKey]?.muted && !repository.blocked(user.publicKey, targetSocket.data.user.publicKey)) targetSocket.emit('room:poked', event);
    }
    return { ok: true };
  }));

  socket.on('room:share-moment', async (payload, ack) => {
    try {
      const user = requireJoinedRoom(socket, payload?.roomId);
      const { shareRoomMessages } = require('../chat/momentShare');
      const { momentRepository } = require('../moment/momentRepository');
      const data = await shareRoomMessages({
        roomRepository: repository,
        momentRepository,
        uploadDirectory: repository.uploadDirectory,
        user,
        roomId: payload.roomId,
        messageIds: payload?.messageIds
      });
      if (typeof ack === 'function') ack({ ok: true, data });
    } catch (error) {
      if (typeof ack === 'function') {
        ack({
          ok: false,
          error: error instanceof Error ? error.message : '分享失败，请重试',
          ...(error?.code ? { code: error.code } : {})
        });
      }
    }
  });

  socket.on('chat:history', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId, true);
      expirePolls(io);
      return repository.getHistory(payload.roomId, { before: payload?.before, limit: payload?.limit, user });
    });
  });

  socket.on('poll:create', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId);
      const message = repository.createPoll(socket.data.roomId, user, payload);
      broadcastPollMessage(io, message);
      broadcastRoomsChanged(io, repository.getRoom(message.roomId));
      return message;
    });
  });

  socket.on('poll:vote', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId, true);
      expirePolls(io);
      const message = repository.votePoll(socket.data.roomId, payload?.messageId, user, payload);
      broadcastPollMessage(io, message);
      return message;
    });
  });

  socket.on('poll:close', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId, true);
      expirePolls(io);
      const result = repository.closePoll(socket.data.roomId, payload?.messageId, user);
      broadcastPollClosed(io, result);
      return result.message;
    });
  });

  socket.on('poll:get', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId, true);
      expirePolls(io);
      return repository.getPoll(socket.data.roomId, payload?.messageId, user);
    });
  });

  socket.on('chat:send', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId);
      const roomId = socket.data.roomId;
      const clientMessageId = payload?.clientMessageId;
      if (clientMessageId && repository.getRoom(roomId)?.kind === 'direct') {
        const prior = repository.messages.get(roomId)?.findLast(m => m.senderKey === user.publicKey && m.clientMessageId === clientMessageId);
        if (prior) return repository.toPublicMessage(prior, user);
      }
      const message = repository.addMessage(roomId, user, payload);
      io.to(socket.data.roomId).emit('chat:message', message);
      notifyDirectChanged(io, socket.data.roomId);
      broadcastRoomsChanged(io, repository.getRoom(socket.data.roomId));
      return message;
    });
  });

  socket.on('game:create', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId);
      const message = repository.createGame(socket.data.roomId, user, payload);
      io.to(socket.data.roomId).emit('chat:message', message);
      broadcastRoomsChanged(io, repository.getRoom(message.roomId));
      return message;
    });
  });

  socket.on('game:act', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId);
      const message = repository.actOnGame(socket.data.roomId, payload?.messageId, user, payload);
      io.to(socket.data.roomId).emit('chat:message', message);
      return message;
    });
  });

  socket.on('game:peek', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId);
      return repository.peekGame(socket.data.roomId, payload?.messageId, user);
    });
  });

  const governance = (action) => (payload, ack) => respond(ack, () => {
    const user = requireUser(socket);
    const admin = isSuperAdmin(socket);
    const room = action(payload || {}, user, { isAdmin: admin });
    broadcastRoomUpdated(io, room);
    broadcastRoomsChanged(io, room);
    return presentRoom(room, user, admin);
  });
  socket.on('room:announcement', governance((p, user, o) => repository.updateAnnouncement(p.roomId, p.text, user, o)));
  socket.on('room:rules', governance((p, user, o) => repository.updateRules(p.roomId, p.text, user, o)));
  socket.on('room:pin', governance((p, user, o) => repository.pinMessage(p.roomId, p.messageId, user, o)));
  socket.on('room:unpin', governance((p, user, o) => repository.unpinMessage(p.roomId, p.messageId, user, o)));

  socket.on('room:members', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId);
      void user;
      return { roomId: payload.roomId, members: buildRoomMembers(io, repository.getRoom(payload.roomId)) };
    });
  });

  socket.on('room:kick', (payload, ack) => {
    respond(ack, () => {
      const user = requireUser(socket);
      const admin = isSuperAdmin(socket);
      const profile = profileRepository.getByUserId(payload?.targetUserId);
      if (!profile?.uuid) throw new RoomRepositoryError('成员不存在', 'ROOM_KICK_TARGET_NOT_FOUND');
      const targetId = `guest-${profile.uuid}`;
      for (const targetSocket of io.sockets.sockets.values()) {
        if (targetSocket.data.user?.id === targetId && isSuperAdmin(targetSocket)) {
          throw new RoomRepositoryError('不能移出超级管理员', 'ROOM_KICK_FORBIDDEN');
        }
      }
      const result = repository.kickMember(payload?.roomId, targetId, user, { isAdmin: admin });
      kickRoomUser(io, result.room.id, targetId, result.mode);
      emitToUser(io, targetId, 'social:changed');
      emitMembersChanged(io, result.room.id);
      if (result.mode === 'revoked') notifyRoomAccessChanged(io, result.room, targetId);
      broadcastRoomsChanged(io, result.room);
      return { roomId: result.room.id, members: buildRoomMembers(io, result.room) };
    });
  });

  socket.on('chat:delete', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId);
      const wasPinned = repository.getRoom(socket.data.roomId)?.pinnedMessageIds?.includes(payload?.messageId);
      const message = repository.deleteMessage(socket.data.roomId, payload?.messageId, user, { isAdmin: isSuperAdmin(socket) });
      if (wasPinned) broadcastRoomUpdated(io, repository.getRoom(socket.data.roomId));
      io.to(socket.data.roomId).emit('chat:deleted', { roomId: socket.data.roomId, messageId: message.id });
      notifyDirectChanged(io, socket.data.roomId);
      broadcastRoomsChanged(io, repository.getRoom(socket.data.roomId));
      return { roomId: socket.data.roomId, messageId: message.id };
    });
  });

  socket.on('chat:recall', (payload, ack) => {
    respond(ack, () => {
      const user = requireJoinedRoom(socket, payload?.roomId);
      const wasPinned = repository.getRoom(socket.data.roomId)?.pinnedMessageIds?.includes(payload?.messageId);
      const message = repository.recallMessage(socket.data.roomId, payload?.messageId, user);
      if (wasPinned) broadcastRoomUpdated(io, repository.getRoom(socket.data.roomId));
      io.to(socket.data.roomId).emit('chat:recalled', { roomId: socket.data.roomId, messageId: message.id });
      notifyDirectChanged(io, socket.data.roomId);
      broadcastRoomsChanged(io, repository.getRoom(socket.data.roomId));
      return { roomId: socket.data.roomId, messageId: message.id };
    });
  });

  socket.on('disconnect', reason => leaveCurrentRoom(socket, io, reason));
};

function adminListRooms() {
  return repository.getAdminRooms().map((room) => ({ ...room, onlineCount: roomMembers.get(room.id)?.size || 0 }));
}

function adminListRoomAccess() {
  return repository.listAllRoomAccess().map((record) => ({
    ...record,
    roomName: record.room.name,
    roomCode: record.room.code
  }));
}

function adminChangeRoomAccess(roomId, requesterId, action, adminId, io) {
  const options = { isAdmin: true, adminId };
  const result = action === 'revoked'
    ? repository.revokeRoomAccess(roomId, requesterId, null, options)
    : repository.decideRoomAccess(roomId, requesterId, action, null, options);
  if (action === 'revoked') evictRoomUser(io, roomId, result.record.requesterId);
  notifyRoomAccessChanged(io, result.room, result.record.requesterId);
  return repository.toPublicAccessRecord(result.record);
}

function adminUpdateRoom(roomId, input, io) {
  const room = repository.updateRoomAsAdmin(roomId, input);
  broadcastRoomUpdated(io, room);
  broadcastRoomsChanged(io);
  io.emit('topics:changed');
  return { ...repository.getAdminRooms().find((item) => item.id === room.id), onlineCount: roomMembers.get(room.id)?.size || 0 };
}

function adminDeleteRoom(roomId, io) {
  const room = repository.deleteRoomAsAdmin(roomId);
  io.to(room.id).emit('room:deleted', { roomId: room.id });
  removeDeletedRoomMembers(room.id, io);
  broadcastRoomsChanged(io);
  io.emit('topics:changed');
  io.emit('topics:inbox-changed');
  return room;
}

function adminDeleteUserData(profile, io) {
  const deletedUserId = profile?.uuid ? `guest-${profile.uuid}` : '';
  const result = repository.deleteUserData(profile);
  io.emit('social:changed');
  io.emit('topics:changed');
  io.emit('topics:inbox-changed');
  for (const room of result.deletedRooms) {
    io.to(room.id).emit('room:deleted', { roomId: room.id });
    removeDeletedRoomMembers(room.id, io);
  }
  for (const message of result.deletedMessages) {
    io.to(message.roomId).emit('chat:deleted', { roomId: message.roomId, messageId: message.id });
  }
  if (deletedUserId) {
    for (const roomId of [...roomMembers.keys()]) evictRoomUser(io, roomId, deletedUserId);
  }
  if (result.deletedRooms.length > 0 || result.deletedMessages.length > 0 || result.deletedAccessCount > 0) broadcastRoomsChanged(io);
  return result;
}

module.exports = {
  expireBottles: () => repository.bottles.sweep(Date.now()),
  adminBottleReports: () => repository.bottles.reports(),
  adminReviewBottle: (id, remove, io) => {
    repository.bottles.moderate(id, remove);
    if (remove) io.emit('social:changed');
  },
  adminListDirects: () => repository.listDirects(null, { isAdmin: true }),
  adminDirectHistory: (roomId, before) => {
    if (repository.getRoomOrThrow(roomId).kind !== 'direct') throw new RoomRepositoryError('私信不存在', 'ROOM_NOT_FOUND');
    return repository.getHistory(roomId, { before });
  },
  mountCallSharing: (app, io) => calls.sharing.mount(app, io),
  mountGameRoutes: (app, io) => {
    const { GameScoreRepository } = require('../games/scoreRepository');
    const { createGameRouter } = require('../games/routes');
    const scoreRepository = new GameScoreRepository({ resolveProfile });
    app.locals.gameScores = scoreRepository;
    app.use('/api/games', createGameRouter({
      repository,
      scoreRepository,
      io,
      notifyDirectChanged,
      broadcastRoomsChanged,
      getOnlineCount: (roomId) => roomMembers.get(roomId)?.size || 0
    }));
  },
  adminChangeRoomAccess,
  adminDeleteRoom,
  adminDeleteUserData,
  adminListRoomAccess,
  adminListRooms,
  adminUpdateRoom,
  onSocket,
  startPollScheduler
};
