import { useRef, type CSSProperties, type ReactNode } from 'react';

// Touch and trackpads use native scrolling. Dragging with a mouse must not open a slide.
export function MediaStrip({ single, albumHeight, children }: { single: boolean; albumHeight?: string; children: ReactNode }) {
  const drag = useRef<{ x: number; left: number; moving: boolean } | null>(null);
  return (
    <div
      className={albumHeight ? 'star-strip star-album' : 'star-strip chat-scrollbar'}
      style={albumHeight ? { '--album-height': albumHeight } as CSSProperties : undefined}
      data-single={single}
      role="group"
      aria-label="星语图片与视频"
      onDragStart={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        drag.current = null;
        const node = event.currentTarget;
        if (
          event.pointerType === 'mouse' &&
          event.button === 0 &&
          node.scrollWidth > node.clientWidth &&
          !(event.target as HTMLElement).closest('input,.video-player-controls')
        ) {
          drag.current = { x: event.clientX, left: node.scrollLeft, moving: false };
        }
      }}
      onPointerMove={(event) => {
        const state = drag.current;
        if (!state || !event.buttons) return;
        const dx = event.clientX - state.x;
        if (!state.moving && Math.abs(dx) < 5) return;
        if (!state.moving) event.currentTarget.setPointerCapture(event.pointerId);
        state.moving = true;
        event.currentTarget.scrollLeft = state.left - dx;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onClickCapture={(event) => {
        if (drag.current?.moving && event.detail) {
          event.preventDefault();
          event.stopPropagation();
        }
        drag.current = null;
      }}
    >
      {children}
    </div>
  );
}
