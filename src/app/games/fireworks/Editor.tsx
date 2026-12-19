import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { createPortraitDetector, portraitMask } from './portrait';
import { analyse, edges, thumbnail, type OutlineMode } from './media';
import { needsPortrait } from './outline';
import { paintOutline } from './renderer';
import { surface } from './landscape';
import { characters, validGreeting } from '@/lib/fireworksText';
import { dedication, duration, palette, presets, type Show, type Point } from './show';
import { Sound } from './sound';
import styles from './fireworks.module.css';

const colorNames = ['香槟金', '玫瑰粉', '藤紫', '湖蓝', '薄荷', '月白'];
const versions = [{ key: 'local', label: '本机原曲' }, { key: 'shared', label: '对方听到的版本' }];
const modes = [
  { key: 'auto', label: '自动' },
  { key: 'silhouette', label: '剪影' },
  { key: 'lines', label: '线稿' }
];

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
          aria-label={colorNames[i]}
          title={colorNames[i]}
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
  preview: (asShared: boolean, segment?: 'text' | number) => void;
  share: () => void;
};

type Crop = { zoom: number; x: number; y: number };
const fullFrame: Crop = { zoom: 100, x: 50, y: 50 };
type Photo = {
  source: HTMLCanvasElement;
  mask?: Uint8Array;
  preview: string;
  pixels: CanvasRenderingContext2D;
  croppedMask?: Uint8Array;
  crop: Crop;
  detail: number;
  mode: OutlineMode;
  points: Point[];
  error?: string;
};

// Keep the decoded preview even when the first trace fails. Only valid points leave the editor.
function trace(photo: Omit<Photo, 'points'>): Photo {
  try {
    const points = edges(photo.pixels, photo.detail, photo.mode, photo.croppedMask);
    return { ...photo, points, error: undefined };
  } catch (e) {
    return { ...photo, points: [], error: (e as Error).message };
  }
}

type Detector = Awaited<ReturnType<typeof createPortraitDetector>>;

async function readPhoto(file: File, getDetector: () => Promise<Detector | undefined>): Promise<Photo> {
  if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type))
    throw Error('请选择 5 MB 以内的 PNG、JPEG 或 WebP 图片');
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    // Bound the local crop source to four times the extraction resolution.
    const scale = Math.min(1, 960 / Math.max(img.naturalWidth, img.naturalHeight));
    const source = surface(img.naturalWidth * scale, img.naturalHeight * scale);
    source.drawImage(img, 0, 0, source.canvas.width, source.canvas.height);
    const pixels = thumbnail(source.canvas);
    let mask: Uint8Array | undefined;
    try {
      const detector = needsPortrait(pixels) ? await getDetector() : undefined;
      if (detector) mask = portraitMask(detector, pixels.canvas);
    } catch {
      // Some mobile WebViews cannot run inference. Keep ordinary edge tracing available.
    }
    return trace({
      source: source.canvas, mask, preview: pixels.canvas.toDataURL(), pixels, croppedMask: mask,
      crop: fullFrame, detail: 55, mode: 'auto'
    });
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

function cropPhoto(photo: Photo, crop: Crop) {
  const { source, mask } = photo;
  const factor = 100 / crop.zoom;
  const left = (1 - factor) * crop.x / 100, top = (1 - factor) * crop.y / 100;
  const pixels = thumbnail(source, {
    x: source.width * left, y: source.height * top, w: source.width * factor, h: source.height * factor
  });
  // A crop has the original aspect ratio. Sample the same region of the original portrait mask.
  const { width, height } = pixels.canvas;
  const croppedMask = mask?.map((_, i) => {
    const x = Math.floor(left * width + (i % width + 0.5) * factor);
    const y = Math.floor(top * height + (Math.floor(i / width) + 0.5) * factor);
    return mask[x + y * width];
  });
  return trace({ ...photo, crop, pixels, croppedMask });
}

export function OutlinePreview({ points, color, label }: { points: Point[]; color: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) paintOutline(canvas.current, points, color);
  }, [points, color]);
  return <canvas ref={canvas} role="img" aria-label={label} className={styles.outline} />;
}

