import { useEffect, useRef, useState, type RefObject } from 'react';
import { SkyRecorder } from './recording';
import { duration } from './show';
import type { player } from './player';
import type { Sound } from './sound';

type Result = { file: File; url: string; resume: boolean };

export function useRecording(
  canvas: RefObject<HTMLCanvasElement | null>,
  engine: RefObject<ReturnType<typeof player> | null>,
  audio: Sound,
  time: number | null
) {
  const active = useRef<SkyRecorder | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    const hide = () => {
      if (document.hidden) active.current?.stop();
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      active.current?.stop();
      active.current = null;
    };
  }, []);
  useEffect(() => {
    if (time === duration || time === null) active.current?.stop();
  }, [time]);
  useEffect(() => {
    if (!result) return;
    return () => URL.revokeObjectURL(result.url);
  }, [result]);
  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(''), 3800);
    return () => clearTimeout(timer);
  }, [error]);

  async function start(live: boolean, audible: boolean, song?: AudioBuffer) {
    if (!engine.current || !canvas.current || active.current || result) return;
    if (!SkyRecorder.supported()) {
      setError('当前浏览器无法录制，请使用新版 Safari 或 Chrome');
      return;
    }
    setError('');
    if (audible) audio.unlock();
    const recorder = new SkyRecorder(canvas.current, audible ? audio.stream : null);
    const restore = engine.current.capture(live, song);
    active.current = recorder;
    setCapturing(true);
    try {
      const { file } = await recorder.start();
      if (active.current !== recorder) return;
      const url = URL.createObjectURL(file);
      setResult({ file, url, resume: restore() });
    } catch (e) {
      if (active.current !== recorder) return;
      if (restore()) engine.current?.toggle();
      setError(e instanceof Error ? e.message : '录制失败，请重试');
    } finally {
      if (active.current === recorder) {
        active.current = null;
        setCapturing(false);
      }
    }
  }
  function close() {
    if (result?.resume) engine.current?.toggle();
    setResult(undefined);
    setError('');
  }
  function save() {
    if (!result) return;
    try {
      SkyRecorder.download(result.file);
    } catch {
      setError('保存失败，请重试');
    }
  }
  async function share() {
    if (sharing || !result) return;
    setSharing(true);
    try {
      await SkyRecorder.share(result.file);
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) setError('系统分享不可用，请先保存');
    } finally {
      setSharing(false);
    }
  }
  return {
    capturing, start, stop: () => active.current?.stop(), error, result, close, save, share, sharing,
    canShare: !!result && SkyRecorder.canShare(result.file)
  };
}
