import { useCallback, useEffect, useState } from 'react';

type ScreenDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitExitFullscreen?: () => void;
};

export function useViewing(autoHide: boolean) {
  const [fullscreen, setFullscreen] = useState(false);
  const [visible, setVisible] = useState(true);
  const [activity, setActivity] = useState(0);
  useEffect(() => {
    const doc = document as ScreenDocument;
    const sync = () => setFullscreen(!!(doc.fullscreenElement || doc.webkitFullscreenElement));
    sync();
    doc.addEventListener('fullscreenchange', sync);
    doc.addEventListener('webkitfullscreenchange', sync);
    return () => {
      doc.removeEventListener('fullscreenchange', sync);
      doc.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);
  useEffect(() => {
    if (!visible || !autoHide) return;
    const timer = window.setTimeout(() => setVisible(false), 4200);
    return () => clearTimeout(timer);
  }, [visible, autoHide, activity]);

  // Fullscreen must start in the click handler. Embedded browsers may only
  // allow a viewport-sized stage, so playback never waits for this request.
  function enter() {
    reveal();
    if (fullscreen) return;
    const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
    try {
      if (root.requestFullscreen) void root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      else root.webkitRequestFullscreen?.();
    } catch {
      /* Keep the fixed stage. */
    }
  }
  function exit() {
    const doc = document as ScreenDocument;
    if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => {});
    else doc.webkitExitFullscreen?.();
  }
  const reveal = useCallback(() => {
    setVisible(true);
    setActivity(v => v + 1);
  }, []);
  return { fullscreen, enter, exit, visible, reveal, toggle: () => setVisible(v => !v) };
}