// Dragging a range only changes its readout. Trace once on release, or immediately for keyboard input.
function Slider({ label, value, min = 0, max = 100, disabled, change }: {
  label: string; value: number; min?: number; max?: number; disabled: boolean; change: (value: number) => void;
}) {
  const [draft, setDraft] = useState<number>();
  const dragging = useRef(false);
  function finish() {
    if (!dragging.current) return;
    dragging.current = false;
    if (draft !== undefined && draft !== value) change(draft);
    setDraft(undefined);
  }
  return (
    <label className={styles.slider}>
      {label}
      <input
        type="range"
        min={min}
        max={max}
        aria-label={label}
        value={draft ?? value}
        disabled={disabled}
        onPointerDown={e => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onLostPointerCapture={finish}
        onPointerUp={finish}
        onBlur={finish}
        onChange={e => (dragging.current ? setDraft : change)(e.target.valueAsNumber)}
      />
      <span>{draft ?? value}{min === 100 && '%'}</span>
    </label>
  );
}

export function Editor({ show, update, audio, song, setSong, preview, share }: Props) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [index, setIndex] = useState(0);
  const [cropping, setCropping] = useState(false);
  const [shared, setShared] = useState(false);
  const photo = photos[index];
  const image = useMemo(() => (photo?.crop.zoom === 100 ? photo.preview : photo?.pixels.canvas.toDataURL()), [photo?.crop, photo?.pixels, photo?.preview]);
  const [photoError, setPhotoError] = useState('');
  const [songError, setSongError] = useState('');
  const [loading, setLoading] = useState<'add' | 'replace' | 'song'>();
  const busy = !!loading;
  const picture = useRef<HTMLInputElement>(null),
    replacement = useRef<HTMLInputElement>(null),
    music = useRef<HTMLInputElement>(null);
  const latest = useRef(show);
  latest.current = show;
  function patch(value: Partial<Show>) {
    update({ ...latest.current, ...value });
  }
  function replacePhotos(next: Photo[], active: number) {
    setPhotos(next);
    setIndex(Math.max(0, Math.min(active, next.length - 1)));
    patch({ outlines: next.map(item => item.points).filter(points => points.length) });
  }
  function adjust(next: Photo) {
    replacePhotos(photos.map((p, i) => (i === index ? next : p)), index);
  }
  async function loadPhotos(files: File[], replace = false) {
    if (!files.length || busy) return;
    setLoading(replace ? 'replace' : 'add');
    const next = [...photos];
    const limit = replace ? 1 : 3 - photos.length;
    let warning = files.length > limit ? '最多 3 张，已按选择顺序添加' : '';
    let detector: Promise<Detector | undefined> | undefined;
    const getDetector = () => (detector ??= createPortraitDetector().catch(() => undefined));
    try {
      for (const file of files.slice(0, limit)) {
        try {
          const item = await readPhoto(file, getDetector);
          if (replace) next[index] = item;
          else next.push(item);
        } catch (e) {
          warning = e instanceof DOMException ? '图片无法读取' : (e as Error).message;
        }
      }
      if (next.length > photos.length || next[index] !== photo) {
        const active = replace ? index : photos.length;
        const failed = replace ? -1 : next.findIndex((p, i) => i >= active && p.error);
        replacePhotos(next, failed < 0 ? active : failed);
        setCropping(false);
      }
      setPhotoError(warning);
    } finally {
      (await detector)?.close();
      setLoading(undefined);
    }
  }
  async function loadSong(file?: File) {
    if (!file || busy) return;
    if (file.size > 24 * 1024 * 1024) {
      setSongError('请选择小于 24 MB 的音频');
      return;
    }
    setLoading('song');
    try {
      const context = audio.unlock();
      if (!context) throw Error();
      let buffer = await context.decodeAudioData(await file.arrayBuffer());
      if (buffer.duration > duration) {
        const { sampleRate, numberOfChannels } = buffer;
        const clip = context.createBuffer(numberOfChannels, sampleRate * duration, sampleRate);
        for (let ch = 0; ch < numberOfChannels; ch++) {
          clip.getChannelData(ch).set(buffer.getChannelData(ch).subarray(0, clip.length));
        }
        buffer = clip;
      }
      const beats = analyse(buffer);
      patch({ beats });
      setSong(buffer);
      setShared(false);
      setSongError(beats.length ? '' : '节拍不明显，烟花将使用固定节奏');
    } catch {
      setSongError('音频无法读取，请更换文件或使用内置旋律');
    } finally {
      setLoading(undefined);
    }
  }
  const length = characters(show.text).length;
  const valid = validGreeting(show.text);
  const disabled = busy || !valid;
  const hasText = !!show.text.trim();
  const skipped = photos.flatMap((item, i) => item.error ? [i + 1] : []);
  return (
    <div className={styles.stack}>
      <div className={styles.presets}>
        {presets.map(p => (
          <Button
            key={p.name}
            aria-pressed={p.theme === (show.theme ?? presets[0].theme)}
            onClick={() => patch({ theme: p.theme, text: p.text, color: p.color })}
          >
            {p.name}
          </Button>
        ))}
      </div>
      <div className={styles.field}>
        <div className={styles.greeting}>
          <Input
            aria-label="想说的话"
            allowClear
            maxLength={768}
            placeholder="输入祝福或表情"
            value={show.text}
            status={!valid ? 'error' : undefined}
            onChange={e => patch({ text: e.target.value })}
            suffix={<small>{length} / 24</small>}
          />
          <Button
            variant="ghost" aria-label="播放祝福片段" title="播放祝福片段" disabled={disabled || !hasText}
            icon={<Icon name="play-circle" size="lg" />} onClick={() => preview(shared, 'text')}
          />
        </div>
        {!valid && <p role="alert">{length > 24 ? '祝福最多 24 个字或表情' : '请简化祝福内容'}</p>}
      </div>
      <div className={styles.between}>
        配色
        <Colors value={show.color} change={(color) => patch({ color })} />
      </div>
      <div className={styles.section}>
        <div className={styles.between}>
          <span>照片轮廓 <small>{photos.length} / 3</small></span>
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
                  setCropping(false);
                  setPhotoError('');
                }}
              >
                <span className={styles.original} style={{ backgroundImage: 'url(' + item.preview + ')' }} />
              </Button>
            ))}
            {photos.length < 3 && (
              <Button
                aria-label="选择图片"
                title="选择图片"
                disabled={busy}
                loading={loading === 'add'}
                icon={<Icon name={photos.length ? 'plus' : 'picture'} />}
                onClick={() => picture.current?.click()}
              >
                {!photos.length && '添加照片'}
              </Button>
            )}
          </div>
        </div>
        <input
          hidden multiple type="file" accept="image/png,image/jpeg,image/webp" ref={picture}
          onChange={e => {
            void loadPhotos(Array.from(e.target.files ?? []));
            e.target.value = '';
          }}
        />
        <input
          hidden type="file" accept="image/png,image/jpeg,image/webp" ref={replacement}
          onChange={e => {
            void loadPhotos(Array.from(e.target.files ?? []), true);
            e.target.value = '';
          }}
        />
        {photoError && <p role="alert">{photoError}</p>}
        {photo && (
          <>
            <div className={styles.compare}>
              <figure>
                <div className={styles.photo} role="img" aria-label={'原图 ' + (index + 1)}
                  style={{ backgroundImage: 'url(' + image + ')' }} />
                <figcaption>{photo.crop.zoom > 100 ? '裁剪后' : '原图'}</figcaption>
              </figure>
              <figure>
                {photo.error ? <div className={styles.photo} role="alert">{photo.error}</div> :
                  <OutlinePreview points={photo.points} color={show.color} label={'轮廓预览 ' + (index + 1)} />}
                <figcaption>成形效果</figcaption>
              </figure>
            </div>
            <div className={styles.between}>
              <div className={styles.tools}>
                <Button size="sm" variant="ghost" aria-label="更换照片" disabled={busy} loading={loading === 'replace'}
                  onClick={() => replacement.current?.click()}>更换</Button>
                <Button size="sm" variant="ghost" aria-expanded={cropping} disabled={busy}
                  onClick={() => setCropping(!cropping)}>裁剪</Button>
                <Button size="sm" variant="ghost" title="移除照片" aria-label="移除照片" disabled={busy}
                  icon={<Icon name="delete" />}
                  onClick={() => {
                    replacePhotos(photos.filter((_, i) => i !== index), index);
                    setCropping(false);
                    setPhotoError('');
                  }}
                />
              </div>
              <Button size="sm" icon={<Icon name="caret-right-filled" size="sm" />} disabled={disabled || !!photo.error}
                onClick={() => preview(shared, photos.slice(0, index).filter(item => !item.error).length)}>
                播放这一段
              </Button>
            </div>
            {cropping && (
              <div className={styles.crop}>
                <Slider label="放大" min={100} max={300} value={photo.crop.zoom} disabled={busy}
                  change={zoom => adjust(cropPhoto(photo, { ...photo.crop, zoom }))} />
                {photo.crop.zoom > 100 && (
                  <>
                    <Slider label="左右" value={photo.crop.x} disabled={busy}
                      change={x => adjust(cropPhoto(photo, { ...photo.crop, x }))} />
                    <Slider label="上下" value={photo.crop.y} disabled={busy}
                      change={y => adjust(cropPhoto(photo, { ...photo.crop, y }))} />
                    <Button size="sm" variant="ghost" disabled={busy} onClick={() => adjust(cropPhoto(photo, fullFrame))}>还原原图</Button>
                  </>
                )}
              </div>
            )}
            <Tabs data-mode="dark" aria-label="轮廓模式" block items={modes} disabled={busy} activeKey={photo.mode}
              onChange={mode => adjust(trace({...photo, mode: mode as OutlineMode}))} />
            <Slider label="轮廓细节" value={photo.detail} disabled={busy}
              change={detail => adjust(trace({...photo, detail}))} />
            {skipped.length > 0 && <small role="status">第 {skipped.join('、')} 张尚未成形，预览和分享会跳过。</small>}
          </>
        )}
      </div>
      <div className={styles.section}>
        <div className={styles.between}>
          {song ? '本地音乐' : '内置旋律'}
          <div className={styles.row}>
            {song && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => {
                setSong();
                setShared(false);
                patch({ beats: [] });
                setSongError('');
              }}>重置</Button>
            )}
            <Button size="sm" disabled={busy} loading={loading === 'song'} onClick={() => music.current?.click()} aria-label="选择音乐">
              选曲
            </Button>
          </div>
        </div>
        <input
          hidden type="file" ref={music} accept="audio/*"
          onChange={e => {
            void loadSong(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {song && (
          <>
            {!!show.beats.length && <div className={styles.beats} aria-label="主要节拍">
              {show.beats.map(t => <i key={t} style={{ left: (t / duration) * 100 + '%' }} />)}
            </div>}
            <div className={styles.listen}>
              <span>试听</span>
              <Tabs data-mode="dark" block aria-label="试听版本" items={versions}
                activeKey={shared ? 'shared' : 'local'} onChange={key => setShared(key === 'shared')} />
            </div>
          </>
        )}
        {songError && <p role="alert">{songError}</p>}
        <div className={styles.between}>
          祝福旁白
          <Switch aria-label="祝福旁白" checked={!!show.voice && hasText} disabled={!hasText}
            onChange={voice => patch({ voice })} />
        </div>
        {show.voice && hasText && <small>“{dedication}” 设备不支持语音合成时只显示字幕。</small>}
        {(song || photos.length > 0) && <small>只分享轮廓和节拍，原图和音乐留在本机。</small>}
      </div>
      <div className={styles.editorActions}>
        <Button block aria-label="分享" disabled={disabled} icon={<Icon name="share" />} onClick={share}>
          分享
        </Button>
        <Button block aria-label="预览" variant="primary" disabled={disabled} icon={<Icon name="caret-right-filled" />}
          onClick={() => preview(shared)}>
          预览整场
        </Button>
      </div>
    </div>
  );
}
