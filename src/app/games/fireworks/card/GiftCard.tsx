'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import { backdropHtml, frameHtml, giftHtml, gifts, lookClass, lookColors, paperHtml } from './catalog';
import { chime } from './chime';
import { stampText } from './dates';
import { loadFont } from './fonts';
import type { Card } from './model';
import { moveFocus, type Focus } from './photo';
import { createWeather } from './weather';
import './scene.css';

/** 礼物、拆封、读卡、推近、离场（卡片让位给烟花）、收回。 */
export type Phase = 'sealed' | 'opening' | 'card' | 'leaving' | 'gone' | 'closing';

const zoom = 1500;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 画窗对准的主体，单位是画布像素；没有主体的场景返回空，窗里是远景。 */
export type Aim = () => { x: number; y: number; tall: number; wide?: number } | undefined;

/** 夜景整幅缩小后嵌进画窗，开场时缩放与裁切同步放开，像走近一扇窗。 */
function frameSky(canvas: HTMLCanvasElement, opening?: HTMLElement, focus?: ReturnType<Aim>) {
  const w = canvas.offsetWidth;
  const h = canvas.offsetHeight;
  if (!opening) {
    canvas.style.transform = 'translate(0px, 0px) scale(1)';
    canvas.style.clipPath = 'inset(0px 0px 0px 0px round 0px 0px 0px 0px / 0px 0px 0px 0px)';
    return;
  }
  const box = opening.getBoundingClientRect();
  const all = opening.closest('.world')!.getBoundingClientRect();
  let scale = Math.max(box.width / w, box.height / (h * 0.66));
  let left = (w - box.width / scale) / 2;
  // 窗的下沿落在湖面上，山影、灯火和水中倒影都留在画面里。
  let top = h * 0.79 - box.height / scale;
  if (focus) {
    // 主体完整放进窗里，再往外留景；画面边缘不能露出来。
    scale = Math.max(box.width / w, box.height / h, Math.min(box.height / focus.tall, focus.wide ? box.width / focus.wide : Infinity));
    left = Math.max(0, Math.min(w - box.width / scale, focus.x - box.width / scale / 2));
    top = Math.max(0, Math.min(h, focus.y) - box.height / scale);
  }
  const style = getComputedStyle(opening);
  const radii = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'].map((corner) => {
    const [x, y = x] = style.getPropertyValue(corner).split(' ');
    const size = (value: string, side: number) =>
      (value.endsWith('%') ? (parseFloat(value) / 100) * side : Math.min(parseFloat(value), box.width / 2, box.height)) / scale + 'px';
    return [size(x, box.width), size(y, box.height)];
  });
  canvas.style.transform = `translate(${box.left - all.left - left * scale}px, ${box.top - all.top - top * scale}px) scale(${scale})`;
  canvas.style.clipPath = `inset(${top}px ${w - left - box.width / scale}px ${h - top - box.height / scale}px ${left}px round ${radii.map((r) => r[0]).join(' ')} / ${radii.map((r) => r[1]).join(' ')})`;
}

/** 章依次试卡片四角，选第一个不碰到任何文字的位置；都碰到时选压得最少的。 */
const corners = ['bl', 'br', 'tl', 'tr'];
function placeStamp(stamp: HTMLElement, world: HTMLElement) {
  const words = [...world.querySelectorAll('.copy, .front')].flatMap((area) => {
    const found: DOMRect[] = [], walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent!.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      found.push(...range.getClientRects());
    }
    return found;
  });
  const { left: min, right: max } = world.getBoundingClientRect();
  // 按压动画从放大状态开始，先停掉再量。
  stamp.style.animation = 'none';
  let best = Infinity, pick = corners[0];
  for (const corner of corners) {
    stamp.dataset.at = corner;
    const box = stamp.getBoundingClientRect();
    const covered = words.reduce((sum, r) => sum + Math.max(0, Math.min(r.right, box.right) - Math.max(r.left, box.left)) * Math.max(0, Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top)), 0);
    const cost = covered + (box.left < min || box.right > max ? 1 : 0);
    if (cost < best) [best, pick] = [cost, corner];
    if (!cost) break;
  }
  stamp.dataset.at = pick;
  stamp.style.animation = '';
}

