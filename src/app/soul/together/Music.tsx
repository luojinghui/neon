import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';
import { uniqueTracks } from '@/lib/togetherTracks';
import { soulChat } from '../core';
import { clock, message, type Track } from './types';
import styles from './music.module.css';

type Preview = {
  track: Track;
  status: 'loading' | 'playing' | 'paused' | 'error';
  audio: HTMLAudioElement;
};

function release(audio: HTMLAudioElement | null) {
  if (!audio) return;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

// A preview belongs only to the launcher. Start directly inside the tap handler
// for mobile browsers, and ignore late events from a previously selected song.
export function usePreview() {
  const current = useRef<HTMLAudioElement | null>(null);
  const [preview, set] = useState<Preview>();
  const stop = () => {
    const audio = current.current;
    current.current = null;
    release(audio);
  };
  useEffect(() => stop, []);
  const clear = () => {
    stop();
    set(undefined);
  };
  const pause = () => {
    if (preview?.status === 'loading') clear();
    else current.current?.pause();
  };
  const listen = (track: Track) => {
    const previous = preview?.track.id === track.id ? current.current : null;
    if (previous && !previous.paused) {
      pause();
      return;
    }
    const audio = previous ?? new Audio();
    if (!previous) {
      stop();
      audio.src = track.url;
      current.current = audio;
      set({ track, status: 'loading', audio });
      audio.onplaying = () => {
        if (current.current === audio) set({ track, status: 'playing', audio });
      };
      audio.onpause = () => {
        if (current.current === audio) set((old) => (old?.status === 'playing' ? { ...old, status: 'paused' } : old));
      };
      audio.onerror = () => {
        if (current.current !== audio) return;
        set({ track, status: 'error', audio });
        stop();
      };
    }
    void audio.play().catch((error) => {
      if (current.current !== audio || error.name === 'AbortError') return;
      stop();
      set((old) => old && { ...old, status: 'error' });
    });
  };
  useEffect(() => {
    if (preview?.status !== 'loading') return;
    const timeout = setTimeout(() => {
      stop();
      set((old) => old && { ...old, status: 'error' });
    }, 15000);
    return () => clearTimeout(timeout);
  }, [preview?.track, preview?.status]);
  const selected = preview?.status === 'playing' || preview?.status === 'paused' ? preview.track : undefined;
  return { preview, selected, listen, pause, clear };
}

function songText(track: Track) {
  const parts = track.title.split(' - ');
  if (track.source !== 'Musopen' || parts.length < 2) return { title: track.title, artist: track.artist };
  const composer = parts.shift();
  // Bach's track numbers precede the work and differ from the variation numbers.
  const number = parts.findIndex((part) => /^\d+$/.test(part));
  if (number === 0) parts.shift();
  const title =
    number > 0
      ? parts.slice(number + 1).join(' – ') + ' · ' + parts.slice(0, number).join(' · ') + ' / ' + parts[number]
      : parts.reverse().join(' · ');
  return { title, artist: composer + ' · ' + track.artist };
}

// Only the scrubber needs to re-render on each playback tick.
function PreviewProgress({ preview, disabled }: { preview: Preview; disabled: boolean }) {
  const { audio, status } = preview;
  const [time, setTime] = useState(audio.currentTime);
  const [duration, setDuration] = useState(0);
  useEffect(() => {
    const update = () => setTime(audio.currentTime);
    const length = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    length();
    audio.addEventListener('timeupdate', update);
    audio.addEventListener('durationchange', length);
    return () => {
      audio.removeEventListener('timeupdate', update);
      audio.removeEventListener('durationchange', length);
    };
  }, [audio]);
  return (
    <div className={styles.progress}>
      <span>{status === 'loading' ? '加载中' : clock(time)}</span>
      <input
        type="range"
        aria-label="试听进度"
        min={0}
        max={duration}
        step=".1"
        value={Math.min(time, duration)}
        disabled={disabled || !duration}
        aria-valuetext={clock(time)}
        onChange={(e) => {
          audio.currentTime = e.target.valueAsNumber;
          setTime(audio.currentTime);
        }}
      />
      <span>{duration ? clock(duration) : '--:--'}</span>
    </div>
  );
}

export function PreviewBar({ player, disabled }: { player: ReturnType<typeof usePreview>; disabled: boolean }) {
  const { preview, listen, clear } = player;
  if (!preview) return null;
  const { track, status } = preview;
  const failed = status === 'error';
  const playing = status === 'playing';
  const label = failed ? '重试试听' : playing ? '暂停试听' : '继续试听';
  return (
    <div className={styles.preview}>
      <div className={styles.player}>
        <Button
          variant="primary"
          size="lg"
          disabled={disabled}
          loading={status === 'loading'}
          aria-label={label}
          title={label}
          icon={<Icon name={failed ? 'refresh' : playing ? 'pause' : 'caret-right-filled'} />}
          onClick={() => listen(track)}
        />
        <div className="min-w-0 flex-1">
          <b className="block truncate" title={track.title}>
            {songText(track).title}
          </b>
          <div className={styles.credit}>
            <span className="min-w-0 truncate">{track.artist}</span>
            <a href={track.link} target="_blank" rel="noreferrer">
              {track.source}
            </a>
            <a href={track.license} target="_blank" rel="noreferrer">
              许可
            </a>
          </div>
          {failed ? (
            <span role="alert" className="text-danger text-caption">
              无法试听，请重试或换一首
            </span>
          ) : (
            <PreviewProgress key={track.id} preview={preview} disabled={disabled} />
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled}
          aria-label="关闭试听"
          title="关闭试听"
          icon={<Icon name="close" />}
          onClick={clear}
        />
      </div>
    </div>
  );
}

type CatalogProps = { roomId: string; disabled?: boolean } & (
  | { preview?: Preview; listen: (track: Track) => void; local: () => void; queue?: never }
  | { queue: Track[]; add: (track: Track) => void }
);
type Results = { tracks: Track[]; more: boolean; jamendo: boolean };
export function Catalog(props: CatalogProps) {
  const { roomId, disabled, queue } = props;
  const [query, set] = useState('');
  const [filters, search] = useState({ query: '', source: 'Musopen', page: 0 });
  const [data, show] = useState<Results>({ tracks: [], more: false, jamendo: false });
  const [error, fail] = useState(''),
    [busy, load] = useState(true);
  useEffect(() => {
    let active = true;
    load(true);
    fail('');
    const timeout = setTimeout(() => {
      soulChat
        .together<Results>({ roomId, op: 'browse', ...filters })
        .then((v) => {
          if (active)
            show((prev) => (filters.page ? { ...v, tracks: uniqueTracks([...prev.tracks, ...v.tracks]) } : v));
        })
        .catch((e) => {
          if (active) fail(message(e));
        })
        .finally(() => {
          if (active) load(false);
        });
    }, 275);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [roomId, filters]);
  const filter = (value: string, source = filters.source) => {
    set(value);
    search({ query: value.trim(), source, page: 0 });
  };
  const hide = !filters.page && (busy || !!error);
  const tracks = hide ? [] : queue ? uniqueTracks(data.tracks, queue) : data.tracks;
  return (
    <div className={styles.catalog}>
      <div className={styles.sources}>
        {data.jamendo &&
          ['Musopen', 'Jamendo'].map((source) => (
            <Button
              key={source}
              variant="ghost"
              size="sm"
              disabled={disabled}
              aria-pressed={source === filters.source}
              onClick={() => filter(query, source)}
            >
              {source}
            </Button>
          ))}
        {!queue && (
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            disabled={disabled}
            icon={<Icon name="file" />}
            onClick={props.local}
          >
            本地歌曲
          </Button>
        )}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          filter(query);
        }}
      >
        <Input
          className="min-w-0 flex-1"
          prefix={<Icon name="search" />}
          aria-label="搜索音乐"
          placeholder="搜索歌曲或音乐人"
          value={query}
          onChange={(e) => set(e.target.value)}
          allowClear
          onClear={() => filter('')}
          maxLength={80}
          disabled={disabled}
        />
        <Button type="submit" disabled={disabled} loading={busy && !filters.page}>
          搜索
        </Button>
      </form>
      {filters.source === 'Musopen' && (
        <div className={styles.filters}>
          {['', '巴赫', '贝多芬', '莫扎特'].map((q) => (
            <Button
              key={q}
              size="sm"
              variant="ghost"
              disabled={disabled}
              aria-pressed={filters.query === q}
              onClick={() => filter(q)}
            >
              {q || '推荐'}
            </Button>
          ))}
        </div>
      )}
      <div className={styles.results}>
        {tracks.map((t) => {
          const { title, artist } = songText(t);
          const status = !queue && props.preview?.track.id === t.id ? props.preview.status : null;
          const playing = status === 'playing';
          const action = playing ? '暂停' : status === 'loading' ? '加载中' : status === 'error' ? '重试' : '试听';
          const text = (
            <span className={styles.info}>
              <span className="block truncate font-medium" title={t.title}>
                {title}
              </span>
              <span className="block truncate text-caption text-foreground-muted">{artist}</span>
            </span>
          );
          if (queue)
            return (
              <div key={t.id} className={styles.queued}>
                {text}
                <Button size="sm" onClick={() => props.add(t)}>
                  加入
                </Button>
              </div>
            );
          return (
            <div key={t.id} className={styles.song} data-active={!!status}>
              <Button
                variant="ghost"
                align="start"
                data-ui-surface
                block
                disabled={disabled}
                aria-label={action + ' ' + t.title + ' · ' + t.artist}
                onClick={() => props.listen(t)}
              >
                <span className={styles.row}>
                  <span className={styles.disc} data-playing={playing} aria-hidden="true" />
                  {text}
                  <span className={styles.action}>
                    <Icon
                      name={
                        playing
                          ? 'pause'
                          : status === 'loading'
                            ? 'loading'
                            : status === 'error'
                              ? 'refresh'
                              : 'play-circle'
                      }
                    />
                    {action}
                  </span>
                </span>
              </Button>
            </div>
          );
        })}
      </div>
      {error ? (
        <div className="flex items-center justify-center gap-2">
          <span role="alert">{error}</span>
          <Button size="sm" onClick={() => search({ ...filters })}>
            重试
          </Button>
        </div>
      ) : (
        !tracks.length && (
          <p className="text-center text-foreground-muted" role="status">
            {busy ? '加载曲库…' : queue && data.tracks.length ? '已在歌单中' : '未找到歌曲'}
          </p>
        )
      )}
      {!hide && !error && data.more && (
        <Button
          variant="ghost"
          disabled={disabled}
          loading={busy}
          onClick={() => search({ ...filters, page: filters.page + 1 })}
        >
          加载更多
        </Button>
      )}
    </div>
  );
}
