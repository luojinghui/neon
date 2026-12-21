'use client';

import { Button } from '@/components/ui/button';
import { AppstoreOutlined, CloseOutlined, DownloadOutlined, LeftOutlined, LoadingOutlined, PictureOutlined, ReloadOutlined, RightOutlined, ZoomInOutlined, ZoomOutOutlined } from '@ant-design/icons';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { constrainTransform, INITIAL_TRANSFORM, pinchTransform, swipeDirection, type ImageTransform, type Point } from './image-viewer-gestures';
import './image-viewer.css';

export type ImageViewerItem = { id: string; url: string; name?: string };
type ImageStatus = 'loading' | 'ready' | 'error';
const imageKey = (item: ImageViewerItem) => JSON.stringify([item.id, item.url]);

type Props = {
  images: ImageViewerItem[];
  currentIndex: number;
  onSelect: (id: string) => void;
  onClose: () => void;
  title?: string;
  variant?: 'photo' | 'sticker';
};

type Gesture = {
  kind: 'swipe' | 'pan' | 'pinch';
  start: Point;
  latest: Point;
  transform: ImageTransform;
  distance: number;
  time: number;
  moved: boolean;
  // Locked on the first meaningful move: horizontal pages, downward dismisses.
  axis: '' | 'x' | 'y';
};

const DISMISS_DISTANCE = 140;
type GestureEventLike = Event & { scale: number; clientX: number; clientY: number };

