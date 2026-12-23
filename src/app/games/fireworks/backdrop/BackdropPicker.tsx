import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Tabs } from '@/components/ui/tabs';
import { bases, photoLimits, places, tones } from '@/lib/fireworksBackdrop';
import { Slider } from '../Slider';
import editor from '../Editor.module.css';
import { loadBackdrop } from '.';
import { baseNames, defaultTones, sceneNames, toneNames, type Backdrop, type BaseKey, type PlaceKey, type ToneKey } from './choice';
import type { BackdropPhoto } from './photo';
import type { BackdropDraft } from './useBackdrop';
import styles from './BackdropPicker.module.css';

const thumb = { width: 234, height: 300, scale: 0.8 };
// 缩略图逐张绘制，打开面板时不会一次卡住。
let queue: Promise<unknown> = Promise.resolve();

export function BackdropArt({ value, photo, color }: { value?: Backdrop; photo?: BackdropPhoto; color: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(value);
  useEffect(() => {
    let live = true;
    const paint = async () => {
      const painter = await loadBackdrop(key ? JSON.parse(key) : undefined, photo);
      await new Promise(requestAnimationFrame);
      const c = canvas.current?.getContext('2d');
      if (!live || !c) return;
      const { width, height, scale } = thumb;
      const mood = { clock: 6.5, color, detail: 2 };
      const view = painter(width, height, scale);
      c.save();
      c.scale(scale, scale);
      view.back(c, 0, 0, mood);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
      view.front?.(c, 0, 0, mood);
      c.restore();
    };
    queue = queue.then(() => (live ? paint() : undefined)).catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key, photo, color]);
  return <canvas ref={canvas} width={thumb.width * thumb.scale} height={thumb.height * thumb.scale} aria-hidden="true" />;
}

// 天色小样取自各自的天空，属于插画内容。
const samples: Record<ToneKey, string> = {
  dusk: 'linear-gradient(#1f254e, #bb7387)',
  night: 'linear-gradient(#050a1e, #2f5688)',
  aurora: 'linear-gradient(#062a35, #4fd6a4)',
  candy: 'linear-gradient(#3a1766, #ff8fb4)'
};
const toneItems = tones.map((key) => ({
  key,
  label: (
    <span className={styles.tone}>
      <i style={{ background: samples[key] }} />
      {toneNames[key]}
    </span>
  )
}));
const baseItems = bases.map((key) => ({ key, label: baseNames[key] }));

export function BackdropPicker({
  draft,
  color,
  preview,
  done
}: {
  draft: BackdropDraft;
  color: string;
  preview: () => void;
  done: () => void;
}) {
  const { value, photo } = draft;
  const scene = value?.scene ?? 'lake';
  const framing = value?.scene === 'photo' ? value.photo : undefined;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const list = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const host = list.current!;
    const item = host.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (item) host.scrollLeft = item.offsetLeft - (host.clientWidth - item.offsetWidth) / 2;
    // 桌面面板较高时，照片设置可能落在底部按钮后面。
    const body = host.closest('.ui-modal-body');
    const hidden = body && controls.current!.getBoundingClientRect().bottom + 72 - body.getBoundingClientRect().bottom;
    if (hidden && hidden > 0) body.scrollTop += hidden;
  }, [scene]);
  async function load(file?: File) {
    if (!file || loading) return;
    setLoading(true);
    setError('');
    try {
      await draft.load(file);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const tile = (key: PlaceKey | 'photo', art: ReactNode, choose: () => void) => (
    <Button key={key} variant="ghost" data-ui-surface="" aria-pressed={scene === key} disabled={loading} onClick={choose}>
      <span className={styles.tile}>
        <span className={styles.art}>{art}</span>
        {sceneNames[key]}
      </span>
    </Button>
  );
  const problem = error || draft.error;
  return (
    <>
      <div ref={list} className={styles.tiles} role="group" aria-label="场景">
        {places.map((key) =>
          tile(key, <BackdropArt value={{ scene: key, tone: draft.tones[key] }} color={color} />, () => {
            setError('');
            draft.choose(key);
          })
        )}
        {tile(
          'photo',
          photo ? (
            <BackdropArt value={{ scene: 'photo', photo: draft.framing }} photo={photo} color={color} />
          ) : (
            <Icon name={loading ? 'loading' : 'picture'} size="lg" />
          ),
          () => (photo ? draft.choose('photo') : picture.current?.click())
        )}
      </div>
      <input
        hidden
        ref={picture}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="选择背景照片"
        onChange={(e) => {
          void load(e.currentTarget.files?.[0]);
          e.currentTarget.value = '';
        }}
      />
      <div ref={controls} className={styles.controls}>
        {framing ? (
          <>
            <small
              tabIndex={0}
              role="group"
              aria-label="照片取景，用方向键移动"
              className={styles.hint}
              onKeyDown={(e) => {
                const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
                if (!step) return;
                e.preventDefault();
                draft.drag(step[0], step[1]);
              }}
            >
              拖动画面取景。照片会随链接上传，持有链接的人和管理员可以看到。
            </small>
            <div>
              <Slider label="亮度" value={Math.round(framing.light * 100)} change={(v) => draft.adjust({ light: v / 100 })} />
              <Slider
                label="放大"
                zoom
                max={photoLimits.zoom * 100}
                value={Math.round(framing.zoom * 100)}
                change={(v) => draft.adjust({ zoom: v / 100 })}
              />
            </div>
            <Tabs
              data-mode="dark"
              size="lg"
              block
              aria-label="底部轮廓"
              items={baseItems}
              activeKey={framing.base}
              onChange={(key) => draft.adjust({ base: key as BaseKey })}
            />
          </>
        ) : (
          <Tabs
            data-mode="dark"
            size="lg"
            block
            aria-label="天色"
            items={toneItems}
            activeKey={value && value.scene !== 'photo' ? value.tone : defaultTones.lake}
            onChange={(key) => draft.choose(scene, key as ToneKey)}
          />
        )}
      </div>
      {problem && (
        <p className={editor.error} role="alert">
          {problem}
        </p>
      )}
      <div className={editor.actions}>
        {framing && (
          <Button size="lg" loading={loading} onClick={() => picture.current?.click()}>
            换一张
          </Button>
        )}
        <Button size="lg" icon={<Icon name="caret-right-filled" />} disabled={loading} onClick={preview}>
          试看
        </Button>
        <Button variant="primary" data-pill="" size="lg" disabled={loading} onClick={done}>
          完成
        </Button>
      </div>
    </>
  );
}
