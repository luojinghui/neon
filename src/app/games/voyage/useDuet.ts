'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getOrCreateIdentity } from '@/app/profile/client';

type Base = { id: string; seat: number; paired: boolean; revision: number; done: boolean };
export type Radio = Base & { game: 'radio'; questions: number[]; mine: number[]; partnerCount: number; answers?: number[][] };
export type Repair = Base & { game: 'repair'; round: number; lives: number; signal: number | null; sent: boolean; reply: number | null; rows?: { signal: number; port: number }[] };
type Session = Radio | Repair;
type Action = { type: string; value?: number; round?: number; revision?: number };

async function request(game: string, id: string, body?: Action, signal?: AbortSignal): Promise<Session> {
  const response = await fetch(`/api/games/duets/${game}${id ? '/' + encodeURIComponent(id) : ''}`, {
    method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-neon-user-uuid': getOrCreateIdentity().uuid },
    body: body ? JSON.stringify(body) : undefined, cache: 'no-store', signal
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || '通信中断'), { status: response.status });
  return data;
}

export function useDuet(game: 'radio' | 'repair', paused = false) {
  const [session, setSession] = useState<Session | null>(null);
  const [id, setId] = useState('');
  const [booting, setBooting] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const active = useRef(true);
  const key = 'voyage:station:' + game;
  const accept = useCallback((next: Session) => {
    setSession(prior => prior && prior.id === next.id && prior.revision >= next.revision ? prior : next);
    setId(next.id);
    try { if (localStorage.getItem(key) !== next.id) localStorage.setItem(key, next.id); } catch {}
  }, [key]);
  useEffect(() => {
    active.current = true;
    const abort = new AbortController();
    let saved = '';
    try { saved = localStorage.getItem(key) || ''; } catch {}
    const invited = location.pathname === '/games/' + game ? new URLSearchParams(location.search).get('duet') : '';
    const room = invited || saved;
    if (room && /^[0-9a-f]{32}$/.test(room)) {
      setId(room);
      request(game, room, undefined, abort.signal).then(next => { if (!abort.signal.aborted) accept(next); }).catch(reason => {
        if (abort.signal.aborted) return;
        if (reason.status === 404) { setId(''); if (invited) setError(reason.message); }
        else if (reason.status !== 403) setError('未能连接，点按重试');
      }).finally(() => { if (!abort.signal.aborted) setBooting(false); });
    } else setBooting(false);
    return () => { active.current = false; abort.abort(); };
  }, [game, key, accept]);

  const live = session && !session.done ? session.id : '';
  useEffect(() => {
    if (!live || paused) return;
    const abort = new AbortController();
    let fetching = false;
    const refresh = async () => {
      if (fetching || document.hidden || lock.current) return;
      fetching = true;
      try {
        const next = await request(game, live, undefined, abort.signal);
        if (!abort.signal.aborted) { accept(next); setError(prior => prior === '信号中断，正在重连…' ? '' : prior); }
      } catch (reason) {
        if (abort.signal.aborted) return;
        if ((reason as { status?: number }).status === 404) { setSession(null); setId(''); setError('邀请已过期，可以重新开局'); }
        else setError('信号中断，正在重连…');
      } finally { fetching = false; }
    };
    const timer = window.setInterval(refresh, 2200);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); abort.abort(); document.removeEventListener('visibilitychange', refresh); };
  }, [game, live, paused, accept]);

  async function act(action: Action) {
    if (lock.current || paused) return;
    setBusy(true); lock.current = true; setError('');
    try {
      const next = await request(game, action.type === 'create' ? '' : id, action);
      if (!active.current) return;
      accept(next);
      if (location.pathname === '/games/' + game) {
        const url = new URL(location.href); url.searchParams.set('duet', next.id); window.history.replaceState(window.history.state, '', url);
      }
    } catch (reason) {
      if (active.current) setError(reason instanceof Error ? reason.message : '连接失败，请重试');
    } finally { lock.current = false; if (active.current) setBusy(false); }
  }
  return { session, id, booting, busy, error, act };
}
