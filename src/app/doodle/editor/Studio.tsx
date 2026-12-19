'use client';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import dynamic from 'next/dynamic';
import { TopBarBack } from '@/components/topbar';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { ProfileShortcut } from '@/app/profile/components/ProfileShortcut';
import { Popover } from '@/components/ui/popover';
import { canvasToBlob } from '../poster';
import { position, useBrush } from './useBrush';
import { inspiration } from './inspiration';
import { Modal } from '@/components/ui/modal';
import { Art, Mark, type Tool } from './art';
import Panel from './Panel';
import {
  clean,
  demo,
  sample,
  composite,
  getFrame,
  frameThumbnails,
  loadImage,
  photoCanvas,
  stickerSrc,
  surface,
  templates,
  thumbnails,
  type Edit,
  type Point
} from './image';
import s from './studio.module.css';

const Camera = dynamic(() => import('./Camera'));
const PortraitLab = dynamic(() => import('./PortraitLab'));
const Share = dynamic(() => import('./Share'));
const CardSettings = dynamic(() => import('./CardSettings'));
const initial = { list: [clean, demo], cursor: 1 };
function useEdits() {
  const [history, change] = useState(initial);
  const { list, cursor } = history;
  const group = useRef<string | undefined>(undefined);
  const finish = () => {
    group.current = undefined;
  };
  const step = useCallback((n: number) => {
    group.current = undefined;
    change(({ list, cursor }) => ({ list, cursor: Math.min(list.length - 1, Math.max(0, cursor + n)) }));
  }, []);
  function update(patch: Partial<Edit>, id?: string) {
    if (Object.keys(patch).every((k) => patch[k as keyof Edit] === list[cursor][k as keyof Edit])) return;
    const merge = !!id && id === group.current;
    group.current = id;
    change(({ list, cursor }) => {
      const next = { ...list[cursor], ...patch };
      const items = [...list.slice(0, cursor + (merge && cursor ? 0 : 1)), next].slice(-51);
      // Don't keep dozens of decoded full-size face composites in mobile memory.
      if ('portrait' in patch) {
        const portraits = new Set<HTMLImageElement>();
        for (let i = items.length - 1; i >= 0; i--) {
          const photo = items[i].portrait;
          if (photo) portraits.add(photo);
          if (portraits.size > 3) {
            items.splice(0, i + 1);
            break;
          }
        }
      }
      return { list: items, cursor: items.length - 1 };
    });
  }
  function restart(isSample: boolean) {
    finish();
    change(isSample ? initial : { list: [clean], cursor: 0 });
  }
  return { edit: list[cursor], update, step, finish, restart, canUndo: cursor > 0, canRedo: cursor < list.length - 1 };
}

type Export = { edit: Edit; url: string; file: File; width: number; height: number };
type Move = { pointer: number; start: Point; origin: Point; layer: 'text' | 'sticker' | 'crop' };
const descriptions: Partial<Record<Tool, string>> = {
  涂鸦: '在照片上画一画',
  裁剪: '双指缩放，拖动调整构图',
  贴纸: '拖动贴纸调整位置',
  文字: '拖动文字调整位置'
};
const limit = (n: number) => Math.min(0.96, Math.max(0.04, n));

