export type ConnectionState = 'connecting' | 'connected' | 'disconnected' | 'error';
export type RoomAccessState =
  | 'joining'
  | 'password-required'
  | 'application-required'
  | 'application-pending'
  | 'application-rejected'
  | 'application-exhausted'
  | 'granted'
  | 'error'
  | 'deleted';
export type RoomMembership = 'public' | 'owner' | 'approved' | 'admin' | 'none';
export type RoomApplicationStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

export interface RoomAccessSummary {
  status: 'none' | 'pending' | 'approved' | 'rejected' | 'exhausted';
  attemptCount: number;
  remainingAttempts: number;
}

export interface RoomAccessRecord {
  note?: string;
  id: string;
  roomId: string;
  requesterId: string;
  requesterUserId: string;
  requesterName: string;
  requesterAvatarUrl: string;
  status: RoomApplicationStatus;
  source: 'request' | 'invite';
  attemptCount: number;
  createdAt: string;
  requestedAt: string;
  decidedAt?: string | null;
  updatedAt: string;
}

export interface RoomAccessManagement {
  roomId: string;
  inviteToken?: string;
  applications: RoomAccessRecord[];
  members: RoomAccessRecord[];
  pendingCount: number;
}

export interface ChatUser {
  uuid: string;
  publicKey: string;
  userId: string;
  name: string;
  avatarUrl: string;
}

export interface RoomOnlineUser {
  userId: string;
  name: string;
  avatarUrl: string;
}

export interface RoomPokedEvent {
  roomId: string;
  roomName: string;
  from: RoomOnlineUser;
}

export interface MomentShareResult {
  momentId: string;
  path: string;
}

export interface ChatRoom {
  kind?: 'planet' | 'direct';
  self?: boolean;
  readOnly?: boolean;
  memberCount?: number;
  peer?: { publicKey: string; userId: string; name: string; avatarUrl: string };
  id: string;
  code: string;
  name: string;
  description: string;
  tags?: string[];
  onlineCount?: number;
  onlineUsers?: RoomOnlineUser[];
  status: 'online';
  hidden?: boolean;
  isPrivate: boolean;
  hasPassword: boolean;
  isOwner: boolean;
  isCreator: boolean;
  membership: RoomMembership;
  owner: { userId: string; name: string; avatarUrl: string };
  pendingRequestCount: number;
  access?: RoomAccessSummary;
  isFixed: boolean;
  createdAt: string;
  lastMessageAt?: string | null;
  updatedAt?: string | null;
  announcement?: RoomNotice | null;
  rules?: RoomNotice | null;
  pinnedMessages?: PinnedMessage[];
}

export interface RoomNotice {
  text: string;
  updatedAt: string;
}

export interface PinnedMessage {
  id: string;
  senderName: string;
  type: MessageType;
  content: string;
  timestamp: number;
}

export type RoomMemberRole = 'owner' | 'admin' | 'member';

export interface RoomMember {
  userId: string;
  name: string;
  avatarUrl: string;
  role: RoomMemberRole;
  online: boolean;
}

export interface RoomKickedEvent {
  roomId: string;
  mode: 'revoked' | 'banned';
}

export interface CreateRoomInput {
  name: string;
  description: string;
  hidden?: boolean;
  isPrivate: boolean;
  passwordEnabled: boolean;
  password?: string;
}

export interface UpdateRoomInput extends CreateRoomInput {
  roomId: string;
}

export type MessageType = 'text' | 'image' | 'gif' | 'video' | 'audio' | 'file' | 'link' | 'markdown' | 'music' | 'game' | 'poll' | 'poll-result';

export interface ChatPoll {
  question: string;
  options: Array<{ id: string; text: string; count: number }>;
  status: 'open' | 'closed';
  totalVotes: number;
  deadlineAt?: number;
  closedAt?: number;
  closeReason?: 'manual' | 'deadline';
  selectedOptionId?: string;
}

export interface PollCreateInput {
  question: string;
  options: string[];
  deadlineAt?: number;
}

export interface ReplyTo {
  id: string;
  senderName: string;
  content: string;
  type: MessageType;
}

export type GameChoice = 'rock' | 'paper' | 'scissors';

export interface DrawingStroke {
  color: string;
  width: number;
  points: Array<{ x: number; y: number }>;
}

