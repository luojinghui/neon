import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Dropdown } from '@/components/ui/dropdown';
import { splitTextLinks } from '../components/textLinks';
import LinkifiedText from '../components/LinkifiedText';
import { isImage, type Entry, type RelayMesh } from './mesh';
import styles from './relay.module.css';

type Props = {
  item: Entry;
  mesh: RelayMesh;
  own: boolean;
  copy: (text: string) => void;
  edit: (change: { pin?: boolean; remove?: boolean }) => void;
};

function sizeLabel(size: number) {
  if (size < 1024) return size + ' B';
  return size < 1048576 ? Math.ceil(size / 1024) + ' KB' : (size / 1048576).toFixed(1) + ' MB';
}

export function RelayCard({ item, mesh, own, copy, edit }: Props) {
  const body = mesh.bodies.get(item.id);
  const file = body && 'file' in body ? body : null;
  const image = file && isImage(file.mime);
  const text = body && 'text' in body ? body.text : '';
  const transfer = mesh.downloads.get(item.id);
  const available = own || mesh.links.get(item.by)?.state === 'ready';
  const action = transfer ? (transfer.paused ? '继续' : '暂停') : '保存';
  const source = mesh.room?.members.find((member) => member.id === item.by)?.name || item.name;
  const preview = () => mesh.download(item, true);

  const url = useMemo(() => {
    if (!text || /\s/.test(text.trim())) return;
    const parts = splitTextLinks(text.trim());
    return parts.length === 1 ? parts[0].href : undefined;
  }, [text]);
  const kind = file ? 'file' : url ? 'link' : 'file-text';

  return (
    <article className={styles.item}>
      {image ? (
        <div className={styles.thumbnail}>
          <Button
            variant="ghost"
            data-ui-surface
            aria-label={'预览图片：' + file.file}
            aria-haspopup="dialog"
            disabled={!available || (!!transfer && !transfer.paused)}
            onClick={preview}
          >
            {file.thumbnail ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={file.thumbnail} alt="" loading="lazy" />
            ) : (
              <Icon name="eye" size="lg" />
            )}
          </Button>
        </div>
      ) : (
        <span className={styles.tile} data-kind={kind}>
          <Icon name={kind} size="lg" />
        </span>
      )}
      <div className={styles.details}>
        {file ? (
          <div className={styles.filename} title={file.file} data-selectable>
            {file.file}
          </div>
        ) : text ? (
          <div className={styles.value} data-url={url ? '' : undefined} data-selectable>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer" title={text}>
                {text}
              </a>
            ) : (
              <LinkifiedText text={text} />
            )}
          </div>
        ) : (
          <span className={styles.status}>{available ? '同步中…' : '等待源设备连接'}</span>
        )}
        <div className={styles.meta}>
          {item.pin && <span className={styles.pin}>置顶</span>}
          {file && <span>{sizeLabel(file.size)}</span>}
          <span className={styles.truncate}>{own ? '本机' : source}</span>
          <time dateTime={new Date(item.time).toISOString()}>{new Date(item.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</time>
        </div>
        {file && (!available || transfer) && (
          <div role="status" className={styles.progress}>
            {!available ? '源设备离线' : transfer && (transfer.paused ? '已暂停 ' : '接收中 ') + Math.floor((100 * transfer.offset) / (file.size || 1)) + '%'}
          </div>
        )}
      </div>
      <div className={styles.controls}>
        {file ? (
          <Button
            size="sm"
            variant="ghost"
            aria-label={action}
            title={action}
            disabled={!available}
            icon={<Icon name={transfer ? (transfer.paused ? 'play-circle' : 'pause') : 'download'} />}
            onClick={() => (transfer && !transfer.paused ? mesh.pause(item.id) : mesh.download(item, transfer?.preview))}
          />
        ) : (
          <Button aria-label="复制" title="复制" size="sm" variant="ghost" disabled={!text} icon={<Icon name="copy" />} onClick={() => copy(text)} />
        )}
        <Dropdown
          items={[
            { key: 'pin', label: item.pin ? '取消置顶' : '置顶', onClick: () => edit({ pin: !item.pin }) },
            { key: 'remove', label: '移除', danger: true, onClick: () => edit({ remove: true }) }
          ]}
        >
          <Button size="sm" variant="ghost" aria-label="更多操作" icon={<Icon name="ellipsis" />} />
        </Dropdown>
      </div>
    </article>
  );
}
