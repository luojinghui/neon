'use client';

import { Input } from '@/components/ui/input';
import { PlanetIllustration } from '@/components/ui/planet-illustration';
import { Textarea } from '@/components/ui/textarea';

import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

import { Radio } from '@/components/ui/radio';
import { Modal } from '@/components/ui/modal';
import { useEffect, useId, useState } from 'react';
import { soulChat, type ChatRoom, type CreateRoomInput } from '../core';
import styles from './CreateRoomModal.module.css';

type Props = {
  open: boolean;
  room?: ChatRoom | null;
  onClose: () => void;
  onSaved: (room: ChatRoom) => void;
};

export function CreateRoomModal({ open, room, onClose, onSaved }: Props) {
  const isEditing = Boolean(room);
  const formId = useId();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setName(room?.name || '');
    setDescription(room?.description || '');
    setIsPrivate(room?.isPrivate || false);
    setHidden(!!room?.hidden);
    setError('');
  }, [open, room]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSaving) return;
    setError('');
    setIsSaving(true);
    const input: CreateRoomInput = {
      name,
      description,
      isPrivate,
      hidden,
      passwordEnabled: false
    };
    try {
      const savedRoom = room ? await soulChat.updateRoom({ ...input, roomId: room.id }) : await soulChat.createRoom(input);
      onClose();
      onSaved(savedRoom);
    } catch (error) {
      setError(error instanceof Error ? error.message : `${isEditing ? '保存' : '创建'}失败，请重试`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      title={isEditing ? '编辑群组' : '创建群组'}
      open={open}
      onCancel={() => {
        if (!isSaving) onClose();
      }}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={onClose} disabled={isSaving}>
            取消
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={isSaving} disabled={isSaving || !name.trim()}>
            {isSaving ? '保存中...' : isEditing ? '保存修改' : '创建群组'}
          </Button>
        </div>
      }
      centered
      destroyOnHidden
      width={480}
    >
      <form id={formId} className="space-y-4 pt-2" onSubmit={handleSubmit} autoComplete="off">
        <div>
          <div id="room-name-label" className="mb-1.5 block text-body font-medium text-foreground">
            群组名
          </div>
          <Input
            id="room-name"
            aria-labelledby="room-name-label"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            focusDecoration={<PlanetIllustration size="sm" />}
            value={name}
            maxLength={32}
            disabled={isSaving}
            onChange={(event) => setName(event.target.value)}
            placeholder="给这个群组起个名字"
            className="w-full"
          />
        </div>

        <div>
          <div id="room-description-label" className="mb-1.5 block text-body font-medium text-foreground">
            描述
          </div>
          <Textarea
            id="room-description"
            aria-labelledby="room-description-label"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            focusDecoration={<PlanetIllustration size="sm" variant="satellite" />}
            value={description}
            maxLength={200}
            rows={3}
            disabled={isSaving}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="介绍一下想在这里聊些什么"
            className="w-full"
          />
        </div>

        <fieldset className={styles.access} disabled={isSaving}>
          <legend className={styles.accessLegend}>可见范围</legend>
          <div className={styles.accessBody}>
            <Radio.Group
              appearance="card"
              indicator={false}
              aria-label="可见范围"
              value={hidden ? 'hidden' : 'public'}
              disabled={isSaving}
              onChange={(e) => setHidden(e.target.value === 'hidden')}
              options={[
                { value: 'public', label: '公开可搜', icon: <Icon name="globe" /> },
                { value: 'hidden', label: '仅链接或群号', icon: <Icon name="lock" /> }
              ]}
            />
            <p className="mt-3 text-body font-medium">加入方式</p>
            <Radio.Group
              appearance="card"
              indicator={false}
              aria-label="加入方式"
              value={isPrivate ? 'approval' : 'join'}
              disabled={isSaving}
              onChange={(e) => setIsPrivate(e.target.value === 'approval')}
              options={[
                { value: 'join', label: '直接加入' },
                { value: 'approval', label: '申请加入' }
              ]}
            />
          </div>
        </fieldset>

        {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-caption text-danger">{error}</p>}
      </form>
    </Modal>
  );
}
