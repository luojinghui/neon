import { io, type Socket } from 'socket.io-client';
import { subscribeAdminSessionChanges } from '../../admin/sessionEvents';
import type { CallTransport } from '@/modules/webrtc/types';
import type {
  ChatRoom,
  ChatUser,
  CreateRoomInput,
  GameActionInput,
  GameCreateInput,
  ImposterCard,
  HistoryPage,
  JoinRoomResult,
  MessageDeletedEvent,
  MessageRecalledEvent,
  OutgoingMessage,
  PollCreateInput,
  RoomAccessChangedEvent,
  RoomAccessManagement,
  RoomAccessSummary,
  RoomDeletedEvent,
  MomentShareResult,
  RoomKickedEvent,
  RoomPokedEvent,
  RoomMember,
  ServerChatMessage,
  UpdateRoomInput
} from './types';

type Ack<T> = { ok: true; data: T } | { ok: false; error: string; code?: string; data?: unknown };
type Unsubscribe = () => void;

export class SocketChatError extends Error {
  constructor(message: string, public readonly code = '', public readonly data?: unknown) {
    super(message);
    this.name = 'SocketChatError';
  }
}

export class SocketChatTransport {
  private socket: Socket | null = null;
  private unsubscribeAdminSession: Unsubscribe | null = null;

  private connecting: Promise<void> | null = null;

  public get connected(): boolean {
    return this.socket?.connected === true;
  }

  public connect(user: ChatUser): Promise<void> {
    if (this.socket && (this.socket.auth as { user: ChatUser }).user.uuid !== user.uuid) {
      return Promise.reject(new Error('身份已变更，请刷新页面'));
    }
    if (this.connected) return Promise.resolve();
    if (this.connecting) return this.connecting;
    const pending = this.open(user).finally(() => {
      if (this.connecting === pending) this.connecting = null;
    });
    this.connecting = pending;
    return pending;
  }

  private open(user: ChatUser): Promise<void> {
    if (!this.socket) {
      this.socket = io({ path: '/im', autoConnect: false, transports: ['websocket', 'polling'], auth: { user } });
      this.unsubscribeAdminSession = subscribeAdminSessionChanges(() => {
        // A new handshake reads the latest HttpOnly admin cookie after login/logout.
        this.socket?.disconnect().connect();
      });
    } else {
      this.socket.auth = { user };
    }

    return new Promise((resolve, reject) => {
      const socket = this.requireSocket();
      const timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('连接聊天服务超时'));
      }, 8000);
      const cleanup = () => {
        window.clearTimeout(timer);
        socket.off('connect', handleConnect);
        socket.off('connect_error', handleError);
      };
      const handleConnect = () => {
        cleanup();
        resolve();
      };
      const handleError = (error: Error) => {
        cleanup();
        reject(new Error(error.message || '聊天服务连接失败'));
      };

