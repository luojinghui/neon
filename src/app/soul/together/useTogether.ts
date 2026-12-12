import { useCallback, useEffect, useRef, useState } from 'react';
import { soulChat } from '../core';
import { TogetherPeer } from './peer';
import { history, makeTicket, storeTickets, type Ticket } from './ticket';
import { message, type Invitation, type Playback, type Mark, type Stroke, type TogetherEvent } from './types';

export type Command = (op: string, data?: Record<string, unknown>) => void;
export type State = Invitation & {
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
  ended?: string;
};
const initial = { at: 0, time: 0, playing: false };

export function useTogether(roomId: string, connected: boolean) {
  const [state, setState] = useState<State | null>(null);
  const ref = useRef<State | null>(null);
  const peer = useRef<TogetherPeer | null>(null);
  const pending = useRef<File[]>([]);
  const [error, setError] = useState('');
  const [hidden, minimize] = useState(false);
  const [saved, setSaved] = useState<Ticket | null>(null);
  const [launcher, launch] = useState(false);
  const update = useCallback((s: State | null) => {
    ref.current = s;
    setState(s);
  }, []);
  const finish = useCallback((s: State) => {
    if (!s.started || s.ended) return;
    const t = makeTicket(s, s.started, s.marks, s.reactions);
    setSaved(t);
    try {
      storeTickets([t, ...history().filter((v) => v.id !== t.id)]);
    } catch {
      setError('本机无法留存，请直接导出票根');
    }
  }, []);
  const send = useCallback<Command>(
    (op, data = {}) => {
      const s = ref.current;
      if (!s || s.ended) return;
      void soulChat.together({ roomId, id: s.id, op, epoch: s.epoch, ...data }).catch((e) => {
        if (ref.current?.id === s.id) setError(message(e));
      });
    },
    [roomId]
  );
  useEffect(() => {
    if (!connected) return;
    const accept = (event: TogetherEvent) => {
      if (event.roomId !== roomId) return;
      if (event.kind === 'invite') {
        if (ref.current?.ended && !event.host) {
          // Preserve unsaved files until the previous receipt is explicitly closed.
          void soulChat.together({ roomId, id: event.id, op: 'leave' }).catch(() => undefined);
          setError('有新的邀请，请先保存原件并关闭本次活动。');
          return;
        }
        const blobs = event.host ? pending.current : [];
        pending.current = [];
        setSaved(null);
        setError('');
        minimize(false);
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
      if (!s || s.id !== event.id || s.ended) return;
      function patch(data: Partial<State>) {
        const current = ref.current;
        if (current && current.id === event.id && !current.ended) update({ ...current, ...data });
      }
      switch (event.kind) {
        case 'start': {
          const started = Date.now();
          patch({ started, offset: event.time - started });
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
            if (ref.current?.id !== event.id || ref.current.ended) return;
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
              route: (route) => patch({ route }),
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
          peer.current?.close();
          peer.current = null;
          finish(s);
          minimize(false);
          if (s.started) update({ ...s, ended: event.reason, mic: false, remote: undefined, playback: initial });
          else {
            update(null);
            setError(event.reason);
          }
      }
    };
    const unsubscribe = soulChat.subscribeTogether(accept);
    return () => {
      unsubscribe();
      const s = ref.current;
      if (s && !s.ended) {
        finish(s);
        send('leave');
      }
      peer.current?.close();
      peer.current = null;
      pending.current = [];
      update(null);
      launch(false);
    };
  }, [connected, roomId, finish, send, update]);
  const microphone = async () => {
    const s = ref.current;
    if (!s || !peer.current) return;
    try {
      await peer.current.microphone(!s.mic);
      if (ref.current?.id === s.id && !ref.current.ended) update({ ...ref.current, mic: !s.mic });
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
    saved,
    hidden,
    minimize,
    discard: () => {
      update(null);
      setSaved(null);
      setError('');
    }
  };
}
