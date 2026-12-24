import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs } from '@/components/ui/tabs';
import { characters, validGreeting, validSign, validEmoji } from '@/lib/fireworksText';
import { surface } from './landscape';
import type { Track } from './draft';
import { analyse, decodeSong, thumbnail } from './media';
import { analysePhoto, createPortraitDetector } from './portrait';
import { paintOutline } from './renderer';
import { palette, presets, sequenceFor, showDuration, showLengths, type Show, type Outline, type Segment } from './show';
import { CueList, label } from './CueList';
import { EndingPicker, validOutro, type Outro } from './EndingPicker';
import { Slider } from './Slider';
import { BackdropArt, BackdropPicker } from './backdrop/BackdropPicker';
import { describe } from './backdrop/choice';
import type { BackdropDraft } from './backdrop/useBackdrop';
import type { Sound } from './sound';
import { mainColor } from './stage/match';
import styles from './Editor.module.css';

const colorNames = ['香槟金', '玫瑰粉', '藤紫', '湖蓝', '薄荷', '月白'];
const versions = [
  { key: 'local', label: '本机原曲' },
  { key: 'shared', label: '分享版本' }
];
const themes = presets.map(({ theme, name }) => ({ key: theme, label: name }));
const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];
const defaultDensity = 45;

type Props = {
  show: Show;
  update: (next: Show) => void;
  audio: Sound;
  song?: AudioBuffer;
  track?: Track;
  setSong: (song?: AudioBuffer, track?: Track) => void;
  photos: Photo[];
  setPhotos: Dispatch<SetStateAction<Photo[]>>;
  /** 草稿没能写进本机。 */
  unsaved: boolean;
  preview: (asShared: boolean, segment?: Segment, next?: Show) => void;
  active: boolean;
  page: Page;
  changePage: (next: Page) => void;
  still: (model: Show, time: number | null) => void;
  /** 按卡片换上主角花型、名字和配色，时间线以它为准。 */
  staging: (model: Show) => Show;
  fit: (height: number) => void;
  share: () => void;
  reply: boolean;
  trial: (shared: boolean) => void;
  cardEditor: ReactNode;
  backdrop: BackdropDraft;
  settings: {
    fx: boolean;
    music: boolean;
    soft: boolean;
    setFx: (value: boolean) => void;
    setMusic: (value: boolean) => void;
    setSoft: (value: boolean) => void;
    /** 恢复为作品保存的亮度。 */
    follow: () => void;
  };
};

const lights = [
  { key: 'bright', label: '璀璨' },
  { key: 'soft', label: '柔和' }
];

