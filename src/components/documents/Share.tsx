'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Switch } from '@/components/ui/switch';
import { useMessage } from '@/components/ui/message';
import { copyShareCode } from '@/app/cloud/clipboard';
import { library, type Note } from './client';

export function Share({ note, onUpdate, onClose }: { note: Note; onUpdate: (item: Note) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const message = useMessage();
  const link = note.token ? location.origin + '/notes/' + note.token : '';
  async function toggle(shared: boolean) {
    setBusy(true);
    try {
      onUpdate(await library.update(note.id, { shared }));
    } catch {
      message.error('未能更新分享状态');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open centered width={380} closable={false} aria-label="分享" onCancel={onClose} footer={null} draggable={false}>
      <div className="flex items-center justify-between">
        <span className="text-title font-semibold">分享</span>
        <Switch aria-label="分享" checked={!!link} onChange={toggle} loading={busy} />
      </div>
      <p className="mt-2 text-caption text-foreground-muted">持有链接的人仅可查看，关闭分享后链接失效。</p>
      {link && (
        <div className="mt-4 flex items-center gap-2">
          <Input readOnly className="min-w-0 flex-1" aria-label="链接" value={link} onFocus={(e) => e.target.select()} />
          <Button
            variant="primary"
            disabled={busy}
            onClick={async () => {
              if (await copyShareCode(link)) message.success('已复制');
              else message.warning('请手动复制');
            }}
          >
            复制
          </Button>
        </div>
      )}
    </Modal>
  );
}