export default function Studio() {
  const { edit, update, step, finish, restart, canUndo, canRedo } = useEdits();
  const [tool, select] = useState<Tool>('风格');
  const [dialog, open] = useState<'load' | 'save' | 'camera' | 'portrait' | 'card' | null>(null);
  const [image, setImage] = useState<HTMLImageElement>();
  const source = edit.portrait || image;
  const [publishing, setPublishing] = useState(false);
  const [frames, setFrames] = useState<string[]>([]);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [posters, setPosters] = useState<string[]>([]);
  const [comparing, compare] = useState(false);
  const [large, expand] = useState(false);
  const [busy, loading] = useState(false);
  const [result, setResult] = useState<Export>();
  const [notice, notify] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const base = useRef<{ key: string; image: HTMLImageElement; canvas: HTMLCanvasElement } | null>(null);
  const album = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const drag = useRef<Move | null>(null);
  const fingers = useRef(new Map<number, Point>());
  const pinch = useRef<{ distance: number; center: Point; initial: Edit['crop'] } | null>(null);
  const root = useRef<HTMLElement>(null);
  const stamp = useRef(new Map<string, HTMLImageElement>());
  const compareAt = useRef(0);
  const autoRelease = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(autoRelease.current), []);
  const closeLarge = useRef<HTMLButtonElement>(null);
  const expandButton = useRef<HTMLButtonElement>(null);
  const { style, intensity, adjustments, beauty, crop, sticker, text } = edit;
  const drawing = tool === '涂鸦' && !large && !comparing;
  const brush = useBrush(drawing, edit.strokes, (strokes) => update({ strokes }));
  const movable = tool === '裁剪' || (tool === '贴纸' && !!sticker.id) || (tool === '文字' && !!text.value);
  const editingLayer = (movable || drawing) && !large && edit.poster >= 0;
  const frameRatio = source ? getFrame(source, crop).ratio : 3 / 4;
  const showPoster = edit.poster >= 0 && !editingLayer;
  const ratio = comparing && image ? image.width / image.height : showPoster ? 3 / 4 : frameRatio;
  const [interactive, interact] = useState(false);
  const overlay = useCallback(async (id: string) => {
    if (!id) return;
    if (!stamp.current.has(id)) stamp.current.set(id, await loadImage(stickerSrc(id)));
    return stamp.current.get(id);
  }, []);
  useEffect(() => {
    let active = true;
    loadImage(sample)
      .then((img) => {
        if (active) setImage((previous) => previous || img);
      })
      .catch(() => notify('样片加载失败，请选择照片'));
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!source) return;
    const id = requestAnimationFrame(() => {
      setThumbs(thumbnails(source));
      setPosters([]);
      setFrames([]);
    });
    return () => cancelAnimationFrame(id);
  }, [source]);
  useEffect(() => {
    if (tool !== '贴纸' || !source || frames.length) return;
    const id = requestAnimationFrame(() => setFrames(frameThumbnails(source)));
    return () => cancelAnimationFrame(id);
  }, [tool, source, frames.length]);
  useEffect(() => {
    if (tool !== '海报' || !source || posters.length) return;
    const id = requestAnimationFrame(() => setPosters(templates(photoCanvas(source, clean, 480))));
    return () => cancelAnimationFrame(id);
  }, [tool, source, posters.length]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(''), 2100);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result.url);
    },
    [result]
  );
  useEffect(() => {
    const current = comparing ? image : source;
    if (!current) return;
    let valid = true;
    const id = requestAnimationFrame(async () => {
      try {
        const asset = await overlay(comparing ? '' : sticker.id);
        if (!valid || !canvas.current) return;
        const settings = comparing ? clean : { style, intensity, adjustments, beauty, crop };
        const edge = interactive ? 540 : large ? 1440 : 960;
        const key = JSON.stringify([settings, edge]);
        if (base.current?.key !== key || base.current.image !== current) {
          base.current = { key, image: current, canvas: photoCanvas(current, settings, edge) };
        }
        composite(canvas.current, base.current.canvas, comparing ? clean : drawing ? { ...edit, strokes: [] } : edit, asset, !editingLayer);
      } catch {
        if (valid) notify('预览失败，请换一张照片或撤销操作');
      }
    });
    return () => {
      valid = false;
      cancelAnimationFrame(id);
    };
  }, [
    style,
    intensity,
    adjustments,
    beauty,
    crop,
    image,
    source,
    drawing,
    sticker.id,
    edit,
    overlay,
    comparing,
    large,
    editingLayer,
    interactive
  ]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (dialog || e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') {
        compare(false);
        expand(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        step(e.shiftKey ? 1 : -1);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [dialog, step]);
  useEffect(() => {
    if (!large) return;
    closeLarge.current?.focus();
    const opener = expandButton.current;
    return () => opener?.focus();
  }, [large]);
  useEffect(() => {
    // Safari moves the visual viewport above the soft keyboard.
    const viewport = window.visualViewport;
    if (!viewport) return;
    function syncHeight() {
      const node = root.current;
      if (!node || !viewport) return;
      const editing = document.activeElement instanceof HTMLInputElement && document.activeElement.type === 'text';
      const reduced = editing && window.innerHeight - viewport.height > 120;
      if (reduced) {
        node.style.height = `calc(${viewport.height}px - var(--app-safe-top) - var(--app-safe-bottom))`;
        node.style.transform = `translateY(${viewport.offsetTop}px)`;
      } else {
        node.style.removeProperty('height');
        node.style.removeProperty('transform');
      }
    }
    viewport.addEventListener('resize', syncHeight);
    viewport.addEventListener('scroll', syncHeight);
    return () => {
      viewport.removeEventListener('resize', syncHeight);
      viewport.removeEventListener('scroll', syncHeight);
    };
  }, []);
  function span(canvas: HTMLCanvasElement) {
    const [a, b] = Array.from(fingers.current.values());
    return {
      distance: Math.max(1, Math.hypot((a.x - b.x) * canvas.clientWidth, (a.y - b.y) * canvas.clientHeight)),
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    };
  }
  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (comparing || large || !movable || (!e.isPrimary && tool !== '裁剪') || fingers.current.size >= 2) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, position(e));
    if (fingers.current.size === 2) {
      pinch.current = { ...span(e.currentTarget), initial: crop };
      return;
    }
    const layer = tool === '裁剪' ? 'crop' : tool === '文字' ? 'text' : 'sticker';
    drag.current = { pointer: e.pointerId, layer, start: position(e), origin: edit[layer] };
    if (layer === 'crop') interact(true);
  }
  function move(dx: number, dy: number, origin: Point, layer: Move['layer']) {
    if (!source) return;
    const x = origin.x + dx,
      y = origin.y + dy;
    if (layer === 'crop') {
      const f = getFrame(source, { ...crop, x, y });
      update({ crop: { ...crop, x: f.x, y: f.y } }, 'move');
    } else update({ [layer]: { ...edit[layer], x: limit(x), y: limit(y) } }, 'move');
  }
  function onMove(e: PointerEvent<HTMLCanvasElement>) {
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, position(e));
    if (pinch.current && source) {
      const { initial, distance, center } = pinch.current;
      const next = span(e.currentTarget);
      const zoom = Math.min(300, Math.max(100, Math.round((initial.zoom * next.distance) / distance)));
      const scale = zoom / initial.zoom;
      const x = next.center.x - 0.5 + (initial.x + 0.5 - center.x) * scale;
      const y = next.center.y - 0.5 + (initial.y + 0.5 - center.y) * scale;
      const frame = getFrame(source, { ...initial, zoom, x, y });
      update({ crop: { ...initial, x: frame.x, y: frame.y, zoom } }, 'move');
      return;
    }
    const gesture = drag.current;
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const { x, y } = position(e);
    move(x - gesture.start.x, y - gesture.start.y, gesture.origin, gesture.layer);
  }
  function end(e: PointerEvent<HTMLCanvasElement>) {
    fingers.current.delete(e.pointerId);
    pinch.current = null;
    if (fingers.current.size) {
      const [[pointer, start]] = Array.from(fingers.current);
      drag.current = { pointer, start, origin: crop, layer: 'crop' };
      return;
    }
    drag.current = null;
    finish();
    interact(false);
  }
  async function replace(file?: File) {
    if (busy) return;
    open(null);
    loading(true);
    const src = file ? URL.createObjectURL(file) : sample;
    try {
      const img = await loadImage(src);
      if (file && !file.size) throw new Error();
      setImage(img);
      setResult(undefined);
      setPosters([]);
      restart(!file);
      select('风格');
      compare(false);
    } catch {
      notify('无法读取图片，请换一张 JPG 或 PNG 照片');
    } finally {
      loading(false);
      if (file) URL.revokeObjectURL(src);
    }
  }
  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void replace(file);
  }
  async function render(work: Edit, qr?: CanvasImageSource) {
    const input = work.portrait || image!;
    const output = surface(1, 1);
    const edge = work.poster >= 0 ? 1440 : Math.min(2048, Math.max(input.width, input.height));
    const photo = photoCanvas(input, work, edge);
    composite(output, photo, work, await overlay(work.sticker.id), true, qr);
    const blob = await canvasToBlob(output, 0.95);
    return { blob, width: output.width, height: output.height };
  }
  async function save() {
    if (!image || busy) return;
    compare(false);
    loading(true);
    try {
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      const { blob, width, height } = await render(edit);
      const file = new File([blob], '画镜-' + Date.now() + '.jpg', { type: blob.type });
      setResult({ file, edit, url: URL.createObjectURL(blob), width, height });
      open('save');
    } catch {
      notify('图片生成失败，请缩小原图后重试');
    } finally {
      loading(false);
    }
  }
  async function share() {
    if (!result) return;
    try {
      await navigator.share({ files: [result.file] });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') notify('无法分享，请长按图片保存');
    }
  }
  function randomize() {
    update(inspiration(edit));
    select('风格');
    compare(false);
  }
  function reset() {
    update(
      {
        风格: { style: clean.style, intensity: 100 },
        美颜: { beauty: clean.beauty, portrait: undefined, portraitSettings: undefined },
        调节: { adjustments: clean.adjustments },
        文字: { text: clean.text },
        贴纸: { sticker: clean.sticker, doodle: null },
        涂鸦: { strokes: [] },
        裁剪: { crop: clean.crop },
        海报: { poster: -1, theme: 0, title: clean.title, card: undefined }
      }[tool]
    );
    compare(false);
  }
  return (
    <main ref={root} className={s.studio} data-large={large}>
      <input ref={album} hidden type="file" accept="image/*" onChange={pick} />
      <input ref={camera} hidden type="file" capture="user" accept="image/*" onChange={pick} />
      <header className={s.header}>
        <div className={s.brand}>
          <TopBarBack />
          <h1>
            <Mark />
            画镜
          </h1>
          <Popover
            trigger="click"
            placement="bottomLeft"
            fitViewport
            content={
              <div className={s.chips}>
                <ProfileShortcut returnTo="/doodle" />
                <ThemeToggle />
                <Button
                  variant="ghost"
                  onClick={() => {
                    update({ ...clean, card: undefined, portrait: undefined, portraitSettings: undefined });
                    compare(false);
                  }}
                >
                  还原原图
                </Button>
              </div>
            }
          >
            <Button variant="ghost" icon={<Icon name="down" size={14} />} aria-label="画镜菜单" />
          </Popover>
        </div>
        <div className={s.actions}>
          <Button variant="ghost" icon={<Art name="album" size={20} />} disabled={busy} onClick={() => open('load')}>
            换图
          </Button>
          <Button variant="primary" data-pill="" icon={<Art name="save" size={18} />} disabled={!image} loading={busy} onClick={save}>
            保存
          </Button>
        </div>
      </header>
      <div className={s.workspace}>
        <section className={s.stage} aria-label="照片预览">
          <div className={s.view}>
            <div className={s.frame} style={{ aspectRatio: ratio, width: 'min(100cqw, ' + ratio * 100 + 'cqh)' }}>
              <canvas
                ref={canvas}
                data-draw={drawing}
                aria-label="画镜照片预览"
                data-movable={movable && !large}
                tabIndex={movable && !large ? 0 : undefined}
                onKeyDown={(e) => {
                  if (!e.key.startsWith('Arrow')) return;
                  e.preventDefault();
                  const layer = tool === '裁剪' ? 'crop' : tool === '文字' ? 'text' : 'sticker';
                  move(
                    e.key === 'ArrowLeft' ? -0.01 : e.key === 'ArrowRight' ? 0.01 : 0,
                    e.key === 'ArrowUp' ? -0.01 : e.key === 'ArrowDown' ? 0.01 : 0,
                    edit[layer],
                    layer
                  );
                }}
                onKeyUp={finish}
                onPointerDown={drawing ? brush.start : begin}
                onPointerMove={drawing ? brush.move : onMove}
                onLostPointerCapture={drawing ? brush.end : end}
              />
              {drawing && (
                <canvas
                  aria-hidden
                  className={s.ink}
                  ref={brush.layer}
                  width={Math.max(1, Math.round(960 * Math.min(1, frameRatio)))}
                  height={Math.max(1, Math.round(960 * Math.min(1, 1 / frameRatio)))}
                />
              )}
              {editingLayer && !comparing && (
                <div className={s.back}>
                  <Button size="sm" onClick={() => select('海报')}>
                    查看海报
                  </Button>
                </div>
              )}
              {!image && (
                <span className={s.wait}>
                  <Icon name="loading" size={32} />
                </span>
              )}
              {tool === '裁剪' && !large && !comparing && <span className={s.grid} />}
              {((movable && !large) || comparing || (drawing && !edit.strokes.length)) && (
                <span key={comparing ? '原图' : tool} className={s.hint} data-tip={!comparing}>
                  {comparing ? '原图' : descriptions[tool]}
                </span>
              )}
            </div>
          </div>
          <div className={s.bar}>
            <div>
              <Button
                size="lg"
                variant="ghost"
                icon={<Art name="undo" size={21} />}
                aria-label="撤销"
                title="撤销"
                disabled={!canUndo}
                onClick={() => {
                  compare(false);
                  step(-1);
                }}
              />
              <Button
                size="lg"
                variant="ghost"
                icon={<Art name="redo" size={21} />}
                aria-label="重做"
                title="重做"
                disabled={!canRedo}
                onClick={() => {
                  compare(false);
                  step(1);
                }}
              />
            </div>
            <Button data-ui-surface="" variant="ghost" onClick={randomize}>
              <span className={s.lucky}>
                <Art name="dice" size={19} />
                随机灵感
              </span>
            </Button>
            <div>
              <Button
                size="lg"
                variant="ghost"
                icon={<Art name="compare" size={22} />}
                aria-label="对比原图"
                title="按住对比原图"
                aria-pressed={comparing}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  clearTimeout(autoRelease.current);
                  compareAt.current = performance.now();
                  compare(true);
                }}
                onLostPointerCapture={() => {
                  if (performance.now() - compareAt.current >= 220) compare(false);
                  else autoRelease.current = setTimeout(() => compare(false), 1200);
                }}
                onClick={(e) => {
                  if (!e.detail) compare(!comparing);
                }}
                onBlur={() => compare(false)}
              />
              <Button
                size="lg"
                variant="ghost"
                ref={expandButton}
                icon={<Art name="expand" size={21} />}
                aria-label="全屏预览"
                title="全屏预览"
                onClick={() => expand(true)}
              />
            </div>
          </div>
          {large && (
            <div className={s.close}>
              <Button ref={closeLarge} aria-label="退出全屏" icon={<Icon name="fullscreen-exit" size={22} />} onClick={() => expand(false)} />
            </div>
          )}
        </section>
        <div
          className={s.dock}
          onPointerDown={(e) => {
            compare(false);
            if (e.target instanceof HTMLInputElement && e.target.type === 'range') interact(true);
          }}
          onPointerUp={() => interact(false)}
          onPointerCancel={() => interact(false)}
        >
          <Panel
            {...{
              edit,
              update,
              finish,
              tool,
              select,
              thumbs,
              posters,
              reset,
              frames,
              pen: brush.pen,
              setPen: brush.setPen,
              onPortrait: () => image && open('portrait'),
              onCard: () => open('card')
            }}
          />
        </div>
      </div>
      {notice && (
        <div role="status" className={s.toast}>
          {notice}
        </div>
      )}
      <Modal open={dialog === 'load'} centered width={394} title="更换照片" footer={null} onCancel={() => open(null)}>
        <div className={s.sheet}>
          <Button size="lg" variant="primary" icon={<Art name="album" size={20} />} onClick={() => album.current?.click()}>
            从相册选择
          </Button>
          <Button size="lg" icon={<Icon name="camera" size={20} />} onClick={() => open('camera')}>
            拍一张
          </Button>
          <Button variant="ghost" onClick={() => replace()}>
            使用示例照片
          </Button>
          <p>换图会清空当前编辑。编辑和下载均在本机完成。</p>
        </div>
      </Modal>
      {dialog === 'camera' && (
        <Camera
          onCapture={replace}
          onClose={() => open(null)}
          onAlbum={() => {
            open(null);
            album.current?.click();
          }}
          onNative={() => {
            open(null);
            camera.current?.click();
          }}
        />
      )}
      {image && dialog === 'portrait' && (
        <PortraitLab
          image={image}
          initial={edit.portraitSettings}
          onClose={() => open(null)}
          onApply={(result, portraitSettings) => {
            update({ portrait: result === image ? undefined : result, portraitSettings });
            open(null);
          }}
        />
      )}
      {dialog === 'card' && (
        <CardSettings
          edit={edit}
          close={() => open(null)}
          apply={(patch) => {
            update(patch);
            open(null);
          }}
        />
      )}
      <Modal
        open={dialog === 'save'}
        centered
        width={410}
        title="保存作品"
        footer={null}
        closable={!publishing}
        onCancel={() => !publishing && open(null)}
      >
        {result && (
          <div className={s.sheet}>
            {/* Native image enables long-press saving in mobile browsers. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={result.url} alt="画镜导出作品" data-selectable="" />
            <p>
              JPG · {result.width} × {result.height}　也可长按图片保存
            </p>
            <Button
              size="lg"
              variant="primary"
              icon={<Art name="save" size={18} />}
              onClick={() => {
                const a = document.createElement('a');
                a.href = result.url;
                a.download = result.file.name;
                document.body.append(a);
                a.click();
                a.remove();
              }}
            >
              下载图片
            </Button>
            {navigator.canShare?.({ files: [result.file] }) && (
              <Button icon={<Icon name="share" />} onClick={share}>
                系统分享
              </Button>
            )}
            {image && (
              <Share
                image={image}
                file={result.file}
                edit={result.edit}
                renderQR={async (qr) => (await render(result.edit, qr)).blob}
                onPublishingChange={setPublishing}
              />
            )}
          </div>
        )}
      </Modal>
    </main>
  );
}
