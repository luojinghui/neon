'use client';

import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { Tabs } from '@/components/ui/tabs';
import { analyzePortrait, type PortraitAnalysis } from '../portrait/analyze';
import { BACKGROUNDS, DEFAULT_PORTRAIT, FACE_EFFECTS, STICKERS, STICKER_COLORS, type PortraitSettings } from '../portrait/settings';
import { loadImage } from './loadImage';
import { surface } from './image';
import s from './portraitLab.module.css';

type Props = {
  image: HTMLImageElement;
  onClose: () => void;
  initial?: PortraitSettings;
  onApply: (image: HTMLImageElement, settings?: PortraitSettings) => void;
};
const plain: PortraitSettings = { ...DEFAULT_PORTRAIT, whitening: 0, smoothing: 0, cartoon: 0, sticker: 'none' };
// Artwork swatches mirror the three shader backdrops in portrait/renderer.ts.
const sky = {
  peach: 'linear-gradient(#ffc4c9, #fff2cf)',
  cosmos:
    'radial-gradient(circle at 35% 35%, #fff 1px, transparent 1.5px), radial-gradient(circle at 68% 60%, #fff 1px, transparent 1.5px), linear-gradient(#1e1a40, #61428f)',
  mint: 'linear-gradient(#87dbbf, #d9f7db)'
};
const positions = {
  stickerScale: { title: '大小', min: 60, max: 150, factor: 100 },
  stickerY: { title: '高度', min: -60, max: 60, factor: 100 },
  stickerRotation: { title: '旋转', min: -45, max: 45, factor: 1 }
};
type Position = keyof typeof positions;
const pick = <T,>(options: readonly T[]) => options[Math.floor(Math.random() * options.length)];

function Range({
  name,
  value,
  min = 0,
  max = 100,
  change,
  disabled
}: {
  name: string;
  value: number;
  min?: number;
  max?: number;
  change: (value: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className={s.range}>
      <span>{name}</span>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => change(event.currentTarget.valueAsNumber)}
      />
      <output>{value}</output>
    </label>
  );
}

