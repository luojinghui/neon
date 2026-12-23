'use client';

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { canvasToBlob } from '../poster';
import { createSmileDetector, type SmileDetector } from '../smileDetector';
import styles from './camera.module.css';

type CameraProps = {
  onClose: () => void;
  onCapture: (file: File) => void;
  onAlbum: () => void;
  onNative: () => void;
};

type Lens = 'user' | 'environment';

function stop(stream?: MediaStream) {
  stream?.getTracks().forEach((track) => track.stop());
}

export default function Camera({ onClose, onCapture, onAlbum, onNative }: CameraProps) {
  // The modal portal mounts after the first render.
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [request, setRequest] = useState<{ lens: Lens }>({ lens: 'user' });
  const [active, setActive] = useState<Lens>();
  const [error, setError] = useState('');
  const [hint, setHint] = useState('');
  const [delay, setDelay] = useState(0);
  const [smile, setSmile] = useState(false);
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const shooting = useRef(false);

  useEffect(() => {
    if (!video) return;
    let stale = false;
    let stream: MediaStream | undefined;
    const release = () => {
      stale = true;
      stop(stream);
      video.srcObject = null;
    };
    function fail(reason: string) {
      if (stale) return;
      release();
      setCount(0);
      setActive(undefined);
      setError(reason);
    }
    function visibility() {
      if (document.hidden) fail('相机已暂停');
    }
    async function connect(target: HTMLVideoElement) {
      if (!navigator.mediaDevices?.getUserMedia) return fail('浏览器不支持取景');
      const rear = request.lens === 'environment';
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: rear ? { exact: 'environment' } : 'user', width: { ideal: 1440 }, height: { ideal: 1440 } },
          audio: false
        });
        if (stale) return stop(stream);
        const track = stream.getVideoTracks()[0];
        track.onended = () => fail('摄像头已断开');
        target.srcObject = stream;
        await target.play();
        if (stale) return;
        setActive((track.getSettings().facingMode ?? request.lens) === 'environment' ? 'environment' : 'user');
      } catch (reason) {
        const denied = reason instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(reason.name);
        fail(denied ? '请允许使用摄像头' : rear ? '后置摄像头不可用' : '摄像头暂不可用');
      }
    }
    setActive(undefined);
    setHint('');
    setError('');
    document.addEventListener('visibilitychange', visibility);
    const hide = () => fail('相机已暂停');
    window.addEventListener('pagehide', hide);
    void connect(video);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', hide);
      release();
    };
  }, [video, request]);

  const startCountdown = useEffectEvent(() => {
    setSmile(false);
    setHint('');
    setCount(delay || 3);
  });

  // Only load face-tracking resources after the user opts in.
  useEffect(() => {
    if (!active || !video || !smile || count || busy) return;
    let stale = false;
    let detector: SmileDetector | undefined;
    let timer = 0;
    let since = 0;
    const unavailable = () => {
      if (stale) return;
      setSmile(false);
      setHint('微笑快门不可用');
    };
    setHint('准备中');
    void createSmileDetector().then((model) => {
      if (stale) return model.close();
      detector = model;
      timer = window.setInterval(() => {
        if (video.readyState < 2 || document.hidden) return;
        try {
          const { hasFace, smileScore } = model.detect(video);
          const now = performance.now();
          if (!hasFace || smileScore < 0.48) {
            since = 0;
            setHint(hasFace ? '笑一笑' : '正对镜头');
          } else {
            since ||= now;
            setHint('保持微笑');
            if (now - since >= 600) startCountdown();
          }
        } catch {
          unavailable();
        }
      }, 150);
    }, unavailable);
    return () => {
      stale = true;
      clearInterval(timer);
      detector?.close();
    };
  }, [active, video, smile, count, busy]);

  const capture = useCallback(async () => {
    if (!video || !active || shooting.current || document.hidden) return;
    const stream = video.srcObject;
    if (!stream || !video.videoWidth || video.readyState < 2) {
      setHint('准备中，请稍候');
      return;
    }
    shooting.current = true;
    setBusy(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error();
      if (active === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, 0, 0);
      const blob = await canvasToBlob(canvas, 0.96);
      if (video.srcObject === stream) onCapture(new File([blob], '画镜.jpg', { type: blob.type }));
    } catch {
      setHint('拍照失败，请重试');
    } finally {
      setBusy(false);
      shooting.current = false;
    }
  }, [video, active, onCapture]);

  const timedCapture = useEffectEvent(capture);
  useEffect(() => {
    if (!count || !active) return;
    const timer = window.setTimeout(() => {
      setCount(count - 1);
      if (count === 1) void timedCapture();
    }, 1000);
    return () => clearTimeout(timer);
  }, [count, active]);

  function shutter() {
    setHint('');
    setSmile(false);
    if (count) setCount(0);
    else if (delay) setCount(delay);
    else void capture();
  }

  const locked = !active || !!count || busy;
  return (
    <Modal
      open
      centered
      title="拍照"
      onCancel={onClose}
      footer={null}
      draggable={false}
      styles={{ body: { display: 'flex', flex: 1 }, container: { height: 'min(90dvh, 800px)' } }}
    >
      <div className={styles.camera}>
        <div className={styles.view}>
          <video ref={setVideo} data-mirror={active === 'user'} playsInline muted aria-label="相机取景" />
          {error ? (
            <div className={styles.error}>
              <p role="alert">{error}</p>
              <Button icon={<Icon name="reload" />} onClick={() => setRequest({ lens: 'user' })}>
                {request.lens === 'environment' ? '使用前置镜头' : '重新打开'}
              </Button>
            </div>
          ) : !active ? (
            <span role="status">
              <Icon name="loading" size={28} label="正在开启相机" />
            </span>
          ) : count > 0 ? (
            <strong className={styles.count} role="timer" aria-live="polite">
              {count}
            </strong>
          ) : (
            hint && (
              <p className={styles.hint} role="status">
                {hint}
              </p>
            )
          )}
        </div>
        <div className={styles.controls}>
          {!error && (
            <div className={styles.row}>
              <Button
                variant="ghost"
                disabled={locked}
                aria-label="微笑快门"
                aria-pressed={smile}
                icon={<Icon name="smile" size={20} />}
                onClick={() => {
                  setHint('');
                  setSmile(!smile);
                }}
              >
                微笑
              </Button>
              <Button
                variant="ghost"
                disabled={locked}
                aria-label={delay ? `定时 ${delay} 秒` : '定时'}
                aria-pressed={!!delay}
                icon={<Icon name="clock-circle" size={20} />}
                onClick={() => setDelay(delay === 0 ? 3 : delay === 3 ? 5 : 0)}
              >
                {delay ? `${delay} 秒` : '定时'}
              </Button>
            </div>
          )}
          <div className={styles.row}>
            <Button
              size="lg"
              variant="ghost"
              aria-label="从相册选择"
              disabled={busy}
              icon={<Icon name="picture" size={24} />}
              onClick={onAlbum}
            />
            {error ? (
              <Button size="lg" variant="primary" icon={<Icon name="camera" />} onClick={onNative}>
                系统相机
              </Button>
            ) : (
              <>
                <Button
                  data-pill=""
                  size="lg"
                  variant="primary"
                  loading={busy}
                  disabled={!active}
                  icon={<Icon name={count ? 'close' : 'camera'} size={23} />}
                  onClick={shutter}
                >
                  {count ? '取消' : '拍照'}
                </Button>
                <Button
                  size="lg"
                  variant="ghost"
                  disabled={locked}
                  aria-label="切换前后摄像头"
                  icon={<Icon name="swap" size={24} />}
                  onClick={() => setRequest({ lens: active === 'user' ? 'environment' : 'user' })}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
