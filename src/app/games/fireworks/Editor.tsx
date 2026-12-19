import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { characters, validGreeting } from '@/lib/fireworksText';
import { surface } from './landscape';
import { analyse, thumbnail } from './media';
import { analysePortrait, createPortraitDetector } from './portrait';
import { paintOutline } from './renderer';
import { duration, palette, presets, type Show, type Outline } from './show';
import type { Sound } from './sound';
import styles from './Editor.module.css';

const colorNames = ['香槟金', '玫瑰粉', '藤紫', '湖蓝', '薄荷', '月白'];
const versions = [{ key: 'local', label: '本机原曲' }, { key: 'shared', label: '分享版本' }];
const themes = presets.map(({ theme, name }) => ({ key: theme, label: name }));
const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
const defaultDensity = 45;

type Props = {
  show: Show;
  update: (next: Show) => void;
  audio: Sound;
  song?: AudioBuffer;
  setSong: (track?: AudioBuffer) => void;
  preview: (asShared: boolean, segment?: 'text' | number) => void;
  share: () => void;
  settings: {
    fx: boolean;
    music: boolean;
    soft: boolean;
    setFx: (value: boolean) => void;
    setMusic: (value: boolean) => void;
    setSoft: (value: boolean) => void;
  };
};

export function Colors({ value, change }: { value: string; change: (color: string) => void }) {
  return (
    <div className={styles.colors} role="group" aria-label="烟花配色">
      {palette.map((color, i) => (
        <Button key={color} className={styles.swatch} data-ui-surface="" variant="ghost" feedback="none"
          aria-pressed={value === color} aria-label={colorNames[i]} title={colorNames[i]} onClick={() => change(color)}>
          <span style={{ backgroundColor: color, color }} />
        </Button>
      ))}
    </div>
  );
}

export function OutlinePreview({ points, color, label }: { points: Outline; color: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) paintOutline(canvas.current, points, color);
  }, [points, color]);
  return <canvas ref={canvas} role="img" aria-label={label} className={styles.outline} />;
}

type Crop = { zoom: number; x: number; y: number };
const fullFrame: Crop = { zoom: 100, x: 0.5, y: 0.5 };
type Photo = {
  source: HTMLCanvasElement;
  crop: Crop;
  preview: string;
  density: number;
  sample: (density: number) => string;
  points: string;
};
type Detector = Awaited<ReturnType<typeof createPortraitDetector>>;

async function readSource(file: File) {
  if (file.size > 5 * 1024 * 1024 || !imageTypes.includes(file.type))
    throw Error('请选择 5 MB 以内的 PNG、JPEG 或 WebP 图片');
  const img = new Image();
  img.src = URL.createObjectURL(file);
  try {
    await img.decode();
    // Keep only a bounded local canvas for recropping.
    const scale = Math.min(1, 1440 / Math.max(img.naturalWidth, img.naturalHeight));
    const source = surface(img.naturalWidth * scale, img.naturalHeight * scale);
    source.drawImage(img, 0, 0, source.canvas.width, source.canvas.height);
    return source.canvas;
  } finally {
    URL.revokeObjectURL(img.src);
  }
}

function region(source: HTMLCanvasElement, crop: Crop) {
  const w = source.width * 100 / crop.zoom, h = source.height * 100 / crop.zoom;
  return { x: (source.width - w) * crop.x, y: (source.height - h) * crop.y, w, h };
}

async function processPhoto(source: HTMLCanvasElement, crop: Crop, density: number, detector: () => Promise<Detector | undefined>): Promise<Photo> {
  const pixels = thumbnail(source, region(source, crop));
  const { canvas } = pixels;
  // Transparent artwork already has a foreground mask. Avoid loading the models for it.
  const data = pixels.getImageData(0, 0, canvas.width, canvas.height).data;
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 30) clear++;
  const { sample } = analysePortrait(canvas, clear > canvas.width * canvas.height * 0.25 ? undefined : await detector(), data);
  return { source, crop, preview: canvas.toDataURL('image/webp', 0.86), density, sample, points: sample(density) };
}

function Slider({ label, value, zoom, disabled, change }: {
  label: string; value: number; zoom?: boolean; disabled: boolean; change: (value: number) => void;
}) {
  return (
    <label className={styles.slider}>
      {label}
      <input type="range" min={zoom ? 100 : 0} max={zoom ? 300 : 100} aria-label={label} value={value} disabled={disabled}
        onChange={e => change(e.currentTarget.valueAsNumber)} />
      <span>{value}{zoom && '%'}</span>
    </label>
  );
}

