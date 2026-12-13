import { message as toast } from '@/components/ui/message';
import { useSoulStore } from '../store';
import { ensureCurrentProfile, getOrCreateIdentity } from '../../profile/client';
import { isPublicPlanet, readRoomHistory, readRoomListCache, removeRoomHistory, writeRoomHistory, writeRoomListCache } from './roomListCache';
import { chatTransport, SocketChatError } from './socketTransport';
import type {
  ChatAttachment,
  ChatMessage,
  ChatRoom,
  ChatUser,
  CreateRoomInput,
  GameActionInput,
  GameCreateInput,
  ImposterCard,
  OutgoingMessage,
  PollCreateInput,
  RoomAccessChangedEvent,
  RoomAccessGateData,
  MomentShareResult,
  RoomAccessManagement,
  RoomMember,
  RoomPokedEvent,
  ServerChatMessage,
  UpdateRoomInput
} from './types';

const CACHE_PREFIX = 'soul:room-cache:';
const CACHE_VERSION_KEY = 'soul:room-cache-version';
const CACHE_VERSION = '3';

type CoreMode = 'list' | 'room' | null;

export class SoulChat {
  private readonly transport = chatTransport;
  private user: ChatUser | null = null;
  private mode: CoreMode = null;
  private roomId = '';
  private lastRead = '';
  private drafts = new Map<string, string>();
  private roomPassword = '';
  private inviteToken = '';
  private sessionId = 0;
  private cachePrepared = false;
  private roomsRequest = 0;
  private unsubscribers: Array<() => void> = [];
  private pokeTimer = 0;
  private liveList = false;
  private joinRequest = 0;
  private awaitingHandshake = false;
  private recovering = false;
  private readonly observers = new Set<(online: boolean, activity?: string) => void>();

  public record(event: string, reason?: string) {
    this.transport.record(event, reason);
  }

  public onRecovery(listener: (online: boolean, activity?: string) => void) {
    this.observers.add(listener);
    return () => { this.observers.delete(listener); };
  }

  private recovery(online: boolean, activity?: string) {
    this.recovering = !online;
    for (const listener of this.observers) listener(online, activity);
  }
  private refreshTimer?: ReturnType<typeof setTimeout>;

  private async hydrateRoomsFromCache(owner: string, session: number): Promise<void> {
    const store = useSoulStore.getState();
    if (store.listOwner === owner && store.roomsState === 'ready') return;
    useSoulStore.setState({ listOwner: owner, rooms: [], roomsState: 'loading', roomsError: '' });
    const rooms = await readRoomListCache(owner);
    if (rooms && session === this.sessionId && useSoulStore.getState().roomsState !== 'ready') {
      store.setRooms(rooms, owner);
    }
  }

  private async previewRoom(owner: string, roomId: string, session: number): Promise<void> {
    // Only the live list can identify a still-public room. A disk snapshot cannot grant access.
    if (!this.liveList || this.inviteToken || !useSoulStore.getState().rooms.some(room => room.id === roomId && isPublicPlanet(room))) return;
    const messages = await readRoomHistory(owner, roomId);
    const store = useSoulStore.getState();
    if (!messages?.length || session !== this.sessionId || !this.liveList ||
        store.accessState !== 'joining' || store.listOwner !== owner || store.messages.length) return;
    const room = store.rooms.find(item => item.id === roomId);
    if (room && isPublicPlanet(room)) store.setMessages(messages);
  }

  public initList(): Promise<void> {
    return this.activate('list');
  }

  public initRoom(roomId: string, inviteToken = ''): Promise<void> {
    return this.activate('room', roomId, inviteToken);
  }

