import { useRef, useState, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { createPortraitDetector, portraitMask } from './portrait';
import { analyse, edges, thumbnail } from './media';
import { characters, validGreeting } from '@/lib/fireworksText';
import { duration, palette, presets, type Show, type Point } from './show';
import { Sound } from './sound';
import styles from './fireworks.module.css';

export function Colors({ value, change }: { value: string; change: (color: string) => void }) {
  return (
    <div className={styles.colors} role="group" aria-label="烟花配色">
      {palette.map((color, i) => (
        <Button
          key={color}
          className={styles.swatch}
          data-ui-surface=""
          variant="ghost"
          feedback="none"
          aria-pressed={value === color}
          aria-label={['香槟金', '玫瑰粉', '藤紫', '湖蓝', '薄荷', '月白'][i]}
          onClick={() => change(color)}
        >
          <span style={{ backgroundColor: color, color }} />
        </Button>
      ))}
    </div>
  );
}

type Props = {
  show: Show;
  update: (next: Show) => void;
  audio: Sound;
  song?: AudioBuffer;
  setSong: (track?: AudioBuffer) => void;
  preview: (asShared: boolean) => void;
  share: () => void;
};

type Photo = { preview: string; pixels: CanvasRenderingContext2D; mask?: Uint8Array; detail: number; points: Point[] };
async function readPhoto(file: File, detector?: Awaited<ReturnType<typeof createPortraitDetector>>): Promise<Photo> {
  if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('请选择 5 MB 以内的 PNG、JPEG 或 WebP 图片');
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    const pixels = thumbnail(img);
    let mask: Uint8Array | undefined;
    try {
      if (detector) mask = portraitMask(detector, pixels.canvas);
    } catch {
      // Some mobile WebViews cannot run inference. Keep ordinary edge tracing available.
    }
    const points = edges(pixels, 55, mask);
    return { pixels, mask, points, detail: 55, preview: pixels.canvas.toDataURL() };
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

export function Editor({ show, update, audio, song, setSong, preview, share }: Props) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [index, setIndex] = useState(0);
  const photo = photos[index];
  // The editor stays mounted during playback. Keep the preview geometry
  // stable while the progress clock updates the parent.
  const dots = useMemo(
    () => photo?.points.map(([x, y], i) => <circle key={i} cx={100 * x} cy={100 * y} r=".55" fill={show.color} />),
    [photo, show.color]
  );
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const picture = useRef<HTMLInputElement>(null),
    music = useRef<HTMLInputElement>(null);
  const latest = useRef(show);
  latest.current = show;
  function patch(value: Partial<Show>) {
    update({ ...latest.current, ...value });
  }
  function replacePhotos(next: Photo[], active: number) {
    setPhotos(next);
    setIndex(Math.max(0, Math.min(active, next.length - 1)));
    patch({ outlines: next.map((item) => item.points) });
  }
  function detail(amount: number) {
    try {
      const points = edges(photo.pixels, amount, photo.mask);
      replacePhotos(
        photos.map((p, i) => (i === index ? { ...p, detail: amount, points } : p)),
        index
      );
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function loadPhotos(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    const next = [...photos];
    const detector = await createPortraitDetector().catch(() => undefined);
    let warning = files.length > 3 - photos.length ? '最多 3 张，已按选择顺序添加' : '';
    try {
      for (const file of files.slice(0, 3 - photos.length)) {
        try {
          next.push(await readPhoto(file, detector));
        } catch (e) {
          warning = e instanceof DOMException ? '图片无法读取' : (e as Error).message;
        }
      }
      if (next.length > photos.length) replacePhotos(next, photos.length);
      setError(warning);
    } finally {
      detector?.close();
      setBusy(false);
    }
  }
  async function loadSong(file?: File) {
    if (!file) return;
    if (file.size > 24 * 1024 * 1024) {
      setError('请选择小于 24 MB 的音频');
      return;
    }
    setBusy(true);
    try {
      const context = audio.unlock();
      if (!context) throw Error();
      const buffer = await context.decodeAudioData(await file.arrayBuffer());
      const beats = analyse(buffer);
      patch({ beats });
      setSong(buffer);
      setError(beats.length ? '' : '节拍不明显，烟花将使用固定节奏');
    } catch {
      setError('音频无法读取，请更换文件或使用内置旋律');
    } finally {
      setBusy(false);
    }
  }
  const length = characters(show.text).length;
  const valid = validGreeting(show.text);
  const disabled = busy || !valid;
  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        {presets.map((p) => (
          <Button
            key={p.name}
            aria-pressed={p.text === show.text}
            onClick={() => patch({ text: p.text, color: p.color })}
          >
            {p.name}
          </Button>
        ))}
      </div>
      <div className={styles.field}>
        <Input
          aria-label="想说的话"
          allowClear
          maxLength={768}
          placeholder="输入祝福或表情"
          value={show.text}
          onChange={(e) => {
            setError('');
            patch({ text: e.target.value });
          }}
          suffix={<small>{length} / 24</small>}
        />
      </div>
      {!valid && <p role="alert">{length > 24 ? '祝福最多 24 个字或表情' : '请简化祝福内容'}</p>}
      <div className={styles.between}>
        配色
        <Colors value={show.color} change={(color) => patch({ color })} />
      </div>
      <div className={styles.section}>
        <div className={styles.between}>
          <span>
            照片轮廓 <small>{photos.length} / 3</small>
          </span>
          <div className={styles.row}>
            {photos.map((item, i) => (
              <Button
                key={i}
                variant="ghost"
                iconOnly
                disabled={busy}
                aria-label={'照片 ' + (i + 1)}
                aria-pressed={i === index}
                onClick={() => {
                  setIndex(i);
                  setError('');
                }}
              >
                <span className={styles.original} style={{ backgroundImage: 'url(' + item.preview + ')' }} />
              </Button>
            ))}
            {photos.length < 3 && (
              <Button
                aria-label="选择图片"
                title="选择图片"
                loading={busy}
                icon={<Icon name={photos.length ? 'plus' : 'picture'} />}
                onClick={() => picture.current?.click()}
              />
            )}
          </div>
        </div>
        <input
          hidden
          multiple
          type="file"
          accept="image/png,image/jpeg,image/webp"
          ref={picture}
          onChange={(e) => {
            void loadPhotos(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        {photo && (
          <div className={styles.trace}>
            <svg viewBox="0 0 100 100" width="68" height="68" role="img" aria-label={'轮廓预览 ' + (index + 1)}>
              {dots}
            </svg>
            <input
              type="range"
              title="轮廓细节"
              aria-label="轮廓细节"
              value={photo.detail}
              disabled={busy}
              onChange={(e) => detail(Number(e.target.value))}
            />
            <Button
              variant="ghost"
              title="移除照片"
              aria-label="移除照片"
              disabled={busy}
              icon={<Icon name="delete" />}
              onClick={() => {
                replacePhotos(
                  photos.filter((_, i) => i !== index),
                  index
                );
                setError('');
              }}
            />
          </div>
        )}
      </div>
      <div className={styles.section}>
        <div className={styles.between}>
          {song ? '本地音乐' : '内置旋律'}
          <Button size="sm" disabled={busy} onClick={() => music.current?.click()} aria-label="选择音乐">
            选曲
          </Button>
        </div>
        <input
          hidden
          type="file"
          ref={music}
          accept="audio/*"
          onChange={(e) => {
            void loadSong(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {song && (
          <div className={styles.beats} aria-label="主要节拍">
            {show.beats.map((t) => (
              <i key={t} style={{ left: (t / duration) * 100 + '%' }} />
            ))}
          </div>
        )}
        {song && (
          <div className={styles.row}>
            <Button variant="ghost" size="sm" disabled={disabled} onClick={() => preview(true)}>
              试听
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSong();
                patch({ beats: [] });
                setError('');
              }}
            >
              重置
            </Button>
          </div>
        )}
        {(song || show.outlines.length > 0) && <small>只分享轮廓和节拍，原图和音乐留在本机。</small>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={styles.pair}>
        <Button
          block
          aria-label="预览"
          disabled={disabled}
          icon={<Icon name="caret-right-filled" />}
          onClick={() => preview(false)}
        >
          预览
        </Button>
        <Button
          block
          aria-label="分享"
          variant="primary"
          disabled={disabled}
          icon={<Icon name="share" />}
          onClick={share}
        >
          分享
        </Button>
      </div>
    </div>
  );
}