function ImageStage({ images, currentIndex, onSelect, onClose, variant }: Props) {
  const isSticker = variant === 'sticker';
  const currentKey = imageKey(images[currentIndex]);
  const stageRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const transformRef = useRef(INITIAL_TRANSFORM);
  const lastTap = useRef({ time: 0, x: 0, y: 0 });
  const pointerType = useRef('');
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [transform, setTransform] = useState(INITIAL_TRANSFORM);
  const [offset, setOffset] = useState(0);
  const [dismiss, setDismiss] = useState({ x: 0, y: 0 });
  const statusRef = useRef<ImageStatus>('loading');
  const [dragging, setDragging] = useState(false);
  const [settling, setSettling] = useState(false);
  const [animateSwipe, setAnimateSwipe] = useState(false);
  const [statuses, setStatuses] = useState<Record<string, ImageStatus>>({});
  const [attempts, setAttempts] = useState<Record<string, number>>({});
  const status = statuses[currentKey] || 'loading';
  const attempt = attempts[currentKey] || 0;
  statusRef.current = status;

  // Fade the viewer chrome and backdrop while the image is pulled down.
  const setDismissDrag = useCallback((next: { x: number; y: number }) => {
    setDismiss(next);
    const viewer = stageRef.current?.closest<HTMLElement>('.image-viewer');
    const height = stageRef.current?.clientHeight || 1;
    viewer?.style.setProperty('--viewer-dismiss', String(Math.min(1, Math.max(0, next.y) / (height * 0.5))));
  }, []);

  const setImageStatus = useCallback((key: string, next: ImageStatus) => {
    setStatuses((previous) => previous[key] === next ? previous : { ...previous, [key]: next });
  }, []);

  // Keep preloaded image nodes alive; only reset the interaction when selection changes.
  // Disable the track transition before paint so completing a swipe never animates back.
  useLayoutEffect(() => {
    if (transitionTimer.current) clearTimeout(transitionTimer.current);
    const capturedPointers = [...pointers.current.keys()];
    pointers.current.clear();
    gesture.current = null;
    for (const id of capturedPointers) {
      if (stageRef.current?.hasPointerCapture(id)) stageRef.current.releasePointerCapture(id);
    }
    lastTap.current.time = 0;
    transformRef.current = INITIAL_TRANSFORM;
    setTransform(INITIAL_TRANSFORM);
    setOffset(0);
    setDismissDrag({ x: 0, y: 0 });
    setDragging(false);
    setSettling(false);
    setAnimateSwipe(false);
  }, [currentKey, setDismissDrag]);

  const updateTransform = useCallback((next: ImageTransform) => {
    const stage = stageRef.current;
    const img = imageRef.current;
    const bounded = stage && img ? constrainTransform(next, { width: img.offsetWidth, height: img.offsetHeight }, { width: stage.clientWidth, height: stage.clientHeight }) : INITIAL_TRANSFORM;
    transformRef.current = bounded;
    setTransform(bounded);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() => updateTransform(transformRef.current));
    observer.observe(stage);
    return () => {
      observer.disconnect();
      if (transitionTimer.current) clearTimeout(transitionTimer.current);
    };
  }, [updateTransform]);

  // PC zoom: mouse wheel, trackpad pinch (ctrl+wheel in Chromium/Firefox, gesture events in Safari).
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || isSticker) return;
    const zoomBy = (factor: number, clientX: number, clientY: number, base = transformRef.current) => {
      if (statusRef.current !== 'ready') return;
      const rect = stage.getBoundingClientRect();
      const anchor = { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
      updateTransform(pinchTransform(base, anchor, anchor, (transformRef.current.scale * factor) / base.scale));
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
      zoomBy(Math.exp(-Math.max(-100, Math.min(100, delta)) * (event.ctrlKey ? 0.01 : 0.002)), event.clientX, event.clientY);
    };
    let gestureBase = INITIAL_TRANSFORM;
    const onGestureStart = (event: Event) => { event.preventDefault(); gestureBase = transformRef.current; };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      // iOS also fires these for touch pinches, which pointer events already handle.
      if (pointers.current.size) return;
      const gesture = event as GestureEventLike;
      const rect = stage.getBoundingClientRect();
      const anchor = { x: gesture.clientX - rect.left - rect.width / 2, y: gesture.clientY - rect.top - rect.height / 2 };
      if (statusRef.current === 'ready') updateTransform(pinchTransform(gestureBase, anchor, anchor, gesture.scale));
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('gesturestart', onGestureStart);
    stage.addEventListener('gesturechange', onGestureChange);
    return () => {
      stage.removeEventListener('wheel', onWheel);
      stage.removeEventListener('gesturestart', onGestureStart);
      stage.removeEventListener('gesturechange', onGestureChange);
    };
  }, [isSticker, updateTransform]);

  // A cached image can finish loading before React attaches its load listener.
  useLayoutEffect(() => {
    if (imageRef.current?.complete) setImageStatus(currentKey, imageRef.current.naturalWidth ? 'ready' : 'error');
  }, [currentKey, attempt, setImageStatus]);

  const localPoint = (point: Point) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return { x: point.x - rect.left - rect.width / 2, y: point.y - rect.top - rect.height / 2 };
  };

  const saveImage = () => {
    const src = imageRef.current?.currentSrc;
    if (!src || status !== 'ready') return;
    const link = document.createElement('a');
    link.href = src;
    link.download = images[currentIndex].name || '';
    // Browsers may open cross-origin photos instead of downloading them.
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
  };

  const zoomAt = (point?: Point) => {
    if (status !== 'ready') return;
    const zoom = transformRef.current;
    const anchor = point ? localPoint(point) : { x: 0, y: 0 };
    updateTransform(zoom.scale > 1 ? INITIAL_TRANSFORM : pinchTransform(zoom, anchor, anchor, 2));
  };

  const beginGesture = () => {
    const points = [...pointers.current.values()];
    if (!points.length) { gesture.current = null; return; }
    const two = points.length > 1;
    const point = two ? { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 } : points[0];
    gesture.current = {
      kind: two ? 'pinch' : transformRef.current.scale > 1 ? 'pan' : 'swipe',
      start: point, latest: point, transform: transformRef.current,
      distance: two ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0,
      time: performance.now(), moved: two, axis: ''
    };
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (isSticker || settling || (event.pointerType === 'mouse' && event.button !== 0) || (event.target as Element).closest('button')) return;
    // Touch already captures on the image. Keep it as the native long-press target.
    if (event.pointerType !== 'touch') event.currentTarget.setPointerCapture(event.pointerId);
    pointerType.current = event.pointerType;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    setDragging(true);
    setAnimateSwipe(false);
    setOffset(0);
    beginGesture();
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const active = gesture.current;
    const points = [...pointers.current.values()];
    if (active.kind === 'pinch' && points.length > 1) {
      const midpoint = { x: (points[0].x + points[1].x) / 2, y: (points[0].y + points[1].y) / 2 };
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      if (status === 'ready') updateTransform(pinchTransform(active.transform, localPoint(active.start), localPoint(midpoint), distance / Math.max(active.distance, 1)));
      return;
    }
    active.latest = points[0];
    const dx = active.latest.x - active.start.x;
    const dy = active.latest.y - active.start.y;
    if (Math.hypot(dx, dy) > 8) active.moved = true;
    if (active.kind === 'pan') {
      updateTransform({ ...active.transform, x: active.transform.x + dx, y: active.transform.y + dy });
      return;
    }
    if (!active.axis && active.moved) active.axis = dy > 0 && Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    if (active.axis === 'y') {
      setDismissDrag({ x: dx * 0.6, y: Math.max(0, dy) });
    } else if (active.axis === 'x') {
      const atEdge = (dx > 0 && currentIndex === 0) || (dx < 0 && currentIndex === images.length - 1);
      setOffset(dx * (atEdge ? 0.22 : 1));
    }
  };

  const endPointer = (event: PointerEvent<HTMLDivElement>, cancelled = false) => {
    if (!pointers.current.has(event.pointerId)) return;
    const active = gesture.current;
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (pointers.current.size) {
      beginGesture();
      // Lifting one finger after a pinch must never turn into a page swipe or tap.
      if (gesture.current) { gesture.current.kind = 'pan'; gesture.current.moved = true; }
      return;
    }
    gesture.current = null;
    setDragging(false);
    setAnimateSwipe(true);
    if (!active || cancelled) { setOffset(0); setDismissDrag({ x: 0, y: 0 }); return; }
    const dx = event.clientX - active.start.x;
    const dy = event.clientY - active.start.y;
    if (active.axis === 'y') {
      const fast = dy / Math.max(performance.now() - active.time, 1) > 0.6 && dy > 40;
      if (dy > Math.min(DISMISS_DISTANCE, stageRef.current!.clientHeight * 0.2) || fast) { onClose(); return; }
      setDismissDrag({ x: 0, y: 0 });
      return;
    }
    const direction = active.kind === 'swipe' && active.axis === 'x' ? swipeDirection(dx, dy, performance.now() - active.time, stageRef.current!.clientWidth) : 0;
    const next = images[currentIndex + direction];
    if (direction && next) {
      setSettling(true);
      setOffset(-direction * stageRef.current!.clientWidth);
      const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180;
      transitionTimer.current = setTimeout(() => onSelect(next.id), duration);
      return;
    }
    setOffset(0);
    if (!active.moved && Math.hypot(dx, dy) < 8 && event.pointerType === 'touch') {
      const now = performance.now();
      if (now - lastTap.current.time < 300 && Math.hypot(event.clientX - lastTap.current.x, event.clientY - lastTap.current.y) < 30) {
        zoomAt({ x: event.clientX, y: event.clientY });
        lastTap.current.time = 0;
      } else lastTap.current = { time: now, x: event.clientX, y: event.clientY };
    } else lastTap.current.time = 0;
  };

  return (
    <div className="image-viewer-canvas">
      <div
        ref={stageRef}
        className={`image-viewer-stage${dragging ? ' is-dragging' : ''}${transform.scale > 1 ? ' is-zoomed' : ''}`}
        aria-label={isSticker ? '表情预览' : '图片区域，长按保存，左右滑动切换，下滑关闭，双击、滚轮或双指缩放'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => endPointer(event)}
        onPointerCancel={(event) => endPointer(event, true)}
        onLostPointerCapture={(event) => endPointer(event, true)}
        onDoubleClick={(event) => { if (!isSticker && pointerType.current !== 'touch') zoomAt({ x: event.clientX, y: event.clientY }); }}
      >
        <div className="image-viewer-track" style={{ transform: `translate3d(${offset}px, 0, 0)`, transition: animateSwipe && !dragging ? undefined : 'none' }}>
          {[-1, 0, 1].map((relative) => {
            const item = images[currentIndex + relative];
            if (!item) return null;
            const key = imageKey(item);
            return (
              <div key={key} className="image-viewer-slide" style={{ left: `${relative * 100}%` }} aria-hidden={relative !== 0 || undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  key={attempts[key] || 0}
                  ref={relative === 0 ? imageRef : undefined}
                  src={item.url}
                  alt={relative === 0 ? item.name || `图片 ${currentIndex + 1}` : ''}
                  draggable={false}
                  className="image-viewer-image"
                  style={{ transform: relative === 0 ? (dismiss.y || dismiss.x ? `translate3d(${dismiss.x}px, ${dismiss.y}px, 0) scale(${Math.max(0.6, 1 - dismiss.y / 800)})` : `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`) : undefined, opacity: statuses[key] === 'ready' ? 1 : 0 }}
                  onLoad={() => setImageStatus(key, 'ready')}
                  onError={() => setImageStatus(key, 'error')}
                />
              </div>
            );
          })}
        </div>
        {status === 'loading' && <div className="image-viewer-status" role="status" aria-label="正在加载图片"><LoadingOutlined spin /></div>}
        {status === 'error' && <div className="image-viewer-status" role="alert"><PictureOutlined /><span>图片暂时无法加载</span><Button variant="ghost" type="button" onClick={() => { setImageStatus(currentKey, 'loading'); setAttempts((previous) => ({ ...previous, [currentKey]: attempt + 1 })); }}><ReloadOutlined />重新加载</Button></div>}
      </div>
      {!isSticker && <div className="image-viewer-zoom" role="group" aria-label="图片操作">
        <Button variant="ghost" size="sm" type="button" iconOnly aria-label="缩小图片" disabled={transform.scale <= 1 || status !== 'ready'} onClick={() => updateTransform({ ...transformRef.current, scale: transformRef.current.scale - 0.5 })}><ZoomOutOutlined /></Button>
        <Button variant="ghost" size="sm" type="button" className="image-viewer-scale" aria-label="恢复适合屏幕" disabled={status !== 'ready'} onClick={() => updateTransform(INITIAL_TRANSFORM)}>{Math.round(transform.scale * 100)}%</Button>
        <Button variant="ghost" size="sm" type="button" iconOnly aria-label="放大图片" disabled={transform.scale >= 4 || status !== 'ready'} onClick={() => updateTransform({ ...transformRef.current, scale: transformRef.current.scale + 0.5 })}><ZoomInOutlined /></Button>
        <Button variant="ghost" size="sm" icon={<DownloadOutlined />} aria-label="保存图片" disabled={status !== 'ready'} onClick={saveImage}>保存</Button>
      </div>}
    </div>
  );
}