  private async activate(mode: 'list' | 'room', roomId = '', inviteToken = ''): Promise<void> {
    if (this.mode) this.deactivate();
    this.prepareBrowserCache();
    const owner = getOrCreateIdentity().uuid;
    if (this.user && this.user.uuid !== owner) this.destroy();
    const session = ++this.sessionId;
    this.mode = mode;
    this.roomId = roomId;
    this.inviteToken = inviteToken.trim();
    const store = useSoulStore.getState();
    void this.hydrateRoomsFromCache(owner, session);
    if (mode === 'room') {
      this.lastRead = '';
      store.prepareRoom(roomId);
      store.setInputText(this.drafts.get(owner + ':' + roomId) || '');
      void this.previewRoom(owner, roomId, session);
    }
    if (!this.transport.connected) store.setConnectionState('connecting');

    try {
      const user = await ensureCurrentProfile();
      if (session !== this.sessionId) return;
      if (user.uuid !== owner) throw new Error('身份已变更，请刷新页面');
      this.user = user;
      this.awaitingHandshake = true;
      const pending = this.transport.connect(user);
      this.bindCommonEvents();
      if (mode === 'room') this.bindRoomEvents();
      await pending;
      if (session !== this.sessionId) return;
      this.awaitingHandshake = false;
      store.setConnectionState('connected');
      if (mode === 'list') {
        await this.loadRooms();
      } else {
        const joining = this.joinRoom(roomId);
        if (!this.liveList) void this.loadRooms(true);
        await joining;
      }
    } catch (error) {
      if (session !== this.sessionId) return;
      this.awaitingHandshake = false;
      if (!this.transport.connected) store.setConnectionState('error');
      if (mode === 'room') this.handleJoinError(error);
      else store.setRoomsState(useSoulStore.getState().roomsState === 'ready' ? 'ready' : 'error', this.getErrorMessage(error));
    }
  }

  // A page owns its room and listeners. The global unread-message service keeps the socket alive.
  public deactivate(): void {
    if (!this.mode) return;
    if (this.roomId && this.user) {
      const { inputText, accessState, room } = useSoulStore.getState();
      const draftKey = this.user.uuid + ':' + this.roomId;
      if (inputText && accessState === 'granted' && !room?.readOnly) this.drafts.set(draftKey, inputText);
      else this.drafts.delete(draftKey);
    }
    clearTimeout(this.pokeTimer);
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
    this.sessionId++;
    this.joinRequest++;
    for (const unsubscribe of this.unsubscribers.splice(0)) unsubscribe();
    if (this.mode === 'room' && this.transport.connected) void this.transport.leaveRoom().catch(() => undefined);
    this.transport.forgetRoom();
    this.awaitingHandshake = this.recovering = false;
    this.mode = null;
    this.roomId = '';
    this.roomPassword = '';
    this.inviteToken = '';
    useSoulStore.getState().prepareRoom('');
    useSoulStore.getState().clearRoomPoke();
  }

  public destroy(): void {
    this.deactivate();
    this.liveList = false;
    this.user = null;
    useSoulStore.getState().reset();
  }

  public together<T = void>(payload: Record<string, unknown>) {
    return this.transport.emitWithAck<T>('together', payload);
  }

  public subscribeTogether(listener: (event: import('../together/types').TogetherEvent) => void) {
    return this.transport.subscribeTogether(listener);
  }

  public getCallTransport() {
    return this.transport.callTransport();
  }

  public async markRead(): Promise<void> {
    const store = useSoulStore.getState();
    const last = store.messages.at(-1);
    if (!store.room || store.room.self || store.accessState !== 'granted' || !last || document.visibilityState !== 'visible') return;
    if (last.id === this.lastRead || last.roomId !== this.roomId) return;
    this.lastRead = last.id;
    try {
      await this.transport.emitWithAck('direct:read', { roomId: this.roomId, messageId: last.id });
    } catch {
      if (this.lastRead === last.id) this.lastRead = '';
    }
  }

  public async loadRooms(silent = false): Promise<void> {
    const store = useSoulStore.getState();
    const session = this.sessionId;
    const request = ++this.roomsRequest;
    const hasCache = store.roomsState === 'ready';
    if (!silent && !hasCache) store.setRoomsState('loading');
    try {
      const rooms = await this.transport.listRooms();
      if (session !== this.sessionId || request !== this.roomsRequest) return;
      if (!this.user) return;
      const firstList = !this.liveList;
      this.liveList = true;
      store.setRooms(rooms, this.user.uuid);
      const current = useSoulStore.getState();
      if (this.mode === 'room' && current.accessState === 'joining') {
        if (firstList) void this.previewRoom(this.user.uuid, this.roomId, session);
        if (current.messages.length && !rooms.some(room => room.id === this.roomId && isPublicPlanet(room))) {
          current.setMessages([]);
          this.removeRoomCache(this.roomId);
        }
      }
      void writeRoomListCache(this.user.uuid, rooms);
    } catch (error) {
      if (session === this.sessionId && request === this.roomsRequest) store.setRoomsState(useSoulStore.getState().roomsState === 'ready' ? 'ready' : 'error', this.getErrorMessage(error));
    }
  }