      socket.once('connect', handleConnect);
      socket.once('connect_error', handleError);
      socket.connect();
    });
  }

  public disconnect(): void {
    this.connecting = null;
    this.unsubscribeAdminSession?.();
    this.unsubscribeAdminSession = null;
    this.socket?.disconnect();
    this.socket = null;
  }

  public subscribeTogether(listener: (event: import('../together/types').TogetherEvent) => void) {
    const socket = this.requireSocket();
    socket.on('together:event', listener);
    return () => { socket.off('together:event', listener); };
  }

  public callTransport(): CallTransport {
    // 延迟取 socket：页面重挂载或重连时 socket 可能被重建，创建 transport 时不应要求已就绪。
    const listen = (event: string, listener: (...args: any[]) => void) => {
      const socket = this.socket;
      if (!socket) return () => undefined;
      socket.on(event, listener);
      return () => { socket.off(event, listener); };
    };
    return {
      request: async <T>(event: string, payload: unknown) => this.emitWithAck<T>(event, payload),
      onState: (listener) => listen('call:state', listener),
      onSignal: (listener) => listen('call:signal', listener),
      onSharing: (listener) => listen('call:sharing', listener)
    };
  }

  public listRooms(): Promise<ChatRoom[]> {
    return this.emitWithAck<ChatRoom[]>('rooms:list');
  }

  public createRoom(input: CreateRoomInput): Promise<ChatRoom> {
    return this.emitWithAck<ChatRoom>('rooms:create', input);
  }

  public updateRoom(input: UpdateRoomInput): Promise<ChatRoom> {
    return this.emitWithAck<ChatRoom>('rooms:update', input);
  }

  public deleteRoom(roomId: string): Promise<{ roomId: string }> {
    return this.emitWithAck<{ roomId: string }>('rooms:delete', { roomId });
  }

  public searchRoom(query: string): Promise<ChatRoom | null> {
    return this.emitWithAck<ChatRoom | null>('rooms:search', { query });
  }

  public poke(roomId: string, targetUserId: string): Promise<{ ok: true }> {
    return this.emitWithAck<{ ok: true }>('room:poke', { roomId, targetUserId });
  }

  public shareMoment(roomId: string, messageIds: string[]): Promise<MomentShareResult> {
    return this.emitWithAck<MomentShareResult>('room:share-moment', { roomId, messageIds });
  }

  public joinRoom(roomId: string, password = '', inviteToken = '', confirm = false): Promise<JoinRoomResult> {
    return this.emitWithAck<JoinRoomResult>(confirm ? 'room:join' : 'room:open', { roomId, password, inviteToken });
  }

  public requestRoomAccess(roomId: string, note = ''): Promise<{ access: RoomAccessSummary }> {
    return this.emitWithAck<{ access: RoomAccessSummary }>('room:access:request', { roomId, note });
  }

  public getRoomAccessManagement(roomId: string): Promise<RoomAccessManagement> {
    return this.emitWithAck<RoomAccessManagement>('room:access:list', { roomId });
  }

  public decideRoomAccess(roomId: string, requesterId: string, decision: 'approved' | 'rejected'): Promise<RoomAccessManagement> {
    return this.emitWithAck<RoomAccessManagement>('room:access:decide', { roomId, requesterId, decision });
  }

  public revokeRoomAccess(roomId: string, requesterId: string): Promise<RoomAccessManagement> {
    return this.emitWithAck<RoomAccessManagement>('room:access:revoke', { roomId, requesterId });
  }

  public rotateRoomInvite(roomId: string): Promise<{ roomId: string; inviteToken: string }> {
    return this.emitWithAck<{ roomId: string; inviteToken: string }>('room:invite:rotate', { roomId });
  }

  public updateRoomAnnouncement(roomId: string, text: string): Promise<ChatRoom> {
    return this.emitWithAck<ChatRoom>('room:announcement', { roomId, text });
  }

  public updateRoomRules(roomId: string, text: string): Promise<ChatRoom> {
    return this.emitWithAck<ChatRoom>('room:rules', { roomId, text });
  }

  public pinMessage(roomId: string, messageId: string, pinned: boolean): Promise<ChatRoom> {
    return this.emitWithAck<ChatRoom>(pinned ? 'room:pin' : 'room:unpin', { roomId, messageId });
  }

  public listRoomMembers(roomId: string): Promise<{ roomId: string; members: RoomMember[] }> {
    return this.emitWithAck<{ roomId: string; members: RoomMember[] }>('room:members', { roomId });
  }

  public kickRoomMember(roomId: string, targetUserId: string): Promise<{ roomId: string; members: RoomMember[] }> {
    return this.emitWithAck<{ roomId: string; members: RoomMember[] }>('room:kick', { roomId, targetUserId });
  }

  public onRoomKicked(listener: (event: RoomKickedEvent) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('room:kicked', listener);
    return () => socket.off('room:kicked', listener);
  }

  public onRoomMembersChanged(listener: (event: { roomId: string }) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('room:members:changed', listener);
    return () => socket.off('room:members:changed', listener);
  }

  public async leaveRoom(): Promise<null> {
    return this.emitWithAck<null>('room:leave');
  }

  public getHistory(roomId: string, before: number | null, limit = 50): Promise<HistoryPage> {
    return this.emitWithAck<HistoryPage>('chat:history', { roomId, before, limit });
  }

  public sendMessage(roomId: string, message: OutgoingMessage): Promise<ServerChatMessage> {
    return this.emitWithAck<ServerChatMessage>('chat:send', { roomId, ...message });
  }

  public createGame(roomId: string, input: GameCreateInput): Promise<ServerChatMessage> {
    return this.emitWithAck<ServerChatMessage>('game:create', { roomId, ...input });
  }

  public actOnGame(roomId: string, input: GameActionInput): Promise<ServerChatMessage> {
    return this.emitWithAck<ServerChatMessage>('game:act', { roomId, ...input });
  }

  public peekGame(roomId: string, messageId: string): Promise<ImposterCard> {
    return this.emitWithAck<ImposterCard>('game:peek', { roomId, messageId });
  }

  public createPoll(roomId: string, input: PollCreateInput): Promise<ServerChatMessage> {
    return this.emitWithAck<ServerChatMessage>('poll:create', { roomId, ...input });
  }

  public votePoll(roomId: string, messageId: string, optionId: string): Promise<ServerChatMessage> {
    return this.emitWithAck<ServerChatMessage>('poll:vote', { roomId, messageId, optionId });
  }

  public closePoll(roomId: string, messageId: string): Promise<ServerChatMessage> {
    return this.emitWithAck<ServerChatMessage>('poll:close', { roomId, messageId });
  }

  public getPoll(roomId: string, messageId: string): Promise<ServerChatMessage> {
    return this.emitWithAck<ServerChatMessage>('poll:get', { roomId, messageId });
  }

  public deleteMessage(roomId: string, messageId: string): Promise<MessageDeletedEvent> {
    return this.emitWithAck<MessageDeletedEvent>('chat:delete', { roomId, messageId });
  }

  public recallMessage(roomId: string, messageId: string): Promise<MessageRecalledEvent> {
    return this.emitWithAck<MessageRecalledEvent>('chat:recall', { roomId, messageId });
  }

  public onMessage(listener: (message: ServerChatMessage) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('chat:message', listener);
    return () => socket.off('chat:message', listener);
  }

  public onMessageDeleted(listener: (event: MessageDeletedEvent) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('chat:deleted', listener);
    return () => socket.off('chat:deleted', listener);
  }

  public onMessageRecalled(listener: (event: MessageRecalledEvent) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('chat:recalled', listener);
    return () => socket.off('chat:recalled', listener);
  }

  public onPoked(listener: (event: RoomPokedEvent) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('room:poked', listener);
    return () => socket.off('room:poked', listener);
  }

  public onRoomsChanged(listener: () => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('rooms:changed', listener);
    return () => socket.off('rooms:changed', listener);
  }

  public onRoomUpdated(listener: (room: ChatRoom) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('room:updated', listener);
    return () => socket.off('room:updated', listener);
  }

  public onRoomDeleted(listener: (event: RoomDeletedEvent) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('room:deleted', listener);
    return () => socket.off('room:deleted', listener);
  }

  public onRoomAccessChanged(listener: (event: RoomAccessChangedEvent) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('room:access:changed', listener);
    return () => socket.off('room:access:changed', listener);
  }

  public onRoomAccessRequested(listener: (event: RoomAccessChangedEvent) => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('room:access:requested', listener);
    return () => socket.off('room:access:requested', listener);
  }

  public onConnectionChange(listener: (connected: boolean) => void): Unsubscribe {
    const socket = this.requireSocket();
    const onConnect = () => listener(true);
    const onDisconnect = () => listener(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }

  public onSocialChanged(listener: () => void): Unsubscribe {
    const socket = this.requireSocket();
    socket.on('social:changed', listener);
    return () => { socket.off('social:changed', listener); };
  }

  public async emitWithAck<T>(event: string, payload?: unknown): Promise<T> {
    const socket = this.requireSocket();
    if (!socket.connected) throw new Error('聊天服务未连接');

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('请求超时，请重试')), 8000);
      const ack = (response: Ack<T>) => {
        window.clearTimeout(timer);
        if (response?.ok) resolve(response.data);
        else reject(new SocketChatError(response?.error || '请求失败', response?.code, response?.data));
      };

      if (payload === undefined) socket.emit(event, ack);
      else socket.emit(event, payload, ack);
    });
  }

  private requireSocket(): Socket {
    if (!this.socket) throw new Error('聊天服务尚未初始化');
    return this.socket;
  }
}

// The root SocialProvider owns the connection. Routes only own their subscriptions.
export const chatTransport = new SocketChatTransport();
