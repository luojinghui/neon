'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import type { PartyGameMeta } from '../catalog';
import { fetchShareableRooms } from '../client';
import type { ShareableRoom } from '../types';
import styles from './game-overlays.module.css';

export function PickPlanetModal({
  game,
  onClose
}: {
  game: PartyGameMeta | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [rooms, setRooms] = useState<ShareableRoom[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!game) return;
    let active = true;
    setLoading(true);
    fetchShareableRooms()
      .then((list) => {
        if (active) setRooms(list.filter((room) => room.kind === 'planet'));
      })
      .catch(() => {
        if (active) setRooms([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [game]);

  return (
    <Modal
      open={Boolean(game)}
      title={game ? `${game.title} · 选择星球` : '选择星球'}
      onCancel={onClose}
      footer={null}
      centered
      destroyOnHidden
      width={360}
    >
      <div className={styles.roomList} role="list" aria-label="选择星球">
        {loading ? (
          <div className={styles.emptyState}>
            <Icon name="loading" />
          </div>
        ) : rooms.length === 0 ? (
          <div className={styles.emptyState}>暂无可进入的星球</div>
        ) : (
          rooms.map((room) => (
            <button
              key={room.id}
              type="button"
              className={styles.roomItem}
              onClick={() => {
                if (!game) return;
                onClose();
                router.push(`/soul/${room.id}?game=${game.id}`);
              }}
            >
              <span className={styles.roomAvatar} aria-hidden="true">
                <Icon name="team" size="sm" />
              </span>
              <span className={styles.roomMeta}>
                <span className={styles.roomName}>{room.name}</span>
              </span>
              <Icon name="right" size="sm" />
            </button>
          ))
        )}
      </div>
    </Modal>
  );
}