export type ChatGame =
  | { kind: 'dice'; value: number }
  | {
      kind: 'rps';
      status: 'waiting' | 'completed' | 'cancelled';
      hostChoice?: GameChoice;
      guest?: { userId: string; publicKey: string; name: string; choice: GameChoice };
      winner?: 'host' | 'guest' | 'draw';
    }
  | {
      kind: 'draw';
      status: 'playing' | 'completed';
      strokes: DrawingStroke[];
      wordLength: number;
      answer?: string;
      guesses: Array<{ userId: string; publicKey: string; name: string; text: string; correct: boolean; timestamp: number }>;
      winnerName?: string;
    }
  | { kind: 'score'; game: 'meow'; level: number; seconds: number; rank?: number }
  | { kind: 'score'; game: 'blocks'; score: number; rank?: number }
  | { kind: 'score'; game: 'stick'; score: number; raceTime?: number; rank?: number }
  | { kind: 'score'; game: 'orbit'; score: number; rank?: number }
  | { kind: 'score'; game: 'arena'; score: number; rank?: number }
  | { kind: 'score'; game: 'pool'; mode: 'ai' | 'pvp'; outcome: 'win' | 'loss'; winnerName?: string; scoreText?: string }
  | ImposterGame;

export type ImposterStatus = 'lobby' | 'clue' | 'vote' | 'guess' | 'completed' | 'cancelled';
export type ImposterMode = 'blank' | 'similar';

export interface ImposterPlayer {
  userId: string;
  publicKey: string;
  name: string;
  avatar?: string;
  alive: boolean;
}

export interface ImposterOut {
  publicKey: string;
  name: string;
  imposter: boolean;
}

export interface ImposterGame {
  kind: 'imposter';
  status: ImposterStatus;
  mode: ImposterMode;
  round: number;
  players: ImposterPlayer[];
  clues: Array<{ round: number; publicKey: string; name: string; text: string; skipped?: boolean }>;
  voted: string[];
  turn: string | null;
  order: string[];
  history: Array<{ round: number; out: ImposterOut | null; tally: Array<{ publicKey: string; name: string; votes: number }> }>;
  imposterCount?: number;
  category?: string;
  lastOut?: ImposterOut | null;
  winner?: 'civilians' | 'imposters' | null;
  reason?: 'caught' | 'outnumber' | 'guessed' | 'ended';
  reveal?: { category: string; word: string; imposterWord: string; imposters: string[] };
  guess?: { name: string; text: string; correct: boolean };
}

export interface ImposterCard {
  word: string;
  imposter: boolean;
  category: string;
}

export type GameCreateInput =
  | { kind: 'dice' }
  | { kind: 'rps'; choice: GameChoice }
  | { kind: 'draw'; word: string; strokes: DrawingStroke[] }
  | { kind: 'score'; game: 'meow'; level: number; seconds: number; rank?: number }
  | { kind: 'score'; game: 'blocks'; score: number; rank?: number }
  | { kind: 'score'; game: 'stick'; score: number; rank?: number }
  | { kind: 'score'; game: 'orbit'; score: number; rank?: number }
  | { kind: 'score'; game: 'arena'; score: number; rank?: number }
  | { kind: 'score'; game: 'pool'; mode: 'ai' | 'pvp'; outcome: 'win' | 'loss'; winnerName?: string; scoreText?: string }
  | { kind: 'imposter'; mode: ImposterMode };

export interface GameActionInput {
  messageId: string;
  action: 'join' | 'guess' | 'finish' | 'leave' | 'mode' | 'start' | 'clue' | 'skip' | 'vote' | 'tally';
  choice?: GameChoice;
  guess?: string;
  mode?: ImposterMode;
  clue?: string;
  target?: string;
}

export interface ChatAttachment {
  url: string;
  name: string;
  size: number;
  mimeType: string;
}

export interface OutgoingMessage {
  clientMessageId?: string;
  type: Extract<MessageType, 'text' | 'image' | 'gif' | 'file'>;
  content: string;
  attachment?: ChatAttachment;
  replyToId?: string;
}

export interface ServerChatMessage {
  bottle?: { body: string; reply: string };
  id: string;
  roomId: string;
  senderId: string;
  senderKey?: string;
  senderName: string;
  senderAvatar?: string;
  type: MessageType;
  content: string;
  timestamp: number;
  attachment?: ChatAttachment;
  replyTo?: ReplyTo;
  game?: ChatGame;
  gameRevision?: number;
  poll?: ChatPoll;
  pollRevision?: number;
  pollSourceId?: string;
}

export interface ChatMessage extends ServerChatMessage {
  isLocal: boolean;
}

export interface HistoryPage {
  messages: ServerChatMessage[];
  hasMore: boolean;
  before: number | null;
}

export interface JoinRoomResult extends HistoryPage {
  resume?: string;
  activity?: string;
  trace?: string;
  room: ChatRoom;
}

export interface MessageDeletedEvent {
  roomId: string;
  messageId: string;
}

export interface MessageRecalledEvent {
  roomId: string;
  messageId: string;
}

export interface RoomDeletedEvent {
  roomId: string;
}

export interface RoomAccessChangedEvent {
  roomId: string;
  access?: RoomAccessSummary;
  pendingRequestCount?: number;
}

export interface RoomAccessGateData {
  room: ChatRoom;
  access: RoomAccessSummary;
}