// Drag the bounded source, then run the detector once on the chosen crop.
// Keyboard users can move the same viewport with the arrow keys.
function CropView({ photo, busy, cancel, apply }: {
  photo: Photo; busy: boolean; cancel: () => void; apply: (value: Crop) => void;
}) {
  const [crop, setCrop] = useState(photo.crop);
  const canvas = useRef<HTMLCanvasElement>(null);
  const anchor = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const { source } = photo;
  const longEdge = Math.max(source.width, source.height);
  useEffect(() => {
    if (!canvas.current) return;
    const out = canvas.current, c = out.getContext('2d')!;
    const { x, y, w, h } = region(source, crop);
    c.clearRect(0, 0, out.width, out.height);
    c.drawImage(source, x, y, w, h, 0, 0, out.width, out.height);
  }, [source, crop]);
  function move(from: Crop, dx: number, dy: number) {
    const clamp = (n: number) => Math.max(0, Math.min(n, 1));
    setCrop({ ...from, x: clamp(from.x + dx), y: clamp(from.y + dy) });
  }
  return (
    <div className={styles.stack}>
      <div className={styles.art}>
        <canvas ref={canvas} width={source.width} height={source.height} className={styles.crop}
          style={{ width: (source.width / longEdge) * 100 + '%', height: (source.height / longEdge) * 100 + '%' }}
          aria-label="拖动照片或用方向键调整位置" tabIndex={busy ? -1 : 0}
          onPointerDown={e => {
            if (busy || !e.isPrimary || crop.zoom === 100) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            anchor.current = { x: e.clientX, y: e.clientY, crop };
          }}
          onPointerMove={e => {
            const start = anchor.current;
            if (busy || !start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const scale = start.crop.zoom / 100 - 1;
            move(start.crop, (start.x - e.clientX) / (e.currentTarget.clientWidth * scale), (start.y - e.clientY) / (e.currentTarget.clientHeight * scale));
          }}
          onLostPointerCapture={() => { anchor.current = null; }}
          onKeyDown={e => {
            if (busy || crop.zoom === 100 || !e.key.startsWith('Arrow')) return;
            e.preventDefault();
            move(crop, e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : 0, e.key === 'ArrowUp' ? -0.05 : e.key === 'ArrowDown' ? 0.05 : 0);
          }} />
      </div>
      <div className={styles.line}>
        <small>放大后拖动取景</small>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setCrop(fullFrame)}>还原</Button>
      </div>
      <Slider label="放大" value={crop.zoom} zoom disabled={busy} change={zoom => setCrop({ ...crop, zoom })} />
      <div className={styles.actions}>
        <Button variant="ghost" disabled={busy} onClick={cancel}>取消</Button>
        <Button variant="primary" size="lg" data-pill="" loading={busy} onClick={() => apply(crop)}>应用</Button>
      </div>
    </div>
  );
}

type PhotoAction = 'add' | 'replace' | 'crop' | 'sample';

