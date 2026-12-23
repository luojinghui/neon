import { useRef, useState, type ReactNode, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { DOODLE_THEMES, DOODLE_TEMPLATES, DOODLE_TITLES } from '../poster';
import { Art, tools, type Tool } from './art';
import { clean, filters, stickerSrc, stickers, palettes, ratios, type Crop, type Edit } from './image';
import { stamps } from './stamps';
import { brushes, drawStroke, type Pen } from './ink';
import { shades, type Face } from './makeup';
import s from './studio.module.css';

type Update = (patch: Partial<Edit>, group?: string) => void;
/** Undefined until a face tool is opened. */
export type FaceScan = Face[] | 'loading' | 'failed';
type PanelProps = {
  edit: Edit;
  update: Update;
  finish: () => void;
  tool: Tool;
  select: (tool: Tool) => void;
  thumbs: string[];
  posters: string[];
  reset: () => void;
  frames: string[];
  pen: Pen;
  setPen: (value: Pen) => void;
  onPortrait: () => void;
  faces?: FaceScan;
  onFace: () => void;
  manual: boolean;
  setManual: (value: boolean) => void;
  brushSize: number;
  setBrushSize: (value: number) => void;
  onCard: () => void;
};
const natural = { smooth: 46, whiten: 28, blush: 12, glow: 20 };
const adjustNames = {
  brightness: '亮度',
  contrast: '对比度',
  saturation: '饱和度',
  warmth: '色温',
  sharpen: '锐化',
  grain: '颗粒',
  vignette: '暗角'
};
const beautyNames = { smooth: '磨皮', whiten: '美白', slim: '瘦脸', lip: '口红', blush: '红润', glow: '柔光' };
const keys = <T extends object>(data: T) => Object.keys(data) as (keyof T)[];
function Choice({ label, caption = label, selected, onClick, children }: { label: string; caption?: string; selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Button data-ui-surface="" variant="ghost" aria-label={label} title={label} aria-pressed={selected} className={s.option} onClick={onClick}>
      <span className={s.tile}>
        {children}
        {selected && (
          <span className={s.check}>
            <Icon name="check" size={11} />
          </span>
        )}
      </span>
      {caption && <span className={s.label}>{caption}</span>}
    </Button>
  );
}
function Slider({
  label,
  value,
  set,
  min = 0,
  max = 100,
  disabled = false
}: {
  label: string;
  value: number;
  set: (n: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
}) {
  const percent = (n: number) => ((n - min) / (max - min)) * 100 + '%';
  const start = percent(Math.max(min, Math.min(0, value))),
    end = percent(Math.max(0, value));
  return (
    <label className={s.range} data-inactive={disabled}>
      <input
        type="range"
        aria-label={label}
        value={value}
        min={min}
        max={max}
        disabled={disabled}
        style={{
          backgroundImage:
            'linear-gradient(to right, hsl(var(--surface-active)) ' + start + ',hsl(var(--primary)) ' + start + ' ' + end + ',hsl(var(--surface-active)) ' + end + ')'
        }}
        onChange={(e) => set(e.currentTarget.valueAsNumber)}
      />
      <output>{disabled ? '—' : value}</output>
    </label>
  );
}

export default function Panel({
  edit,
  update,
  finish,
  tool,
  select,
  thumbs,
  posters,
  reset,
  frames,
  pen,
  setPen,
  onPortrait,
  faces,
  onFace,
  manual,
  setManual,
  brushSize,
  setBrushSize,
  onCard
}: PanelProps) {
  const [param, setParam] = useState<keyof typeof adjustNames>('brightness');
  const [face, setFace] = useState<keyof typeof beautyNames>('smooth');
  const [framing, setFraming] = useState(false);
  const [rotate, setRotate] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const { text, sticker, crop, beauty, adjustments } = edit;
  const found = Array.isArray(faces) && faces.length > 0;
  const beautified = keys(natural).every((k) => beauty[k] === natural[k]);
  const cropTo = (next: Partial<Crop>, group?: string) => update({ crop: { ...crop, x: 0, y: 0, ...next } }, group);
  const current =
    tool === '风格'
      ? edit.style
      : tool === '海报'
        ? edit.poster
        : tool === '贴纸'
          ? framing
            ? edit.doodle
            : sticker.id
          : tool === '调节'
            ? param
            : tool === '美颜'
              ? face
              : tool === '裁剪'
                ? crop.ratio
                : tool === '涂鸦'
                  ? pen.kind
                  : null;
  useEffect(() => {
    const nodes = track.current?.querySelectorAll<HTMLElement>('[aria-pressed=true]');
    const node = nodes?.[nodes.length - 1];
    node?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tool, current]);
  const canReset = ['风格', '调节', '美颜', '裁剪'].includes(tool);
  let content;
  switch (tool) {
    case '风格':
      content = (
        <>
          <div className={s.track} ref={track} data-grid="photo">
            {filters.map(([style, name], i) => (
              <Choice key={style} selected={style === edit.style} label={name} onClick={() => update({ style, intensity: style === 'cool' ? 75 : 100 })}>
                {thumbs[i] && <span className={s.preview} style={{ backgroundImage: 'url(' + thumbs[i] + ')' }} />}
              </Choice>
            ))}
          </div>
          <Slider label="强度" value={edit.style === 'original' ? 0 : edit.intensity} disabled={edit.style === 'original'} set={(intensity) => update({ intensity }, 'style')} />
        </>
      );
      break;
    case '调节':
      content = (
        <>
          <div className={s.track} ref={track}>
            {keys(adjustNames).map((key) => (
              <Choice key={key} selected={key === param} label={adjustNames[key]} onClick={() => setParam(key)}>
                <Art name={key} size={26} />
                {adjustments[key] !== 0 && <i />}
              </Choice>
            ))}
          </div>
          <Slider
            label={adjustNames[param]}
            min={['grain', 'vignette', 'sharpen'].includes(param) ? 0 : -100}
            value={adjustments[param]}
            set={(n) => update({ adjustments: { ...adjustments, [param]: n } }, param)}
          />
        </>
      );
      break;
    case '美颜':
      content = (
        <>
          <div className={s.track} ref={track}>
            <Choice caption="特效" label="人像特效" selected={!!edit.portrait} onClick={onPortrait}>
              <Icon name="smile" size={26} />
            </Choice>
            {keys(beautyNames).map((key) => (
              <Choice
                key={key}
                selected={key === face}
                label={beautyNames[key]}
                onClick={() => {
                  setFace(key);
                  setManual(false);
                  if (key === 'slim' || key === 'lip') onFace();
                }}
              >
                <Art name={key === 'whiten' ? 'brightness' : key === 'glow' ? '美颜' : key} size={26} />
                {(beauty[key] !== 0 || (key === 'slim' && edit.nudges.length > 0)) && <i />}
              </Choice>
            ))}
          </div>
          <div className={s.transforms}>
            {face === 'lip' ? (
              found && (
                <div className={s.shades}>
                  {shades.map(([shade, name]) => {
                    const worn = !!beauty.lip && beauty.shade === shade;
                    return (
                      <Button
                        key={shade}
                        variant="ghost"
                        data-ui-surface=""
                        aria-label={name}
                        title={name}
                        aria-pressed={worn}
                        onClick={() => update({ beauty: { ...beauty, shade, lip: worn ? 0 : beauty.lip || 60 } })}
                      >
                        <span style={{ background: shade }} />
                      </Button>
                    );
                  })}
                </div>
              )
            ) : face === 'slim' ? (
              <>
                <Button variant="ghost" size="sm" aria-label="自动瘦脸" aria-pressed={!manual} onClick={() => setManual(false)}>
                  自动
                </Button>
                <Button variant="ghost" size="sm" aria-label="手动瘦脸" aria-pressed={manual} onClick={() => setManual(true)}>
                  手动
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                aria-label="一键美颜"
                aria-pressed={beautified}
                onClick={() => update({ beauty: { ...beauty, ...(beautified ? { smooth: 0, whiten: 0, blush: 0, glow: 0 } : natural) } })}
              >
                自动
              </Button>
            )}
            {manual ? (
              <>
                <Slider label="笔触大小" min={2} max={20} value={brushSize} set={setBrushSize} />
                <Button
                  variant="ghost"
                  disabled={!edit.nudges.length}
                  aria-label="清空手动瘦脸"
                  title="清空"
                  icon={<Icon name="trash" size={18} />}
                  onClick={() => update({ nudges: [] })}
                />
              </>
            ) : (face !== 'slim' && face !== 'lip') || found ? (
              <Slider label={beautyNames[face]} value={beauty[face]} set={(n) => update({ beauty: { ...beauty, [face]: n } }, face)} />
            ) : (
              <div className={s.scan} role="status">
                {faces === 'failed' ? (
                  <>
                    识别失败
                    <Button size="sm" variant="ghost" onClick={onFace}>
                      重试
                    </Button>
                  </>
                ) : faces === 'loading' ? (
                  <Icon name="loading" size={20} label="识别中" />
                ) : (
                  '未识别到正脸'
                )}
              </div>
            )}
          </div>
        </>
      );
      break;
    case '裁剪':
      content = (
        <>
          <div className={s.track} ref={track}>
            {keys(ratios).map((r) => (
              <Choice key={r} selected={r === crop.ratio} label={r} onClick={() => cropTo({ ratio: r, zoom: 100 })}>
                {r === '原始' ? <Art name="expand" /> : <span className={s.ratio} style={{ aspectRatio: ratios[r], width: ratios[r] >= 1 ? 28 : 28 * ratios[r] }} />}
              </Choice>
            ))}
          </div>
          <div className={s.transforms}>
            {' '}
            <Button variant="ghost" aria-label="旋转 90 度" onClick={() => cropTo({ angle: (crop.angle + 90) % 360 })} icon={<Icon name="redo" size={23} />} />
            <Button variant="ghost" aria-label="左右翻转" aria-pressed={crop.mirror} onClick={() => cropTo({ mirror: !crop.mirror })} icon={<Art name="mirror" />} />
            <Slider label="缩放" min={100} max={300} value={crop.zoom} set={(zoom) => cropTo({ ...crop, zoom }, 'zoom')} />
          </div>
        </>
      );
      break;
    case '涂鸦':
      content = (
        <>
          <div className={s.track} ref={track} data-grid="brushes">
            {brushes.map((kind) => (
              <Choice key={kind} selected={pen.kind === kind} caption="" label={kind} onClick={() => setPen({ ...pen, kind })}>
                {kind === '橡皮' ? (
                  <Icon name="clear" size={25} />
                ) : (
                  <canvas
                    width={144}
                    height={144}
                    aria-hidden
                    className={s.penPreview}
                    ref={(node) => {
                      if (!node) return;
                      const ctx = node.getContext('2d')!;
                      ctx.clearRect(0, 0, 144, 144);
                      drawStroke(ctx, {
                        kind,
                        color: pen.color,
                        size: 15,
                        points: Array.from({ length: 42 }, (_, i) => ({
                          x: 0.15 + (0.68 * i) / 41,
                          y: 0.59 - 0.2 * Math.sin(i / 6.5) - i / 165
                        }))
                      });
                    }}
                  />
                )}
              </Choice>
            ))}
          </div>
          <div className={s.inline}>
            <label className={s.inkColor} style={{ background: pen.color }}>
              <input
                aria-label="画笔颜色"
                type="color"
                value={pen.color}
                onChange={(e) => setPen({ ...pen, color: e.target.value, kind: ['彩虹', '橡皮'].includes(pen.kind) ? '画笔' : pen.kind })}
              />
            </label>
            <Slider label="笔触大小" min={1} max={14} value={pen.size} set={(size) => setPen({ ...pen, size })} />
            <Button variant="ghost" disabled={!edit.strokes.length} aria-label="清空涂鸦" icon={<Icon name="trash" size={18} />} onClick={reset} />
          </div>
        </>
      );
      break;
    case '贴纸':
      content = (
        <>
          {framing ? (
            <div key="frames" className={s.track} ref={track} data-grid="stickers">
              <Choice caption="" label="无画框" selected={!edit.doodle} onClick={() => update({ doodle: null })}>
                <Art name="none" />
              </Choice>
              {stamps.map(({ id, name }, i) => (
                <Choice key={id} caption="" label={name} selected={id === edit.doodle} onClick={() => update({ doodle: edit.doodle === id ? null : id })}>
                  {frames[i] && <span className={s.preview} style={{ backgroundImage: 'url(' + frames[i] + ')', backgroundSize: 'contain', backgroundRepeat: 'no-repeat' }} />}
                </Choice>
              ))}
            </div>
          ) : (
            <div key="stickers" className={s.track} ref={track} data-grid="stickers">
              <Choice caption="" label="清除" selected={!sticker.id && !edit.doodle} onClick={reset}>
                <Art name="none" />
              </Choice>
              {stickers.map(([id, label]) => (
                <Choice key={id} selected={sticker.id === id} label={label} caption="" onClick={() => update({ sticker: { ...sticker, id: sticker.id === id ? '' : id } })}>
                  <span className={s.asset} style={{ backgroundImage: 'url(' + stickerSrc(id) + ')' }} />
                </Choice>
              ))}
            </div>
          )}
          <div className={s.inline}>
            <Button variant="outline" size="sm" icon={<Icon name={framing ? 'smile' : 'picture'} />} onClick={() => setFraming(!framing)}>
              {framing ? '贴纸' : '画框'}
            </Button>
            {sticker.id && !framing && (
              <>
                <Button size="sm" variant="ghost" onClick={() => setRotate(!rotate)}>
                  {rotate ? '角度' : '大小'}
                  <Icon name="swap" />
                </Button>
                <Slider
                  label={rotate ? '角度' : '大小'}
                  min={rotate ? -180 : 8}
                  max={rotate ? 180 : 72}
                  value={rotate ? sticker.rotation : sticker.size}
                  set={(n) => update({ sticker: { ...sticker, [rotate ? 'rotation' : 'size']: n } }, 'sticker')}
                />
              </>
            )}
          </div>
        </>
      );
      break;
    case '文字':
      content = (
        <div className={s.textTools}>
          <Input
            aria-label="照片文字"
            placeholder="输入文字"
            maxLength={24}
            allowClear
            value={text.value}
            onChange={(e) => update({ text: { ...text, value: e.target.value } }, 'text')}
            onPressEnter={(e) => e.currentTarget.blur()}
          />
          <div className={s.colors}>
            {palettes.map((color) => (
              <Button
                key={color}
                variant="ghost"
                data-ui-surface=""
                aria-pressed={text.color === color}
                aria-label={'文字颜色 ' + color}
                onClick={() => update({ text: { ...text, color } })}
              >
                <span style={{ background: color }} />
              </Button>
            ))}
          </div>
          <Slider label="字号" min={3} max={20} value={text.size} set={(size) => update({ text: { ...text, size } }, 'font')} />
        </div>
      );
      break;
    case '海报':
      content = (
        <>
          <div className={s.track} ref={track} data-grid="poster">
            <Choice caption="" label="无海报" selected={edit.poster === -1} onClick={() => update({ poster: -1 })}>
              <Art name="none" />
            </Choice>
            {DOODLE_TEMPLATES.map(({ id, name }, index) => (
              <Choice key={id} caption="" label={name} selected={edit.poster === index} onClick={() => update({ poster: index })}>
                {posters[index] && <span className={s.preview} style={{ backgroundImage: 'url(' + posters[index] + ')' }} />}
              </Choice>
            ))}
          </div>
          {edit.poster !== -1 && (
            <div className={s.inline}>
              <Input
                aria-label="海报称号"
                maxLength={24}
                value={edit.title}
                placeholder={clean.title}
                onChange={(e) => update({ title: e.target.value }, 'title')}
                onPressEnter={(e) => e.currentTarget.blur()}
              />
              <Button
                variant="ghost"
                icon={<Art name="dice" size={20} />}
                aria-label="换称号"
                onClick={() => update({ title: DOODLE_TITLES[(DOODLE_TITLES.indexOf(edit.title) + 1) % DOODLE_TITLES.length] })}
              />
              <Button variant="ghost" onClick={onCard} aria-label="海报设置">
                <span
                  className={s.swatch}
                  style={{
                    background: 'linear-gradient(120deg,' + DOODLE_THEMES[edit.theme].primary + ' 50%,' + DOODLE_THEMES[edit.theme].secondary + ' 50%)'
                  }}
                />
                设置
              </Button>
            </div>
          )}
        </>
      );
      break;
  }
  return (
    <aside
      className={s.panel}
      onPointerUp={finish}
      onPointerCancel={finish}
      onKeyUp={(e) => {
        if (e.target instanceof HTMLInputElement && e.target.type === 'range') finish();
      }}
      onBlur={finish}
    >
      <nav className={s.nav} aria-label="编辑工具">
        {keys(tools).map((t) => (
          <Button key={t} variant="ghost" data-ui-surface="" aria-pressed={tool === t} onClick={() => select(t)}>
            <span className={s.tool}>
              <Art name={t} size={23} />
              {t}
            </span>
          </Button>
        ))}
      </nav>
      <div key={tool} className={s.contents} data-range={canReset}>
        {content}
        {canReset && (
          <div className={s.reset}>
            <Button variant="ghost" icon={<Art name="reset" size={18} />} aria-label={'重置' + tool} title="重置" onClick={reset} />
          </div>
        )}
      </div>
    </aside>
  );
}