export default function PortraitLab({ image, initial, onClose, onApply }: Props) {
  const [holder, setHolder] = useState<HTMLDivElement | null>(null);
  const [analysis, setAnalysis] = useState<PortraitAnalysis & { accessories: boolean }>();
  const [progress, setProgress] = useState({ value: 0, label: '正在准备照片' });
  const [error, setError] = useState('');
  const [attempt, retry] = useState(0);
  const [settings, setSettings] = useState(plain);
  const [tab, setTab] = useState('hair');
  const [position, setPosition] = useState<Position>('stickerScale');
  const id = useId();
  const patch = (changes: Partial<PortraitSettings>) => setSettings((current) => ({ ...current, ...changes }));
  const ready = !!analysis?.renderer && !error;
  const accessories = !!analysis?.accessories;
  const segmented = !!analysis?.segmented;

  useEffect(() => {
    if (!holder) return;
    let cancelled = false;
    let renderer: PortraitAnalysis['renderer'] = null;
    // Keep the original aspect ratio and bound GPU memory on phone cameras.
    const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
    const source = surface(image.naturalWidth * scale, image.naturalHeight * scale);
    const context = source.getContext('2d');
    if (!context) {
      setError('当前设备无法处理照片');
      return;
    }
    context.drawImage(image, 0, 0, source.width, source.height);
    holder.replaceChildren(source);
    setAnalysis(undefined);
    setError('');
    const frame = requestAnimationFrame(async () => {
      try {
        const result = await analyzePortrait(source, (value, label) => {
          if (!cancelled) setProgress({ value: Math.round(value), label });
        });
        renderer = result.renderer;
        if (cancelled) {
          renderer?.dispose();
          return;
        }
        if (!renderer) {
          setError('当前浏览器无法使用 WebGL 2，可返回继续普通修图');
          return;
        }
        // The analyzer can return faces even if loading the sticker textures failed.
        // Preparation is cached and only retries missing assets.
        const hasStickers =
          result.faceCount > 0 &&
          (await renderer.prepareStickers().then(
            () => true,
            () => false
          ));
        if (cancelled) return;
        if (!hasStickers && !result.segmented) {
          setError(result.faceCount ? '贴纸和背景资源加载失败' : '未识别到正脸，背景分割也暂不可用');
          return;
        }
        setTab(hasStickers ? 'hair' : 'scene');
        setSettings({
          ...(initial ?? { ...plain, sticker: 'cat' }),
          ...(!hasStickers && { sticker: 'none', faceEffect: 'none' }),
          ...(!result.segmented && { background: 'original', outline: 0 }),
          faceIndex: Math.min(initial?.faceIndex ?? 0, Math.max(0, result.faceCount - 1))
        });
        setAnalysis({ ...result, accessories: hasStickers });
      } catch {
        if (!cancelled) setError('无法加载人像特效，请稍后重试');
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      renderer?.dispose();
    };
  }, [holder, image, initial, attempt]);

  useEffect(() => {
    const renderer = analysis?.renderer;
    if (!holder || !renderer || error) return;
    const frame = requestAnimationFrame(() => {
      try {
        const preview = renderer.render(settings, false);
        if (holder.firstChild !== preview) holder.replaceChildren(preview);
      } catch {
        setError('人像渲染中断，请重试');
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [holder, analysis, settings, error]);

  const active =
    settings.sticker !== 'none' ||
    (settings.faceEffect !== 'none' && settings.faceEffectStrength > 0) ||
    settings.background !== 'original' ||
    !!settings.outline;
  async function apply() {
    if (!analysis?.renderer || !ready) return;
    if (!active) {
      onApply(image);
      return;
    }
    const canvas = analysis.renderer.render(settings, false);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.98));
    if (!blob) throw new Error('人像处理失败，请重试');
    const url = URL.createObjectURL(blob);
    try {
      onApply(await loadImage(url), settings);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function shuffle() {
    patch({
      sticker: accessories ? pick(STICKERS.slice(1).filter((i) => i.id !== settings.sticker)).id : 'none',
      faceEffect: accessories ? pick(FACE_EFFECTS).id : 'none',
      faceEffectStrength: 90,
      stickerScale: 1,
      stickerRotation: 0,
      stickerY: 0,
      stickerColor: pick(STICKER_COLORS),
      background: segmented ? pick(BACKGROUNDS.slice(1).filter((i) => i.id !== settings.background)).id : 'original',
      outline: segmented ? 65 : 0
    });
  }

  const control = positions[position];
  const tabs = [
    { key: 'hair', label: '头饰', disabled: !accessories },
    { key: 'face', label: '贴贴', disabled: !accessories },
    { key: 'scene', label: '背景', disabled: !segmented }
  ];
  return (
    <Modal
      open
      centered
      draggable={false}
      width={490}
      title="人像特效"
      onCancel={onClose}
      onOk={apply}
      okText="使用"
      cancelText="取消"
      okButtonProps={{ disabled: !ready, size: 'lg' }}
      footer={(_, { OkBtn, CancelBtn }) =>
        ready ? (
          <div className={s.footer}>
            <Button variant="ghost" onClick={() => setSettings(plain)} disabled={!active}>
              重置
            </Button>
            <Button aria-label="随机变身" icon={<Icon name="thunderbolt" />} onClick={shuffle}>
              随机
            </Button>
            <OkBtn />
          </div>
        ) : (
          <div className={s.footer}>
            <CancelBtn />
            {error && (
              <Button variant="primary" onClick={() => retry((n) => n + 1)}>
                重新尝试
              </Button>
            )}
          </div>
        )
      }
    >
      <div className={s.lab}>
        <div className={s.stage} ref={setHolder} role="img" aria-label="人像特效预览" />
        {error ? (
          <p className={s.message} role="alert">
            {error}
          </p>
        ) : !ready ? (
          <div className={s.progress} role="status">
            <span>
              {progress.label}　{progress.value}%
            </span>
            <progress aria-label="人像识别进度" value={progress.value} max={100} />
          </div>
        ) : (
          <div className={s.tools}>
            {(!segmented || !accessories) && (
              <p className={s.message} role="status">
                {!segmented
                  ? '人物轮廓识别暂不可用，可继续试戴贴纸'
                  : analysis.faceCount
                    ? '贴纸加载失败，可继续换背景'
                    : '未识别到正脸，可继续换背景'}
              </p>
            )}
            <div className={s.tabs}>
              <Tabs aria-label="人像工具" id={id} panelId={id + '-choices'} activeKey={tab} onChange={setTab} block items={tabs} />
              {accessories && analysis.faceCount > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="swap" />}
                  aria-label={'切换人物，当前第' + (settings.faceIndex + 1) + '人'}
                  onClick={() => patch({ faceIndex: (settings.faceIndex + 1) % analysis.faceCount })}
                >
                  人物 {settings.faceIndex + 1}
                </Button>
              )}
            </div>
            <div id={id + '-choices'} role="tabpanel" aria-labelledby={id + '-tab-' + tab} key={tab}>
              {tab === 'scene' ? (
                <>
                  <div className={s.row}>
                    {BACKGROUNDS.map((item) => (
                      <Button
                        key={item.id}
                        size="sm"
                        variant="outline"
                        aria-pressed={settings.background === item.id}
                        onClick={() => patch({ background: item.id })}
                      >
                        <span className={s.item}>
                          {item.id === 'original' ? (
                            <Icon name="picture" size={26} />
                          ) : (
                            <span aria-hidden className={s.sky} style={{ background: sky[item.id] }} />
                          )}
                          {item.name}
                        </span>
                      </Button>
                    ))}
                  </div>
                  <Range name="描边" value={settings.outline} change={(outline) => patch({ outline })} />
                </>
              ) : (
                <>
                  <div className={s.row}>
                    {(tab === 'hair' ? STICKERS : FACE_EFFECTS).map((item) => (
                      <Button
                        key={item.id}
                        aria-label={item.name}
                        title={item.name}
                        variant="outline"
                        size="sm"
                        aria-pressed={(tab === 'hair' ? settings.sticker : settings.faceEffect) === item.id}
                        onClick={() =>
                          patch(
                            tab === 'hair'
                              ? { sticker: item.id as PortraitSettings['sticker'] }
                              : { faceEffect: item.id as PortraitSettings['faceEffect'] }
                          )
                        }
                      >
                        {item.preview ? (
                          <span aria-hidden className={s.thumbnail} style={{ backgroundImage: 'url(' + item.preview + ')' }} />
                        ) : (
                          <Icon name="stop" size={28} />
                        )}
                      </Button>
                    ))}
                  </div>
                  {tab === 'hair' ? (
                    <div className={s.row}>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="切换星光颜色"
                        disabled={settings.sticker === 'none'}
                        onClick={() =>
                          patch({
                            stickerColor: STICKER_COLORS[(STICKER_COLORS.indexOf(settings.stickerColor) + 1) % STICKER_COLORS.length]
                          })
                        }
                      >
                        <span className={s.swatch} style={{ background: settings.stickerColor }} />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="切换大小、高度和旋转"
                        icon={<Icon name="swap" />}
                        disabled={settings.sticker === 'none'}
                        onClick={() =>
                          setPosition(position === 'stickerScale' ? 'stickerY' : position === 'stickerY' ? 'stickerRotation' : 'stickerScale')
                        }
                      />
                      <Range
                        name={control.title}
                        min={control.min}
                        max={control.max}
                        disabled={settings.sticker === 'none'}
                        value={Math.round(settings[position] * control.factor)}
                        change={(value) => patch({ [position]: value / control.factor })}
                      />
                    </div>
                  ) : (
                    <Range
                      name="浓度"
                      value={settings.faceEffectStrength}
                      disabled={settings.faceEffect === 'none'}
                      change={(faceEffectStrength) => patch({ faceEffectStrength })}
                    />
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
