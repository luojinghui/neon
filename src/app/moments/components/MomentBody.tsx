'use client';

import { MediaStrip } from './MediaStrip';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { LinkifiedText } from '@/components/LinkifiedText';
import { ImageViewer } from '@/components/image-viewer/ImageViewer';
import { VideoPlayer } from '@/components/video-player/VideoPlayer';
import { orderedContent, type ContentBlock } from '../blockDraft';
import type { Moment, MomentMedia } from '../types';
import './moment-layout.css';

// Size a whole photo row from its widest image, so mixed orientations share a
// baseline without cropping. Container units follow the card, including in two columns.
function albumHeight(group: MomentMedia[], ratios: Record<string, number>) {
  if (group.length < 2 || group.some(item => item.type !== 'image')) return undefined;
  const widest = Math.max(...group.map(item => ratios[item.url] || 0)) || 1;
  const width = widest < 0.9 ? 56 : widest <= 1.1 ? 72 : 88;
  return `${width / widest}cqi`;
}

export function MomentBody({ moment, content }: { moment?: Pick<Moment, 'blocks' | 'text' | 'media'>; content?: ContentBlock[] }) {
  const blocks = content ?? (moment ? orderedContent(moment) : []);
  const images = blocks.filter((b): b is MomentMedia => b.type === 'image');
  const [ratios, setRatios] = useState<Record<string, number>>({});
  const [selected, select] = useState('');
  const groups: (string | MomentMedia[])[] = [];
  for (const b of blocks) {
    if (b.type === 'text') {
      if (b.text.trim()) groups.push(b.text);
    } else {
      const last = groups.at(-1);
      if (Array.isArray(last)) last.push(b);
      else groups.push([b]);
    }
  }
  const index = images.findIndex((b) => b.id === selected);
  return (
    <>
      {groups.map((g, i) =>
        typeof g === 'string' ? (
          <p key={i}>
            <LinkifiedText content={g} />
          </p>
        ) : (
          <MediaStrip key={g[0].id} single={g.length === 1} albumHeight={albumHeight(g, ratios)}>
            {g.map((item) =>
              item.type === 'video' ? (
                <VideoPlayer key={item.id} className="star-video" src={item.url} label="星语视频" />
              ) : (
                <span className="star-photo" key={item.id} style={{ aspectRatio: ratios[item.url] }}>
                  <Button
                    variant="ghost"
                    data-ui-surface
                    aria-label={`查看第 ${images.indexOf(item) + 1} 张图片，共 ${images.length} 张`}
                    onClick={() => select(item.id)}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={('alt' in item && typeof item.alt === 'string' && item.alt) || item.name || '星语图片'}
                      loading="lazy"
                      decoding="async"
                      onLoad={g.length === 1 ? undefined : (event) => {
                        const { naturalWidth, naturalHeight } = event.currentTarget;
                        if (naturalWidth && naturalHeight) {
                          setRatios(current => ({ ...current, [item.url]: naturalWidth / naturalHeight }));
                        }
                      }}
                    />
                  </Button>
                </span>
              )
            )}
          </MediaStrip>
        )
      )}
      {index >= 0 && <ImageViewer title="星河影像" images={images} currentIndex={index} onSelect={select} onClose={() => select('')} />}
    </>
  );
}
