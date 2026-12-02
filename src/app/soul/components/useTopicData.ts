import { useEffect, useState } from 'react';
import { soulChat } from '../core';
import { useSoulStore } from '../store';

export function useTopicData<T>(load: () => Promise<T>, event: 'topics:changed' | 'topics:inbox-changed', topicId?: string) {
  const connection = useSoulStore(state => state.connectionState);
  const [result, setResult] = useState<{ loader: typeof load; data: T }>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let sequence = 0;
    let unsubscribeTopic: (() => void) | undefined;
    const refresh = (changedId?: string) => {
      if (changedId && topicId && changedId !== topicId) return;
      const request = ++sequence;
      void load().then(data => {
        if (request === sequence) { setResult({ loader: load, data }); setError(''); }
      }).catch(reason => {
        if (request === sequence) setError(reason instanceof Error ? reason.message : '加载失败');
      });
    };
    const syncConnection = () => {
      ++sequence;
      unsubscribeTopic?.();
      unsubscribeTopic = undefined;
      setError('');
      if (useSoulStore.getState().connectionState === 'connected') {
        unsubscribeTopic = soulChat.topics.subscribe(event, refresh);
        refresh();
      }
    };
    // The room can disconnect between this page rendering and its effects mounting.
    const unsubscribeStore = useSoulStore.subscribe((state, previous) => {
      if (state.connectionState !== previous.connectionState) syncConnection();
    });
    syncConnection();
    return () => {
      unsubscribeStore();
      unsubscribeTopic?.();
      ++sequence;
    };
  }, [attempt, event, load, topicId]);
  return {
    data: result?.loader === load ? result.data : undefined,
    error: connection === 'error' || connection === 'disconnected' ? '暂时无法连接星球' : error,
    retry: () => { if (connection === 'connected') setAttempt(n => n + 1); else void soulChat.initList(); },
    connected: connection === 'connected'
  };
}
