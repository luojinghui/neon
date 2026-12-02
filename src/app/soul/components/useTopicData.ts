import { useEffect, useMemo, useState } from 'react';
import { soulChat } from '../core';
import { SocketChatError } from '../core/socketTransport';
import { readTopicCache, writeTopicCache, type TopicKind, type TopicResult } from '../core/topicCache';
import { useSoulStore } from '../store';

const loaders: { [K in TopicKind]: (id: string) => Promise<TopicResult<K>> } = {
  feed: () => soulChat.topics.list(''),
  discussion: id => soulChat.topics.detail(id),
  inbox: () => soulChat.topics.inbox()
};

export function useTopicData<K extends TopicKind>(kind: K, topicId = '') {
  const owner = useSoulStore(state => state.listOwner);
  const connection = useSoulStore(state => state.connectionState);
  const cached = useMemo(() => owner ? readTopicCache(owner, kind, topicId) : undefined, [owner, kind, topicId]);
  const key = JSON.stringify([owner, kind, topicId]);
  const [result, setResult] = useState<{ key: string; data?: TopicResult<K>; error: string }>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!owner) return;
    let sequence = 0;
    let unsubscribeTopic: (() => void) | undefined;
    const refresh = (changedId?: string) => {
      if (changedId && topicId && changedId !== topicId) return;
      const request = ++sequence;
      const isCurrent = () => request === sequence && useSoulStore.getState().listOwner === owner;
      void loaders[kind](topicId).then(data => {
        if (!isCurrent()) return;
        setResult({ key, data, error: '' });
        writeTopicCache(owner, kind, topicId, data);
      }).catch(reason => {
        if (!isCurrent()) return;
        const error = reason instanceof Error ? reason.message : '加载失败';
        if (reason instanceof SocketChatError && reason.code === 'TOPIC_NOT_FOUND') {
          writeTopicCache(owner, kind, topicId);
          setResult({ key, error });
        } else {
          setResult(current => ({ key, data: current?.key === key ? current.data : cached, error }));
        }
      });
    };
    const syncConnection = () => {
      ++sequence;
      unsubscribeTopic?.();
      unsubscribeTopic = undefined;
      const state = useSoulStore.getState();
      if (state.connectionState !== 'connected' || state.listOwner !== owner) return;
      setResult(current => current?.key === key && current.error ? { ...current, error: '' } : current);
      unsubscribeTopic = soulChat.topics.subscribe(kind === 'inbox' ? 'topics:inbox-changed' : 'topics:changed', refresh);
      refresh();
    };
    // The room can disconnect between this page rendering and its effects mounting.
    const unsubscribeStore = useSoulStore.subscribe((state, previous) => {
      if (state.connectionState !== previous.connectionState || state.listOwner !== previous.listOwner) syncConnection();
    });
    syncConnection();
    return () => {
      unsubscribeStore();
      unsubscribeTopic?.();
      ++sequence;
    };
  }, [attempt, cached, key, kind, owner, topicId]);
  const current = result?.key === key ? result : undefined;
  return {
    data: current ? current.data : cached,
    error: owner && (connection === 'error' || connection === 'disconnected') ? '暂时无法连接星球' : current?.error || '',
    retry: () => { if (connection === 'connected') setAttempt(n => n + 1); else void soulChat.initList(); },
    connected: connection === 'connected'
  };
}
