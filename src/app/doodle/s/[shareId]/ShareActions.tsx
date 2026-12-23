'use client';

import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { CopyOutlined, DeleteOutlined, DownloadOutlined, ShareAltOutlined } from '@ant-design/icons';
import { useMessage } from '@/components/ui/message';
import { useEffect, useState } from 'react';
import { getOrCreateIdentity } from '@/app/profile/client';
import { deleteDoodleShare } from '../../client';

type ShareActionsProps = {
  id: string;
  title: string;
  imageUrl: string;
  pageUrl: string;
};

function Actions({ id, title, imageUrl, pageUrl }: ShareActionsProps) {
  const message = useMessage();
  const modal = useConfirm();
  const [isOwner, setIsOwner] = useState(false);
  const getAbsolutePageUrl = () => new URL(pageUrl, window.location.origin).toString();

  useEffect(() => {
    const identity = getOrCreateIdentity();
    void fetch(`/api/doodle/shares/${encodeURIComponent(id)}`, {
      headers: { 'x-neon-user-uuid': identity.uuid },
      cache: 'no-store'
    })
      .then((response) => response.json())
      .then((result: { share?: { isOwner?: boolean } }) => setIsOwner(result.share?.isOwner === true))
      .catch(() => undefined);
  }, [id]);

  const copy = async () => {
    await navigator.clipboard.writeText(getAbsolutePageUrl());
    message.success('链接已复制');
  };

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title, text: `我的今日角色：${title}`, url: getAbsolutePageUrl() });
      else await copy();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      message.error('分享失败，请复制链接');
    }
  };

  const download = () => {
    const anchor = document.createElement('a');
    anchor.href = imageUrl;
    anchor.download = `画镜-${title}.jpg`;
    anchor.click();
  };

  const destroy = () => {
    modal.confirm({
      title: '销毁作品？',
      content: '链接立即失效，图片将被删除。',
      okText: '销毁',
      okButtonProps: { danger: true },
      cancelText: '取消',
      async onOk() {
        await deleteDoodleShare(id);
        message.success('已销毁');
        window.location.reload();
      }
    });
  };

  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
      <Button size="lg" icon={<DownloadOutlined />} onClick={download}>保存</Button>
      <Button size="lg" icon={<CopyOutlined />} onClick={() => void copy()}>复制链接</Button>
      <Button variant="primary" size="lg" icon={<ShareAltOutlined />} onClick={() => void share()}>分享</Button>
      {isOwner && <Button variant="ghost" icon={<DeleteOutlined />} onClick={destroy} className="sm:col-span-3 lg:col-span-1">销毁作品</Button>}
    </div>
  );
}

export default function ShareActions(props: ShareActionsProps) {
  return (
    <Actions {...props} />
  );
}