function PhotoSettings({ photos, index, select, replacePhotos, done, color, preview, valid }: {
  photos: Photo[]; index: number; select: (index: number) => void; replacePhotos: (next: Photo[], index: number) => void;
  done: () => void; color: string; preview: (number: number) => void; valid: boolean;
}) {
  const [loading, setLoading] = useState<PhotoAction>();
  const [original, setOriginal] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [error, setError] = useState('');
  const picture = useRef<HTMLInputElement>(null), replacement = useRef<HTMLInputElement>(null);
  const photo = photos[index];
  const busy = !!loading;

  function choose(next: number) {
    setOriginal(false);
    setError('');
    select(next);
  }
  async function load(mode: PhotoAction, files: File[], crop?: Crop) {
    if (busy || (!files.length && !crop && mode !== 'sample')) return;
    const adding = mode === 'add' || mode === 'sample';
    const limit = adding ? 3 - photos.length : 1;
    const next = [...photos];
    let warning = files.length > limit ? '最多 3 张' : '';
    setLoading(mode);
    setError('');
    let detector: Promise<Detector | undefined> | undefined;
    const getDetector = () => (detector ??= createPortraitDetector().catch(() => undefined));
    try {
      if (mode === 'sample') {
        const response = await fetch('/fireworks/portrait.webp');
        if (!response.ok) throw Error();
        files = [new File([await response.blob()], '示例.webp', { type: 'image/webp' })];
      }
      if (crop) {
        next[index] = await processPhoto(photo.source, crop, photo.density, getDetector);
        setCropping(false);
      } else {
        for (const file of files.slice(0, limit)) {
          try {
            const item = await processPhoto(await readSource(file), fullFrame, mode === 'replace' ? photo.density : defaultDensity, getDetector);
            if (mode === 'replace') next[index] = item;
            else next.push(item);
          } catch (e) {
            warning = e instanceof DOMException ? '图片无法读取' : (e as Error).message;
          }
        }
      }
      if (next.length > photos.length || next[index] !== photo) {
        const first = adding ? photos.length : index;
        const failed = next.findIndex((p, i) => i >= first && !p.points);
        replacePhotos(next, failed < 0 ? first : failed);
        setOriginal(false);
      }
      setError(warning);
    } catch {
      setError(mode === 'sample' ? '示例加载失败，请重试' : '裁剪失败，请重试');
    } finally {
      setLoading(undefined);
      (await detector)?.close();
    }
  }
  const feedback = error && <p className={styles.error} role="alert">{error}</p>;
  if (cropping && photo) return (
    <>
      <CropView photo={photo} busy={busy} cancel={() => setCropping(false)} apply={crop => void load('crop', [], crop)} />
      {feedback}
    </>
  );
  const skipped = photos.flatMap((item, i) => item.points ? [] : [i + 1]);
  return (
    <div className={styles.stack}>
      <input hidden multiple type="file" aria-label="添加照片" accept={imageTypes.join(',')} ref={picture}
        onChange={e => { void load('add', Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      <input hidden type="file" aria-label="替换照片" accept={imageTypes.join(',')} ref={replacement}
        onChange={e => { void load('replace', Array.from(e.target.files ?? [])); e.target.value = ''; }} />
      {photo && (
        <div className={styles.art}>
          {original || !photo.points ? (
            <div className={styles.original} role="img" aria-label={'原图 ' + (index + 1)} style={{ backgroundImage: 'url(' + photo.preview + ')' }} />
          ) : (
            <OutlinePreview points={photo.points} color={color} label={'粒子预览 ' + (index + 1)} />
          )}
          {photo.points && (
            <Button className={styles.toggle} size="sm" aria-pressed={original} icon={<Icon name={original ? 'star' : 'eye'} />}
              onClick={() => setOriginal(!original)}>{original ? '粒子' : '原图'}</Button>
          )}
        </div>
      )}
      <div className={styles.line}>
        <div className={styles.group}>
          {photos.map((item, i) => (
            <Button key={i} variant="ghost" iconOnly disabled={busy} aria-label={'照片 ' + (i + 1)} aria-pressed={i === index} onClick={() => choose(i)}>
              <span className={styles.thumb} style={{ backgroundImage: 'url(' + item.preview + ')' }} />
            </Button>
          ))}
          {photos.length < 3 && (
            <Button aria-label="选择图片" title="选择图片" variant={photo ? 'ghost' : 'outline'} size={photo ? 'md' : 'lg'} disabled={busy}
              loading={loading === 'add'} icon={<Icon name={photo ? 'plus' : 'picture'} />} onClick={() => picture.current?.click()}>
              {!photo && '选照片'}
            </Button>
          )}
          {!photo && (
            <Button variant="ghost" loading={loading === 'sample'} disabled={busy} onClick={() => void load('sample', [])}>示例</Button>
          )}
        </div>
        {photo ? (
          <div className={styles.group}>
            <Button variant="ghost" title="更换照片" aria-label="更换照片" disabled={busy} loading={loading === 'replace'}
              icon={<Icon name="swap" />} onClick={() => replacement.current?.click()} />
            <Button variant="ghost" title="裁剪" aria-label="裁剪" disabled={busy}
              icon={<Icon name="expand" />} onClick={() => { setError(''); setCropping(true); }} />
            <Button variant="ghost" title="移除照片" aria-label="移除照片" disabled={busy} icon={<Icon name="trash" />}
              onClick={() => { setError(''); setOriginal(false); replacePhotos(photos.filter((_, i) => i !== index), index); }} />
          </div>
        ) : <small>最多 3 张 · 仅本机处理</small>}
      </div>
      {feedback}
      {skipped.length > 0 && <small role="status">第 {skipped.join('、')} 张未成形，将跳过。可尝试裁剪。</small>}
      {photo && (
        <Slider label="密度" value={photo.density} disabled={busy} change={density => {
          setOriginal(false);
          const updated = { ...photo, density, points: photo.sample(density) };
          replacePhotos(photos.map((p, i) => i === index ? updated : p), index);
        }} />
      )}
      <div className={styles.actions}>
        {photo && <Button size="lg" data-pill="" aria-label="预览照片" icon={<Icon name="caret-right-filled" />} disabled={busy || !photo.points || !valid}
          onClick={() => preview(photos.slice(0, index).filter(item => item.points).length)}>预览</Button>}
        <Button variant="primary" data-pill="" size="lg" disabled={busy} onClick={done}>完成</Button>
      </div>
    </div>
  );
}

type Page = 'main' | 'photos' | 'sound';

export function Editor({ show, update, audio, song, setSong, preview, share, settings }: Props) {
  const [page, setPage] = useState<Page>('main');
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [index, select] = useState(0);
  const [shared, setShared] = useState(false);
  const [songError, setSongError] = useState('');
  const [loading, setLoading] = useState(false);
  const music = useRef<HTMLInputElement>(null);
  const latest = useRef(show);
  const entered = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const hasText = !!show.text.trim();
  const length = characters(show.text).length;
  const valid = validGreeting(show.text);
  latest.current = show;

  function patch(value: Partial<Show>) {
    update({ ...latest.current, ...value });
  }
  function replacePhotos(next: Photo[], active: number) {
    setPhotos(next);
    select(Math.max(0, Math.min(active, next.length - 1)));
    patch({ outlines: next.map(p => p.points).filter(Boolean) });
  }
  function changePage(next: Page) {
    entered.current = true;
    setPage(next);
  }
  useEffect(() => {
    if (!entered.current) return;
    root.current?.focus({ preventScroll: true });
    root.current?.closest('.ui-modal-body')?.scrollTo(0, 0);
  }, [page]);
  function done() {
    changePage('main');
  }
  async function loadSong(file?: File) {
    if (!file || loading) return;
    if (file.size > 24 * 1024 * 1024) {
      setSongError('请选择 24 MB 以内的音频');
      return;
    }
    setLoading(true);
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
      settings.setMusic(true);
      setSongError(beats.length ? '' : '节拍不明显，已使用固定节奏');
    } catch {
      setSongError('无法读取，请更换音频');
    } finally {
      setLoading(false);
    }
  }
  return (
    <div ref={root} className={styles.stack} tabIndex={-1} role="group" aria-label={{ main: '花火主题', photos: '照片设置', sound: '声音设置' }[page]}>
      {page === 'main' && (
        <>
          <Tabs data-mode="dark" aria-label="花火主题" size="lg" block items={themes} activeKey={show.theme ?? presets[0].theme}
            onChange={theme => {
              const next = presets.find(p => p.theme === theme)!;
              const previous = presets.find(p => p.theme === show.theme) ?? presets[0];
              patch({
                theme: next.theme,
                text: show.text === previous.text ? next.text : show.text,
                color: show.color === previous.color ? next.color : show.color
              });
            }} />
          <Input aria-label="想说的话" allowClear maxLength={768} placeholder="写下祝福" value={show.text} size="lg"
            status={!valid ? 'error' : undefined} onChange={e => patch({ text: e.target.value })}
            onPressEnter={e => e.currentTarget.blur()}
            suffix={<>
              <small>{length} / 24</small>
              <Button size="sm" variant="ghost" aria-label="播放祝福片段" title="播放祝福片段" disabled={!valid || !hasText}
                icon={<Icon name="caret-right-filled" />} onClick={() => preview(shared, 'text')} />
            </>} />
          {!valid && <p className={styles.error} role="alert">{length > 24 ? '祝福最多 24 个字或表情' : '请简化祝福内容'}</p>}
          <div>
            <div className={styles.option}>
              <Button block variant="ghost" align="start" data-ui-surface="" aria-label="照片" icon={<Icon name="picture" size="lg" />} onClick={() => changePage('photos')}>
                照片
                <span className={styles.summary}>
                  {photos.length ? photos.map((item, i) => (
                    <span key={i} className={styles.thumb} style={{ backgroundImage: 'url(' + item.preview + ')' }} />
                  )) : <Icon name="plus" />}
                </span>
              </Button>
            </div>
            <div className={styles.option}>
              <Icon name="palette" size="lg" />配色
              <Colors value={show.color} change={color => patch({ color })} />
            </div>
            <div className={styles.option}>
              <Button block variant="ghost" align="start" data-ui-surface="" aria-label="声音" icon={<Icon name="headphones" size="lg" />} onClick={() => changePage('sound')}>
                声音
                <span className={styles.summary}>
                  {[settings.music ? (song ? '本机音乐' : '内置旋律') : '', show.voice && hasText ? '旁白' : ''].filter(Boolean).join(' · ') || (settings.fx ? '音效' : '静音')}
                </span>
              </Button>
            </div>
          </div>
          <div className={styles.actions}>
            <Button size="lg" data-pill="" variant="primary" aria-label="预览" disabled={!valid} icon={<Icon name="caret-right-filled" />} onClick={() => preview(shared)}>预览</Button>
            <Button size="lg" aria-label="分享" title="分享" disabled={!valid} icon={<Icon name="share" size="lg" />} onClick={share} />
          </div>
        </>
      )}
      {page === 'photos' && (
        <PhotoSettings photos={photos} index={index} select={select} replacePhotos={replacePhotos} done={done} color={show.color}
          preview={number => preview(shared, number)} valid={valid} />
      )}
      {page === 'sound' && (
        <>
          <div>
            <div className={styles.option}>
              烟花音效
              <Button className={styles.end} variant="ghost" aria-label="试听升空声" title="试听升空声" icon={<Icon name="play-circle" size="lg" />}
                onClick={() => audio.auditionLift()} />
              <Switch aria-label="烟花音效" checked={settings.fx} onChange={settings.setFx} />
            </div>
            <div className={styles.option}>
              背景音乐
              <div className={styles.summary}>
                <Button variant="ghost" disabled={loading} loading={loading} onClick={() => music.current?.click()} aria-label="选择音乐">选曲</Button>
                {song && (
                  <Button variant="ghost" disabled={loading} icon={<Icon name="undo" />} aria-label="恢复内置音乐" title="恢复内置音乐" onClick={() => {
                    setSong();
                    setShared(false);
                    patch({ beats: [] });
                    setSongError('');
                  }} />
                )}
              </div>
              <input hidden type="file" ref={music} accept="audio/*" aria-label="本机音乐"
                onChange={e => { void loadSong(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
              <Switch aria-label="背景音乐" checked={settings.music} disabled={loading} onChange={settings.setMusic} />
            </div>
            {song && (
              <div className={styles.listen}>
                {!!show.beats.length && <div className={styles.beats} aria-label="主要节拍">
                  {show.beats.map(t => <i key={t} style={{ left: (t / duration) * 100 + '%' }} />)}
                </div>}
                <Tabs data-mode="dark" block aria-label="试听版本" items={versions} activeKey={shared ? 'shared' : 'local'} onChange={key => setShared(key === 'shared')} />
              </div>
            )}
            {songError && <p role="alert" className={styles.error}>{songError}</p>}
            <div className={styles.option}>
              祝福旁白
              <Button className={styles.end} variant="ghost" aria-label="试听旁白" title="试听旁白" disabled={!hasText || !show.voice || !valid || loading}
                icon={<Icon name="play-circle" size="lg" />} onClick={() => preview(shared, 'text')} />
              <Switch aria-label="祝福旁白" checked={!!show.voice && hasText} disabled={!hasText} onChange={voice => patch({ voice })} />
            </div>
            <div className={styles.option}>
              减少闪烁
              <Switch className={styles.end} aria-label="减少闪烁" checked={settings.soft} onChange={settings.setSoft} />
            </div>
          </div>
          <div className={styles.actions}>
            {song && <Button data-pill="" size="lg" disabled={loading || !valid || !settings.music} icon={<Icon name="caret-right-filled" />} onClick={() => preview(shared)}>试听</Button>}
            <Button variant="primary" data-pill="" size="lg" disabled={loading} onClick={done}>完成</Button>
          </div>
        </>
      )}
    </div>
  );
}
