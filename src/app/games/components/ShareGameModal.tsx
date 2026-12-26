'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { message as toast } from '@/components/ui/message';
import { formatTime } from '@/app/soul/games/shared';
import { getGameMeta } from '../catalog';
import { GameCover } from '../GameCovers';
import { fetchShareableRooms, shareGameToRooms } from '../client';
import type { GameScorePayload, ShareableRoom } from '../types';
import styles from './game-overlays.module.css';

export function formatScoreSummary(payload: GameScorePayload): string {
  if (payload.game === 'stick' && payload.race) return '十桥 ' + (payload.race.time / 100).toFixed(2) + ' 秒';
  if (payload.game === 'meow') return `第 ${payload.level} 关 · ${formatTime(payload.seconds)}`;
  if (payload.game === 'pool') {
    if (payload.scoreText) return payload.scoreText;
    return payload.winnerName ? `${payload.winnerName} 胜` : payload.outcome === 'win' ? '获胜' : '完赛';
  }
  return `${payload.score} 分`;
}

interface ShareGameModalProps {
  open: boolean;
  payload: GameScorePayload | null;
  defaultRoomId?: string;
  onClose: () => void;
}

export function ShareGameModal({ open, payload, defaultRoomId = '', onClose }: ShareGameModalProps) {
  const race = payload?.game === 'stick' && !!payload.race;
  const [rooms, setRooms] = useState<ShareableRoom[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError('');
    setQuery('');
    setSelected(defaultRoomId ? [defaultRoomId] : []);
    fetchShareableRooms()
      .then((list) => {
        if (!active) return;
        if (race) list = list.filter(room => room.kind === 'direct' && !room.self);
        const ordered = defaultRoomId
          ? [...list].sort((a, b) => (a.id === defaultRoomId ? -1 : b.id === defaultRoomId ? 1 : 0))
          : list;
        setRooms(ordered);
        if (defaultRoomId && !ordered.some((room) => room.id === defaultRoomId)) {
          setSelected([]);
        }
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
  }, [open, defaultRoomId, race]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return rooms;
    return rooms.filter((room) => room.name.toLowerCase().includes(keyword));
  }, [rooms, query]);

  const toggle = (roomId: string) => {
    setSelected((prev) => {
      if (prev.includes(roomId)) return prev.filter((id) => id !== roomId);
      if (race) return [roomId];
      if (prev.length >= 8) return prev;
      return [...prev, roomId];
    });
  };

  const handleSend = async () => {
    if (!payload || selected.length === 0 || sending) return;
    setSending(true);
    setError('');
    try {
      await shareGameToRooms(selected, payload);
      toast.success('已分享');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '分享失败');
    } finally {
      setSending(false);
    }
  };

  const meta = payload ? getGameMeta(payload.game) : null;

  return (
    <Modal
      open={open && Boolean(payload)}
      title={race ? '发起十桥挑战' : '分享战绩'}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      width={380}
      closable={!sending}
      mask={{ closable: !sending }}
      keyboard={!sending}
    >
      {payload && meta ? (
        <div className={styles.shareShell}>
          <div className={styles.previewChip}>
            <div className={styles.previewLeft}>
              <div className={styles.previewCover} aria-hidden="true">
                <GameCover id={payload.game} />
              </div>
              <span className={styles.previewTitle}>{meta.title}</span>
            </div>
            <span className={styles.previewMetric}>{formatScoreSummary(payload)}</span>
          </div>

          {race && <p className="text-caption text-foreground-secondary">仅单聊好友可追影 · 轨迹保留 7 天，撤回后失效</p>}
          {rooms.length > 5 ? (
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索聊天室"
              aria-label="搜索聊天室"
              prefix={<Icon name="search" size="sm" />}
              allowClear
            />
          ) : null}

          <div className={styles.roomList} role="listbox" aria-label="选择聊天室" aria-multiselectable={!race}>
            {loading ? (
              <div className={styles.emptyState}>
                <Icon name="loading" />
              </div>
            ) : filtered.length === 0 ? (
              <div className={styles.emptyState}>{race ? '暂无可挑战的单聊好友' : '暂无可分享的聊天室'}</div>
            ) : (
              filtered.map((room) => {
                const isSelected = selected.includes(room.id);
                const isCurrent = room.id === defaultRoomId;
                return (
                  <Button variant="ghost" align="start"
                    key={room.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={styles.roomItem}
                    disabled={sending} onClick={() => toggle(room.id)}
                  >
                    <span className={styles.roomAvatar} aria-hidden="true">
                      {room.avatarUrl ? (
                        <img src={room.avatarUrl} alt="" />
                      ) : (
                        <Icon name={room.kind === 'direct' ? 'user' : 'team'} size="sm" />
                      )}
                    </span>
                    <span className={styles.roomMeta}>
                      <span className={styles.roomName}>{room.name}</span>
                      {isCurrent ? <span className={styles.roomTag}>当前</span> : room.kind === 'direct' ? <span className={styles.roomTag}>单聊</span> : null}
                    </span>
                    <span className={styles.roomCheck} aria-hidden="true">
                      {isSelected ? <Icon name="check" size={11} /> : null}
                    </span>
                  </Button>
                );
              })
            )}
          </div>

          {error ? (
            <p role="alert" className="text-caption text-danger">
              {error}
            </p>
          ) : null}

          <div className={styles.footer}>
            <Button variant="ghost" disabled={sending} onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              loading={sending}
              disabled={selected.length === 0 || sending || loading || !rooms.some(room => selected.includes(room.id))}
              icon={<Icon name="send" size="sm" />}
              onClick={() => void handleSend()}
            >
              {selected.length > 1 ? `发送 (${selected.length})` : '发送'}
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