type ColorProps = { value: string; change: (color: string) => void; /** 卡片的配色；选中时烟花跟着卡片走。 */ card?: { set: string[]; active: boolean; follow: () => void } };
export function Colors({ value, change, card }: ColorProps) {
  return (
    <div className={styles.colors} role="group" aria-label="烟花配色">
      {card && (
        <Button className={styles.swatch} data-ui-surface="" variant="ghost" feedback="none" aria-pressed={card.active} aria-label="跟随卡片" title="跟随卡片" onClick={card.follow}>
          <span style={{ background: `linear-gradient(135deg, ${card.set[0]} 50%, ${card.set[1]} 50%)`, color: card.set[0] }} />
        </Button>
      )}
      {palette.map((color, i) => (
        <Button
          key={color}
          className={styles.swatch}
          data-ui-surface=""
          variant="ghost"
          feedback="none"
          aria-pressed={!card?.active && value === color}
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

export function OutlinePreview({ points, color, label }: { points: Outline; color: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) paintOutline(canvas.current, points, color);
  }, [points, color]);
  return <canvas ref={canvas} role="img" aria-label={label} className={styles.outline} />;
}

type Crop = { zoom: number; x: number; y: number };
const fullFrame: Crop = { zoom: 100, x: 0.5, y: 0.5 };
export type Photo = {
  source: HTMLCanvasElement;
  crop: Crop;
  preview: string;
  density: number;
  /** 从草稿取回的照片没有它，打开照片页时重新分析。 */
  sample?: (density: number) => string;
  points: string;
};
type Detector = Awaited<ReturnType<typeof createPortraitDetector>>;

async function readSource(file: File) {
  if (file.size > 5 * 1024 * 1024 || !imageTypes.includes(file.type)) throw Error('请选择 5 MB 以内的 PNG、JPEG 或 WebP 图片');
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
  const w = (source.width * 100) / crop.zoom,
    h = (source.height * 100) / crop.zoom;
  return { x: (source.width - w) * crop.x, y: (source.height - h) * crop.y, w, h };
}

async function processPhoto(
  source: HTMLCanvasElement,
  crop: Crop,
  density: number,
  detector: () => Promise<Detector | undefined>
): Promise<Photo> {
  const frame = region(source, crop);
  const pixels = thumbnail(source, frame);
  const { canvas } = pixels;
  // Transparent artwork already has a foreground mask. Avoid loading the models for it.
  const data = pixels.getImageData(0, 0, canvas.width, canvas.height).data;
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 30) clear++;
  const { sample } = analysePhoto(source, frame, clear > canvas.width * canvas.height * 0.25 ? undefined : await detector(), pixels);
  return { source, crop, preview: canvas.toDataURL('image/webp', 0.86), density, sample, points: sample(density) };
}

// Drag the bounded source, then run the detector once on the chosen crop.
// Keyboard users can move the same viewport with the arrow keys.
function CropView({
  photo,
  busy,
  cancel,
  apply
}: {
  photo: Photo;
  busy: boolean;
  cancel: () => void;
  apply: (value: Crop) => void;
}) {
  const [crop, setCrop] = useState(photo.crop);
  const canvas = useRef<HTMLCanvasElement>(null);
  const anchor = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  const { source } = photo;
  const longEdge = Math.max(source.width, source.height);
  useEffect(() => {
    if (!canvas.current) return;
    const out = canvas.current,
      c = out.getContext('2d')!;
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
        <canvas
          ref={canvas}
          width={source.width}
          height={source.height}
          className={styles.crop}
          style={{ width: (source.width / longEdge) * 100 + '%', height: (source.height / longEdge) * 100 + '%' }}
          aria-label="拖动照片或用方向键调整位置"
          tabIndex={busy ? -1 : 0}
          onPointerDown={(e) => {
            if (busy || !e.isPrimary || crop.zoom === 100) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            anchor.current = { x: e.clientX, y: e.clientY, crop };
          }}
          onPointerMove={(e) => {
            const start = anchor.current;
            if (busy || !start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const scale = start.crop.zoom / 100 - 1;
            move(
              start.crop,
              (start.x - e.clientX) / (e.currentTarget.clientWidth * scale),
              (start.y - e.clientY) / (e.currentTarget.clientHeight * scale)
            );
          }}
          onLostPointerCapture={() => {
            anchor.current = null;
          }}
          onKeyDown={(e) => {
            if (busy || crop.zoom === 100 || !e.key.startsWith('Arrow')) return;
            e.preventDefault();
            move(
              crop,
              e.key === 'ArrowLeft' ? -0.05 : e.key === 'ArrowRight' ? 0.05 : 0,
              e.key === 'ArrowUp' ? -0.05 : e.key === 'ArrowDown' ? 0.05 : 0
            );
          }}
        />
      </div>
      <div className={styles.line}>
        <small>放大后拖动取景</small>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setCrop(fullFrame)}>
          还原
        </Button>
      </div>
      <Slider label="放大" value={crop.zoom} zoom disabled={busy} change={(zoom) => setCrop({ ...crop, zoom })} />
      <div className={styles.actions}>
        <Button variant="ghost" disabled={busy} onClick={cancel}>
          取消
        </Button>
        <Button variant="primary" size="lg" data-pill="" loading={busy} onClick={() => apply(crop)}>
          应用
        </Button>
      </div>
    </div>
  );
}

type PhotoAction = 'add' | 'replace' | 'crop' | 'sample';

function PhotoSettings({
  photos,
  index,
  select,
  replacePhotos,
  revive,
  done,
  color,
  preview,
  valid,
  adding
}: {
  adding: boolean;
  photos: Photo[];
  index: number;
  select: (index: number) => void;
  replacePhotos: (next: Photo[], index: number) => void;
  revive: (photo: Photo, sample: Photo['sample']) => void;
  done: () => void;
  color: string;
  preview: (number: number) => void;
  valid: boolean;
}) {
  const [loading, setLoading] = useState<PhotoAction>();
  const [original, setOriginal] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [error, setError] = useState('');
  const picture = useRef<HTMLInputElement>(null),
    replacement = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (adding) picture.current?.click();
  }, [adding]);
  const photo = photos[index];
  const busy = !!loading;
  const stale = photo && !photo.sample ? photo : undefined;
  useEffect(() => {
    if (!stale) return;
    let live = true;
    void (async () => {
      const detector = createPortraitDetector().catch(() => undefined);
      try {
        const { sample } = await processPhoto(stale.source, stale.crop, stale.density, () => detector);
        if (live) revive(stale, sample);
      } catch {
        if (live) setError('照片分析失败，可重新裁剪后再调密度');
      } finally {
        (await detector)?.close();
      }
    })();
    return () => {
      live = false;
    };
  }, [stale, revive]);

  function choose(next: number) {
    setOriginal(false);
    setError('');
    select(next);
  }
  async function load(mode: PhotoAction, files: File[], crop?: Crop) {
    if (busy || (!files.length && !crop && mode !== 'sample')) return;
    const adding = mode === 'add' || mode === 'sample';
    const limit = adding ? 6 - photos.length : 1;
    const next = [...photos];
    let warning = files.length > limit ? '最多 6 张' : '';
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
            const item = await processPhoto(
              await readSource(file),
              fullFrame,
              mode === 'replace' ? photo.density : defaultDensity,
              getDetector
            );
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
  const feedback = error && (
    <p className={styles.error} role="alert">
      {error}
    </p>
  );
  if (cropping && photo)
    return (
      <>
        <CropView photo={photo} busy={busy} cancel={() => setCropping(false)} apply={(crop) => void load('crop', [], crop)} />
        {feedback}
      </>
    );
  const skipped = photos.flatMap((item, i) => (item.points ? [] : [i + 1]));
  return (
    <div className={styles.stack}>
      <input
        hidden
        multiple
        type="file"
        aria-label="添加照片"
        accept={imageTypes.join(',')}
        ref={picture}
        onChange={(e) => {
          void load('add', Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      <input
        hidden
        type="file"
        aria-label="替换照片"
        accept={imageTypes.join(',')}
        ref={replacement}
        onChange={(e) => {
          void load('replace', Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      {photo && (
        <div className={styles.art}>
          {original || !photo.points ? (
            <div
              className={styles.original}
              role="img"
              aria-label={'原图 ' + (index + 1)}
              style={{ backgroundImage: 'url(' + photo.preview + ')' }}
            />
          ) : (
            <OutlinePreview points={photo.points} color={color} label={'粒子预览 ' + (index + 1)} />
          )}
          {photo.points && (
            <Button
              className={styles.toggle}
              size="sm"
              aria-pressed={original}
              icon={<Icon name={original ? 'star' : 'eye'} />}
              onClick={() => setOriginal(!original)}
            >
              {original ? '粒子' : '原图'}
            </Button>
          )}
        </div>
      )}
      <div className={styles.line}>
        <div className={styles.gallery}>
          {photos.map((item, i) => (
            <Button
              key={i}
              variant="ghost"
              iconOnly
              disabled={busy}
              aria-label={'照片 ' + (i + 1)}
              aria-pressed={i === index}
              onClick={() => choose(i)}
            >
              <span className={styles.thumb} style={{ backgroundImage: 'url(' + item.preview + ')' }} />
            </Button>
          ))}
          {photos.length < 6 && (
            <Button
              aria-label="选择图片"
              title="选择图片"
              variant={photo ? 'ghost' : 'outline'}
              size={photo ? 'md' : 'lg'}
              disabled={busy}
              loading={loading === 'add'}
              icon={<Icon name={photo ? 'plus' : 'picture'} />}
              onClick={() => picture.current?.click()}
            >
              {!photo && '选照片'}
            </Button>
          )}
          {!photo && (
            <Button variant="ghost" loading={loading === 'sample'} disabled={busy} onClick={() => void load('sample', [])}>
              示例
            </Button>
          )}
        </div>
        {photo ? (
          <div className={styles.group}>
            <Button
              variant="ghost"
              title="更换照片"
              aria-label="更换照片"
              disabled={busy}
              loading={loading === 'replace'}
              icon={<Icon name="swap" />}
              onClick={() => replacement.current?.click()}
            />
            <Button
              variant="ghost"
              title="裁剪"
              aria-label="裁剪"
              disabled={busy}
              icon={<Icon name="expand" />}
              onClick={() => {
                setError('');
                setCropping(true);
              }}
            />
            <Button
              variant="ghost"
              title="移除照片"
              aria-label="移除照片"
              disabled={busy}
              icon={<Icon name="trash" />}
              onClick={() => {
                setError('');
                setOriginal(false);
                replacePhotos(
                  photos.filter((_, i) => i !== index),
                  index
                );
              }}
            />
          </div>
        ) : (
          <small>最多 6 张 · 仅本机处理</small>
        )}
      </div>
      {feedback}
      {skipped.length > 0 && <small role="status">第 {skipped.join('、')} 张未成形，将跳过。可尝试裁剪。</small>}
      {photo && (
        <Slider
          label="密度"
          value={photo.density}
          disabled={busy || !photo.sample}
          change={(density) => {
            setOriginal(false);
            const updated = { ...photo, density, points: photo.sample!(density) };
            replacePhotos(
              photos.map((p, i) => (i === index ? updated : p)),
              index
            );
          }}
        />
      )}
      <div className={styles.actions}>
        {photo && (
          <Button
            size="lg"
            data-pill=""
            aria-label="预览照片"
            icon={<Icon name="caret-right-filled" />}
            disabled={busy || !photo.points || !valid}
            onClick={() => preview(photos.slice(0, index).filter((item) => item.points).length)}
          >
            预览
          </Button>
        )}
        <Button variant="primary" data-pill="" size="lg" disabled={busy} onClick={done}>
          完成
        </Button>
      </div>
    </div>
  );
}

export const pages = {
  main: '创作',
  photos: '照片',
  sound: '声音',
  text: '文字',
  ending: '收尾',
  scene: '背景',
  card: '卡片',
  design: '卡片样式',
  details: '照片与文字',
  look: '主题与配色',
  sort: '移到第几位',
  clear: '清空图文？'
};
export type Page = keyof typeof pages;
export type Step = 'card' | 'main' | 'ending';
export const isStep = (page: Page): page is Step => page === 'card' || page === 'main' || page === 'ending';
const lengths = showLengths.map((value) => ({ value, label: value + ' 秒' }));
const symbols = ['❤️', '✨', '🎂', '🥂', '🌙', '🌹', '🦋', '🫶'];

export function Editor({
  show,
  update,
  audio,
  song,
  track,
  setSong,
  photos,
  setPhotos,
  unsaved,
  preview,
  share,
  settings,
  active,
  page,
  changePage,
  still,
  staging,
  fit,
  reply,
  trial,
  cardEditor,
  backdrop
}: Props) {
  const [index, select] = useState(0);
  const [adding, setAdding] = useState(false);
  const [shared, setShared] = useState(false);
  const [songError, setSongError] = useState('');
  const [loading, setLoading] = useState(false);
  const music = useRef<HTMLInputElement>(null);
  const latest = useRef(show);
  const root = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState(0);
  const [position, setPosition] = useState(0);
  const [words, setWords] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const [outro, setOutro] = useState<Outro>(() => ({ ending: show.ending!, sign: show.sign!, emoji: show.emoji! }));
  const outroOK = page !== 'ending' || validOutro(outro);
  const sequence = show.sequence!;
  const pictures = photos.filter((p) => p.points);
  const messages = sequence.filter((x) => typeof x === 'string');
  const hasText = messages.length > 0;
  const valid = validGreeting(show.text);
  const duration = showDuration(show);
  const textOK = !!words.trim() && validGreeting(words);
  latest.current = show;

  // Keep text in sync for old summary readers, while the ordered entries are
  // authoritative for playback, sharing and narration.
  function patch(value: Partial<Show>) {
    const next = { ...latest.current, ...value };
    next.text = next.sequence!.find((item) => typeof item === 'string') ?? '';
    update(next);
    return next;
  }
  function replacePhotos(next: Photo[], active: number) {
    const gallery = next.filter((p) => p.points);
    const seq = sequence.flatMap((v): (number | string)[] => {
      if (typeof v === 'string') return [v];
      // A crop or replacement retains its position. Removing a photo leaves
      // subsequent messages and photos in the same relative order.
      const original = pictures[v];
      const item = next.length < photos.length ? original : next[photos.indexOf(original)];
      const mapped = gallery.indexOf(item);
      return mapped < 0 ? [] : [mapped];
    });
    gallery.forEach((_, i) => {
      if (!seq.includes(i)) seq.push(i);
    });
    const picked = Math.max(0, Math.min(active, next.length - 1));
    const cue = seq.indexOf(gallery.indexOf(next[picked]));
    setSelected(Math.max(0, cue));
    setPhotos(next);
    select(picked);
    patch({ sequence: seq, outlines: gallery.map((p) => p.points) });
  }
  const revive = useCallback(
    (photo: Photo, sample: Photo['sample']) => setPhotos((list) => list.map((item) => (item === photo ? { ...item, sample } : item))),
    [setPhotos]
  );
  function choosePhoto(i: number) {
    select(i);
    const at = sequence.indexOf(pictures.indexOf(photos[i]));
    if (at >= 0) setSelected(at);
  }
  function done() {
    changePage('main');
  }
  function move(from: number, to: number) {
    const seq = sequence.slice();
    seq.splice(to, 0, seq.splice(from, 1)[0]);
    setSelected(to);
    patch({ sequence: seq });
    done();
  }
  function edit(i: number) {
    const item = sequence[i];
    if (item !== undefined) setSelected(i);
    if (typeof item === 'number') {
      setAdding(false);
      select(photos.indexOf(pictures[item]));
      changePage('photos');
    } else {
      setPosition(i);
      setWords(item ?? '');
      changePage('text');
    }
  }
  function insert(emoji: string) {
    const input = field.current!;
    const start = input.selectionStart ?? words.length;
    const end = input.selectionEnd ?? start;
    const value = words.slice(0, start) + emoji + words.slice(end);
    if (!validGreeting(value)) return;
    setWords(value);
    requestAnimationFrame(() => input.setSelectionRange(start + emoji.length, start + emoji.length));
  }
  const proposal = useMemo(() => {
    if (page === 'text' && textOK) {
      const seq = show.sequence!.slice();
      seq[position] = words.trim();
      return { ...show, sequence: seq };
    }
    return show;
  }, [show, page, textOK, words, position]);
  const cast = useMemo(() => staging(proposal), [staging, proposal]);
  const plan = useMemo(() => sequenceFor(cast), [cast]);
  const tint = mainColor(cast);
  function save(play: boolean) {
    const next = patch(proposal);
    setSelected(position);
    done();
    if (play) preview(shared, { index: position }, next);
  }
  function changeOutro(value: Outro) {
    setOutro(value);
    // Never serialize an unfinished emoji or an overlong signature.
    patch({
      ending: value.ending,
      sign: validSign(value.sign) ? value.sign.trim() : show.sign,
      emoji: validEmoji(value.emoji) ? value.emoji : show.emoji
    });
  }
  useEffect(() => {
    if (!active) return;
    if (page === 'text') field.current?.focus({ preventScroll: true });
    else if (!document.activeElement?.closest('[role=tablist]')) root.current?.focus({ preventScroll: true });
    root.current?.closest('.ui-modal-body')?.scrollTo(0, 0);
  }, [page, active]);
  useLayoutEffect(() => {
    if (!active) return;
    const panel = root.current?.closest<HTMLElement>('.ui-modal-container');
    if (!panel) return;
    // iOS shrinks the visual viewport when the keyboard opens, but the
    // fixed sky can still cover the entire layout viewport.
    const view = window.visualViewport;
    const resize = () => fit(panel.offsetHeight + Math.max(0, window.innerHeight - (view?.height ?? window.innerHeight)));
    let frame = 0;
    const syncPanel = () => {
      resize();
      // 软键盘改变可视区后，等弹窗完成布局再滚动到当前输入框。
      const focused = document.activeElement;
      if (focused?.matches('input, textarea') && panel.contains(focused)) focused.scrollIntoView({ block: 'center' });
    };
    // 预览画布也在监听尺寸变化，避免在同一轮观察回调里改变它的高度。
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(syncPanel);
    });
    observer.observe(panel);
    view?.addEventListener('resize', resize);
    resize();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      view?.removeEventListener('resize', resize);
    };
  }, [active, fit]);
  useEffect(() => {
    if (!active) return;
    const idx = page === 'ending' ? 'end' : page === 'text' ? position : selected;
    const last = plan.finale;
    const at = idx === 'end' && last ? last.at + 0.43 * (last.end - last.at) : plan.slots[Number(idx)]?.still;
    // 编辑卡片、挑选背景时燃放远景烟花作参考，不停在某一帧。
    still(proposal, ['card', 'design', 'details', 'scene'].includes(page) ? null : (at ?? 1.45));
  }, [active, page, position, selected, proposal, plan, still]);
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
      const buffer = await decodeSong(context, file);
      const beats = analyse(buffer);
      patch({ beats: beats.filter((t) => t < showDuration(latest.current)) });
      setSong(buffer, { file, beats });
      setShared(false);
      settings.setMusic(true);
      setSongError(beats.length ? '' : '节拍不明显，已使用固定节奏');
    } catch {
      setSongError('无法读取，请更换音频');
    } finally {
      setLoading(false);
    }
  }
  const colors = (
    <Colors
      value={show.color}
      change={(color) => patch({ color, match: false })}
      card={cast.cast && { set: cast.cast.set, active: !!show.match, follow: () => patch({ match: true }) }}
    />
  );
  const shareButton = <Button size="lg" disabled={!outroOK} aria-label="分享" title="分享" icon={<Icon name="share" size="lg" />} onClick={share} />;
  const previewButton = (
    <Button variant="ghost" size="lg" aria-label="预览" icon={<Icon name="play-circle" size="lg" />} onClick={() => preview(shared)}>
      预览
    </Button>
  );
  return (
    <div ref={root} className={isStep(page) ? styles.composer : styles.stack} tabIndex={-1} role="group" aria-label={page === 'main' ? '烟花编排' : pages[page]}>
      {unsaved && isStep(page) && (
        <p className={styles.error} role="alert">
          草稿没能存到本机，关闭页面后会丢失
        </p>
      )}
      {page === 'card' && (
        <>
          <div className={styles.scroll} key="card">
            {cardEditor}
          </div>
          <div className={styles.actions}>
            <Button size="lg" variant="ghost" icon={<Icon name="gift" />} onClick={() => trial(shared)}>
              试拆
            </Button>
            <Button size="lg" variant="primary" data-pill="" onClick={reply ? share : done}>
              {reply ? (
                '下一步'
              ) : (
                <>
                  下一步<span className={styles.nextStep}>· 烟火</span>
                </>
              )}
            </Button>
            {reply ? <Button aria-label="编辑烟火" icon={<Icon name="edit" />} onClick={done} /> : shareButton}
          </div>
        </>
      )}
      {page === 'main' && (
        <>
          <div className={styles.tools}>
            <Select
              aria-label="演出时长"
              className={styles.duration}
              options={lengths}
              value={show.duration ?? 60}
              onChange={(duration) => patch({ duration, beats: (track?.beats ?? []).filter((t) => t < duration) })}
            />
            <Button variant="ghost" data-ui-surface="" aria-label="背景" title={describe(show.backdrop)} onClick={() => changePage('scene')}>
              <span className={styles.backdropThumb}>
                <BackdropArt value={show.backdrop} photo={backdrop.photo} color={tint} />
              </span>
              <span className={styles.ellipsis}>{describe(show.backdrop)}</span>
            </Button>
            <Button variant="ghost" aria-label="主题与配色" title="主题与配色" icon={<Icon name="palette" size="lg" />} onClick={() => changePage('look')} />
            <Button variant="ghost" aria-label="声音" title="声音" icon={<Icon name="headphones" size="lg" />} onClick={() => changePage('sound')} />
            <Button
              variant="ghost"
              aria-label={sequence.length || photos.length ? '清空' : '用示例'}
              title={sequence.length || photos.length ? '清空' : '用示例'}
              icon={<Icon name={sequence.length || photos.length ? 'trash' : 'undo'} />}
              onClick={() => {
                if (sequence.length || photos.length) return changePage('clear');
                const words = presets.find((p) => p.theme === show.theme)!.words.slice(0, 3);
                patch({ sequence: words });
                setSelected(0);
              }}
            />
          </div>
          {!sequence.length && (
            <div className={styles.empty}>
              <Button variant="ghost" onClick={() => edit(0)}>
                添加第一段文字
              </Button>
            </div>
          )}
          {sequence.length > 0 && (
            <CueList
              sequence={sequence}
              slots={plan.slots}
              selected={selected}
              select={setSelected}
              thumbs={pictures.map((p) => p.preview)}
              edit={edit}
              move={move}
              sort={(i) => {
                setPosition(i);
                changePage('sort');
              }}
            />
          )}
          <div className={styles.additions}>
            <Button size="lg" icon={<Icon name="plus" />} aria-label="添加文字" disabled={messages.length >= 6} onClick={() => edit(sequence.length)}>
              文字 <small>{messages.length}/6</small>
            </Button>
            <Button
              size="lg"
              icon={<Icon name="plus" />}
              aria-label="照片"
              disabled={photos.length >= 6 && photos.length === pictures.length}
              onClick={() => {
                setAdding(!!photos.length && photos.length < 6);
                changePage('photos');
              }}
            >
              照片 <small>{photos.length}/6</small>
            </Button>
          </div>
          <div className={styles.actions}>
            {previewButton}
            <Button variant="primary" size="lg" data-pill="" onClick={() => changePage('ending')}>
              下一步<span className={styles.nextStep}>· 收尾</span>
            </Button>
            {shareButton}
          </div>
        </>
      )}
      {(page === 'design' || page === 'details') && cardEditor}
      {page === 'scene' && (
        <BackdropPicker draft={backdrop} color={tint} preview={() => preview(shared)} done={done} />
      )}
      {page === 'clear' && (
        <div className={styles.actions}>
          <Button variant="ghost" onClick={done}>
            取消
          </Button>
          <Button
            variant="primary"
            data-pill=""
            size="lg"
            onClick={() => {
              setPhotos([]);
              select(0);
              setSelected(0);
              patch({ sequence: [], outlines: [] });
              done();
            }}
          >
            确认清空
          </Button>
        </div>
      )}
      {page === 'sort' && (
        <div>
          {sequence.map((entry, i) => (
            <Button
              key={i}
              align="start"
              block
              variant="ghost"
              size="lg"
              aria-label={'移到第 ' + (i + 1) + ' 位'}
              aria-pressed={position === i}
              onClick={() => move(position, i)}
            >
              第 {i + 1} 位<span className={styles.ellipsis}>{label(entry)}</span>
            </Button>
          ))}
        </div>
      )}
      {page === 'text' && (
        <>
          <Input
            aria-label="想说的话"
            ref={field}
            allowClear
            maxLength={768}
            placeholder="写下祝福"
            value={words}
            size="lg"
            status={validGreeting(words) ? undefined : 'error'}
            onChange={(e) => setWords(e.target.value)}
            onPressEnter={() => {
              if (textOK) save(false);
            }}
            suffix={<small>{characters(words).length} / 24</small>}
          />
          <div className={styles.emojis}>
            {symbols.map((item) => (
              <Button variant="ghost" iconOnly key={item} onPointerDown={(e) => e.preventDefault()} onClick={() => insert(item)}>
                <span>{item}</span>
              </Button>
            ))}
          </div>
          {!validGreeting(words) && (
            <p className={styles.error} role="alert">
              祝福最多 24 个字或表情
            </p>
          )}
          <div className={styles.actions}>
            {position < sequence.length && (
              <Button
                variant="ghost"
                aria-label="删除文字"
                icon={<Icon name="trash" />}
                onClick={() => {
                  patch({ sequence: sequence.filter((_, i) => i !== position) });
                  setSelected(Math.max(0, Math.min(position, sequence.length - 2)));
                  done();
                }}
              />
            )}
            <Button
              size="lg"
              disabled={!textOK}
              aria-label="播放祝福片段"
              icon={<Icon name="caret-right-filled" />}
              onClick={() => save(true)}
            >
              试看
            </Button>
            <Button size="lg" data-pill="" variant="primary" disabled={!textOK} onClick={() => save(false)}>
              完成
            </Button>
          </div>
        </>
      )}
      {page === 'look' && (
        <>
          <Tabs
            data-mode="dark"
            aria-label="烟花主题"
            size="lg"
            block
            items={themes}
            activeKey={show.theme}
            onChange={(theme) => {
              const next = presets.find((p) => p.theme === theme)!;
              const previous = presets.find((p) => p.theme === show.theme)!;
              patch({
                theme: next.theme,
                sequence: sequence.map((x) => {
                  if (typeof x === 'number') return x;
                  const i = previous.words.findIndex((word) => word === x);
                  return i < 0 ? x : next.words[i];
                }),
                color: show.color === previous.color ? next.color : show.color,
                backdrop: backdrop.follow(next.theme)
              });
            }}
          />
          <div className={styles.option}>
            配色
            {colors}
          </div>
          <div className={styles.option}>
            亮度
            <Tabs
              className={styles.end}
              data-mode="dark"
              aria-label="烟花亮度"
              items={lights}
              activeKey={show.light ?? 'bright'}
              onChange={(light) => {
                patch({ light: light as Show['light'] });
                settings.follow();
              }}
            />
          </div>
          <div className={styles.actions}>
            <Button variant="primary" data-pill="" size="lg" onClick={done}>
              完成
            </Button>
          </div>
        </>
      )}
      {page === 'ending' && (
        <>
          <div className={styles.scroll}>
            <div className={styles.stack}>
              <EndingPicker value={outro} change={changeOutro} color={tint} />
              <div className={styles.option}>
                烟火颜色
                {colors}
              </div>
            </div>
          </div>
          <div className={styles.actions}>
            {outro.ending !== 'none' && (
              <Button variant="ghost" size="lg" disabled={!outroOK} aria-label="试看收尾" icon={<Icon name="play-circle" />} onClick={() => preview(shared, 'end')}>
                试看
              </Button>
            )}
            <Button variant="primary" size="lg" data-pill="" disabled={!outroOK} onClick={() => trial(shared)}>
              完整预览
            </Button>
            {shareButton}
          </div>
        </>
      )}
      {page === 'photos' && (
        <PhotoSettings
          adding={adding}
          photos={photos}
          index={index}
          select={choosePhoto}
          replacePhotos={replacePhotos}
          revive={revive}
          done={done}
          color={tint}
          preview={(number) => preview(shared, number)}
          valid={valid}
        />
      )}
      {page === 'sound' && (
        <>
          <div>
            <div className={styles.option}>
              烟花音效
              <Button
                className={styles.end}
                variant="ghost"
                aria-label="试听升空声"
                title="试听升空声"
                icon={<Icon name="play-circle" size="lg" />}
                onClick={() => audio.auditionLift()}
              />
              <Switch aria-label="烟花音效" checked={settings.fx} onChange={settings.setFx} />
            </div>
            <div className={styles.option}>
              背景音乐
              <div className={styles.summary}>
                <Button
                  variant="ghost"
                  disabled={loading}
                  loading={loading}
                  onClick={() => music.current?.click()}
                  aria-label="选择音乐"
                >
                  选曲
                </Button>
                {song && (
                  <Button
                    variant="ghost"
                    disabled={loading}
                    icon={<Icon name="undo" />}
                    aria-label="恢复内置音乐"
                    title="恢复内置音乐"
                    onClick={() => {
                      setSong();
                      setShared(false);
                      patch({ beats: [] });
                      setSongError('');
                    }}
                  />
                )}
              </div>
              <input
                hidden
                type="file"
                ref={music}
                accept="audio/*"
                aria-label="本机音乐"
                onChange={(e) => {
                  void loadSong(e.currentTarget.files?.[0]);
                  e.currentTarget.value = '';
                }}
              />
              <Switch aria-label="背景音乐" checked={settings.music} disabled={loading} onChange={settings.setMusic} />
            </div>
            {song && (
              <div className={styles.listen}>
                {!!show.beats.length && (
                  <div className={styles.beats} aria-label="主要节拍">
                    {show.beats.map((t) => (
                      <i key={t} style={{ left: (t / duration) * 100 + '%' }} />
                    ))}
                  </div>
                )}
                <Tabs
                  data-mode="dark"
                  block
                  aria-label="试听版本"
                  items={versions}
                  activeKey={shared ? 'shared' : 'local'}
                  onChange={(key) => setShared(key === 'shared')}
                />
              </div>
            )}
            {songError && (
              <p role="alert" className={styles.error}>
                {songError}
              </p>
            )}
            <div className={styles.option}>
              祝福旁白
              <Button
                className={styles.end}
                variant="ghost"
                aria-label="试听旁白"
                title="试听旁白"
                disabled={!hasText || !show.voice || !valid || loading}
                icon={<Icon name="play-circle" size="lg" />}
                onClick={() => preview(shared, 'text')}
              />
              <Switch
                aria-label="祝福旁白"
                checked={!!show.voice && hasText}
                disabled={!hasText}
                onChange={(voice) => patch({ voice })}
              />
            </div>
            <div className={styles.option}>
              减少闪烁
              <Switch className={styles.end} aria-label="减少闪烁" checked={settings.soft} onChange={settings.setSoft} />
            </div>
          </div>
          <div className={styles.actions}>
            {song && (
              <Button
                data-pill=""
                size="lg"
                disabled={loading || !valid || !settings.music}
                icon={<Icon name="caret-right-filled" />}
                onClick={() => preview(shared)}
              >
                试听
              </Button>
            )}
            <Button variant="primary" data-pill="" size="lg" disabled={loading} onClick={done}>
              完成
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
