import { ensureCurrentProfile, getOrCreateIdentity } from '@/app/profile/client';
import type { GameId } from './catalog';
import type {
  GameScorePayload,
  LeaderboardResponse,
  RankedGameId,
  ShareGameResponse,
  ShareableRoom,
  SubmitScoreResponse
} from './types';

async function authHeaders(): Promise<Record<string, string>> {
  try {
    await ensureCurrentProfile();
  } catch {
    // Fallback to local identity UUID
  }
  const { uuid } = getOrCreateIdentity();
  return {
    'Content-Type': 'application/json',
    ...(uuid ? { 'x-neon-user-uuid': uuid } : {})
  };
}

async function parseJson<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : '请求失败，请重试');
  }
  return data as T;
}

export async function fetchLeaderboard(gameId: RankedGameId, limit = 20): Promise<LeaderboardResponse> {
  const headers = await authHeaders();
  const response = await fetch(`/api/games/${encodeURIComponent(gameId)}/leaderboard?limit=${limit}`, {
    method: 'GET',
    headers,
    cache: 'no-store'
  });
  return parseJson<LeaderboardResponse>(response);
}

export async function submitGameScore(
  gameId: RankedGameId,
  payload: { score?: number; level?: number; seconds?: number }
): Promise<SubmitScoreResponse | null> {
  try {
    const headers = await authHeaders();
    const response = await fetch(`/api/games/${encodeURIComponent(gameId)}/scores`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });
    return await parseJson<SubmitScoreResponse>(response);
  } catch {
    return null;
  }
}

export async function fetchShareableRooms(): Promise<ShareableRoom[]> {
  const headers = await authHeaders();
  const response = await fetch('/api/games/rooms', {
    method: 'GET',
    headers,
    cache: 'no-store'
  });
  const data = await parseJson<{ rooms: ShareableRoom[] }>(response);
  return Array.isArray(data.rooms) ? data.rooms : [];
}

export async function shareGameToRooms(roomIds: string[], game: GameScorePayload): Promise<ShareGameResponse> {
  const headers = await authHeaders();
  const response = await fetch('/api/games/share', {
    method: 'POST',
    headers,
    body: JSON.stringify({ roomIds, game })
  });
  return parseJson<ShareGameResponse>(response);
}

export function isRankedGame(id: GameId): id is RankedGameId {
  return id === 'meow' || id === 'blocks' || id === 'stick' || id === 'orbit' || id === 'arena';
}

export async function fetchChallenge(room: string, message: string, signal: AbortSignal) {
  const response = await fetch('/api/games/stick/challenge/' + encodeURIComponent(room) + '/' + encodeURIComponent(message), {
    headers: await authHeaders(), cache: 'no-store', signal
  });
  return parseJson<{ race: import('./stick/race').Replay; name: string; expires: number }>(response);
}