export function ImageViewer({ images, currentIndex, onSelect, onClose, title = '图片预览', variant = 'photo' }: Props) {
  const isSticker = variant === 'sticker';
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const thumbnailsRef = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const [overview, setOverview] = useState(false);
  const current = images[currentIndex];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const bodyOverflow = document.body.style.overflow;
    const bodyPadding = document.body.style.paddingRight;
    const htmlOverflow = document.documentElement.style.overflow;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    if (scrollbar > 0) document.body.style.paddingRight = `${parseFloat(getComputedStyle(document.body).paddingRight) + scrollbar}px`;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    dialog.showModal();
    // Focus the title instead of a control on open; keyboard navigation remains visible.
    titleRef.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      document.body.style.overflow = bodyOverflow;
      document.body.style.paddingRight = bodyPadding;
      document.documentElement.style.overflow = htmlOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Capture Escape before the profile's underlying AntD detail modal sees it.
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (overview) setOverview(false); else onClose();
      } else if (!overview && !event.altKey && !event.ctrlKey && !event.metaKey && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        const index = event.key === 'Home' ? 0 : event.key === 'End' ? images.length - 1 : currentIndex + (event.key === 'ArrowRight' ? 1 : -1);
        if (images[index]) onSelect(images[index].id);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [currentIndex, images, onClose, onSelect, overview]);

  useEffect(() => {
    const strip = thumbnailsRef.current;
    const selected = strip?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!strip || !selected) return;
    strip.scrollTo({ left: selected.offsetLeft - strip.clientWidth / 2 + selected.clientWidth / 2, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [currentIndex, overview]);

  return createPortal(
    <dialog ref={dialogRef} className={`image-viewer${isSticker ? ' is-sticker' : ''}`} aria-labelledby={headingId} aria-modal="true" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => {
      event.stopPropagation();
      if (isSticker && event.target === event.currentTarget) {
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
      }
    }} onKeyDown={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        // Portal events bubble to hosts such as chat, which suppress context menus.
        if (!isSticker && event.target instanceof HTMLImageElement) event.stopPropagation();
      }}
    >
      <header className="image-viewer-header">
        <div ref={titleRef} tabIndex={-1} className="image-viewer-title"><span id={headingId}>{title}</span>{!isSticker && <span className="image-viewer-counter" aria-live="polite" aria-atomic="true"><b>{currentIndex + 1}</b><span>/</span>{images.length}</span>}</div>
        <Button variant="ghost" type="button" iconOnly className="image-viewer-close" aria-label={isSticker ? '关闭表情预览' : '关闭图片预览'} title="关闭 (Esc)" onClick={onClose}><CloseOutlined /></Button>
      </header>

      {overview ? (
        <div className="image-viewer-overview" role="group" aria-label="全部图片">
          <div className="image-viewer-overview-heading"><h2>全部图片</h2></div>
          <div className="image-viewer-overview-grid">
            {images.map((item, index) => (
              <Button variant={index === currentIndex ? 'primary' : 'ghost'} key={item.id} type="button" aria-label={`查看第 ${index + 1} 张大图`} aria-current={index === currentIndex ? 'true' : undefined} onClick={() => { onSelect(item.id); setOverview(false); }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt={item.name || `图片 ${index + 1}`} loading="lazy" draggable={false} />
                <span>{String(index + 1).padStart(2, '0')}</span>
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <div className="image-viewer-main">
          <ImageStage images={images} currentIndex={currentIndex} onSelect={onSelect} onClose={onClose} variant={variant} />
          {images.length > 1 && <>
            <Button variant="ghost" type="button" className="image-viewer-arrow is-previous" size="lg" iconOnly aria-label="上一张图片" title="上一张 (←)" disabled={currentIndex === 0} onClick={() => onSelect(images[currentIndex - 1].id)}><LeftOutlined /></Button>
            <Button variant="ghost" type="button" className="image-viewer-arrow is-next" size="lg" iconOnly aria-label="下一张图片" title="下一张 (→)" disabled={currentIndex === images.length - 1} onClick={() => onSelect(images[currentIndex + 1].id)}><RightOutlined /></Button>
          </>}
        </div>
      )}

      {isSticker ? <p className="image-viewer-sticker-name">{current.name}</p> : <footer className="image-viewer-footer">
        {!overview && images.length > 1 && (
          <div ref={thumbnailsRef} className="image-viewer-thumbnails" role="group" aria-label="图片快速预览">
            {images.map((item, index) => (
              <Button variant={index === currentIndex ? 'primary' : 'ghost'} key={item.id} type="button" aria-label={`切换到第 ${index + 1} 张图片`} aria-current={index === currentIndex ? 'true' : undefined} onClick={() => onSelect(item.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.url} alt="" draggable={false} loading="lazy" />
                <span>{index + 1}</span>
              </Button>
            ))}
          </div>
        )}
        <div className="image-viewer-bottom">
          <p className="image-viewer-desktop-hint">Esc 关闭</p>
          {images.length > 1 && <div className="image-viewer-modes" role="group" aria-label="图片查看模式">
            <Button variant="ghost" type="button" aria-pressed={!overview} onClick={() => setOverview(false)}><PictureOutlined />大图</Button>
            <Button variant="ghost" type="button" aria-pressed={overview} onClick={() => setOverview(true)}><AppstoreOutlined />总览</Button>
          </div>}
          <span className="image-viewer-file-name" title={current.name}>{current.name}</span>
        </div>
      </footer>}
    </dialog>,
    document.body
  );
}
