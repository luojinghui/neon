'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { getPublicProfile } from '@/app/profile/client';
import { getProfileAvatar, type PublicProfile } from '@/app/profile/types';
import { ContactActions } from '@/app/social/ContactActions';
import { ContactAvatar } from '@/app/social/ContactAvatar';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';

export function AddUserModal({ initial, onClose }: { initial: string; onClose: () => void }) {
  const [query, setQuery] = useState(initial);
  const [result, setResult] = useState<PublicProfile>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const userId = query.trim().replace(/^@/, '');
  async function search() {
    if (loading || !userId) return;
    setError('');
    setResult(undefined);
    if (!/^[a-zA-Z0-9]{3,20}$/.test(userId)) {
      setError('请输入 3–20 位字母或数字组成的用户 ID');
      return;
    }
    setLoading(true);
    try {
      const { profile, isOwner } = await getPublicProfile(userId);
      if (isOwner) setError('这是你自己的账号');
      else if (profile.isSystem) setError('无法添加系统账号');
      else setResult(profile);
    } catch (e) {
      setError(e instanceof Error ? e.message : '查找失败，请重试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal open title="添加用户" footer={null} onCancel={onClose}>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); void search(); }}>
        <Input autoFocus allowClear className="min-w-0 flex-1" aria-label="用户 ID" placeholder="输入用户 ID"
          autoCapitalize="none" spellCheck={false} disabled={loading} value={query} onChange={event => {
            setQuery(event.target.value);
            setError('');
            setResult(undefined);
          }} />
        <Button type="submit" variant="primary" loading={loading} disabled={!userId}>查找</Button>
      </form>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
      {result && (
        <div className="mt-4">
          <div className="flex items-center gap-3" role="status">
            <ContactAvatar name={result.name} src={getProfileAvatar(result)} size={48} />
            <div className="min-w-0">
              <p className="truncate font-semibold">{result.name}</p>
              <p className="truncate text-foreground-secondary">@{result.userId}</p>
            </div>
          </div>
          <ContactActions contact={result} onOpenChat={onClose} />
        </div>
      )}
    </Modal>
  );
}
