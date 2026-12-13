import type { ChatMessage, ChatRoom } from './types';

export const ROOM_LIST_MAX_AGE = 60 * 24 * 60 * 60 * 1000;
const HISTORY_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_ROOMS = 30;
const PAGE_SIZE = 50;

let database: Promise<IDBDatabase> | undefined;

function openCache(): Promise<IDBDatabase> {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neon-soul', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore('lists', { keyPath: 'owner' });
        db.createObjectStore('history', { keyPath: ['owner', 'roomId'] }).createIndex('recent', 'savedAt');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          database = undefined;
          db.close();
        };
        db.onclose = () => { database = undefined; };
        resolve(db);
      };
    }).catch((error) => {
      database = undefined;
      throw error;
    });
  }
  return database;
}

// Cache failure (private browsing, quota, eviction) must never delay the socket.
async function transact<T>(
  name: 'lists' | 'history',
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T | null> {
  try {
    const db = await openCache();
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(name, mode);
      const request = run(tx.objectStore(name));
      tx.oncomplete = () => resolve(request.result ?? null);
      tx.onabort = () => resolve(null);
    });
  } catch {
    return null;
  }
}

function fresh(savedAt: number, maxAge: number) {
  const age = Date.now() - savedAt;
  return Number.isFinite(savedAt) && age >= -60_000 && age <= maxAge;
}

export function isPublicPlanet(room: ChatRoom): boolean {
  return room.kind !== 'direct' && !room.hidden && room.isPrivate === false && room.hasPassword === false && room.membership === 'public';
}

export async function readRoomListCache(owner: string): Promise<ChatRoom[] | null> {
  const value = await transact('lists', 'readonly', store => store.get(owner));
  if (value?.owner !== owner || !fresh(value.savedAt, ROOM_LIST_MAX_AGE) || !Array.isArray(value.rooms)) return null;
  if (!value.rooms.every((room: ChatRoom) => room && isPublicPlanet(room) && typeof room.id === 'string' &&
    typeof room.name === 'string' && typeof room.description === 'string' && room.owner &&
    Array.isArray(room.tags) && room.tags.every(tag => typeof tag === 'string'))) return null;
  return value.rooms;
}

export async function writeRoomListCache(owner: string, rooms: ChatRoom[]) {
  const publicRooms = rooms.filter(isPublicPlanet).slice(0, 200);
  await transact('lists', 'readwrite', store => store.put({ owner, savedAt: Date.now(), rooms: publicRooms }));
}

export async function readRoomHistory(owner: string, roomId: string): Promise<ChatMessage[] | null> {
  const value = await transact('history', 'readonly', store => store.get([owner, roomId]));
  if (value?.owner !== owner || value.roomId !== roomId || !fresh(value.savedAt, HISTORY_MAX_AGE) ||
    !Array.isArray(value.messages) || value.messages.length > PAGE_SIZE) return null;
  if (!value.messages.every((message: ChatMessage) => message?.roomId === roomId && typeof message.id === 'string' &&
    typeof message.content === 'string' && typeof message.senderName === 'string' && Number.isFinite(message.timestamp))) return null;
  return value.messages;
}

export async function removeRoomHistory(owner: string, roomId: string) {
  await transact('history', 'readwrite', store => store.delete([owner, roomId]));
}

export async function writeRoomHistory(owner: string, room: ChatRoom, messages: ChatMessage[]) {
  if (!isPublicPlanet(room)) return removeRoomHistory(owner, room.id);
  const recent = messages.slice(-PAGE_SIZE);
  if (recent.some(message => message.roomId !== room.id)) return;
  await transact('history', 'readwrite', store => {
    const savedAt = Date.now();
    const request = store.put({ owner, roomId: room.id, savedAt, messages: recent });
    const index = store.index('recent');
    const keys = index.getAllKeys();
    keys.onsuccess = () => {
      for (const key of keys.result.slice(0, -MAX_ROOMS)) store.delete(key);
    };
    const expired = index.getAllKeys(IDBKeyRange.upperBound(savedAt - HISTORY_MAX_AGE));
    expired.onsuccess = () => {
      for (const key of expired.result) store.delete(key);
    };
    return request;
  });
}