  public async createRoom(input: CreateRoomInput): Promise<ChatRoom> {
    const normalized = {
      name: input.name.trim(),
      description: input.description.trim(),
      tags: [] as string[],
      hidden: input.hidden,
      isPrivate: input.isPrivate === true,
      passwordEnabled: input.isPrivate !== true && input.passwordEnabled === true,
      password: input.isPrivate === true ? '' : input.password?.trim() || ''
    };
    if (!normalized.name) throw new Error('请输入群组名称');
    this.validatePassword(normalized.passwordEnabled, normalized.password);

    const room = await this.transport.createRoom(normalized);
    await this.loadRooms(true);
    return room;
  }

  public async updateRoom(input: UpdateRoomInput): Promise<ChatRoom> {
    const normalized = {
      roomId: input.roomId,
      name: input.name.trim(),
      description: input.description.trim(),
      tags: [] as string[],
      hidden: input.hidden,
      isPrivate: input.isPrivate === true,
      passwordEnabled: input.isPrivate !== true && input.passwordEnabled === true,
      password: input.isPrivate === true ? '' : input.password?.trim() || ''
    };
    if (!normalized.name) throw new Error('请输入群组名称');
    this.validatePassword(normalized.passwordEnabled, normalized.password, true);
    const room = await this.transport.updateRoom(normalized);
    if (this.mode === 'room' && this.roomId === room.id) useSoulStore.getState().setRoom(room);
    await this.loadRooms(true);
    return room;
  }

  public async deleteRoom(roomId: string): Promise<void> {
    await this.transport.deleteRoom(roomId);
    this.removeRoomCache(roomId);
    await this.loadRooms(true);
  }

  public async searchRoom(query: string): Promise<ChatRoom | null> {
    const roomId = query.trim();
    if (!roomId) throw new Error('请输入聊天 ID');
    return this.transport.searchRoom(roomId);
  }

  public async submitRoomPassword(password: string): Promise<boolean> {
    const normalized = password.trim();
    this.validatePassword(true, normalized);
    this.roomPassword = normalized;
    useSoulStore.getState().setAccessState('joining');
    try {
      await this.joinRoom(this.roomId);
      return true;
    } catch (error) {
      this.handleJoinError(error);
      return false;
    }
  }

  public async requestRoomAccess(note = ''): Promise<boolean> {
    if (!this.roomId) return false;
    const session = this.sessionId;
    try {
      if (useSoulStore.getState().room?.isPrivate === false) {
        await this.joinRoom(this.roomId, true);
        return true;
      }
      const result = await this.transport.requestRoomAccess(this.roomId, note);
      if (session !== this.sessionId) return false;
      this.applyAccessState(result.access);
      return true;
    } catch (error) {
      if (session !== this.sessionId) return false;
      if (error instanceof SocketChatError && ['ROOM_ACCESS_ALREADY_GRANTED', 'ROOM_ACCESS_NOT_REQUIRED'].includes(error.code)) {
        try {
          await this.joinRoom(this.roomId);
          return true;
        } catch (joinError) {
          this.handleJoinError(joinError);
          return false;
        }
      }
      this.handleJoinError(error);
      return false;
    }
  }

  public getRoomAccessManagement(): Promise<RoomAccessManagement> {
    if (!this.roomId) return Promise.reject(new Error('聊天尚未加载'));
    return this.transport.getRoomAccessManagement(this.roomId);
  }

  public decideRoomAccess(requesterId: string, decision: 'approved' | 'rejected'): Promise<RoomAccessManagement> {
    if (!this.roomId) return Promise.reject(new Error('聊天尚未加载'));
    return this.transport.decideRoomAccess(this.roomId, requesterId, decision);
  }

  public revokeRoomAccess(requesterId: string): Promise<RoomAccessManagement> {
    if (!this.roomId) return Promise.reject(new Error('聊天尚未加载'));
    return this.transport.revokeRoomAccess(this.roomId, requesterId);
  }

  public async updateRoomAnnouncement(text: string): Promise<void> {
    if (!this.roomId) throw new Error('聊天尚未加载');
    const session = this.sessionId;
    const room = await this.transport.updateRoomAnnouncement(this.roomId, text);
    if (session === this.sessionId) useSoulStore.getState().setRoom(room);
  }

