'use client';

import { Button } from '@/components/ui/button';
import { useCallback, useState } from 'react';
import type { MomentMedia } from '../types';
import { ImageViewer } from '@/components/image-viewer/ImageViewer';
import { VideoPlayer } from '@/components/video-player/VideoPlayer';
import { MomentImageStrip } from './MomentImageStrip';
import './moment-media.css';

type Props = {
  media: MomentMedia[];
  immersive?: boolean;
};

export function MomentMediaView({ media, immersive = false }: Props) {
  const images = media.filter((item) => item.type === 'image');
  const videos = media.filter((item) => item.type === 'video');
  // Keep an open preview on the same image when a refreshed list changes order.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selectedIndex = images.findIndex((item) => item.id === selectedId);

  const closePreview = useCallback(() => {
    setSelectedId(null);
  }, []);

  if (!media.length) return null;

  return (
    <div className={`moment-media-view${immersive ? ' moment-media-view-immersive' : ''}`} role="region" aria-label="星语图片与视频">
      {images.length > 0 && !immersive && <MomentImageStrip images={images} label="星语图片" onOpen={setSelectedId} />}
      {images.length > 0 && immersive && (
        <div className="moment-media-grid" data-count={images.length} data-layout="natural" role="group" aria-label={`共 ${images.length} 张图片，点击可查看大图`}>
          {images.map((item, index) => (
            <Button variant="ghost" data-ui-surface
              key={item.id}
              type="button" className="moment-media-tile"
              aria-label={`查看第 ${index + 1} 张图片，共 ${images.length} 张${item.name ? `：${item.name}` : ''}`}
              aria-haspopup="dialog"
              onClick={() => setSelectedId(item.id)}
            >
              {/* 详情页按原始比例纵向排列。 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.url} alt={item.name || `星语图片 ${index + 1}`} className="moment-media-image" loading="lazy" decoding="async" />
            </Button>
          ))}
        </div>
      )}
      {selectedIndex >= 0 && (
        <ImageViewer images={images} currentIndex={selectedIndex} onSelect={setSelectedId} onClose={closePreview} title="星河影像" />
      )}
      {videos.length > 0 && (
        <div className="moment-media-video-list">
          {videos.map((item, index) => (
            <VideoPlayer
              key={item.id}
              src={item.url}
              className="moment-media-video"
              label={`星语视频 ${index + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
