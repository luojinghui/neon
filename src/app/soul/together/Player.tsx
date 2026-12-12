/* eslint-disable @next/next/no-img-element -- Local blob URLs must never be sent for server optimization. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Modal } from '@/components/ui/modal';
import { Canvas } from './Canvas';
import { Source } from './Launcher';
import { Catalog } from './Music';
import { clock, download, type Track } from './types';
import type { Command, State } from './useTogether';
import styles from './together.module.css';

function useUrls(files: File[]) {
  const [urls, set] = useState<string[]>([]);
  useEffect(() => {
    const next = files.map((f) => URL.createObjectURL(f));
    set(next);
    return () => next.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);
  return urls;
}
export function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  // The remote filename is untrusted. Pin the extension to the accepted media type.
  const ext = file.type.split('/')[1].replace('x-wav', 'wav');
  download(
    url,
    (file.name.replace(/\.[^.]*$/, '') || 'Neon') +
      '.' +
      (file.type === 'audio/mp4' ? 'm4a' : file.type === 'video/quicktime' ? 'mov' : ext)
  );
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function Player({
  s,
  send,
  full,
  expand
}: {
  s: State;
  send: Command;
  full: boolean;
  expand: (full: boolean) => void;
}) {
  const urls = useUrls(s.blobs);
  const [duration, setDuration] = useState(0),
    [at, setTime] = useState(0),
    [seek, preview] = useState<number | null>(null);
  const [drawing, draw] = useState(false),
    [songbook, open] = useState(false),
    [blocked, unlock] = useState(false);
  const [error, fail] = useState(''),
    [muted, mute] = useState(false);
  const [ratio, size] = useState(16 / 9);
  const [free, detach] = useState<number | null>(null);
  const media = useRef<HTMLVideoElement | HTMLAudioElement | null>(null);
  const picture = useRef<HTMLVideoElement | HTMLImageElement | null>(null);
  const [downloading, downloadBusy] = useState(false);
  const [downloadError, showDownloadError] = useState(false);
  const ready = useRef(-1);
  const album = s.mode === 'album',
    video = s.mode === 'video',
    online = s.mode === 'online',
    both = s.ready === 2;
  const index = free ?? s.index;
  const song: Track | undefined = s.queue[index],
    src = song?.url || urls[index];
  const pb = s.playback;
  const current = () => media.current?.currentTime || 0;
  const play = (playing: boolean, time = current()) => send('playback', { playing, at: time });
  const change = (n: number) => {
    if (free !== null) detach(n);
    else if (n !== s.index) send('change', { index: n });
  };
  const stopDrawing = () => {
    draw(false);
    preview(null);
  };
  const report = () => {
    if (ready.current !== s.epoch) {
      ready.current = s.epoch;
      send('ready');
    }
  };
  useEffect(() => {
    if (!album || !urls.length) return;
    let alive = true;
    // Avoid inflating the whole album into decoded bitmaps at once on phones.
    const checkImages = async () => {
      for (const url of urls) {
        if (!alive) return;
        const img = new Image();
        img.src = url;
        await img.decode();
        img.removeAttribute('src');
      }
    };
    checkImages().then(
      () => {
        if (alive) send('ready');
      },
      () => {
        if (alive) fail('相册有图片无法打开，请重新选择');
      }
    );
    return () => {
      alive = false;
    };
  }, [urls, album, send]);
  useEffect(() => {
    showDownloadError(false);
    stopDrawing();
    unlock(false);
    fail('');
    setTime(0);
    setDuration(0);
  }, [s.epoch]);
  useEffect(() => {
    const el = media.current;
    if (!el || !both) return;
    preview(null);
    unlock(false);
    draw(false);
    let alive = true;
    const due = () => Date.now() + s.offset - pb.time;
    const target = () => Math.min(el.duration || Infinity, pb.at + (pb.playing ? Math.max(0, due()) / 1000 : 0));
    if (!pb.playing) {
      el.pause();
      if (Math.abs(el.currentTime - target()) > 0.01) el.currentTime = target();
      setTime(el.currentTime);
      return;
    }
    const timer = setTimeout(
      () => {
        if (Math.abs(el.currentTime - target()) > 0.1) el.currentTime = target();
        el.play().catch(() => {
          if (alive) unlock(true);
        });
      },
      Math.max(0, -due())
    );
    const sync = setInterval(() => {
      if (el.paused || el.readyState < 3) return;
      const drift = target() - el.currentTime;
      if (Math.abs(drift) > 0.5) el.currentTime = target();
      el.playbackRate = Math.abs(drift) > 0.15 ? 1 + Math.sign(drift) * 0.04 : 1;
    }, 1200);
    return () => {
      alive = false;
      clearTimeout(timer);
      clearInterval(sync);
      el.playbackRate = 1;
    };
  }, [both, pb, s.offset]);
  const mediaProps = {
    src,
    muted,
    playsInline: true,
    preload: 'auto',
    onTimeUpdate: () => setTime(current()),
    // Local files are already verified in full. Mobile browsers may defer canplay
    // until play() is called. A transient waiting event must not pause the peer.
    onLoadedMetadata: () => {
      const el = media.current;
      if (el instanceof HTMLVideoElement && el.videoHeight) size(el.videoWidth / el.videoHeight);
      if (!online) report();
    },
    onDurationChange: () => setDuration(media.current?.duration || 0),
    onCanPlay: report,
    onError: () => {
      if (both && pb.playing) play(false);
      fail(online ? '在线音源加载失败' : video ? '视频解码失败，请换用 H.264 + AAC 的 MP4 文件' : '音频解码失败，请换用 MP3 或 WAV 文件');
    },
    onEnded: () => {
      if (s.host) {
        if (online && s.index + 1 < s.queue.length) send('change', { index: s.index + 1, autoplay: true });
        else play(false, 0);
      }
    }
  };
  const commit = () => {
    if (seek !== null) {
      play(pb.playing, seek);
      preview(null);
    }
  };
  const n = s.queue.length || urls.length;
  const canDraw = both && !pb.playing && free === null;
  const thumbs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = thumbs.current;
    const active = row?.children[index] as HTMLElement | undefined;
    if (row && active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2;
  }, [index, urls, full]);
  const title = song?.title || s.files[index]?.name;
  const downloadMusic = async (track: Track) => {
    if (track.source === 'Jamendo') {
      download(track.download, track.title + '.mp3');
      return;
    }
    downloadBusy(true);
    showDownloadError(false);
    try {
      const response = await fetch(track.download, { signal: AbortSignal.timeout(90000) });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) throw new Error();
      const url = URL.createObjectURL(await response.blob());
      download(url, track.title + '.mp3');
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch {
      showDownloadError(true);
    } finally {
      downloadBusy(false);
    }
  };
  return (
    <div className={styles.player} data-focus={full}>
      <div className={styles.metadata}>
        <div className="min-w-0 flex-1">
          <b className="block truncate" title={title}>
            {title}
          </b>
          {song && <Source track={song} />}
        </div>
        {song ? (
          <>
            <Button size="sm" icon={<Icon name="headphones" />} onClick={() => open(true)}>
              点歌 · {n}
            </Button>
            {song.download && (
              <Button
                size="sm"
                variant="ghost"
                aria-label="下载"
                title="下载"
                icon={<Icon name="download" />}
                loading={downloading}
                onClick={() => downloadMusic(song)}
              />
            )}
          </>
        ) : (
          <Button
            size="sm"
            variant="ghost"
            aria-label="存原件"
            title="保存原件"
            icon={<Icon name="download" />}
            onClick={() => downloadFile(s.blobs[index])}
          />
        )}
      </div>
      <div className={styles.stage} data-mode={s.mode}>
        {video || album ? (
          <div className={styles.frame} style={{ aspectRatio: ratio, width: `min(100%, ${ratio * 100}cqh)` }}>
            {album ? (
              <img
                key={src}
                src={src}
                ref={(v) => {
                  picture.current = v;
                }}
                draggable={false}
                alt={title}
                onLoad={(e) => size(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
              />
            ) : (
              src && (
                <video
                  ref={(v) => {
                    media.current = v;
                    picture.current = v;
                  }}
                  {...mediaProps}
                />
              )
            )}
            {free === null && (
              <Canvas key={s.epoch} s={s} at={at} send={send} media={picture} drawing={drawing && canDraw} />
            )}
          </div>
        ) : (
          <div className={styles.record} data-playing={pb.playing}>
            <div>NEON</div>
            {src && (
              <audio
                key={src}
                ref={(v) => {
                  media.current = v;
                }}
                {...mediaProps}
              />
            )}
          </div>
        )}
        {!drawing && (
          <div className={styles.focusToggle}>
            <Button
              size="sm"
              aria-label={full ? '恢复' : '专注模式'}
              title={full ? '恢复' : '专注模式'}
              icon={<Icon name={full ? 'fullscreen-exit' : 'fullscreen'} />}
              onClick={() => expand(!full)}
            />
          </div>
        )}
        {s.reactions > 0 && (
          <span key={s.reactions} className={styles.reaction}>
            {s.reaction}
          </span>
        )}
      </div>
      {downloadError && song && (
        <a className="underline" href={song.download} target="_blank" rel="noreferrer">
          下载失败，打开原曲另存
        </a>
      )}
      {error && (
        <div role="alert" className="text-danger">
          {error}
        </div>
      )}
      {blocked && (
        <Button
          variant="primary"
          onClick={() => {
            const el = media.current;
            if (!el) return;
            // Resume this device at the shared position without rewinding the peer.
            const position = pb.at + Math.max(0, Date.now() + s.offset - pb.time) / 1000;
            if (position < el.duration) el.currentTime = position;
            void el.play()
              .then(() => unlock(false))
              .catch(() => fail('无法播放，请检查权限'));
          }}
        >
          继续播放
        </Button>
      )}
      <div className={styles.dock}>
        {album ? (
          <>
            <div className={styles.thumbnails} ref={thumbs}>
              {urls.map((url, i) => (
                <Button
                  key={url}
                  aria-label={`查看照片 ${i + 1}`}
                  variant="ghost"
                  data-ui-surface
                  aria-pressed={index === i}
                  className="shrink-0"
                  disabled={!both}
                  onClick={() => change(i)}
                >
                  <img src={url} alt="" data-selected={i === index} className={styles.thumb} />
                </Button>
              ))}
            </div>
            <div className={styles.transport}>
              <Button
                size="sm"
                variant="ghost"
                disabled={!both || index === 0}
                onClick={() => change(index - 1)}
                icon={<Icon name="left" />}
                aria-label="上一张"
              />
              <span>
                {index + 1} / {n}
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={!both || index + 1 >= n}
                onClick={() => change(index + 1)}
                icon={<Icon name="right" />}
                aria-label="下一张"
              />
              <Button
                size="sm"
                disabled={!both}
                variant={free === null ? 'outline' : 'primary'}
                onClick={() => {
                  draw(false);
                  detach(free === null ? index : null);
                }}
              >
                {free === null ? '自由浏览' : '返回同步'}
              </Button>
            </div>
          </>
        ) : (
          <div className={styles.transport}>
            <Button
              size="lg"
              aria-label={pb.playing ? '同步暂停' : '同步播放'}
              disabled={!both}
              variant="primary"
              onClick={() => play(!pb.playing)}
              icon={<Icon name={pb.playing ? 'pause' : 'caret-right-filled'} />}
            />
            <span>{clock(seek ?? at)}</span>
            <input
              aria-label="同步进度"
              className="min-w-0 flex-1"
              type="range"
              min={0}
              max={Number.isFinite(duration) ? duration : 0}
              step=".1"
              disabled={!both}
              value={seek ?? at}
              onChange={(e) => preview(Number(e.target.value))}
              onPointerUp={commit}
              onKeyUp={commit}
              onBlur={commit}
              onPointerCancel={() => preview(null)}
            />
            <span>{clock(Number.isFinite(duration) ? duration : 0)}</span>
            <Button size="sm" variant="ghost" onClick={() => mute(!muted)}>
              {muted ? '取消静音' : '静音'}
            </Button>
          </div>
        )}
        <div className={styles.tools}>
          {!both && (
            <span className="text-caption" role="status">
              就绪 {s.ready}/2
            </span>
          )}
          {(video || album) && (
            <Button
              size="sm"
              aria-pressed={drawing}
              variant="ghost"
              disabled={!canDraw}
              title="暂停后点按或画线"
              onClick={() => draw(!drawing)}
              icon={<Icon name="edit" />}
            >
              {drawing ? '完成' : '画线'}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="star" />}
            disabled={!both || free !== null}
            onClick={() => send('mark', { at: current() })}
          >
            标记
          </Button>
          <div className={styles.emojis}>
            {['❤️', '😂', '👏', '✨'].map((emoji) => (
              <Button size="sm" variant="ghost" key={emoji} onClick={() => send('reaction', { emoji })}>
                {emoji}
              </Button>
            ))}
          </div>
        </div>
        {s.marks.length > 0 && (
          <div className={styles.strip}>
            {s.marks.map((m, i) => (
              <Button
                size="sm"
                key={i}
                disabled={!both}
                onClick={() => {
                  detach(null);
                  if (m.index !== s.index) send('change', { index: m.index, at: m.at });
                  else if (!album) play(false, m.at);
                }}
              >
                {s.names[m.author]} ·{' '}
                {album ? `第 ${m.index + 1} 张` : (online ? `曲 ${m.index + 1} · ` : '') + clock(m.at)}
              </Button>
            ))}
          </div>
        )}
      </div>
      {songbook && (
        <Modal open width={520} title="共同歌单" footer={null} onCancel={() => open(false)}>
          <div className={styles.stack}>
            <div className={styles.songs}>
              {s.queue.map((t, i) => (
                <div className={styles.item} key={t.id}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate">
                      {i + 1}. {t.title}
                    </p>
                    <Source track={t} />
                  </div>
                  <Button
                    size="sm"
                    disabled={index === i}
                    onClick={() => {
                      change(i);
                      open(false);
                    }}
                  >
                    {index === i ? '当前' : '切歌'}
                  </Button>
                </div>
              ))}
            </div>
            <Catalog roomId={s.roomId} queue={s.queue} add={(track) => send('enqueue', { track: track.id })} />
          </div>
        </Modal>
      )}
    </div>
  );
}