  public async updateRoomRules(text: string): Promise<void> {
    if (!this.roomId) throw new Error('聊天尚未加载');
    const session = this.sessionId;
    const room = await this.transport.updateRoomRules(this.roomId, text);
    if (session === this.sessionId) useSoulStore.getState().setRoom(room);
  }

  public async pinMessage(messageId: string, pinned: boolean): Promise<boolean> {
    if (!this.roomId) return false;
    try {
      const session = this.sessionId;
      const room = await this.transport.pinMessage(this.roomId, messageId, pinned);
      if (session === this.sessionId) useSoulStore.getState().setRoom(room);
      return true;
    } catch (error) {
      toast.error(this.getErrorMessage(error));
      return false;
    }
  }

  public async listRoomMembers(): Promise<RoomMember[]> {
    if (!this.roomId) return [];
    return (await this.transport.listRoomMembers(this.roomId)).members;
  }

  public async kickRoomMember(targetUserId: string): Promise<RoomMember[]> {
    if (!this.roomId) throw new Error('聊天尚未加载');
    return (await this.transport.kickRoomMember(this.roomId, targetUserId)).members;
  }

  public async rotateRoomInvite(): Promise<string> {
    if (!this.roomId) throw new Error('聊天尚未加载');
    return (await this.transport.rotateRoomInvite(this.roomId)).inviteToken;
  }

  public async sendTextMessage(text: string, clientMessageId?: string): Promise<boolean> {
    const content = text.trim();
    if (!content || !this.roomId) return false;
    const sent = await this.sendMessage({ type: 'text', content, clientMessageId });
    if (sent && useSoulStore.getState().inputText === text) useSoulStore.getState().setInputText('');
    return sent;
  }

  public async sendEmoji(emoji: string): Promise<boolean> {
    return this.sendMessage({ type: 'text', content: emoji });
  }

  public async replyWithEmoji(messageId: string, emoji: string): Promise<boolean> {
    const message = useSoulStore.getState().messages.find((item) => item.id === messageId);
    if (!message || message.isLocal) return false;
    return this.sendMessage({ type: 'text', content: emoji, replyToId: messageId });
  }

  public createGame(input: GameCreateInput): Promise<boolean> {
    return this.sendGameRequest(() => this.transport.createGame(this.roomId, input));
  }

  public actOnGame(input: GameActionInput): Promise<boolean> {
    return this.sendGameRequest(() => this.transport.actOnGame(this.roomId, input));
  }

  /** 卧底词身份牌只通过应答返回给自己，不进入消息和缓存。 */
  public async peekGame(messageId: string): Promise<ImposterCard> {
    const store = useSoulStore.getState();
    if (!this.roomId || store.connectionState !== 'connected' || store.accessState !== 'granted') {
      throw new Error('聊天服务正在重连，请稍后再试');
    }
    return this.transport.peekGame(this.roomId, messageId);
  }

  public getSelfKey(): string {
    return this.user?.publicKey || '';
  }

  public createPoll(input: PollCreateInput): Promise<ServerChatMessage> {
    return this.sendPollRequest(() => this.transport.createPoll(this.roomId, input));
  }

  public votePoll(messageId: string, optionId: string): Promise<ServerChatMessage> {
    return this.sendPollRequest(() => this.transport.votePoll(this.roomId, messageId, optionId));
  }

  public closePoll(messageId: string): Promise<ServerChatMessage> {
    return this.sendPollRequest(() => this.transport.closePoll(this.roomId, messageId));
  }

  public getPoll(messageId: string): Promise<ServerChatMessage> {
    return this.sendPollRequest(() => this.transport.getPoll(this.roomId, messageId));
  }

  private async sendPollRequest(request: () => Promise<ServerChatMessage>): Promise<ServerChatMessage> {
    const store = useSoulStore.getState();
    if (!this.roomId || store.connectionState !== 'connected' || store.accessState !== 'granted') {
      throw new Error('聊天服务正在重连，请稍后再试');
    }
    const sessionId = this.sessionId;
    const message = await request();
    if (sessionId !== this.sessionId) throw new Error('已离开当前聊天');
    this.handleIncomingMessage(message);
    return message;
  }

