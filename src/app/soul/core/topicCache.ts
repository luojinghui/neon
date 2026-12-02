import type { Discussion, Topic, TopicNotice } from './topics';

type TopicData = { feed: Topic[]; discussion: Discussion; inbox: TopicNotice[] };
export type TopicKind = keyof TopicData;
export type TopicResult<K extends TopicKind> = TopicData[K];

const PREFIX = 'neon:soul-topics:v1:';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_DISCUSSIONS = 12;
const MAX_STORAGE_LENGTH = 256_000;

type Entry = { savedAt: number; data: TopicData[TopicKind] };
type Entries = Record<string, Entry>;
let memoryOwner = '';
let memory: Partial<Record<TopicKind, Entries>> = {};

function storageKey(owner: string, kind: TopicKind) {
  return `${PREFIX}${owner}:${kind}`;
}

function resourceKey(kind: TopicKind, id: string) {
  return kind === 'discussion' ? `discussion:${id}` : kind;
}

function isCurrent(entry?: Entry) {
  const now = Date.now();
  return entry && Number.isFinite(entry.savedAt) && entry.savedAt <= now && now - entry.savedAt <= MAX_AGE;
}

function isTopic(topic: Topic) {
  return topic && typeof topic.id === 'string' && typeof topic.title === 'string' && typeof topic.body === 'string'
    && typeof topic.authorName === 'string' && typeof topic.replyCount === 'number' && typeof topic.mine === 'boolean'
    && (topic.createdAt === null || (Number.isFinite(topic.createdAt) && Math.abs(topic.createdAt) <= 8.64e15))
    && (topic.room === null || (typeof topic.room?.id === 'string' && typeof topic.room.label === 'string'));
}

function readStored(owner: string, kind: TopicKind): Entries {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(owner, kind)) || 'null');
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  } catch {
    return {};
  }
}

export function readTopicCache<K extends TopicKind>(owner: string, kind: K, id: string): TopicResult<K> | undefined {
  const key = resourceKey(kind, id);
  const live = memoryOwner === owner ? memory[kind]?.[key] : undefined;
  if (live && isCurrent(live)) return live.data as TopicResult<K>;

  const entry = readStored(owner, kind)[key];
  if (!entry || !isCurrent(entry)) return;
  const { data } = entry;
  if (kind === 'feed' && Array.isArray(data) && data.every(item => isTopic(item as Topic))) return data as TopicResult<K>;
  if (kind === 'inbox' && Array.isArray(data) && data.every(item => {
    const notice = item as TopicNotice;
    return notice && typeof notice.id === 'string' && typeof notice.topicId === 'string' && typeof notice.title === 'string'
      && typeof notice.authorName === 'string' && (notice.type === 'reply' || notice.type === 'invite');
  })) return data as TopicResult<K>;
  if (kind === 'discussion' && data && !Array.isArray(data) && data.id === id && isTopic(data)
    && Array.isArray(data.replies) && data.replies.every(reply => reply && typeof reply.id === 'string'
      && typeof reply.body === 'string' && typeof reply.authorName === 'string' && Number.isFinite(reply.createdAt))
    && (data.previous === null || (typeof data.previous?.id === 'string' && typeof data.previous.title === 'string'))) return data as TopicResult<K>;
}

export function writeTopicCache<K extends TopicKind>(owner: string, kind: K, id: string, data?: TopicResult<K>) {
  if (memoryOwner !== owner) {
    memoryOwner = owner;
    memory = {};
  }
  const key = resourceKey(kind, id);
  const entry = data === undefined ? undefined : { savedAt: Date.now(), data };
  const update = (entries: Entries) => {
    const others = Object.entries(entries).filter(([name, item]) => name !== key && isCurrent(item));
    const next = entry ? [[key, entry] as const, ...others] : others;
    return Object.fromEntries(kind === 'discussion' ? next.slice(0, MAX_DISCUSSIONS) : next);
  };
  memory[kind] = update(memory[kind] || {});

  try {
    const snapshots = update(readStored(owner, kind));
    let serialized = JSON.stringify(snapshots);
    for (const name of Object.keys(snapshots).reverse()) {
      if (serialized.length <= MAX_STORAGE_LENGTH) break;
      delete snapshots[name];
      serialized = JSON.stringify(snapshots);
    }
    localStorage.setItem(storageKey(owner, kind), serialized);
  } catch { /* Keep the in-memory snapshot when browser storage is unavailable. */ }
}
