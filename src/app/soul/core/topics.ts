import type { ChatRoom, CreateRoomInput } from './types';
import type { SocketChatTransport } from './socketTransport';

export type Topic = {
  id: string;
  title: string;
  body: string;
  authorName: string;
  createdAt: number | null;
  replyCount: number;
  mine: boolean;
  room: { id: string; label: string } | null;
};

export type TopicReply = { id: string; body: string; authorName: string; createdAt: number; parentId: string | null };
export type Discussion = Topic & { replies: TopicReply[]; previous: Pick<Topic, 'id' | 'title'> | null };
export type TopicNotice = { id: string; topicId: string; title: string; authorName: string; type: 'reply' | 'invite'; createdAt: number };

export function topicClient(socket: SocketChatTransport) {
  return {
    list: (roomId: string) => socket.emitWithAck<Topic[]>('topics:list', { roomId }),
    detail: (topicId: string) => socket.emitWithAck<Discussion>('topics:detail', { topicId }),
    inbox: () => socket.emitWithAck<TopicNotice[]>('topics:inbox'),
    read: (notice: TopicNotice) => socket.emitWithAck<void>('topics:read', { topicId: notice.topicId, id: notice.id }),
    create: (input: { title: string; body: string; roomId: string; previousId?: string; requestId: string }) =>
      socket.emitWithAck<string>('topics:create', input),
    reply: (input: { topicId: string; parentId?: string; body: string; requestId: string }) =>
      socket.emitWithAck<void>('topics:reply', input),
    createPlanet: (topicId: string, input: CreateRoomInput) =>
      socket.emitWithAck<ChatRoom>('topics:create-planet', { ...input, topicId }),
    subscribe: (event: 'topics:changed' | 'topics:inbox-changed', listener: (id?: string) => void) =>
      socket.onTopicChange(event, listener)
  };
}
