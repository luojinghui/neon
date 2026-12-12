import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Dropdown } from '@/components/ui/dropdown';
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

  return (
    <Card padding="sm" bodyClassName={styles.item}>
      <div className={styles.line}>
        {item.pin && <span className={styles.pin}>置顶</span>}
        <span className={styles.truncate}>{own ? '本机' : source}</span>
        <time dateTime={new Date(item.time).toISOString()}>{new Date(item.time).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</time>
        <div className={styles.end} />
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
      {file ? (
        <div className={styles.file}>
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
            <span className={styles.tile}>
              <Icon name="file" size="lg" />
            </span>
          )}
          <div className={styles.details}>
            <div data-selectable>{file.file}</div>
            <div className={styles.status}>
              {sizeLabel(file.size)}
              {!available && ' · 源设备离线'}
              {transfer && ' · ' + (transfer.paused ? '已暂停 ' : '') + Math.floor((100 * transfer.offset) / (file.size || 1)) + '%'}
            </div>
          </div>
        </div>
      ) : text ? (
        <div className={styles.value} data-selectable>
          <LinkifiedText text={text} />
        </div>
      ) : (
        <span className={styles.status}>{available ? '同步中…' : '等待源设备连接'}</span>
      )}
    </Card>
  );
}
