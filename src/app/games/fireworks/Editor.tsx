import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { analyse, edges } from './media';
import { characters, validGreeting } from '@/lib/fireworksText';
import { initial, palette, presets, type Show } from './show';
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
      <label className={styles.custom} style={{ color: palette.includes(value) ? undefined : value }}>
        <Icon name="plus" size="sm" />
        <input type="color" aria-label="自定义颜色" value={value} onChange={(e) => change(e.target.value)} />
      </label>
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

export function Editor({ show, update, audio, song, setSong, preview, share }: Props) {
  const [image, setImage] = useState<HTMLImageElement>();
  const [detail, setDetail] = useState(55);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const picture = useRef<HTMLInputElement>(null),
    music = useRef<HTMLInputElement>(null);
  const latest = useRef(show);
  latest.current = show;
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image.src);
    },
    [image]
  );
  function patch(value: Partial<Show>) {
    update({ ...latest.current, ...value });
  }
  function trace(img: HTMLImageElement, amount: number) {
    setDetail(amount);
    try {
      patch({ outline: edges(img, amount) });
      setError('');
    } catch (e) {
      patch({ outline: [] });
      setError((e as Error).message);
    }
  }
  async function loadImage(file?: File) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('请选择不超过 5 MB 的 PNG、JPEG 或 WebP 图片');
      return;
    }
    setBusy(true);
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try {
      await img.decode();
      setImage(img);
      trace(img, detail);
    } catch {
      URL.revokeObjectURL(img.src);
      setError('图片无法读取，请更换图片');
    } finally {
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
  const input = useRef<HTMLInputElement>(null);
  const length = characters(show.text).length;
  const valid = validGreeting(show.text);
  const disabled = busy || !valid;
  function insert(emoji: string) {
    const field = input.current;
    if (!field) return;
    const from = field.selectionStart ?? show.text.length;
    const to = field.selectionEnd ?? from;
    const text = show.text.slice(0, from) + emoji + show.text.slice(to);
    if (!validGreeting(text)) {
      setError('祝福最多 24 个字或表情');
      return;
    }
    setError('');
    patch({ text });
    field.focus();
    requestAnimationFrame(() => field.setSelectionRange(from + emoji.length, from + emoji.length));
  }
  return (
    <div className={styles.stack}>
      <div className={styles.row}>
        {presets.map((p) => (
          <Button
            key={p.name}
            aria-pressed={p.text === show.text}
            onClick={() => {
              if (
                (show.text !== initial.text || show.color !== initial.color) &&
                show.text !== p.text &&
                !window.confirm('用模板替换当前祝福和配色？')
              )
                return;
              patch({ text: p.text, color: p.color });
            }}
          >
            {p.name}
          </Button>
        ))}
      </div>
      <div className={styles.field}>
        <Input
          ref={input}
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
        <div role="group" aria-label="常用表情" className={styles.emoji}>
          {['❤️', '🎂', '🥰', '🎉', '✨', '🌙'].map((emoji) => (
            <Button key={emoji} variant="ghost" iconOnly aria-label={'插入' + emoji} onClick={() => insert(emoji)}>
              {emoji}
            </Button>
          ))}
        </div>
      </div>
      {!valid && <p role="alert">{length > 24 ? '祝福最多 24 个字或表情' : '请简化祝福内容'}</p>}
      <div className={styles.between}>
        配色
        <Colors value={show.color} change={(color) => patch({ color })} />
      </div>
      <div className={styles.section}>
        <div className={styles.between}>
          轮廓
          <Button size="sm" disabled={busy} icon={<Icon name="picture" />} onClick={() => picture.current?.click()}>
            {image ? '更换图片' : '选择图片'}
          </Button>
        </div>
        <input
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          ref={picture}
          onChange={(e) => {
            void loadImage(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {image && (
          <>
            <div className={styles.row}>
              <div
                className={styles.original}
                style={{ backgroundImage: 'url(' + image.src + ')' }}
                role="img"
                aria-label="原图"
              />
              <Icon name="arrow-right" />
              <svg viewBox="0 0 100 100" width="88" height="88" aria-label="轮廓预览">
                {show.outline.map(([x, y], i) => (
                  <circle key={i} cx={100 * x} cy={100 * y} r=".55" fill={show.color} />
                ))}
              </svg>
            </div>
            <div className={styles.between}>
              细节
              <input
                type="range"
                aria-label="轮廓细节"
                value={detail}
                onChange={(e) => trace(image, Number(e.target.value))}
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setImage(undefined);
                  patch({ outline: [] });
                  setError('');
                }}
              >
                移除
              </Button>
            </div>
          </>
        )}
      </div>
      <div className={styles.section}>
        <div className={styles.between}>
          {song ? '本地音乐 · 前 20 秒' : '内置旋律'}
          <Button size="sm" disabled={busy} onClick={() => music.current?.click()}>
            选择音乐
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
              <i key={t} style={{ left: t * 5 + '%' }} />
            ))}
          </div>
        )}
        {song && (
          <div className={styles.row}>
            <Button variant="ghost" size="sm" disabled={disabled} onClick={() => preview(true)}>
              试听分享效果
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
              恢复内置
            </Button>
          </div>
        )}
        {(song || show.outline.length > 0) && <small>只分享轮廓和节拍，原图和音乐留在本机。</small>}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={styles.pair}>
        <Button block disabled={disabled} icon={<Icon name="caret-right-filled" />} onClick={() => preview(false)}>
          预览 20 秒
        </Button>
        <Button block variant="primary" disabled={disabled} icon={<Icon name="share" />} onClick={share}>
          分享祝福
        </Button>
      </div>
    </div>
  );
}
