'use client';

import { create } from 'zustand';
import { chatTransport, type SocketChatTransport } from '../soul/core/socketTransport';
import { ensureCurrentProfile } from '../profile/client';

export type Contact = { publicKey: string; userId: string; name: string; avatarUrl: string };
export type Conversation = {
  id: string;
  kind: 'direct' | 'planet';
  self?: boolean;
  name: string;
  peer: Contact | null;
  code: string;
  time: number;
  preview: string;
  unreadCount: number;
  muted?: boolean;
  pinned?: boolean;
  owner: boolean;
};
export type Application = {
  id: string;
  roomId: string;
  name: string;
  applicant: string;
  incoming: boolean;
  note?: string;
  status: 'approved' | 'pending' | 'rejected';
  unread: boolean;
  time: number;
};
type Relationship = { roomId: string; peer: Contact; removedByMe: boolean };
type InboxNotification = { type: 'bottle.reply'; id: string; time: number; preview: string; unread: boolean };
type SocialData = { applications: Application[]; relationships: Relationship[]; notifications: InboxNotification[]; conversations: Conversation[]; favorites: Contact[] };
export const useSocialStore = create<SocialData & { ready: boolean; error: string }>(() => ({
  relationships: [],
  applications: [],
  notifications: [],
  conversations: [],
  favorites: [],
  ready: false,
  error: ''
}));
let transport: SocketChatTransport | null = null;
let requestVersion = 0;

export async function refreshSocial() {
  const current = transport;
  if (!current) return;
  const version = ++requestVersion;
  try {
    const data = await current.emitWithAck<SocialData>('social:list');
    if (current === transport && version === requestVersion) useSocialStore.setState({ ...data, ready: true, error: '' });
  } catch (error) {
    if (current === transport && version === requestVersion) useSocialStore.setState({ error: error instanceof Error ? error.message : '聊天加载失败' });
  }
}

export function connectSocial(): () => void {
  const current = chatTransport;
  transport = current;
  let active = true;
  let connecting = false;
  let bound = false;
  const unsubscribers: Array<() => void> = [];
  const connect = async () => {
    if (connecting || !active) return;
    connecting = true;
    try {
      const profile = await ensureCurrentProfile();
      if (!active) return;
      await current.connect(profile);
      if (!active) return;
      if (!bound) {
        bound = true;
        unsubscribers.push(
          current.onRoomsChanged(() => void refreshSocial()),
          current.onSocialChanged(() => void refreshSocial()),
          current.onConnectionChange((connected) => {
            if (connected) void refreshSocial();
            else useSocialStore.setState({ ready: false, error: '连接已断开，正在重连…' });
          })
        );
      }
      await refreshSocial();
    } catch (error) {
      if (active) useSocialStore.setState({ ready: false, error: error instanceof Error ? error.message : '聊天连接失败' });
    } finally {
      connecting = false;
    }
  };
  const refresh = () => {
    if (document.visibilityState === 'visible') void connect();
  };
  void connect();
  const timer = window.setInterval(refresh, 30_000);
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    active = false;
    window.clearInterval(timer);
    window.removeEventListener('online', refresh);
    document.removeEventListener('visibilitychange', refresh);
    unsubscribers.forEach((unsubscribe) => unsubscribe());
    current.disconnect();
    if (transport === current) transport = null;
  };
}

export function countUnread(state: SocialData) {
  const directs = state.conversations.reduce((sum, c) => sum + (c.kind === 'direct' && !c.muted ? c.unreadCount : 0), 0);
  return directs + state.applications.filter((item) => item.unread).length + state.notifications.filter((item) => item.unread).length;
}

export type Bottle = {
  id: string;
  body: string;
  reply?: string;
  out: boolean;
  created: number;
  updated: number;
  until?: number;
  roomId?: string;
  unread?: boolean;
  state: 'sea' | 'held' | 'waiting' | 'chat' | 'closed' | 'recalled' | 'expired' | 'released' | 'removed';
};
type BottleResult = { item?: Bottle; items?: Bottle[]; left: { cast: number; pick: number } };
export type BottleAction = 'quota' | 'list' | 'cast' | 'pick' | 'reply' | 'read' | 'dismiss' | 'accept' | 'report' | 'recall' | 'cancel' | 'release';
export async function bottleAction(action: BottleAction, input: { id?: string; body?: string; reason?: string; token?: string } = {}) {
  if (!transport || !useSocialStore.getState().ready) throw new Error('正在连接，请稍后重试');
  return transport.emitWithAck<BottleResult>('bottle:action', { action, ...input });
}

export async function openDirect(publicKey: string): Promise<string> {
  if (!transport) throw new Error('聊天服务正在连接，请稍后重试');
  const result = await transport.emitWithAck<{ roomId: string }>('direct:open', { publicKey });
  return `/soul/${encodeURIComponent(result.roomId)}`;
}

export async function setFavorite(publicKey: string, favorite: boolean) {
  if (!transport) throw new Error('好友服务正在连接，请稍后重试');
  await transport.emitWithAck<Contact[]>('favorite:set', { publicKey, favorite });
  await refreshSocial();
}

export function chatUnread(state: SocialData) {
  return state.conversations.reduce((total, item) => total + (item.muted ? 0 : item.unreadCount), 0);
}

export async function socialAction<T = void>(event: string, input: object): Promise<T> {
  if (!transport || !useSocialStore.getState().ready) throw new Error('正在连接，请稍后重试');
  return transport.emitWithAck<T>(event, input);
}
