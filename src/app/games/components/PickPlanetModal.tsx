'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/ui/icon';
import { Menu } from '@/components/ui/menu';
import { Modal } from '@/components/ui/modal';
import type { PartyGameMeta } from '../catalog';
import { fetchShareableRooms } from '../client';
import type { ShareableRoom } from '../types';
import styles from './game-overlays.module.css';

export function PickPlanetModal({
  game,
  onClose,
  onEnterRoom
}: {
  game: PartyGameMeta | null;
  onClose: () => void;
  onEnterRoom: (game: PartyGameMeta) => void;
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
      <div className={styles.roomList} aria-busy={loading}>
        {loading ? (
          <div className={styles.emptyState}>
            <Icon name="loading" label="正在加载星球" />
          </div>
        ) : rooms.length === 0 ? (
          <div className={styles.emptyState}>暂无可进入的星球</div>
        ) : (
          rooms.map((room) => (
            <Menu.Item
              key={room.id}
              label={room.name}
              icon={<Icon name="team" />}
              trailing={<Icon name="right" size="sm" />}
              onClick={() => {
                if (!game) return;
                onEnterRoom(game);
                onClose();
                router.push(`/soul/${room.id}?game=${game.id}`);
              }}
            />
          ))
        )}
      </div>
    </Modal>
  );
}