  private async sendGameRequest(request: () => Promise<ServerChatMessage>): Promise<boolean> {
    const store = useSoulStore.getState();
    if (!this.roomId || store.isSending) return false;
    store.setChatError('');
    if (store.connectionState !== 'connected' || store.accessState !== 'granted') {
      store.setChatError('聊天服务正在重连，请稍后再试');
      return false;
    }
    const sessionId = this.sessionId;
    store.setIsSending(true);
    try {
      const message = await request();
      if (sessionId !== this.sessionId) return false;
      this.handleIncomingMessage(message);
      return true;
    } catch (error) {
      if (sessionId === this.sessionId) store.setChatError(this.getErrorMessage(error));
      return false;
    } finally {
      if (sessionId === this.sessionId) store.setIsSending(false);
    }
  }

  public async sendGif(url: string, name: string): Promise<boolean> {
    return this.sendMessage({
      type: 'gif',
      content: name,
      attachment: { url, name: `${name}.gif`, size: 0, mimeType: 'image/gif' }
    });
  }

  public async uploadAndSend(file: File): Promise<boolean> {
    const store = useSoulStore.getState();
    if (!this.roomId || store.connectionState !== 'connected' || store.accessState !== 'granted' || store.isUploading || store.isSending) return false;
    const sessionId = this.sessionId;
    store.setChatError('');
    store.setIsUploading(true);
    try {
      const response = await fetch('/api/soul/upload', {
        method: 'POST',
        headers: {
          'content-type': file.type || 'application/octet-stream',
          'x-file-name': encodeURIComponent(file.name)
        },
        body: file
      });
      const result = (await response.json()) as ChatAttachment & { error?: string };
      if (sessionId !== this.sessionId) return false;
      if (!response.ok) throw new Error(result.error || '上传失败');
      const type = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(result.mimeType) ? 'image' : 'file';
      return await this.sendMessage({ type, content: result.name, attachment: result });
    } catch (error) {
      if (sessionId === this.sessionId) store.setChatError(this.getErrorMessage(error));
      return false;
    } finally {
      if (sessionId === this.sessionId) store.setIsUploading(false);
    }
  }

  private async sendMessage(outgoing: OutgoingMessage): Promise<boolean> {
    if (!this.roomId) return false;
    const store = useSoulStore.getState();
    if (store.isSending) return false;
    store.setChatError('');
    if (store.connectionState !== 'connected' || store.accessState !== 'granted') {
      store.setChatError('聊天服务正在重连，请稍后再试');
      return false;
    }

    const sessionId = this.sessionId;
    store.setIsSending(true);
    try {
      const message = await this.transport.sendMessage(this.roomId, outgoing);
      if (sessionId !== this.sessionId) return false;
      this.handleIncomingMessage(message);
      return true;
    } catch (error) {
      if (sessionId === this.sessionId) store.setChatError(this.getErrorMessage(error));
      return false;
    } finally {
      if (sessionId === this.sessionId) store.setIsSending(false);
    }
  }

  public async loadMoreHistory(): Promise<void> {
    const store = useSoulStore.getState();
    if (!this.roomId || store.connectionState !== 'connected' || store.accessState !== 'granted' || !store.hasMoreHistory || store.isLoadingHistory) return;
    const roomId = this.roomId;
    const sessionId = this.sessionId;
    store.setIsLoadingHistory(true);

    try {
      const request = this.joinRequest;
      const page = await this.transport.getHistory(roomId, store.historyBefore);
      if (request !== this.joinRequest || sessionId !== this.sessionId || roomId !== this.roomId || useSoulStore.getState().accessState !== 'granted') return;
      const messages = this.toClientMessages(page.messages);
      store.mergeMessages(messages);
      store.setHistoryState(page.before, page.hasMore);
    } catch (error) {
      if (sessionId === this.sessionId) store.setChatError(this.getErrorMessage(error));
    } finally {
      if (sessionId === this.sessionId) store.setIsLoadingHistory(false);
    }
  }

  public copyMessage(messageId: string): void {
    const message = useSoulStore.getState().messages.find((item) => item.id === messageId);
    if (!message) return;
    void navigator.clipboard.writeText(message.content);
  }

  public downloadMessage(messageId: string): void {
    const message = useSoulStore.getState().messages.find((item) => item.id === messageId);
    if (!message) return;
    if (!message.attachment) return;
    void this.downloadAttachment(message.attachment);
  }

