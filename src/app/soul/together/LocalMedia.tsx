import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Horizon } from './Horizon';
import { bytes, total } from './types';
import styles from './together.module.css';

const formats = {
  video: { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' },
  album: { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' },
  audio: { mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', webm: 'audio/webm' }
};
type Local = keyof typeof formats;
const options = {
  video: { title: '选择视频', hint: 'MP4 / WebM / MOV，推荐 MP4（H.264 + AAC）', icon: 'play-circle' },
  album: { title: '选择照片', hint: '最多 30 张', icon: 'picture' },
  audio: { title: '选择本地歌曲', hint: 'MP3 / M4A / WAV / OGG / WebM', icon: 'headphones' }
} as const;
// Some mobile pickers return a blank or generic MIME type for local files.
function normalize(file: File, mode: Local) {
  const ext = file.name.match(/\.([^.]+)$/)?.[1].toLowerCase() || '';
  const types: Record<string, string> = formats[mode];
  if (Object.values(types).includes(file.type) || (mode === 'audio' && file.type === 'audio/x-wav')) return file;
  const generic = !file.type || file.type === 'application/octet-stream';
  const audioAlias = mode === 'audio' && ['audio/x-m4a', 'audio/mp3'].includes(file.type);
  if (!Object.hasOwn(types, ext) || (!generic && !audioAlias)) return null;
  return new File([file], file.name, { type: types[ext], lastModified: file.lastModified });
}

function Preview({ file, mode }: { file: File; mode: Local }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    setFailed(false);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (failed) return <span className="text-caption text-foreground-muted">无法预览</span>;
  if (!src) return null;
  if (mode === 'video')
    return (
      <video
        className={styles.preview}
        src={src}
        controls
        playsInline
        preload="metadata"
        aria-label="视频预览"
        onError={() => setFailed(true)}
      />
    );
  if (mode === 'audio')
    return <audio className="w-full" src={src} controls preload="metadata" onError={() => setFailed(true)} />;
  // eslint-disable-next-line @next/next/no-img-element -- Local files never leave this browser for thumbnail generation.
  return <img className={styles.photo} src={src} loading="lazy" alt={file.name} onError={() => setFailed(true)} />;
}

type Props = {
  mode: Local;
  busy: boolean;
  files: File[];
  setFiles: (files: File[]) => void;
  fail: (error: string) => void;
};

export function LocalMedia({ mode, busy, files, setFiles, fail }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const select = (items: File[]) => {
    if (!items.length) return;
    if (mode !== 'album') setFiles([]);
    const next = mode === 'album' ? files.slice() : [];
    if (next.length + items.length > 30) return fail('最多 30 张，请减少照片');
    for (const file of items) {
      if (!file.size) return fail('文件为空，请重新选择');
      const valid = normalize(file, mode);
      if (!valid) return fail('格式不支持，请重新选择');
      next.push(valid);
    }
    if (total(next) > 256 * 1024 * 1024) return fail('超过 256 MB，请选择更小的文件');
    fail('');
    setFiles(next);
  };
  return (
    <>
      <input
        hidden
        key={mode}
        type="file"
        aria-label="选择本地媒体"
        ref={input}
        multiple={mode === 'album'}
        disabled={busy}
        accept={Object.values(formats[mode]).join(',') + (mode === 'audio' ? ',audio/x-wav' : '')}
        onChange={(e) => {
          select(Array.from(e.target.files || []));
          e.target.value = '';
        }}
      />
      {!files.length ? (
        <>
          <div className={styles.picker}>
            <Horizon />
            <Button
              className={styles.pickButton}
              variant="ghost"
              data-ui-surface
              block
              aria-label={options[mode].title}
              onClick={() => input.current?.click()}
            >
              <span className={styles.pickContent}>
                <span className={styles.art}>
                  <Icon name={options[mode].icon} size={38} />
                </span>
                <span className={styles.pickLabel}>
                  <Icon name="plus" />
                  {options[mode].title}
                </span>
              </span>
            </Button>
          </div>
          <p className="text-center text-caption text-foreground-muted">{options[mode].hint} · ≤ 256 MB</p>
        </>
      ) : (
        <>
          {mode !== 'album' && <Preview file={files[0]} mode={mode} />}
          <div className={styles.item}>
            <div className="min-w-0 flex-1">
              <span className="block truncate font-medium">
                {mode === 'album' ? files.length + ' 张照片' : files[0].name}
              </span>
              <span className="text-caption text-foreground-muted">{bytes(total(files))} · 对方可保存原件</span>
            </div>
            <Button size="sm" disabled={busy || files.length === 30} onClick={() => input.current?.click()}>
              {mode === 'album' ? '添加' : '更换'}
            </Button>
            {mode !== 'album' && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                aria-label="移除文件"
                icon={<Icon name="close" />}
                onClick={() => {
                  setFiles([]);
                  fail('');
                }}
              />
            )}
          </div>
          {mode === 'album' && (
            <ol className={styles.gallery}>
              {files.map((file, i) => (
                <li key={i} title={file.name}>
                  <Preview file={file} mode="album" />
                  <div className={styles.item}>
                    <span className="flex-1 text-caption text-foreground-secondary">{i + 1}</span>
                    {i > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        aria-label={'前移 ' + file.name}
                        title="前移"
                        icon={<Icon name="arrow-down" className="rotate-90" />}
                        onClick={() => {
                          const next = files.slice();
                          [next[i], next[i - 1]] = [next[i - 1], next[i]];
                          setFiles(next);
                        }}
                      />
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label={'移除 ' + file.name}
                      title="移除"
                      icon={<Icon name="close" />}
                      onClick={() => {
                        setFiles(files.filter((_, j) => j !== i));
                        fail('');
                      }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </>
  );
}
