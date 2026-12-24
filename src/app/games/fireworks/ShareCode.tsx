import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { codeSize, paintPoster, toFile } from './code';
import { link, read } from './links';
import { SkyRecorder } from './recording';
import type { LinkRecord } from './show';
import styles from './fireworks.module.css';

/** App 内的浏览器大多拦截下载，只能长按图片保存。 */
function embedded() {
  const ua = navigator.userAgent;
  if (/MicroMessenger|QQ\/|Weibo|AlipayClient|DingTalk|Lark|Feishu|BytedanceWebview|aweme|XiaoHongShu/i.test(ua)) return true;
  return /iPhone|iPad|iPod/.test(ua) && !/Safari\//.test(ua);
}
const phone = () => matchMedia('(pointer: coarse)').matches;

export function ShareCode({ record }: { record: LinkRecord }) {
  const [image, setImage] = useState<{ url: string; file: File }>();
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    let gone = false;
    const { id, kind, expires } = record;
    void (async () => {
      try {
        // 早先的记录没有存外观，取一次作品；取不到时用默认样式，二维码照常可扫。
        const look = record.look ?? (await read(id).then((entry) => entry.card?.look, () => undefined));
        const canvas = await paintPoster({ url: link(id), kind, expires, look });
        const file = await toFile(canvas);
        // 长按保存在部分 App 里不认临时地址，直接内嵌图片数据。
        if (!gone) setImage({ url: canvas.toDataURL('image/png'), file });
      } catch {
        if (!gone) setError('二维码生成失败，请重试');
      }
    })();
    return () => {
      gone = true;
    };
  }, [record]);
  async function share() {
    setSharing(true);
    setError('');
    try {
      await SkyRecorder.share(image!.file);
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setError('系统分享不可用，请长按图片保存');
    } finally {
      setSharing(false);
    }
  }
  const inside = embedded();
  return (
    <div className={styles.stack}>
      <div className={styles.code} style={{ aspectRatio: codeSize.join(' / ') }}>
        {/* 本机生成的图片，长按可以保存。 */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image && <img src={image.url} alt="二维码卡片，扫码打开这份烟花" />}
      </div>
      {image && (inside || phone()) && <p className={styles.tip}>{inside ? '长按图片保存' : '也可以长按图片保存'}</p>}
      <div className={styles.exportActions}>
        {!inside && (
          <Button
            block
            data-pill=""
            size="lg"
            variant="primary"
            icon={<Icon name="download" />}
            disabled={!image}
            onClick={() => {
              try {
                SkyRecorder.download(image!.file);
              } catch {
                setError('保存失败，请长按图片保存');
              }
            }}
          >
            保存图片
          </Button>
        )}
        {image && SkyRecorder.canShare(image.file) && (
          <Button block data-pill="" size="lg" icon={<Icon name="share" />} loading={sharing} onClick={share}>
            系统分享
          </Button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