  public async shareMessage(messageId: string): Promise<boolean> {
    const message = useSoulStore.getState().messages.find((item) => item.id === messageId);
    if (!message?.attachment) return false;

    const shareUrl = new URL(message.attachment.url, window.location.href).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: message.attachment.name, url: shareUrl });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        throw new Error('当前浏览器不支持分享，请使用下载功能');
      }
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
      useSoulStore.getState().setChatError(this.getErrorMessage(error));
      return false;
    }
  }

  public async deleteMessage(messageId: string): Promise<boolean> {
    if (!this.roomId || !messageId) return false;
    const store = useSoulStore.getState();
    store.setChatError('');
    const session = this.sessionId;
    try {
      await this.transport.deleteMessage(this.roomId, messageId);
      if (session !== this.sessionId) return false;
      this.handleDeletedMessage(this.roomId, messageId);
      return true;
    } catch (error) {
      if (session === this.sessionId) store.setChatError(this.getErrorMessage(error));
      return false;
    }
  }

  public async recallMessage(messageId: string): Promise<boolean> {
    if (!this.roomId || !messageId) return false;
    const store = useSoulStore.getState();
    store.setChatError('');
    const session = this.sessionId;
    try {
      await this.transport.recallMessage(this.roomId, messageId);
      if (session !== this.sessionId) return false;
      this.handleDeletedMessage(this.roomId, messageId);
      return true;
    } catch (error) {
      if (session === this.sessionId) store.setChatError(this.getErrorMessage(error));
      return false;
    }
  }

  private bindCommonEvents(): void {
    this.unsubscribers.push(
      this.transport.onConnectionChange((connected, reason) => {
        if (this.awaitingHandshake && connected) return;
        const store = useSoulStore.getState();
        store.setConnectionState(connected ? (this.mode === 'room' ? 'connecting' : 'connected') : 'disconnected');
        if (!connected) {
          this.liveList = false;
          this.roomsRequest++;
          this.joinRequest++;
          if (reason === 'io server disconnect' || reason === 'io client disconnect') {
            this.recovering = false;
            this.transport.forgetRoom();
            store.setMessages([]);
            if (reason === 'io server disconnect') {
              store.setAccessState('error', '身份已失效，请刷新页面');
              store.setConnectionState('error');
            } else if (store.accessState === 'granted') store.setAccessState('joining');
          } else if (store.accessState === 'granted') this.recovery(false);
          return;
        }
        if (this.mode) void this.loadRooms(true);
        if (this.mode === 'room') void this.rejoinRoom();
      }),
      this.transport.onRoomsChanged(() => {
        // Leaving and joining each broadcast rooms:changed. Refresh once, off the join path.
        if (this.refreshTimer !== undefined) return;
        this.refreshTimer = setTimeout(() => {
          this.refreshTimer = undefined;
          if (this.mode && this.transport.connected) void this.loadRooms(true);
        }, 100);
      }),
      this.transport.onPoked((event) => this.handlePoke(event))
    );
  }

  public async poke(roomId: string, targetUserId: string): Promise<void> {
    try {
      await this.transport.poke(roomId, targetUserId);
    } catch (error) {
      toast.warning(this.getErrorMessage(error));
    }
  }

  public async shareToMoments(messageIds: string[]): Promise<MomentShareResult> {
    if (!this.roomId) throw new Error('先进入星球，再投进星河');
    const store = useSoulStore.getState();
    if (store.connectionState !== 'connected' || store.accessState !== 'granted') {
      throw new Error('聊天服务正在重连，请稍后再试');
    }
    const result = await this.transport.shareMoment(this.roomId, messageIds);
    store.clearShareSelection();
    store.setMomentShare(result);
    return result;
  }

  private handlePoke(event: RoomPokedEvent): void {
    window.clearTimeout(this.pokeTimer);
    if (this.mode === 'room' && event.roomId === this.roomId) {
      useSoulStore.getState().setPokeNotice(`${event.from.name} 轻轻戳了你`);
      this.pokeTimer = window.setTimeout(() => useSoulStore.getState().setPokeNotice(''), 2600);
      return;
    }
    useSoulStore.getState().flashRoom(event.roomId, event.from.name);
    this.pokeTimer = window.setTimeout(() => useSoulStore.getState().clearRoomPoke(), 2600);
  }

  private bindRoomEvents(): void {
    this.unsubscribers.push(
      this.transport.onMessage((message) => this.handleIncomingMessage(message)),
      this.transport.onMessageDeleted((event) => this.handleDeletedMessage(event.roomId, event.messageId)),
      this.transport.onMessageRecalled((event) => this.handleDeletedMessage(event.roomId, event.messageId)),
      this.transport.onRoomUpdated((room) => {
        if (this.mode !== 'room' || room.id !== this.roomId) return;
        useSoulStore.getState().setRoom(room);
        if (!isPublicPlanet(room)) this.removeRoomCache(room.id);
      }),
      this.transport.onRoomMembersChanged((event) => {
        if (this.mode === 'room' && event.roomId === this.roomId) useSoulStore.getState().bumpMembersVersion();
      }),
      this.transport.onRoomKicked((event) => {
        if (this.mode !== 'room' || event.roomId !== this.roomId) return;
        this.joinRequest++;
        this.removeRoomCache(event.roomId);
        const store = useSoulStore.getState();
        store.setMessages([]);
        store.setRoom(null);
        toast.warning('你已被移出该聊天');
        store.setAccessState('deleted', '你已被移出该聊天');
      }),
      this.transport.onRoomAccessRequested((event) => this.handleRoomAccessEvent(event)),
      this.transport.onRoomAccessChanged((event) => this.handleRoomAccessEvent(event)),
      this.transport.onRoomDeleted((event) => {
        if (this.mode !== 'room' || event.roomId !== this.roomId) return;
        this.joinRequest++;
        this.removeRoomCache(event.roomId);
        const store = useSoulStore.getState();
        store.setMessages([]);
        store.setRoom(null);
        store.setAccessState('deleted', '聊天已被创建者删除');
      })
    );
  }

  private async joinRoom(roomId: string, confirm = false): Promise<void> {
    if (!this.user) return;
    const request = ++this.joinRequest;
    let result;
    for (let attempt = 0; request === this.joinRequest; attempt++) {
      try {
        result = await this.transport.joinRoom(roomId, this.roomPassword, this.inviteToken, confirm);
        break;
      } catch (error) {
        if (request !== this.joinRequest) return;
        if (!(error instanceof SocketChatError) || error.code !== 'ACK_TIMEOUT' || attempt >= 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt + Math.random() * 250));
      }
    }
    if (!result || request !== this.joinRequest || this.mode !== 'room' || this.roomId !== roomId) return;
    this.roomPassword = '';
    const store = useSoulStore.getState();
    const oldest = this.recovering ? store.historyBefore : null;
    this.transport.confirmRoom(result);
    store.setConnectionState('connected');
    store.setRoom(result.room);
    store.setMessages(this.toClientMessages(result.messages));
    store.setHistoryState(result.before, result.hasMore);
    store.setAccessState('granted');
    if (this.recovering) this.recovery(true, result.activity);
    if (oldest && result.hasMore && result.before && result.before > oldest) {
      void this.restoreHistory(request, oldest);
    }
    if (this.inviteToken) {
      this.inviteToken = '';
      window.history.replaceState(window.history.state, '', `/soul/${encodeURIComponent(roomId)}`);
    }
    this.cacheMessages();
  }

  private async restoreHistory(request: number, oldest: number) {
    // Re-fetch the displayed range so deleted messages cannot reappear.
    while (request === this.joinRequest) {
      const { historyBefore, hasMoreHistory } = useSoulStore.getState();
      if (!historyBefore || historyBefore <= oldest || !hasMoreHistory) break;
      await this.loadMoreHistory();
      if (historyBefore === useSoulStore.getState().historyBefore) break;
    }
  }

  private async rejoinRoom(): Promise<void> {
    if (this.mode !== 'room' || !this.roomId) return;
    try {
      await this.joinRoom(this.roomId);
    } catch (error) {
      this.handleJoinError(error);
    }
  }

  private handleIncomingMessage(message: ServerChatMessage): void {
    if (this.mode !== 'room' || message.roomId !== this.roomId || useSoulStore.getState().accessState !== 'granted') return;
    const clientMessage = this.toClientMessage(message);
    const store = useSoulStore.getState();
    store.mergeMessages([clientMessage]);
    this.cacheMessages();
  }

  private handleDeletedMessage(roomId: string, messageId: string): void {
    if (this.mode !== 'room' || roomId !== this.roomId) return;
    const store = useSoulStore.getState();
    store.removeMessage(messageId);
    this.cacheMessages();
  }

  private handleRoomAccessEvent(event: RoomAccessChangedEvent): void {
    if (this.mode !== 'room' || event.roomId !== this.roomId) return;
    const store = useSoulStore.getState();
    if (typeof event.pendingRequestCount === 'number' && store.room) {
      store.setRoom({ ...store.room, pendingRequestCount: event.pendingRequestCount });
    }
    if (!event.access) return;
    if (event.access.status === 'approved') {
      void this.rejoinRoom();
      return;
    }
    this.joinRequest++;
    this.removeRoomCache(event.roomId);
    store.setMessages([]);
    this.applyAccessState(event.access);
  }

  private applyAccessState(access: RoomAccessChangedEvent['access']): void {
    if (!access) return;
    const store = useSoulStore.getState();
    if (access.status === 'pending') store.setAccessState('application-pending');
    else if (access.status === 'rejected') store.setAccessState('application-rejected');
    else if (access.status === 'exhausted') store.setAccessState('application-exhausted');
    else store.setAccessState('application-required');
    if (store.room) store.setRoom({ ...store.room, access });
  }

  private toClientMessages(messages: ServerChatMessage[]): ChatMessage[] {
    return messages.map((message) => this.toClientMessage(message));
  }

  private toClientMessage(message: ServerChatMessage): ChatMessage {
    return {
      ...message,
      isLocal: message.senderKey ? message.senderKey === this.user?.publicKey : message.senderId === this.user?.userId
    };
  }

  private cacheMessages(): void {
    const { room, accessState, messages } = useSoulStore.getState();
    if (!this.user || room?.id !== this.roomId || accessState !== 'granted') return;
    void writeRoomHistory(this.user.uuid, room, messages);
  }

  private prepareBrowserCache(): void {
    if (this.cachePrepared) return;
    this.cachePrepared = true;
    try {
      if (localStorage.getItem(CACHE_VERSION_KEY) === CACHE_VERSION) return;
      const staleKeys: string[] = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(CACHE_PREFIX) || key?.startsWith('neon:planet-list:v1:')) staleKeys.push(key);
      }
      for (const key of staleKeys) localStorage.removeItem(key);
      localStorage.setItem(CACHE_VERSION_KEY, CACHE_VERSION);
    } catch {
      // The server remains authoritative when browser storage is unavailable.
    }
  }

  private removeRoomCache(roomId: string): void {
    if (this.user) void removeRoomHistory(this.user.uuid, roomId);
  }

  private handleJoinError(error: unknown): void {
    const store = useSoulStore.getState();
    if (this.transport.connected) store.setConnectionState('connected');
    this.recovering = false;
    this.transport.forgetRoom();
    store.setMessages([]);
    if (error instanceof SocketChatError) this.removeRoomCache(this.roomId);
    const message = this.getErrorMessage(error);
    if (error instanceof SocketChatError && ['ROOM_PASSWORD_REQUIRED', 'ROOM_PASSWORD_INVALID'].includes(error.code)) {
      this.roomPassword = '';
      store.setAccessState('password-required', error.code === 'ROOM_PASSWORD_INVALID' ? message : '');
      return;
    }
    if (error instanceof SocketChatError && error.code.startsWith('ROOM_ACCESS_')) {
      const gate = error.data as RoomAccessGateData | undefined;
      if (gate?.room) store.setRoom(gate.room);
      if (gate?.access) this.applyAccessState(gate.access);
      else store.setAccessState('application-required', message);
      return;
    }
    store.setAccessState('error', message);
    store.setChatError(message);
  }

  private validatePassword(enabled: boolean, password: string, allowBlank = false): void {
    if (!enabled) return;
    if (allowBlank && !password) return;
    if (!/^[A-Za-z0-9]{2,4}$/.test(password)) throw new Error('密码必须是 2-4 位数字或字母');
  }

  private getErrorMessage(error: unknown): string {
    return error instanceof Error && error.message ? error.message : '操作失败，请重试';
  }

  private async downloadAttachment(attachment: ChatAttachment): Promise<void> {
    try {
      const resolvedUrl = new URL(attachment.url, window.location.href);
      if (resolvedUrl.origin === window.location.origin) {
        const anchor = document.createElement('a');
        anchor.href = resolvedUrl.href;
        anchor.download = attachment.name;
        anchor.rel = 'noopener';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        return;
      }

      const response = await fetch(attachment.url);
      if (!response.ok) throw new Error('下载失败');
      const objectUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = attachment.name;
      anchor.click();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      useSoulStore.getState().setChatError(this.getErrorMessage(error));
    }
  }
}

export const soulChat = new SoulChat();
export type { ChatMessage, ChatRoom, CreateRoomInput, UpdateRoomInput } from './types';
