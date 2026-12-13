import { message as toast } from '@/components/ui/message';
import { useSocialStore } from '@/app/social/client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { soulChat } from '../core';
import { TogetherPeer } from './peer';
import { message, type Invitation, type Playback, type Mark, type Stroke, type TogetherEvent } from './types';

export type Command = (op: string, data?: Record<string, unknown>) => void;
export type State = Invitation & {
  waiting?: boolean;
  started: number;
  progress: number;
  index: number;
  epoch: number;
  ready: number;
  blobs: File[];
  strokes: Stroke[];
  marks: Mark[];
  playback: Playback;
  reaction: string;
  reactions: number;
  route: string;
  mic: boolean;
  remote?: MediaStream;
  offset: number;
};
const initial = { at: 0, time: 0, playing: false };

export function useTogether(roomId: string, connected: boolean) {
  const [state, setState] = useState<State | null>(null);
  const ref = useRef<State | null>(null);
  const peer = useRef<TogetherPeer | null>(null);
  const pending = useRef<File[]>([]);
  const [error, setError] = useState('');
  const [hidden, minimize] = useState(false);
  const [launcher, launch] = useState(false);
  const update = useCallback((s: State | null) => {
    ref.current = s;
    setState(s);
  }, []);
  const send = useCallback<Command>(
    (op, data = {}) => {
      const s = ref.current;
      if (!s || (s.waiting && op !== 'leave')) return;
      if (op === 'leave' && s.waiting) {
        peer.current?.close();
        peer.current = null;
        update(null);
      }
      void soulChat.together({ roomId, id: s.id, op, epoch: s.epoch, ...data }).catch((e) => {
        if (ref.current?.id === s.id) setError(message(e));
      });
    },
    [roomId, update]
  );
  useEffect(() => {
    if (!connected) return;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const accept = (event: TogetherEvent) => {
      if (event.roomId !== roomId) return;
      if (['invite', 'start', 'waiting', 'resumed', 'end', 'repair'].includes(event.kind)) soulChat.record('together', event.kind);
      if (event.kind === 'invite') {
        clearTimeout(expiry);
        expiry = undefined;
        const blobs = event.host ? pending.current : [];
        pending.current = [];
        setError('');
        minimize(!event.host && !!useSocialStore.getState().conversations.find(c => c.id === roomId)?.muted);
        launch(false);
        update({
          ...event,
          started: 0,
          index: 0,
          epoch: 0,
          ready: 0,
          blobs,
          progress: 0,
          strokes: [],
          marks: [],
          playback: initial,
          reaction: '',
          reactions: 0,
          route: '连接中',
          mic: false,
          offset: 0
        });
        return;
      }
      const s = ref.current;
      if (!s || s.id !== event.id) return;
      function patch(data: Partial<State>) {
        const current = ref.current;
        if (current && current.id === event.id) update({ ...current, ...data });
      }
      switch (event.kind) {
        case 'waiting':
          expiry ??= setTimeout(() => {
            if (ref.current?.id === s.id && ref.current.waiting) {
              send('leave');
              toast.info('重连超时，活动已结束');
            }
          }, 30000);
          peer.current?.suspend(true);
          patch({ waiting: true, route: '正在重连…', playback: { ...s.playback, playing: false } });
          return;
        case 'resumed': {
          clearTimeout(expiry);
          expiry = undefined;
          peer.current?.suspend(false);
          const { queue, index, epoch, ready, marks, strokes, playback } = event;
          patch({ waiting: false, route: '已恢复', offset: event.now - Date.now(), queue, index, epoch, ready, marks, strokes, playback });
          setError('');
          if (!peer.current || peer.current.needsRepair) send('repair');
          return;
        }
        case 'repair':
        case 'start': {
          peer.current?.close();
          const started = Date.now();
          if (event.kind === 'start') patch({ started, offset: event.time - started });
          else patch({ remote: undefined, mic: false, route: '重新连接中' });
          const sample = async () => {
            let best = Infinity;
            for (let n = 0; n < 3 && ref.current?.id === s.id; n++) {
              const before = Date.now();
              const { time } = await soulChat.together<{ time: number }>({ op: 'clock', roomId, id: event.id });
              const after = Date.now();
              if (after - before < best) {
                best = after - before;
                patch({ offset: time - (after + before) / 2 });
              }
            }
          };
          void sample().catch(() => undefined);
          const fail = (msg: string) => {
            if (ref.current?.id !== event.id) return;
            setError(msg);
            patch({ route: '连接失败' });
          };
          try {
            peer.current = new TogetherPeer(s, event.config, s.blobs, {
              signal: (signal) => {
                if (ref.current?.id === event.id) send('signal', { signal });
              },
              received: (blobs) => patch({ blobs }),
              progress: (progress) => patch({ progress }),
              error: fail,
              route: (route) => { if (!ref.current?.waiting) patch({ route }); },
              record: (state) => soulChat.record('together_peer', state),
              voice: (remote) => patch({ remote })
            });
          } catch (e) {
            fail(message(e));
          }
          return;
        }
        case 'signal':
          peer.current?.signal(event.signal);
          return;
        case 'ready':
          if (event.epoch === s.epoch) patch({ ready: event.count });
          return;
        case 'change':
          patch({
            index: event.index,
            epoch: event.epoch,
            playback: { ...initial, at: event.at },
            ready: s.mode === 'album' ? s.ready : 0
          });
          return;
        case 'queue':
          patch({ queue: event.queue });
          return;
        case 'playback':
          patch({ playback: event });
          return;
        case 'mark':
          patch({ marks: [...s.marks, event] });
          return;
        case 'reaction':
          patch({ reaction: event.emoji, reactions: s.reactions + 1 });
          return;
        case 'stroke':
          patch({ strokes: [...s.strokes, event] });
          return;
        case 'clear':
        case 'undo': {
          const matches = s.strokes.filter((st) => st.index === event.index && Math.abs(st.at - event.at) < 0.5);
          const removed =
            event.kind === 'clear' ? matches : matches.filter((st) => st.author === event.author).slice(-1);
          patch({ strokes: s.strokes.filter((st) => !removed.includes(st)) });
          return;
        }
        case 'end':
          clearTimeout(expiry);
          expiry = undefined;
          peer.current?.close();
          peer.current = null;
          pending.current = [];
          update(null);
          minimize(false);
          setError('');
          if (s.started || !useSocialStore.getState().conversations.find(c => c.id === roomId)?.muted)
            toast.info(s.started ? '一起已结束' : event.reason);
      }
    };
    const unsubscribe = soulChat.subscribeTogether(accept);
    const observe = soulChat.onRecovery((online, activity) => {
      const s = ref.current;
      if (!s) return;
      if (!online) accept({ roomId, id: s.id, kind: 'waiting' });
      else if (activity !== s.id) accept({ roomId, id: s.id, kind: 'end', reason: '活动已过期' });
    });
    return () => {
      clearTimeout(expiry);
      observe();
      unsubscribe();
      const s = ref.current;
      if (s) {
        send('leave');
      }
      peer.current?.close();
      peer.current = null;
      pending.current = [];
      update(null);
      launch(false);
    };
  }, [connected, roomId, send, update]);
  const microphone = async () => {
    const s = ref.current;
    if (!s || s.waiting || !peer.current) return;
    try {
      await peer.current.microphone(!s.mic);
      if (ref.current?.id === s.id) update({ ...ref.current, mic: !s.mic });
    } catch {
      setError('麦克风不可用，请检查设备和权限');
    }
  };
  const invite = async (target: string, mode: string, files: File[], track?: string) => {
    pending.current = files;
    try {
      await soulChat.together({
        roomId,
        op: 'invite',
        target,
        mode,
        files: files.map(({ name, size, type }) => ({ name, size, type })),
        track
      });
    } finally {
      pending.current = [];
    }
  };
  return {
    state,
    send,
    invite,
    microphone,
    launcher,
    launch,
    error,
    setError,
    hidden,
    minimize
  };
}
