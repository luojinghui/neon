'use client';

import { useRef, useState } from 'react';
import QR from 'qrcode';
import { Button } from '@/components/ui/button';
import { useConfirm } from '@/components/ui/confirm';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { useMessage } from '@/components/ui/message';
import { QRCode } from '@/components/ui/qrcode';
import { createDoodleReview, createDoodleShare, deleteDoodleShare, updateDoodleReview, updateDoodleShare } from '../client';
import { canvasToBlob, DOODLE_TEMPLATES, DOODLE_THEMES } from '../poster';
import { clean, photoCanvas, type Edit } from './image';
import s from './share.module.css';

type Props = {
  image: HTMLImageElement;
  file: File;
  edit: Edit;
  renderQR: (qr: CanvasImageSource) => Promise<Blob>;
  onPublishingChange?: (busy: boolean) => void;
};

type Publication = Awaited<ReturnType<typeof createDoodleShare>> & { exportKey: Edit | null };

export default function Share({ image, file, edit, renderQR, onPublishingChange }: Props) {
  const message = useMessage();
  const modal = useConfirm();
  const review = useRef<{ id: string; key: string } | null>(null);
  const [publication, setPublication] = useState<Publication | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState('');
  const [manualCopy, setManualCopy] = useState(false);
  const section = useRef<HTMLElement>(null);
  const current = publication?.exportKey === edit;

  async function publish() {
    if (publishing || current) return;
    setPublishing(true);
    onPublishingChange?.(true);
    setError('');
    setManualCopy(false);
    const poster = DOODLE_TEMPLATES[edit.poster];
    const title = poster ? edit.title.trim() || clean.title : '我的画镜作品';
    const themeId = DOODLE_THEMES[edit.theme].id;
    const templateId = poster?.id ?? 'comic-cover';
    try {
      // Only explicit publication submits the original. Strip metadata and bound its resolution.
      if (!review.current) {
        const key = crypto.randomUUID();
        const edge = Math.min(1440, Math.max(image.naturalWidth, image.naturalHeight));
        const original = await canvasToBlob(photoCanvas(image, clean, edge));
        const record = await createDoodleReview(original, file, title, themeId, templateId, '', key);
        review.current = { id: record.id, key };
      } else if (!publication) {
        await updateDoodleReview(review.current.id, file, title, themeId, templateId);
      }

      let link = publication;
      if (!link) {
        // A poster needs its URL before we can draw the final QR. Keep this ID even
        // if the QR or the subsequent request fails, so retries update the same copy.
        const created = await createDoodleShare(file, title, themeId, templateId, review.current.key);
        link = { ...created, exportKey: null };
        setPublication(link);
      }
      const processed = poster ? await renderQR(await QR.toCanvas(link.shareUrl, { width: 292, margin: 2 })) : file;
      await updateDoodleReview(review.current.id, processed, title, themeId, templateId, link.share.id);
      if (poster || publication) {
        const updated = await updateDoodleShare(link.share.id, processed, title, themeId, templateId);
        setPublication({ ...updated, exportKey: edit });
      } else {
        setPublication({ ...link, exportKey: edit });
      }
      message.success(publication ? '已更新公开作品' : '已生成公开链接');
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : '分享失败，请检查网络后重试');
    } finally {
      setPublishing(false);
      onPublishingChange?.(false);
      requestAnimationFrame(() => section.current?.scrollIntoView({ block: 'nearest' }));
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      message.success('已复制分享链接');
    } catch {
      setManualCopy(true);
      message.info('请长按链接复制');
    }
  }

  async function shareLink(link: Publication) {
    try {
      await navigator.share({ title: link.share.title, url: link.shareUrl });
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return;
      message.error('无法分享，请复制链接');
    }
  }

  function revoke(link: Publication) {
    modal.confirm({
      title: '销毁分享链接？',
      content: '链接将立即失效。无法撤回他人已保存的图片，审核记录仍会保留至到期。',
      okText: '立即销毁',
      cancelText: '保留',
      okButtonProps: { danger: true },
      async onOk() {
        await deleteDoodleShare(link.share.id);
        review.current = null;
        setPublication(null);
        setManualCopy(false);
        setError('');
        message.success('已销毁分享链接和公开副本');
      }
    });
  }

  return (
    <section ref={section} className={s.share} aria-label="公开分享">
      {!publication && <p>生成链接会上传原图和作品供审核，仅作品公开 30 天。</p>}
      {publication && (
        <div className={s.summary}>
          {current && <QRCode value={publication.shareUrl} size={88} />}
          <div className={s.info}>
            <span>
              {current
                ? '扫码查看作品'
                : publishing
                  ? '正在同步作品'
                  : publication.exportKey === null
                    ? '链接已创建，请重试同步'
                    : '新改动尚未公开'}
            </span>
            <span className={s.expiry}>有效至 {new Date(publication.share.expiresAt).toLocaleDateString('zh-CN')}</span>
          </div>
          <Button
            variant="ghost"
            aria-label="销毁分享链接"
            title="销毁分享链接"
            icon={<Icon name="trash" />}
            disabled={publishing}
            onClick={() => revoke(publication)}
          />
        </div>
      )}
      {error && (
        <span role="alert" className={s.error}>
          {error}
        </span>
      )}
      {current && publication ? (
        <>
          <div className={s.actions}>
            <Button icon={<Icon name="copy" />} onClick={() => copy(publication.shareUrl)}>
              复制链接
            </Button>
            {typeof navigator.share === 'function' && (
              <Button icon={<Icon name="share" />} onClick={() => shareLink(publication)}>
                分享链接
              </Button>
            )}
          </div>
          {manualCopy && <Input aria-label="分享链接" readOnly value={publication.shareUrl} onFocus={(event) => event.currentTarget.select()} />}
        </>
      ) : (
        <Button size="lg" icon={<Icon name="qrcode" />} loading={publishing} onClick={publish}>
          {publishing ? '正在提交…' : publication ? '更新公开作品' : '生成公开链接'}
        </Button>
      )}
    </section>
  );
}
