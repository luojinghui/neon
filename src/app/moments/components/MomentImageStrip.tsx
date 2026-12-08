'use client';

import { Icon } from '@/components/ui/icon';
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import './moment-image-strip.css';

export type StripImage = { id: string; url: string; name?: string; alt?: string };

type Props = {
  images: StripImage[];
  /** Accessible name for the group, e.g. “星语图片”. */
  label: string;
  onOpen: (id: string) => void;
};

// Extreme panoramas / long screenshots are letterboxed inside this range instead of becoming slivers.
const MIN_RATIO = 0.5;
const MAX_RATIO = 2.2;
const FALLBACK_RATIO = 0.8;
const clampRatio = (ratio: number) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, ratio));

/**
 * Feed image presentation: one image keeps its natural shape; several images become a
 * horizontal, snap-scrolling strip where every slide keeps its own aspect ratio and only
 * loads once it is close to the visible part of the strip.
 */
export function MomentImageStrip({ images, label, onOpen }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState<Record<string, boolean>>({});
  const [failed, setFailed] = useState<Record<string, number>>({});
  const [nearby, setNearby] = useState<Record<string, boolean>>(() => Object.fromEntries(images.slice(0, 2).map((item) => [item.id, true])));
  const [active, setActive] = useState(0);
  const [edges, setEdges] = useState({ start: true, end: images.length <= 1 });
  const single = images.length === 1;

  // Preload one strip-width ahead in both directions so swiping never shows an empty slide.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || single || typeof IntersectionObserver === 'undefined') {
      setNearby(Object.fromEntries(images.map((item) => [item.id, true])));
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      const seen = entries.filter((entry) => entry.isIntersecting).map((entry) => (entry.target as HTMLElement).dataset.id || '');
      if (seen.length) setNearby((current) => (seen.every((id) => current[id]) ? current : { ...current, ...Object.fromEntries(seen.map((id) => [id, true])) }));
    }, { root: track, rootMargin: '0px 100% 0px 100%' });
    Array.from(track.children).forEach((child) => observer.observe(child));
    return () => observer.disconnect();
  }, [images, single]);

  const syncPosition = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const slides = Array.from(track.children) as HTMLElement[];
    const left = track.scrollLeft;
    let nearest = 0;
    slides.forEach((slide, index) => {
      if (Math.abs(slide.offsetLeft - track.offsetLeft - left) < Math.abs(slides[nearest].offsetLeft - track.offsetLeft - left)) nearest = index;
    });
    const atEnd = left + track.clientWidth >= track.scrollWidth - 2;
    setActive(atEnd ? slides.length - 1 : nearest);
    setEdges({ start: left <= 2, end: atEnd });
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track || single) return undefined;
    let frame = 0;
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; syncPosition(); });
    };
    track.addEventListener('scroll', onScroll, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(onScroll);
    observer?.observe(track);
    syncPosition();
    return () => {
      track.removeEventListener('scroll', onScroll);
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [single, syncPosition, images.length]);

  const scrollToIndex = (index: number) => {
    const track = trackRef.current;
    const slide = track?.children[Math.max(0, Math.min(images.length - 1, index))] as HTMLElement | undefined;
    if (!track || !slide) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: slide.offsetLeft - track.offsetLeft, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    scrollToIndex(active + (event.key === 'ArrowRight' ? 1 : -1));
  };

  if (!images.length) return null;

  return (
    <div className={`moment-strip${single ? ' is-single' : ''}`} role="group" aria-roledescription={single ? undefined : '图片轮播'} aria-label={`${label}，共 ${images.length} 张，点击查看大图`}>
      <div ref={trackRef} className="moment-strip-track" tabIndex={single ? undefined : 0} onKeyDown={single ? undefined : onKeyDown}>
        {images.map((item, index) => {
          const ratio = ratios[item.id];
          const retry = failed[item.id] || 0;
          const isFailed = retry < 0;
          return (
            <button
              key={item.id}
              type="button"
              data-id={item.id}
              className={`moment-strip-slide${loaded[item.id] ? ' is-loaded' : ''}${isFailed ? ' is-failed' : ''}`}
              style={{ '--slide-ratio': clampRatio(ratio || FALLBACK_RATIO) } as CSSProperties}
              aria-label={`查看第 ${index + 1} 张图片，共 ${images.length} 张${item.alt || item.name ? `：${item.alt || item.name}` : ''}`}
              aria-haspopup="dialog"
              onClick={(event) => {
                if (isFailed) {
                  event.stopPropagation();
                  setFailed((current) => ({ ...current, [item.id]: Math.abs(current[item.id] || 0) + 1 }));
                  return;
                }
                onOpen(item.id);
              }}
            >
              {isFailed ? (
                <span className="moment-strip-error"><Icon name="reload" />加载失败，点击重试</span>
              ) : nearby[item.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={retry}
                  src={item.url}
                  alt={item.alt || item.name || `星语图片 ${index + 1}`}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  draggable={false}
                  onLoad={(event) => {
                    const { naturalWidth, naturalHeight } = event.currentTarget;
                    if (naturalWidth && naturalHeight) setRatios((current) => ({ ...current, [item.id]: naturalWidth / naturalHeight }));
                    setLoaded((current) => ({ ...current, [item.id]: true }));
                  }}
                  onError={() => setFailed((current) => ({ ...current, [item.id]: -Math.max(1, Math.abs(current[item.id] || 0)) }))}
                />
              ) : null}
            </button>
          );
        })}
      </div>
      {!single && (
        <>
          <span className="moment-strip-counter" aria-live="polite">{active + 1}/{images.length}</span>
          <button type="button" className="moment-strip-nav is-prev" aria-label="上一张" disabled={edges.start} onClick={() => scrollToIndex(active - 1)}><Icon name="left" /></button>
          <button type="button" className="moment-strip-nav is-next" aria-label="下一张" disabled={edges.end} onClick={() => scrollToIndex(active + 1)}><Icon name="right" /></button>
          {images.length <= 9 && (
            <span className="moment-strip-dots" aria-hidden>
              {images.map((item, index) => <i key={item.id} className={index === active ? 'is-active' : undefined} />)}
            </span>
          )}
        </>
      )}
    </div>
  );
}
