'use client';

import { useEffect } from 'react';

// Safari can ignore viewport scale limits. Cancel only native zoom defaults:
// image viewers and drawing surfaces still receive the original gestures.
export function PageZoomGuard() {
  useEffect(() => {
    const prevent = (event: Event) => {
      if (event.cancelable) event.preventDefault();
    };
    const pinch = (event: TouchEvent) => {
      if (event.touches.length > 1) prevent(event);
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) prevent(event);
    };
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && ['+', '=', '-', '0'].includes(event.key)) prevent(event);
    };
    const options = { passive: false, capture: true };
    document.addEventListener('gesturestart', prevent, options);
    document.addEventListener('gesturechange', prevent, options);
    document.addEventListener('touchmove', pinch, options);
    document.addEventListener('wheel', wheel, options);
    document.addEventListener('keydown', shortcut, true);
    return () => {
      document.removeEventListener('gesturestart', prevent, true);
      document.removeEventListener('gesturechange', prevent, true);
      document.removeEventListener('touchmove', pinch, true);
      document.removeEventListener('wheel', wheel, true);
      document.removeEventListener('keydown', shortcut, true);
    };
  }, []);
  return null;
}
