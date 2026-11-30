'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { formatTime } from '@/app/soul/games/shared';
import { getGameMeta } from '../catalog';
import { fetchLeaderboard } from '../client';
import type { LeaderboardEntry, LeaderboardResponse, RankedGameId } from '../types';
import styles from './game-overlays.module.css';

function EntryRow({ entry, gameId, isMe }: { entry: LeaderboardEntry; gameId: RankedGameId; isMe: boolean }) {
  const tier = entry.rank <= 3 ? String(entry.rank) : undefined;
  return (
    <div className={styles.boardRow} data-me={isMe || undefined}>
      <span className={styles.rankNum} data-tier={tier}>
        {entry.rank}
      </span>
      <span className={styles.roomAvatar} aria-hidden="true">
        {entry.avatarUrl ? <img src={entry.avatarUrl} alt="" /> : entry.name.slice(0, 1)}
      </span>
      <span className={styles.playerName}>{entry.name}</span>
      <span className={styles.scoreVal}>
        {gameId === 'meow' ? (
          <>
            第 {entry.level} 关
            {typeof entry.seconds === 'number' ? (
              <span className={styles.scoreSub}>{formatTime(entry.seconds)}</span>
            ) : null}
          </>
        ) : (
          `${entry.score ?? 0}`
        )}
      </span>
    </div>
  );
}

export function GameLeaderboardPanel({
  gameId,
  refreshKey = 0
}: {
  gameId: RankedGameId;
  refreshKey?: number;
}) {
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchLeaderboard(gameId, 20)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : '加载失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [gameId, refreshKey]);

  if (loading) {
    return (
      <div className={styles.emptyState}>
        <Icon name="loading" />
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.emptyState} role="alert">
        {error}
      </div>
    );
  }

  if (!data || data.entries.length === 0) {
    return <div className={styles.emptyState}>暂无排行</div>;
  }

  const meInTop = data.me ? data.entries.some((item) => item.userId === data.me?.userId) : false;

  return (
    <div className={styles.boardShell}>
      <div className={styles.boardList} role="list" aria-label="全站总榜">
        {data.entries.map((entry) => (
          <EntryRow
            key={entry.userId}
            entry={entry}
            gameId={gameId}
            isMe={Boolean(data.me && entry.userId === data.me.userId)}
          />
        ))}
      </div>
      {data.me && !meInTop ? (
        <div className={styles.meDivider}>
          <EntryRow entry={data.me} gameId={gameId} isMe />
        </div>
      ) : null}
    </div>
  );
}

export function GameLeaderboardModal({
  open,
  gameId,
  onClose
}: {
  open: boolean;
  gameId: RankedGameId | null;
  onClose: () => void;
}) {
  const meta = gameId ? getGameMeta(gameId) : null;
  return (
    <Modal
      open={open && Boolean(gameId)}
      title={meta ? `${meta.title} · 排行` : '排行'}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      width={380}
    >
      {gameId ? <GameLeaderboardPanel gameId={gameId} /> : null}
    </Modal>
  );
}
