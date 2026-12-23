import type { GameId } from '../games/catalog';
import type { Backdrop } from '../games/fireworks/backdrop/choice';
import type { Card } from '../games/fireworks/card/model';
import type { Ending, Show } from '../games/fireworks/show';

export type AdminIdentity = {
  id: string;
  username: string;
  displayName: string;
  role: 'super_admin';
};

export type AdminCloudFile = {
  fileId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  relativePath: string;
  downloadUrl: string;
};

export type AdminCloudItem = {
  id: string;
  messageId: string;
  messageType: 'text' | 'file' | 'mixed';
  content: string;
  password: string;
  files: AdminCloudFile[];
  createdAt: string;
  expireAt: string;
};

export type AdminRoomItem = {
  id: string;
  code: string;
  name: string;
  description: string;
  tags: string[];
  ownerId: string;
  ownerName: string;
  ownerUserId: string;
  onlineCount: number;
  messageCount: number;
  attachmentCount: number;
  attachmentBytes: number;
  pendingRequestCount: number;
  authorizedMemberCount: number;
  hidden: boolean;
  isPrivate: boolean;
  hasPassword: boolean;
  isFixed: boolean;
  createdAt: string;
  lastMessageAt?: string | null;
  updatedAt?: string | null;
};

export type AdminRoomAccessItem = {
  id: string;
  roomId: string;
  roomName: string;
  roomCode: string;
  requesterId: string;
  requesterUserId: string;
  requesterName: string;
  requesterAvatarUrl: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  source: 'request' | 'invite';
  attemptCount: number;
  requestedAt: string;
  updatedAt: string;
};

export type AdminProfileItem = {
  uuid: string;
  publicKey: string;
  userId: string;
  name: string;
  bio: string;
  avatarUrl: string;
  banner: { type: 'preset' | 'image'; value: string };
  createdAt: string;
  updatedAt: string;
  isSystem: boolean;
  userAgent: string;
};

export type PushRecipient = {
  uuid: string;
  userId: string;
  name: string;
  subscriptionCount: number;
  devices: Array<{ id: string; userAgent: string; updatedAt: string; active: boolean }>;
};

export type PushMessage = {
  id: string;
  title: string;
  body: string;
  url: string;
  audience: 'all' | 'users';
  uuids: string[];
  adminName: string;
  createdAt: string;
  completedAt: string;
  status: 'sending' | 'sent' | 'partial' | 'failed' | 'interrupted';
  total: number;
  accepted: number;
  failed: number;
  expired: number;
  failureReasons?: Array<{ code: string; statusCode?: number; provider: string; reason: string; count: number }>;
};

export type AdminDoodleItem = {
  shares: Array<{ id: string; state: 'active' | 'expired' | 'deleted'; url: string }>;
  id: string;
  title: string;
  style: string;
  template: string;
  shareId: string;
  originalUrl: string;
  processedUrl: string;
  imageState: 'ready' | 'missing' | 'removed';
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  status: 'pending' | 'approved' | 'rejected' | 'expired' | 'deleted';
  reviewedAt: string;
  reviewedBy: string;
  ownerUuid: string;
  ownerUserId: string;
  ownerName: string;
};

export type { AdminIslandDetail, AdminIslandSummary } from '../island/core/types';

export type AdminGamePlayer = {
  key: string;
  /** Null when the player has a save but no result on the board. */
  rank: number | null;
  removed: boolean;
  userId: string;
  name: string;
  avatarUrl: string;
  score?: number;
  level?: number;
  seconds?: number;
  updatedAt: number | null;
  /** Fields differ per game, see summarizeProgress on the server. */
  progress: Record<string, number> | null;
};

export type AdminGame = { id: GameId; items: AdminGamePlayer[] };

export type AdminFireworksItem = {
  id: string;
  kind: 'show' | 'room';
  created: number;
  expires: number;
  messages: string[];
  portraits: number;
  theme?: Show['theme'];
  duration: number;
  ending?: Ending;
  emoji?: string;
  sign?: string;
  voice: boolean;
  backdrop?: Backdrop;
  card?: Card;
  online: number;
};