const html = (value: string) => ({ __html: value });

export default function GiftCard({
  card,
  picture,
  aim,
  phase,
  change,
  sky,
  open,
  action,
  second,
  aimAt,
  kept = false
}: {
  card: Card;
  /** 画窗照片的地址；没有或没取到时，窗里是远处的夜空。 */
  picture?: string;
  /** 编辑时可在画窗里拖动取景。 */
  aim?: (focus: Focus) => void;
  phase: Phase;
  change: (next: Phase) => void;
  sky: RefObject<HTMLCanvasElement | null>;
  /** 在拆开的手势里同步调用，可解锁声音、请求全屏；静音时不返回音频上下文。 */
  open: () => AudioContext | null | undefined;
  /** 读卡时的主按钮；编辑预览中省略。 */
  action?: { label: string; run: (button: HTMLElement) => void };
  /** 看完收回后的次按钮。 */
  second?: { label: string; run: (button: HTMLElement) => void };
  /** 画窗取景。需要保持同一个函数。 */
  aimAt?: Aim;
  /** 许过愿、看完了：盖上「愿望已收好」。 */
  kept?: boolean;
}) {
  const { look, date, calendar } = card;
  const photo = picture ? card.photo : undefined;
  const pictured = !!photo;
  const gift = gifts[look.gift];
  const world = useRef<HTMLDivElement>(null);
  const opening = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const stamp = useRef<HTMLDivElement>(null);
  const particles = useRef<HTMLCanvasElement>(null);
  const weather = useRef<ReturnType<typeof createWeather>>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const keyed = useRef(false);
  const hand = useRef<{ id: number; x: number; y: number; from: Focus }>(null);
  const grip = useRef<{ id: number; x: number; y: number; moved: number; pull: number }>(null);
  const colors = useMemo(() => lookColors(look), [look]);
  const backdrop = useMemo(() => html(backdropHtml(look)), [look]);
  const wrapped = useMemo(() => html(giftHtml(look.gift, { date, calendar })), [look.gift, date, calendar]);
  const front = useMemo(() => html(frameHtml(look.frame, { date })), [look.frame, date]);
  const pattern = useMemo(() => html(paperHtml(look.paper)), [look.paper]);
  const newYear = look.gift === 'calendar' && (calendar || date).endsWith('-01-01');
  const hint = newYear ? '撕下最后一页' : look.gift === 'envelope' && look.type === 'classic' ? '揭开火漆' : gift.hint;
  const dates = stampText(card);

  // 内容偏多时整体缩小一到三档，先保证完整显示。
  const fit = useCallback(() => {
    const box = copy.current!;
    const body = box.querySelector('p')!;
    const inside = (e: HTMLElement) => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1;
    for (let level = 0; level < 4; level++) {
      box.dataset.fit = String(level);
      if (inside(box) && inside(body)) break;
    }
    if (stamp.current) placeStamp(stamp.current, world.current!);
  }, []);

  useLayoutEffect(() => {
    const canvas = sky.current!;
    const stage = world.current!;
    const measure = () => {
      const w = canvas.offsetWidth;
      const h = canvas.offsetHeight;
      const wide = h <= 480 && w / h >= 1.3;
      stage.toggleAttribute('data-wide', wide);
      stage.style.width = w + 'px';
      stage.style.height = h + 'px';
      stage.style.setProperty('--u', (wide ? Math.min(h / 400, w / 760) : Math.min(w / 390, h / 720)) + 'px');
      stage.style.setProperty('--mid', h / 2 + 'px');
      fit();
      // 旋转屏幕、地址栏收起、进出全屏都会改变尺寸，画窗要重新对齐。
      if (['card', 'closing'].includes(canvas.dataset.gift!)) frameSky(canvas, opening.current!, aimAt?.());
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    document.addEventListener('visibilitychange', measure);
    document.fonts?.addEventListener('loadingdone', fit);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', measure);
      document.fonts?.removeEventListener('loadingdone', fit);
      delete canvas.dataset.gift;
      canvas.style.transform = canvas.style.clipPath = '';
    };
  }, [sky, fit, aimAt]);

  useLayoutEffect(() => {
    for (const node of slot.current!.querySelectorAll('[data-text="to"]')) node.textContent = card.to.trim() ? '给 ' + card.to.trim() : '给你';
  }, [card.to, wrapped]);
  useLayoutEffect(fit, [fit, card, kept, phase]);
  useEffect(() => void loadFont(look.type), [look.type]);

  // 有照片时读卡阶段只显示照片，开场时夜空从照片上浮现。
  useLayoutEffect(() => {
    const canvas = sky.current!;
    canvas.toggleAttribute('data-pictured', pictured);
    return () => canvas.removeAttribute('data-pictured');
  }, [pictured, sky]);
  useLayoutEffect(() => {
    const canvas = sky.current!;
    if (phase === 'closing') {
      // 先固定在全屏位置再收回，过渡才有起点。
      frameSky(canvas);
      void canvas.offsetWidth;
    }
    canvas.dataset.gift = phase;
    if (phase === 'card' || phase === 'closing') frameSky(canvas, opening.current!, aimAt?.());
    else if (phase === 'leaving') frameSky(canvas);
    else canvas.style.transform = canvas.style.clipPath = '';
  }, [phase, look.frame, sky, aimAt]);

  useEffect(() => {
    world.current!.style.setProperty('--pull', '0');
    if (phase === 'card' && keyed.current) primary.current?.focus({ preventScroll: true });
    const next = { opening: 'card', leaving: 'gone', closing: 'card' } as const;
    if (!(phase in next)) return;
    const wait = calm() ? 60 : phase === 'opening' ? gift.open : zoom;
    const timer = window.setTimeout(() => change(next[phase as keyof typeof next]), wait);
    const burst = phase === 'opening' && !calm() ? window.setTimeout(() => weather.current?.scatter(), gift.spark) : undefined;
    return () => {
      clearTimeout(timer);
      clearTimeout(burst);
    };
  }, [phase, change, gift]);

  const resting = phase === 'gone';
  useEffect(() => {
    if (resting || calm()) return;
    const created = createWeather(particles.current!, look.air, colors);
    weather.current = created;
    return () => {
      created.dispose();
      weather.current = null;
    };
  }, [resting, look.air, colors]);

  // 用键盘或读屏拆开后，焦点交给下一步的按钮；触摸时不必显示焦点框。
  function unwrap(byKey = false) {
    if (phase !== 'sealed') return;
    keyed.current = byKey;
    navigator.vibrate?.(18);
    const sound = open();
    if (sound) chime(sound);
    change('opening');
  }
  function move(e: PointerEvent) {
    const hold = grip.current;
    if (!hold || e.pointerId !== hold.id) return;
    const [ax, ay] = gift.axis;
    const dx = e.clientX - hold.x;
    const dy = e.clientY - hold.y;
    const travel = Math.hypot(dx, dy);
    // 单手拇指划动常带弧度：顺着提示方向最灵敏，其他方向多划一点也能拆开。
    const along = Math.max(ax ? Math.abs(dx) : dy * ay, travel * 0.6);
    hold.moved = Math.max(hold.moved, travel);
    hold.pull = Math.min(1, along / 130);
    world.current!.style.setProperty('--pull', String(hold.pull));
  }
  function release(e: PointerEvent) {
    const hold = grip.current;
    if (!hold || e.pointerId !== hold.id) return;
    grip.current = null;
    delete world.current!.dataset.dragging;
    if (e.type === 'pointerup' && (hold.pull > 0.3 || hold.moved < 6)) unwrap();
    else world.current!.style.setProperty('--pull', '0');
  }

  // 始终从按下时的取景算起，快速滑动时不会漏掉中间的位移。
  function slide(e: PointerEvent<HTMLDivElement>) {
    const hold = hand.current;
    const image = e.currentTarget.querySelector('img');
    if (!hold || e.pointerId !== hold.id || !image) return;
    const size = { width: image.naturalWidth, height: image.naturalHeight };
    aim?.(moveFocus(hold.from, e.clientX - hold.x, e.clientY - hold.y, size, e.currentTarget.getBoundingClientRect()));
  }

  const title = card.title.trim();
  const to = card.to.trim();
  return (
    <div className="gift-scene">
      <div
        ref={world}
        className={'world ' + lookClass(look)}
        style={{ ...colors, '--open': gift.open + 'ms' } as CSSProperties}
        data-phase={phase}
        onPointerDown={(e) => {
          if (phase !== 'sealed' || !e.isPrimary || e.button !== 0) return;
          grip.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, pull: 0 };
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.dataset.dragging = '';
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onContextMenu={(e) => phase === 'sealed' && e.preventDefault()}
      >
        <div className="backdrop" dangerouslySetInnerHTML={backdrop} />
        <article className="card" aria-label="礼品卡">
          <div className="paper">
            <div className="pattern" dangerouslySetInnerHTML={pattern} />
            <div
              className="win"
              ref={opening}
              data-aim={(photo && aim && phase === 'card') || undefined}
              onPointerDown={(e) => {
                if (!photo || !aim || phase !== 'card' || !e.isPrimary || e.button !== 0) return;
                hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: photo };
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={slide}
              onLostPointerCapture={() => (hand.current = null)}
            >
              {/* 本机或同源取回的临时地址，不经过图片优化。 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {photo && <img src={picture} alt="卡片照片" draggable={false} style={{ objectPosition: `${photo.x * 100}% ${photo.y * 100}%` }} />}
            </div>
          </div>
          <div ref={copy} className={'copy' + (look.layout === 'vertical' ? ' upright' : '')}>
            {/* 贴纸字逐字微微歪斜，朗读时仍是一个标题。 */}
            <h2 aria-label={title || undefined}>{look.type === 'pop' ? [...title].map((text, i) => <span key={i}>{text}</span>) : title}</h2>
            <span data-text="greeting">{to && to + '：'}</span>
            <p>{card.body.trim()}</p>
            <footer>
              <span>{card.from.trim()}</span>
              {dates.map((text) => (
                <time key={text}>{text}</time>
              ))}
            </footer>
          </div>
        </article>
        <div className="front" dangerouslySetInnerHTML={front} />
        <div
          ref={slot}
          className="slot"
          role="button"
          tabIndex={phase === 'sealed' ? 0 : -1}
          aria-label={'拆开礼物：' + hint}
          aria-hidden={phase !== 'sealed'}
          // 读屏软件只派发点击，不产生指针事件。
          onClick={(e) => e.detail === 0 && unwrap(true)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            unwrap(true);
          }}
          dangerouslySetInnerHTML={wrapped}
        />
        {kept && (
          <div className="kept">
            <div ref={stamp} aria-label="愿望已收好" role="img">
              <b>愿望</b>
              <b>已收好</b>
              {card.dateStyle !== 'none' && <small>{date.slice(5).replace('-', '.')}</small>}
            </div>
          </div>
        )}
        <canvas className="weather" ref={particles} />
        <div className="hint" aria-hidden="true">
          {hint}
        </div>
        {phase === 'card' && action && (
          <div className="bar">
            {/* 按钮属于卡面插画，颜色随卡片配色；热区与焦点环仍由 Button 提供。 */}
            {second && (
              <Button variant="ghost" feedback="none" data-ui-surface="" data-pill="" onClick={(e) => second.run(e.currentTarget)}>
                <span className="pill second">{second.label}</span>
              </Button>
            )}
            <Button ref={primary} variant="ghost" feedback="none" data-ui-surface="" data-pill="" onClick={(e) => action.run(e.currentTarget)}>
              <span className="pill">{action.label}</span>
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
